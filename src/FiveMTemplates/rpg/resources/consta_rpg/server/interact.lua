-- ============================================================
--  0.4.0: portbagaj + torpedou (salvate pe masina personala), bani dati, banca (ATM)
--  Clientul trimite masina (net id + model); verificam aici ca e a lui si e langa ea.
-- ============================================================
local function owns(p, model)
    for _, m in ipairs(p.data.vehicles or {}) do if m == model then return true end end
    return false
end

--- verifica masina si intoarce (entitate, capacitate kg) sau nil
local function checkVeh(src, kind, netId, model)
    if kind == 'house' then
        local cap = HouseStorageCheck and HouseStorageCheck(src, model)
        if not cap then return nil end
        return true, cap
    end
    local p = Players[src]
    if not p or type(model) ~= 'string' or not owns(p, model) then return nil end
    if GetPlayerRoutingBucket(src) ~= 0 then return nil end
    local veh = NetworkGetEntityFromNetworkId(tonumber(netId) or 0)
    if not veh or veh == 0 or not DoesEntityExist(veh) or GetEntityModel(veh) ~= GetHashKey(model) then return nil end
    local ped = GetPlayerPed(src)
    if kind == 'glove' then
        if GetVehiclePedIsIn(ped, false) ~= veh then return nil end
        return veh, Config.GloveKg
    end
    if #(GetEntityCoords(ped) - GetEntityCoords(veh)) > 6.0 then return nil end
    local cap = Config.TrunkByModel[model] or Config.TrunkKg[GetVehicleType(veh) or 'automobile'] or 50
    return veh, cap
end

local function storageOf(p, kind, model)
    p.data.storage = p.data.storage or {}
    local key = kind .. ':' .. model
    p.data.storage[key] = p.data.storage[key] or { inv = {}, weapons = {} }
    return p.data.storage[key]
end

local function payload(p, kind, model, cap, netId)
    local st = storageOf(p, kind, model)
    return { kind = kind, model = model, netId = netId, maxWeight = cap, inv = st.inv, weapons = st.weapons, weight = StorageWeight(st) }
end

RegisterNetEvent('consta:storageOpen', function(kind, netId, model)
    local src = source
    local p = Players[src]
    if kind ~= 'trunk' and kind ~= 'glove' and kind ~= 'house' then return end
    local veh, cap = checkVeh(src, kind, netId, model)
    if not veh then return Notify(src, kind == 'house' and 'Dulapul il deschizi doar in casa ta.' or kind == 'glove' and 'Torpedoul il deschizi doar din masina ta.' or 'Stai langa masina ta personala ca sa deschizi portbagajul.', 'error') end
    if cap <= 0 then return Notify(src, 'Vehiculul asta nu are portbagaj.', 'error') end
    TriggerClientEvent('consta:storageOpened', src, payload(p, kind, model, cap, netId))
end)

