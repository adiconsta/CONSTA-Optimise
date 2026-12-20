-- ============================================================
--  M = meniul principal (profil, battlepass, teleport, magazin, taste)
--  I = inventar   K = garaj + tuner
--  Tastele se pot schimba din Setari GTA › Taste › FiveM.
-- ============================================================
PersonalModel = nil
local tuneSaved = nil   -- tuning-ul salvat al masinii din tuner (pentru renuntare)
local tuneVeh = nil

local KEYS = {
    { key = 'M', what = 'Meniul principal' }, { key = 'I', what = 'Inventar (trage cu mouse-ul)' }, { key = '1 - 5', what = 'Bara rapida' }, { key = 'K', what = 'Garaj si tuner' }, { key = 'L', what = 'Telefon: mesaje, banca, Chirp, GPS, camera' }, { key = 'Z', what = 'Arata cursorul daca nu apare intr-un meniu' },
    { key = 'Alt (tii)', what = 'Contur pe masini, oameni, bancomate: click pe ele' }, { key = 'Y', what = 'Meniul tau: animatii, inventar, garaj, telefon' }, { key = 'E', what = 'Interactiune (hub, lada)' }, { key = '/e', what = 'Animatii (X opreste)' }, { key = 'E / G (cazut)', what = 'Spital / cheama un medic' }, { key = 'T', what = 'Chat' }, { key = '↑ / ↓', what = 'In chat: ultimele mesaje scrise' },
    { key = 'E la usa', what = 'Case: cumperi, intri, suni la usa (Y / N deschizi)' }, { key = '/parola', what = 'Schimbi parola contului' }, { key = '/c mesaj', what = 'Chat de clan (meniul M › Clan)' }, { key = 'Atelier (E)', what = 'Crafting din materiale' }, { key = '/zilnic', what = 'Recompensa zilnica' }, { key = '/personaj', what = 'Schimbi aspectul' }, { key = '/ticket', what = 'Ceri ajutor de la staff' },
    { key = '/masina <nume>', what = 'Scoti o masina din garaj' }, { key = '/parcheaza', what = 'Parchezi masina scoasa' }, { key = '/anuleaza', what = 'Opresti misiunea / cursa' },
    { key = '/joburi', what = 'Centrul de joburi' }, { key = '/arena', what = 'Arene PvP' }, { key = '/raid', what = 'Raid co-op' }, { key = '/iesi', what = 'Iesi din arena / raid' },
    { key = '/hud', what = 'Ascunzi HUD-ul' }, { key = '/level', what = 'Nivel, XP, bani' }, { key = '/coords', what = 'Coordonatele tale' },
}

local function vehLabel(model)
    for _, v in ipairs(Config.Vehicles) do if v.model == model then return v.name, v.rar end end
    for _, v in ipairs(Config.CrateCars or {}) do if v.model == model then return v.name, v.rar end end
    for _, t in ipairs(Config.Battlepass.tiers) do if t.vehicle == model then return t.name or model, 'Legendar' end end
    local lbl = GetLabelText(GetDisplayNameFromVehicleModel(GetHashKey(model)))
    return (lbl and lbl ~= 'NULL') and lbl or model, 'Comun'
end

local function vehStats(model)
    local h = GetHashKey(model)
    local speed = GetVehicleModelEstimatedMaxSpeed(h) * 3.6
    return {
        speed = math.floor(speed),
        speedPct = math.min(100, math.floor(speed / 3.2)),
        accel = math.min(100, math.floor(GetVehicleModelAcceleration(h) * 220)),
        brake = math.min(100, math.floor(GetVehicleModelMaxBraking(h) * 70)),
        grip = math.min(100, math.floor(GetVehicleModelMaxTraction(h) * 36)),
    }
end

