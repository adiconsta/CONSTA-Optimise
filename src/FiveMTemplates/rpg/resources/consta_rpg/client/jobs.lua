-- ============================================================
--  Client: joburile (taxi, paramedic, pilot) + ture pe ruta (autobuz, gunoier; 0.21.0)
-- ============================================================
InJob = false
local J = { job = nil, veh = nil, blip = nil, target = nil, phase = nil, ped = nil, info = nil, loading = false, pax = {}, bag = nil, bagsLeft = 0 }

local PAX = { 'a_m_y_business_01', 'a_f_y_business_02', 'a_m_m_tourist_01', 'a_f_y_tourist_01', 'a_m_y_hipster_01', 'a_f_m_bevhills_01',
              'a_m_y_genstreet_01', 'a_f_y_genhot_01', 'a_m_m_skater_01', 'a_f_o_genstreet_01', 'a_m_y_stbla_01', 'a_f_y_hipster_02' }

local function loadModel(h)
    RequestModel(h)
    local t = GetGameTimer() + 6000
    while not HasModelLoaded(h) and GetGameTimer() < t do Wait(25) end
    return HasModelLoaded(h)
end
local function loadDict(d)
    RequestAnimDict(d)
    local t = GetGameTimer() + 3000
    while not HasAnimDictLoaded(d) and GetGameTimer() < t do Wait(20) end
end

local function removeBlip()
    if J.blip then RemoveBlip(J.blip) J.blip = nil end
end

local function deletePed(p)
    if p and DoesEntityExist(p) then SetEntityAsMissionEntity(p, true, true) DeletePed(p) end
end

local function deletePassenger()
    deletePed(J.ped)
    J.ped = nil
    for _, p in ipairs(J.pax or {}) do deletePed(p) end
    J.pax = {}
end

local function dropBag()
    if J.bag and DoesEntityExist(J.bag) then DeleteObject(J.bag) end
    J.bag = nil
    ClearPedTasks(PlayerPedId())
end

local function deleteTowCar()
    if J.tcar and DoesEntityExist(J.tcar) then
        if IsEntityAttached(J.tcar) then DetachEntity(J.tcar, true, true) end
        SetEntityAsMissionEntity(J.tcar, true, true)
        DeleteVehicle(J.tcar)
    end
    J.tcar = nil
end

local function stopJob(silent)
    removeBlip()
    deletePassenger()
    dropBag()
    deleteTowCar()
    if J.tblip then RemoveBlip(J.tblip) end
    local tr = J.trailer
    if tr then SetTimeout(3000, function() DeleteVeh(tr) end) end
    local v = J.veh
    if v then SetTimeout(3000, function() DeleteVeh(v) end) end
    InJob = false
    J = { job = nil, pax = {} }
    Nui('job', nil)
    if not silent then ClientNotify('Tura s-a terminat.', 'info') end
end

