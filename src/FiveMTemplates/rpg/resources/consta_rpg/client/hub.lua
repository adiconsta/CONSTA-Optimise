-- ============================================================
--  Hub-ul: blip-uri, markere si meniurile (misiuni, magazin, curse)
-- ============================================================
local function addBlip(coords, sprite, color, label, scale)
    local b = AddBlipForCoord(coords.x, coords.y, coords.z)
    SetBlipSprite(b, sprite)
    SetBlipColour(b, color)
    SetBlipScale(b, scale or 0.85)
    SetBlipAsShortRange(b, true)
    BeginTextCommandSetBlipName('STRING')
    AddTextComponentSubstringPlayerName(label)
    EndTextCommandSetBlipName(b)
    return b
end

local hubBlips = {}
local function buildBlips()
    for _, b in ipairs(hubBlips) do RemoveBlip(b) end
    hubBlips = { addBlip(Config.Hub.blip, 491, 3, 'Hub CONSTA', 1.0) }
    for _, p in pairs(Config.Points) do hubBlips[#hubBlips + 1] = addBlip(p.coords, p.blip, p.color, p.label) end
end
CreateThread(buildBlips)
-- locatiile schimbate din /dev se vad imediat
AddEventHandler('consta:configChanged', buildBlips)

local function openMissions()
    local list = {}
    for _, m in ipairs(Config.Missions) do
        list[#list + 1] = { id = m.id, name = m.name, diff = m.diff, desc = m.desc, minLevel = m.minLevel, xp = m.xp, money = m.money, time = m.time, dest = m.destLabel }
    end
    Nui('menu', { kind = 'missions', list = list, level = Data and Data.level or 1 })
    OpenFocus()
end

local function openShop()
    Nui('menu', { kind = 'shop', list = Config.Vehicles, level = Data and Data.level or 1, money = Data and Data.money or 0, owned = Data and Data.vehicles or {} })
    OpenFocus()
end

local function openRaces()
    TriggerServerEvent('consta:raceRecords')
end

RegisterNetEvent('consta:raceRecords', function(records)
    local list = {}
    for _, r in ipairs(Config.Races) do
        local rec = records[r.id]
        list[#list + 1] = {
            id = r.id, name = r.name, minLevel = r.minLevel, xp = r.xp, money = r.money, checkpoints = #r.checkpoints,
            record = rec and rec.time or nil, recordBy = rec and rec.name or nil,
            personal = Data and Data.records and Data.records[r.id] or nil, target = r.record,
        }
    end
    Nui('menu', { kind = 'races', list = list, level = Data and Data.level or 1 })
    OpenFocus()
end)

local actions = {
    missions = openMissions, shop = function() if OpenShowroom then OpenShowroom('shop') else openShop() end end, race = openRaces,
    jobs = function() TriggerServerEvent('consta:jobInfo') end,
    arena = function() TriggerServerEvent('consta:arenaInfo') end,
    raid = function() TriggerServerEvent('consta:raidInfo') end,
}

CreateThread(function()
    while true do
        local sleep = 800
        if not MenuOpen and not Creating and not IsActivityRunning() then
            local pos = GetEntityCoords(PlayerPedId())
            for key, p in pairs(Config.Points) do
                local d = #(pos - p.coords)
                if d < 40.0 then
                    sleep = 0
                    DrawMarker(1, p.coords.x, p.coords.y, p.coords.z - 1.0, 0, 0, 0, 0, 0, 0, 1.6, 1.6, 0.6, 61, 214, 245, 120, false, false, 2, false, nil, nil, false)
                    if d < 2.0 then
                        HelpText('~INPUT_CONTEXT~ ' .. p.label)
                        if IsControlJustReleased(0, 38) then actions[key]() end
                    end
                end
            end
        end
        Wait(sleep)
    end
end)

-- ---------------- callback-uri din meniuri ----------------
RegisterNUICallback('startMission', function(d, cb)
    CloseFocus()
    TriggerServerEvent('consta:startMission', d.id)
    cb('ok')
end)

RegisterNUICallback('startRace', function(d, cb)
    CloseFocus()
    TriggerServerEvent('consta:startRace', d.id)
    cb('ok')
end)

RegisterNUICallback('buyVehicle', function(d, cb)
    TriggerServerEvent('consta:buyVehicle', d.model)
    cb('ok')
end)

RegisterNUICallback('spawnVehicle', function(d, cb)
    CloseFocus()
    TriggerServerEvent('consta:spawnVehicle', d.model)
    cb('ok')
end)

-- meniul de magazin se actualizeaza cand se schimba banii / masinile
RegisterNetEvent('consta:data', function(d)
    if MenuOpen then
        Nui('shopUpdate', { level = d.level, money = d.money, owned = d.vehicles })
    end
end)
