-- ============================================================
--  /dev: locatiile editate din joc (doar admin / owner)
--  Se salveaza in KVP 'devpoints' si se aplica peste config.lua la pornire.
-- ============================================================
local Over = {}

local function load()
    local ok, t = pcall(json.decode, GetResourceKvpString('devpoints') or '{}')
    Over = ok and type(t) == 'table' and t or {}
    for id in pairs(Over) do if not DevSets[id] then Over[id] = nil end end   -- locatii care nu mai exista in config
    DevApply(Over)
end

local function save()
    SetResourceKvp('devpoints', json.encode(Over))
end

local function sync(target)
    TriggerClientEvent('consta:devSync', target or -1, Over)
end

local function num(v, lim)
    v = tonumber(v)
    return v and v == v and math.abs(v) <= lim and v or nil
end

--- verifica un punct trimis de client
local function cleanPoint(p, set)
    if type(p) ~= 'table' then return nil end
    local x, y, z = num(p.x, 20000), num(p.y, 20000), num(p.z, 5000)
    if not x or not y or not z then return nil end
    local o = { x = math.floor(x * 100 + 0.5) / 100, y = math.floor(y * 100 + 0.5) / 100, z = math.floor(z * 100 + 0.5) / 100 }
    if set.heading then o.h = math.floor((num(p.h, 3600) or 0.0) % 360 * 10 + 0.5) / 10 end
    if set.named then
        o.name = tostring(p.name or ''):sub(1, 40)
        o.area = tostring(p.area or ''):sub(1, 40)
    end
    return o
end

local function allowed(src)
    if HasRank(src, 'admin') then return true end
    Notify(src, 'Uneltele de dezvoltator sunt doar pentru admin.', 'error')
    return false
end

RegisterNetEvent('consta:devOpen', function()
    local src = source
    if not allowed(src) then return end
    TriggerClientEvent('consta:devOpen', src, Over)
end)

RegisterNetEvent('consta:devSet', function(id, value)
    local src = source
    local set = DevSets[id]
    if not allowed(src) or not set then return end
    local clean
    if set.kind == 'one' then
        clean = cleanPoint(value, set)
        if not clean then return Notify(src, 'Punct invalid.', 'error') end
    else
        if type(value) ~= 'table' or #value > 200 then return Notify(src, 'Lista invalida (maxim 200 de puncte).', 'error') end
        if #value < 1 then return Notify(src, 'Lista trebuie sa aiba macar un punct. Foloseste "Inapoi la config" daca vrei valorile initiale.', 'error') end
        clean = {}
        for i, p in ipairs(value) do
            clean[i] = cleanPoint(p, set)
            if not clean[i] then return Notify(src, 'Punctul ' .. i .. ' e invalid.', 'error') end
        end
    end
    Over[id] = clean
    DevApply(Over)
    save()
    sync()
    print(('[consta_rpg] /dev: %s a schimbat "%s"'):format(GetPlayerName(src), set.label))
end)

RegisterNetEvent('consta:devReset', function(id)
    local src = source
    if not allowed(src) then return end
    if id == '*' then Over = {} elseif DevSets[id] then Over[id] = nil else return end
    DevApply(Over)
    save()
    sync()
    Notify(src, id == '*' and 'Toate locatiile sunt din nou cele din config.lua.' or 'Locatia e din nou cea din config.lua.', 'info')
end)

-- jucatorii care intra primesc locatiile curente
RegisterNetEvent('consta:ready', function() sync(source) end)
RegisterNetEvent('consta:devRequest', function() sync(source) end)

load()
