-- ============================================================
--  Unelte de dezvoltator (/dev): locatiile serverului editabile din joc.
--  Lista de mai jos se face singura din config.lua: orice cursa, job sau misiune
--  noua apare automat in meniul /dev. Ce schimbi in joc se salveaza pe server
--  (KVP 'devpoints') si se aplica peste config.lua, fara restart.
-- ============================================================
DevSets, DevOrder = {}, {}
local Originals = {}

local function pt(v)   -- vector -> tabel simplu (pentru json / NUI)
    if not v then return nil end
    return { x = v.x, y = v.y, z = v.z, h = v.w }
end

local function vec(p, heading)
    if heading then return vector4(p.x + 0.0, p.y + 0.0, p.z + 0.0, (p.h or 0.0) + 0.0) end
    return vector3(p.x + 0.0, p.y + 0.0, p.z + 0.0)
end

--- inregistreaza o locatie editabila
--- kind: 'one' (un punct) sau 'list' (mai multe, in ordine); heading: are si directie (vector4)
local function add(id, group, label, kind, heading, get, set, extra)
    local s = { id = id, group = group, label = label, kind = kind, heading = heading, get = get, set = set, path = extra and extra.path, named = extra and extra.named, line = extra and extra.line }
    DevSets[id] = s
    DevOrder[#DevOrder + 1] = id
end

local function one(id, group, label, heading, tbl, key, path)
    add(id, group, label, 'one', heading, function() return pt(tbl[key]) end, function(v) tbl[key] = vec(v, heading) end, { path = path })
end

local function list(id, group, label, heading, tbl, key, path, line)
    add(id, group, label, 'list', heading,
        function() local o = {} for i, v in ipairs(tbl[key] or {}) do o[i] = pt(v) end return o end,
        function(v) local o = {} for i, p in ipairs(v) do o[i] = vec(p, heading) end tbl[key] = o end,
        { path = path, line = line })
end

local function build()
    -- spawn si hub
    add('hub_spawn', 'Spawn si hub', 'Spawn-ul jucatorilor (hub)', 'one', true,
        function() return pt(Config.Hub.spawn) end,
        function(v) Config.Hub.spawn = vec(v, true) Config.Hub.blip = vec(v, false) end, { path = 'Config.Hub.spawn' })
    one('veh_spawn', 'Spawn si hub', 'Unde apar masinile (garaj, misiuni)', true, Config, 'VehicleSpawn', 'Config.VehicleSpawn')
    local pkeys = {}
    for key in pairs(Config.Points) do pkeys[#pkeys + 1] = key end
    table.sort(pkeys)
    for _, key in ipairs(pkeys) do
        local p = Config.Points[key]
        one('point_' .. key, 'Spawn si hub', 'Punct hub: ' .. p.label, false, p, 'coords', ('Config.Points.%s.coords'):format(key))
    end
    add('teleports', 'Spawn si hub', 'Teleporturi (meniul M)', 'list', true,
        function() local o = {} for i, t in ipairs(Config.Teleports) do local q = pt(t.coords) q.name = t.name q.area = t.area o[i] = q end return o end,
        function(v) local o = {} for i, p in ipairs(v) do o[i] = { name = p.name or ('Teleport ' .. i), area = p.area or '', coords = vec(p, true) } end Config.Teleports = o end,
        { path = 'Config.Teleports', named = true })

    -- joburi
    local jobs = {}
    for k in pairs(Config.Jobs) do jobs[#jobs + 1] = k end
    table.sort(jobs)
    for _, k in ipairs(jobs) do
        local j = Config.Jobs[k]
        list('job_' .. k .. '_stops', 'Joburi', j.name .. ': opriri', false, j, 'stops', ('Config.Jobs.%s.stops'):format(k), j.air)
        add('job_' .. k .. '_spawn', 'Joburi', j.name .. ': unde apare vehiculul', 'one', true,
            function() return pt(j.spawn or Config.VehicleSpawn) end, function(v) j.spawn = vec(v, true) end, { path = ('Config.Jobs.%s.spawn'):format(k) })
        if j.depot then one('job_' .. k .. '_depot', 'Joburi', j.name .. ': depou', false, j, 'depot', ('Config.Jobs.%s.depot'):format(k)) end
        if j.dropoff then one('job_' .. k .. '_dropoff', 'Joburi', j.name .. ': unde lasi masinile', false, j, 'dropoff', ('Config.Jobs.%s.dropoff'):format(k)) end
        if j.hospital then one('job_' .. k .. '_hospital', 'Joburi', j.name .. ': spital', false, j, 'hospital', ('Config.Jobs.%s.hospital'):format(k)) end
    end

    -- curse
    for i, r in ipairs(Config.Races) do
        one('race_' .. r.id .. '_start', 'Curse', r.name .. ': start', true, r, 'start', ('Config.Races[%d].start'):format(i))
        list('race_' .. r.id .. '_cp', 'Curse', r.name .. ': marcaje (checkpoint-uri)', false, r, 'checkpoints', ('Config.Races[%d].checkpoints'):format(i), true)
    end

    -- misiuni si evenimente
    for i, m in ipairs(Config.Missions) do
        one('mission_' .. m.id, 'Misiuni si evenimente', m.name .. ': destinatie', false, m, 'dest', ('Config.Missions[%d].dest'):format(i))
    end
    list('event_drops', 'Misiuni si evenimente', 'Locuri pentru lada de aprovizionare', false, Config.Events, 'drops', 'Config.Events.drops')

    -- arena si raid
    one('arena_center', 'Arena si raid', 'Arena: centrul zonei', false, Config.Arena, 'center', 'Config.Arena.center')
    list('arena_spawns', 'Arena si raid', 'Arena: puncte de spawn', true, Config.Arena, 'spawns', 'Config.Arena.spawns')
    one('raid_center', 'Arena si raid', 'Raid: centrul depozitului', false, Config.Raid, 'center', 'Config.Raid.center')
    one('raid_start', 'Arena si raid', 'Raid: unde intra echipa', true, Config.Raid, 'start', 'Config.Raid.start')

    one('creator_room', 'Spawn si hub', 'Camera de creare a personajului', true, Config.Creator, 'room', 'Config.Creator.room')
    one('pawn', 'Misiuni si evenimente', 'Amanetul', false, Config.Pawn, 'coords', 'Config.Pawn.coords')
    one('showroom_entry', 'Spawn si hub', 'Showroom: intrarea (E)', false, Config.Showroom, 'entry', 'Config.Showroom.entry')
    one('showroom_spot', 'Spawn si hub', 'Showroom: unde sta masina', true, Config.Showroom, 'spot', 'Config.Showroom.spot')
    one('scrapyard', 'Misiuni si evenimente', 'Remat (vinzi masina)', false, Config.Scrapyard, 'coords', 'Config.Scrapyard.coords')
    for fk, f in pairs(Config.Factions) do
        one('fac_' .. fk .. '_station', 'Factiuni', f.label .. ': sectia (duty, armurerie)', false, f, 'station', ('Config.Factions.%s.station'):format(fk))
        if f.armory then one('fac_' .. fk .. '_armory', 'Factiuni', f.label .. ': armurerie', false, f, 'armory', ('Config.Factions.%s.armory'):format(fk)) end
        one('fac_' .. fk .. '_garage', 'Factiuni', f.label .. ': garajul de serviciu', true, f, 'garage', ('Config.Factions.%s.garage'):format(fk))
        if f.lab then one('fac_' .. fk .. '_lab', 'Factiuni', f.label .. ': laborator', false, f, 'lab', ('Config.Factions.%s.lab'):format(fk)) end
    end
    one('jail_cell', 'Factiuni', 'Inchisoare: celula', true, Config.Jail, 'cell', 'Config.Jail.cell')
    one('jail_release', 'Factiuni', 'Inchisoare: iesirea', true, Config.Jail, 'release', 'Config.Jail.release')
    list('jail_jobs', 'Factiuni', 'Inchisoare: muncile din curte', false, Config.Jail, 'jobs', 'Config.Jail.jobs')
    list('drug_grow', 'Droguri', 'Plantatii ascunse', false, Config.Drugs, 'growSpots', 'Config.Drugs.growSpots')
    for i, l in ipairs(Config.Drugs.labs) do one('drug_lab_' .. l.kind, 'Droguri', l.label, false, l, 'coords', ('Config.Drugs.labs[%d].coords'):format(i)) end
    one('drug_dealer', 'Droguri', 'Dealerul', true, Config.Drugs.dealer, 'coords', 'Config.Drugs.dealer.coords')
    for i, z in ipairs(Config.Drugs.zones) do one('drug_zone_' .. z.id, 'Droguri', 'Zona de vanzare: ' .. z.name, false, z, 'coords', ('Config.Drugs.zones[%d].coords'):format(i)) end
    for i, st in ipairs(Config.Stores) do one('store_' .. i, 'Jafuri', 'Magazin: ' .. st.name, false, st, 'coords', ('Config.Stores[%d].coords'):format(i)) end
    for i, b in ipairs(Config.Fleeca) do one('fleeca_' .. i, 'Jafuri', 'Seif: ' .. b.name, false, b, 'vault', ('Config.Fleeca[%d].vault'):format(i)) end
    one('laundry', 'Jafuri', 'Spalatoria de bani', false, Config.Laundry, 'coords', 'Config.Laundry.coords')
    for i, b in ipairs(Config.Business.list) do one('biz_' .. b.id, 'Afaceri', 'Afacere: ' .. b.name, false, b, 'coords', ('Config.Business.list[%d].coords'):format(i)) end
    -- ateliere de crafting
    for i, b in ipairs(Config.CraftBenches) do
        one('craft_' .. i, 'Misiuni si evenimente', 'Atelier: ' .. b.name, false, b, 'coords', ('Config.CraftBenches[%d].coords'):format(i))
    end
    -- case
    for i, h in ipairs(Config.Houses) do
        one('house_' .. h.id, 'Case', h.name .. ': usa', true, h, 'door', ('Config.Houses[%d].door'):format(i))
    end
    for _, k in ipairs({ 'low', 'mid', 'high' }) do
        local it = Config.Interiors[k]
        if it then
            one('int_' .. k .. '_enter', 'Case', it.label .. ': unde intri', true, it, 'enter', ('Config.Interiors.%s.enter'):format(k))
            one('int_' .. k .. '_exit', 'Case', it.label .. ': usa de iesire', false, it, 'exit', ('Config.Interiors.%s.exit'):format(k))
            one('int_' .. k .. '_wardrobe', 'Case', it.label .. ': dulap', false, it, 'wardrobe', ('Config.Interiors.%s.wardrobe'):format(k))
            one('int_' .. k .. '_bed', 'Case', it.label .. ': pat', false, it, 'bed', ('Config.Interiors.%s.bed'):format(k))
        end
    end

    for id, s in pairs(DevSets) do Originals[id] = json.decode(json.encode(s.get())) end
end
build()

--- aplica modificarile salvate peste config.lua; nil = inapoi la config.lua
function DevApply(over)
    for id, s in pairs(DevSets) do
        local v = over and over[id]
        if v == nil then v = Originals[id] end
        if v ~= nil and (s.kind == 'one' or type(v) == 'table') then
            local ok, err = pcall(s.set, v)
            if not ok then print('[consta_rpg] /dev: nu am putut aplica ' .. id .. ': ' .. tostring(err)) end
        end
    end
end

-- culoarea fiecarui grup (meniu, marcaje, blip-uri pe harta: culoarea GTA a blip-ului)
DevGroupStyle = {
    ['Spawn si hub']          = { color = '#3DD6F5', rgb = { 61, 214, 245 },  blip = 3 },
    ['Joburi']                = { color = '#FFC24B', rgb = { 255, 194, 75 },  blip = 5 },
    ['Curse']                 = { color = '#FF6B5A', rgb = { 255, 107, 90 },  blip = 1 },
    ['Misiuni si evenimente'] = { color = '#5EE38E', rgb = { 94, 227, 142 },  blip = 2 },
    ['Arena si raid']         = { color = '#FF8A4D', rgb = { 255, 138, 77 },  blip = 17 },
    ['Case']                  = { color = '#B98CFF', rgb = { 185, 140, 255 }, blip = 27 },
    ['Factiuni']              = { color = '#3D8BFF', rgb = { 61, 139, 255 },  blip = 38 },
    ['Droguri']               = { color = '#7CF0A6', rgb = { 124, 240, 166 }, blip = 25 },
    ['Jafuri']                = { color = '#FF5CC8', rgb = { 255, 92, 200 },  blip = 48 },
    ['Afaceri']               = { color = '#E7D27C', rgb = { 231, 210, 124 }, blip = 46 },
}
function DevStyle(group) return DevGroupStyle[group] or { color = '#C9D3E3', rgb = { 201, 211, 227 }, blip = 4 } end

--- lista pentru meniul /dev (fara functii)
function DevPayload(over)
    local sets = {}
    for _, id in ipairs(DevOrder) do
        local s = DevSets[id]
        sets[#sets + 1] = { id = id, group = s.group, label = s.label, kind = s.kind, heading = s.heading, path = s.path, named = s.named, line = s.line,
            value = s.get(), changed = over and over[id] ~= nil or false, color = DevStyle(s.group).color }
    end
    return sets
end
