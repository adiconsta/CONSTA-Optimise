-- ============================================================
--  0.6.0: ecranul de login / register + alegerea spawn-ului
-- ============================================================
LoggedIn = false
local cam = nil
local pending = nil      -- optiunile de spawn

local CAM_SHOTS = {
    { from = vector3(-180.0, -1150.0, 260.0), at = vector3(-75.0, -820.0, 200.0) },
    { from = vector3(-1500.0, -1300.0, 120.0), at = vector3(-1300.0, -900.0, 40.0) },
    { from = vector3(800.0, 1300.0, 420.0), at = vector3(700.0, 1200.0, 350.0) },
}

local function hidePlayer(on)
    local ped = PlayerPedId()
    FreezeEntityPosition(ped, on)
    SetEntityVisible(ped, not on, false)
    SetEntityInvincible(ped, on)
    SetPlayerControl(PlayerId(), not on, 0)
end

local function startCam()
    if cam then return end
    cam = CreateCam('DEFAULT_SCRIPTED_CAMERA', true)
    local s = CAM_SHOTS[math.random(#CAM_SHOTS)]
    SetCamCoord(cam, s.from.x, s.from.y, s.from.z)
    PointCamAtCoord(cam, s.at.x, s.at.y, s.at.z)
    SetCamFov(cam, 50.0)
    SetCamActive(cam, true)
    RenderScriptCams(true, false, 0, true, false)
    -- miscare lenta a camerei
    CreateThread(function()
        local t0 = GetGameTimer()
        while cam do
            local k = (GetGameTimer() - t0) / 1000.0
            SetCamCoord(cam, s.from.x + math.sin(k * 0.05) * 60.0, s.from.y + k * 1.2 % 200, s.from.z)
            Wait(0)
        end
    end)
end

local function focusCam(x, y, z)
    if not cam then return end
    SetFocusPosAndVel(x, y, z, 0.0, 0.0, 0.0)
    local c2 = CreateCam('DEFAULT_SCRIPTED_CAMERA', true)
    SetCamCoord(c2, x - 40.0, y - 40.0, z + 60.0)
    PointCamAtCoord(c2, x, y, z)
    SetCamFov(c2, 50.0)
    SetCamActiveWithInterp(c2, cam, 1500, 1, 1)
    local old = cam
    cam = c2
    SetTimeout(1600, function() if DoesCamExist(old) then DestroyCam(old, false) end end)
end

local function stopCam()
    if cam then
        RenderScriptCams(false, false, 0, true, false)
        DestroyCam(cam, false)
        cam = nil
    end
    ClearFocus()
end

RegisterNetEvent('consta:auth', function(info)
    if LoggedIn then return end
    authUi = true
    hidePlayer(true)
    startCam()
    Nui('auth', info or {})
    SetNuiFocus(true, true)
    MenuOpen = true
    pcall(function() ShutdownLoadingScreen() ShutdownLoadingScreenNui() end)
    TriggerEvent('consta:loadingDone')
    -- ecranul de incarcare inchis dupa noi poate lua cursorul: il cerem din nou
    for _, ms in ipairs({ 400, 1200, 2500 }) do
        SetTimeout(ms, function() if not LoggedIn then SetNuiFocus(true, true) Nui('authFocus', nil) end end)
    end
end)

RegisterNUICallback('authLogin', function(d, cb) TriggerServerEvent('consta:login', d.user, d.pass) cb('ok') end)
RegisterNUICallback('authRegister', function(d, cb) TriggerServerEvent('consta:register', d.user, d.pass) cb('ok') end)

RegisterNetEvent('consta:authResult', function(r)
    if not r.ok then return Nui('authError', r.msg) end
    LoggedIn = true
    if r.user then SetResourceKvp('consta_lastacc', r.user) end
    if r.needCreator then
        -- jucator nou: direct la crearea personajului (camera ei), apoi in hub
        Nui('authDone', nil)
        authUi = false
        stopCam()
        SetNuiFocus(false, false)
        MenuOpen = false
        local s = Config.Hub.spawn
        SetEntityCoords(PlayerPedId(), s.x, s.y, s.z, false, false, false, false)
        hidePlayer(false)
        TriggerServerEvent('consta:spawnDefault')
        return
    end
    pending = r.spawn
    MenuOpen = true   -- alegerea locului tine cursorul (paza din main.lua il lasa in pace)
    Nui('spawnSelect', r.spawn)
end)

-- ---------------- harta de la alegerea spawn-ului ----------------
-- Folosim harta jocului (minimapa), mutata si marita in dreapta ecranului, cu nordul in sus,
-- centrata pe locul ales. La intrarea in joc o punem la loc.
local mapOn, mapBlip = false, nil
local function mapComponents(big)
    if big then
        SetMinimapComponentPosition('minimap', 'L', 'B', 0.415, -0.02, 0.56, 0.95)
        SetMinimapComponentPosition('minimap_mask', 'L', 'B', 0.415, -0.02, 0.56, 0.95)
        SetMinimapComponentPosition('minimap_blur', 'L', 'B', 0.38, -0.06, 0.66, 1.05)
    else
        SetMinimapComponentPosition('minimap', 'L', 'B', -0.0045, 0.002, 0.150, 0.188888)
        SetMinimapComponentPosition('minimap_mask', 'L', 'B', 0.020, 0.032, 0.111, 0.159)
        SetMinimapComponentPosition('minimap_blur', 'L', 'B', -0.03, 0.022, 0.266, 0.237)
    end
    SetRadarBigmapEnabled(true, false)
    Wait(0)
    SetRadarBigmapEnabled(false, false)
end
local function spawnMap(at)
    if not mapOn then
        mapOn = true
        mapComponents(true)
        CreateThread(function()
            local mm = RequestScaleformMovie('minimap')
            while mapOn do
                DisplayRadar(true)
                LockMinimapAngle(0)
                SetRadarZoom(1050)
                local mb = GetMainPlayerBlipId()
                if mb and mb ~= 0 then SetBlipAlpha(mb, 0) end
                -- fara barele GTA de viata / armura sub harta cat alegi locul
                if mm and HasScaleformMovieLoaded(mm) then
                    BeginScaleformMovieMethod(mm, 'SETUP_HEALTH_ARMOUR')
                    ScaleformMovieMethodAddParamInt(3)
                    EndScaleformMovieMethod()
                end
                Wait(0)
            end
        end)
    end
    if mapBlip and DoesBlipExist(mapBlip) then RemoveBlip(mapBlip) end
    mapBlip = AddBlipForCoord(at.x, at.y, at.z)
    SetBlipSprite(mapBlip, 162)
    SetBlipColour(mapBlip, 3)
    SetBlipScale(mapBlip, 1.6)
    SetBlipFlashes(mapBlip, true)
    LockMinimapPosition(at.x, at.y)
end
local function spawnMapOff()
    if not mapOn then return end
    mapOn = false
    if mapBlip and DoesBlipExist(mapBlip) then RemoveBlip(mapBlip) end
    mapBlip = nil
    UnlockMinimapPosition()
    UnlockMinimapAngle()
    SetRadarZoom(0)
    local mb = GetMainPlayerBlipId()
    if mb and mb ~= 0 then SetBlipAlpha(mb, 255) end
    mapComponents(false)
    local mm = RequestScaleformMovie('minimap')
    if HasScaleformMovieLoaded(mm) then
        BeginScaleformMovieMethod(mm, 'SETUP_HEALTH_ARMOUR')
        ScaleformMovieMethodAddParamInt(0)
        EndScaleformMovieMethod()
    end
    DisplayRadar(Settings == nil or Settings.showMinimap ~= false)
end

RegisterNUICallback('spawnHover', function(d, cb)
    local at
    if d.kind == 'hub' then at = Config.Hub.spawn
    elseif d.kind == 'last' and pending and pending.last then at = pending.last
    elseif d.kind == 'house' then for _, h in ipairs(Config.Houses) do if h.id == d.id then at = h.door end end end
    if at then focusCam(at.x, at.y, at.z) CreateThread(function() spawnMap(at) end) end
    cb('ok')
end)

RegisterNUICallback('spawnChoose', function(d, cb)
    TriggerServerEvent('consta:spawnChoose', d.kind, d.id)
    cb('ok')
end)

RegisterNetEvent('consta:spawnAt', function(c)
    spawnMapOff()
    authUi = false
    Nui('authDone', nil)
    DoScreenFadeOut(400)
    Wait(450)
    stopCam()
    local ped = PlayerPedId()
    RequestCollisionAtCoord(c.x, c.y, c.z)
    SetEntityCoords(ped, c.x, c.y, c.z, false, false, false, false)
    SetEntityHeading(ped, c.w or 0.0)
    local t = GetGameTimer()
    while not HasCollisionLoadedAroundEntity(ped) and GetGameTimer() - t < 3000 do Wait(0) end
    hidePlayer(false)
    SetNuiFocus(false, false)
    MenuOpen = false
    pending = nil
    if ApplyLoadout then SetTimeout(500, function() ApplyLoadout(true) end) end
    DoScreenFadeIn(800)
    PlaySoundFrontend(-1, 'CHARACTER_SELECT', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
end)

-- cursorul: cat timp e deschis login-ul / alegerea spawn-ului, il cerem din nou daca s-a pierdut
local authUi = false
CreateThread(function()
    while true do
        if authUi and not LoggedIn or authUi and pending then
            if not IsNuiFocused() then SetNuiFocus(true, true) end
            Wait(500)
        else
            Wait(1000)
        end
    end
end)

-- Z = cere cursorul (cand un meniu e deschis si nu vezi mouse-ul)
-- cursorul "pierdut": oprim si pornim din nou focusul paginii, cu cursorul pe mijloc
-- Z: arata / ascunde cursorul oricand (in joc sau in orice meniu).
-- La login, alegerea spawn-ului si crearea personajului Z doar il readuce (acolo e nevoie de el).
CursorFree = false
local lastZ = 0
function FixCursor()
    local now = GetGameTimer()
    if now - lastZ < 300 then return end   -- tasta ajunge si la joc si la pagina: o singura data
    lastZ = now
    -- in joc, fara alt meniu deschis: Z porneste / opreste interactiunea (cursor pe masini si oameni)
    if LoggedIn and not authUi and not Creating and IxToggle and ((IxIsOpen and IxIsOpen()) or not MenuOpen) then
        IxToggle()
        return
    end
    if not LoggedIn or authUi or Creating then
        SetNuiFocus(false, false)
        Wait(50)
        SetNuiFocus(true, true)
        SetCursorLocation(0.5, 0.5)
        Nui('authFocus', nil)
        return
    end
    if IsNuiFocused() then
        -- ascunde: meniul (daca e unul) ramane pe ecran; Z din nou readuce cursorul
        CursorFree = false
        SetNuiFocusKeepInput(false)
        SetNuiFocus(false, false)
        PlaySoundFrontend(-1, 'BACK', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
    else
        CursorFree = not MenuOpen
        SetNuiFocus(true, true)
        SetCursorLocation(0.5, 0.5)
        PlaySoundFrontend(-1, 'NAV_UP_DOWN', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
    end
end
RegisterCommand('ck_cursor', function() CreateThread(FixCursor) end, false)
-- cand pagina are focus, Z ajunge la ea (nu la tasta din joc): ne anunta ea
RegisterNUICallback('cursorFix', function(_, cb) cb('ok') CreateThread(FixCursor) end)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste

-- HUD-ul apare doar dupa login
CreateThread(function()
    while not LoggedIn do
        HideHudAndRadarThisFrame()
        Wait(0)
    end
end)
