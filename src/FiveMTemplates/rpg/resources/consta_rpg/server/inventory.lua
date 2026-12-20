-- ============================================================
--  Inventar (tasta I): iteme, folosire, magazin de iteme, cutia misterioasa
--  Efectele de pe server (booster, cutie) se fac aici; restul le face clientul
--  doar dupa ce serverul a scazut itemul.
-- ============================================================
Pending = {} -- [src] = ultimul item folosit (pentru restituire daca nu a mers)

function GiveItem(src, item, count)
    local p = Players[src]
    if not p or not Config.Items[item] then return false end
    count = math.floor(count or 1)
    p.data.inv[item] = math.max(0, (p.data.inv[item] or 0) + count)
    if p.data.inv[item] == 0 then p.data.inv[item] = nil end
    SavePlayer(src)
    SendData(src)
    return true
end
exports('GiveItem', GiveItem)

function RemoveItem(src, item, count)
    local p = Players[src]
    count = count or 1
    if not p or (p.data.inv[item] or 0) < count then return false end
    p.data.inv[item] = p.data.inv[item] - count
    if p.data.inv[item] <= 0 then p.data.inv[item] = nil end
    SavePlayer(src)
    SendData(src)
    return true
end

local function pickLoot()
    local total = 0
    for _, l in ipairs(Config.BoxLoot) do total = total + l.w end
    local r = math.random() * total
    for _, l in ipairs(Config.BoxLoot) do
        r = r - l.w
        if r <= 0 then return l end
    end
    return Config.BoxLoot[1]
end

--- da recompensa unei activitati: uneori un item bonus
function RollActivityDrop(src)
    for _, d in ipairs(Config.ActivityDrops) do
        if math.random() < d.chance then
            GiveItem(src, d.item, 1)
            Notify(src, 'Item bonus: ' .. Config.Items[d.item].label .. ' (vezi inventarul, tasta I)', 'gold')
            return
        end
    end
end

RegisterNetEvent('consta:useItem', function(item)
    local src = source
    local p = Players[src]
    local def = Config.Items[item]
    if not p or not def then return end
    if (p.data.inv[item] or 0) < 1 then return Notify(src, 'Nu mai ai acest item.', 'error') end

    if def.use == 'boost' then
        RemoveItem(src, item, 1)
        local base = math.max(os.time(), p.data.boostUntil or 0)
        p.data.boostUntil = base + 30 * 60
        SavePlayer(src)
        SendData(src)
        return Notify(src, 'Booster XP x2 activ 30 de minute!', 'gold')
    end
    if def.use == 'box' then
        RemoveItem(src, item, 1)
        local l = pickLoot()
        local text
        if l.money then
            AddMoney(src, l.money)
            text = '+' .. FormatMoney(l.money) .. ' bani'
        elseif l.weapon then
            local w = GiveWeaponLoot(src, nil, RollRarity(2.0), true)
            text = w and (Config.Weapons[w.w].label .. ' · ' .. w.r) or 'Inventar de arme plin: +5.000 bani'
            if not w then AddMoney(src, 5000) end
        else
            GiveItem(src, l.item, l.count)
            text = l.count .. 'x ' .. Config.Items[l.item].label
        end
        TriggerClientEvent('consta:boxOpened', src, text)
        return
    end
    if def.use == 'ammo' then return UseAmmoItem(src, item) end
    if def.use == 'crate' then return OpenCrate(src, def.crate) end
    if def.use == 'dirty' then return Notify(src, 'Banii murdari ii speli la spalatorie (marcata pe harta). Pierzi ' .. math.floor(Config.Laundry.cut * 100) .. '%.', 'info') end
    if def.use == 'seed' then return TriggerClientEvent('consta:plantHere', src) end
    if def.use == 'drug' or def.use == 'drugraw' then return Notify(src, def.use == 'drug' and 'Se vinde la NPC-i in zonele de vanzare (Z si click pe ei).' or 'Se proceseaza la un laborator ascuns.', 'info') end
    if def.use == 'wallet' then return OpenWallet(src) end
    if def.use == 'pawn' then return Notify(src, def.label .. ': il vinzi la amanet (marcat pe harta).', 'info') end
    if def.use == 'tool' then return Notify(src, 'Spercluul il folosesti cu Z si click pe o masina incuiata.', 'info') end
    if def.use == 'material' then return Notify(src, def.label .. ' e material de crafting: il folosesti la un atelier (marcat pe harta).', 'info') end
    if def.use == 'plate' then return TriggerClientEvent('consta:plateAsk', src) end
    if def.use == 'chest' then return OpenChest(src, item) end
    if def.use == 'bag' then return EquipBag(src, item) end
    if def.use == 'boombox' then return PlaceBoombox(src, item) end
    if def.use == 'none' then return Notify(src, def.label .. (def.desc and def.desc ~= '' and (': ' .. def.desc) or ' nu se foloseste.'), 'info') end
    if def.use == 'tpticket' then
        return Notify(src, 'Biletul se foloseste singur cand te teleportezi din meniul M.', 'info')
    end
    -- efecte facute de client (viata, armura, viteza, reparatie...)
    RemoveItem(src, item, 1)
    Pending[src] = { item = item, t = os.time() }
    TriggerClientEvent('consta:itemEffect', src, def.use, def.label, item)
end)

