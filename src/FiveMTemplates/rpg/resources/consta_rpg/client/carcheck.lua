-- ============================================================
--  0.19.0: /carcheck: showroom pentru masinile din mod-uri (doar pe ecranul tau)
-- ============================================================
local cc = nil   -- { cars, marks, i, veh, cam, back, angle }

local function ccDraw()
    local c = cc.cars[cc.i]
    local m = cc.marks[c.model]
    Nui('carcheck', { on = true, i = cc.i, total = #cc.cars, model = c.model, title = c.title, res = c.res, mark = m and m.mark or nil, problem = cc.problem,
        done = (function() local n = 0 for _, x in ipairs(cc.cars) do if cc.marks[x.model] then n = n + 1 end end return n end)() })
end

local function ccSpawn()
    if cc.veh and DoesEntityExist(cc.veh) then DeleteVehicle(cc.veh) end
    cc.veh, cc.problem = nil, nil
    local c = cc.cars[cc.i]
    local h = GetHashKey(c.model)
    if not IsModelInCdimage(h) or not IsModelAVehicle(h) then cc.problem = 'Modelul nu se incarca (fisiere lipsa sau resursa oprita)' return ccDraw() end
    RequestModel(h)
    local t = GetGameTimer()
    while not HasModelLoaded(h) and GetGameTimer() - t < 8000 do Wait(0) end
    if not HasModelLoaded(h) then cc.problem = 'Modelul nu s-a incarcat in 8 secunde (prea mare?)' return ccDraw() end
    local s = cc.spot
    cc.veh = CreateVehicle(h, s.x, s.y, s.z, s.w, false, false)
    SetModelAsNoLongerNeeded(h)
    SetVehicleOnGroundProperly(cc.veh)
    SetVehicleDirtLevel(cc.veh, 0.0)
    SetVehicleLights(cc.veh, 2)
    FreezeEntityPosition(cc.veh, true)
    ccDraw()
end

local function ccStop()
    if not cc then return end
    if cc.veh and DoesEntityExist(cc.veh) then DeleteVehicle(cc.veh) end
    RenderScriptCams(false, true, 400, true, false)
    if cc.cam then DestroyCam(cc.cam, false) end
    local ped = PlayerPedId()
    SetEntityCoords(ped, cc.back.x, cc.back.y, cc.back.z, false, false, false, false)
    SetEntityVisible(ped, true, false)
    FreezeEntityPosition(ped, false)
    Nui('carcheck', { on = false })
    cc = nil
    CloseFocus()
end

RegisterNetEvent('consta:carcheck', function(d)
    if cc then return end
    local ped = PlayerPedId()
    local start = 1
    for i, c in ipairs(d.cars) do if not d.marks[c.model] then start = i break end end
    cc = { cars = d.cars, marks = d.marks or {}, i = start, spot = d.spot, back = GetEntityCoords(ped), angle = 0.0 }
    SetEntityCoords(ped, d.spot.x + 8.0, d.spot.y, d.spot.z, false, false, false, false)
    SetEntityVisible(ped, false, false)
    FreezeEntityPosition(ped, true)
    cc.cam = CreateCam('DEFAULT_SCRIPTED_CAMERA', true)
    RenderScriptCams(true, true, 500, true, false)
    OpenFocus()
    ccSpawn()
    CreateThread(function()
        while cc do
            Wait(0)
            cc.angle = (cc.angle + 0.18) % 360
            local s = cc.spot
            local r = math.rad(cc.angle)
            SetCamCoord(cc.cam, s.x + math.cos(r) * 6.2, s.y + math.sin(r) * 6.2, s.z + 1.6)
            PointCamAtCoord(cc.cam, s.x, s.y, s.z + 0.3)
        end
    end)
end)

RegisterNUICallback('carcheckAct', function(d, cb)
    cb('ok')
    if not cc then return end
    local c = cc.cars[cc.i]
    if d.act == 'ok' or d.act == 'bad' then
        cc.marks[c.model] = { mark = d.act }
        TriggerServerEvent('consta:carcheckMark', c.model, d.act, cc.problem or d.note)
        if cc.i < #cc.cars then cc.i = cc.i + 1 CreateThread(ccSpawn) else ccDraw() end
    elseif d.act == 'clear' then
        cc.marks[c.model] = nil
        TriggerServerEvent('consta:carcheckMark', c.model, nil)
        ccDraw()
    elseif d.act == 'next' and cc.i < #cc.cars then cc.i = cc.i + 1 CreateThread(ccSpawn)
    elseif d.act == 'prev' and cc.i > 1 then cc.i = cc.i - 1 CreateThread(ccSpawn)
    elseif d.act == 'door' and cc.veh then
        for door = 0, 5 do if GetVehicleDoorAngleRatio(cc.veh, door) > 0.1 then SetVehicleDoorShut(cc.veh, door, false) else SetVehicleDoorOpen(cc.veh, door, false, false) end end
    elseif d.act == 'exit' then ccStop() end
end)
AddEventHandler('onResourceStop', function(res) if res == GetCurrentResourceName() and cc and cc.veh then DeleteVehicle(cc.veh) end end)
