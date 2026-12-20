-- ============================================================
--  0.8.0: telefonul pe L. Te poti misca cu el deschis (cand nu scrii).
--  Aplicatii: Mesaje, Banca, Chirp, GPS, Joburi, Arene, Raid, Clan, Garaj, Camera, Setari
-- ============================================================
local phoneOpen = false
local typing = false
local prop = nil
local camOn = false

local function anim(on)
    local ped = PlayerPedId()
    if on then
        local dict = 'cellphone@'
        RequestAnimDict(dict)
        local t = GetGameTimer()
        while not HasAnimDictLoaded(dict) and GetGameTimer() - t < 1000 do Wait(0) end
        local h = GetHashKey('prop_npc_phone_02')
        RequestModel(h)
        t = GetGameTimer()
        while not HasModelLoaded(h) and GetGameTimer() - t < 1000 do Wait(0) end
        if HasModelLoaded(h) and not prop then
            local c = GetEntityCoords(ped)
            prop = CreateObject(h, c.x, c.y, c.z + 0.2, true, true, false)
            AttachEntityToEntity(prop, ped, GetPedBoneIndex(ped, 28422), 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, true, true, false, true, 1, true)
            SetModelAsNoLongerNeeded(h)
        end
        if not IsPedInAnyVehicle(ped, false) then TaskPlayAnim(ped, dict, 'cellphone_text_in', 4.0, -1, -1, 50, 0, false, false, false) end
    else
        if prop and DoesEntityExist(prop) then DeleteEntity(prop) end
        prop = nil
        StopAnimTask(ped, 'cellphone@', 'cellphone_text_in', 1.0)
    end
end

local function focus()
    SetNuiFocus(true, true)
    SetNuiFocusKeepInput(not typing)
end

function ClosePhone()
    if not phoneOpen then return end
    phoneOpen = false
    typing = false
    SetNuiFocusKeepInput(false)
    SetNuiFocus(false, false)
    MenuOpen = false
    Nui('phone', false)
    anim(false)
end

local function openPhone()
    if phoneOpen then return ClosePhone() end
    if MenuOpen or Creating or Dead or not LoggedIn or not Data or IsPauseMenuActive() or InArena then return end
    phoneOpen = true
    MenuOpen = true
    Nui('phone', { open = true, hour = GetClockHours(), minute = GetClockMinutes(), level = Data.level })
    focus()
    anim(true)
    TriggerServerEvent('consta:phoneData')
end

