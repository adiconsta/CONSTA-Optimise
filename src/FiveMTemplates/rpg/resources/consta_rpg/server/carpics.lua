-- ============================================================
--  0.27.1: pozele masinilor din mod-uri (/pozemasini, admin)
--  Pozele se fac in joc cu screenshot-basic si se salveaza in resursa consta_custom
--  (fisierele carpic_<model>.txt), ca sa nu se piarda la update-urile serverului.
-- ============================================================
local RES = 'consta_custom'
local cache = {}

local function safe(m) return type(m) == 'string' and m:match('^[%w_%-]+$') and #m <= 40 end
local function load(m)
    if cache[m] ~= nil then return cache[m] end
    local d = LoadResourceFile(RES, 'carpic_' .. m .. '.txt')
    cache[m] = (d and d:sub(1, 23) == 'data:image/jpeg;base64,') and d or false
    return cache[m]
end

RegisterNetEvent('consta:carPics', function(models)
    local src = source
    if type(models) ~= 'table' then return end
    local out, n = {}, 0
    for _, m in ipairs(models) do
        if safe(m) and n < 60 then
            n = n + 1
            out[m] = load(m) or ''
        end
    end
    TriggerLatentClientEvent('consta:carPics', src, 250000, out)
end)

RegisterCommand('pozemasini', function(src, args)
    if src == 0 or not HasRank(src, 'admin') then return end
    if GetResourceState('screenshot-basic') ~= 'started' then return Notify(src, 'Lipseste screenshot-basic (aplicatia il descarca la pornirea serverului).', 'error') end
    if GetResourceState(RES) ~= 'started' then return Notify(src, 'Lipseste resursa consta_custom (porneste serverul din aplicatie).', 'error') end
    local all = args[1] == 'toate'
    local only = args[1] and args[1] ~= 'toate' and args[1]:lower() or nil
    local list = {}
    for _, c in ipairs(ModCarsGood and ModCarsGood() or {}) do
        local m = tostring(c.model):lower()
        if safe(m) and (not only or m == only) and (all or only or not load(m)) then list[#list + 1] = m end
    end
    if #list == 0 then return Notify(src, all and 'Nu ai masini din mod-uri.' or 'Toate masinile au deja poza. /pozemasini toate le face din nou.', 'info') end
    TriggerClientEvent('consta:carPicsShoot', src, list)
end, false)

RegisterNetEvent('consta:carPicSave', function(model, data)
    local src = source
    if not HasRank(src, 'admin') or not safe(model) or type(data) ~= 'string' then return end
    if data:sub(1, 23) ~= 'data:image/jpeg;base64,' or #data > 400000 then return end
    SaveResourceFile(RES, 'carpic_' .. model .. '.txt', data, -1)
    cache[model] = data
    -- apare imediat in garajul tuturor (fara reconectare)
    TriggerLatentClientEvent('consta:carPics', -1, 200000, { [model] = data })
end)