RegisterNetEvent('consta:storageMove', function(dir, kind, netId, model, objKind, key, count)
    local src = source
    local p = Players[src]
    if not p or (kind ~= 'trunk' and kind ~= 'glove' and kind ~= 'house') then return end
    local veh, cap = checkVeh(src, kind, netId, model)
    if not veh then return Notify(src, 'Esti prea departe de masina.', 'error') end
    local st = storageOf(p, kind, model)
    count = math.max(1, math.floor(tonumber(count) or 1))

    if dir == 'put' then
        local add = objKind == 'item' and ObjWeight('item', key, count) or nil
        if objKind == 'weapon' then
            local w
            for _, x in ipairs(p.data.weapons) do if x.id == tonumber(key) then w = x end end
            if not w then return end
            add = ObjWeight('weapon', w.w)
        end
        if not add then return end
        if StorageWeight(st) + add > cap + 0.001 then return Notify(src, ('Nu mai incape (maxim %s kg).'):format(cap), 'error') end
        local obj = TakeOut(src, objKind, key, count)
        if not obj then return end
        if obj.kind == 'item' then
            st.inv[obj.item] = (st.inv[obj.item] or 0) + obj.count
        else
            st.weapons[#st.weapons + 1] = obj.weapon
        end
    elseif dir == 'take' then
        local obj
        if objKind == 'item' then
            if not Config.Items[key] or (st.inv[key] or 0) < 1 then return end
            count = math.min(count, st.inv[key])
            obj = { kind = 'item', item = key, count = count }
        else
            local i = tonumber(key)
            local w = i and st.weapons[i]
            if not w then return end
            obj = { kind = 'weapon', weapon = w, count = 1 }
        end
        local add = obj.kind == 'item' and ObjWeight('item', obj.item, obj.count) or ObjWeight('weapon', obj.weapon.w)
        if InvWeight(p.data) + add > MaxWeightOf(p.data) + 0.001 then return Notify(src, 'Rucsacul tau e prea greu.', 'error') end
        if not PutIn(src, obj) then return Notify(src, 'Inventarul de arme e plin.', 'error') end
        if obj.kind == 'item' then
            st.inv[obj.item] = st.inv[obj.item] - obj.count
            if st.inv[obj.item] <= 0 then st.inv[obj.item] = nil end
        else
            table.remove(st.weapons, tonumber(key))
        end
    else
        return
    end
    SavePlayer(src)
    SendData(src)
    TriggerClientEvent('consta:storageData', src, payload(p, kind, model, cap, netId))
end)

-- ---------------- bani dati altui jucator ----------------
RegisterNetEvent('consta:giveMoney', function(target, amount)
    local src = source
    target = tonumber(target)
    amount = math.floor(tonumber(amount) or 0)
    if not Players[src] or not target or target == src or not Players[target] then return end
    if amount < 1 or amount > Config.MaxGive then return Notify(src, 'Suma invalida.', 'error') end
    local a, b = GetEntityCoords(GetPlayerPed(src)), GetEntityCoords(GetPlayerPed(target))
    if #(a - b) > 3.5 or GetPlayerRoutingBucket(src) ~= GetPlayerRoutingBucket(target) then return Notify(src, 'Jucatorul nu mai e langa tine.', 'error') end
    if not RemoveMoney(src, amount) then return Notify(src, 'Nu ai destui bani la tine.', 'error') end
    AddMoney(target, amount)
    Notify(src, ('I-ai dat lui %s %s%s.'):format(Players[target].name, FormatMoney(amount), Config.Currency), 'success')
    Notify(target, ('%s ti-a dat %s%s.'):format(Players[src].name, FormatMoney(amount), Config.Currency), 'gold')
    print(('[consta_rpg] bani: %s -> %s: %d'):format(Players[src].name, Players[target].name, amount))
end)

-- ---------------- banca (ATM) ----------------
RegisterNetEvent('consta:bank', function(action, amount)
    local src = source
    local p = Players[src]
    amount = math.floor(tonumber(amount) or 0)
    if not p or amount < 1 then return end
    local d = p.data
    d.bank = d.bank or 0
    if action == 'deposit' then
        if d.money < amount then return Notify(src, 'Nu ai atatia bani la tine.', 'error') end
        d.money, d.bank = d.money - amount, d.bank + amount
    elseif action == 'withdraw' then
        if d.bank < amount then return Notify(src, 'Nu ai atatia bani in banca.', 'error') end
        d.money, d.bank = d.money + amount, d.bank - amount
    else
        return
    end
    if BankLog then BankLog(p, action == 'deposit' and 'Depunere la bancomat' or 'Retragere de la bancomat', action == 'deposit' and amount or -amount) end
    SavePlayer(src)
    SendData(src)
    TriggerClientEvent('consta:bankDone', src, action, amount)
end)

-- iti prezinti numele cuiva (din meniul Alt)
RegisterNetEvent('consta:introduce', function(target)
    local src = source
    target = tonumber(target)
    if not Players[src] or not target or not Players[target] then return end
    if #(GetEntityCoords(GetPlayerPed(src)) - GetEntityCoords(GetPlayerPed(target))) > 4.0 then return end
    Notify(target, ('%s (ID %d) ti s-a prezentat.'):format(Players[src].name, src), 'info')
    Notify(src, 'Te-ai prezentat.', 'success')
end)

-- ---------------- placute de inmatriculare ----------------
-- registru global: acelasi numar nu poate fi pe doua masini de pe server
local Plates = {}
do
    local ok, t = pcall(json.decode, GetResourceKvpString('plates') or '{}')
    Plates = ok and type(t) == 'table' and t or {}
end

RegisterNetEvent('consta:plateSet', function(text, netId, model)
    local src = source
    local p = Players[src]
    if not p then return end
    text = tostring(text or ''):upper():gsub('[^A-Z0-9 ]', ''):sub(1, 8)
    local key = text:gsub('^%s+', ''):gsub('%s+$', '')
    if key == '' then return Notify(src, 'Scrie ceva pe placuta.', 'error') end
    local veh = checkVeh(src, 'glove', netId, model)
    if not veh then return Notify(src, 'Stai la volan in masina ta personala.', 'error') end
    local owner = Plates[key]
    if owner and not (owner.lic == p.lic and owner.model == model) then return Notify(src, 'Numarul ' .. key .. ' e deja luat pe server. Alege altul.', 'error') end
    if not RemoveItem(src, 'placuta', 1) then return Notify(src, 'Nu mai ai placuta.', 'error') end
    local old = p.data.plates[model]
    if old then Plates[old] = nil end
    Plates[key] = { lic = p.lic, model = model }
    SetResourceKvp('plates', json.encode(Plates))
    p.data.plates[model] = key
    SetVehicleNumberPlateText(veh, key)
    SavePlayer(src)
    SendData(src)
    TriggerClientEvent('consta:plateApplied', src, key)
    Notify(src, 'Placuta noua: ' .. key, 'gold')
end)
