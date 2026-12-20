-- ============================================================
--  Inventarul interactiv (tasta I): echipament + zona de arme, rucsac cu kg,
--  pe jos (obiecte aruncate, cu model in lume), bara rapida 1-5.
--  Tot ce schimba ceva trece prin server (server/bag.lua).
-- ============================================================
local Drops = {}          -- lista de pe server
local props = {}          -- [dropId] = obiectul din lume (doar la noi)
local invOpen = false
local Container = nil     -- portbagaj / torpedou deschis acum
local NEAR = 3.0

local function ground()
    local pos = GetEntityCoords(PlayerPedId())
    local list = {}
    for _, d in ipairs(Drops) do
        if #(pos - vector3(d.x, d.y, d.z)) <= NEAR then list[#list + 1] = d end
    end
    return list
end

local function nearPlayers()
    local me = PlayerPedId()
    local pos = GetEntityCoords(me)
    local list = {}
    for _, pl in ipairs(GetActivePlayers()) do
        local ped = GetPlayerPed(pl)
        if ped ~= me and #(GetEntityCoords(ped) - pos) <= NEAR then
            list[#list + 1] = { id = GetPlayerServerId(pl), name = GetPlayerName(pl) }
        end
    end
    return list
end

-- ---------------- hainele de pe tine (0.18.0) ----------------
-- Fiecare slot poate fi scos si pus la loc. Ce scoti se tine minte pana la relog.
local CLOTH = {
    { id = 'hat',     label = 'Palarie',   prop = 0 },
    { id = 'glasses', label = 'Ochelari',  prop = 1 },
    { id = 'mask',    label = 'Masca',     comp = 1, off = { 0, 0 } },
    { id = 'ears',    label = 'Cercei',    prop = 2 },
    { id = 'chain',   label = 'Lant',      comp = 7, off = { 0, 0 } },
    { id = 'torso',   label = 'Geaca',     comp = 11, offM = { 15, 0 }, offF = { 15, 0 } },
    { id = 'pants',   label = 'Pantaloni', comp = 4, offM = { 21, 0 }, offF = { 15, 0 } },
    { id = 'shoes',   label = 'Pantofi',   comp = 6, offM = { 34, 0 }, offF = { 35, 0 } },
    { id = 'watch',   label = 'Ceas',      prop = 6 },
    { id = 'bag',     label = 'Rucsac',    comp = 5, off = { 0, 0 } },
}
local removed = {}  -- [id] = { d, t, extra }

local function isFemale(ped) return GetEntityModel(ped) == GetHashKey('mp_f_freemode_01') end
local function offOf(c, ped) return c.off or (isFemale(ped) and c.offF or c.offM) end

local function clothState()
    local ped = PlayerPedId()
    local list = {}
    for _, c in ipairs(CLOTH) do
        local worn
        if c.prop then worn = GetPedPropIndex(ped, c.prop) ~= -1
        else local off = offOf(c, ped) worn = GetPedDrawableVariation(ped, c.comp) ~= off[1] end
        local e = { id = c.id, label = c.label, worn = worn, removed = removed[c.id] ~= nil }
        if c.id == 'bag' and Data and Data.bag and Config.Items[Data.bag] then
            local it = Config.Items[Data.bag]
            e.worn, e.removed, e.item = true, false, { label = it.label, img = it.img, kg = Config.Bags[Data.bag] and Config.Bags[Data.bag].kg or 0 }
        end
        list[#list + 1] = e
    end
    return list
end
ClothState = clothState

RegisterNUICallback('clothToggle', function(d, cb)
    cb('ok')
    local ped = PlayerPedId()
    local c
    for _, x in ipairs(CLOTH) do if x.id == d.id then c = x end end
    -- rucsacul purtat (item): il scoti in inventar
    if c and c.id == 'bag' and Data and Data.bag then return TriggerServerEvent('consta:bagOff') end
    if not c or IsPedInAnyVehicle(ped, false) and (c.id == 'pants' or c.id == 'shoes') then return end
    RequestAnimDict('mp_masks@standard_car@ds@')
    local t = GetGameTimer()
    while not HasAnimDictLoaded('mp_masks@standard_car@ds@') and GetGameTimer() - t < 1000 do Wait(0) end
    TaskPlayAnim(ped, 'mp_masks@standard_car@ds@', 'put_on_mask', 8.0, -8.0, 800, 49, 0, false, false, false)
    Wait(500)
    local r = removed[c.id]
    if r then
        -- il pui la loc
        if c.prop then SetPedPropIndex(ped, c.prop, r.d, r.t, true)
        else
            SetPedComponentVariation(ped, c.comp, r.d, r.t, 0)
            if r.arms then SetPedComponentVariation(ped, 3, r.arms[1], r.arms[2], 0) end
            if r.under then SetPedComponentVariation(ped, 8, r.under[1], r.under[2], 0) end
        end
        removed[c.id] = nil
    else
        -- il scoti
        if c.prop then
            local dv = GetPedPropIndex(ped, c.prop)
            if dv == -1 then return Nui('invClothes', clothState()) end
            removed[c.id] = { d = dv, t = GetPedPropTextureIndex(ped, c.prop) }
            ClearPedProp(ped, c.prop)
        else
            local off = offOf(c, ped)
            local dv = GetPedDrawableVariation(ped, c.comp)
            if dv == off[1] then return Nui('invClothes', clothState()) end
            local r2 = { d = dv, t = GetPedTextureVariation(ped, c.comp) }
            if c.id == 'torso' then
                r2.arms = { GetPedDrawableVariation(ped, 3), GetPedTextureVariation(ped, 3) }
                r2.under = { GetPedDrawableVariation(ped, 8), GetPedTextureVariation(ped, 8) }
                SetPedComponentVariation(ped, 3, 15, 0, 0)
                SetPedComponentVariation(ped, 8, 15, 0, 0)
            end
            removed[c.id] = r2
            SetPedComponentVariation(ped, c.comp, off[1], off[2], 0)
        end
    end
    Nui('invClothes', clothState())
end)
-- dupa o schimbare de aspect, ce ai scos nu mai e valabil
AddEventHandler('consta:lookApplied', function() removed = {} end)

-- ---------------- camera pe personaj cat e deschis inventarul ----------------
local invCam = nil
local function invCamOn()
    local ped = PlayerPedId()
    if IsPedInAnyVehicle(ped, false) or invCam then return end
    local from = GetOffsetFromEntityInWorldCoords(ped, 0.15, 2.7, 0.25)
    local at = GetOffsetFromEntityInWorldCoords(ped, -1.15, 0.0, -0.05)
    invCam = CreateCamWithParams('DEFAULT_SCRIPTED_CAMERA', from.x, from.y, from.z, 0.0, 0.0, 0.0, 42.0, false, 0)
    PointCamAtCoord(invCam, at.x, at.y, at.z)
    SetCamActive(invCam, true)
    RenderScriptCams(true, true, 450, true, false)
end
local function invCamOff()
    if not invCam then return end
    RenderScriptCams(false, true, 450, true, false)
    DestroyCam(invCam, false)
    invCam = nil
end

local function invPayload()
    return {
        data = Data, items = Config.Items, weapons = Config.Weapons, rarities = Config.Rarities,
        maxEquipped = Config.MaxEquipped, maxWeight = MaxWeightOf(Data), maxWeapons = Config.MaxWeapons,
        ground = ground(), players = nearPlayers(), armor = GetPedArmour(PlayerPedId()),
        locked = InArena or InRaid or false, container = Container,
        clothes = clothState(), inVehicle = IsPedInAnyVehicle(PlayerPedId(), false),
    }
end

local function closeTrunk()
    if TrunkVehicle and DoesEntityExist(TrunkVehicle) then SetVehicleDoorShut(TrunkVehicle, 5, false) end
    TrunkVehicle = nil
    Container = nil
end

function OpenInventory(container)
    if Creating or IsPauseMenuActive() or not Data then return end
    if invOpen and not container then CloseFocus() return end
    Container = container
    if MenuOpen then CloseFocus() end
    invOpen = true
    Nui('inv', invPayload())
    OpenFocus()
    if not container then invCamOn() end
    -- cat timp e deschis: ce e pe jos si cine e langa tine se schimba
    CreateThread(function()
        while invOpen and MenuOpen do
            Wait(800)
            if invOpen and MenuOpen then
                -- te-ai departat de masina: se inchide portbagajul
                if Container and Container.kind ~= 'house' then
                    local veh = NetToVeh(Container.netId)
                    local ped = PlayerPedId()
                    local far = not DoesEntityExist(veh) or (Container.kind == 'glove' and GetVehiclePedIsIn(ped, false) ~= veh)
                        or (Container.kind == 'trunk' and #(GetEntityCoords(ped) - GetEntityCoords(veh)) > 6.0)
                    if far then CloseFocus() break end
                end
                Nui('invLive', { ground = ground(), players = nearPlayers(), armor = GetPedArmour(PlayerPedId()) })
            end
        end
        invOpen = false
        invCamOff()
        closeTrunk()
    end)
end

RegisterNetEvent('consta:storageOpened', function(c)
    if invOpen then
        Container = c
        Nui('invCont', c)
    else
        OpenInventory(c)
    end
end)
RegisterNetEvent('consta:storageData', function(c)
    if invOpen and Container and Container.kind == c.kind then Container = c Nui('invCont', c) end
end)
RegisterNUICallback('storageMove', function(d, cb)
    if Container then TriggerServerEvent('consta:storageMove', d.dir, Container.kind, Container.netId, Container.model, d.kind, d.key, d.count) end
    cb('ok')
end)

RegisterCommand('ck_inventory', function()
    -- in masina ta personala: inventarul se deschide cu torpedoul alaturi
    local ped = PlayerPedId()
    local veh = GetVehiclePedIsIn(ped, false)
    if veh ~= 0 and not Container and IsPersonalVehicle and IsPersonalVehicle(veh) and OpenStorage then return OpenStorage('glove', veh) end
    OpenInventory(nil)
end, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste
RegisterNUICallback('openInv', function(_, cb) CloseFocus() SetTimeout(50, function() OpenInventory(nil) end) cb('ok') end)

RegisterNetEvent('consta:data', function(d)
    if invOpen and MenuOpen then Nui('invUpdate', d) end
end)

-- ---------------- callback-uri din NUI ----------------
RegisterNUICallback('invDrop', function(d, cb)
    if IsPedInAnyVehicle(PlayerPedId(), false) then ClientNotify('Coboara din masina ca sa arunci ceva.', 'error') return cb('ok') end
    TriggerServerEvent('consta:invDrop', d.kind, d.key, d.count)
    cb('ok')
end)
RegisterNUICallback('invPickup', function(d, cb) TriggerServerEvent('consta:invPickup', d.id) cb('ok') end)
RegisterNUICallback('invGive', function(d, cb) TriggerServerEvent('consta:invGive', d.kind, d.key, d.count, d.target) cb('ok') end)
RegisterNUICallback('setHotbar', function(d, cb) TriggerServerEvent('consta:setHotbar', d.slot, d.key or '') cb('ok') end)
RegisterNUICallback('equipSlot', function(d, cb) TriggerServerEvent('consta:equipSlot', d.id, d.slot) cb('ok') end)

-- ---------------- obiectele de pe jos ----------------
RegisterNetEvent('consta:drops', function(list)
    Drops = list or {}
    local alive = {}
    for _, d in ipairs(Drops) do alive[d.id] = true end
    for id, obj in pairs(props) do
        if not alive[id] then
            if DoesEntityExist(obj) then DeleteObject(obj) end
            props[id] = nil
        end
    end
    if invOpen and MenuOpen then Nui('invLive', { ground = ground(), players = nearPlayers(), armor = GetPedArmour(PlayerPedId()) }) end
end)

AddEventHandler('onClientResourceStart', function(res)
    if res == GetCurrentResourceName() then TriggerServerEvent('consta:requestDrops') end
end)
AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    for _, obj in pairs(props) do if DoesEntityExist(obj) then DeleteObject(obj) end end
end)

local function dropModel(d)
    if d.kind == 'weapon' and d.w and Config.Weapons[d.w] then
        local m = GetWeapontypeModel(GetHashKey(Config.Weapons[d.w].hash))
        if m ~= 0 then return m end
    end
    return GetHashKey('prop_cs_heist_bag_02')
end

-- modele in lume langa tine + marcaj + text
CreateThread(function()
    while true do
        local sleep = 800
        if #Drops > 0 and not InArena and not InRaid then
            local pos = GetEntityCoords(PlayerPedId())
            local hint = false
            for _, d in ipairs(Drops) do
                local dp = vector3(d.x, d.y, d.z)
                local dist = #(pos - dp)
                if dist < 40.0 then
                    sleep = 0
                    if not props[d.id] then
                        local m = dropModel(d)
                        RequestModel(m)
                        local t = GetGameTimer()
                        while not HasModelLoaded(m) and GetGameTimer() - t < 1500 do Wait(0) end
                        if HasModelLoaded(m) then
                            local obj = CreateObject(m, d.x, d.y, d.z + 0.2, false, false, false)
                            PlaceObjectOnGroundProperly(obj)
                            if d.kind == 'weapon' then SetEntityRotation(obj, 90.0, 0.0, math.random(0, 360) + 0.0, 2, true) end
                            FreezeEntityPosition(obj, true)
                            SetEntityCollision(obj, false, false)
                            SetModelAsNoLongerNeeded(m)
                            props[d.id] = obj
                        end
                    end
                    local col = ({ Comun = { 200, 210, 225 }, Rar = { 61, 160, 245 }, Epic = { 170, 110, 255 }, Legendar = { 255, 194, 75 } })[d.r or 'Comun'] or { 61, 214, 245 }
                    DrawMarker(25, d.x, d.y, d.z + 0.02, 0, 0, 0, 0, 0, 0, 0.7, 0.7, 0.7, col[1], col[2], col[3], 110, false, false, 2, false, nil, nil, false)
                    if dist <= NEAR then hint = true end
                elseif props[d.id] then
                    if DoesEntityExist(props[d.id]) then DeleteObject(props[d.id]) end
                    props[d.id] = nil
                end
            end
            if hint and not MenuOpen then HelpText('Obiecte pe jos: apasa ~b~I~s~ si trage-le in rucsac') end
        end
        Wait(sleep)
    end
end)

-- ---------------- bara rapida 1-5 ----------------
local function useHotbar(slot)
    if MenuOpen or Creating or not Data or IsPauseMenuActive() then return end
    local key = (Data.hotbar or {})[tostring(slot)]
    Nui('hotPress', { slot = slot, hotbar = Data.hotbar or {}, data = Data, items = Config.Items, weapons = Config.Weapons })
    if not key then return end
    local kind, v = key:match('^([iw]):(.+)$')
    if kind == 'i' then
        if UseItemChecked then UseItemChecked(v) else TriggerServerEvent('consta:useItem', v) end
    elseif kind == 'w' then
        if InArena or InRaid then return ClientNotify('In arena si in raid armele sunt ale activitatii.', 'error') end
        local id = tonumber(v)
        local eq = false
        for _, e in ipairs(Data.equipped or {}) do if e == id then eq = true end end
        local w
        for _, x in ipairs(Data.weapons or {}) do if x.id == id then w = x end end
        if not w then return end
        if not eq then
            TriggerServerEvent('consta:equipWeapon', id)
            return ClientNotify(Config.Weapons[w.w].label .. ' echipata. Apasa din nou ca s-o scoti in mana.', 'info')
        end
        local ped = PlayerPedId()
        local hash = GetHashKey(Config.Weapons[w.w].hash)
        -- arma echipata dar lipsa de pe ped (dupa schimbare de model, moarte etc.): o punem inapoi
        if not HasPedGotWeapon(ped, hash, false) and ApplyLoadout then ApplyLoadout(true) Wait(100) end
        if GetSelectedPedWeapon(ped) == hash then
            SetCurrentPedWeapon(ped, GetHashKey('WEAPON_UNARMED'), true)
        else
            SetCurrentPedWeapon(ped, hash, true)
        end
    end
end

for i = 1, 5 do
    RegisterCommand('ck_hot' .. i, function() CreateThread(function() useHotbar(i) end) end, false)
    -- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste
end

local heavy = false
CreateThread(function()
    while true do
        heavy = Config.OverweightNoSprint and Data and not InArena and not InRaid and InvWeight(Data) > MaxWeightOf(Data) or false
        Wait(500)
    end
end)

-- tastele 1-5 nu mai schimba categoria de arme din GTA (le folosim noi) + greutatea
CreateThread(function()
    local warned = false
    while true do
        local ped = PlayerPedId()
        if not IsPedInAnyVehicle(ped, false) then
            DisableControlAction(0, 157, true) DisableControlAction(0, 158, true) DisableControlAction(0, 160, true)
            DisableControlAction(0, 164, true) DisableControlAction(0, 165, true)
        end
        if heavy then
            DisableControlAction(0, 21, true)
            if not warned then warned = true ClientNotify(('Rucsacul e prea greu (peste %s kg): nu mai poti alerga. Arunca ceva din inventar (I).'):format(MaxWeightOf(Data)), 'error') end
        elseif warned then
            warned = false
        end
        Wait(0)
    end
end)
