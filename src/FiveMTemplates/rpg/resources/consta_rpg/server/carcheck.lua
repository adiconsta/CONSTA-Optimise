-- ============================================================
--  0.19.0: /carcheck (admin): treci prin masinile din mod-uri si le marchezi Buna / Stricata.
--  Lista se salveaza in carcheck.json (in resursa), ca aplicatia sa poata scoate masinile stricate.
-- ============================================================
local function marks() return json.decode(GetResourceKvpString('carcheck') or '{}') or {} end

--- masinile din mod-uri (resursele cu consta-mod.json, Kind = vehicle); folosita si de showroom
function ModCars()
    local list = {}
    for i = 0, GetNumResources() - 1 do
        local r = GetResourceByFindIndex(i)
        if r and GetResourceState(r) == 'started' then
            local raw = LoadResourceFile(r, 'consta-mod.json')
            if raw then
                local ok, m = pcall(json.decode, raw)
                if ok and type(m) == 'table' and (m.Kind == 'vehicle') and type(m.Models) == 'table' then
                    for _, md in ipairs(m.Models) do list[#list + 1] = { model = md, res = r, title = m.Title or r } end
                end
            end
        end
    end
    table.sort(list, function(a, b) return a.res == b.res and a.model < b.model or a.res < b.res end)
    return list
end

RegisterCommand('carcheck', function(src)
    if src == 0 or not HasRank(src, 'admin') then return end
    local cars = ModCars()
    if #cars == 0 then return Notify(src, 'Nu ai masini din mod-uri. Le adaugi din aplicatie: Server FiveM › Mod-uri.', 'error') end
    TriggerClientEvent('consta:carcheck', src, { cars = cars, marks = marks(), spot = Config.CarCheck })
end, false)

RegisterNetEvent('consta:carcheckMark', function(model, mark, note)
    local src = source
    if not HasRank(src, 'admin') or type(model) ~= 'string' then return end
    local m = marks()
    if mark == 'ok' or mark == 'bad' then m[model] = { mark = mark, note = tostring(note or ''):sub(1, 80), t = os.time() } else m[model] = nil end
    local txt = json.encode(m)
    SetResourceKvp('carcheck', txt)
    SaveResourceFile(GetCurrentResourceName(), 'carcheck.json', txt, -1)
end)

--- masinile bune din mod-uri (fara cele marcate Stricata in /carcheck)
function ModCarsGood()
    local m = marks()
    local out = {}
    for _, c in ipairs(ModCars()) do
        if not (m[c.model] and m[c.model].mark == 'bad') then out[#out + 1] = c end
    end
    return out
end
