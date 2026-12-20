-- ============================================================
--  Raid co-op: 1-4 jucatori, 3 valuri de garzi + seful, intr-o lume separata.
--  Liderul (primul intrat) are inamicii pe clientul lui; serverul tine valul curent,
--  timpul si recompensele.
-- ============================================================
local R = { state = 'idle', players = {}, leader = nil, wave = 0, phase = '', startAt = 0, endsAt = 0, waveAt = 0, alive = 0, forced = false }

function RaidOf(src) return R.players[src] and 'raid' or nil end

local function count()
    local n = 0
    for _ in pairs(R.players) do n = n + 1 end
    return n
end

local function state()
    local names = {}
    for src in pairs(R.players) do names[#names + 1] = { id = src, name = Players[src] and Players[src].name or '?', leader = src == R.leader } end
    return {
        state = R.state, wave = R.wave, waves = #Config.Raid.waves, phase = R.phase, alive = R.alive, players = names,
        left = math.max(0, (R.state == 'running' and R.endsAt or R.startAt) - os.time()), max = Config.Raid.maxPlayers, name = Config.Raid.name,
    }
end

local function broadcast(event, payload)
    for src in pairs(R.players) do TriggerClientEvent(event, src, payload) end
end

local function sendState() broadcast('consta:raidState', state()) end

local function reset()
    R.state, R.players, R.leader, R.wave, R.phase, R.alive, R.forced = 'idle', {}, nil, 0, '', 0, false
end

local function finish(success, reason)
    if R.state ~= 'running' then return end
    local rw = Config.Raid.reward
    local secs = os.time() - (R.endsAt - Config.Raid.time)
    for src in pairs(R.players) do
        local xp = success and rw.xp or math.floor(rw.xp * 0.25 * (R.wave / #Config.Raid.waves))
        local money = success and rw.money or math.floor(rw.money * 0.2 * (R.wave / #Config.Raid.waves))
        local loot = {}
        if Players[src] then
            if money > 0 then AddMoney(src, money) end
            if xp > 0 then AddXP(src, xp, 'Raid: ' .. Config.Raid.name) end
            if success then
                for _ = 1, rw.lootRolls do
                    local w = GiveWeaponLoot(src, nil, RollRarity(rw.lootBonus))
                    if w then loot[#loot + 1] = Config.Weapons[w.w].label .. ' (' .. w.r .. ')' end
                end
                GiveItem(src, 'cufar_arme', 1)
                GiveItem(src, 'cufar_munitie', 1)
                if GiveCrate and Config.CrateDrops then GiveCrate(src, Config.CrateDrops.raid, 'Raid castigat') end
                if RollMaterials then RollMaterials(src, 'raid') end
                if AddClanPoints then AddClanPoints(src, Config.Clans.points.raid) end
                Players[src].data.stats.raids = (Players[src].data.stats.raids or 0) + 1
                SavePlayer(src)
            end
        end
        SetPlayerRoutingBucket(src, 0)
        TriggerClientEvent('consta:raidEnd', src, success)
        TriggerClientEvent('consta:result', src, {
            kind = 'RAID · ' .. Config.Raid.name:upper(), title = success and 'Raid reusit!' or 'Raid esuat',
            big = success and 'VICTORIE' or ('Valul ' .. R.wave), sub = reason or (success and ('Loot: ' .. (#loot > 0 and table.concat(loot, ', ') or 'inventar plin')) or ''),
            stats = {
                { label = 'Timp', value = ('%d:%02d'):format(secs // 60, secs % 60) },
                { label = 'Valuri', value = (success and #Config.Raid.waves or math.max(0, R.wave - 1)) .. ' / ' .. #Config.Raid.waves },
                { label = 'Echipa', value = tostring(count()) .. ' jucatori' },
            },
            xp = xp, money = money,
        })
    end
    if success then
        local names = {}
        for src in pairs(R.players) do names[#names + 1] = Players[src] and Players[src].name or '?' end
        Announce(('Raid reusit la %s: %s'):format(Config.Raid.name, table.concat(names, ', ')))
    end
    reset()
end

local function startWave(n)
    R.wave, R.phase, R.waveAt = n, n > #Config.Raid.waves and 'boss' or 'wave', os.time()
    TriggerClientEvent('consta:raidSpawn', R.leader, n)
    broadcast('consta:raidWave', { wave = n, boss = R.phase == 'boss' })
    sendState()
end

local function start()
    R.state = 'running'
    R.endsAt = os.time() + Config.Raid.time
    for src in pairs(R.players) do
        SetPlayerRoutingBucket(src, Config.Raid.bucket)
        TriggerClientEvent('consta:raidStart', src, { leader = src == R.leader })
    end
    SetTimeout(6000, function() if R.state == 'running' then startWave(1) end end)
    sendState()
end

RegisterNetEvent('consta:raidJoin', function()
    local src = source
    local p = Players[src]
    if not p then return end
    if R.players[src] then return Notify(src, 'Esti deja in echipa de raid.', 'info') end
    if IsBusy(src) then return Notify(src, 'Termina intai activitatea pornita (/anuleaza).', 'error') end
    if p.data.level < Config.Raid.minLevel then return Notify(src, ('Raidul cere nivelul %d.'):format(Config.Raid.minLevel), 'error') end
    if R.state == 'running' then return Notify(src, 'O echipa e deja in raid. Asteapta sa termine.', 'error') end
    if count() >= Config.Raid.maxPlayers then return Notify(src, 'Echipa e plina.', 'error') end
    R.players[src] = true
    if R.state == 'idle' then
        R.state, R.leader = 'lobby', src
        R.startAt = os.time() + Config.Raid.lobbyTime
        Announce(('%s formeaza o echipa pentru raidul „%s”! Intra din hub (Raiduri co-op) sau din meniul M.'):format(p.name, Config.Raid.name))
    end
    Notify(src, 'Ai intrat in echipa de raid.', 'success')
    sendState()
end)

local function leave(src, dropped)
    if not R.players[src] then return end
    local running = R.state == 'running'
    R.players[src] = nil
    if running and not dropped then
        SetPlayerRoutingBucket(src, 0)
        TriggerClientEvent('consta:raidEnd', src, false)
    elseif not running and not dropped then
        TriggerClientEvent('consta:raidState', src, false)
    end
    if count() == 0 then return reset() end
    if src == R.leader then
        if running then return finish(false, 'Liderul a iesit din raid') end
        R.leader = next(R.players)
    end
    sendState()
end

RegisterNetEvent('consta:raidLeave', function() leave(source, false) end)
AddEventHandler('playerDropped', function() leave(source, true) end)

-- liderul raporteaza: valul curent e curatat / seful a cazut
RegisterNetEvent('consta:raidCleared', function(wave)
    local src = source
    if R.state ~= 'running' or src ~= R.leader or tonumber(wave) ~= R.wave then return end
    if os.time() - R.waveAt < 12 then return end -- prea repede: ignoram
    if R.phase == 'boss' then return finish(true) end
    startWave(R.wave + 1)
end)

RegisterNetEvent('consta:raidAlive', function(n)
    if source ~= R.leader or R.state ~= 'running' then return end
    R.alive = math.max(0, math.floor(tonumber(n) or 0))
    sendState()
end)

CreateThread(function()
    while true do
        Wait(1000)
        local now = os.time()
        if R.state == 'lobby' then
            if now >= R.startAt or R.forced then start()
            elseif now % 5 == 0 then sendState() end
        elseif R.state == 'running' and now >= R.endsAt then
            finish(false, 'Timpul s-a terminat')
        end
    end
end)

RegisterNetEvent('consta:raidInfo', function()
    TriggerClientEvent('consta:raidInfo', source, R.state ~= 'idle' and state() or false)
end)

-- liderul porneste raidul fara sa astepte lobby-ul
RegisterNetEvent('consta:raidGo', function()
    if source == R.leader and R.state == 'lobby' then R.forced = true end
end)

RegisterCommand('stopraid', function(src)
    if not HasRank(src, 'admin') then return end
    if R.state == 'running' then finish(false, 'Oprit de un admin') else
        for s in pairs(R.players) do TriggerClientEvent('consta:raidState', s, false) end
        reset()
    end
end, false)