RegisterCommand('ck_phone', openPhone, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste

-- cu telefonul deschis: mergi, dar nu tragi si nu misti camera cu mouse-ul
CreateThread(function()
    while true do
        if phoneOpen then
            DisableControlAction(0, 1, true) DisableControlAction(0, 2, true)
            DisableControlAction(0, 24, true) DisableControlAction(0, 25, true) DisableControlAction(0, 140, true)
            DisableControlAction(0, 141, true) DisableControlAction(0, 142, true) DisableControlAction(0, 257, true)
            DisableControlAction(0, 263, true) DisableControlAction(0, 200, true) DisableControlAction(0, 199, true)
            DisableControlAction(0, 245, true)
            if IsEntityDead(PlayerPedId()) then ClosePhone() end
            Wait(0)
        else
            Wait(300)
        end
    end
end)

-- ceasul de pe telefon (ora din joc)
CreateThread(function()
    while true do
        if phoneOpen then Nui('phoneClock', { hour = GetClockHours(), minute = GetClockMinutes() }) end
        Wait(2000)
    end
end)

RegisterNUICallback('phoneTyping', function(d, cb)
    typing = d.on and true or false
    if phoneOpen then focus() end
    cb('ok')
end)
RegisterNUICallback('phoneClose', function(_, cb) ClosePhone() cb('ok') end)
RegisterNUICallback('phoneSend', function(d, cb) TriggerServerEvent('consta:phoneSend', d.to, d.text) cb('ok') end)
RegisterNUICallback('phoneContact', function(d, cb) TriggerServerEvent('consta:phoneContact', d.handle, d.label, d.remove) cb('ok') end)
RegisterNUICallback('phoneChirp', function(d, cb) TriggerServerEvent('consta:phoneChirp', d.text) cb('ok') end)
RegisterNUICallback('phoneTransfer', function(d, cb) TriggerServerEvent('consta:phoneTransfer', d.to, d.amount) cb('ok') end)
RegisterNUICallback('phoneSettings', function(d, cb) TriggerServerEvent('consta:phoneSettings', d) cb('ok') end)

-- GPS: punctul ales pe harta
local function gpsList()
    local l = { { name = 'Hub CONSTA', sub = 'Legion Square', c = Config.Hub.spawn, icon = 'star' } }
    for k, p in pairs(Config.Points) do l[#l + 1] = { name = p.label, sub = 'Hub', c = p.coords, icon = 'pin' } end
    for _, h in ipairs(Config.Houses) do
        if Data and Data.houses and Data.houses[h.id] then l[#l + 1] = { name = h.name, sub = 'Casa ta', c = h.door, icon = 'box' } end
    end
    for _, b in ipairs(Config.CraftBenches) do l[#l + 1] = { name = b.name, sub = 'Atelier de crafting', c = b.coords, icon = 'wrench' } end
    for _, h in ipairs(Config.Death.hospitals) do l[#l + 1] = { name = 'Spitalul ' .. h.name, sub = 'Spital', c = h.coords, icon = 'heart' } end
    if PersonalVehicle and DoesEntityExist(PersonalVehicle) then
        local c = GetEntityCoords(PersonalVehicle)
        l[#l + 1] = { name = 'Masina mea', sub = 'Unde ai lasat-o', c = c, icon = 'car' }
    end
    local out = {}
    local me = GetEntityCoords(PlayerPedId())
    for i, x in ipairs(l) do out[i] = { i = i, name = x.name, sub = x.sub, icon = x.icon, km = math.floor(#(me - vector3(x.c.x, x.c.y, x.c.z)) / 100) / 10, x = x.c.x, y = x.c.y } end
    table.sort(out, function(a, b) return a.km < b.km end)
    return out
end
RegisterNUICallback('phoneGps', function(_, cb) cb(gpsList()) end)
RegisterNUICallback('phoneWaypoint', function(d, cb)
    SetNewWaypoint(d.x + 0.0, d.y + 0.0)
    PlaySoundFrontend(-1, 'WAYPOINT_SET', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
    ClientNotify('GPS setat: ' .. tostring(d.name or ''), 'info')
    cb('ok')
end)

-- aplicatiile care deschid meniurile de pe server
RegisterNUICallback('phoneApp', function(d, cb)
    cb('ok')
    local a = d.app
    if a == 'camera' then
        ClosePhone()
        CreateThread(function()
            camOn = true
            CreateMobilePhone(0)
            CellCamActivate(true, true)
            local selfie = false
            ClientNotify('Camera: Sus = selfie · Enter = poza (tasta F12 din Steam/FiveM) · Backspace = iesi', 'info')
            while camOn do
                if IsControlJustPressed(0, 27) then selfie = not selfie Citizen.InvokeNative(0x2491A93618B7D838, selfie) end
                if IsControlJustPressed(0, 177) or IsEntityDead(PlayerPedId()) then camOn = false end
                HideHudComponentThisFrame(7) HideHudComponentThisFrame(8) HideHudComponentThisFrame(9) HideHudComponentThisFrame(6) HideHudComponentThisFrame(19)
                HideHudAndRadarThisFrame()
                Wait(0)
            end
            DestroyMobilePhone()
            CellCamActivate(false, false)
        end)
        return
    end
    ClosePhone()
    if a == 'jobs' then TriggerServerEvent('consta:jobInfo')
    elseif a == 'arena' then TriggerServerEvent('consta:arenaInfo')
    elseif a == 'raid' then TriggerServerEvent('consta:raidInfo')
    elseif a == 'garage' then ExecuteCommand('ck_garage')
    elseif a == 'clan' then SetTimeout(100, function() ExecuteCommand('ck_menuclan') end)
    elseif a == 'daily' then ExecuteCommand('zilnic')
    elseif a == 'faction' then SetTimeout(100, function() ExecuteCommand('ck_menufaction') end) end
end)

-- mesaje / postari noi: ajung si cu telefonul inchis (notificare mica)
RegisterNetEvent('consta:phoneData', function(d) Nui('phoneData', d) end)
RegisterNetEvent('consta:phoneMsg', function(m)
    Nui('phoneMsg', m)
    if m.inc then
        if not (Data and Data.phone and Data.phone.silent) then PlaySoundFrontend(-1, 'Text_Arrive_Tone', 'Phone_SoundSet_Default', true) end
    end
end)
RegisterNetEvent('consta:phoneChirpNew', function(p) Nui('phoneChirp', p) end)
RegisterNetEvent('consta:phoneBank', function(b) Nui('phoneBank', b) end)
RegisterNetEvent('consta:phoneContacts', function(c) Nui('phoneContacts', c) end)
RegisterNetEvent('consta:phoneError', function(msg) Nui('phoneError', msg) end)
AddEventHandler('onResourceStop', function(res) if res == GetCurrentResourceName() and prop and DoesEntityExist(prop) then DeleteEntity(prop) end end)
