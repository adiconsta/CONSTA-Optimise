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

local function invPayload()
    return {
        data = Data, items = Config.Items, weapons = Config.Weapons, rarities = Config.Rarities,
        maxEquipped = Config.MaxEquipped, maxWeight = Config.MaxWeight, maxWeapons = Config.MaxWeapons,
        ground = ground(), players = nearPlayers(), armor = GetPedArmour(PlayerPedId()),
        locked = InArena or InRaid or false, container = Container,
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

RegisterCommand('cs_inventory', function() OpenInventory(nil) end, false)
RegisterKeyMapping('cs_inventory', 'CONSTA: inventar', 'keyboard', 'I')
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
        TriggerServerEvent('consta:useItem', v)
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
    RegisterCommand('cs_hot' .. i, function() CreateThread(function() useHotbar(i) end) end, false)
    RegisterKeyMapping('cs_hot' .. i, 'CONSTA: bara rapida ' .. i, 'keyboard', tostring(i))
end

local heavy = false
CreateThread(function()
    while true do
        heavy = Config.OverweightNoSprint and Data and not InArena and not InRaid and InvWeight(Data) > Config.MaxWeight or false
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
            if not warned then warned = true ClientNotify(('Rucsacul e prea greu (peste %s kg): nu mai poti alerga. Arunca ceva din inventar (I).'):format(Config.MaxWeight), 'error') end
        elseif warned then
            warned = false
        end
        Wait(0)
    end
end)