local function menuPayload(tab)
    local tiers = {}
    for i, r in ipairs(Config.Battlepass.tiers) do tiers[i] = { text = RewardText(r), big = r.vehicle ~= nil or r.title ~= nil } end
    local shop = {}
    for _, k in ipairs(Config.ItemShop) do
        local it = Config.Items[k]
        shop[#shop + 1] = { id = k, label = it.label, desc = it.desc, price = it.price, icon = it.icon, img = it.img, rar = it.rar }
    end
    local tps = {}
    for i, t in ipairs(Config.Teleports) do tps[i] = { name = t.name, area = t.area } end
    return {
        tab = tab, data = Data, keys = KEYS, binds = KeyBinds and KeyBinds() or nil, teleports = tps, shop = shop, items = Config.Items, weapons = Config.Weapons, maxEquipped = Config.MaxEquipped,
        bp = { name = Config.Battlepass.name, tierXp = Config.Battlepass.tierXp, tiers = tiers },
        cooldown = Config.TeleportCooldown,
    }
end

local function blocked()
    return Creating or IsPauseMenuActive() or IsNuiFocused() and not MenuOpen
end

-- portretul personajului pentru meniul M (imagine facuta de joc)
local headshot, headshotTxd = nil, nil
local function portrait()
    if headshot then UnregisterPedheadshot(headshot) headshot = nil end
    local h = RegisterPedheadshotTransparent(PlayerPedId())
    local t = GetGameTimer()
    while not IsPedheadshotReady(h) and GetGameTimer() - t < 1500 do Wait(0) end
    if not IsPedheadshotReady(h) then UnregisterPedheadshot(h) return nil end
    headshot = h
    local txd = GetPedheadshotTxdString(h)
    return ('https://nui-img/%s/%s'):format(txd, txd)
end

local function openBig(tab)
    if blocked() then return end
    if MenuOpen then CloseFocus() return end
    local p = menuPayload(tab)
    Nui('big', p)
    OpenFocus()
    CreateThread(function()
        local img = portrait()
        if img then Nui('bigPortrait', img) end
    end)
end

local function garagePayload()
    local list = {}
    for _, m in ipairs(Data and Data.vehicles or {}) do
        local name, rar = vehLabel(m)
        list[#list + 1] = { model = m, name = name, rar = rar, stats = vehStats(m), out = PersonalModel == m and PersonalVehicle and DoesEntityExist(PersonalVehicle),
            plate = Data and Data.plates and Data.plates[m] or 'CONSTA', class = GetLabelText('VEH_CLASS_' .. GetVehicleClassFromName(GetHashKey(m))) }
    end
    local ped = PlayerPedId()
    local veh = GetVehiclePedIsIn(ped, false)
    local canTune = PersonalVehicle and veh == PersonalVehicle and GetPedInVehicleSeat(veh, -1) == ped
    -- masina in care esti apare prima (si e selectata)
    if veh ~= 0 and PersonalVehicle and veh == PersonalVehicle and PersonalModel then
        for i, c in ipairs(list) do
            if c.model == PersonalModel then table.remove(list, i) c.current = true table.insert(list, 1, c) break end
        end
    end
    return { list = list, money = Data and Data.money or 0, repair = Config.RepairPrice, canTune = canTune and PersonalModel or false }
end

RegisterCommand('ck_menu', function() openBig('profile') end, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste
RegisterCommand('ck_menuclan', function() openBig('clan') end, false)
-- deschide M pe un tab (sau schimba tabul daca M e deja deschis)
function OpenHub(tab)
    if MenuOpen then Nui('hubTab', tab) return end
    openBig(tab)
end
RegisterCommand('ck_menufaction', function() openBig('faction') end, false)
RegisterCommand('ck_garage', function()
    if blocked() then return end
    if MenuOpen then CloseFocus() return end
    Nui('garage', garagePayload())
    OpenFocus()
end, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste

-- datele noi ajung si in meniul deschis
RegisterNetEvent('consta:data', function(d)
    if MenuOpen then Nui('bigUpdate', d) end
end)

-- ---------------- callback-uri ----------------
RegisterNUICallback('useItem', function(d, cb) cb('ok') if UseItemChecked then UseItemChecked(d.id) else TriggerServerEvent('consta:useItem', d.id) end end)
RegisterNUICallback('buyItem', function(d, cb) TriggerServerEvent('consta:buyItem', d.id, d.count) cb('ok') end)
RegisterNUICallback('claimTier', function(d, cb) TriggerServerEvent('consta:claimTier', d.tier) cb('ok') end)
RegisterNUICallback('daily', function(_, cb) ExecuteCommand('zilnic') cb('ok') end)
RegisterNUICallback('openActivity', function(d, cb)
    CloseFocus()
    local ev = ({ jobs = 'consta:jobInfo', arena = 'consta:arenaInfo', raid = 'consta:raidInfo' })[d.kind]
    if ev then TriggerServerEvent(ev) elseif d.kind == 'missions' then ClientNotify('Misiunile si cursele le gasesti in hub (Legion Square).', 'info') end
    cb('ok')
end)
RegisterNUICallback('openCreator', function(_, cb) CloseFocus() ExecuteCommand('personaj') cb('ok') end)
RegisterNUICallback('teleport', function(d, cb)
    if IsActivityRunning() then ClientNotify('Nu te poti teleporta in timpul unei activitati.', 'error') return cb('ok') end
    CloseFocus()
    TriggerServerEvent('consta:teleport', d.index)
    cb('ok')
end)
RegisterNUICallback('garageSpawn', function(d, cb)
    if IsActivityRunning() then ClientNotify('Termina intai activitatea pornita.', 'error') return cb('ok') end
    CloseFocus()
    TriggerServerEvent('consta:garageSpawn', d.model)
    cb('ok')
end)
RegisterNUICallback('garagePark', function(_, cb)
    CloseFocus()
    ExecuteCommand('parcheaza')
    cb('ok')
end)
RegisterNUICallback('garageRepair', function(_, cb)
    CloseFocus()
    if not PersonalVehicle or not DoesEntityExist(PersonalVehicle) then ClientNotify('Scoate intai o masina din garaj.', 'error') return cb('ok') end
    TriggerServerEvent('consta:repairVehicle')
    cb('ok')
end)

-- ---------------- teleport ----------------
RegisterNetEvent('consta:doTeleport', function(t)
    local ped = PlayerPedId()
    local veh = GetVehiclePedIsIn(ped, false)
    local ent = (veh ~= 0 and GetPedInVehicleSeat(veh, -1) == ped) and veh or ped
    DoScreenFadeOut(300)
    Wait(350)
    RequestCollisionAtCoord(t.x, t.y, t.z)
    SetEntityCoords(ent, t.x, t.y, t.z, false, false, false, false)
    SetEntityHeading(ent, t.w or 0.0)
    local limit = GetGameTimer() + 2500
    while not HasCollisionLoadedAroundEntity(ent) and GetGameTimer() < limit do Wait(50) end
    DoScreenFadeIn(500)
    ClientNotify('Bine ai venit: ' .. t.name, 'info')
end)

-- ---------------- garaj: masina apare langa tine ----------------
local function spawnPoint()
    local ped = PlayerPedId()
    local p = GetEntityCoords(ped)
    local ok, node, heading = GetClosestVehicleNodeWithHeading(p.x, p.y, p.z, 1, 3.0, 0)
    if ok and #(node - p) < 40.0 then return vector4(node.x, node.y, node.z, heading) end
    local f = GetOffsetFromEntityInWorldCoords(ped, 0.0, 4.0, 0.0)
    return vector4(f.x, f.y, f.z, GetEntityHeading(ped) + 90.0)
end

RegisterNetEvent('consta:garageSpawn', function(model, tune)
    if GetVehiclePedIsIn(PlayerPedId(), false) ~= 0 and GetVehiclePedIsIn(PlayerPedId(), false) ~= PersonalVehicle then
        return ClientNotify('Coboara intai din masina in care esti.', 'error')
    end
    DeleteVeh(PersonalVehicle)
    PersonalVehicle = SpawnVehicle(model, spawnPoint(), true)
    if PersonalVehicle then
        PersonalModel = model
        ApplyTune(PersonalVehicle, tune)
        local plate = Data and Data.plates and Data.plates[model]
        if plate then SetVehicleNumberPlateText(PersonalVehicle, plate) end
        ClientNotify((vehLabel(model)) .. ' e gata. Drum bun!', 'success')
    end
end)

RegisterCommand('masina', function(_, args)
    local q = (args[1] or ''):lower()
    if q == '' then return ExecuteCommand('ck_garage') end
    for _, m in ipairs(Data and Data.vehicles or {}) do
        local name = (vehLabel(m)):lower()
        if m == q or name:find(q, 1, true) then
            if IsActivityRunning() then return ClientNotify('Termina intai activitatea pornita.', 'error') end
            return TriggerServerEvent('consta:garageSpawn', m)
        end
    end
    ClientNotify('Nu ai masina „' .. q .. '” in garaj. Apasa K ca sa le vezi.', 'error')
end, false)

RegisterCommand('parcheaza', function()
    if PersonalVehicle and DoesEntityExist(PersonalVehicle) then
        DeleteVeh(PersonalVehicle)
        PersonalVehicle, PersonalModel = nil, nil
        ClientNotify('Masina a fost parcata in garaj.', 'success')
    else
        ClientNotify('Nu ai nicio masina scoasa.', 'info')
    end
end, false)

-- ---------------- tuner ----------------
function ApplyTune(veh, t)
    if type(t) ~= 'table' or not veh or not DoesEntityExist(veh) then return end
    SetVehicleModKit(veh, 0)
    local function mod(kind, lvl)
        local n = GetNumVehicleMods(veh, kind)
        if lvl and lvl > 0 and n > 0 then SetVehicleMod(veh, kind, math.min(lvl - 1, n - 1), false) else RemoveVehicleMod(veh, kind) end
    end
    mod(11, t.engine); mod(12, t.brakes); mod(13, t.trans); mod(15, t.susp); mod(16, t.armor)
    ToggleVehicleMod(veh, 18, t.turbo == true)
    ToggleVehicleMod(veh, 22, t.xenon == true)
    if t.color1 then SetVehicleColours(veh, t.color1, t.color2 or t.color1) end
    SetVehicleWindowTint(veh, t.tint or 0)
    for i = 0, 3 do SetVehicleNeonLightEnabled(veh, i, t.neon == true) end
    if type(t.neonColor) == 'table' then SetVehicleNeonLightsColour(veh, t.neonColor[1] or 61, t.neonColor[2] or 214, t.neonColor[3] or 245) end
    if (t.wheels or -1) >= 0 and GetNumVehicleMods(veh, 23) > 0 then SetVehicleMod(veh, 23, math.min(t.wheels, GetNumVehicleMods(veh, 23) - 1), false) else RemoveVehicleMod(veh, 23) end
    if (t.spoiler or -1) >= 0 and GetNumVehicleMods(veh, 0) > 0 then SetVehicleMod(veh, 0, math.min(t.spoiler, GetNumVehicleMods(veh, 0) - 1), false) else RemoveVehicleMod(veh, 0) end
end

local function currentTune(veh)
    SetVehicleModKit(veh, 0)
    local c1, c2 = GetVehicleColours(veh)
    local function lvl(kind) return GetVehicleMod(veh, kind) + 1 end
    local r, g, b = GetVehicleNeonLightsColour(veh)
    return {
        engine = lvl(11), brakes = lvl(12), trans = lvl(13), susp = lvl(15), armor = lvl(16),
        turbo = IsToggleModOn(veh, 18), xenon = IsToggleModOn(veh, 22), color1 = c1, color2 = c2,
        tint = math.max(0, GetVehicleWindowTint(veh)), neon = IsVehicleNeonLightEnabled(veh, 0), neonColor = { r, g, b },
        wheels = GetVehicleMod(veh, 23), spoiler = GetVehicleMod(veh, 0),
    }
end

RegisterNUICallback('tuneOpen', function(_, cb)
    local ped = PlayerPedId()
    local veh = GetVehiclePedIsIn(ped, false)
    if not PersonalVehicle or veh ~= PersonalVehicle then ClientNotify('Urca la volanul masinii tale ca s-o tunezi.', 'error') return cb('ok') end
    tuneVeh = veh
    tuneSaved = currentTune(veh)
    SetVehicleModKit(veh, 0)
    local defs = {}
    for key, def in pairs(Config.Tune) do
        if type(def) == 'table' then defs[#defs + 1] = { key = key, label = def.label, max = def.max, price = def.price } end
    end
    table.sort(defs, function(a, b) return a.price < b.price end)
    Nui('tuner', {
        model = PersonalModel, name = (vehLabel(PersonalModel)), current = tuneSaved, defs = defs, paints = Config.Paints,
        cosmetic = Config.Tune.cosmetic, wheelsMax = GetNumVehicleMods(veh, 23) - 1, spoilerMax = GetNumVehicleMods(veh, 0) - 1,
        money = Data and Data.money or 0,
    })
    cb('ok')
end)

RegisterNUICallback('tunePreview', function(t, cb)
    if tuneVeh and DoesEntityExist(tuneVeh) then ApplyTune(tuneVeh, t) end
    TriggerServerEvent('consta:tuneQuote', PersonalModel, t)
    cb('ok')
end)

RegisterNetEvent('consta:tuneQuote', function(cost) Nui('tuneQuote', cost) end)

RegisterNUICallback('tuneBuy', function(t, cb)
    TriggerServerEvent('consta:buyTune', PersonalModel, t)
    cb('ok')
end)

RegisterNetEvent('consta:tuneResult', function(ok, t)
    if tuneVeh and DoesEntityExist(tuneVeh) then ApplyTune(tuneVeh, t) end
    if ok then tuneSaved = t end
    Nui('tuneDone', ok)
end)

RegisterNUICallback('tuneCancel', function(_, cb)
    if tuneVeh and DoesEntityExist(tuneVeh) and tuneSaved then ApplyTune(tuneVeh, tuneSaved) end
    cb('ok')
end)

-- ---------------- efectele itemelor ----------------
local function inVehicle()
    local veh = GetVehiclePedIsIn(PlayerPedId(), false)
    return veh ~= 0 and veh or nil
end

RegisterNetEvent('consta:itemEffect', function(kind, label, item)
    local ped = PlayerPedId()
    local function refund(msg)
        if item then TriggerServerEvent('consta:itemRefund', item) end
        ClientNotify(msg .. ' (ai primit itemul inapoi)', 'error')
    end
    local msg = label .. ' folosit.'
    if kind == 'heal' then
        SetEntityHealth(ped, GetEntityMaxHealth(ped))
        msg = 'Te-ai bandajat: viata e plina.'
    elseif kind == 'snack' then
        SetEntityHealth(ped, math.min(GetEntityMaxHealth(ped), GetEntityHealth(ped) + 40))
        msg = 'Ai mancat: +40 viata.'
    elseif kind == 'armor' then
        SetPedArmour(ped, 100)
        msg = 'Ti-ai pus vesta: armura plina.'
    elseif kind == 'speed' then
        ItemFx.speedUntil = GetGameTimer() + 90000
        SetRunSprintMultiplierForPlayer(PlayerId(), 1.35)
        SetSwimMultiplierForPlayer(PlayerId(), 1.35)
        AnimpostfxPlay('FocusIn', 0, false)
        SetTimeout(90000, function()
            SetRunSprintMultiplierForPlayer(PlayerId(), 1.0)
            SetSwimMultiplierForPlayer(PlayerId(), 1.0)
            ClientNotify('Efectul bauturii energizante s-a terminat.', 'info')
        end)
        msg = 'Alergi si inoti mai repede 90 de secunde.'
    elseif kind == 'repair' then
        local veh = NearVehicleForRepair and NearVehicleForRepair(5.0) or inVehicle() or PersonalVehicle
        if not veh or not DoesEntityExist(veh) then return refund('Nu esti langa o masina.') end
        local inside = GetVehiclePedIsIn(ped, false) == veh
        if not inside then
            TaskTurnPedToFaceEntity(ped, veh, 600) Wait(600)
            SetVehicleDoorOpen(veh, 4, false, false)
            TaskStartScenarioInPlace(ped, 'PROP_HUMAN_BUM_BIN', 0, true)
        end
        Nui('craftProgress', { label = 'Repari masina', seconds = inside and 3 or 5, times = 1 })
        Wait(inside and 3000 or 5000)
        Nui('craftDone', {})
        ClearPedTasks(ped)
        SetVehicleFixed(veh)
        SetVehicleDeformationFixed(veh)
        SetVehicleEngineHealth(veh, 1000.0)
        SetVehicleBodyHealth(veh, 1000.0)
        SetVehiclePetrolTankHealth(veh, 1000.0)
        SetVehicleUndriveable(veh, false)
        SetVehicleDirtLevel(veh, 0.0)
        SetVehicleDoorShut(veh, 4, false)
        msg = 'Masina e reparata ca noua.'
    elseif kind == 'nitro' then
        local veh = inVehicle()
        if not veh or GetPedInVehicleSeat(veh, -1) ~= ped then return refund('Nu esti la volanul unei masini.') end
        ItemFx.nitroUntil = GetGameTimer() + 10000
        CreateThread(function()
            AnimpostfxPlay('RaceTurbo', 0, false)
            while GetGameTimer() < ItemFx.nitroUntil and GetVehiclePedIsIn(PlayerPedId(), false) == veh do
                SetVehicleCheatPowerIncrease(veh, 2.0)
                Wait(0)
            end
            ItemFx.nitroUntil = 0
            AnimpostfxStop('RaceTurbo')
        end)
        msg = 'Nitro pornit: putere dubla 10 secunde!'
    elseif kind == 'parachute' then
        GiveWeaponToPed(ped, GetHashKey('GADGET_PARACHUTE'), 1, false, true)
        msg = 'Ai parasuta pe tine. O deschizi in aer cu F.'
    elseif kind == 'fireworks' then
        CreateThread(function()
            local asset = 'scr_indep_fireworks'
            RequestNamedPtfxAsset(asset)
            local t = GetGameTimer() + 5000
            while not HasNamedPtfxAssetLoaded(asset) and GetGameTimer() < t do Wait(25) end
            local fx = { 'scr_indep_firework_starburst', 'scr_indep_firework_shotburst', 'scr_indep_firework_trailburst' }
            for i = 1, 8 do
                local c = GetEntityCoords(PlayerPedId())
                UseParticleFxAssetNextCall(asset)
                StartParticleFxNonLoopedAtCoord(fx[(i % #fx) + 1], c.x + math.random(-12, 12), c.y + math.random(-12, 12), c.z + 25.0 + math.random(0, 10), 0.0, 0.0, 0.0, 1.0, false, false, false)
                Wait(600)
            end
        end)
        msg = 'Ai aprins artificiile!'
    end
    ClientNotify(msg, 'success')
end)

RegisterNetEvent('consta:boxOpened', function(text)
    -- aceeasi fereastra animata ca la cufere (cu cursor, se inchide singura dupa 10 s)
    TriggerEvent('consta:chestOpened', { name = 'Cutie misterioasa', items = { { text = text, r = 'Legendar' } } })
end)

TriggerEvent('chat:addSuggestion', '/masina', 'Scoti o masina din garaj', { { name = 'nume', help = 'numele masinii (gol = garajul)' } })
TriggerEvent('chat:addSuggestion', '/parcheaza', 'Parchezi masina scoasa')

-- ---------------- 0.9.0: Contul meu + Setari din meniul M ----------------
RegisterNUICallback('accountInfo', function(_, cb) TriggerServerEvent('consta:accountInfo') cb('ok') end)
RegisterNetEvent('consta:accountInfo', function(d) Nui('accountInfo', d) end)
RegisterNUICallback('changePassword', function(d, cb) TriggerServerEvent('consta:changePassword', d.old, d.new) cb('ok') end)
RegisterNetEvent('consta:passwordResult', function(ok) Nui('passwordResult', ok) end)
RegisterNUICallback('saveSettings', function(d, cb) TriggerServerEvent('consta:saveSettings', d) cb('ok') end)
RegisterNUICallback('previewSettings', function(d, cb)
    TriggerEvent('consta_chat:settings', { size = tonumber(d.chatSize) or 1.0 })
    DisplayRadar(d.showMinimap ~= false)
    cb('ok')
end)
