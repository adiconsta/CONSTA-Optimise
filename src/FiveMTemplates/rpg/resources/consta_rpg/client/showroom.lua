-- ============================================================
--  0.25.0: showroom (masinile din mod-uri) si garajul in acelasi stil:
--  camera merge in showroom-ul Premium Deluxe Motorsport, masina se roteste pe loc.
-- ============================================================
local SR = Config.Showroom
local sr = nil          -- { mode, cars, owned, money, bank, admin, paints }
local cam, veh, heading, dist, curModel = nil, nil, 0.0, 6.0, nil
local dragging = false
local CLASS = { [0] = 'Compacte', 'Sedan', 'SUV', 'Coupe', 'Muscle', 'Clasice sport', 'Sport', 'Super', 'Motociclete', 'Off-road', 'Industriale',
    'Utilitare', 'Dube', 'Biciclete', 'Barci', 'Elicoptere', 'Avioane', 'Service', 'Urgente', 'Militare', 'Comerciale', 'Trenuri', 'Formula' }

local function loadModel(h)
    RequestModel(h)
    local t = GetGameTimer() + 8000
    while not HasModelLoaded(h) and GetGameTimer() < t do Wait(20) end
    return HasModelLoaded(h)
end

local function nameOf(model)
    local h = GetHashKey(model)
    local lbl = GetLabelText(GetDisplayNameFromVehicleModel(h))
    if lbl and lbl ~= 'NULL' and lbl ~= '' then return lbl end
    local dn = GetDisplayNameFromVehicleModel(h)
    if dn and dn ~= '' and dn ~= 'CARNOTFOUND' then return dn:sub(1, 1):upper() .. dn:sub(2):lower() end
    return model
end

local function statsOf(h)
    local speed = GetVehicleModelEstimatedMaxSpeed(h) * 3.6
    return {
        speed = math.floor(speed), speedPct = math.min(100, math.floor(speed / 3.2)),
        accel = math.min(100, math.floor(GetVehicleModelAcceleration(h) * 220)),
        brake = math.min(100, math.floor(GetVehicleModelMaxBraking(h) * 70)),
        grip = math.min(100, math.floor(GetVehicleModelMaxTraction(h) * 36)),
        seats = GetVehicleModelNumberOfSeats(h),
    }
end

-- pretul de pornire: clasa x viteza (rotunjit la 500)
local function autoPrice(cls, speed)
    local base = SR.classPrice[cls] or 40000
    local f = math.max(0.6, math.min(2.6, (math.max(80, speed) / 210) ^ 1.6))
    return math.floor(base * f / 500 + 0.5) * 500
end

-- ---------------- scena ----------------
local function camPos()
    local s = SR.spot
    local a = math.rad(s.w + SR.camAngle)
    return vector3(s.x - math.sin(a) * dist, s.y + math.cos(a) * dist, s.z + SR.camHeight + dist * 0.08)
end
local function placeCam()
    if not cam then return end
    local p = camPos()
    SetCamCoord(cam, p.x, p.y, p.z)
    PointCamAtCoord(cam, SR.spot.x, SR.spot.y, SR.spot.z + 0.45)
end

local function deleteVeh()
    if veh and DoesEntityExist(veh) then DeleteEntity(veh) end
    veh = nil
end

local function preview(model, color)
    local h = GetHashKey(model)
    if not IsModelInCdimage(h) or not IsModelAVehicle(h) then deleteVeh() curModel = nil return false end
    if curModel == model and veh and DoesEntityExist(veh) then
        if color then SetVehicleColours(veh, color, color) end
        return true
    end
    if not loadModel(h) then return false end
    deleteVeh()
    local s = SR.spot
    veh = CreateVehicle(h, s.x, s.y, s.z + 1.0, heading, false, false)
    SetModelAsNoLongerNeeded(h)
    SetEntityAsMissionEntity(veh, true, true)
    -- asteptam podeaua showroom-ului, altfel masina ramane in aer
    RequestCollisionAtCoord(s.x, s.y, s.z)
    local t = GetGameTimer() + 4000
    while not HasCollisionLoadedAroundEntity(veh) and GetGameTimer() < t do RequestCollisionAtCoord(s.x, s.y, s.z) Wait(0) end
    local ok, gz = GetGroundZFor_3dCoord(s.x, s.y, s.z + 2.0, false)
    if ok and gz > s.z - 3.0 and gz < s.z + 3.0 then SetEntityCoords(veh, s.x, s.y, gz + 0.05, false, false, false, false) end
    SetVehicleOnGroundProperly(veh)
    FreezeEntityPosition(veh, true)
    SetVehicleDirtLevel(veh, 0.0)
    SetVehicleLights(veh, 2)
    SetVehicleDoorsLocked(veh, 2)
    SetEntityInvincible(veh, true)
    SetVehicleNumberPlateText(veh, 'CONSTA')
    if color then SetVehicleColours(veh, color, color) end
    -- masina mare = camera mai departe
    local mn, mx = GetModelDimensions(h)
    local len = math.max(mx.y - mn.y, mx.x - mn.x)
    dist = math.max(4.2, math.min(16.0, len * 1.25 + 0.6))
    placeCam()
    curModel = model
    return true
