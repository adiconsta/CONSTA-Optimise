-- ============================================================
--  /dev: locatiile editate din joc (doar admin / owner)
--  Se salveaza in KVP 'devpoints' si se aplica peste config.lua la pornire.
-- ============================================================
local Over = {}
local Log = {}        -- istoricul schimbarilor (ultimele 150): { t, who, id, label, before, after, kind }

do
    local ok, t = pcall(json.decode, GetResourceKvpString('devlog') or '[]')
    Log = ok and type(t) == 'table' and t or {}
end
local function copy(v) return v == nil and nil or json.decode(json.encode(v)) end
local function logChange(src, id, before, after, kind)
    local s = DevSets[id]
    table.insert(Log, 1, { t = os.time(), who = src == 0 and 'consola' or GetPlayerName(src), id = id, label = s and s.label or id, before = copy(before), after = copy(after), kind = kind or 'set' })
    while #Log > 150 do table.remove(Log) end
    SetResourceKvp('devlog', json.encode(Log))
end

local function load()
    local ok, t = pcall(json.decode, GetResourceKvpString('devpoints') or '{}')
    Over = ok and type(t) == 'table' and t or {}
    -- locatiile care nu mai exista in config raman salvate (nu se pierd la un update), doar nu se aplica
    local known = {}
    for id, v in pairs(Over) do if DevSets[id] then known[id] = v end end
    DevApply(known)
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
    logChange(src, id, Over[id], clean, 'set')
    Over[id] = clean
    DevApply(Over)
    save()
    sync()
    print(('[consta_rpg] /dev: %s a schimbat "%s"'):format(GetPlayerName(src), set.label))
end)

RegisterNetEvent('consta:devReset', function(id)
    local src = source
    if not allowed(src) then return end
    if id == '*' then
        for k, v in pairs(Over) do logChange(src, k, v, nil, 'reset') end
        Over = {}
    elseif DevSets[id] then
        logChange(src, id, Over[id], nil, 'reset')
        Over[id] = nil
    else return end
    DevApply(Over)
    save()
    sync()
    Notify(src, id == '*' and 'Toate locatiile sunt din nou cele din config.lua.' or 'Locatia e din nou cea din config.lua.', 'info')
end)

-- istoricul + anulare (pune inapoi valoarea de dinainte; nil = cea din config.lua)
RegisterNetEvent('consta:devHistory', function()
    local src = source
    if not allowed(src) then return end
    local out = {}
    for i, e in ipairs(Log) do
        if i > 80 then break end
        local n = function(v) if v == nil then return 'config.lua' end return v.x and '1 punct' or (#v .. ' puncte') end
        out[#out + 1] = { i = i, t = e.t, ago = os.time() - e.t, who = e.who, id = e.id, label = e.label, kind = e.kind, before = n(e.before), after = n(e.after), undone = e.undone }
    end
    TriggerClientEvent('consta:devHistory', src, out)
end)

RegisterNetEvent('consta:devUndo', function(i)
    local src = source
    local e = Log[tonumber(i) or 0]
    if not allowed(src) or not e or e.undone or not DevSets[e.id] then return end
    local before = Over[e.id]
    Over[e.id] = copy(e.before)
    e.undone = true
    logChange(src, e.id, before, Over[e.id], 'undo')
    DevApply(Over)
    save()
    sync()
    Notify(src, 'Anulat: ' .. e.label, 'info')
    SetResourceKvp('devlog', json.encode(Log))
end)

-- jucatorii care intra primesc locatiile curente
RegisterNetEvent('consta:ready', function() sync(source) end)
RegisterNetEvent('consta:devRequest', function() sync(source) end)

load()

-- ============================================================
--  0.24.2: obiectele puse din Dev Studio se salveaza pe server (KVP 'devobjects'),
--  le vad toti jucatorii si raman dupa restart si dupa update.
-- ============================================================
local Objs, objSeq = {}, 0
do
    local ok, t = pcall(json.decode, GetResourceKvpString('devobjects') or '[]')
    if ok and type(t) == 'table' then Objs = t end
    for _, o in ipairs(Objs) do objSeq = math.max(objSeq, tonumber(o.id) or 0) end
end
local function pushObjs(target) TriggerClientEvent('consta:devObjects', target or -1, Objs) end
local function saveObjs() SetResourceKvp('devobjects', json.encode(Objs)) pushObjs() end
local r2 = function(v) return math.floor(v * 100 + 0.5) / 100 end

RegisterNetEvent('consta:devObjSave', function(o)
    local src = source
    if not allowed(src) or type(o) ~= 'table' then return end
    local model = tostring(o.model or ''):sub(1, 64)
    if model == '' or model:find('[^%w_]') then return end
    local x, y, z, h = num(o.x, 20000), num(o.y, 20000), num(o.z, 5000), num(o.h, 720) or 0.0
    if not x or not y or not z then return end
    local rec = { model = model, x = r2(x), y = r2(y), z = r2(z), h = r2(h % 360) }
    local id = tonumber(o.id)
    if id then
        for i, e in ipairs(Objs) do if e.id == id then rec.id = id Objs[i] = rec end end
        if not rec.id then return end
    else
        if #Objs >= 500 then return Notify(src, 'Ai pus deja 500 de obiecte. Sterge din ele intai.', 'error') end
        objSeq = objSeq + 1
        rec.id = objSeq
        Objs[#Objs + 1] = rec
    end
    saveObjs()
    print(('[consta_rpg] dev: %s a salvat obiectul #%d (%s)'):format(GetPlayerName(src) or src, rec.id, model))
end)

RegisterNetEvent('consta:devObjDel', function(id)
    local src = source
    if not allowed(src) then return end
    id = tonumber(id)
    for i, e in ipairs(Objs) do
        if e.id == id then table.remove(Objs, i) saveObjs() return end
    end
end)

RegisterNetEvent('consta:devObjSync', function() pushObjs(source) end)
