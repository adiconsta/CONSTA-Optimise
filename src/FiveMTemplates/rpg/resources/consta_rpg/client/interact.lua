-- ============================================================
--  0.4.0: meniul radial (tii apasat Alt): optiunile depind de ce privesti
--  masina, jucator, bancomat sau tu. Plus animatii (/e) si banca.
-- ============================================================
local radialOpen = false
local target = nil       -- { kind, ent, ... } pentru actiunea aleasa
local emoteOn = false

local ATM = {}
for _, m in ipairs(Config.AtmModels) do ATM[#ATM + 1] = GetHashKey(m) end

local function camDir()
    local r = GetGameplayCamRot(2)
    local x, z = math.rad(r.x), math.rad(r.z)
    return vector3(-math.sin(z) * math.abs(math.cos(x)), math.cos(z) * math.abs(math.cos(x)), math.sin(x))
end

local function lookAt()
    local from = GetGameplayCamCoord()
    local to = from + camDir() * 9.0
    local ray = StartExpensiveSynchronousShapeTestLosProbe(from.x, from.y, from.z, to.x, to.y, to.z, 10 + 2 + 4 + 16, PlayerPedId(), 7)
    local _, hit, _, _, ent = GetShapeTestResult(ray)
    if hit == 1 and ent and ent ~= 0 and DoesEntityExist(ent) then return ent end
    return nil
end

local function nearAtm()
    local pos = GetEntityCoords(PlayerPedId())
    for _, h in ipairs(ATM) do
        local obj = GetClosestObjectOfType(pos.x, pos.y, pos.z, 1.6, h, false, false, false)
        if obj ~= 0 then return obj end
    end
    return nil
end

local function isPersonal(veh) return PersonalVehicle and veh == PersonalVehicle and DoesEntityExist(veh) end

local function emoteMenu()
    local list = {}
    for _, e in ipairs(Config.Emotes) do list[#list + 1] = { id = 'emote:' .. e.id, label = e.label, icon = 'smile' } end
    table.insert(list, 1, { id = 'emote:stop', label = 'Opreste', icon = 'stop' })
    return list
end

-- construieste roata dupa ce e in fata ta
local function buildMenu()
    local ped = PlayerPedId()
    local me = GetEntityCoords(ped)
    local veh = GetVehiclePedIsIn(ped, false)
    if veh ~= 0 then
        target = { kind = 'invehicle', ent = veh }
        local opts = {
            { id = 'engine', label = GetIsVehicleEngineRunning(veh) and 'Opreste motorul' or 'Porneste motorul', icon = 'key' },
            { id = 'windows', label = 'Geamuri', icon = 'window' },
            { id = 'inventory', label = 'Inventar', icon = 'bag' },
        }
        if isPersonal(veh) then table.insert(opts, 1, { id = 'glove', label = 'Torpedou', icon = 'box' }) end
        if GetPedInVehicleSeat(veh, -1) == ped then opts[#opts + 1] = { id = 'lights', label = 'Lumini', icon = 'bulb' } end
        return { title = GetLabelText(GetDisplayNameFromVehicleModel(GetEntityModel(veh))), sub = isPersonal(veh) and 'Masina ta' or 'Vehicul', items = opts }
    end

    local atm = nearAtm()
    if atm then
        target = { kind = 'atm', ent = atm }
        return { title = 'Bancomat', sub = 'Fleeca Bank', items = { { id = 'atm', label = 'Banca', icon = 'card' }, { id = 'inventory', label = 'Inventar', icon = 'bag' } } }
    end

    local ent = lookAt()
    if ent and #(GetEntityCoords(ent) - me) < 6.0 then
        local t = GetEntityType(ent)
        if t == 2 then
            target = { kind = 'vehicle', ent = ent }
            local opts = {}
            if isPersonal(ent) then
                local locked = GetVehicleDoorLockStatus(ent) == 2
                opts[#opts + 1] = { id = 'trunk', label = 'Portbagaj', icon = 'box' }
                opts[#opts + 1] = { id = 'lock', label = locked and 'Descuie' or 'Incuie', icon = 'lock' }
                opts[#opts + 1] = { id = 'hood', label = 'Capota', icon = 'car' }
                opts[#opts + 1] = { id = 'park', label = 'Parcheaza', icon = 'park' }
            end
            opts[#opts + 1] = { id = 'doors', label = 'Usi', icon = 'door' }
            return { title = GetLabelText(GetDisplayNameFromVehicleModel(GetEntityModel(ent))), sub = isPersonal(ent) and 'Masina ta' or 'Vehicul strain', items = opts }
        elseif t == 1 and IsPedAPlayer(ent) then
            local pl = NetworkGetPlayerIndexFromPed(ent)
            local sid = GetPlayerServerId(pl)
            target = { kind = 'player', ent = ent, sid = sid, name = GetPlayerName(pl) }
            if IsEntityDead(ent) then
                return { title = GetPlayerName(pl), sub = 'Ranit · ID ' .. sid, items = {
                    { id = 'revive', label = 'Reanimeaza (trusa medicala)', icon = 'heart' },
                    { id = 'givemoney', label = 'Da bani', icon = 'money' },
                } }
            end
            return { title = GetPlayerName(pl), sub = 'Jucator · ID ' .. sid, items = {
                { id = 'givemoney', label = 'Da bani', icon = 'money' },
                { id = 'giveitems', label = 'Da obiecte', icon = 'bag' },
                { id = 'introduce', label = 'Prezinta-te', icon = 'user' },
                { id = 'emote:salut', label = 'Saluta', icon = 'smile' },
            } }
        end
    end

    target = { kind = 'self' }
    return { title = Data and Data.name or 'Tu', sub = 'Ce faci?', items = {
        { id = 'emotes', label = 'Animatii', icon = 'smile', sub = emoteMenu() },
        { id = 'inventory', label = 'Inventar', icon = 'bag' },
        { id = 'garage', label = 'Garaj', icon = 'car' },
        { id = 'menu', label = 'Meniu', icon = 'grid' },
        { id = 'hud', label = 'Ascunde HUD', icon = 'eye' },
        { id = 'phone', label = 'Telefon', icon = 'phone', soon = true },
    } }
end

local function openRadial()
    if radialOpen or MenuOpen or Creating or IsPauseMenuActive() or IsEntityDead(PlayerPedId()) or Dead or not Data then return end
    radialOpen = true
    Nui('radial', buildMenu())
    MenuOpen = true
    SetNuiFocus(true, true)
    SetNuiFocusKeepInput(false)
end

RegisterCommand('+cs_radial', openRadial, false)
RegisterCommand('-cs_radial', function() end, false)
RegisterKeyMapping('+cs_radial', 'CONSTA: meniu de interactiune (tii apasat)', 'keyboard', 'LMENU')

local function closeRadial()
    radialOpen = false
    MenuOpen = false
    SetNuiFocus(false, false)
end

-- ---------------- animatii ----------------
local function stopEmote()
    if not emoteOn then return end
    emoteOn = false
    ClearPedTasks(PlayerPedId())
end

local function playEmote(id)
    local e
    for _, x in ipairs(Config.Emotes) do if x.id == id then e = x end end
    if not e then return ClientNotify('Animatia nu exista. Scrie /e ca sa vezi lista.', 'error') end
    local ped = PlayerPedId()
    if IsPedInAnyVehicle(ped, false) or IsActivityRunning() and (InArena or InRaid) then return ClientNotify('Nu poti face animatii acum.', 'error') end
    ClearPedTasks(ped)
    if e.scenario then
        TaskStartScenarioInPlace(ped, e.scenario, 0, true)
    else
        RequestAnimDict(e.dict)
        local t = GetGameTimer()
        while not HasAnimDictLoaded(e.dict) and GetGameTimer() - t < 2000 do Wait(0) end
        if not HasAnimDictLoaded(e.dict) then return end
        TaskPlayAnim(ped, e.dict, e.anim, 4.0, 4.0, -1, e.flag or 1, 0, false, false, false)
        RemoveAnimDict(e.dict)
    end
    emoteOn = true
    ClientNotify(e.label .. ' · X ca sa te opresti', 'info')
end

RegisterCommand('e', function(_, args)
    if not args[1] then
        local names = {}
        for _, x in ipairs(Config.Emotes) do names[#names + 1] = x.id end
        return ClientNotify('Animatii: /e ' .. table.concat(names, ', ') .. ' · sau tii Alt › Animatii', 'info')
    end
    if args[1] == 'stop' then return stopEmote() end
    playEmote(args[1])
end, false)
RegisterCommand('cs_emotestop', stopEmote, false)
RegisterKeyMapping('cs_emotestop', 'CONSTA: opreste animatia', 'keyboard', 'X')

-- ---------------- actiuni ----------------
local function toggleDoor(veh, door)
    if GetVehicleDoorAngleRatio(veh, door) > 0.1 then SetVehicleDoorShut(veh, door, false) else SetVehicleDoorOpen(veh, door, false, false) end
end

local function control(veh)
    NetworkRequestControlOfEntity(veh)
    local t = GetGameTimer()
    while not NetworkHasControlOfEntity(veh) and GetGameTimer() - t < 800 do Wait(0) NetworkRequestControlOfEntity(veh) end
end

function OpenStorage(kind, veh)
    local model = PersonalModel
    if not model or not veh or not DoesEntityExist(veh) then return end
    TriggerServerEvent('consta:storageOpen', kind, VehToNet(veh), model)
end

local ACTIONS = {
    inventory = function() ExecuteCommand('cs_inventory') end,
    garage = function() ExecuteCommand('cs_garage') end,
    menu = function() ExecuteCommand('cs_menu') end,
    hud = function() ExecuteCommand('hud') end,
    phone = function() ClientNotify('Telefonul vine in curand (F1).', 'info') end,
    engine = function()
        local v = target.ent
        SetVehicleEngineOn(v, not GetIsVehicleEngineRunning(v), false, true)
    end,
    windows = function()
        local v = target.ent
        if IsVehicleWindowIntact(v, 0) and not WindowsDown then for i = 0, 3 do RollDownWindow(v, i) end WindowsDown = true
        else for i = 0, 3 do RollUpWindow(v, i) end WindowsDown = false end
    end,
    lights = function()
        local v = target.ent
        local _, on = GetVehicleLightsState(v)
        SetVehicleLights(v, on == 1 and 1 or 3)
    end,
    glove = function() OpenStorage('glove', target.ent) end,
    trunk = function()
        local v = target.ent
        control(v)
        SetVehicleDoorOpen(v, 5, false, false)
        TrunkVehicle = v
        OpenStorage('trunk', v)
    end,
    lock = function()
        local v = target.ent
        control(v)
        local locked = GetVehicleDoorLockStatus(v) == 2
        SetVehicleDoorsLocked(v, locked and 1 or 2)
        SetVehicleLights(v, 2) Wait(150) SetVehicleLights(v, 0) Wait(150) SetVehicleLights(v, 2) Wait(150) SetVehicleLights(v, 0)
        PlaySoundFrontend(-1, locked and 'Remote_Control_Open' or 'Remote_Control_Close', 'PI_Menu_Sounds', true)
        ClientNotify(locked and 'Masina e descuiata.' or 'Masina e incuiata.', 'info')
    end,
    hood = function() control(target.ent) toggleDoor(target.ent, 4) end,
    doors = function()
        local v = target.ent
        if GetVehicleDoorLockStatus(v) == 2 then return ClientNotify('Masina e incuiata.', 'error') end
        control(v)
        local open = GetVehicleDoorAngleRatio(v, 0) > 0.1
        for d = 0, 3 do if open then SetVehicleDoorShut(v, d, false) else SetVehicleDoorOpen(v, d, false, false) end end
    end,
    park = function() ExecuteCommand('parcheaza') end,
    atm = function()
        Nui('atm', { cash = Data.money, bank = Data.bank or 0, name = Data.name })
        MenuOpen = true
        SetNuiFocus(true, true)
    end,
    givemoney = function()
        Nui('prompt', { kind = 'money', title = 'Da bani lui ' .. target.name, max = Data.money, target = target.sid })
        MenuOpen = true
        SetNuiFocus(true, true)
    end,
    giveitems = function()
        ExecuteCommand('cs_inventory')
        ClientNotify('Trage obiectul pe numele lui ' .. target.name .. ' (dreapta jos).', 'info')
    end,
    introduce = function() TriggerServerEvent('consta:introduce', target.sid) end,
    revive = function()
        if (Data.inv.medkit or 0) < 1 then return ClientNotify('Iti trebuie o trusa medicala (magazin, cufere medicale).', 'error') end
        local ped = PlayerPedId()
        TaskStartScenarioInPlace(ped, 'CODE_HUMAN_MEDIC_TEND_TO_DEAD', 0, true)
        ClientNotify('Reanimezi...', 'info')
        Wait(5000)
        ClearPedTasks(ped)
        TriggerServerEvent('consta:reviveTarget', target.sid)
    end,
}

RegisterNUICallback('radialPick', function(d, cb)
    closeRadial()
    cb('ok')
    local id = tostring(d.id or '')
    if id == '' or not target then return end
    local em = id:match('^emote:(.+)$')
    if em then
        if em == 'stop' then stopEmote() else playEmote(em) end
        return
    end
    local f = ACTIONS[id]
    if f then CreateThread(f) end
end)
RegisterNUICallback('radialClose', function(_, cb) closeRadial() cb('ok') end)

RegisterNUICallback('bank', function(d, cb) TriggerServerEvent('consta:bank', d.action, d.amount) cb('ok') end)
RegisterNUICallback('giveMoney', function(d, cb) TriggerServerEvent('consta:giveMoney', d.target, d.amount) cb('ok') end)
RegisterNUICallback('modalClose', function(_, cb) MenuOpen = false SetNuiFocus(false, false) cb('ok') end)

RegisterNetEvent('consta:bankDone', function(action, amount)
    Nui('atmDone', { action = action, amount = amount })
end)
RegisterNetEvent('consta:data', function(d)
    Nui('atmData', { cash = d.money, bank = d.bank or 0 })
end)

-- bancomatele apar pe harta? nu (sunt multe), dar langa ele ai un indiciu
CreateThread(function()
    while true do
        local sleep = 1000
        if not MenuOpen and Data and not IsPedInAnyVehicle(PlayerPedId(), false) then
            if nearAtm() then
                sleep = 0
                HelpText('Tine apasat ~b~Alt~s~ pentru bancomat')
            end
        end
        Wait(sleep)
    end
end)

-- ---------------- placuta de inmatriculare ----------------
RegisterNetEvent('consta:plateAsk', function()
    local ped = PlayerPedId()
    local veh = GetVehiclePedIsIn(ped, false)
    if veh == 0 or not isPersonal(veh) or GetPedInVehicleSeat(veh, -1) ~= ped then
        return ClientNotify('Placuta o pui stand la volan in masina ta personala (scoasa din garaj, K).', 'error')
    end
    -- folosita din inventar: inchidem inventarul ca sa scrii linistit
    if MenuOpen then CloseFocus() Wait(150) end
    Nui('prompt', { kind = 'plate', title = 'Ce scrie pe numar?', model = PersonalModel, value = GetVehicleNumberPlateText(veh):gsub('%s+$', '') })
    MenuOpen = true
    SetNuiFocus(true, true)
end)
RegisterNUICallback('plateSet', function(d, cb)
    local veh = GetVehiclePedIsIn(PlayerPedId(), false)
    if veh ~= 0 and isPersonal(veh) then TriggerServerEvent('consta:plateSet', d.text, VehToNet(veh), PersonalModel) end
    cb('ok')
end)
RegisterNetEvent('consta:plateApplied', function(text)
    if PersonalVehicle and DoesEntityExist(PersonalVehicle) then SetVehicleNumberPlateText(PersonalVehicle, text) end
    PlaySoundFrontend(-1, 'PROPERTY_PURCHASE', 'HUD_AWARDS', true)
end)
