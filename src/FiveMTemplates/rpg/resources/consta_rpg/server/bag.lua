-- ============================================================
--  Inventarul interactiv (tasta I): zona de arme pe sloturi, bara rapida 1-5,
--  obiecte aruncate pe jos (le vede si le poate lua oricine de langa ele)
--  si dat unui jucator de langa tine. Totul e validat aici, pe server.
-- ============================================================
local Drops, nextDrop = {}, 0
local DROP_LIFE = Config.DropLife or 90   -- secunde pana dispare un obiect de pe jos (1 min 30 s)
local NEAR = 3.0               -- metri: cat de aproape trebuie sa fii

local function findWeapon(p, id)
    for i, it in ipairs(p.data.weapons) do if it.id == id then return it, i end end
end

local function equippedAt(p, id)
    for i, e in ipairs(p.data.equipped) do if e == id then return i end end
end

local function pedPos(src)
    local ped = GetPlayerPed(src)
    return ped ~= 0 and GetEntityCoords(ped) or nil
end

local function publicDrops()
    local list = {}
    for id, d in pairs(Drops) do
        list[#list + 1] = { id = id, x = d.pos.x, y = d.pos.y, z = d.pos.z, kind = d.kind, item = d.item, count = d.count, w = d.weapon and d.weapon.w, r = d.weapon and d.weapon.r, ammo = d.weapon and d.weapon.ammo }
    end
    return list
end

local function syncDrops(target)
    TriggerClientEvent('consta:drops', target or -1, publicDrops())
end

local function canHandle(src)
    if GetPlayerRoutingBucket(src) ~= 0 then
        Notify(src, 'In arena si in raid nu poti arunca sau da obiecte.', 'error')
        return false
    end
    return true
end

--- scoate din inventar un item sau o arma; intoarce ce s-a scos (pentru pe jos / dat)
local function takeOut(src, kind, key, count)
    local p = Players[src]
    if not p then return nil end
    if kind == 'item' then
        count = math.max(1, math.floor(tonumber(count) or 1))
        if not Config.Items[key] or (p.data.inv[key] or 0) < count then return nil end
        if not RemoveItem(src, key, count) then return nil end
        return { kind = 'item', item = key, count = count }
    elseif kind == 'weapon' then
        local id = tonumber(key)
        local it, idx = findWeapon(p, id or -1)
        if not it then return nil end
        local at = equippedAt(p, id)
        if at then table.remove(p.data.equipped, at) end
        table.remove(p.data.weapons, idx)
        for s, v in pairs(p.data.hotbar or {}) do if v == 'w:' .. id then p.data.hotbar[s] = nil end end
        SavePlayer(src)
        SendData(src)
        return { kind = 'weapon', weapon = { w = it.w, r = it.r, ammo = it.ammo }, count = 1 }
    end
end

--- pune in inventar ce a iesit din takeOut; intoarce false daca nu incape (arme)
local function putIn(src, obj)
    local p = Players[src]
    if not p then return false end
    if obj.kind == 'item' then return GiveItem(src, obj.item, obj.count) end
    if #p.data.weapons >= Config.MaxWeapons then return false end
    p.data.nextWid = (p.data.nextWid or 0) + 1
    table.insert(p.data.weapons, { id = p.data.nextWid, w = obj.weapon.w, r = obj.weapon.r, ammo = obj.weapon.ammo or 0 })
    SavePlayer(src)
    SendData(src)
    return true
end

--- incape in rucsac? (greutate)
local function fits(src, obj)
    local p = Players[src]
    if not p then return false end
    local add = obj.kind == 'item' and ObjWeight('item', obj.item, obj.count) or ObjWeight('weapon', obj.weapon.w)
    return InvWeight(p.data) + add <= MaxWeightOf(p.data) + 0.001
end
Fits = fits

local function objLabel(obj)
    if obj.kind == 'item' then return obj.count .. 'x ' .. Config.Items[obj.item].label end
    return Config.Weapons[obj.weapon.w].label .. ' (' .. obj.weapon.r .. ')'
end

-- ---------------- bara rapida 1-5 ----------------
RegisterNetEvent('consta:setHotbar', function(slot, key)
    local src = source
    local p = Players[src]
    slot = math.floor(tonumber(slot) or 0)
    if not p or slot < 1 or slot > 5 then return end
    p.data.hotbar = p.data.hotbar or {}
    if type(key) ~= 'string' or key == '' then
        p.data.hotbar[tostring(slot)] = nil
    else
        local kind, v = key:match('^([iw]):(.+)$')
        if kind == 'i' and not Config.Items[v] then return end
        if kind == 'w' and not findWeapon(p, tonumber(v) or -1) then return end
        if not kind then return end
        -- acelasi lucru pe un singur slot
        for s, x in pairs(p.data.hotbar) do if x == key then p.data.hotbar[s] = nil end end
        p.data.hotbar[tostring(slot)] = key
    end
    SavePlayer(src)
    SendData(src)
end)

-- ---------------- zona de arme: arma pe un anumit slot ----------------
RegisterNetEvent('consta:equipSlot', function(id, slot)
    local src = source
    local p = Players[src]
    id = tonumber(id)
    slot = math.floor(tonumber(slot) or 0)
    if not p or not id or slot < 1 or slot > Config.MaxEquipped then return end
    local it = findWeapon(p, id)
    if not it then return end
    local eq = p.data.equipped
    local from = equippedAt(p, id)
    if from then
        -- muta intre sloturi (schimb cu ce era acolo)
        local target = math.min(slot, #eq)
        eq[from], eq[target] = eq[target], eq[from]
    else
        local replaced = eq[slot]
        -- o singura arma de acelasi tip la tine
        for i = #eq, 1, -1 do
            local o = findWeapon(p, eq[i])
            if o and o.w == it.w and eq[i] ~= replaced then table.remove(eq, i) end
        end
        local at = replaced and equippedAt(p, replaced)
        if at then eq[at] = id
        elseif #eq < Config.MaxEquipped then table.insert(eq, math.min(slot, #eq + 1), id)
        else return Notify(src, ('Poti avea maxim %d arme la tine.'):format(Config.MaxEquipped), 'error') end
    end
    SavePlayer(src)
    SendData(src)
end)

-- ---------------- pe jos ----------------
RegisterNetEvent('consta:invDrop', function(kind, key, count)
    local src = source
    if not canHandle(src) then return end
    local pos = pedPos(src)
    if not pos then return end
    local obj = takeOut(src, kind, key, count)
    if not obj then return Notify(src, 'Nu mai ai asta.', 'error') end
    nextDrop = nextDrop + 1
    obj.pos = vector3(pos.x, pos.y, pos.z - 0.95)
    obj.expires = os.time() + DROP_LIFE
    obj.by = src
    Drops[nextDrop] = obj
    syncDrops()
    Notify(src, 'Ai aruncat ' .. objLabel(obj) .. '. Ramane pe jos 10 minute.', 'info')
end)

RegisterNetEvent('consta:invPickup', function(id)
    local src = source
    local d = Drops[tonumber(id) or -1]
    if not d or GetPlayerRoutingBucket(src) ~= 0 then return end
    local pos = pedPos(src)
    if not pos or #(pos - d.pos) > NEAR + 1.0 then return Notify(src, 'Esti prea departe.', 'error') end
    if not fits(src, d) then return Notify(src, ('Rucsacul e prea greu (maxim %s kg). Arunca ceva intai.'):format(MaxWeightOf(Players[src].data)), 'error') end
    Drops[tonumber(id)] = nil    -- intai il scoatem, ca sa nu-l ia doi deodata
    if not putIn(src, d) then
        Drops[tonumber(id)] = d
        return Notify(src, 'Inventarul de arme e plin.', 'error')
    end
    syncDrops()
    Notify(src, 'Ai luat ' .. objLabel(d) .. '.', 'success')
end)

-- ---------------- dat unui jucator de langa tine ----------------
RegisterNetEvent('consta:invGive', function(kind, key, count, target)
    local src = source
    target = tonumber(target)
    if not canHandle(src) or not target or target == src or not Players[target] then return end
    local a, b = pedPos(src), pedPos(target)
    if not a or not b or #(a - b) > NEAR or GetPlayerRoutingBucket(target) ~= 0 then
        return Notify(src, 'Jucatorul nu mai e langa tine.', 'error')
    end
    local obj = takeOut(src, kind, key, count)
    if not obj then return end
    if not fits(target, obj) then
        putIn(src, obj)
        return Notify(src, Players[target].name .. ' are rucsacul prea greu.', 'error')
    end
    if not putIn(target, obj) then
        putIn(src, obj)
        return Notify(src, Players[target].name .. ' nu mai are loc de arme.', 'error')
    end
    Notify(src, ('I-ai dat lui %s %s.'):format(Players[target].name, objLabel(obj)), 'success')
    Notify(target, ('%s ti-a dat %s.'):format(Players[src].name, objLabel(obj)), 'gold')
end)

RegisterNetEvent('consta:requestDrops', function() syncDrops(source) end)

-- obiectele vechi dispar
CreateThread(function()
    while true do
        Wait(5000)
        local now, changed = os.time(), false
        for id, d in pairs(Drops) do
            if d.expires <= now then Drops[id] = nil changed = true end
        end
        if changed then syncDrops() end
    end
end)

-- folosite si de portbagaj / torpedou (server/interact.lua)
TakeOut, PutIn, ObjLabel = takeOut, putIn, objLabel
