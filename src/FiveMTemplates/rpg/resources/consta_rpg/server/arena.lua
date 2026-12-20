-- ============================================================
--  Arene PvP: Deathmatch si Gun Game
--  O arena odata: lobby -> numaratoare -> meci intr-o lume separata (routing bucket) -> rezultate.
-- ============================================================
local A = { state = 'idle', mode = nil, players = {}, startAt = 0, endsAt = 0, forced = false }

function ArenaOf(src) return A.players[src] and 'arena' or nil end
exports('InArena', function(src) return A.players[src] ~= nil end)

local function count()
    local n = 0
    for _ in pairs(A.players) do n = n + 1 end
    return n
end

local function modeDef() return Config.Arena.modes[A.mode] end

local function scoreboard()
    local m = modeDef()
    local list = {}
    for src, s in pairs(A.players) do
        list[#list + 1] = { id = src, name = Players[src] and Players[src].name or GetPlayerName(src), kills = s.kills, deaths = s.deaths, gg = s.gg }
    end
    table.sort(list, function(a, b)
        if A.mode == 'gungame' and a.gg ~= b.gg then return a.gg > b.gg end
        if a.kills ~= b.kills then return a.kills > b.kills end
        return a.deaths < b.deaths
    end)
    return {
        mode = A.mode, name = m and m.name or '', state = A.state, list = list,
        left = math.max(0, (A.state == 'running' and A.endsAt or A.startAt) - os.time()),
        target = m and (m.target or (m.ladder and #m.ladder)) or 0, min = Config.Arena.minPlayers,
    }
end

local function broadcast(event, payload)
    for src in pairs(A.players) do TriggerClientEvent(event, src, payload) end
end

local function sendScore() broadcast('consta:arenaScore', scoreboard()) end

local function reset()
    A.state, A.mode, A.players, A.forced = 'idle', nil, {}, false
    GlobalState.cs_arena = false
end

local function returnPlayer(src)
    SetPlayerRoutingBucket(src, 0)
    TriggerClientEvent('consta:arenaEnd', src)
end

local function finish(reason)
    if A.state ~= 'running' then return end
    local sb = scoreboard()
    for rank, row in ipairs(sb.list) do
        local src = row.id
        local r = Config.Arena.rewards[rank] or Config.Arena.participation
        if Players[src] then
            AddMoney(src, r.money)
            AddXP(src, r.xp, 'Arena: ' .. sb.name)
            if r.loot then GiveWeaponLoot(src, nil, RollRarity(1.8)) GiveItem(src, 'cufar_munitie', 1) end
            Players[src].data.stats.arenas = (Players[src].data.stats.arenas or 0) + 1
            if rank == 1 then Players[src].data.stats.arenaWins = (Players[src].data.stats.arenaWins or 0) + 1 if AddClanPoints then AddClanPoints(src, Config.Clans.points.arenaWin) end end
            SavePlayer(src)
        end
        returnPlayer(src)
        TriggerClientEvent('consta:result', src, {
            kind = 'ARENA · ' .. sb.name:upper(), title = rank == 1 and 'Ai castigat!' or ('Locul ' .. rank),
            big = '#' .. rank, sub = reason or ('din ' .. #sb.list .. ' jucatori'),
            stats = {
                { label = 'Eliminari', value = tostring(row.kills) },
                { label = 'Morti', value = tostring(row.deaths) },
                { label = A.mode == 'gungame' and 'Arma ajunsa' or 'Raport', value = A.mode == 'gungame' and (row.gg .. ' / ' .. sb.target) or (row.deaths > 0 and ('%.1f'):format(row.kills / row.deaths) or tostring(row.kills)) },
            },
            xp = r.xp, money = r.money,
        })
    end
    if sb.list[1] then Announce(('%s a castigat arena %s!'):format(sb.list[1].name, sb.name)) end
    reset()
end

local function start()
    local m = modeDef()
    A.state = 'running'
    A.endsAt = os.time() + m.time
    GlobalState.cs_arena = A.mode
    local i = 0
    for src, s in pairs(A.players) do
        i = i + 1
        s.kills, s.deaths, s.gg = 0, 0, 1
        SetPlayerRoutingBucket(src, Config.Arena.bucket)
        TriggerClientEvent('consta:arenaStart', src, { mode = A.mode, spawn = ((i - 1) % #Config.Arena.spawns) + 1 })
    end
    sendScore()
end

RegisterNetEvent('consta:arenaJoin', function(mode)
    local src = source
    local p = Players[src]
    local m = Config.Arena.modes[mode]
    if not p or not m then return end
    if A.players[src] then return Notify(src, 'Esti deja in arena.', 'info') end
    if IsBusy(src) then return Notify(src, 'Termina intai activitatea pornita (/anuleaza).', 'error') end
    if A.state ~= 'idle' and A.mode ~= mode then
        return Notify(src, ('Acum ruleaza %s. Intra la ea sau asteapta sa se termine.'):format(modeDef().name), 'error')
    end
    A.players[src] = { kills = 0, deaths = 0, gg = 1 }
    if A.state == 'idle' then
        A.state, A.mode = 'lobby', mode
        A.startAt = os.time() + Config.Arena.lobbyTime
        GlobalState.cs_arena = 'lobby:' .. mode
        Announce(('S-a deschis lobby-ul de arena: %s! Intra din hub (Arene PvP) sau din meniul M.'):format(m.name))
    end
    if A.state == 'running' then
        -- intri in meciul pornit
        SetPlayerRoutingBucket(src, Config.Arena.bucket)
        TriggerClientEvent('consta:arenaStart', src, { mode = A.mode, spawn = math.random(#Config.Arena.spawns) })
    end
    Notify(src, 'Ai intrat in arena ' .. m.name .. '.', 'success')
    sendScore()
end)

RegisterNetEvent('consta:arenaLeave', function()
    local src = source
    if not A.players[src] then return end
    local running = A.state == 'running'
    A.players[src] = nil
    if running then returnPlayer(src) else TriggerClientEvent('consta:arenaScore', src, false) end
    if count() == 0 then reset() elseif running and count() < 2 and not A.forced then finish('Ceilalti au iesit din arena') else sendScore() end
end)

AddEventHandler('playerDropped', function()
    local src = source
    if not A.players[src] then return end
    A.players[src] = nil
    if count() == 0 then reset() elseif A.state == 'running' and count() < 2 and not A.forced then finish('Ceilalti au iesit din arena') else sendScore() end
end)

-- moarte in arena: clientul spune cine l-a omorat; serverul verifica ca amandoi sunt in arena
RegisterNetEvent('consta:arenaDied', function(killer)
    local victim = source
    killer = tonumber(killer)
    if A.state ~= 'running' or not A.players[victim] then return end
    A.players[victim].deaths = A.players[victim].deaths + 1
    local feed = { victim = Players[victim] and Players[victim].name or '?' }
    if killer and killer ~= victim and A.players[killer] then
        local s = A.players[killer]
        s.kills = s.kills + 1
        if AddClanPoints then AddClanPoints(killer, Config.Clans.points.arenaKill) end
        feed.killer = Players[killer] and Players[killer].name or '?'
        local m = modeDef()
        if A.mode == 'gungame' then
            s.gg = s.gg + 1
            if s.gg > #m.ladder then
                broadcast('consta:arenaFeed', feed)
                return finish(feed.killer .. ' a terminat toate armele')
            end
            TriggerClientEvent('consta:arenaWeapon', killer, m.ladder[s.gg], s.gg, #m.ladder)
        elseif s.kills >= m.target then
            broadcast('consta:arenaFeed', feed)
            return finish(feed.killer .. ' a ajuns la ' .. m.target .. ' eliminari')
        end
    end
    broadcast('consta:arenaFeed', feed)
    sendScore()
end)

CreateThread(function()
    while true do
        Wait(1000)
        local now = os.time()
        if A.state == 'lobby' then
            if now >= A.startAt then
                if count() >= Config.Arena.minPlayers or A.forced then
                    start()
                else
                    for src in pairs(A.players) do
                        Notify(src, ('Nu s-au strans %d jucatori pentru arena. Lobby-ul s-a inchis.'):format(Config.Arena.minPlayers), 'error')
                        TriggerClientEvent('consta:arenaScore', src, false)
                    end
                    reset()
                end
            elseif now % 5 == 0 then
                sendScore()
            end
        elseif A.state == 'running' then
            if now >= A.endsAt then finish('Timpul s-a terminat') elseif now % 5 == 0 then sendScore() end
        end
    end
end)

--- starea pentru meniul de arene
RegisterNetEvent('consta:arenaInfo', function()
    TriggerClientEvent('consta:arenaInfo', source, A.state ~= 'idle' and scoreboard() or false)
end)

-- adminul porneste lobby-ul imediat (merge si cu un singur jucator, pentru test)
RegisterCommand('startarena', function(src)
    if not HasRank(src, 'admin') then return end
    if A.state ~= 'lobby' then
        local msg = 'Deschide intai un lobby (intra in arena din hub sau din M), apoi /startarena.'
        if src == 0 then print(msg) else Notify(src, msg, 'error') end
        return
    end
    A.forced = true
    A.startAt = os.time()
end, false)

RegisterCommand('stoparena', function(src)
    if not HasRank(src, 'admin') then return end
    if A.state == 'running' then finish('Oprita de un admin')
    else
        for s in pairs(A.players) do TriggerClientEvent('consta:arenaScore', s, false) end
        reset()
    end
end, false)
