-- ============================================================
--  Client: misiuni de livrare, curse, lada de aprovizionare, masini
-- ============================================================
local Mission = nil   -- { m, veh, blip }
local Race = nil      -- { r, veh, idx, started, blip }
local DropState = nil -- { coords, blip, obj }
PersonalVehicle = nil

function IsActivityRunning() return Mission ~= nil or Race ~= nil or InJob or InArena or InRaid end

-- ---------------- masini ----------------
local function loadModel(model)
    local hash = type(model) == 'number' and model or GetHashKey(model)
    if not IsModelInCdimage(hash) then return nil end
    RequestModel(hash)
    local t = GetGameTimer() + 8000
    while not HasModelLoaded(hash) do
        if GetGameTimer() > t then return nil end
        Wait(50)
    end
    return hash
end

function SpawnVehicle(model, at, warp)
    local hash = loadModel(model)
    if not hash then ClientNotify('Masina „' .. tostring(model) .. '” nu exista in joc.', 'error') return nil end
    local veh = CreateVehicle(hash, at.x, at.y, at.z, at.w or 0.0, true, false)
    SetVehicleOnGroundProperly(veh)
    SetVehicleNumberPlateText(veh, 'CONSTA')
    SetVehicleDirtLevel(veh, 0.0)
    SetEntityAsMissionEntity(veh, true, true)
    SetModelAsNoLongerNeeded(hash)
    if warp then TaskWarpPedIntoVehicle(PlayerPedId(), veh, -1) end
    return veh
end

--- masina in care esti e una de-a ta (model din garaj)? atunci devine masina ta personala
--- (ex: scoasa de admin, din showroom sau dupa un restart al resursei)
function AdoptOwnVehicle(veh)
    if not veh or veh == 0 or not DoesEntityExist(veh) then return false end
    if PersonalVehicle and veh == PersonalVehicle then return true end
    local h = GetEntityModel(veh)
    for _, m in ipairs(Data and Data.vehicles or {}) do
        if GetHashKey(m) == h then
            local mine = Data.plates and Data.plates[m]
            local plate = (GetVehicleNumberPlateText(veh) or ''):gsub('^%s+', ''):gsub('%s+$', '')
            local free = not (PersonalVehicle and DoesEntityExist(PersonalVehicle))
            if free or plate == 'CONSTA' or (mine and plate == mine) or NetworkGetEntityOwner(veh) == PlayerId() then
                if PersonalVehicle and PersonalVehicle ~= veh and DoesEntityExist(PersonalVehicle) and PersonalModel == m then DeleteVeh(PersonalVehicle) end
                PersonalVehicle, PersonalModel = veh, m
                SetEntityAsMissionEntity(veh, true, true)
                return true
            end
        end
    end
    return false
end

function DeleteVeh(veh)
    if veh and DoesEntityExist(veh) then
        SetEntityAsMissionEntity(veh, true, true)
        DeleteVehicle(veh)
    end
end

RegisterNetEvent('consta:doSpawnVehicle', function(model, tune)
    DeleteVeh(PersonalVehicle)
    PersonalVehicle = SpawnVehicle(model, Config.VehicleSpawn, true)
    if PersonalVehicle then PersonalModel = model; ApplyTune(PersonalVehicle, tune) end
    if PersonalVehicle then ClientNotify('Masina ta te asteapta. Drum bun!', 'success') end
end)

local function routeBlip(c, sprite, color, label)
    local b = AddBlipForCoord(c.x, c.y, c.z)
    SetBlipSprite(b, sprite or 1)
    SetBlipColour(b, color or 3)
    SetBlipRoute(b, true)
    SetBlipRouteColour(b, color or 3)
    BeginTextCommandSetBlipName('STRING')
    AddTextComponentSubstringPlayerName(label or 'Destinatie')
    EndTextCommandSetBlipName(b)
    return b
end

-- ---------------- misiuni ----------------
local function endMission(keepVehicle)
    if not Mission then return end
    if Mission.blip then RemoveBlip(Mission.blip) end
    local veh = Mission.veh
    if not keepVehicle then
        SetTimeout(4000, function() DeleteVeh(veh) end)
    end
    Mission = nil
    Nui('mission', nil)
end