end

local function payload()
    local list = {}
    local auto = {}
    local ownedSet = {}
    for _, m in ipairs(sr.owned or {}) do ownedSet[m] = true end
    local src = sr.mode == 'garage' and sr.owned or nil
    if src then
        for _, m in ipairs(src) do
            local h = GetHashKey(m)
            if IsModelInCdimage(h) then
                local cls = GetVehicleClassFromName(h)
                list[#list + 1] = { model = m, name = nameOf(m), cls = cls, clsName = CLASS[cls] or 'Altele', brand = 'Garajul tau', stats = statsOf(h), owned = true,
                    out = PersonalModel == m and PersonalVehicle and DoesEntityExist(PersonalVehicle) or false,
                    plate = Data and Data.plates and Data.plates[m] or 'CONSTA' }
            end
        end
    else
        for _, c in ipairs(sr.cars or {}) do
            local h = GetHashKey(c.model)
            if IsModelInCdimage(h) and IsModelAVehicle(h) then
                local cls = GetVehicleClassFromName(h)
                local st = statsOf(h)
                local price = c.price
                if sr.admin and c.src ~= 'manual' and c.src ~= 'real' then
                    -- marca si numele din joc (ex: KOENIGSEGG / Jesko) -> pret realist; altfel clasa x viteza
                    local real = RealCarPrice and RealCarPrice(c.model, GetLabelText(GetMakeNameFromVehicleModel(h)), GetLabelText(GetDisplayNameFromVehicleModel(h)), GetDisplayNameFromVehicleModel(h), c.brand)
                    local want = real or (price == nil and autoPrice(cls, st.speed)) or nil
                    if want and want ~= price then
                        price = want
                        auto[c.model] = want
                        if real then auto._real = auto._real or {} auto._real[c.model] = true end
                    end
                end
                if sr.admin or (price and price > 0) then
                    list[#list + 1] = { model = c.model, name = nameOf(c.model), cls = cls, clsName = CLASS[cls] or 'Altele', brand = c.brand, price = price,
                        stats = st, owned = ownedSet[c.model] == true }
                end
            end
        end
        if next(auto) then TriggerServerEvent('consta:srAutoPrices', auto) end
    end
    table.sort(list, function(a, b)
        if a.cls ~= b.cls then return a.cls < b.cls end
        if (a.price or 0) ~= (b.price or 0) then return (a.price or 0) < (b.price or 0) end
        return a.name < b.name
    end)
    return { mode = sr.mode, list = list, money = sr.money, bank = sr.bank, admin = sr.admin, paints = sr.paints }
end

function OpenShowroom(mode)
    mode = 'shop'   -- garajul e pe K (meniul de garaj); showroom-ul doar la locatia lui
    if sr or MenuOpen or not LoggedIn then return end
    if IsActivityRunning and IsActivityRunning() then return ClientNotify('Termina intai activitatea pornita.', 'error') end
    if IsPedInAnyVehicle(PlayerPedId(), false) and mode ~= 'garage' then return ClientNotify('Coboara din masina ca sa intri in showroom.', 'error') end
    TriggerServerEvent('consta:srOpen', mode)
end

RegisterNetEvent('consta:srData', function(d)
    if sr then sr.money, sr.bank, sr.owned = d.money, d.bank, d.owned return end
    sr = d
    local ped = PlayerPedId()
    DoScreenFadeOut(250)
    Wait(260)
    local s = SR.spot
    SetFocusPosAndVel(s.x, s.y, s.z, 0.0, 0.0, 0.0)
    RequestCollisionAtCoord(s.x, s.y, s.z)
    local tl = GetGameTimer() + 1500
    while GetGameTimer() < tl do RequestCollisionAtCoord(s.x, s.y, s.z) Wait(50) end
    FreezeEntityPosition(ped, true)
    SetEntityInvincible(ped, true)
    heading = s.w
    cam = CreateCam('DEFAULT_SCRIPTED_CAMERA', true)
    SetCamFov(cam, 42.0)
    placeCam()
    RenderScriptCams(true, false, 0, true, true)
    DisplayRadar(false)
    local p = payload()
    if #p.list > 0 then preview(p.list[1].model) end
    Nui('showroom', p)
    OpenFocus()
    Wait(350)
    DoScreenFadeIn(350)
end)

