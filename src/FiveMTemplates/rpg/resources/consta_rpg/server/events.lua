-- ============================================================
--  0.5.0: evenimente live pe tot serverul
--  airdrop (avion cu lada legendara), convoy (transport de valori pazit), koth (King of the Hill)
--  + lada de aprovizionare de dinainte (drop). Pornesc singure pe rand sau cu /startevent.
-- ============================================================
LiveEvent = nil
local LE = Config.LiveEvents

local function banner(title, sub, kind)
    TriggerClientEvent('consta:eventBanner', -1, { title = title, sub = sub, kind = kind })
end

local function finish(text)
    if not LiveEvent then return end
    local kind = LiveEvent.kind
    LiveEvent = nil
    GlobalState.cs_event = false
    GlobalState.cs_nextEventAt = os.time() + Config.Events.every
    TriggerClientEvent('consta:liveEnd', -1, kind)
    if text then Announce(text) if NewsPost then NewsPost(text) end end
end

local function reward(src, r, label)
    if r.money then AddMoney(src, r.money) end
    if r.xp then AddXP(src, r.xp, label) end
    if r.item then GiveItem(src, r.item, 1) end
    if GiveCrate and Config.CrateDrops and math.random() < 0.5 then GiveCrate(src, Config.CrateDrops.event, 'Eveniment') end
    if r.luck then GiveWeaponLoot(src, nil, RollRarity(r.luck)) end
    if RollMaterials then RollMaterials(src, 'event') end
    if AddClanPoints then AddClanPoints(src, label == 'King of the Hill' and Config.Clans.points.koth or Config.Clans.points.event) end
end