local function spawnPassenger(c)
    local h = GetHashKey(PAX[math.random(#PAX)])
    if not loadModel(h) then return nil end
    local ped = CreatePed(4, h, c.x + 2.0, c.y, c.z, 0.0, true, true)
    SetModelAsNoLongerNeeded(h)
    SetBlockingOfNonTemporaryEvents(ped, true)
    SetPedCanRagdoll(ped, false)
    if J.job == 'paramedic' then
        loadDict('combat@damage@writhe')
        TaskPlayAnim(ped, 'combat@damage@writhe', 'writhe_loop', 8.0, -8.0, -1, 1, 0, false, false, false)
    end
    return ped
end

local function hud(step)
    local n = J.info or {}
    local j = Config.Jobs[J.job]
    if not j then return end
    Nui('job', { name = j.name, step = step, count = n.count or 0, earned = n.earned or 0, streak = n.streak or 0 })
end

local function stepText(n, j)
    if j.tow then
        if n.phase == 'depot' then return 'Mergi la sediul de tractari sa iei platforma' end
        if n.phase == 'drop' then return 'Du masina la depozitul de tractari si las-o acolo (E)' end
        return ('Masina %d / %d · coboara langa ea si urc-o pe platforma (E)'):format(n.idx, n.total)
    end
    if j.truck then
        if n.phase == 'depot' then return 'Mergi in port sa iei camionul cu remorca' end
        if n.phase == 'return' then return 'Du camionul cu remorca inapoi in port (bonus de tura)' end
        return ('Livrarea %d / %d · opreste cu remorca la magazin si descarca (E)'):format(n.idx, n.total)
    end
    if j.route then
        if n.phase == 'depot' then return 'Mergi la depou sa iei ' .. (j.bus and 'autobuzul' or 'camionul') end
        if n.phase == 'return' then return 'Du ' .. (j.bus and 'autobuzul' or 'camionul') .. ' inapoi la depou (bonus de tura)' end
        if j.bus then return ('Statia %d / %d · opreste in statie · %d in autobuz · urca %d, coboara %d'):format(n.idx, n.total, n.onboard or 0, n.board or 0, n.alight or 0) end
        return ('Oprirea %d / %d · %d saci de dus la camion'):format(n.idx, n.total, n.bags or 0)
    end
    if n.phase == 'pickup' then return n.job == 'paramedic' and 'Ia pacientul' or 'Ia clientul' end
    if n.phase == 'drop' then return n.job == 'paramedic' and 'Du-l la spitalul Pillbox' or 'Du clientul la destinatie' end
    return j.air and 'Zboara prin punctul urmator' or 'Mergi la punctul urmator'
end

RegisterNetEvent('consta:jobStart', function(job)
    local j = Config.Jobs[job]
    if not j then return end
    InJob = true
    J = { job = job, pax = {} }
    if j.route then
        ClientNotify(('Tura de %s: mergi la depou (marcat pe harta).'):format(j.name), 'success')
        return
    end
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
    J.bagsLeft = n.bags or 0
    J.busy = false
    if n.spawn then
        DeleteVeh(PersonalVehicle)
        PersonalVehicle = nil
        J.veh = SpawnVehicle(j.vehicle, j.spawn, true)
        if not J.veh then TriggerServerEvent('consta:jobEnd') stopJob(true) return end
        SetVehicleNumberPlateText(J.veh, j.bus and 'LSBUS' or j.tow and 'LSTOW' or j.truck and 'LSCARGO' or 'LSCLEAN')
        SetVehicleDirtLevel(J.veh, 0.0)
        if j.truck and j.trailer then
            local h = GetHashKey(j.trailer)
            if loadModel(h) then
                local at = GetOffsetFromEntityInWorldCoords(J.veh, 0.0, -9.5, 0.0)
                J.trailer = CreateVehicle(h, at.x, at.y, at.z, GetEntityHeading(J.veh), true, false)
                SetModelAsNoLongerNeeded(h)
                SetEntityAsMissionEntity(J.trailer, true, true)
                SetVehicleOnGroundProperly(J.trailer)
                AttachVehicleToTrailer(J.veh, J.trailer, 1.1)
            end
        end
    end
    if j.tow and n.phase == 'stop' then deleteTowCar() J.model = n.model end
    removeBlip()
    J.blip = AddBlipForCoord(n.x, n.y, n.z)
    local sprite = (j.tow and 68) or (j.truck and 477) or (n.phase == 'depot' or n.phase == 'return') and (j.bus and 513 or 318) or n.phase == 'pickup' and 280 or (j.air and 90 or j.bus and 513 or 1)
    SetBlipSprite(J.blip, sprite)
    SetBlipColour(J.blip, n.phase == 'pickup' and 5 or 3)
    SetBlipRoute(J.blip, not j.air)
    SetBlipRouteColour(J.blip, 3)
    if n.phase == 'pickup' then
        deletePed(J.ped)
        J.ped = spawnPassenger(J.target)
    end
    hud(stepText(n, j))
end)

RegisterNetEvent('consta:jobEnded', function() stopJob(true) end)

-- ---------------- autobuz: pasagerii coboara si urca in statie ----------------
local function busStop(j)
    J.busy = true
    local veh, n = J.veh, J.info
    for d = 0, 3 do SetVehicleDoorOpen(veh, d, false, false) end
    -- coboara cei care au ajuns
    for _ = 1, math.min(n.alight or 0, #J.pax) do
        local p = table.remove(J.pax, 1)
        if p and DoesEntityExist(p) then
            TaskLeaveVehicle(p, veh, 0)
            SetTimeout(5000, function()
                if DoesEntityExist(p) then TaskWanderStandard(p, 10.0, 10) SetTimeout(20000, function() deletePed(p) end) end
            end)
        end
    end
    Wait(1500)
    -- urca altii (pe locurile libere din spate)
    local boarding = {}
    for i = 1, n.board or 0 do
        local h = GetHashKey(PAX[math.random(#PAX)])
        if loadModel(h) then
            local off = GetOffsetFromEntityInWorldCoords(veh, 3.2 + (i % 2) * 0.8, -1.0 - i * 0.9, 0.0)
            local _, gz = GetGroundZFor_3dCoord(off.x, off.y, off.z + 2.0, false)
            local p = CreatePed(4, h, off.x, off.y, (gz and gz > 0 and gz or off.z), GetEntityHeading(veh) + 90.0, false, true)
            SetModelAsNoLongerNeeded(h)
            SetBlockingOfNonTemporaryEvents(p, true)
            boarding[#boarding + 1] = p
        end
    end
    local seat = 0
    for _, p in ipairs(boarding) do
        while seat < GetVehicleMaxNumberOfPassengers(veh) and not IsVehicleSeatFree(veh, seat) do seat = seat + 1 end
        TaskEnterVehicle(p, veh, 20000, seat, 1.2, 1, 0)
        seat = seat + 1
        Wait(400)
    end
    local t = GetGameTimer() + 18000
    while GetGameTimer() < t do
        local inside = true
        for _, p in ipairs(boarding) do if DoesEntityExist(p) and GetVehiclePedIsIn(p, false) ~= veh then inside = false end end
        if inside then break end
        Wait(300)
    end
    for _, p in ipairs(boarding) do
        if DoesEntityExist(p) and GetVehiclePedIsIn(p, false) ~= veh then
            for s = 0, GetVehicleMaxNumberOfPassengers(veh) - 1 do if IsVehicleSeatFree(veh, s) then SetPedIntoVehicle(p, veh, s) break end end
        end
        J.pax[#J.pax + 1] = p
    end
    Wait(800)
    SetVehicleDoorsShut(veh, false)
    J.target = nil
    TriggerServerEvent('consta:jobArrive')
end

-- ---------------- tractari + camion (0.23.0, din qbx_towjob / qbx_truckerjob) ----------------
local function jobProgress(label, sec, dict, anim)
    local ped = PlayerPedId()
    if dict then loadDict(dict) TaskPlayAnim(ped, dict, anim, 4.0, 4.0, -1, 1, 0, false, false, false) end
    Nui('craftProgress', { label = label, seconds = sec, times = 1 })
    local t = GetGameTimer() + sec * 1000
    local ok = true
    while GetGameTimer() < t do
        if IsEntityDead(ped) then ok = false break end
        Wait(100)
    end
    if dict then StopAnimTask(ped, dict, anim, 1.0) end
    Nui('craftDone', {})
    return ok
end

-- masina stricata de la oprire: apare cand te apropii (motor fumegand, capota deschisa, cauciuc spart)
local function spawnTowCar()
    local h = GetHashKey(J.model or 'asea')
    if not loadModel(h) then return end
    local c = J.target
    local _, gz = GetGroundZFor_3dCoord(c.x, c.y, c.z + 2.0, false)
    local v = CreateVehicle(h, c.x, c.y, (gz and gz > 0) and gz or c.z, math.random(0, 359) + 0.0, true, false)
    SetModelAsNoLongerNeeded(h)
    SetEntityAsMissionEntity(v, true, true)
    SetVehicleOnGroundProperly(v)
    SetVehicleEngineHealth(v, 80.0)
    SetVehicleBodyHealth(v, 350.0)
    SetVehicleDoorOpen(v, 4, false, false)
    SmashVehicleWindow(v, 0)
    SetVehicleTyreBurst(v, math.random(0, 1) * 4, true, 1000.0)
    SetVehicleDirtLevel(v, 12.0)
    SetVehicleUndriveable(v, true)
    SetVehicleDoorsLocked(v, 2)
    SetVehicleNumberPlateText(v, 'AVARIE')
    J.tcar = v
end

local function towLoad()
    local ped = PlayerPedId()
    TaskTurnPedToFaceEntity(ped, J.tcar, 800)
    Wait(800)
    if not jobProgress('Prinzi masina cu troliul pe platforma', 5, 'mini@repair', 'fixing_a_ped') then J.busy = false return end
    if not (J.tcar and DoesEntityExist(J.tcar) and J.veh and DoesEntityExist(J.veh)) then J.busy = false return end
    AttachEntityToEntity(J.tcar, J.veh, GetEntityBoneIndexByName(J.veh, 'bodyshell'), 0.0, -2.35, 1.15, 0.0, 0.0, 0.0, true, true, false, true, 0, true)
    PlaySoundFrontend(-1, 'PICK_UP', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
    ClientNotify('Masina e pe platforma. Du-o la depozit.', 'success')
    J.target = nil
    TriggerServerEvent('consta:jobArrive')
end

local function towUnload()
    if not jobProgress('Cobori masina de pe platforma', 4) then J.busy = false return end
    deleteTowCar()
    J.target = nil
    TriggerServerEvent('consta:jobArrive')
end

local function truckUnload()
    if not jobProgress('Se descarca marfa din remorca', 6) then J.busy = false return end
    J.target = nil
    TriggerServerEvent('consta:jobArrive')
end

local function trailerOk()
    if not (J.trailer and DoesEntityExist(J.trailer)) then return false end
    local has, tr = GetVehicleTrailerVehicle(J.veh)
    return has and tr == J.trailer
end

-- ---------------- gunoier: iei sacul si il arunci in camion ----------------
local function takeBag()
    local ped = PlayerPedId()
    J.busy = true
    TaskStartScenarioInPlace(ped, 'PROP_HUMAN_BUM_BIN', 0, true)
    Wait(1600)
    ClearPedTasks(ped)
    local h = GetHashKey('prop_cs_rub_binbag_01')
    if loadModel(h) then
        J.bag = CreateObject(h, 0.0, 0.0, 0.0, true, true, false)
        AttachEntityToEntity(J.bag, ped, GetPedBoneIndex(ped, 57005), 0.12, 0.0, -0.05, 220.0, 120.0, 0.0, true, true, false, true, 1, true)
        SetModelAsNoLongerNeeded(h)
    end
    loadDict('missfbi4prepp1')
    TaskPlayAnim(ped, 'missfbi4prepp1', '_bag_walk_garbage_man', 6.0, -6.0, -1, 49, 0, false, false, false)
    J.busy = false
end

local function throwBag()
    local ped = PlayerPedId()
    J.busy = true
    TaskTurnPedToFaceEntity(ped, J.veh, 600)
    Wait(500)
    loadDict('missfbi4prepp1')
    TaskPlayAnim(ped, 'missfbi4prepp1', '_bag_throw_garbage_man', 8.0, 8.0, 1100, 48, 0.0, false, false, false)
    Wait(800)
    if J.bag and DoesEntityExist(J.bag) then DetachEntity(J.bag, true, false) DeleteObject(J.bag) end
    J.bag = nil
    Wait(400)
    ClearPedTasks(ped)
    J.bagsLeft = J.bagsLeft - 1
    PlaySoundFrontend(-1, 'PICK_UP', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
    if J.bagsLeft <= 0 then
        J.target = nil
        TriggerServerEvent('consta:jobArrive')
    else
        hud(('Mai sunt %d saci la oprirea asta'):format(J.bagsLeft))
    end
    J.busy = false
end

CreateThread(function()
    while true do
        local sleep = 500
        if InJob and J.target and not J.busy then
            local j = Config.Jobs[J.job]
            local ped = PlayerPedId()
            local vehOk = J.veh and DoesEntityExist(J.veh) and not IsEntityDead(J.veh)
            if J.veh and not vehOk then
                ClientNotify('Vehiculul jobului a fost distrus.', 'error')
                TriggerServerEvent('consta:jobEnd', 'Vehiculul a fost distrus')
                stopJob(true)
            else
                local inVeh = vehOk and GetVehiclePedIsIn(ped, false) == J.veh
                local d = #(GetEntityCoords(ped) - J.target)
                if d < (j.air and 400.0 or 120.0) then
                    sleep = 0
                    local size = j.air and 30.0 or (j.truck and 12.0) or (j.bus and 7.0 or 4.0)
                    DrawMarker(j.air and 6 or 1, J.target.x, J.target.y, J.target.z - (j.air and 0.0 or 1.0), 0, 0, 0, 0, 0, 0, size, size, j.air and size or 1.0, 255, 194, 75, 120, false, j.air, 2, false, nil, nil, false)
                end
                if j.route then
                    if J.phase == 'depot' then
                        if d < 8.0 then J.target = nil TriggerServerEvent('consta:jobArrive') end
                    elseif J.phase == 'return' then
                        if inVeh and d < (j.truck and 18.0 or 12.0) and GetEntitySpeed(J.veh) < 2.0 then
                            if j.truck and not trailerOk() then HelpText('Ai nevoie de remorca ca sa termini tura (e marcata pe harta)')
                            else J.target = nil TriggerServerEvent('consta:jobArrive') end
                        end
                    elseif j.tow then
                        if J.phase == 'stop' then
                            if not J.tcar and d < 150.0 then spawnTowCar() end
                            if J.tcar and DoesEntityExist(J.tcar) then
                                local cc = GetEntityCoords(J.tcar)
                                local dc = #(GetEntityCoords(ped) - cc)
                                if dc < 40.0 then sleep = 0 DrawMarker(2, cc.x, cc.y, cc.z + 1.6, 0, 0, 0, 0, 180.0, 0, 0.5, 0.5, 0.5, 255, 194, 75, 200, true, true, 2, false, nil, nil, false) end
                                if dc < 3.5 and not inVeh then
                                    if not vehOk or #(GetEntityCoords(J.veh) - cc) > 12.0 then HelpText('Adu platforma langa masina (sub 12 m), cu spatele la ea')
                                    else
                                        HelpText('~INPUT_CONTEXT~ Urca masina pe platforma')
                                        if IsControlJustReleased(0, 38) then J.busy = true CreateThread(towLoad) end
                                    end
                                elseif dc < 15.0 and inVeh then HelpText('Coboara langa masina stricata ca s-o prinzi de platforma')
                                end
                            end
                        elseif J.phase == 'drop' then
                            if inVeh and d < 10.0 then
                                if not (J.tcar and DoesEntityExist(J.tcar) and IsEntityAttachedToEntity(J.tcar, J.veh)) then
                                    HelpText('Masina a cazut de pe platforma. Intoarce-te dupa ea.')
                                elseif GetEntitySpeed(J.veh) > 1.0 then HelpText('Opreste platforma in marcaj')
                                else
                                    HelpText('~INPUT_CONTEXT~ Lasa masina la depozit')
                                    if IsControlJustReleased(0, 38) then J.busy = true CreateThread(towUnload) end
                                end
                            end
                        end
                    elseif j.truck then
                        -- remorca desprinsa: o vezi pe harta
                        if vehOk and J.trailer and DoesEntityExist(J.trailer) and not trailerOk() then
                            if not J.tblip then
                                J.tblip = AddBlipForEntity(J.trailer)
                                SetBlipSprite(J.tblip, 479) SetBlipColour(J.tblip, 1)
                                BeginTextCommandSetBlipName('STRING') AddTextComponentSubstringPlayerName('Remorca ta') EndTextCommandSetBlipName(J.tblip)
                                ClientNotify('Ai pierdut remorca! Intoarce-te cu spatele la ea ca s-o prinzi.', 'error')
                            end
                        elseif J.tblip then RemoveBlip(J.tblip) J.tblip = nil end
                        if J.trailer and not DoesEntityExist(J.trailer) then
                            ClientNotify('Remorca a disparut.', 'error')
                            TriggerServerEvent('consta:jobEnd', 'Ai pierdut remorca')
                            stopJob(true)
                        elseif inVeh and d < 18.0 then
                            if not trailerOk() then HelpText('Ai nevoie de remorca ca sa livrezi marfa')
                            elseif GetEntitySpeed(J.veh) > 1.0 then HelpText('Opreste camionul la magazin')
                            else
                                HelpText('~INPUT_CONTEXT~ Descarca marfa')
                                if IsControlJustReleased(0, 38) then J.busy = true CreateThread(truckUnload) end
                            end
                        end
                    elseif j.bus then
                        if inVeh and d < 9.0 then
                            if GetEntitySpeed(J.veh) < 1.0 then J.busy = true CreateThread(function() busStop(j) end)
                            else HelpText('Opreste autobuzul in statie') end
                        end
                    elseif j.garbage then
                        if J.bag then
                            -- du sacul in spatele camionului
                            local rear = GetOffsetFromEntityInWorldCoords(J.veh, 0.0, -5.0, 0.0)
                            DrawMarker(2, rear.x, rear.y, rear.z + 0.4, 0, 0, 0, 0, 180.0, 0, 0.35, 0.35, 0.35, 94, 227, 142, 200, true, true, 2, false, nil, nil, false)
                            sleep = 0
                            if #(GetEntityCoords(ped) - rear) < 2.2 then
                                HelpText('~INPUT_CONTEXT~ Arunca sacul in camion')
                                if IsControlJustReleased(0, 38) then J.busy = true CreateThread(throwBag) end
                            end
                        elseif d < 2.6 and not inVeh then
                            HelpText(('~INPUT_CONTEXT~ Ia un sac (%d ramasi)'):format(J.bagsLeft))
                            if IsControlJustReleased(0, 38) then
                                if not vehOk or #(GetEntityCoords(ped) - GetEntityCoords(J.veh)) > 25.0 then ClientNotify('Adu camionul mai aproape de pubele.', 'error')
                                else J.busy = true CreateThread(takeBag) end
                            end
                        elseif d < 15.0 and inVeh then
                            HelpText('Coboara si ia sacii de la pubele (~INPUT_CONTEXT~)')
                        end
                    end
                elseif j.air then
                    if inVeh and d < 60.0 then J.target = nil TriggerServerEvent('consta:jobArrive') end
                elseif J.phase == 'pickup' then
                    if inVeh and d < 12.0 and J.ped and DoesEntityExist(J.ped) then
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
                                if DoesEntityExist(p) then TaskWanderStandard(p, 10.0, 10) SetTimeout(15000, function() deletePed(p) end) end
                            end)
                        end
                        J.ped = nil
                        TriggerServerEvent('consta:jobArrive')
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
        list[#list + 1] = { id = k, name = j.name, desc = j.desc, minLevel = j.minLevel, vehicle = j.vehicle,
            pay = j.payBase + (j.payPerPassenger and j.payPerPassenger * 2 or 0) + (j.payPerBag and j.payPerBag * 3 or 0), perKm = j.payPerKm or 0, xp = j.xp, done = stats[k] or 0, air = j.air == true }
    end
    table.sort(list, function(a, b) return a.minLevel < b.minLevel end)
    Nui('menu', { kind = 'jobs', list = list, level = Data and Data.level or 1, active = J.job })
    OpenFocus()
end)

RegisterNUICallback('jobStart', function(d, cb) CloseFocus() TriggerServerEvent('consta:jobStart', d.id) cb('ok') end)
RegisterNUICallback('jobStop', function(_, cb) CloseFocus() TriggerServerEvent('consta:jobEnd') cb('ok') end)

RegisterCommand('joburi', function() TriggerServerEvent('consta:jobInfo') end, false)
TriggerEvent('chat:addSuggestion', '/joburi', 'Centrul de joburi: taxi, paramedic, gunoier, autobuz, tractari, camionagiu, pilot')

RegisterCommand('anuleazajob', function() if InJob then TriggerServerEvent('consta:jobEnd') end end, false)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    deletePassenger()
    dropBag()
    deleteTowCar()
    if J.veh then DeleteVeh(J.veh) end
    if J.trailer then DeleteVeh(J.trailer) end
end)
