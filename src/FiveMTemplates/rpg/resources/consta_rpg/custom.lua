-- ============================================================
--  Continut adaugat din CONSTA Optimise (Server FiveM › Iteme / Haine)
--  Fisierele stau in resursa consta_custom (nu se sterg la update-ul serverului):
--    items.json   iteme noi + schimbari la cele din joc (nume, pret, greutate, iconita)
--    clothes.json numele hainelor add-on (colectie + numar)
--  Iconitele foto: resursa consta_icons (SwisserDev/fivem-icons-photoreal, CC0)
-- ============================================================

-- iconitele foto pentru itemele si armele din joc (categorie/fisier din pachetul de iconite)
local IMG = {
    ammo_pistol = 'ammo/pistol_ammo', ammo_rifle = 'ammo/rifle_ammo', ammo_shotgun = 'ammo/shotgun_ammo', ammo_smg = 'ammo/smg_ammo', ammo_sniper = 'ammo/snp_ammo',
    armura = 'police/armor', artificii = 'misc/firework', bani_murdari = 'valuables/moneybag', bijuterii = 'valuables/diamond_ring',
    bilet_tp = 'documents/receipt', booster_xp = 'drink/energy_shot', burger = 'food/burger', ceas_aur = 'valuables/golden_watch',
    chimicale = 'drugs/glass_jar_chemicals', cocaina = 'drugs/cokebaggy', componente = 'materials/screws',
    cufar_arme = 'bags/gun_case', cufar_aur = 'security/safe_box', cufar_medical = 'medical/paramedic_bag', cufar_munitie = 'ammo/ammo_can',
    cutie = 'misc/cardboard_box', cutie_strada = 'misc/cardboard_box', cutie_arme = 'ammo/ammo_box_empty', cutie_masini = 'vehicle_parts/vehicle_key',
    cutie_murdara = 'bags/duffel_bag', cutie_legendara = 'security/wall_safe',
    electronice = 'materials/circuit_board_scrap', energizant = 'drink/energy_drink', fier = 'materials/iron', frunze_coca = 'drugs/cocaineleaf',
    hack = 'tech/hacking_device', iarba_cruda = 'drugs/weed_bud', iarba = 'drugs/weed_brick', kit_reparatii = 'tools/repairkit', laptop = 'tech/laptop',
    medkit = 'medical/medkit', nitro = 'vehicle_tuning/nitrous', parasuta = 'misc/parachute', pastile = 'drugs/xtcbaggy', placuta = 'vehicle_tuning/veh_plates',
    portofel = 'misc/wallet', pungi = 'drugs/empty_weed_bag', seminte = 'drugs/weed_seed', sperclu = 'tools/lockpick', stofa = 'materials/cloth',
    telefon_furat = 'tech/phone',
}
for k, v in pairs(IMG) do if Config.Items[k] and not Config.Items[k].img then Config.Items[k].img = v end end
for _, w in pairs(Config.Weapons) do
    if w.hash and not w.img then w.img = 'weapons/' .. string.lower(w.hash) end
end

local function readJson(file)
    local raw = LoadResourceFile('consta_custom', file)
    if not raw or raw == '' then return nil end
    local ok, t = pcall(json.decode, raw)
    if ok and type(t) == 'table' then return t end
    print('^3[consta_rpg] consta_custom/' .. file .. ' nu e un JSON valid, il sar^0')
    return nil
end

