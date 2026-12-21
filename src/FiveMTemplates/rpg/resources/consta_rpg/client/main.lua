-- ============================================================
--  Client: datele jucatorului, HUD-ul (NUI), notificari, level up, rezultate
-- ============================================================
Data = nil
MenuOpen = false

function Nui(kind, payload)
    SendNUIMessage({ type = kind, data = payload })
end

function OpenFocus()
    MenuOpen = true
    SetNuiFocus(true, true)
end

function CloseFocus()
    UiClosedAt = GetGameTimer()
    MenuOpen = false
    SetNuiFocus(false, false)
    Nui('close', nil)
end

-- HelpText(text): prompt-ul „Apasa E” e in client/ui.lua (0.24.0, desenat de pagina, nu cutia GTA)

function ClientNotify(msg, kind)
    Nui('notify', { msg = msg, kind = kind or 'info' })
end

-- ---------------- spawn: mereu in hub ----------------
local readySent = false
local function sendReady()
    if readySent then return end
    readySent = true
    TriggerServerEvent('consta:ready', GetResourceKvpString('consta_lastacc'))
end

AddEventHandler('playerSpawned', function()
    if Creating or InArena or InRaid then return end
    if not LoggedIn then return sendReady() end   -- ecranul de login (client/auth.lua)
    -- spawnmanager pune modelul hartii: punem inapoi personajul tau
    if Data and Data.look then ApplyLook(Data.look) end
    local s = Config.Hub.spawn
    local ped = PlayerPedId()
    SetEntityCoords(ped, s.x + math.random(-3, 3), s.y + math.random(-3, 3), s.z, false, false, false, false)
    SetEntityHeading(ped, s.w)
    sendReady()
end)

-- resursa pornita/repornita cand jucatorul e deja in joc
CreateThread(function()
    while not NetworkIsPlayerActive(PlayerId()) do Wait(500) end
    Wait(1500)
    sendReady()
end)

-- ---------------- date de la server ----------------
local firstData = true
Settings = {}
RegisterNetEvent('consta:data', function(d)
    Data = d
    Settings = d.settings or {}
    TriggerEvent('consta_chat:settings', { size = Settings.chatSize or 1.0 })
    DisplayRadar(Settings.showMinimap ~= false)
    Nui('data', d)
    if firstData then
        firstData = false
        if not d.look then
            -- prima intrare: iti faci personajul
            CreateThread(function() Wait(800) StartCreator(nil) end)
        else
            ApplyLook(d.look)
        end
    end
end)