-- itemul nu a putut fi folosit (ex. kit de reparatii fara masina): il dam inapoi
RegisterNetEvent('consta:itemRefund', function(item)
    local src = source
    local pend = Pending[src]
    Pending[src] = nil
    if not pend or pend.item ~= item or os.time() - pend.t > 10 then return end
    GiveItem(src, item, 1)
end)

RegisterNetEvent('consta:buyItem', function(item, count)
    local src = source
    local def = Config.Items[item]
    count = math.max(1, math.min(10, math.floor(tonumber(count) or 1)))
    if not def or (def.price or 0) <= 0 then return end
    local p = Players[src]
    if p and InvWeight(p.data) + (def.weight or 0) * count > MaxWeightOf(p.data) + 0.001 then
        return Notify(src, ('Nu incape in rucsac (maxim %s kg). Arunca sau foloseste ceva intai.'):format(MaxWeightOf(p.data)), 'error')
    end
    if not RemoveMoney(src, def.price * count) then return Notify(src, 'Nu ai destui bani.', 'error') end
    GiveItem(src, item, count)
    Notify(src, ('Ai cumparat %dx %s.'):format(count, def.label), 'success')
end)

RegisterCommand('giveitem', function(src, args)
    if not HasRank(src, 'admin') then return Notify(src, 'Nu ai drept de admin.', 'error') end
    -- /giveitem <item> [bucati]  = tie;  /giveitem <id> <item> [bucati] = altcuiva
    local id, item, n = tonumber(args[1]), args[2], tonumber(args[3]) or 1
    if not id and src ~= 0 then id, item, n = src, args[1], tonumber(args[2]) or 1 end
    if not id or not Players[id] or not Config.Items[item or ''] then
        local names = {}
        for k in pairs(Config.Items) do names[#names + 1] = k end
        table.sort(names)
        local msg = 'Foloseste: /giveitem <item> [bucati] (tie) sau /giveitem <id> <item> [bucati]. Iteme: ' .. table.concat(names, ', ')
        if src == 0 then print(msg) else Notify(src, msg, 'error') end
        return
    end
    GiveItem(id, item, n)
    local msg = ('%dx %s pentru %s'):format(n, Config.Items[item].label, Players[id].name)
    if src == 0 then print(msg) else Notify(src, msg, 'success') end
end, false)

--- lista de iteme si arme pentru panoul /cadmin
exports('ItemList', function()
    local items, weapons = {}, {}
    for k, v in pairs(Config.Items) do items[#items + 1] = { id = k, label = v.label, icon = v.icon, rar = v.rar, use = v.use, weight = v.weight } end
    for k, v in pairs(Config.Weapons) do weapons[#weapons + 1] = { id = k, label = v.label, ammoType = v.ammoType } end
    table.sort(items, function(a, b) return a.label < b.label end)
    table.sort(weapons, function(a, b) return a.label < b.label end)
    local rar = {}
    for _, r in ipairs(Config.Rarities) do rar[#rar + 1] = r.id end
    local vehicles = {}
    for _, v in ipairs(Config.Vehicles) do vehicles[#vehicles + 1] = { id = v.model, label = v.name, rar = v.rar } end
    for _, v in ipairs(Config.CrateCars or {}) do vehicles[#vehicles + 1] = { id = v.model, label = v.name .. ' (cutie)', rar = v.rar } end
    return { items = items, weapons = weapons, rarities = rar, vehicles = vehicles }
end)

--- da o masina (in garaj); intoarce false daca o avea deja
exports('GiveVehicle', function(src, model)
    local p = Players[src]
    if not p or type(model) ~= 'string' or model == '' then return false end
    for _, m in ipairs(p.data.vehicles) do if m == model then return false end end
    table.insert(p.data.vehicles, model)
    SavePlayer(src)
    SendData(src)
    Notify(src, 'Ai primit o masina noua in garaj (K): ' .. model, 'gold')
    return true
end)
