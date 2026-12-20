-- ============================================================
--  Client: joburile (taxi, paramedic, gunoier, pilot)
-- ============================================================
InJob = false
local J = { job = nil, veh = nil, blip = nil, target = nil, phase = nil, ped = nil, info = nil, loading = false }

local function removeBlip()
    if J.blip then RemoveBlip(J.blip) J.blip = nil end
end

local function deletePassenger()
    if J.ped and DoesEntityExist(J.ped) then
        SetEntityAsMissionEntity(J.ped, true, true)
        DeletePed(J.ped)
    end
    J.ped = nil
end

local function stopJob(silent)
    removeBlip()
    deletePassenger()
    local v = J.veh
    if v then SetTimeout(3000, function() DeleteVeh(v) end) end
    InJob = false
    J = { job = nil }
    Nui('job', nil)
    if not silent then ClientNotify('Tura s-a terminat.', 'info') end
end

local function spawnPassenger(c, inVeh)
    local models = { 'a_m_y_business_01', 'a_f_y_business_02', 'a_m_m_tourist_01', 'a_f_y_tourist_01', 'a_m_y_hipster_01', 'a_f_m_bevhills_01' }
    local h = GetHashKey(models[math.random(#models)])
    RequestModel(h)
    local t = GetGameTimer() + 6000
    while not HasModelLoaded(h) and GetGameTimer() < t do Wait(25) end
    local ped = CreatePed(4, h, c.x + 2.0, c.y, c.z, 0.0, true, true)
    SetModelAsNoLongerNeeded(h)
    SetBlockingOfNonTemporaryEvents(ped, true)
    SetPedCanRagdoll(ped, false)
    if J.job == 'paramedic' then
        -- pacientul sta jos, ranit
        RequestAnimDict('combat@damage@writhe')
        local tt = GetGameTimer() + 3000
        while not HasAnimDictLoaded('combat@damage@writhe') and GetGameTimer() < tt do Wait(20) end
        TaskPlayAnim(ped, 'combat@damage@writhe', 'writhe_loop', 8.0, -8.0, -1, 1, 0, false, false, false)
    end
    return ped
end

RegisterNetEvent('consta:jobStart', function(job)
    local j = Config.Jobs[job]
    if not j then return end
    InJob = true
    J.job = job
    DeleteVeh(PersonalVehicle)
    PersonalVehicle = nil
    J.veh = SpawnVehicle(j.vehicle, j.spawn or Config.VehicleSpawn, true)
    if not J.veh then TriggerServerEvent('consta:jobEnd') stopJob(true) return end
    SetVehicleNumberPlateText(J.veh, 'CONSTA')
    ClientNotify(('Tura de %s a inceput. /anuleaza sau meniul de joburi o opreste.'):format(j.name), 'success')
end)

RegisterNetEvent('consta:jobNext', function(n)
    local j = Config.Jobs[n.job]
    if not j or not InJob then return end
    J.info, J.phase = n, n.phase
    J.target = vector3(n.x, n.y, n.z)
    removeBlip()
    J.blip = AddBlipForCoord(n.x, n.y, n.z)
    SetBlipSprite(J.blip, n.phase == 'pickup' and 280 or (j.air and 90 or 1))
    SetBlipColour(J.blip, n.phase == 'pickup' and 5 or 3)
    SetBlipRoute(J.blip, not j.air)
    SetBlipRouteColour(J.blip, 3)
    if n.phase == 'pickup' then
        deletePassenger()
        J.ped = spawnPassenger(J.target)
    end
    local label = n.phase == 'pickup' and (n.job == 'paramedic' and 'Ia pacientul' or 'Ia clientul')
        or n.phase == 'drop' and (n.job == 'paramedic' and 'Du-l la spitalul Pillbox' or 'Du clientul la destinatie')
        or (j.air and 'Zboara prin punctul urmator' or 'Mergi la punctul urmator si incarca (E)')
    Nui('job', { name = j.name, step = label, count = n.count, earned = n.earned, streak = n.streak })
end)

RegisterNetEvent('consta:jobEnded', function() stopJob(true) end)

CreateThread(function()
    while true do
        local sleep = 500
        if InJob and J.target then
            local j = Config.Jobs[J.job]
            local ped = PlayerPedId()
            if not DoesEntityExist(J.veh) or IsEntityDead(J.veh) then
                ClientNotify('Vehiculul jobului a fost distrus.', 'error')
                TriggerServerEvent('consta:jobEnd', 'Vehiculul a fost distrus')
                stopJob(true)
            else
                local inVeh = GetVehiclePedIsIn(ped, false) == J.veh
                local d = #(GetEntityCoords(ped) - J.target)
                if d < (j.air and 400.0 or 120.0) then
                    sleep = 0
                    local size = j.air and 30.0 or 5.0
                    DrawMarker(j.air and 6 or 1, J.target.x, J.target.y, J.target.z - (j.air and 0.0 or 1.0), 0, 0, 0, 0, 0, 0, size, size, j.air and size or 1.0, 255, 194, 75, 120, false, j.air, 2, false, nil, nil, false)
                end
                if j.air then
                    if inVeh and d < 60.0 then J.target = nil TriggerServerEvent('consta:jobArrive') end
                elseif J.phase == 'pickup' then
                    if inVeh and d < 12.0 and J.ped and DoesEntityExist(J.ped) then
                        -- pasagerul urca
                        J.target = nil
                        ClearPedTasks(J.ped)
                        TaskEnterVehicle(J.ped, J.veh, 10000, 2, 1.0, 1, 0)
                        local t = GetGameTimer() + 12000
                        while GetVehiclePedIsIn(J.ped, false) ~= J.veh and GetGameTimer() < t do Wait(200) end
                        if GetVehiclePedIsIn(J.ped, false) ~= J.veh then SetPedIntoVehicle(J.ped, J.veh, 2) end
                        TriggerServerEvent('consta:jobArrive')
                    end
                elseif J.phase == 'drop' then
                    if inVeh and d < 10.0 and GetEntitySpeed(J.veh) < 3.0 then
                        J.target = nil
                        local p = J.ped
                        if p and DoesEntityExist(p) then
                            TaskLeaveVehicle(p, J.veh, 0)
                            SetTimeout(4000, function()
                                if DoesEntityExist(p) then TaskWanderStandard(p, 10.0, 10) SetTimeout(15000, function() if DoesEntityExist(p) then SetEntityAsMissionEntity(p, true, true) DeletePed(p) end end) end
                            end)
                        end
                        J.ped = nil
                        TriggerServerEvent('consta:jobArrive')
                    end
                elseif J.phase == 'stop' and j.load then
                    if d < 6.0 and not inVeh then
                        HelpText('~INPUT_CONTEXT~ Incarca gunoiul')
                        if IsControlJustReleased(0, 38) and not J.loading then
                            J.loading = true
                            TaskStartScenarioInPlace(ped, 'PROP_HUMAN_BUM_BIN', 0, true)
                            Wait(3500)
                            ClearPedTasks(ped)
                            J.loading = false
                            J.target = nil
                            TriggerServerEvent('consta:jobArrive')
                        end
                    elseif d < 15.0 and inVeh then
                        HelpText('Coboara si apasa ~INPUT_CONTEXT~ langa punct')
                    end
                end
            end
        end
        Wait(sleep)
    end
end)

-- ---------------- meniul de joburi ----------------
RegisterNetEvent('consta:jobInfo', function(stats)
    local list = {}
    for k, j in pairs(Config.Jobs) do
        list[#list + 1] = { id = k, name = j.name, desc = j.desc, minLevel = j.minLevel, vehicle = j.vehicle, pay = j.payBase, perKm = j.payPerKm, xp = j.xp, done = stats[k] or 0, air = j.air == true }
    end
    table.sort(list, function(a, b) return a.minLevel < b.minLevel end)
    Nui('menu', { kind = 'jobs', list = list, level = Data and Data.level or 1, active = J.job })
    OpenFocus()
end)

RegisterNUICallback('jobStart', function(d, cb) CloseFocus() TriggerServerEvent('consta:jobStart', d.id) cb('ok') end)
RegisterNUICallback('jobStop', function(_, cb) CloseFocus() TriggerServerEvent('consta:jobEnd') cb('ok') end)

RegisterCommand('joburi', function() TriggerServerEvent('consta:jobInfo') end, false)
TriggerEvent('chat:addSuggestion', '/joburi', 'Centrul de joburi: taxi, paramedic, gunoier, pilot')

-- /anuleaza opreste si tura
RegisterCommand('anuleazajob', function() if InJob then TriggerServerEvent('consta:jobEnd') end end, false)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    deletePassenger()
    if J.veh then DeleteVeh(J.veh) end
end)
