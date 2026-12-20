-- ============================================================
--  Activitati: misiuni, curse, evenimente (lada), magazin si garaj.
--  Recompensele se calculeaza AICI (pe server), nu pe client.
-- ============================================================
local Active = {}       -- [src] = { kind, id, started }
local Drop = nil        -- { coords, ends }

local function fmtTime(sec)
    sec = math.floor(sec)
    return ('%d:%02d'):format(sec // 60, sec % 60)
end

local function distance(a, b)
    local dx, dy, dz = a.x - b.x, a.y - b.y, a.z - b.z
    return math.sqrt(dx * dx + dy * dy + dz * dz)
end

local function playerPos(src)
    local ped = GetPlayerPed(src)
    if not ped or ped == 0 then return nil end
    return GetEntityCoords(ped)
end

AddEventHandler('playerDropped', function() Active[source] = nil end)

function ActivityOf(src) return Active[src] and Active[src].kind or nil end

RegisterNetEvent('consta:cancelActivity', function()
    local src = source
    if Active[src] then
        Active[src] = nil
        Notify(src, 'Activitatea a fost anulata.', 'info')
    end
end)

-- ---------------- misiuni ----------------
RegisterNetEvent('consta:startMission', function(id)
    local src = source
    local p, m = Players[src], FindMission(id)
    if not p or not m then return end
    if IsBusy(src) then return Notify(src, 'Ai deja o activitate pornita. /anuleaza ca s-o opresti.', 'error') end
    if p.data.level < m.minLevel then return Notify(src, ('Ai nevoie de nivelul %d.'):format(m.minLevel), 'error') end
    Active[src] = { kind = 'mission', id = id, started = os.time() }
    TriggerClientEvent('consta:missionStart', src, id)
end)

RegisterNetEvent('consta:finishMission', function(bodyHealth)
    local src = source
    local a = Active[src]
    if not a or a.kind ~= 'mission' then return end
    local m = FindMission(a.id)
    local pos = playerPos(src)
    if not m or not pos or distance(pos, m.dest) > 35.0 then return Notify(src, 'Nu esti la destinatie.', 'error') end
    local elapsed = os.time() - a.started
    if elapsed < 15 then return end -- imposibil de repede: ignoram
    Active[src] = nil

    local mult = elapsed <= m.time and 1.0 or 0.5
    local intact = (tonumber(bodyHealth) or 0) >= 900
    local money = math.floor(m.money * mult * (intact and (1 + Config.NoDamageBonus) or 1))
    local xp = math.floor(m.xp * mult)
    local p = Players[src]
    p.data.stats.missions = (p.data.stats.missions or 0) + 1
    AddMoney(src, money)
    AddXP(src, xp, m.name)
    RollActivityDrop(src)
    TriggerClientEvent('consta:result', src, {
        kind = 'MISIUNE TERMINATA', title = m.name, big = intact and 'Perfect!' or 'Livrat!',
        sub = mult < 1 and 'Ai depasit timpul: plata la jumatate' or ('Destinatie: ' .. m.destLabel),
        stats = {
            { label = 'Timp', value = fmtTime(elapsed) },
            { label = 'Limita', value = fmtTime(m.time) },
            { label = 'Duba intreaga', value = intact and 'Da (+25%)' or 'Nu' },
        },
        xp = xp, money = money,
    })
end)

-- ---------------- curse ----------------
RegisterNetEvent('consta:startRace', function(id)
    local src = source
    local p, r = Players[src], FindRace(id)
    if not p or not r then return end
    if IsBusy(src) then return Notify(src, 'Ai deja o activitate pornita. /anuleaza ca s-o opresti.', 'error') end
    if p.data.level < r.minLevel then return Notify(src, ('Ai nevoie de nivelul %d.'):format(r.minLevel), 'error') end
    Active[src] = { kind = 'race', id = id, started = os.time() }
    TriggerClientEvent('consta:raceStart', src, id)
end)

RegisterNetEvent('consta:finishRace', function(clientTime)
    local src = source
    local a = Active[src]
    if not a or a.kind ~= 'race' then return end
    local r = FindRace(a.id)
    local pos = playerPos(src)
    local last = r and r.checkpoints[#r.checkpoints]
    if not r or not pos or distance(pos, last) > 45.0 then return end
    local elapsed = os.time() - a.started
    local t = tonumber(clientTime) or elapsed
    -- timpul clientului trebuie sa se potriveasca cu ce a vazut serverul (cu toleranta pentru numaratoare)
    if t < r.minTime or t > elapsed + 3 then t = elapsed end
    Active[src] = nil

    local p = Players[src]
    p.data.stats.races = (p.data.stats.races or 0) + 1
    local pb = p.data.records[r.id]
    local newPb = (not pb) or t < pb
    if newPb then p.data.records[r.id] = t end

    local key = 'race:' .. r.id
    local ok, best = pcall(json.decode, GetResourceKvpString(key) or '')
    if not ok or type(best) ~= 'table' then best = nil end
    local serverRecord = (not best) or t < best.time
    if serverRecord then
        SetResourceKvp(key, json.encode({ name = p.name, time = t }))
        Announce(('%s a stabilit un record nou la „%s”: %.2fs'):format(p.name, r.name, t))
    end

    local fast = t <= r.record
    local xp = math.floor(r.xp * (fast and 1.5 or 1.0))
    local money = math.floor(r.money * (fast and 1.5 or 1.0) + (serverRecord and 2500 or 0))
    AddMoney(src, money)
    AddXP(src, xp, r.name)
    RollActivityDrop(src)
    TriggerClientEvent('consta:result', src, {
        kind = 'CURSA TERMINATA', title = r.name, big = ('%.2fs'):format(t),
        sub = serverRecord and 'Record nou pe server!' or (newPb and 'Record personal nou!' or ('Record server: %.2fs (%s)'):format(best.time, best.name)),
        stats = {
            { label = 'Timpul tau', value = ('%.2fs'):format(t) },
            { label = 'Record personal', value = ('%.2fs'):format(p.data.records[r.id]) },
            { label = 'Sub ' .. r.record .. 's', value = fast and 'Da (+50%)' or 'Nu' },
        },
        xp = xp, money = money,
    })
end)

-- ---------------- evenimente: lada de aprovizionare ----------------
local function nextEventIn(sec)
    GlobalState.cs_nextEventAt = os.time() + sec
end

function StartDrop()
    local list = Config.Events.drops
    local c = list[math.random(#list)]
    Drop = { coords = c, ends = os.time() + Config.Events.duration }
    GlobalState.cs_dropActive = true
    GlobalState.cs_event = 'Lada de aprovizionare'
    TriggerClientEvent('consta:drop', -1, { x = c.x, y = c.y, z = c.z, seconds = Config.Events.duration })
    Announce('A aparut o lada de aprovizionare! E marcata pe harta. Primul care o deschide ia recompensa.')
    nextEventIn(Config.Events.every)
end
exports('StartDrop', StartDrop)

local function endDrop(winner)
    Drop = nil
    GlobalState.cs_dropActive = false
    GlobalState.cs_event = false
    TriggerClientEvent('consta:dropEnd', -1, winner)
end

CreateThread(function()
    math.randomseed(os.time())
    nextEventIn(Config.Events.every)
    while true do
        Wait(1000)
        if Config.Events.enabled then
            local now = os.time()
            if Drop and now >= Drop.ends then
                endDrop(nil)
                Announce('Nimeni nu a ajuns la lada. Urmatorul eveniment vine curand.')
            elseif not Drop and not LiveEvent and now >= (GlobalState.cs_nextEventAt or 0) and #GetPlayers() > 0 then
                if StartLiveEvent then StartLiveEvent() else StartDrop() end
            end
        end
    end
end)

RegisterNetEvent('consta:claimDrop', function()
    local src = source
    local p = Players[src]
    local pos = playerPos(src)
    if not Drop or not p or not pos then return end
    if distance(pos, Drop.coords) > 6.0 then return end
    p.data.stats.drops = (p.data.stats.drops or 0) + 1
    endDrop(p.name)
    AddMoney(src, Config.Events.money)
    AddXP(src, Config.Events.xp, 'Lada de aprovizionare')
    GiveItem(src, 'cutie', 1)
    GiveItem(src, 'cufar_munitie', 1)
    GiveWeaponLoot(src, nil, RollRarity(1.5))
    Announce(('%s a deschis lada de aprovizionare!'):format(p.name))
end)

AddEventHandler('consta:playerReady', function(src)
    if Drop then
        TriggerClientEvent('consta:drop', src, { x = Drop.coords.x, y = Drop.coords.y, z = Drop.coords.z, seconds = Drop.ends - os.time() })
    end
end)

-- ---------------- magazin si garaj ----------------
local function owns(p, model)
    for _, m in ipairs(p.data.vehicles) do if m == model then return true end end
    return false
end

RegisterNetEvent('consta:buyVehicle', function(model)
    local src = source
    local p, v = Players[src], FindVehicle(model)
    if not p or not v then return end
    if owns(p, model) then return Notify(src, 'Ai deja masina asta.', 'info') end
    if p.data.level < v.level then return Notify(src, ('Se deblocheaza la nivelul %d.'):format(v.level), 'error') end
    if not RemoveMoney(src, v.price) then return Notify(src, 'Nu ai destui bani.', 'error') end
    table.insert(p.data.vehicles, model)
    SavePlayer(src)
    SendData(src)
    Notify(src, v.name .. ' e acum in garajul tau.', 'success')
end)

RegisterNetEvent('consta:spawnVehicle', function(model)
    local src = source
    local p = Players[src]
    if not p or not owns(p, model) then return end
    if Active[src] then return Notify(src, 'Termina intai activitatea pornita.', 'error') end
    TriggerClientEvent('consta:doSpawnVehicle', src, model, (p.data.tune or {})[model] or false)
end)

--- clasamentul pentru meniul de curse
RegisterNetEvent('consta:raceRecords', function()
    local src = source
    local out = {}
    for _, r in ipairs(Config.Races) do
        local ok, best = pcall(json.decode, GetResourceKvpString('race:' .. r.id) or '')
        out[r.id] = (ok and type(best) == 'table') and best or false
    end
    TriggerClientEvent('consta:raceRecords', src, out)
end)
