-- ============================================================
--  Arme cu raritate (Comun / Rar / Epic / Legendar)
--  Fiecare arma e unica in inventar: { id, w = cheia din Config.Weapons, r = raritatea }
--  Echipezi maxim Config.MaxEquipped; le primesti la spawn (in afara arenelor si raidurilor).
-- ============================================================
local SCRAP = { Comun = 500, Rar = 1500, Epic = 4000, Legendar = 10000 }

local function rarityOrder(r)
    for i, x in ipairs(Config.Rarities) do if x.id == r then return i end end
    return 1
end

local function weaponKeys()
    local keys = {}
    for k in pairs(Config.Weapons) do keys[#keys + 1] = k end
    table.sort(keys)
    return keys
end

--- alege o raritate; luck > 1 creste sansa la Epic / Legendar
function RollRarity(luck)
    luck = luck or 1.0
    local total, list = 0, {}
    for i, r in ipairs(Config.Rarities) do
        local w = r.w * (i >= 3 and luck or 1.0)
        list[#list + 1] = { id = r.id, w = w }
        total = total + w
    end
    local x = math.random() * total
    for _, r in ipairs(list) do
        x = x - r.w
        if x <= 0 then return r.id end
    end
    return 'Comun'
end

--- da o arma (aleatorie daca w e nil); intoarce arma sau nil daca inventarul e plin
function GiveWeaponLoot(src, w, r, silent)
    local p = Players[src]
    if not p then return nil end
    local d = p.data
    if #d.weapons >= Config.MaxWeapons then
        Notify(src, 'Inventarul de arme e plin. Topeste arme vechi din inventar (I) ca sa faci loc.', 'error')
        return nil
    end
    if not w then local keys = weaponKeys() w = keys[math.random(#keys)] end
    r = r or RollRarity(1.0)
    d.nextWid = (d.nextWid or 0) + 1
    local def = Config.Weapons[w]
    local item = { id = d.nextWid, w = w, r = r, ammo = math.floor(def.ammo * 0.2) }
    table.insert(d.weapons, item)
    SavePlayer(src)
    SendData(src)
    if not silent then
        TriggerClientEvent('consta:weaponLoot', src, { label = Config.Weapons[w].label, r = r })
        if r == 'Legendar' then Announce(('%s a gasit o arma LEGENDARA: %s!'):format(p.name, Config.Weapons[w].label)) end
    end
    return item
end
exports('GiveWeaponLoot', GiveWeaponLoot)

--- prima arma pentru jucatorii noi (si pentru cei de dinainte de 0.3.0)
function EnsureStarterWeapon(src)
    local p = Players[src]
    if not p or p.data.starterWeapon then return end
    p.data.starterWeapon = true
    local item = GiveWeaponLoot(src, Config.StartWeapon, 'Comun', true)
    if item then p.data.equipped = { item.id } end
    p.data.inv.ammo_pistol = math.max(p.data.inv.ammo_pistol or 0, 2)
    SavePlayer(src)
    SendData(src)
end

local function findWeapon(p, id)
    for i, it in ipairs(p.data.weapons) do if it.id == id then return it, i end end
    return nil
end

local function isEquipped(p, id)
    for i, e in ipairs(p.data.equipped) do if e == id then return i end end
    return nil
end

RegisterNetEvent('consta:equipWeapon', function(id)
    local src = source
    local p = Players[src]
    id = tonumber(id)
    if not p or not id or not findWeapon(p, id) then return end
    local at = isEquipped(p, id)
    if at then
        table.remove(p.data.equipped, at)
    else
        if #p.data.equipped >= Config.MaxEquipped then return Notify(src, ('Poti avea maxim %d arme la tine. Scoate una intai.'):format(Config.MaxEquipped), 'error') end
        -- o singura arma de acelasi tip la tine
        local it = findWeapon(p, id)
        for i = #p.data.equipped, 1, -1 do
            local other = findWeapon(p, p.data.equipped[i])
            if other and other.w == it.w then table.remove(p.data.equipped, i) end
        end
        table.insert(p.data.equipped, id)
    end
    SavePlayer(src)
    SendData(src)
end)

RegisterNetEvent('consta:scrapWeapon', function(id)
    local src = source
    local p = Players[src]
    id = tonumber(id)
    if not p or not id then return end
    local it, idx = findWeapon(p, id)
    if not it then return end
    local at = isEquipped(p, id)
    if at then table.remove(p.data.equipped, at) end
    table.remove(p.data.weapons, idx)
    local money = SCRAP[it.r] or 500
    if RollMaterials then RollMaterials(src, 'scrap') end
    p.data.money = p.data.money + money
    SavePlayer(src)
    SendData(src)
    Notify(src, ('%s (%s) topita: +%s bani'):format(Config.Weapons[it.w].label, it.r, FormatMoney(money)), 'success')
end)

RegisterCommand('giveweapon', function(src, args)
    if not HasRank(src, 'admin') then return end
    -- /giveweapon <arma> [raritate] = tie;  /giveweapon <id> <arma> [raritate] = altcuiva
    local id, w, r = tonumber(args[1]), args[2], args[3]
    if not id and src ~= 0 then id, w, r = src, args[1], args[2] end
    if not id or not Players[id] or (w and not Config.Weapons[w]) then
        local msg = 'Foloseste: /giveweapon <arma> [Comun|Rar|Epic|Legendar] (tie) sau /giveweapon <id> <arma> [raritate]. Arme: ' .. table.concat(weaponKeys(), ', ')
        if src == 0 then print(msg) else Notify(src, msg, 'error') end
        return
    end
    if r then r = r:sub(1, 1):upper() .. r:sub(2):lower() end
    if r and rarityOrder(r) == 1 and r ~= 'Comun' then r = nil end
    GiveWeaponLoot(id, w, r)
end, false)

-- ---------------- gloante ----------------
local function equippedOfType(p, ammoType)
    for _, id in ipairs(p.data.equipped) do
        local it = findWeapon(p, id)
        if it and Config.Weapons[it.w].ammoType == ammoType then return it end
    end
    return nil
end

--- folosesti o cutie de gloante: merg in prima arma echipata de acel tip
function UseAmmoItem(src, item)
    local p = Players[src]
    local def = Config.Items[item]
    local it = p and equippedOfType(p, def.ammoType)
    if not it then return Notify(src, 'Echipeaza intai o arma care foloseste ' .. def.label:lower() .. '.', 'error') end
    local wdef = Config.Weapons[it.w]
    if (it.ammo or 0) >= wdef.ammo then return Notify(src, wdef.label .. ' e plina de gloante.', 'info') end
    if not RemoveItem(src, item, 1) then return end
    it.ammo = math.min(wdef.ammo, (it.ammo or 0) + def.amount)
    SavePlayer(src)
    SendData(src)
    TriggerClientEvent('consta:setAmmo', src, wdef.hash, it.ammo)
    Notify(src, ('%s: %d gloante'):format(wdef.label, it.ammo), 'success')
end

-- clientul trimite gloantele ramase in armele echipate (dupa ce trage)
RegisterNetEvent('consta:syncAmmo', function(list)
    local src = source
    local p = Players[src]
    if not p or type(list) ~= 'table' then return end
    local changed = false
    for id, n in pairs(list) do
        local it = findWeapon(p, tonumber(id))
        n = math.floor(tonumber(n) or 0)
        -- doar in jos: clientul nu poate sa-si adauge gloante
        if it and n >= 0 and n < (it.ammo or 0) then it.ammo = n changed = true end
    end
    if changed then SavePlayer(src) end
end)

-- ---------------- cufere ----------------
function OpenChest(src, item)
    local p = Players[src]
    local loot = Config.Chests[item]
    if not p or not loot then return end
    if not RemoveItem(src, item, 1) then return end
    local got, lastWeapon = {}, nil
    for _, l in ipairs(loot) do
        if math.random() <= (l.chance or 1.0) then
            if l.weapon then
                local w = GiveWeaponLoot(src, nil, l.rarity or RollRarity(l.luck or 1.0), true)
                if w then lastWeapon = w got[#got + 1] = { text = Config.Weapons[w.w].label, r = w.r, weapon = true } end
            elseif l.ammoForWeapon and lastWeapon then
                local wdef = Config.Weapons[lastWeapon.w]
                for k, idef in pairs(Config.Items) do
                    if idef.use == 'ammo' and idef.ammoType == wdef.ammoType then
                        GiveItem(src, k, l.ammoForWeapon)
                        got[#got + 1] = { text = l.ammoForWeapon .. 'x ' .. idef.label, r = idef.rar }
                        break
                    end
                end
            elseif l.item and Config.Items[l.item] then
                GiveItem(src, l.item, l.count or 1)
                got[#got + 1] = { text = (l.count or 1) .. 'x ' .. Config.Items[l.item].label, r = Config.Items[l.item].rar }
            elseif l.money then
                AddMoney(src, l.money)
                got[#got + 1] = { text = '+' .. FormatMoney(l.money) .. ' bani', r = 'Rar' }
            end
        end
    end
    TriggerClientEvent('consta:chestOpened', src, { name = Config.Items[item].label, items = got })
    for _, g in ipairs(got) do
        if g.weapon and g.r == 'Legendar' then Announce(('%s a scos o arma LEGENDARA dintr-un cufar: %s!'):format(p.name, g.text)) end
    end
end