-- catalogul itemelor din joc (pentru aplicatie), scris INAINTE de schimbarile din items.json
if IsDuplicityVersion() then
    local cat = { items = {}, weapons = {}, version = GetResourceMetadata(GetCurrentResourceName(), 'version', 0) }
    for id, it in pairs(Config.Items) do
        local shop = false
        for _, k in ipairs(Config.ItemShop) do if k == id then shop = true break end end
        cat.items[#cat.items + 1] = { id = id, label = it.label, desc = it.desc, weight = it.weight, price = it.price or 0, rar = it.rar, use = it.use, img = it.img, icon = it.icon,
            shop = shop, pawn = Config.Pawn and Config.Pawn.prices[id] or 0 }
    end
    for id, w in pairs(Config.Weapons) do
        cat.weapons[#cat.weapons + 1] = { id = id, label = w.label, hash = w.hash, weight = w.weight, img = w.img, ammo = w.ammoType }
    end
    table.sort(cat.items, function(a, b) return a.id < b.id end)
    table.sort(cat.weapons, function(a, b) return a.id < b.id end)
    SaveResourceFile(GetCurrentResourceName(), 'catalog.json', json.encode(cat), -1)
end

-- efecte permise pentru itemele noi (ce face itemul cand il folosesti)
local USES = { none = true, heal = true, snack = true, armor = true, speed = true, repair = true, parachute = true, fireworks = true, pawn = true }
local RARS = { Comun = true, Rar = true, Epic = true, Legendar = true }

CustomItems = {}
local items = readJson('items.json')
if items then
    local n, ch = 0, 0
    for id, v in pairs(items) do
        if type(id) == 'string' and id:match('^[a-z0-9_]+$') and #id <= 40 and type(v) == 'table' then
            local it = Config.Items[id]
            if it then
                -- schimbari la un item din joc: doar campurile sigure
                if type(v.label) == 'string' and v.label ~= '' then it.label = v.label:sub(1, 40) end
                if type(v.desc) == 'string' then it.desc = v.desc:sub(1, 160) end
                if tonumber(v.weight) then it.weight = math.max(0, math.min(50, tonumber(v.weight))) end
                if tonumber(v.price) then it.price = math.max(0, math.floor(tonumber(v.price))) end
                if type(v.img) == 'string' and v.img:match('^[a-z0-9_]+/[a-z0-9_]+$') then it.img = v.img end
                ch = ch + 1
            elseif v.custom then
                Config.Items[id] = {
                    label = type(v.label) == 'string' and v.label:sub(1, 40) or id,
                    desc = type(v.desc) == 'string' and v.desc:sub(1, 160) or '',
                    icon = 'box',
                    img = type(v.img) == 'string' and v.img:match('^[a-z0-9_]+/[a-z0-9_]+$') and v.img or nil,
                    rar = RARS[v.rar] and v.rar or 'Comun',
                    price = math.max(0, math.floor(tonumber(v.price) or 0)),
                    weight = math.max(0, math.min(50, tonumber(v.weight) or 0.5)),
                    use = USES[v.use] and v.use or 'none',
                    custom = true,
                }
                CustomItems[#CustomItems + 1] = id
                n = n + 1
            end
            -- pret la amanet (itemul se vinde acolo)
            if Config.Items[id] and tonumber(v.pawn) and tonumber(v.pawn) > 0 and Config.Pawn then
                Config.Pawn.prices[id] = math.floor(tonumber(v.pawn))
                if Config.Items[id].custom then Config.Items[id].use = 'pawn' end
            end
            if Config.Items[id] and v.shop and (Config.Items[id].price or 0) > 0 then
                local have = false
                for _, k in ipairs(Config.ItemShop) do if k == id then have = true break end end
                if not have then Config.ItemShop[#Config.ItemShop + 1] = id end
            end
        end
    end
    if IsDuplicityVersion() and (n > 0 or ch > 0) then print(('^2[consta_rpg] din CONSTA Optimise: %d iteme noi, %d iteme schimbate^0'):format(n, ch)) end
end

-- hainele add-on: { "mp_m_colectie": { g = "m", title = "...", items = { ["11:0"] = { label = "Geaca" } } } }
ClothesDb = readJson('clothes.json') or {}

--- numele unei haine add-on (colectie + numar in colectie), sau nil
function ClothLabel(collection, comp, localIdx)
    if not collection then return nil end
    local c = ClothesDb[collection] or ClothesDb[collection:gsub('^p_', '')] or ClothesDb['p_' .. collection]
    local e = c and c.items and c.items[tostring(comp) .. ':' .. tostring(localIdx)]
    return e and e.label or nil
end