RegisterNetEvent('consta:xp', function(amount, reason)
    Nui('xp', { amount = amount, reason = reason })
    PlaySoundFrontend(-1, 'PICK_UP', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
end)

RegisterNetEvent('consta:levelup', function(info)
    Nui('levelup', info)
    PlaySoundFrontend(-1, 'RANK_UP', 'HUD_AWARDS', true)
    if CinematicLevelUp then CinematicLevelUp() end
end)

RegisterNetEvent('consta:notify', function(msg, kind)
    ClientNotify(msg, kind)
end)

RegisterNetEvent('consta:result', function(r)
    Nui('result', r)
    OpenFocus()
end)

RegisterNUICallback('close', function(_, cb)
    CloseFocus()
    cb('ok')
end)

-- ---------------- HUD: o data pe secunda ----------------
CreateThread(function()
    while true do
        local now = GetCloudTimeAsInt()
        Nui('tick', {
            online = GlobalState.cs_online or 1,
            slots = GlobalState.cs_slots or 10,
            nextEvent = math.max(0, (GlobalState.cs_nextEventAt or now) - now),
            dropActive = GlobalState.cs_dropActive == true,
            event = GlobalState.cs_event or false,
            hidden = IsPauseMenuActive() or IsScreenFadedOut(),
        })
        Wait(1000)
    end
end)

-- vitalele, locatia si vitezometrul pentru HUD (de 5 ori pe secunda)
CreateThread(function()
    while true do
        local ped = PlayerPedId()
        local pid = PlayerId()
        local c = GetEntityCoords(ped)
        local maxHp = GetEntityMaxHealth(ped) - 100
        local s1 = GetStreetNameAtCoord(c.x, c.y, c.z)
        local zoneLabel = GetLabelText(GetNameOfZone(c.x, c.y, c.z))
        local v = {
            hp = maxHp > 0 and math.max(0, GetEntityHealth(ped) - 100) / maxHp or 0,
            ar = GetPedArmour(ped) / 100.0,
            st = 1.0 - (GetPlayerSprintStaminaRemaining(pid) / 100.0),
            heading = GetGameplayCamRot(2).z % 360,
            street = GetStreetNameFromHashKey(s1),
            zone = zoneLabel ~= 'NULL' and zoneLabel or '',
        }
        v.id = GetPlayerServerId(pid)
        local wh = GetSelectedPedWeapon(ped)
        if wh ~= GetHashKey('WEAPON_UNARMED') and IsPedArmed(ped, 4) then
            local _, clip = GetAmmoInClip(ped, wh)
            v.weapon = { name = WeaponLabel and WeaponLabel(wh) or 'Arma', clip = clip or 0, total = GetAmmoInPedWeapon(ped, wh) or 0 }
        end
        local veh = GetVehiclePedIsIn(ped, false)
        if veh ~= 0 then
            local lbl = GetLabelText(GetDisplayNameFromVehicleModel(GetEntityModel(veh)))
            v.car = {
                speed = GetEntitySpeed(veh) * 3.6, rpm = GetVehicleCurrentRpm(veh), gear = GetVehicleCurrentGear(veh),
                engine = GetVehicleEngineHealth(veh), name = lbl ~= 'NULL' and lbl or '',
            }
        end
        Nui('vitals', v)
        Wait(veh ~= 0 and 100 or 250)
    end
end)

-- vremea si ora puse de admini (/weather, /time)
CreateThread(function()
    while true do
        local w = GlobalState.cs_weather
        if CarPicShooting then w = nil end   -- la /pozemasini tinem soare si pranz
        if w and w ~= '' then
            SetWeatherTypeNowPersist(w)
            SetOverrideWeather(w)
        end
        local h = GlobalState.cs_hour
        if h and h >= 0 and not CarPicShooting then NetworkOverrideClockTime(h, 0, 0) end
        Wait(5000)
    end
end)

-- ascundem banii si alte elemente GTA care se bat cu HUD-ul nostru
CreateThread(function()
    while true do
        HideHudComponentThisFrame(3)  -- cash
        HideHudComponentThisFrame(4)  -- MP cash
        HideHudComponentThisFrame(13) -- cash change
        HideHudComponentThisFrame(2) HideHudComponentThisFrame(20) HideHudComponentThisFrame(22) -- arma si gloantele din GTA (le avem in HUD)
        DisplayAmmoThisFrame(false)
        HideHudComponentThisFrame(6) HideHudComponentThisFrame(7) HideHudComponentThisFrame(8) HideHudComponentThisFrame(9) -- numele masinii, zona, strada (le avem in HUD)
        Wait(0)
    end
end)

-- ---------------- comenzi utile ----------------
RegisterCommand('coords', function()
    local ped = PlayerPedId()
    local c = GetEntityCoords(ped)
    local h = GetEntityHeading(ped)
    local text = ('vector4(%.2f, %.2f, %.2f, %.1f)'):format(c.x, c.y, c.z, h)
    TriggerEvent('chat:addMessage', { args = { 'Coordonate', text } })
    print(text)
end, false)

-- numele armelor pentru HUD (din config, apoi numele din joc)
local wLabels = nil
function WeaponLabel(hash)
    if not wLabels then
        wLabels = {}
        for id, w in pairs(Config.Weapons or {}) do wLabels[GetHashKey(w.hash or id)] = w.label end
    end
    return wLabels[hash] or 'Arma'
end

-- editorul de HUD: muti bucatile cu mouse-ul, se salveaza pe cont
RegisterCommand('hudedit', function()
    if MenuOpen then CloseFocus() Wait(100) end
    Nui('hudEdit', { pos = Settings.hudPos or {} })
    OpenFocus()
end, false)
RegisterNUICallback('hudEditDone', function(d, cb)
    cb('ok')
    CloseFocus()
    if d.save and type(d.pos) == 'table' then
        Settings.hudPos = d.pos
        TriggerServerEvent('consta:saveSettings', Settings)
        ClientNotify('Pozitia HUD-ului a fost salvata.', 'success')
    end
end)
RegisterNUICallback('hudEditOpen', function(_, cb) cb('ok') CreateThread(function() ExecuteCommand('hudedit') end) end)
TriggerEvent('chat:addSuggestion', '/hudedit', 'Muta bucatile HUD-ului unde vrei')

RegisterCommand('hud', function()
    Nui('toggleHud', nil)
end, false)

TriggerEvent('chat:addSuggestion', '/zilnic', 'Ia recompensa zilnica')
TriggerEvent('chat:addSuggestion', '/anuleaza', 'Opreste misiunea sau cursa pornita')
TriggerEvent('chat:addSuggestion', '/coords', 'Iti arata coordonatele (pentru config)')
TriggerEvent('chat:addSuggestion', '/hud', 'Ascunde / arata HUD-ul')
TriggerEvent('chat:addSuggestion', '/level', 'Nivelul, XP-ul si banii tai')

-- ---------------- 0.22.3: cursorul nu mai ramane blocat ----------------
-- Esc in orice meniu: inchide tot si elibereaza mouse-ul (Dev Studio ramane pe ecran, in mod liber)
RegisterNUICallback('escAll', function(_, cb)
    cb('ok')
    if not LoggedIn or Creating then return end
    TriggerEvent('consta:escAll')
    if ClosePhone then ClosePhone() end
    Nui('close', nil)
    Nui('ix', false)
    MenuOpen = false
    CursorFree = false
    UiClosedAt = GetGameTimer()
    SetNuiFocusKeepInput(false)
    SetNuiFocus(false, false)
end)

-- paza: daca pagina tine mouse-ul dar niciun meniu nu e deschis (ex. dupa F8 sau Alt+Tab), il eliberam
CreateThread(function()
    local bad = 0
    while true do
        Wait(500)
        local focused = IsNuiFocused()
        if not focused then CursorFree = false end
        if LoggedIn and not Creating and focused and not MenuOpen and not CursorFree then bad = bad + 1 else bad = 0 end
        if bad >= 3 then
            bad = 0
            SetNuiFocusKeepInput(false)
            SetNuiFocus(false, false)
            Nui('close', nil)
            print('^3[consta_rpg] cursorul ramasese blocat fara meniu: l-am eliberat^0')
        end
    end
end)
