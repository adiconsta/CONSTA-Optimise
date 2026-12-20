-- ============================================================
--  0.27.1: /pozemasini (admin): fotografiaza fiecare masina din mod-uri in showroom
--  (screenshot-basic), taie poza pe masina si o trimite pe server. Garajul o arata.
-- ============================================================
local SR = Config.Showroom

RegisterNetEvent('consta:carPics', function(map) Nui('carPics', map) end)
RegisterNUICallback('carPics', function(d, cb)
    cb('ok')
    if type(d.models) == 'table' then TriggerServerEvent('consta:carPics', d.models) end
end)

local cropP = nil
RegisterNUICallback('carPicCropped', function(d, cb) cb('ok') if cropP then cropP:resolve(d.data) end end)

local function shot()
    local p = promise.new()
    exports['screenshot-basic']:requestScreenshot({ encoding = 'jpg', quality = 0.92 }, function(data) p:resolve(data) end)
    return Citizen.Await(p)
end

RegisterNetEvent('consta:carPicsShoot', function(list)
    if MenuOpen then CloseFocus() Wait(200) end
    local ped = PlayerPedId()
    local s = SR.spot
    ClientNotify(('Fac poze la %d masini. Nu misca nimic pana termin.'):format(#list), 'info')
    DoScreenFadeOut(300) Wait(320)
    FreezeEntityPosition(ped, true)
    SetEntityInvincible(ped, true)
    SetFocusPosAndVel(s.x, s.y, s.z, 0.0, 0.0, 0.0)
    local cam = CreateCam('DEFAULT_SCRIPTED_CAMERA', true)
    SetCamFov(cam, 38.0)
    RenderScriptCams(true, false, 0, true, true)
    Nui('capture', true)                       -- ascunde HUD-ul paginii
    local stop = false
    CreateThread(function() while not stop do HideHudAndRadarThisFrame() Wait(0) end end)
    local t = GetGameTimer() + 2000
    while GetGameTimer() < t do RequestCollisionAtCoord(s.x, s.y, s.z) Wait(50) end
    DoScreenFadeIn(300)
    local done = 0
    for i, model in ipairs(list) do
        local h = GetHashKey(model)
        if IsModelInCdimage(h) and IsModelAVehicle(h) then
            RequestModel(h)
            local tm = GetGameTimer() + 8000
            while not HasModelLoaded(h) and GetGameTimer() < tm do Wait(20) end
            if HasModelLoaded(h) then
                local veh = CreateVehicle(h, s.x, s.y, s.z + 1.0, s.w, false, false)
                SetModelAsNoLongerNeeded(h)
                local tc = GetGameTimer() + 3000
                while not HasCollisionLoadedAroundEntity(veh) and GetGameTimer() < tc do Wait(0) end
                SetVehicleOnGroundProperly(veh)
                FreezeEntityPosition(veh, true)
                SetVehicleDirtLevel(veh, 0.0)
                SetVehicleLights(veh, 2)
                SetVehicleNumberPlateText(veh, 'CONSTA')
                -- camera din fata-lateral, la distanta dupa marimea masinii
                local mn, mx = GetModelDimensions(h)
                local len = math.max(mx.y - mn.y, 3.0)
                local dist = len * 1.9 + 1.5
                local a = math.rad(s.w + 38.0)
                SetCamCoord(cam, s.x - math.sin(a) * dist, s.y + math.cos(a) * dist, s.z + 0.55 + (mx.z - mn.z) * 0.35)
                PointCamAtCoord(cam, s.x, s.y, s.z + (mx.z - mn.z) * 0.18)
                Wait(900)                       -- texturile se incarca
                local data = shot()
                if data then
                    cropP = promise.new()
                    Nui('carPicCrop', { data = data })
                    local cropped = Citizen.Await(cropP)
                    cropP = nil
                    if cropped then
                        TriggerLatentServerEvent('consta:carPicSave', 200000, model, cropped)
                        done = done + 1
                    end
                end
                DeleteEntity(veh)
            end
        end
        if i % 10 == 0 then ClientNotify(('Poze: %d / %d'):format(i, #list), 'info') end
    end
    stop = true
    Nui('capture', false)
    DoScreenFadeOut(250) Wait(260)
    RenderScriptCams(false, false, 0, true, true)
    DestroyCam(cam, false)
    ClearFocus()
    FreezeEntityPosition(ped, false)
    SetEntityInvincible(ped, false)
    DoScreenFadeIn(300)
    ClientNotify(('Gata: %d poze salvate. Le vezi in garaj (K).'):format(done), 'success')
end)
TriggerEvent('chat:addSuggestion', '/pozemasini', 'Admin: face poze la masinile din mod-uri (fara poza). "toate" = din nou la toate, sau un model', { { name = 'ce', help = 'gol / toate / numele modelului' } })