local function pick(list) return list[math.random(#list)] end

-- ---------------- pornire ----------------
local starters = {}

starters.drop = function()
    StartDrop()
    banner('Lada de aprovizionare', 'O lada cu bani, o arma si cufere e marcata pe harta. Primul care o deschide o ia!', 'drop')
    return true
end

starters.airdrop = function()
    local c = LE.airdrop
    local at = pick(c.spots)
    LiveEvent = { kind = 'airdrop', label = c.label, coords = at, ends = os.time() + c.duration, landAt = os.time() + c.fall }
    TriggerClientEvent('consta:liveStart', -1, { kind = 'airdrop', label = c.label, x = at.x, y = at.y, z = at.z, fall = c.fall, left = c.duration })
    banner(c.label, 'Un avion arunca o lada cu arme legendare. Fii primul la ea!', 'airdrop')
    return true
end

starters.convoy = function()
    local c = LE.convoy
    local at = pick(c.spots)
    LiveEvent = { kind = 'convoy', label = c.label, coords = at, ends = os.time() + c.duration, started = os.time(), host = nil, cleared = false }
    TriggerClientEvent('consta:liveStart', -1, { kind = 'convoy', label = c.label, x = at.x, y = at.y, z = at.z, w = at.w, left = c.duration })
    banner(c.label, 'Un blindat cu bani s-a oprit in oras, pazit de agenti inarmati. Elimina paza si goleste-l!', 'convoy')
    return true
end

starters.koth = function()
    local c = LE.koth
    local at = pick(c.spots)
    LiveEvent = { kind = 'koth', label = c.label, coords = at, ends = os.time() + c.duration, points = {} }
    TriggerClientEvent('consta:liveStart', -1, { kind = 'koth', label = c.label, x = at.x, y = at.y, z = at.z, radius = c.radius, left = c.duration })
    banner(c.label, 'Stai in zona cat mai mult. PvP pornit in zona! Primii 3 iau recompense.', 'koth')
    return true
end

function StartLiveEvent(kind)
    if LiveEvent or Drop then return false end
    if not kind then
        local total = 0
        for _, w in pairs(LE.pool) do total = total + w end
        local r = math.random() * total
        for k, w in pairs(LE.pool) do
            r = r - w
            if r <= 0 then kind = k break end
        end
        kind = kind or 'drop'
    end
    local f = starters[kind]
    if not f then return false end
    local ok = f()
    if ok and LiveEvent then GlobalState.cs_event = LiveEvent.label end
    return ok
end
exports('StartLiveEvent', StartLiveEvent)

RegisterCommand('startevent', function(src, args)
    if src ~= 0 and not HasRank(src, 'admin') then return Notify(src, 'Nu ai drept de admin.', 'error') end
    local k = args[1]
    if k == 'stop' then finish('Evenimentul a fost oprit de staff.') return end
    if k and not starters[k] then
        local m = 'Foloseste: /startevent [drop|airdrop|convoy|koth|stop]'
        if src == 0 then print(m) else Notify(src, m, 'error') end
        return
    end
    if not StartLiveEvent(k) then
        if src ~= 0 then Notify(src, 'Deja ruleaza un eveniment. /startevent stop ca sa-l opresti.', 'error') end
    end
end, false)

-- ---------------- airdrop ----------------
RegisterNetEvent('consta:airdropClaim', function()
    local src = source
    local e = LiveEvent
    if not e or e.kind ~= 'airdrop' or not Players[src] or os.time() < e.landAt then return end
    if #(GetEntityCoords(GetPlayerPed(src)) - e.coords) > 6.0 then return end
    reward(src, LE.airdrop.reward, 'Lada legendara')
    finish(('%s a luat lada legendara din avion!'):format(Players[src].name))
end)

-- ---------------- convoy ----------------
-- primul jucator care ajunge aproape devine "gazda": el face blindatul si paza (entitati in retea)
RegisterNetEvent('consta:convoyNear', function()
    local src = source
    local e = LiveEvent
    if not e or e.kind ~= 'convoy' or e.host then return end
    local c = e.coords
    if #(GetEntityCoords(GetPlayerPed(src)) - vector3(c.x, c.y, c.z)) > 220.0 then return end
    e.host = src
    TriggerClientEvent('consta:convoySpawn', src, { x = c.x, y = c.y, z = c.z, w = c.w, guards = LE.convoy.guards, model = LE.convoy.guardModel, weapon = LE.convoy.guardWeapon, vehicle = LE.convoy.vehicle })
end)

RegisterNetEvent('consta:convoySpawned', function(vehNet, guardNets)
    local src = source
    local e = LiveEvent
    if not e or e.kind ~= 'convoy' or e.host ~= src then return end
    e.vehNet, e.guards = vehNet, guardNets
    TriggerClientEvent('consta:convoyInfo', -1, { veh = vehNet, guards = guardNets })
end)

-- paza moarta: verificam pe server (OneSync vede viata entitatilor)
local function guardsAlive(e)
    local n = 0
    for _, net in ipairs(e.guards or {}) do
        local ped = NetworkGetEntityFromNetworkId(net)
        if ped ~= 0 and DoesEntityExist(ped) and GetEntityHealth(ped) > 0 then n = n + 1 end
    end
    return n
end

RegisterNetEvent('consta:convoyLoot', function()
    local src = source
    local e = LiveEvent
    if not e or e.kind ~= 'convoy' or not Players[src] or not e.guards then return end
    if os.time() - e.started < 20 then return end
    if guardsAlive(e) > 0 then return Notify(src, 'Mai sunt agenti in viata!', 'error') end
    local veh = NetworkGetEntityFromNetworkId(e.vehNet or 0)
    local at = (veh ~= 0 and DoesEntityExist(veh)) and GetEntityCoords(veh) or vector3(e.coords.x, e.coords.y, e.coords.z)
    if #(GetEntityCoords(GetPlayerPed(src)) - at) > 6.0 then return end
    reward(src, LE.convoy.reward, 'Jaf la blindat')
    finish(('%s a golit blindatul cu bani!'):format(Players[src].name))
end)

-- ---------------- king of the hill + timpul ----------------
CreateThread(function()
    local lastBoard = 0
    while true do
        Wait(1000)
        local e = LiveEvent
        if e then
            local now = os.time()
            if e.kind == 'convoy' and e.guards and not e.cleared and guardsAlive(e) == 0 then
                e.cleared = true
                TriggerClientEvent('consta:convoyCleared', -1)
                Announce('Paza blindatului a cazut! Cine ajunge primul la usile din spate ia banii.')
            end
            if e.kind == 'koth' then
                local r = LE.koth.radius
                for _, s in ipairs(GetPlayers()) do
                    local id = tonumber(s)
                    local ped = GetPlayerPed(id)
                    if Players[id] and GetPlayerRoutingBucket(id) == 0 and GetEntityHealth(ped) > 0 and not (Dead and Dead[id])
                        and #(GetEntityCoords(ped) - e.coords) <= r then
                        e.points[id] = (e.points[id] or 0) + 1
                    end
                end
                if now - lastBoard >= 2 then
                    lastBoard = now
                    local list = {}
                    for id, pts in pairs(e.points) do if Players[id] then list[#list + 1] = { name = Players[id].name, pts = pts, id = id } end end
                    table.sort(list, function(a, b) return a.pts > b.pts end)
                    e.board = list
                    TriggerClientEvent('consta:kothBoard', -1, { list = { table.unpack(list, 1, math.min(6, #list)) }, left = e.ends - now })
                end
            end
            if now >= e.ends then
                if e.kind == 'koth' then
                    local list = e.board or {}
                    local names = {}
                    for i = 1, math.min(3, #list) do
                        reward(list[i].id, LE.koth.rewards[i], 'King of the Hill')
                        names[#names + 1] = ('%d. %s (%ds)'):format(i, list[i].name, list[i].pts)
                    end
                    finish(#names > 0 and ('King of the Hill s-a terminat! ' .. table.concat(names, ' · ')) or 'King of the Hill s-a terminat fara participanti.')
                else
                    finish(('%s s-a terminat. Nimeni nu a ajuns la timp.'):format(e.label))
                end
            end
        end
    end
end)

-- cine intra in timpul unui eveniment il vede si el
AddEventHandler('consta:playerReady', function(src)
    local e = LiveEvent
    if not e then return end
    local c = e.coords
    TriggerClientEvent('consta:liveStart', src, { kind = e.kind, label = e.label, x = c.x, y = c.y, z = c.z, w = c.w, radius = LE.koth.radius,
        fall = math.max(0, (e.landAt or 0) - os.time()), left = e.ends - os.time(), late = true })
    if e.kind == 'convoy' and e.vehNet then TriggerClientEvent('consta:convoyInfo', src, { veh = e.vehNet, guards = e.guards }) end
end)

AddEventHandler('playerDropped', function()
    local e = LiveEvent
    if e and e.kind == 'convoy' and e.host == source and not e.guards then e.host = nil end
end)
