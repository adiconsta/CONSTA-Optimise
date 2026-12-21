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

-- optiunile pentru o entitate anume (masina, jucator, NPC, bancomat) sau pentru masina in care esti
local NPC_LINES = {
    'Hub-ul CONSTA e in Legion Square. Acolo gasesti misiuni, joburi si arene.',
    'Am auzit ca noaptea pica lazi din avion pe la Sandy. Tine-ti ochii pe cer.',
    'Daca vrei bani repede, incearca joburile. Taxiul plateste bine pe drumuri lungi.',
    'Pe la port e un depozit pazit. Nu m-as baga singur acolo.',
    'Bancomatele Fleeca sunt peste tot prin oras. Mai sigur decat sa tii banii la tine.',
    'Un prieten si-a luat apartament la Mirror Park. Zice ca are dulap mare.',
    'Ateliere de crafting gasesti in hub, la Sandy si la Paleto.',
    'Nu stiu nimic, lasa-ma in pace.',
    'Pe plaja la Vespucci sta un tip care vinde de toate. Ii zice Dealerul.',
    'Noaptea, pe Grove Street si la Vespucci se cumpara bine... stii tu ce.',
    'Am auzit ca la Sandy e o masa unde se usuca iarba. Langa motel.',
    'Pe dealurile de langa Grapeseed cresc plante ciudate.',
    'Amanetul din Strawberry cumpara orice. Nu pune intrebari.',
    'Ai grija, unii care cumpara pe strada sunt detectivi sub acoperire.',
}

-- numele masinii; la masinile din mod-uri eticheta lipseste (NULL), asa ca folosim numele modelului
local function vehTitle(veh)
    local dn = GetDisplayNameFromVehicleModel(GetEntityModel(veh))
    local lbl = GetLabelText(dn)
    if lbl and lbl ~= 'NULL' and lbl ~= '' then return lbl end
    if dn and dn ~= '' and dn ~= 'CARNOTFOUND' then return dn:sub(1, 1):upper() .. dn:sub(2):lower() end
    return 'Masina'
end

-- o extensie (strada, droguri, carat, politie...) care da eroare nu mai blocheaza meniul: o sarim si scriem in F8
local function hook(name, ...)
    local fn = _G[name]
    if not fn then return end
    local ok, err = pcall(fn, ...)
    if not ok then print(('^1[consta_rpg] meniul Alt: %s a dat eroare: %s^0'):format(name, tostring(err))) end
end