RegisterNetEvent('consta:missionStart', function(id)
    local m = FindMission(id)
    if not m then return end
    local veh = SpawnVehicle(m.vehicle, Config.VehicleSpawn, true)
    if not veh then TriggerServerEvent('consta:cancelActivity') return end
    Mission = { m = m, veh = veh, blip = routeBlip(m.dest, 478, 3, m.destLabel), started = GetGameTimer() }
    ClientNotify('Misiune pornita: ' .. m.name .. '. Urmeaza GPS-ul.', 'info')
end)

CreateThread(function()
    while true do
        local sleep = 500
        if Mission then
            local m, veh = Mission.m, Mission.veh
            local ped = PlayerPedId()
            if not DoesEntityExist(veh) or IsEntityDead(veh) or GetVehicleEngineHealth(veh) <= 0 then
                ClientNotify('Duba a fost distrusa. Misiune esuata.', 'error')
                TriggerServerEvent('consta:cancelActivity')
                endMission(false)
            else
                local inVeh = GetVehiclePedIsIn(ped, false) == veh
                local d = #(GetEntityCoords(veh) - m.dest)
                local left = math.max(0, m.time - (GetGameTimer() - Mission.started) // 1000)
                local health = GetVehicleBodyHealth(veh)
                Nui('mission', {
                    name = m.name, time = left,
                    steps = {
                        { text = 'Urca in duba', done = inVeh or d < 50 },
                        { text = 'Du-o la ' .. m.destLabel .. (d < 5000 and (' (' .. math.floor(d) .. ' m)') or ''), done = false },
                        { text = 'Fara daune (bonus)', done = health >= 900, optional = true },
                    },
                    reward = ('+%d XP · %s%s'):format(m.xp, FormatMoney(m.money), Config.Currency),
                })
                if d < 120.0 then
                    sleep = 0
                    DrawMarker(1, m.dest.x, m.dest.y, m.dest.z - 1.0, 0, 0, 0, 0, 0, 0, 6.0, 6.0, 1.2, 61, 214, 245, 110, false, false, 2, false, nil, nil, false)
                    if d < 8.0 and inVeh then
                        TriggerServerEvent('consta:finishMission', health)
                        endMission(false)
                    end
                end
            end
        end
        Wait(sleep)
    end
end)

RegisterCommand('anuleaza', function()
    if InJob then ExecuteCommand('anuleazajob') return end
    if InArena or InRaid then return ClientNotify('Din arena sau raid iesi cu /iesi.', 'info') end
    if Mission then endMission(false) end
    if Race then
        if Race.blip then RemoveBlip(Race.blip) end
        local veh = Race.veh
        SetTimeout(2000, function() DeleteVeh(veh) end)
        Race = nil
        Nui('race', nil)
    end
    TriggerServerEvent('consta:cancelActivity')
end, false)

-- ---------------- curse ----------------
local function raceBlip(c, last)
    local b = AddBlipForCoord(c.x, c.y, c.z)
    SetBlipSprite(b, last and 38 or 1)
    SetBlipColour(b, 3)
    SetBlipRoute(b, true)
    return b
end

RegisterNetEvent('consta:raceStart', function(id)
    local r = FindRace(id)
    if not r then return end
    local veh = SpawnVehicle(r.vehicle, r.start, true)
    if not veh then TriggerServerEvent('consta:cancelActivity') return end
    FreezeEntityPosition(veh, true)
    Race = { r = r, veh = veh, idx = 1, started = 0 }
    for n = 3, 1, -1 do
        Nui('countdown', n)
        PlaySoundFrontend(-1, '3_2_1', 'HUD_MINI_GAME_SOUNDSET', true)
        Wait(1000)
    end
    Nui('countdown', 'START')
    PlaySoundFrontend(-1, 'GO', 'HUD_MINI_GAME_SOUNDSET', true)
    if not Race then return end
    FreezeEntityPosition(veh, false)
    Race.started = GetGameTimer()
    Race.blip = raceBlip(r.checkpoints[1], #r.checkpoints == 1)
end)

CreateThread(function()
    while true do
        local sleep = 500
        if Race and Race.started > 0 then
            sleep = 0
            local r, veh = Race.r, Race.veh
            local cp = r.checkpoints[Race.idx]
            local last = Race.idx == #r.checkpoints
            local elapsed = (GetGameTimer() - Race.started) / 1000.0
            DrawMarker(1, cp.x, cp.y, cp.z - 1.5, 0, 0, 0, 0, 0, 0, 9.0, 9.0, 4.0, last and 255 or 61, last and 194 or 214, last and 75 or 245, 90, false, false, 2, false, nil, nil, false)
            Nui('race', { name = r.name, cp = Race.idx, total = #r.checkpoints, time = elapsed })
            if not DoesEntityExist(veh) or IsEntityDead(veh) then
                ClientNotify('Masina a fost distrusa. Cursa s-a terminat.', 'error')
                ExecuteCommand('anuleaza')
            elseif #(GetEntityCoords(PlayerPedId()) - cp) < 10.0 then
                if Race.blip then RemoveBlip(Race.blip) end
                if last then
                    PlaySoundFrontend(-1, 'CHECKPOINT_PERFECT', 'HUD_MINI_GAME_SOUNDSET', true)
                    TriggerServerEvent('consta:finishRace', elapsed)
                    local v = veh
                    SetTimeout(5000, function() DeleteVeh(v) end)
                    Race = nil
                    Nui('race', nil)
                else
                    PlaySoundFrontend(-1, 'CHECKPOINT_NORMAL', 'HUD_MINI_GAME_SOUNDSET', true)
                    Race.idx = Race.idx + 1
                    Race.blip = raceBlip(r.checkpoints[Race.idx], Race.idx == #r.checkpoints)
                end
            end
        end
        Wait(sleep)
    end
end)

-- ---------------- lada de aprovizionare ----------------
local function clearDrop()
    if not DropState then return end
    if DropState.blip then RemoveBlip(DropState.blip) end
    if DropState.radius then RemoveBlip(DropState.radius) end
    if DropState.obj and DoesEntityExist(DropState.obj) then DeleteObject(DropState.obj) end
    DropState = nil
end

RegisterNetEvent('consta:drop', function(d)
    clearDrop()
    local c = vector3(d.x, d.y, d.z)
    local radius = AddBlipForRadius(c.x, c.y, c.z, 60.0)
    SetBlipColour(radius, 46)
    SetBlipAlpha(radius, 90)
    local b = AddBlipForCoord(c.x, c.y, c.z)
    SetBlipSprite(b, 478)
    SetBlipColour(b, 46)
    SetBlipScale(b, 1.1)
    BeginTextCommandSetBlipName('STRING')
    AddTextComponentSubstringPlayerName('Lada de aprovizionare')
    EndTextCommandSetBlipName(b)
    DropState = { coords = c, blip = b, radius = radius }
    PlaySoundFrontend(-1, 'Event_Start_Text', 'GTAO_FM_Events_Soundset', true)
end)

RegisterNetEvent('consta:dropEnd', function()
    clearDrop()
end)

CreateThread(function()
    while true do
        local sleep = 1000
        if DropState then
            local c = DropState.coords
            local d = #(GetEntityCoords(PlayerPedId()) - c)
            if d < 150.0 then
                sleep = 0
                if not DropState.obj then
                    local hash = loadModel('prop_box_ammo03a')
                    if hash then
                        local found, gz = GetGroundZFor_3dCoord(c.x, c.y, c.z + 50.0, false)
                        DropState.obj = CreateObject(hash, c.x, c.y, found and gz or c.z, false, false, false)
                        PlaceObjectOnGroundProperly(DropState.obj)
                        FreezeEntityPosition(DropState.obj, true)
                        SetModelAsNoLongerNeeded(hash)
                    end
                end
                DrawMarker(2, c.x, c.y, c.z + 1.2, 0, 0, 0, 0, 0, 0, 0.6, 0.6, 0.6, 255, 194, 75, 200, true, true, 2, false, nil, nil, false)
                if d < 3.0 then
                    HelpText('~INPUT_CONTEXT~ Deschide lada')
                    if IsControlJustReleased(0, 38) then TriggerServerEvent('consta:claimDrop') end
                end
            end
        end
        Wait(sleep)
    end
end)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    clearDrop()
    if Mission then DeleteVeh(Mission.veh) end
    if Race then DeleteVeh(Race.veh) end
end)