local function closeShowroom(after)
    if not sr then return end
    sr = nil
    DoScreenFadeOut(200)
    Wait(210)
    deleteVeh()
    curModel = nil
    RenderScriptCams(false, false, 0, true, true)
    if cam then DestroyCam(cam, false) cam = nil end
    ClearFocus()
    local ped = PlayerPedId()
    FreezeEntityPosition(ped, false)
    SetEntityInvincible(ped, false)
    DisplayRadar(not (Settings and Settings.showMinimap == false))
    Nui('showroom', nil)
    CloseFocus()
    DoScreenFadeIn(300)
    if after then after() end
end

-- se roteste singura (sau o invarti tu cu mouse-ul)
CreateThread(function()
    while true do
        if sr and veh and DoesEntityExist(veh) then
            if not dragging then heading = (heading + SR.spin) % 360 end
            SetEntityHeading(veh, heading)
            HideHudAndRadarThisFrame()
            Wait(0)
        else
            Wait(300)
        end
    end
end)

RegisterNUICallback('srPreview', function(d, cb)
    cb('ok')
    if sr and type(d.model) == 'string' then preview(d.model, tonumber(d.color)) end
end)
RegisterNUICallback('srDrag', function(d, cb)
    cb('ok')
    dragging = d.on == true
    if tonumber(d.dx) then heading = (heading + tonumber(d.dx) * 0.45) % 360 end
end)
RegisterNUICallback('srZoom', function(d, cb)
    cb('ok')
    dist = math.max(3.2, math.min(18.0, dist + (tonumber(d.dz) or 0) * 0.6))
    placeCam()
end)
RegisterNUICallback('srBuy', function(d, cb)
    cb('ok')
    if sr then TriggerServerEvent('consta:srBuy', d.model, d.method == 'card' and 'card' or 'cash', tonumber(d.color)) end
end)
RegisterNUICallback('srPrice', function(d, cb)
    cb('ok')
    if sr and sr.admin then TriggerServerEvent('consta:srSetPrice', d.model, tonumber(d.price)) end
end)
RegisterNUICallback('srMode', function(d, cb)
    cb('ok')
    if not sr then return end
    sr.mode = d.mode == 'garage' and 'garage' or 'shop'
    TriggerServerEvent('consta:srOpen', sr.mode)
    local p = payload()
    curModel = nil
    if #p.list > 0 then preview(p.list[1].model) else deleteVeh() end
    Nui('showroom', p)
end)
RegisterNUICallback('srSpawn', function(d, cb)
    cb('ok')
    local m = d.model
    CreateThread(function() closeShowroom(function() TriggerServerEvent('consta:garageSpawn', m) end) end)
end)
RegisterNUICallback('srClose', function(_, cb) cb('ok') CreateThread(function() closeShowroom() end) end)
AddEventHandler('consta:escAll', function() if sr then CreateThread(function() closeShowroom() end) end end)

RegisterNetEvent('consta:srBought', function(model, money, bank)
    if not sr then return end
    sr.money, sr.bank = money, bank
    sr.owned = sr.owned or {}
    sr.owned[#sr.owned + 1] = model
    Nui('srUpdate', { money = money, bank = bank, owned = model })
    PlaySoundFrontend(-1, 'PROPERTY_PURCHASE', 'HUD_AWARDS', true)
end)

-- /showroom: doar adminii (ca sa testeze preturile de oriunde); jucatorii merg la showroom
RegisterCommand('showroom', function()
    local r = LocalPlayer.state.csRank
    if r ~= 'admin' and r ~= 'owner' then return ClientNotify('Showroom-ul e la Premium Deluxe Motorsport (marcat pe harta).', 'info') end
    OpenShowroom('shop')
end, false)

-- intrarea in showroom (blip + marcaj, E)
CreateThread(function()
    local e = SR.entry
    local b = AddBlipForCoord(e.x, e.y, e.z)
    SetBlipSprite(b, SR.blip or 326)
    SetBlipColour(b, 3)
    SetBlipScale(b, 0.85)
    SetBlipAsShortRange(b, true)
    BeginTextCommandSetBlipName('STRING') AddTextComponentSubstringPlayerName('Showroom auto') EndTextCommandSetBlipName(b)
    while true do
        local sleep = 1000
        e = SR.entry
        local d = #(GetEntityCoords(PlayerPedId()) - e)
        if d < 30.0 and LoggedIn and not sr then
            sleep = 0
            DrawMarker(36, e.x, e.y, e.z + 0.2, 0, 0, 0, 0, 0, 0, 0.9, 0.9, 0.9, 61, 214, 245, 180, true, true, 2, false, nil, nil, false)
            DrawMarker(1, e.x, e.y, e.z - 0.98, 0, 0, 0, 0, 0, 0, 1.4, 1.4, 0.4, 61, 214, 245, 90, false, false, 2, false, nil, nil, false)
            if d < 1.8 and not MenuOpen then
                HelpText('~INPUT_CONTEXT~ Showroom: vezi si cumpara masini')
                if IsControlJustReleased(0, 38) then OpenShowroom('shop') end
            end
        end
        Wait(sleep)
    end
end)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() or not sr then return end
    deleteVeh()
    RenderScriptCams(false, false, 0, true, true)
    if cam then DestroyCam(cam, false) end
    ClearFocus()
    FreezeEntityPosition(PlayerPedId(), false)
    SetEntityInvincible(PlayerPedId(), false)
end)