function OptionsFor(ent, kind)
    local ped = PlayerPedId()
    if kind == 'invehicle' then
        local veh = ent
        target = { kind = 'invehicle', ent = veh }
        local opts = {
            { id = 'engine', label = GetIsVehicleEngineRunning(veh) and 'Opreste motorul' or 'Porneste motorul', icon = 'key' },
            { id = 'windows', label = 'Geamuri', icon = 'window' },
            { id = 'inventory', label = 'Inventar', icon = 'bag' },
        }
        if isPersonal(veh) then table.insert(opts, 1, { id = 'glove', label = 'Torpedou', icon = 'box' }) end
        if GetPedInVehicleSeat(veh, -1) == ped then opts[#opts + 1] = { id = 'lights', label = 'Lumini', icon = 'bulb' } end
        opts[#opts + 1] = { id = 'radio', label = 'Radio (muzica)', icon = 'music' }
        if not isPersonal(veh) then hook('InVehicleOptions', veh, opts) end
        return { title = vehTitle(veh), sub = isPersonal(veh) and 'Masina ta (esti in ea)' or 'Vehiculul in care esti', items = opts }
    end
    if kind == 'atm' then
        target = { kind = 'atm', ent = ent }
        return { title = 'Bancomat', sub = 'Fleeca Bank', items = { { id = 'atm', label = 'Banca: depune / retrage', icon = 'card' } } }
    end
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
        hook('StreetVehicleOptions', ent, opts)
        return { title = vehTitle(ent), sub = isPersonal(ent) and 'Masina ta' or 'Vehicul strain', items = opts }
    end
    if t == 1 and IsPedAPlayer(ent) then
        local pl = NetworkGetPlayerIndexFromPed(ent)
        local sid = GetPlayerServerId(pl)
        target = { kind = 'player', ent = ent, sid = sid, name = GetPlayerName(pl) }
        if IsEntityDead(ent) then
            return { title = GetPlayerName(pl), sub = 'Ranit · ID ' .. sid, items = {
                { id = 'revive', label = 'Reanimeaza (trusa medicala)', icon = 'heart' },
                { id = 'givemoney', label = 'Da bani', icon = 'money' },
            } }
        end
        local items = {
            { id = 'givemoney', label = 'Da bani', icon = 'money' },
            { id = 'giveitems', label = 'Da obiecte', icon = 'bag' },
            { id = 'introduce', label = 'Prezinta-te', icon = 'user' },
            { id = 'emote:salut', label = 'Saluta', icon = 'smile' },
        }
        hook('PlayerExtraOptions', ent, sid, items)
        return { title = GetPlayerName(pl), sub = 'Jucator · ID ' .. sid, items = items }
    end
    if t == 1 then
        target = { kind = 'npc', ent = ent }
        local items = {}
        if not IsEntityDead(ent) then
            items[#items + 1] = { id = 'npcask', label = 'Intreaba', icon = 'user' }
            items[#items + 1] = { id = 'npcwave', label = 'Saluta', icon = 'smile' }
        end
        hook('NpcOptions', ent, items)
        if #items == 0 then items[1] = { id = 'none', label = 'Nimic de facut', icon = 'stop' } end
        return { title = 'Trecator', sub = IsEntityDead(ent) and 'Cazut' or 'NPC', items = items }
    end
    return nil
end

-- ---------------- Alt: contur + cursor + click (0.9.0) ----------------
local ixOn = false
local ixEnts = {}         -- [handle] = kind
local outlined = {}

local function addCand(list, ent, kind, label, sub, z)
    local c = GetEntityCoords(ent)
    local on, sx, sy = World3dToScreen2d(c.x, c.y, c.z + (z or 0.0))
    if not on then return end
    list[#list + 1] = { id = ent, kind = kind, label = label, sub = sub, x = sx, y = sy }
    ixEnts[ent] = kind
end

local function scan()
    local ped = PlayerPedId()
    local me = GetEntityCoords(ped)
    local list = {}
    ixEnts = {}
    local inVeh = GetVehiclePedIsIn(ped, false)
    if inVeh ~= 0 then addCand(list, inVeh, 'invehicle', vehTitle(inVeh), isPersonal(inVeh) and 'Masina ta' or 'Esti in ea', 0.9) end
    for _, v in ipairs(GetGamePool('CVehicle')) do
        if v ~= inVeh and #(GetEntityCoords(v) - me) < 9.0 and HasEntityClearLosToEntity(ped, v, 17) then
            addCand(list, v, 'vehicle', vehTitle(v), isPersonal(v) and 'Masina ta' or 'Vehicul', 0.9)
        end
    end
    for _, p in ipairs(GetGamePool('CPed')) do
        if p ~= ped and #(GetEntityCoords(p) - me) < 10.0 and HasEntityClearLosToEntity(ped, p, 17) and not IsPedInAnyVehicle(p, false) then
            if IsPedAPlayer(p) then
                local pl = NetworkGetPlayerIndexFromPed(p)
                addCand(list, p, 'player', GetPlayerName(pl), (IsEntityDead(p) and 'Ranit · ' or 'Jucator · ') .. 'ID ' .. GetPlayerServerId(pl), 1.1)
            elseif not IsPedAPlayer(p) and GetPedType(p) ~= 28 then
                addCand(list, p, 'npc', 'Trecator', IsEntityDead(p) and 'Cazut' or 'NPC', 1.1)
            end
        end
    end
    for _, h in ipairs(ATM) do
        local obj = GetClosestObjectOfType(me.x, me.y, me.z, 3.0, h, false, false, false)
        if obj ~= 0 then addCand(list, obj, 'atm', 'Bancomat', 'Fleeca Bank', 1.0) end
    end
    -- cele mai apropiate 14
    table.sort(list, function(a, b) return #(GetEntityCoords(a.id) - me) < #(GetEntityCoords(b.id) - me) end)
    while #list > 14 do ixEnts[list[#list].id] = nil table.remove(list) end
    -- contur: doar pe masini si bancomate. Pe pietoni conturul nativ crapa jocul (b3889) cand jocul
    -- sterge pietonul cat timp are contur, asa ca pe ei ii marcam doar cu semnul din pagina.
    for e in pairs(outlined) do
        if not ixEnts[e] or not DoesEntityExist(e) then
            if DoesEntityExist(e) then SetEntityDrawOutline(e, false) end
            outlined[e] = nil
        end
    end
    local n = 0
    for e, k in pairs(ixEnts) do
        if (k == 'vehicle' or k == 'atm') and DoesEntityExist(e) and n < 6 then
            n = n + 1
            if not outlined[e] then SetEntityDrawOutline(e, true) outlined[e] = true end
        end
    end
    return list
end

local function ixClose()
    if not ixOn then return end
    ixOn = false
    for e in pairs(outlined) do if DoesEntityExist(e) then SetEntityDrawOutline(e, false) end end
    outlined = {}
    MenuOpen = false
    SetNuiFocus(false, false)
    Nui('ix', false)
end

local function ixOpen()
    if ixOn or MenuOpen or Creating or IsPauseMenuActive() or IsEntityDead(PlayerPedId()) or Dead or not Data or not LoggedIn then return end
    ixOn = true
    MenuOpen = true
    SetEntityDrawOutlineColor(61, 214, 245, 255)
    SetEntityDrawOutlineShader(0)
    SetNuiFocus(true, true)
    SetNuiFocusKeepInput(false)
    Nui('ix', { on = true })
    CreateThread(function()
        while ixOn do
            Nui('ixTargets', scan())
            Wait(80)
        end
    end)
end

--- 0.27.1: Z deschide / inchide interactiunea (cursor + contur + click pe masini si oameni); Alt nu mai e folosit
function IxToggle() if ixOn then ixClose() return false end ixOpen() return ixOn end
function IxIsOpen() return ixOn end
RegisterCommand('+ck_radial', ixOpen, false)
RegisterCommand('-ck_radial', function() end, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste

RegisterNUICallback('ixPick', function(d, cb)
    local ent = tonumber(d.id)
    local kind = ent and ixEnts[ent]
    if not kind or not DoesEntityExist(ent) then return cb({}) end
    local ok, res = pcall(OptionsFor, ent, kind)
    if not ok then print('^1[consta_rpg] meniul Alt: ' .. tostring(res) .. '^0') return cb({}) end
    cb(res or {})
end)
RegisterNUICallback('ixClose', function(_, cb) ixClose() cb('ok') end)
AddEventHandler('consta:escAll', function() ixOn = false radialOpen = false outlined = outlined or {} for e in pairs(outlined) do if DoesEntityExist(e) then SetEntityDrawOutline(e, false) end end outlined = {} end)

local function closeRadial()
    radialOpen = false
    ixClose()
    MenuOpen = false
    SetNuiFocus(false, false)
end

-- ---------------- Y: meniul tau (cand nu esti langa nimic) ----------------
RegisterCommand('ck_self', function()
    if DoorbellActive or MenuOpen or Creating or Dead or not Data or not LoggedIn or IsPauseMenuActive() then return end
    target = { kind = 'self' }
    radialOpen = true
    MenuOpen = true
    Nui('selfMenu', { name = Data.name, level = Data.level, emotes = emoteMenu(), inVehicle = IsPedInAnyVehicle(PlayerPedId(), false), rpemotes = GetResourceState('rpemotes-reborn') == 'started' })
    SetNuiFocus(true, true)
    SetNuiFocusKeepInput(false)
end, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste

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

local function emoteCmd(_, args)
    if not args[1] then
        local names = {}
        for _, x in ipairs(Config.Emotes) do names[#names + 1] = x.id end
        return ClientNotify('Animatii: /e ' .. table.concat(names, ', ') .. ' · sau Y › Animatii', 'info')
    end
    if args[1] == 'stop' then return stopEmote() end
    playEmote(args[1])
end
CreateThread(function()
    Wait(1500)
    -- rpemotes-reborn are /e cu peste 2000 de animatii; fara el, /e e al nostru
    if GetResourceState('rpemotes-reborn') ~= 'started' then RegisterCommand('e', emoteCmd, false) end
    RegisterCommand('ce', emoteCmd, false)
end)
RegisterCommand('ck_emotestop', stopEmote, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste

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
    inventory = function() ExecuteCommand('ck_inventory') end,
    garage = function() ExecuteCommand('ck_garage') end,
    menu = function() ExecuteCommand('ck_menu') end,
    hud = function() ExecuteCommand('hud') end,
    phone = function() ExecuteCommand('ck_phone') end,
    npcask = function()
        local npc = target.ent
        TaskTurnPedToFaceEntity(npc, PlayerPedId(), 1500)
        ClientNotify('Trecator: ' .. NPC_LINES[math.random(#NPC_LINES)], 'info')
    end,
    npcwave = function()
        local npc = target.ent
        TaskTurnPedToFaceEntity(npc, PlayerPedId(), 1500)
        Wait(600)
        RequestAnimDict('gestures@m@standing@casual')
        local t = GetGameTimer()
        while not HasAnimDictLoaded('gestures@m@standing@casual') and GetGameTimer() - t < 1000 do Wait(0) end
        TaskPlayAnim(PlayerPedId(), 'gestures@m@standing@casual', 'gesture_hello', 4.0, 4.0, -1, 48, 0, false, false, false)
        TaskPlayAnim(npc, 'gestures@m@standing@casual', 'gesture_hello', 4.0, 4.0, -1, 48, 0, false, false, false)
    end,
    none = function() end,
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
        ExecuteCommand('ck_inventory')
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

-- dale din meniul Y care deschid alte meniuri
local function emoteOrOwn(rp, own)
    if GetResourceState('rpemotes-reborn') == 'started' then ExecuteCommand('e ' .. rp) else playEmote(own) end
end
SELF_ACTIONS = {
    emotemenu = function() ExecuteCommand('emotemenu') end,
    handsup = function() emoteOrOwn('surrender', 'maini') end,
    kneel = function() emoteOrOwn('kneel3', 'maini') end,
    sit = function() emoteOrOwn('sitchair', 'picnic') end,
    point = function() ExecuteCommand('pointing') end,
    crouch = function() ExecuteCommand('crouch') end,
    ragdoll = function()
        local ped = PlayerPedId()
        if IsPedInAnyVehicle(ped, false) then return end
        SetPedToRagdoll(ped, 2500, 2500, 0, false, false, false)
    end,
}

RegisterNUICallback('radialPick', function(d, cb)
    closeRadial()
    cb('ok')
    local id = tostring(d.id or '')
    if SELF_ACTIONS[id] then return CreateThread(SELF_ACTIONS[id]) end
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
                HelpText('Apasa ~b~Z~s~ si da click pe bancomat')
            end
        end
        Wait(sleep)
    end
end)

-- ---------------- placuta de inmatriculare ----------------
RegisterNetEvent('consta:plateAsk', function()
    local ped = PlayerPedId()
    local veh = GetVehiclePedIsIn(ped, false)
    if veh == 0 or GetPedInVehicleSeat(veh, -1) ~= ped or not (isPersonal(veh) or AdoptOwnVehicle(veh)) then
        if MenuOpen then Nui('close', nil) CloseFocus() end
        return ClientNotify('Placuta o pui stand la volan intr-o masina de-a ta (din garaj).', 'error')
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

-- folosite de client/street.lua (jaf, masinile NPC)
IxActions = ACTIONS
function IxTarget() return target end
function IsPersonalVehicle(v) return isPersonal(v) end

-- 0.23.0: radioul din masina (muzica cu link YouTube / mp3, o aud si cei din jur)
IxActions.radio = function() if OpenMusic then OpenMusic('veh') end end

-- 0.26.1: click oriunde pe o masina / om (nu doar pe eticheta): raza de la camera prin punctul de pe ecran
local function rotDir(r)
    local x, z = math.rad(r.x), math.rad(r.z)
    local n = math.abs(math.cos(x))
    return vector3(-math.sin(z) * n, math.cos(z) * n, math.sin(x))
end
local function screenRay(sx, sy)
    local rot = GetGameplayCamRot(0)
    local pos = GetGameplayCamCoord()
    local fwd = rotDir(rot)
    local z = math.rad(rot.z)
    local right = vector3(math.cos(z), math.sin(z), 0.0)
    local up = vector3(right.y * fwd.z - right.z * fwd.y, right.z * fwd.x - right.x * fwd.z, right.x * fwd.y - right.y * fwd.x)
    local tanY = math.tan(math.rad(GetGameplayCamFov()) / 2)
    local tanX = tanY * GetAspectRatio(false)
    local dir = fwd + right * ((sx * 2 - 1) * tanX) + up * ((1 - sy * 2) * tanY)
    local len = #dir
    return pos, dir / len
end
RegisterNUICallback('ixWorld', function(d, cb)
    if not ixOn or not tonumber(d.x) or not tonumber(d.y) then return cb({}) end
    local from, dir = screenRay(tonumber(d.x), tonumber(d.y))
    local to = from + dir * 40.0
    local h = StartExpensiveSynchronousShapeTestLosProbe(from.x, from.y, from.z, to.x, to.y, to.z, 2 + 4 + 8 + 16, PlayerPedId(), 7)
    local _, hit, _, _, ent = GetShapeTestResult(h)
    if hit ~= 1 or not ent or ent == 0 or not DoesEntityExist(ent) then return cb({}) end
    local t = GetEntityType(ent)
    if t ~= 1 and t ~= 2 then return cb({}) end
    if #(GetEntityCoords(PlayerPedId()) - GetEntityCoords(ent)) > (t == 2 and 9.0 or 7.0) then return cb({ far = true }) end
    local kind = ixEnts[ent]
    if not kind and t == 2 and GetVehiclePedIsIn(PlayerPedId(), false) == ent then kind = 'invehicle' end
    local ok, res = pcall(OptionsFor, ent, kind)
    if not ok then print('^1[consta_rpg] meniul Alt: ' .. tostring(res) .. '^0') return cb({}) end
    if res then res.id = ent end
    cb(res or {})
end)
