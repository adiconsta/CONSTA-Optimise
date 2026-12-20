-- ============================================================
--  0.6.0: case si apartamente
--  Fiecare proprietar are interiorul lui (routing bucket propriu). Vizitatorii suna la usa,
--  proprietarul accepta. Dulapul = depozit cu kg (inventarul pe I, coloana a patra).
-- ============================================================
Inside = {}            -- [src] = { house = id, owner = src_proprietar }
local Rings = {}       -- [owner] = { [visitor] = expira }

local function houseDef(id)
    for _, h in ipairs(Config.Houses) do if h.id == id then return h end end
end
local function bucketOf(owner) return 6000 + owner end
local function owns(src, id) local p = Players[src] return p and p.data.houses and p.data.houses[id] end
local function nearDoor(src, h) return #(GetEntityCoords(GetPlayerPed(src)) - vector3(h.door.x, h.door.y, h.door.z)) <= 4.0 end
local function count(t) local n = 0 for _ in pairs(t or {}) do n = n + 1 end return n end

--- cine are o casa in cladirea asta (online), pentru "suna la usa"
local function ownersOnline(id)
    local list = {}
    for src, p in pairs(Players) do
        if p.data.houses and p.data.houses[id] then list[#list + 1] = { id = src, name = p.name } end
    end
    return list
end

RegisterNetEvent('consta:houseInfo', function(id)
    local src = source
    local h = houseDef(id)
    if not h or not Players[src] or not nearDoor(src, h) then return end
    local it = Config.Interiors[h.interior] or {}
    TriggerClientEvent('consta:houseCard', src, {
        id = h.id, name = h.name, area = h.area, price = h.price, storage = h.storage, kind = it.label,
        owned = owns(src, id) and true or false, sell = math.floor(h.price * Config.HouseSellBack),
        spawn = Players[src].data.spawnHouse == id, owners = ownersOnline(id), money = Players[src].data.money, bank = Players[src].data.bank or 0,
    })
end)

RegisterNetEvent('consta:houseBuy', function(id)
    local src = source
    local p = Players[src]
    local h = houseDef(id)
    if not p or not h or not nearDoor(src, h) or owns(src, id) then return end
    if count(p.data.houses) >= Config.MaxHouses then return Notify(src, ('Poti avea maxim %d case.'):format(Config.MaxHouses), 'error') end
    local d = p.data
    if d.money >= h.price then d.money = d.money - h.price
    elseif (d.bank or 0) >= h.price then d.bank = d.bank - h.price
    elseif d.money + (d.bank or 0) >= h.price then d.bank = d.bank - (h.price - d.money) d.money = 0
    else return Notify(src, 'Nu ai destui bani (cash + banca).', 'error') end
    d.houses = d.houses or {}
    d.houses[id] = true
    if not d.spawnHouse then d.spawnHouse = id end
    SavePlayer(src)
    SendData(src)
    TriggerClientEvent('consta:houseBought', src, id)
    Announce(('%s si-a cumparat %s!'):format(p.name, h.name))
end)

RegisterNetEvent('consta:houseSell', function(id)
    local src = source
    local p = Players[src]
    local h = houseDef(id)
    if not p or not h or not owns(src, id) or not nearDoor(src, h) then return end
    if Inside[src] then return end
    local st = p.data.storage and p.data.storage['house:' .. id]
    if st and (next(st.inv or {}) or #(st.weapons or {}) > 0) then return Notify(src, 'Goleste intai dulapul din casa.', 'error') end
    p.data.houses[id] = nil
    if p.data.spawnHouse == id then p.data.spawnHouse = false end
    local back = math.floor(h.price * Config.HouseSellBack)
    p.data.money = p.data.money + back
    SavePlayer(src)
    SendData(src)
    Notify(src, ('Ai vandut %s pentru %s%s.'):format(h.name, FormatMoney(back), Config.Currency), 'success')
end)

local function enter(src, owner, id)
    local h = houseDef(id)
    local it = Config.Interiors[h.interior]
    Inside[src] = { house = id, owner = owner }
    if Players[src] then Players[src].data.lastPos = { x = h.door.x, y = h.door.y, z = h.door.z, h = h.door.w } end
    SetPlayerRoutingBucket(src, bucketOf(owner))
    if MusicHouseEnter then MusicHouseEnter(src, owner) end
    TriggerClientEvent('consta:houseEnter', src, { id = id, name = h.name, owner = owner, mine = owner == src, interior = h.interior,
        enter = { x = it.enter.x, y = it.enter.y, z = it.enter.z, w = it.enter.w }, ownerName = Players[owner] and Players[owner].name })
end

RegisterNetEvent('consta:houseEnter', function(id)
    local src = source
    local h = houseDef(id)
    if not h or not owns(src, id) or not nearDoor(src, h) or Inside[src] or IsBusy(src) then return end
    enter(src, src, id)
end)

local function leave(src, toDoor)
    local st = Inside[src]
    if not st then return end
    Inside[src] = nil
    SetPlayerRoutingBucket(src, 0)
    if MusicHouseLeave then MusicHouseLeave(src, st.owner) end
    local h = houseDef(st.house)
    if toDoor and h then TriggerClientEvent('consta:houseLeave', src, { x = h.door.x, y = h.door.y, z = h.door.z, w = h.door.w }) end
    -- proprietarul a iesit: musafirii ies si ei
    if st.owner == src then
        for v, s2 in pairs(Inside) do
            if s2.owner == src and v ~= src then
                Notify(v, 'Proprietarul a plecat, iesi si tu.', 'info')
                Inside[v] = nil
                SetPlayerRoutingBucket(v, 0)
                if MusicHouseLeave then MusicHouseLeave(v, src) end
                if h then TriggerClientEvent('consta:houseLeave', v, { x = h.door.x, y = h.door.y, z = h.door.z, w = h.door.w }) end
            end
        end
    end
end
LeaveHouse = leave

RegisterNetEvent('consta:houseExit', function() leave(source, true) end)

-- ---------------- suna la usa ----------------
RegisterNetEvent('consta:houseRing', function(id, owner)
    local src = source
    owner = tonumber(owner)
    local h = houseDef(id)
    if not h or not owner or owner == src or not owns(owner, id) or not nearDoor(src, h) then return end
    local st = Inside[owner]
    if not st or st.owner ~= owner or st.house ~= id then return Notify(src, 'Proprietarul nu e acasa acum.', 'error') end
    Rings[owner] = Rings[owner] or {}
    Rings[owner][src] = os.time() + 30
    TriggerClientEvent('consta:houseDoorbell', owner, { visitor = src, name = Players[src].name })
    Notify(src, 'Ai sunat la usa. Asteapta sa-ti deschida.', 'info')
end)

RegisterNetEvent('consta:houseAnswer', function(visitor, accept)
    local owner = source
    visitor = tonumber(visitor)
    local r = Rings[owner] and Rings[owner][visitor]
    if not r or r < os.time() then return end
    Rings[owner][visitor] = nil
    local st = Inside[owner]
    if not st or not Players[visitor] then return end
    local h = houseDef(st.house)
    if not nearDoor(visitor, h) then return Notify(owner, 'Musafirul a plecat de la usa.', 'info') end
    if not accept then return Notify(visitor, 'Nu ti-a deschis.', 'error') end
    enter(visitor, owner, st.house)
    Notify(owner, Players[visitor].name .. ' a intrat.', 'success')
end)

-- ---------------- pat: spawn la casa ----------------
RegisterNetEvent('consta:houseSetSpawn', function()
    local src = source
    local st = Inside[src]
    if not st or st.owner ~= src then return end
    Players[src].data.spawnHouse = st.house
    SavePlayer(src)
    SendData(src)
    Notify(src, 'Data viitoare poti aparea direct la casa asta.', 'success')
end)

--- dulapul: validare pentru server/interact.lua (kind 'house')
function HouseStorageCheck(src, id)
    local st = Inside[src]
    if not st or st.owner ~= src or st.house ~= id then return nil end
    local h = houseDef(id)
    local it = Config.Interiors[h.interior]
    if #(GetEntityCoords(GetPlayerPed(src)) - it.wardrobe) > 3.5 then return nil end
    return h.storage or 80
end

AddEventHandler('playerDropped', function()
    local src = source
    if Inside[src] then
        local h = houseDef(Inside[src].house)
        if h and Players[src] then Players[src].data.lastPos = { x = h.door.x, y = h.door.y, z = h.door.z, h = h.door.w } end
        leave(src, false)
    end
    Rings[src] = nil
end)
