-- ============================================================
--  0.7.0: crafting la ateliere + materiale din activitati
-- ============================================================
local Crafting = {}   -- [src] = { recipe, done, bench }

local function recipe(id) for _, r in ipairs(Config.Recipes) do if r.id == id then return r end end end
local function nearBench(src)
    local pos = GetEntityCoords(GetPlayerPed(src))
    for i, b in ipairs(Config.CraftBenches) do if #(pos - b.coords) <= 4.0 then return i end end
end

--- da materiale dupa o activitate: kind = job | raid | event | scrap
function RollMaterials(src, kind)
    local list = Config.MaterialDrops[kind]
    if not list or not Players[src] then return end
    local got = {}
    for _, m in ipairs(list) do
        if math.random() < m.chance then
            local n = math.random(m.min, m.max)
            GiveItem(src, m.item, n)
            got[#got + 1] = n .. 'x ' .. Config.Items[m.item].label
        end
    end
    if #got > 0 and kind ~= 'job' then Notify(src, 'Materiale: ' .. table.concat(got, ', '), 'gold') end
end

RegisterNetEvent('consta:craftOpen', function()
    local src = source
    local p = Players[src]
    local b = nearBench(src)
    if not p or not b then return end
    local list = {}
    for _, r in ipairs(Config.Recipes) do
        local out = r.out.item and { label = Config.Items[r.out.item].label, count = r.out.count, icon = Config.Items[r.out.item].icon, img = Config.Items[r.out.item].img, rar = Config.Items[r.out.item].rar }
            or { label = Config.Weapons[r.out.weapon].label, count = 1, icon = 'gun', img = Config.Weapons[r.out.weapon].img, rar = 'Arma', weapon = true }
        local needs = {}
        for k, n in pairs(r.needs) do needs[#needs + 1] = { id = k, label = Config.Items[k].label, n = n, have = p.data.inv[k] or 0, icon = Config.Items[k].icon, img = Config.Items[k].img } end
        table.sort(needs, function(a, b2) return a.label < b2.label end)
        list[#list + 1] = { id = r.id, label = r.label, level = r.level, time = r.time, needs = needs, out = out }
    end
    local busy = Crafting[src]
    TriggerClientEvent('consta:craftMenu', src, { bench = Config.CraftBenches[b].name, level = p.data.level, list = list, busy = busy and { id = busy.recipe, left = busy.done - os.time() } or false })
end)

RegisterNetEvent('consta:craftStart', function(id, times)
    local src = source
    local p = Players[src]
    local r = recipe(id)
    times = math.max(1, math.min(10, math.floor(tonumber(times) or 1)))
    if not p or not r or Crafting[src] then return end
    local b = nearBench(src)
    if not b then return Notify(src, 'Stai langa atelier.', 'error') end
    if p.data.level < r.level then return Notify(src, ('Ai nevoie de nivelul %d.'):format(r.level), 'error') end
    for k, n in pairs(r.needs) do
        if (p.data.inv[k] or 0) < n * times then return Notify(src, 'Nu ai destule materiale.', 'error') end
    end
    if r.out.weapon and #p.data.weapons + times > Config.MaxWeapons then return Notify(src, 'Nu mai ai loc de arme.', 'error') end
    for k, n in pairs(r.needs) do p.data.inv[k] = p.data.inv[k] - n * times if p.data.inv[k] <= 0 then p.data.inv[k] = nil end end
    SavePlayer(src)
    SendData(src)
    local total = r.time * times
    Crafting[src] = { recipe = id, done = os.time() + total, bench = b, times = times }
    TriggerClientEvent('consta:craftProgress', src, { label = r.label, seconds = total, times = times })
end)

-- terminarea: verificata pe server
CreateThread(function()
    while true do
        Wait(1000)
        local now = os.time()
        for src, c in pairs(Crafting) do
            if now >= c.done then
                Crafting[src] = nil
                local r = recipe(c.recipe)
                if Players[src] and r then
                    for _ = 1, c.times do
                        if r.out.item then GiveItem(src, r.out.item, r.out.count)
                        else GiveWeaponLoot(src, r.out.weapon, RollRarity(r.out.luck or 1.0)) end
                    end
                    TriggerClientEvent('consta:craftDone', src, { label = r.label, times = c.times })
                    if AddClanPoints then AddClanPoints(src, 1) end
                end
            end
        end
    end
end)

--- chemat din data.lua inainte de salvarea la deconectare: materialele se dau inapoi
function CraftRefund(src)
    local c = Crafting[src]
    Crafting[src] = nil
    if not c or not Players[src] then return end
    local r = recipe(c.recipe)
    if r then for k, n in pairs(r.needs) do Players[src].data.inv[k] = (Players[src].data.inv[k] or 0) + n * c.times end end
end
