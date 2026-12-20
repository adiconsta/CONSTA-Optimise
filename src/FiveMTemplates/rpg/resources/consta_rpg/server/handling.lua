-- ============================================================
--  0.27.0: handling pe fiecare model de masina (doar adminii il schimba)
--  Se salveaza pe server (KVP 'handling') si se aplica la toti jucatorii care conduc modelul.
-- ============================================================
local H = {}   -- [model] = { vals = { field = value }, orig = { field = value }, by, t }
do
    local ok, t = pcall(json.decode, GetResourceKvpString('handling') or '{}')
    if ok and type(t) == 'table' then H = t end
end
local function save() SetResourceKvp('handling', json.encode(H)) end
local function push(target) TriggerClientEvent('consta:handlingAll', target or -1, H) end

local function clean(tbl)
    local out, n = {}, 0
    if type(tbl) ~= 'table' then return out end
    for k, v in pairs(tbl) do
        if type(k) == 'string' and k:match('^[fn][%a]+$') and #k < 40 then
            v = tonumber(v)
            if v and v == v and math.abs(v) < 1000000 then out[k] = v n = n + 1 end
        end
        if n > 80 then break end
    end
    return out
end

-- model = hash-ul modelului (text), label = numele afisat
RegisterNetEvent('consta:handlingSave', function(model, vals, orig, label)
    local src = source
    model = tostring(model or '')
    if not HasRank(src, 'admin') or not model:match('^%-?%d+$') then return end
    local e = H[model] or {}
    e.label = type(label) == 'string' and label:sub(1, 40) or e.label
    e.vals = clean(vals)
    -- valorile originale le tinem de la prima salvare (pentru "inapoi la original")
    if not e.orig then e.orig = clean(orig) end
    e.by, e.t = GetPlayerName(src), os.time()
    H[model] = e
    save()
    push()
    Notify(src, ('Handling salvat pentru %s: il primesc toti care conduc modelul asta.'):format(e.label or model), 'success')
    print(('[consta_rpg] handling: %s a salvat %s'):format(GetPlayerName(src) or src, model))
end)

RegisterNetEvent('consta:handlingReset', function(model)
    local src = source
    model = tostring(model or '')
    if not HasRank(src, 'admin') or not H[model] then return end
    local orig = H[model].orig
    H[model] = nil
    save()
    push()
    TriggerClientEvent('consta:handlingRestore', -1, model, orig or {})
    Notify(src, 'Handling-ul e inapoi la original.', 'success')
end)

RegisterNetEvent('consta:handlingSync', function() push(source) end)

RegisterNetEvent('consta:handlingOpen', function()
    local src = source
    if not HasRank(src, 'admin') then return Notify(src, 'Editorul de handling e doar pentru admini.', 'error') end
    TriggerClientEvent('consta:handlingOpen', src, H)
end)
