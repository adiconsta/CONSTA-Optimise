-- ============================================================
--  0.21.0: usi incuiate (idee din ox_doorlock, refacuta pe CONSTA)
--  Usile se fac din joc (/usa, admin). Serverul tine starea si verifica cine are voie.
-- ============================================================
local Doors = {}         -- [id] = { id, label, doors = { { model, x, y, z } , ... }, locked, access, owner, clan, lockpick, auto }
local Picking = {}       -- [src] = { id, t }
local nextId = 1

do
    local ok, t = pcall(json.decode, GetResourceKvpString('doors') or '{}')
    if ok and type(t) == 'table' then
        for _, d in pairs(t) do
            if type(d) == 'table' and d.id then Doors[tostring(d.id)] = d nextId = math.max(nextId, (tonumber(d.id) or 0) + 1) end
        end
    end
end
local function save()
    local list = {}
    for _, d in pairs(Doors) do list[#list + 1] = d end
    SetResourceKvp('doors', json.encode(list))
end

local function accOf(src) return Player(src).state.csAccount end
local function staffOn(src) return Player(src).state.csDuty == true and HasRank(src, 'helper') end

--- are voie jucatorul sa incuie / descuie usa?
function CanUseDoor(src, d)
    if not d or not Players[src] then return false end
    if staffOn(src) and HasRank(src, 'admin') then return true end
    local a = d.access
    if a == 'everyone' then return true end
    if a == 'staff' then return staffOn(src) end
    if a == 'owner' then return accOf(src) ~= nil and accOf(src) == d.owner end
    if a == 'clan' then return d.clan ~= nil and Players[src].data.clan == d.clan end
    local fid = FactionOf and FactionOf(src)
    local duty = Player(src).state.csFDuty == true
    if not fid or not duty then return false end
    if a == 'law' then return fid == 'police' or fid == 'detectives' end
    return fid == a
end

local function center(d)
    local x, y, z, n = 0, 0, 0, #d.doors
    for _, p in ipairs(d.doors) do x, y, z = x + p.x, y + p.y, z + p.z end
    return vector3(x / n, y / n, z / n)
end

local function near(src, d, extra)
    return #(GetEntityCoords(GetPlayerPed(src)) - center(d)) <= Config.Doors.distance + (extra or 1.5)
end

local function setLocked(d, locked)
    d.locked = locked
    save()
    TriggerClientEvent('consta:doorState', -1, d.id, locked)
    -- se incuie singura dupa d.auto secunde
    if not locked and (d.auto or 0) > 0 then
        local stamp = os.time()
        d._openAt = stamp
        SetTimeout(d.auto * 1000, function()
            if Doors[d.id] == d and not d.locked and d._openAt == stamp then setLocked(d, true) end
        end)
    end
end

local function public(d)
    return { id = d.id, label = d.label, doors = d.doors, locked = d.locked, access = d.access, lockpick = d.lockpick, auto = d.auto }
end

RegisterNetEvent('consta:doorsGet', function()
    local list = {}
    for _, d in pairs(Doors) do list[#list + 1] = public(d) end
    TriggerClientEvent('consta:doorsAll', source, list)
end)

RegisterNetEvent('consta:doorToggle', function(id)
    local src = source
    local d = Doors[tostring(id)]
    if not d or not near(src, d) then return end
    if not CanUseDoor(src, d) then return Notify(src, 'Nu ai cheie de la usa asta.', 'error') end
    setLocked(d, not d.locked)
end)

-- sperclu: incepi (serverul noteaza ora), apoi termini (minim lockpickTime secunde)
RegisterNetEvent('consta:doorPickStart', function(id)
    local src = source
    local d = Doors[tostring(id)]
    local p = Players[src]
    if not d or not p or not d.locked or not d.lockpick or not near(src, d) then return end
    if (p.data.inv.sperclu or 0) < 1 then return Notify(src, 'Iti trebuie un sperclu.', 'error') end
    Picking[src] = { id = d.id, t = os.time() }
end)

RegisterNetEvent('consta:doorPickEnd', function(ok)
    local src = source
    local pk = Picking[src]
    Picking[src] = nil
    local p = Players[src]
    local d = pk and Doors[pk.id]
    if not d or not p or not d.locked or not near(src, d) then return end
    if os.time() - pk.t < Config.Doors.lockpickTime - 2 then return end
    if (p.data.inv.sperclu or 0) < 1 then return end
    if ok and math.random() < Config.Doors.lockpickChance + 0.3 then
        setLocked(d, false)
        Notify(src, 'Ai descuiat usa.', 'success')
        if math.random() < 0.5 then
            TriggerEvent('consta:dispatch', { kind = 'door', src = src, coords = GetEntityCoords(GetPlayerPed(src)), masked = GetPedDrawableVariation(GetPlayerPed(src), 1) > 0 })
        end
    else
        RemoveItem(src, 'sperclu', 1)
        Notify(src, 'Spercluul s-a rupt.', 'error')
    end
end)

-- politia la duty sparge orice usa (mandat de perchezitie)
RegisterNetEvent('consta:doorBreach', function(id)
    local src = source
    local d = Doors[tostring(id)]
    local fid = FactionOf and FactionOf(src)
    if not d or not d.locked or not near(src, d) or not fid or Player(src).state.csFDuty ~= true then return end
    setLocked(d, false)
    Notify(src, 'Ai spart usa.', 'success')
end)

-- ---------------- admin: facut / schimbat / sters ----------------
local ACCESS = {}
for _, a in ipairs(Config.DoorAccess) do ACCESS[a.id] = true end

local function cleanDoors(list)
    if type(list) ~= 'table' or #list < 1 or #list > 2 then return nil end
    local out = {}
    for i, p in ipairs(list) do
        local m, x, y, z = tonumber(p.model), tonumber(p.x), tonumber(p.y), tonumber(p.z)
        if not m or not x or not y or not z then return nil end
        out[i] = { model = math.floor(m), x = x + 0.0, y = y + 0.0, z = z + 0.0 }
    end
    return out
end

RegisterNetEvent('consta:doorSave', function(data)
    local src = source
    if not HasRank(src, 'admin') or type(data) ~= 'table' then return end
    local access = ACCESS[data.access] and data.access or 'police'
    local label = type(data.label) == 'string' and data.label:sub(1, 40) or 'Usa'
    local auto = math.max(0, math.min(600, math.floor(tonumber(data.auto) or 0)))
    local d
    if data.id and Doors[tostring(data.id)] then
        d = Doors[tostring(data.id)]
    else
        local doors = cleanDoors(data.doors)
        if not doors then return Notify(src, 'Usa nu e valida.', 'error') end
        d = { id = tostring(nextId), doors = doors, locked = true, owner = accOf(src), clan = Players[src].data.clan }
        nextId = nextId + 1
        Doors[d.id] = d
    end
    d.label, d.access, d.auto, d.lockpick = label, access, auto, data.lockpick == true
    save()
    TriggerClientEvent('consta:doorAdd', -1, public(d))
    Notify(src, ('Usa "%s" salvata (#%s).'):format(d.label, d.id), 'success')
end)

RegisterNetEvent('consta:doorDelete', function(id)
    local src = source
    if not HasRank(src, 'admin') or not Doors[tostring(id)] then return end
    Doors[tostring(id)] = nil
    save()
    TriggerClientEvent('consta:doorRemove', -1, tostring(id))
    Notify(src, 'Usa stearsa.', 'info')
end)

AddEventHandler('playerDropped', function() Picking[source] = nil end)