-- ============================================================
--  remat: vii cu masina ta in marcaj, apesi E, confirmi si primesti banii
-- ============================================================
local SY = Config.Scrapyard
CreateThread(function()
    local b = AddBlipForCoord(SY.coords.x, SY.coords.y, SY.coords.z)
    SetBlipSprite(b, SY.blip or 380)
    SetBlipColour(b, 47)
    SetBlipScale(b, 0.8)
    SetBlipAsShortRange(b, true)
    BeginTextCommandSetBlipName('STRING') AddTextComponentSubstringPlayerName('Remat (vinzi masina)') EndTextCommandSetBlipName(b)
    while true do
        local sleep = 1000
        local ped = PlayerPedId()
        local d = #(GetEntityCoords(ped) - SY.coords)
        if d < 60.0 and LoggedIn then
            sleep = 0
            DrawMarker(1, SY.coords.x, SY.coords.y, SY.coords.z - 1.0, 0, 0, 0, 0, 0, 0, 6.0, 6.0, 0.6, 255, 140, 60, 110, false, false, 2, false, nil, nil, false)
            if d < 6.0 and not MenuOpen then
                local v = GetVehiclePedIsIn(ped, false)
                if v ~= 0 and v == PersonalVehicle and PersonalModel and GetPedInVehicleSeat(v, -1) == ped then
                    HelpText(('~INPUT_CONTEXT~ Da masina la remat (primesti %d%% din valoare)'):format(math.floor(SY.pct * 100)))
                    if IsControlJustReleased(0, 38) then TriggerServerEvent('consta:scrapQuote', PersonalModel) end
                elseif v ~= 0 then
                    HelpText('La remat primesc doar masinile tale (scoase din garaj)')
                else
                    HelpText('Vino aici cu masina ta ca s-o dai la remat')
                end
            end
        end
        Wait(sleep)
    end
end)

RegisterNetEvent('consta:scrapQuote', function(q)
    OpenForm({
        id = 'scrap', kicker = 'REMAT', title = 'Dai masina la remat?',
        desc = ('Primesti %s$ cash (%d%% din %s$). Masina dispare din garaj pentru totdeauna, cu tot tuning-ul.'):format(FormatMoney(q.pay), q.pct, FormatMoney(q.value)),
        fields = {}, ok = 'Da, o dau la remat', cancel = 'Nu, o pastrez',
    }, function() TriggerServerEvent('consta:scrapCar', q.model) end)
end)

RegisterNetEvent('consta:scrapDone', function(model)
    local v = PersonalVehicle
    if v and DoesEntityExist(v) and PersonalModel == model then
        local ped = PlayerPedId()
        TaskLeaveVehicle(ped, v, 0)
        Wait(1800)
        local c = GetEntityCoords(v)
        UseParticleFxAssetNextCall('core')
        StartParticleFxNonLoopedAtCoord('ent_dst_concrete_large', c.x, c.y, c.z, 0.0, 0.0, 0.0, 2.0, false, false, false)
        PlaySoundFromCoord(-1, 'Crash', c.x, c.y, c.z, 'DLC_HEIST_HACKING_SNAKE_SOUNDS', false, 0, false)
        Wait(400)
        DeleteVeh(v)
        PersonalVehicle, PersonalModel = nil, nil
    end
end)
