-- ============================================================
--  CONSTA RPG Fun - setari
--  Tot ce e aici se poate schimba. Coordonatele le iei in joc cu /coords.
-- ============================================================
Config = {}

Config.ServerName = 'CONSTA RPG'
Config.StartMoney = 5000
Config.Currency = '$'

-- XP necesar pentru a trece de la nivelul L la L+1 (progres rapid la inceput)
Config.XpBase = 300
Config.XpStep = 200
Config.MaxLevel = 100
-- bani primiti la fiecare nivel nou: nivel * LevelBonus
Config.LevelBonus = 500

-- hub-ul: aici apari si aici sunt toate activitatile
Config.Hub = {
    spawn = vector4(195.17, -933.77, 30.69, 144.0),
    blip = vector3(195.17, -933.77, 30.69),
}

-- punctele din hub (apesi E langa ele)
Config.Points = {
    missions = { coords = vector3(181.0, -962.0, 30.1), label = 'Misiuni', blip = 280, color = 3 },
    shop     = { coords = vector3(215.8, -905.4, 30.69), label = 'Magazin & garaj', blip = 225, color = 5 },
    race     = { coords = vector3(224.5, -879.3, 30.49), label = 'Curse', blip = 315, color = 1 },
}

-- unde apare masina scoasa din garaj sau cea de misiune
Config.VehicleSpawn = vector4(229.6, -800.8, 30.57, 160.0)

-- ---------------- misiuni ----------------
-- type 'delivery': iei o duba din hub si o duci la destinatie
Config.Missions = {
    {
        id = 'delivery_city', name = 'Livrare rapida', diff = 'Usor', minLevel = 1,
        desc = 'Du coletul peste oras fara sa strici duba.',
        vehicle = 'speedo', dest = vector3(-1037.6, -2737.4, 20.17), destLabel = 'Aeroportul LS',
        xp = 150, money = 1200, time = 300,
    },
    {
        id = 'delivery_pier', name = 'Marfa pentru chei', diff = 'Usor', minLevel = 1,
        desc = 'Livreaza marfa la Del Perro Pier.',
        vehicle = 'speedo', dest = vector3(-1604.5, -1031.1, 13.02), destLabel = 'Del Perro Pier',
        xp = 180, money = 1500, time = 300,
    },
    {
        id = 'delivery_sandy', name = 'Drum lung la Sandy', diff = 'Mediu', minLevel = 3,
        desc = 'Transport la aerodromul din Sandy Shores. Drum lung, plata buna.',
        vehicle = 'mule', dest = vector3(1747.8, 3273.6, 41.14), destLabel = 'Aerodromul Sandy Shores',
        xp = 400, money = 4000, time = 600,
    },
    {
        id = 'delivery_paleto', name = 'Convoi spre Paleto', diff = 'Greu', minLevel = 6,
        desc = 'Cel mai lung drum: pana in Paleto Bay, cu marfa grea.',
        vehicle = 'mule', dest = vector3(-142.4, 6355.6, 31.49), destLabel = 'Paleto Bay',
        xp = 750, money = 7500, time = 900,
    },
}
-- bonus daca duba ajunge aproape intreaga (procent din plata)
Config.NoDamageBonus = 0.25

-- ---------------- curse ----------------
Config.Races = {
    {
        id = 'city_sprint', name = 'Sprint prin centru', minLevel = 1,
        vehicle = 'futo',
        start = vector4(224.5, -872.0, 30.49, 250.0),
        checkpoints = {
            vector3(317.0, -862.0, 29.29),
            vector3(400.0, -850.0, 29.35),
            vector3(397.0, -965.0, 29.43),
            vector3(390.0, -1060.0, 29.37),
            vector3(270.0, -1050.0, 29.21),
            vector3(160.0, -1030.0, 29.33),
            vector3(120.0, -930.0, 29.80),
            vector3(205.0, -860.0, 30.49),
        },
        xp = 250, money = 2000, minTime = 25, record = 60,
    },
}

-- ---------------- evenimente automate ----------------
Config.Events = {
    enabled = true,
    every = 20 * 60,      -- secunde intre evenimente
    duration = 8 * 60,    -- cat timp sta lada pe harta
    drops = {
        vector3(150.0, -1040.0, 29.3),
        vector3(1100.0, -780.0, 57.6),
        vector3(-1180.0, -880.0, 13.9),
        vector3(470.0, -1300.0, 29.2),
        vector3(-500.0, -250.0, 35.7),
    },
    xp = 300, money = 5000,
}

-- ---------------- recompensa zilnica (zilele 1-7, apoi se reia) ----------------
Config.Daily = {
    { money = 1000, xp = 50 },
    { money = 1500, xp = 75 },
    { money = 2000, xp = 100 },
    { money = 2500, xp = 125 },
    { money = 3000, xp = 150 },
    { money = 4000, xp = 200 },
    { money = 7500, xp = 400 },
}

-- ---------------- magazin: masini ----------------
-- rar: Comun / Rar / Epic / Legendar (doar culoarea din magazin, deocamdata)
Config.Vehicles = {
    { model = 'blista',   name = 'Blista',    price = 0,      level = 1,  rar = 'Comun' },
    { model = 'futo',     name = 'Futo',      price = 8000,   level = 1,  rar = 'Comun' },
    { model = 'sultan',   name = 'Sultan',    price = 15000,  level = 3,  rar = 'Rar' },
    { model = 'elegy2',   name = 'Elegy RH8', price = 22000,  level = 5,  rar = 'Rar' },
    { model = 'kuruma',   name = 'Kuruma',    price = 30000,  level = 8,  rar = 'Rar' },
    { model = 'sultanrs', name = 'Sultan RS', price = 62000,  level = 15, rar = 'Epic' },
    { model = 'banshee2', name = 'Banshee 900R', price = 95000, level = 20, rar = 'Epic' },
    { model = 'zentorno', name = 'Zentorno',  price = 180000, level = 30, rar = 'Legendar' },
}

-- ============================================================
--  0.2.0: inventar, iteme, battlepass, teleport, garaj, personaj
-- ============================================================

-- itemele din inventar (tasta I). use = ce face cand il folosesti
Config.Items = {
    medkit      = { label = 'Trusa medicala',      desc = 'Iti umple viata.',                             icon = 'heart',   rar = 'Comun',    price = 600,  use = 'heal' },
    burger      = { label = 'Burger',              desc = '+40 viata. Bun intre misiuni.',               icon = 'food',    rar = 'Comun',    price = 150,  use = 'snack' },
    armura      = { label = 'Vesta antiglont',     desc = 'Armura plina.',                               icon = 'shield',  rar = 'Rar',      price = 1500, use = 'armor' },
    energizant  = { label = 'Bautura energizanta', desc = 'Alergi si inoti mai repede 90 de secunde.',    icon = 'bolt',    rar = 'Comun',    price = 400,  use = 'speed' },
    kit_reparatii = { label = 'Kit de reparatii',  desc = 'Repara masina in care esti.',                 icon = 'wrench',  rar = 'Rar',      price = 1200, use = 'repair' },
    nitro       = { label = 'Butelie de nitro',    desc = 'Masina ta primeste putere dubla 10 secunde.',  icon = 'flame',   rar = 'Epic',     price = 2500, use = 'nitro' },
    parasuta    = { label = 'Parasuta',            desc = 'Pentru sarituri de pe cladiri si din avion.',  icon = 'para',    rar = 'Comun',    price = 300,  use = 'parachute' },
    artificii   = { label = 'Artificii',           desc = 'Spectacol de artificii deasupra ta.',          icon = 'spark',   rar = 'Rar',      price = 800,  use = 'fireworks' },
    booster_xp  = { label = 'Booster XP x2',       desc = 'XP dublu 30 de minute.',                       icon = 'star',    rar = 'Epic',     price = 0,    use = 'boost' },
    bilet_tp    = { label = 'Bilet de teleport',   desc = 'Un teleport din meniul M fara asteptare.',     icon = 'pin',     rar = 'Rar',      price = 0,    use = 'tpticket' },
    cutie       = { label = 'Cutie misterioasa',   desc = 'Bani, iteme sau un booster. Se castiga jucand, nu se cumpara.', icon = 'box', rar = 'Legendar', price = 0, use = 'box' },
}
-- ordinea in magazinul de iteme din meniul M (doar ce are pret)
Config.ItemShop = { 'medkit', 'burger', 'armura', 'energizant', 'kit_reparatii', 'nitro', 'parasuta', 'artificii' }
-- ce poate iesi din cutia misterioasa (sansa = greutate)
Config.BoxLoot = {
    { money = 5000, w = 30 }, { money = 12000, w = 12 },
    { item = 'medkit', count = 3, w = 15 }, { item = 'armura', count = 2, w = 12 },
    { item = 'nitro', count = 2, w = 10 }, { item = 'booster_xp', count = 1, w = 8 },
    { item = 'bilet_tp', count = 3, w = 8 }, { item = 'artificii', count = 3, w = 5 },
    { weapon = true, w = 14 },
}
-- iteme primite la start
Config.StartItems = { medkit = 2, burger = 3, parasuta = 1 }
-- sansa (0-1) sa primesti un item bonus dupa o misiune / cursa
Config.ActivityDrops = {
    { item = 'medkit', chance = 0.35 }, { item = 'energizant', chance = 0.25 },
    { item = 'kit_reparatii', chance = 0.15 }, { item = 'cutie', chance = 0.08 },
}

-- teleport din meniul M: gratuit, cu asteptare intre teleporturi (secunde)
Config.TeleportCooldown = 90
Config.Teleports = {
    { name = 'Hub CONSTA',          area = 'Legion Square',    coords = vector4(195.17, -933.77, 30.69, 144.0) },
    { name = 'Aeroportul LS',       area = 'Los Santos',       coords = vector4(-1037.6, -2737.4, 20.17, 330.0) },
    { name = 'Del Perro Pier',      area = 'Del Perro',        coords = vector4(-1604.5, -1031.1, 13.02, 50.0) },
    { name = 'Semnul Vinewood',     area = 'Dealurile Vinewood', coords = vector4(711.4, 1198.1, 348.5, 180.0) },
    { name = 'Mount Chiliad',       area = 'Varful muntelui',  coords = vector4(501.8, 5604.5, 797.9, 170.0) },
    { name = 'Sandy Shores',        area = 'Desertul',         coords = vector4(1747.8, 3273.6, 41.14, 100.0) },
    { name = 'Paleto Bay',          area = 'Nordul hartii',    coords = vector4(-142.4, 6355.6, 31.49, 315.0) },
    { name = 'Plaja Vespucci',      area = 'Vespucci',         coords = vector4(-1223.0, -1490.0, 4.37, 125.0) },
}

-- garajul (tasta K): masina apare langa tine
Config.GarageCooldown = 20
Config.RepairPrice = 500

-- battlepass: gratuit pentru toti, XP-ul de sezon vine din tot ce faci
Config.Battlepass = {
    season = 1,
    name = 'Sezonul 1: Noaptea Orasului',
    tierXp = 600,
    tiers = {
        { money = 2500 }, { item = 'medkit', count = 3 }, { item = 'energizant', count = 3 }, { money = 5000 }, { item = 'cutie', count = 1 },
        { item = 'armura', count = 2 }, { item = 'booster_xp', count = 1 }, { money = 7500 }, { item = 'nitro', count = 2 }, { title = 'Pilot de noapte' },
        { item = 'kit_reparatii', count = 3 }, { money = 10000 }, { item = 'bilet_tp', count = 5 }, { item = 'cufar_arme', count = 1 }, { vehicle = 'comet2', name = 'Pfister Comet' },
        { money = 12500 }, { item = 'artificii', count = 5 }, { item = 'booster_xp', count = 2 }, { money = 15000 }, { title = 'Legenda strazii' },
        { item = 'cufar_aur', count = 1 }, { money = 20000 }, { item = 'nitro', count = 4 }, { item = 'armura', count = 5 }, { vehicle = 'infernus', name = 'Pegassi Infernus' },
        { money = 30000 }, { item = 'booster_xp', count = 3 }, { item = 'cufar_arme', count = 3 }, { money = 50000 }, { vehicle = 'cheetah', name = 'Grotti Cheetah', title = 'Regele sezonului' },
    },
}

-- crearea personajului (camera de creare din joc)
Config.Creator = {
    room = vector4(402.86, -996.73, -100.0, 180.0),   -- se poate muta din /dev
}

-- tuner (din garaj, tasta K): pret pe fiecare treapta de performanta, pret fix pe schimbarile de aspect
Config.Tune = {
    engine = { label = 'Motor',         max = 3, price = 4000 },
    brakes = { label = 'Frane',         max = 2, price = 2000 },
    trans  = { label = 'Transmisie',    max = 2, price = 3000 },
    susp   = { label = 'Suspensie',     max = 3, price = 1500 },
    armor  = { label = 'Blindaj',       max = 4, price = 2500 },
    turbo  = { label = 'Turbo',         max = 1, price = 8000 },
    cosmetic = 400, -- vopsea, geamuri, xenon, neon, jante, eleron (fiecare schimbare)
}
-- culorile de vopsea din tuner (index GTA, nume afisat, culoare pentru meniu)
Config.Paints = {
    { 0, 'Negru', '#0D0D0D' }, { 111, 'Alb', '#F2F2F2' }, { 4, 'Argintiu', '#B8BCC2' }, { 27, 'Rosu', '#C1121F' },
    { 38, 'Portocaliu', '#F77F00' }, { 89, 'Galben', '#FFD60A' }, { 55, 'Verde lime', '#7BD13A' }, { 49, 'Verde inchis', '#1B4332' },
    { 64, 'Albastru', '#1D4ED8' }, { 70, 'Albastru deschis', '#38BDF8' }, { 145, 'Mov', '#7C3AED' }, { 135, 'Roz', '#F472B6' },
    { 12, 'Negru mat', '#222222' }, { 120, 'Crom', '#D9DDE3' }, { 158, 'Auriu', '#C9A227' },
}

-- ============================================================
--  0.3.0: arene PvP, joburi, arme cu raritate, raiduri co-op
-- ============================================================
-- PvP in lumea libera (false = nu te poti rani cu alti jucatori in afara arenelor / raidurilor)
Config.FreeRoamPvP = false

-- puncte noi in hub
Config.Points.jobs  = { coords = vector3(203.6, -975.2, 30.1), label = 'Centrul de joburi', blip = 408, color = 2 }
Config.Points.arena = { coords = vector3(165.3, -945.0, 30.1), label = 'Arene PvP', blip = 437, color = 1 }
Config.Points.raid  = { coords = vector3(220.4, -945.6, 30.6), label = 'Raiduri co-op', blip = 84, color = 46 }

-- ---------------- arme ----------------
-- comps = accesorii puse in functie de raritate (cele care nu se potrivesc sunt ignorate de joc)
Config.Weapons = {
    pistol   = { label = 'Pistol',            hash = 'WEAPON_PISTOL',        ammoType = 'pistol', ammo = 120, comps = { 'COMPONENT_PISTOL_CLIP_02', 'COMPONENT_AT_PI_FLSH', 'COMPONENT_AT_PI_SUPP_02' } },
    combatpistol = { label = 'Pistol de lupta', hash = 'WEAPON_COMBATPISTOL', ammoType = 'pistol', ammo = 120, comps = { 'COMPONENT_COMBATPISTOL_CLIP_02', 'COMPONENT_AT_PI_FLSH', 'COMPONENT_AT_PI_SUPP' } },
    heavypistol = { label = 'Pistol greu',     hash = 'WEAPON_HEAVYPISTOL',   ammoType = 'pistol', ammo = 100, comps = { 'COMPONENT_HEAVYPISTOL_CLIP_02', 'COMPONENT_AT_PI_FLSH', 'COMPONENT_AT_PI_SUPP' } },
    microsmg = { label = 'Micro SMG',         hash = 'WEAPON_MICROSMG',      ammoType = 'smg', ammo = 250, comps = { 'COMPONENT_MICROSMG_CLIP_02', 'COMPONENT_AT_PI_FLSH', 'COMPONENT_AT_SCOPE_MACRO', 'COMPONENT_AT_AR_SUPP_02' } },
    smg      = { label = 'SMG',               hash = 'WEAPON_SMG',           ammoType = 'smg', ammo = 250, comps = { 'COMPONENT_SMG_CLIP_02', 'COMPONENT_AT_AR_FLSH', 'COMPONENT_AT_SCOPE_MACRO_02', 'COMPONENT_AT_PI_SUPP' } },
    shotgun  = { label = 'Shotgun',           hash = 'WEAPON_PUMPSHOTGUN',   ammoType = 'shotgun', ammo = 60,  comps = { 'COMPONENT_AT_AR_FLSH', 'COMPONENT_AT_SR_SUPP' } },
    rifle    = { label = 'Pusca de asalt',    hash = 'WEAPON_ASSAULTRIFLE',  ammoType = 'rifle', ammo = 300, comps = { 'COMPONENT_ASSAULTRIFLE_CLIP_02', 'COMPONENT_AT_AR_FLSH', 'COMPONENT_AT_SCOPE_MACRO', 'COMPONENT_AT_AR_SUPP_02' } },
    carbine  = { label = 'Carabina',          hash = 'WEAPON_CARBINERIFLE',  ammoType = 'rifle', ammo = 300, comps = { 'COMPONENT_CARBINERIFLE_CLIP_02', 'COMPONENT_AT_AR_FLSH', 'COMPONENT_AT_SCOPE_MEDIUM', 'COMPONENT_AT_AR_SUPP' } },
    sniper   = { label = 'Pusca cu luneta',   hash = 'WEAPON_SNIPERRIFLE',   ammoType = 'sniper', ammo = 40,  comps = { 'COMPONENT_AT_SCOPE_MAX', 'COMPONENT_AT_AR_SUPP_02' } },
}
-- raritatea: damage mai mare, mai multe accesorii; Legendar = vopsea aurie
Config.Rarities = {
    { id = 'Comun',    dmg = 1.00, comps = 0, tint = 0, w = 55 },
    { id = 'Rar',      dmg = 1.10, comps = 1, tint = 0, w = 28 },
    { id = 'Epic',     dmg = 1.20, comps = 2, tint = 5, w = 13 },
    { id = 'Legendar', dmg = 1.35, comps = 4, tint = 2, w = 4 },
}
Config.MaxWeapons = 30    -- cate arme incap in inventar
-- ammo (la fiecare arma de mai sus) = cate gloante poate avea arma maxim; gloantele vin din inventar
Config.MaxEquipped = 3    -- cate arme ai la tine deodata
Config.StartWeapon = 'pistol'

-- ---------------- arene PvP ----------------
Config.Arena = {
    bucket = 77,            -- lume separata: cei din arena nu vad restul serverului
    minPlayers = 2,         -- adminul poate porni si singur cu /startarena (pentru test)
    lobbyTime = 25,
    center = vector3(-155.0, -945.0, 29.3),   -- santierul Mile High (Pillbox Hill)
    radius = 85.0,
    spawns = {
        vector4(-180.0, -960.0, 29.3, 0.0), vector4(-130.0, -925.0, 29.3, 180.0), vector4(-165.0, -910.0, 29.3, 200.0),
        vector4(-120.0, -975.0, 29.3, 45.0), vector4(-195.0, -930.0, 29.3, 270.0), vector4(-145.0, -985.0, 29.3, 0.0),
        vector4(-110.0, -940.0, 29.3, 90.0), vector4(-175.0, -995.0, 29.3, 315.0),
    },
    modes = {
        deathmatch = { name = 'Deathmatch', desc = 'Toti contra toti. Primul la 20 de eliminari castiga.', target = 20, time = 6 * 60,
                       loadout = { 'WEAPON_PISTOL', 'WEAPON_SMG', 'WEAPON_ASSAULTRIFLE' } },
        gungame    = { name = 'Gun Game', desc = 'Fiecare eliminare iti da arma urmatoare. Primul care termina lista castiga.', time = 8 * 60,
                       ladder = { 'WEAPON_PISTOL', 'WEAPON_MICROSMG', 'WEAPON_SMG', 'WEAPON_PUMPSHOTGUN', 'WEAPON_ASSAULTRIFLE', 'WEAPON_CARBINERIFLE', 'WEAPON_SNIPERRIFLE', 'WEAPON_KNIFE' } },
    },
    rewards = { { xp = 600, money = 8000, loot = true }, { xp = 400, money = 5000 }, { xp = 300, money = 3500 } },
    participation = { xp = 150, money = 1500 },
}

-- ---------------- joburi (ture cu opriri) ----------------
local stopsCity = {
    vector3(-1037.6, -2737.4, 20.17), vector3(-1604.5, -1031.1, 13.02), vector3(127.4, -1306.5, 29.2), vector3(-1199.6, -889.0, 13.9),
    vector3(1135.2, -982.3, 46.4), vector3(-48.5, -1757.5, 29.4), vector3(374.2, 326.5, 103.5), vector3(-712.5, -914.6, 19.2),
    vector3(25.6, -1347.3, 29.5), vector3(-1487.4, -379.0, 40.2), vector3(1163.4, -323.4, 69.2), vector3(-3040.4, 586.4, 7.9),
}
Config.Jobs = {
    taxi = {
        name = 'Taxi', desc = 'Iei clienti din oras si ii duci unde vor. Cu cat drumul e mai lung, cu atat platesc mai mult.',
        vehicle = 'taxi', passenger = true, minLevel = 1, stops = stopsCity, payBase = 300, payPerKm = 500, xp = 60,
    },
    paramedic = {
        name = 'Paramedic', desc = 'Iei pacientii de pe strada si ii duci la spitalul Pillbox. Ai sirena!',
        vehicle = 'ambulance', passenger = true, minLevel = 2, stops = stopsCity, hospital = vector3(294.0, -586.5, 43.2), payBase = 900, payPerKm = 300, xp = 90,
    },
    gunoier = {
        name = 'Gunoier', desc = 'Treci cu camionul pe la puncte si incarci gunoiul (E). Plata la fiecare punct.',
        vehicle = 'trash', passenger = false, minLevel = 1, stops = stopsCity, payBase = 650, payPerKm = 0, xp = 50, load = true,
    },
    pilot = {
        name = 'Pilot de linie', desc = 'Zbori cu avionul prin punctele de pe traseu, de la aeroportul LS la Sandy Shores si inapoi.',
        vehicle = 'velum2', passenger = false, minLevel = 5, air = true, payBase = 1500, payPerKm = 0, xp = 140,
        spawn = vector4(-1336.0, -3044.0, 13.94, 330.0),
        stops = { vector3(-1200.0, -2700.0, 150.0), vector3(200.0, -1200.0, 300.0), vector3(1200.0, 1500.0, 350.0), vector3(1700.0, 3250.0, 120.0),
                  vector3(1500.0, 2200.0, 300.0), vector3(-200.0, -500.0, 350.0), vector3(-1400.0, -2600.0, 120.0) },
    },
}
Config.JobStreakBonus = 0.05   -- +5% plata pentru fiecare oprire facuta la rand (max +50%)

-- ---------------- raiduri co-op ----------------
Config.Raid = {
    name = 'Depozitul cartelului',
    desc = 'Intrati in depozitul din port, rezistati la 3 valuri de garzi si invingeti seful. Loot de arme la final.',
    bucket = 88, maxPlayers = 4, lobbyTime = 30, time = 12 * 60, minLevel = 4,
    center = vector3(1015.0, -3110.0, 5.9),
    start = vector4(985.0, -3110.0, 5.9, 270.0),
    waves = {
        { count = 5,  weapon = 'WEAPON_PISTOL',        health = 200, armor = 0 },
        { count = 8,  weapon = 'WEAPON_SMG',           health = 220, armor = 50 },
        { count = 10, weapon = 'WEAPON_ASSAULTRIFLE',  health = 250, armor = 100 },
    },
    boss = { model = 'g_m_m_chicold_01', weapon = 'WEAPON_COMBATMG', health = 2500, armor = 100, name = 'El Patron' },
    enemyModels = { 'g_m_y_mexgoon_01', 'g_m_y_mexgoon_02', 'g_m_y_mexgoon_03', 'g_m_m_armgoon_01' },
    reward = { xp = 1200, money = 15000, lootRolls = 2, lootBonus = 2.0 },
}

-- ---------------- gloante si cufere (iteme in inventar) ----------------
Config.Items.ammo_pistol  = { label = 'Gloante de pistol',   desc = '+36 gloante pentru pistolul echipat.',      icon = 'ammo', rar = 'Comun', price = 300,  use = 'ammo', ammoType = 'pistol',  amount = 36 }
Config.Items.ammo_smg     = { label = 'Gloante de SMG',      desc = '+60 gloante pentru SMG-ul echipat.',        icon = 'ammo', rar = 'Comun', price = 500,  use = 'ammo', ammoType = 'smg',     amount = 60 }
Config.Items.ammo_shotgun = { label = 'Cartuse de shotgun',  desc = '+16 cartuse pentru shotgun-ul echipat.',    icon = 'ammo', rar = 'Comun', price = 450,  use = 'ammo', ammoType = 'shotgun', amount = 16 }
Config.Items.ammo_rifle   = { label = 'Gloante de pusca',    desc = '+60 gloante pentru pusca echipata.',        icon = 'ammo', rar = 'Rar',   price = 700,  use = 'ammo', ammoType = 'rifle',   amount = 60 }
Config.Items.ammo_sniper  = { label = 'Gloante de luneta',   desc = '+10 gloante pentru pusca cu luneta.',       icon = 'ammo', rar = 'Rar',   price = 800,  use = 'ammo', ammoType = 'sniper',  amount = 10 }

Config.Items.cufar_arme    = { label = 'Cufar de arme',    desc = 'O arma (sanse mai mari la Epic si Legendar) + gloante pentru ea.', icon = 'chest', rar = 'Epic',     price = 0,    use = 'chest' }
Config.Items.cufar_munitie = { label = 'Cufar de munitie', desc = 'Cate o cutie de gloante din fiecare tip, uneori mai multe.',        icon = 'chest', rar = 'Rar',      price = 2500, use = 'chest' }
Config.Items.cufar_medical = { label = 'Cufar medical',    desc = 'Truse medicale, veste antiglont si bauturi energizante.',            icon = 'chest', rar = 'Rar',      price = 3000, use = 'chest' }
Config.Items.cufar_aur     = { label = 'Cufar de aur',     desc = 'Bani, bilete de teleport, booster XP si o sansa la o arma Legendara.', icon = 'chest', rar = 'Legendar', price = 0, use = 'chest' }

table.insert(Config.ItemShop, 'ammo_pistol')
table.insert(Config.ItemShop, 'ammo_smg')
table.insert(Config.ItemShop, 'ammo_shotgun')
table.insert(Config.ItemShop, 'ammo_rifle')
table.insert(Config.ItemShop, 'ammo_sniper')
table.insert(Config.ItemShop, 'cufar_munitie')
table.insert(Config.ItemShop, 'cufar_medical')

-- ce e in fiecare cufar: fiecare rand are o sansa (0-1); weapon = arma cu norocul dat
-- (aici vor intra si cuferele de haine, cand le adaugam)
Config.Chests = {
    cufar_arme    = { { weapon = true, luck = 2.5, chance = 1.0 }, { ammoForWeapon = 2, chance = 1.0 }, { item = 'armura', count = 1, chance = 0.5 } },
    cufar_munitie = { { item = 'ammo_pistol', count = 2, chance = 1.0 }, { item = 'ammo_smg', count = 2, chance = 1.0 }, { item = 'ammo_shotgun', count = 1, chance = 1.0 },
                      { item = 'ammo_rifle', count = 2, chance = 1.0 }, { item = 'ammo_sniper', count = 1, chance = 0.6 } },
    cufar_medical = { { item = 'medkit', count = 3, chance = 1.0 }, { item = 'armura', count = 2, chance = 1.0 }, { item = 'energizant', count = 2, chance = 0.8 }, { item = 'burger', count = 3, chance = 0.6 } },
    cufar_aur     = { { money = 20000, chance = 1.0 }, { item = 'bilet_tp', count = 3, chance = 1.0 }, { item = 'booster_xp', count = 1, chance = 0.7 },
                      { weapon = true, rarity = 'Legendar', chance = 0.25 }, { item = 'cufar_arme', count = 1, chance = 0.5 } },
}
-- iteme primite la start (gloante pentru pistolul de inceput)
Config.StartItems.ammo_pistol = 2
-- cufere in recompense
table.insert(Config.ActivityDrops, 1, { item = 'ammo_pistol', chance = 0.30 })
table.insert(Config.BoxLoot, { item = 'cufar_munitie', count = 1, w = 10 })
table.insert(Config.BoxLoot, { item = 'cufar_arme', count = 1, w = 6 })

-- ---------------- inventar interactiv (0.3.1): greutate in kg ----------------
Config.MaxWeight = 40.0          -- kg in rucsac (armele echipate nu se pun la greutate)
Config.OverweightNoSprint = true -- peste limita nu mai poti alerga
local W = {
    medkit = 0.5, burger = 0.3, armura = 3.0, energizant = 0.3, kit_reparatii = 2.0, nitro = 2.5, parasuta = 2.0,
    artificii = 1.0, booster_xp = 0.0, bilet_tp = 0.0, cutie = 1.5,
    ammo_pistol = 0.4, ammo_smg = 0.6, ammo_shotgun = 0.6, ammo_rifle = 0.8, ammo_sniper = 0.5,
    cufar_arme = 5.0, cufar_munitie = 4.0, cufar_medical = 3.0, cufar_aur = 4.0,
}
for k, it in pairs(Config.Items) do it.weight = it.weight or W[k] or 0.5 end
local WW = { pistol = 1.0, combatpistol = 1.0, heavypistol = 1.2, microsmg = 2.0, smg = 2.5, shotgun = 3.5, rifle = 4.0, carbine = 3.8, sniper = 6.0 }
for k, w in pairs(Config.Weapons) do w.weight = w.weight or WW[k] or 2.0 end

-- ---------------- 0.4.0: interactiuni (Alt), portbagaj, animatii, banca ----------------
-- portbagaj (kg) dupa tipul vehiculului; modelele din TrunkByModel au valoarea lor
Config.TrunkKg = { automobile = 50, bike = 8, quadbike = 15, heli = 30, plane = 40, boat = 40, submarine = 20, trailer = 100, train = 0 }
Config.TrunkByModel = { speedo = 120, burrito3 = 120, mule = 200, pounder = 250, rumpo = 110, youga = 110, sandking = 90, baller = 70, granger = 80, dubsta = 75 }
Config.GloveKg = 5
Config.MaxGive = 1000000          -- maxim bani dati unui jucator deodata
Config.AtmModels = { 'prop_atm_01', 'prop_atm_02', 'prop_atm_03', 'prop_fleeca_atm' }

-- animatii: scenario = animatie din joc (cu obiecte), altfel dict + anim
-- flag: 1 = se repeta, 49 = se repeta si poti merge, 0 = o data
Config.Emotes = {
    { id = 'salut',    label = 'Salut',            dict = 'gestures@m@standing@casual', anim = 'gesture_hello', flag = 48 },
    { id = 'pace',     label = 'Semnul pacii',     dict = 'mp_player_int_upperpeace_sign', anim = 'mp_player_int_peace_sign', flag = 49 },
    { id = 'salutmil', label = 'Salut militar',    dict = 'anim@mp_player_intcelebrationmale@salute', anim = 'salute', flag = 48 },
    { id = 'facepalm', label = 'Facepalm',         dict = 'anim@mp_player_intcelebrationmale@face_palm', anim = 'face_palm', flag = 48 },
    { id = 'maini',    label = 'Mainile sus',      dict = 'missminuteman_1ig_2', anim = 'handsup_base', flag = 49 },
    { id = 'brate',    label = 'Brate incrucisate', dict = 'amb@world_human_hang_out_street@female_arms_crossed@base', anim = 'base', flag = 49 },
    { id = 'dans',     label = 'Dans',             dict = 'anim@amb@nightclub@dancers@solomun_entourage@', anim = 'mi_dance_facedj_17_v1_female^1', flag = 1 },
    { id = 'party',    label = 'Petrecere',        scenario = 'WORLD_HUMAN_PARTYING' },
    { id = 'aplauze',  label = 'Aplauze',          scenario = 'WORLD_HUMAN_CHEERING' },
    { id = 'fumat',    label = 'Fumat',            scenario = 'WORLD_HUMAN_SMOKING' },
    { id = 'cafea',    label = 'Cafea',            scenario = 'WORLD_HUMAN_DRINKING' },
    { id = 'telefon',  label = 'Telefon',          scenario = 'WORLD_HUMAN_STAND_MOBILE' },
    { id = 'filmeaza', label = 'Filmeaza',         scenario = 'WORLD_HUMAN_MOBILE_FILM_SHOCKING' },
    { id = 'harta',    label = 'Turist cu harta',  scenario = 'WORLD_HUMAN_TOURIST_MAP' },
    { id = 'sprijin',  label = 'Sprijinit',        scenario = 'WORLD_HUMAN_LEANING' },
    { id = 'paza',     label = 'Paznic',           scenario = 'WORLD_HUMAN_GUARD_STAND' },
    { id = 'muschi',   label = 'Arata muschii',    scenario = 'WORLD_HUMAN_MUSCLE_FLEX' },
    { id = 'flotari',  label = 'Flotari',          scenario = 'WORLD_HUMAN_PUSH_UPS' },
    { id = 'abdomene', label = 'Abdomene',         scenario = 'WORLD_HUMAN_SIT_UPS' },
    { id = 'yoga',     label = 'Yoga',             scenario = 'WORLD_HUMAN_YOGA' },
    { id = 'picnic',   label = 'Stai jos',         scenario = 'WORLD_HUMAN_PICNIC' },
    { id = 'plaja',    label = 'Plaja',            scenario = 'WORLD_HUMAN_SUNBATHE_BACK' },
    { id = 'chitara',  label = 'Chitara',          scenario = 'WORLD_HUMAN_MUSICIAN' },
}

-- placuta de inmatriculare: o folosesti in masina ta, scrii textul (max 8) si ramane pe masina
Config.Items.placuta = { label = 'Placuta de inmatriculare', desc = 'Folosita in masina ta: scrii ce vrei pe numar (maxim 8 caractere) si ramane salvata.', icon = 'plate', rar = 'Epic', price = 5000, use = 'plate', weight = 0.5 }
table.insert(Config.ItemShop, 'placuta')

-- ---------------- 0.5.0: moarte si spital ----------------
Config.Death = {
    respawnWait = 15,      -- secunde pana poti alege spitalul
    bleedout = 180,        -- dupa atat te duce singur la spital
    cost = 500,            -- cat costa tratamentul (din cash, apoi din banca; fara bani e gratuit)
    medicCooldown = 60,    -- cat de des poti chema un medic
    reviveXp = 60, reviveMoney = 400,   -- cine te reanimeaza cu o trusa medicala
    hospitals = {
        { name = 'Pillbox Hill',  coords = vector4(298.6, -584.5, 43.26, 70.0) },
        { name = 'Sandy Shores',  coords = vector4(1839.6, 3672.9, 34.28, 210.0) },
        { name = 'Paleto Bay',    coords = vector4(-247.7, 6331.2, 32.43, 225.0) },
    },
}

-- ---------------- 0.5.0: evenimente live (pornesc pe rand, la Config.Events.every) ----------------
Config.LiveEvents = {
    pool = { drop = 3, airdrop = 2, convoy = 2, koth = 2 },   -- sansa fiecaruia
    airdrop = {
        label = 'Avion cu lada legendara', fall = 25, duration = 8 * 60,
        spots = { vector3(-1100.0, -2900.0, 13.9), vector3(1680.0, 3260.0, 40.8), vector3(-460.0, 1130.0, 325.9), vector3(2580.0, 470.0, 108.5), vector3(-1600.0, 4460.0, 3.0) },
        reward = { xp = 700, money = 15000, item = 'cufar_aur', luck = 4.0 },
    },
    convoy = {
        label = 'Jaf la transportul de valori', duration = 10 * 60, guards = 5, holdTime = 6,
        spots = { vector4(-1210.0, -330.0, 37.6, 300.0), vector4(150.0, -1040.0, 29.3, 340.0), vector4(-2960.0, 480.0, 15.3, 85.0), vector4(1170.0, 2700.0, 38.0, 0.0) },
        guardModel = 's_m_m_armoured_01', guardWeapon = 'WEAPON_CARBINERIFLE', vehicle = 'stockade',
        reward = { xp = 900, money = 25000, item = 'cufar_arme' },
    },
    koth = {
        label = 'King of the Hill', duration = 5 * 60, radius = 35.0,
        spots = { vector3(-1700.0, -1100.0, 13.1), vector3(205.0, -935.0, 30.7), vector3(-1340.0, -1080.0, 7.0), vector3(1690.0, 2600.0, 45.6), vector3(450.0, 5570.0, 781.2) },
        rewards = { { xp = 800, money = 20000, item = 'cufar_aur' }, { xp = 500, money = 10000, item = 'cufar_arme' }, { xp = 300, money = 5000, item = 'cufar_munitie' } },
    },
}

-- ---------------- 0.6.0: case si apartamente ----------------
-- interioarele sunt instante: fiecare proprietar are casa lui (lume separata), ca in GTA Online
-- coordonatele se pot corecta din joc cu /dev (grupul "Case")
Config.Interiors = {
    low  = { label = 'Garsoniera',  enter = vector4(266.10, -1006.90, -100.90, 0.0),  exit = vector3(266.10, -1007.60, -101.00), wardrobe = vector3(259.90, -1004.00, -99.00), bed = vector3(262.00, -1002.00, -99.00) },
    mid  = { label = 'Apartament',  enter = vector4(346.50, -1011.90, -99.20, 0.0),   exit = vector3(346.50, -1012.90, -99.20),  wardrobe = vector3(350.90, -993.60, -99.20),  bed = vector3(349.50, -996.00, -99.20) },
    high = { label = 'Penthouse',   enter = vector4(-31.30, -595.20, 80.03, 250.0),   exit = vector3(-30.60, -594.60, 80.03),    wardrobe = vector3(-37.80, -589.50, 78.83),   bed = vector3(-36.60, -582.50, 78.83) },
}
Config.Houses = {
    { id = 'grove',     name = 'Casa din Grove Street',     area = 'Davis',            price = 25000,  interior = 'low',  storage = 60,  door = vector4(-14.20, -1441.50, 31.10, 180.0) },
    { id = 'vespucci',  name = 'Garsoniera Vespucci',       area = 'Vespucci Beach',   price = 40000,  interior = 'low',  storage = 70,  door = vector4(-1150.70, -1520.80, 10.63, 35.0) },
    { id = 'mirror',    name = 'Apartament Mirror Park',    area = 'Mirror Park',      price = 90000,  interior = 'mid',  storage = 100, door = vector4(1301.00, -574.00, 71.73, 160.0) },
    { id = 'alta',      name = 'Alta Street Tower',         area = 'Pillbox Hill',     price = 150000, interior = 'mid',  storage = 120, door = vector4(-271.00, -957.00, 31.22, 205.0) },
    { id = 'integrity', name = '4 Integrity Way',           area = 'Centru',           price = 300000, interior = 'high', storage = 160, door = vector4(-47.80, -585.90, 37.95, 70.0) },
    { id = 'delperro',  name = 'Del Perro Heights',         area = 'Del Perro',        price = 350000, interior = 'high', storage = 180, door = vector4(-1447.00, -538.00, 34.74, 215.0) },
    { id = 'vinewood',  name = 'Vila din Vinewood Hills',   area = 'Vinewood Hills',   price = 750000, interior = 'high', storage = 250, door = vector4(-174.40, 497.60, 137.67, 190.0) },
}
Config.HouseSellBack = 0.6     -- cat primesti inapoi daca vinzi (60%)
Config.MaxHouses = 3

-- ---------------- 0.7.0: materiale + crafting ----------------
Config.Items.fier        = { label = 'Fier',              desc = 'Material de crafting. Din joburi, raiduri si arme topite.',  icon = 'wrench', rar = 'Comun', price = 0, use = 'material', weight = 0.4 }
Config.Items.componente  = { label = 'Componente',        desc = 'Arcuri, suruburi, piese mici. Material de crafting.',        icon = 'spark',  rar = 'Rar',   price = 0, use = 'material', weight = 0.2 }
Config.Items.stofa       = { label = 'Stofa rezistenta',  desc = 'Material pentru veste si truse. Din joburi si cufere.',     icon = 'shield', rar = 'Comun', price = 0, use = 'material', weight = 0.2 }
Config.Items.chimicale   = { label = 'Chimicale',         desc = 'Pentru truse medicale, nitro si gloante.',                  icon = 'flame',  rar = 'Rar',   price = 0, use = 'material', weight = 0.3 }
Config.Items.electronice = { label = 'Electronice',       desc = 'Placi si cipuri. Rare: din raiduri, blindate si avioane.',  icon = 'bolt',   rar = 'Epic',  price = 0, use = 'material', weight = 0.2 }

-- de unde vin materialele (pe langa ActivityDrops)
Config.MaterialDrops = {
    job   = { { item = 'fier', min = 1, max = 2, chance = 0.35 }, { item = 'stofa', min = 1, max = 2, chance = 0.3 }, { item = 'chimicale', min = 1, max = 1, chance = 0.15 }, { item = 'componente', min = 1, max = 1, chance = 0.12 } },
    raid  = { { item = 'fier', min = 4, max = 8, chance = 1.0 }, { item = 'componente', min = 2, max = 4, chance = 1.0 }, { item = 'electronice', min = 1, max = 2, chance = 0.7 }, { item = 'chimicale', min = 2, max = 3, chance = 0.8 } },
    event = { { item = 'componente', min = 2, max = 4, chance = 1.0 }, { item = 'electronice', min = 1, max = 3, chance = 1.0 } },
    scrap = { { item = 'fier', min = 2, max = 5, chance = 1.0 }, { item = 'componente', min = 1, max = 2, chance = 0.6 } },
}

-- mesele de crafting (E langa ele); se pot muta din /dev
Config.CraftBenches = {
    { name = 'Atelierul din hub',     coords = vector3(232.0, -915.0, 30.69) },
    { name = 'Atelierul din Sandy',   coords = vector3(1692.0, 3290.0, 41.15) },
    { name = 'Atelierul din Paleto',  coords = vector3(-105.0, 6385.0, 31.49) },
}

-- retete: needs = materiale, out = item (count) sau weapon (cu raritate aleasa: luck)
Config.Recipes = {
    { id = 'medkit',   label = 'Trusa medicala',    level = 1,  time = 5,  needs = { chimicale = 1, stofa = 2 },               out = { item = 'medkit', count = 2 } },
    { id = 'burger',   label = 'Burgeri',           level = 1,  time = 3,  needs = { stofa = 1 },                              out = { item = 'burger', count = 3 } },
    { id = 'armura',   label = 'Vesta antiglont',   level = 3,  time = 8,  needs = { stofa = 3, fier = 2 },                    out = { item = 'armura', count = 1 } },
    { id = 'ammo_p',   label = 'Gloante de pistol', level = 1,  time = 4,  needs = { fier = 1, chimicale = 1 },                out = { item = 'ammo_pistol', count = 2 } },
    { id = 'ammo_s',   label = 'Gloante de SMG',    level = 4,  time = 5,  needs = { fier = 2, chimicale = 1 },                out = { item = 'ammo_smg', count = 2 } },
    { id = 'ammo_sh',  label = 'Cartuse de shotgun', level = 5, time = 5,  needs = { fier = 2, chimicale = 1 },                out = { item = 'ammo_shotgun', count = 2 } },
    { id = 'ammo_r',   label = 'Gloante de pusca',  level = 8,  time = 6,  needs = { fier = 3, chimicale = 2 },                out = { item = 'ammo_rifle', count = 2 } },
    { id = 'repair',   label = 'Kit de reparatii',  level = 2,  time = 6,  needs = { fier = 2, componente = 1 },               out = { item = 'kit_reparatii', count = 1 } },
    { id = 'nitro',    label = 'Butelie de nitro',  level = 6,  time = 8,  needs = { chimicale = 2, componente = 1, electronice = 1 }, out = { item = 'nitro', count = 1 } },
    { id = 'plate',    label = 'Placuta de inmatriculare', level = 3, time = 5, needs = { fier = 3, componente = 1 },          out = { item = 'placuta', count = 1 } },
    { id = 'chestam',  label = 'Cufar de munitie',  level = 7,  time = 10, needs = { fier = 6, chimicale = 4 },                out = { item = 'cufar_munitie', count = 1 } },
    { id = 'pistol',   label = 'Pistol (raritate aleatorie)',   level = 4,  time = 12, needs = { fier = 6, componente = 3 },                      out = { weapon = 'pistol', luck = 1.2 } },
    { id = 'smg',      label = 'SMG (raritate aleatorie)',      level = 9,  time = 15, needs = { fier = 10, componente = 5, electronice = 1 },    out = { weapon = 'smg', luck = 1.4 } },
    { id = 'rifle',    label = 'Pusca de asalt (raritate aleatorie)', level = 15, time = 20, needs = { fier = 15, componente = 8, electronice = 3 }, out = { weapon = 'rifle', luck = 1.6 } },
}

-- ---------------- 0.7.0: clanuri ----------------
Config.Clans = {
    createCost = 50000, maxMembers = 20,
    points = { arenaWin = 30, arenaKill = 2, raid = 40, koth = 50, event = 25, job = 1 },
    colors = { '#3DD6F5', '#FFC24B', '#FF6B6B', '#5EE38E', '#B98CFF', '#FF8AD8', '#FFFFFF' },
}

-- ---------------- 0.10.0: strada (jaf la NPC-i, martori, masinile NPC, amanet) ----------------
Config.Items.portofel     = { label = 'Portofel furat',   desc = 'Il deschizi si iei banii din el.',                         icon = 'box',    rar = 'Comun', price = 0, use = 'wallet',   weight = 0.2 }
Config.Items.telefon_furat= { label = 'Telefon furat',    desc = 'Se vinde la amanet.',                                       icon = 'phone',  rar = 'Comun', price = 0, use = 'pawn',     weight = 0.3 }
Config.Items.ceas_aur     = { label = 'Ceas de aur',      desc = 'Se vinde bine la amanet.',                                  icon = 'star',   rar = 'Rar',   price = 0, use = 'pawn',     weight = 0.2 }
Config.Items.bijuterii    = { label = 'Bijuterii',        desc = 'Lanturi si inele. Amanetul le cumpara.',                    icon = 'spark',  rar = 'Rar',   price = 0, use = 'pawn',     weight = 0.3 }
Config.Items.laptop       = { label = 'Laptop furat',     desc = 'Gasit prin masini. Valoreaza mult la amanet.',              icon = 'bolt',   rar = 'Epic',  price = 0, use = 'pawn',     weight = 2.0 }
Config.Items.sperclu      = { label = 'Sperclu',          desc = 'Descuie masinile parcate (Z si click pe masina). Se poate rupe.',  icon = 'key',    rar = 'Comun', price = 800, use = 'tool',   weight = 0.1 }
table.insert(Config.ItemShop, 'sperclu')
table.insert(Config.Recipes, { id = 'sperclu', label = 'Spercluri', level = 2, time = 4, needs = { fier = 1, componente = 1 }, out = { item = 'sperclu', count = 3 } })

Config.Street = {
    robPerHour = 25,          -- cate jafuri la NPC-i / masini pe ora, pe jucator
    robTime = 4,              -- secunde cat tii NPC-ul la arma
    resistChance = 0.12,      -- NPC-ul se apara
    fleeChance = 0.10,        -- NPC-ul fuge
    npcLoot = {
        cash = { 20, 400 },
        items = { { item = 'portofel', chance = 0.45 }, { item = 'telefon_furat', chance = 0.35 }, { item = 'ceas_aur', chance = 0.12 }, { item = 'bijuterii', chance = 0.10 } },
    },
    -- dupa clasa masinii (GTA): 0 compacte .. 7 super; restul = normal
    vehLoot = {
        normal = { cash = { 0, 150 }, items = { { item = 'telefon_furat', chance = 0.25 }, { item = 'fier', chance = 0.3, count = { 1, 3 } }, { item = 'componente', chance = 0.15 }, { item = 'burger', chance = 0.2 } } },
        lux    = { cash = { 50, 600 }, items = { { item = 'laptop', chance = 0.25 }, { item = 'ceas_aur', chance = 0.25 }, { item = 'bijuterii', chance = 0.2 }, { item = 'electronice', chance = 0.15 } } },
        work   = { cash = { 0, 80 }, items = { { item = 'fier', chance = 0.6, count = { 2, 5 } }, { item = 'componente', chance = 0.4, count = { 1, 3 } }, { item = 'kit_reparatii', chance = 0.15 }, { item = 'chimicale', chance = 0.2 } } },
    },
    -- martorii: secunde pana suna la politie (scade cu "caldura")
    witnessDelay = 7, witnessRadius = 28.0,
    heat = { rob = 2, smash = 2, lockpick = 1, carjack = 3, shoot = 3, kill = 5 },
    heatDecay = 120,          -- secunde pentru -1 caldura
}

-- amanetul: cumpara obiectele furate (preturile se schimba din ora in ora)
Config.Pawn = {
    name = 'Amanetul din Strawberry',
    coords = vector3(182.4, -1319.6, 29.3),
    prices = { telefon_furat = 180, ceas_aur = 650, bijuterii = 420, laptop = 1400 },
}

-- ---------------- 0.11.0: factiuni (Politia LS + Brigada de Detectivi), jail, dispecerat ----------------
Config.Factions = {
    police = {
        label = 'Politia LS', short = 'LSPD', color = '#3D8BFF', maxMembers = 30, acceptPerDay = 5, minLevel = 3,
        ranks = { 'Agent', 'Agent principal', 'Sergent', 'Inspector', 'Comisar', 'Sef de politie' },
        station = vector3(441.8, -982.0, 30.69),           -- Mission Row
        garage = vector4(446.0, -1025.0, 28.6, 0.0),
        lab = false,
        vehicles = { { model = 'police', rank = 1, label = 'Crown Vic' }, { model = 'police2', rank = 2, label = 'Buffalo' }, { model = 'police3', rank = 3, label = 'Interceptor' }, { model = 'policeb', rank = 2, label = 'Motocicleta' }, { model = 'police4', rank = 4, label = 'Nemarcata' } },
        weapons = { 'WEAPON_STUNGUN', 'WEAPON_NIGHTSTICK', 'WEAPON_COMBATPISTOL', 'WEAPON_PUMPSHOTGUN', 'WEAPON_CARBINERIFLE', 'WEAPON_FLASHLIGHT' },
    },
    detectives = {
        label = 'Brigada de Detectivi', short = 'BD', color = '#B98CFF', maxMembers = 15, acceptPerDay = 3, minLevel = 6,
        ranks = { 'Detectiv stagiar', 'Detectiv', 'Detectiv principal', 'Inspector sef' },
        station = vector3(-561.0, -132.0, 38.43),           -- Rockford Hills
        garage = vector4(-575.0, -146.0, 37.8, 200.0),
        lab = vector3(-556.0, -129.0, 38.43),
        vehicles = { { model = 'police4', rank = 1, label = 'Nemarcata' }, { model = 'fbi', rank = 1, label = 'Buffalo civil' }, { model = 'fbi2', rank = 2, label = 'Granger civil' } },
        weapons = { 'WEAPON_STUNGUN', 'WEAPON_COMBATPISTOL', 'WEAPON_CARBINERIFLE', 'WEAPON_FLASHLIGHT' },
    },
}
Config.Jail = {
    maxMinutes = 30,
    cell = vector4(1691.6, 2565.8, 45.56, 180.0),           -- Bolingbroke
    center = vector3(1693.0, 2570.0, 45.56), radius = 140.0,
    release = vector4(1846.6, 2585.8, 45.67, 270.0),
    -- muncile din curte: fiecare scade 30 de secunde
    jobs = { vector3(1705.5, 2560.0, 45.56), vector3(1680.5, 2553.0, 45.56), vector3(1667.0, 2570.0, 45.56), vector3(1720.0, 2575.0, 45.56) },
    jobCut = 30,
}

-- ---------------- 0.12.0: droguri (plantatii, laboratoare, dealer, vanzare pe zone) ----------------
Config.Items.seminte      = { label = 'Seminte de cannabis', desc = 'Le plantezi la o plantatie ascunsa sau in casa ta.', icon = 'spark', rar = 'Comun', price = 0, use = 'seed',  weight = 0.05 }
Config.Items.iarba_cruda  = { label = 'Cannabis crud',      desc = 'Se usuca si se ambaleaza la masa de procesare.',     icon = 'spark', rar = 'Comun', price = 0, use = 'drugraw', weight = 0.2 }
Config.Items.frunze_coca  = { label = 'Frunze de coca',     desc = 'Materie prima pentru cocaina. Doar de la dealer.',   icon = 'spark', rar = 'Rar',   price = 0, use = 'drugraw', weight = 0.2 }
Config.Items.pungi        = { label = 'Pungi zip',          desc = 'Pentru ambalat. De la dealer.',                      icon = 'box',   rar = 'Comun', price = 0, use = 'drugraw', weight = 0.02 }
Config.Items.iarba        = { label = 'Iarba (punga)',      desc = 'Se vinde la NPC-i in zonele de vanzare, noaptea.',   icon = 'spark', rar = 'Rar',   price = 0, use = 'drug',  weight = 0.1 }
Config.Items.pastile      = { label = 'Pastile (ecstasy)',  desc = 'Se vand la NPC-i in zonele de vanzare.',             icon = 'spark', rar = 'Epic',  price = 0, use = 'drug',  weight = 0.05 }
Config.Items.cocaina      = { label = 'Cocaina (punga)',    desc = 'Cea mai scumpa. Si cea mai cautata de politie.',     icon = 'spark', rar = 'Legendar', price = 0, use = 'drug', weight = 0.1 }

Config.Drugs = {
    growTime = 15 * 60, harvest = { 3, 6 }, maxPlants = 6, houseMaxPlants = 3,
    growSpots = { vector3(2221.0, 5577.0, 53.8), vector3(-1103.0, 4914.0, 215.0), vector3(1545.0, 6337.0, 24.1), vector3(2850.0, 4617.0, 48.0) },
    -- laboratoare ascunse (le afli de la NPC-i sau de la clan)
    labs = {
        { kind = 'weed', label = 'Masa de procesare',  coords = vector3(1391.0, 3605.0, 38.94), needs = { iarba_cruda = 3, pungi = 1 }, out = 'iarba', yield = { 1, 2 }, time = 8 },
        { kind = 'pills', label = 'Laborator de pastile', coords = vector3(2434.0, 4969.0, 46.81), needs = { chimicale = 2, componente = 1 }, out = 'pastile', yield = { 2, 4 }, time = 12 },
        { kind = 'coke', label = 'Laborator de cocaina', coords = vector3(1532.0, 6326.0, 24.08), needs = { frunze_coca = 3, chimicale = 1, pungi = 1 }, out = 'cocaina', yield = { 1, 2 }, time = 15 },
    },
    dealer = { coords = vector4(-1171.0, -1572.0, 4.66, 125.0), model = 'g_m_y_famca_01', sells = { seminte = 350, frunze_coca = 900, pungi = 40 } },
    -- zone de vanzare: pretul de baza x cererea zonei (scade cand vinzi mult acolo)
    prices = { iarba = 260, pastile = 380, cocaina = 900 },
    zones = {
        { id = 'grove', name = 'Grove Street', coords = vector3(-50.0, -1800.0, 27.0), radius = 260.0 },
        { id = 'vespucci', name = 'Plaja Vespucci', coords = vector3(-1320.0, -1520.0, 4.4), radius = 260.0 },
        { id = 'sandy', name = 'Sandy Shores', coords = vector3(1800.0, 3700.0, 34.0), radius = 330.0 },
        { id = 'paleto', name = 'Paleto Bay', coords = vector3(-200.0, 6350.0, 31.5), radius = 300.0 },
    },
    nightOnly = false, nightBonus = 1.25,      -- noaptea (20-05) platesc mai bine
    refuseChance = 0.25, snitchChance = 0.35, undercoverChance = 0.05,
    clanBonus = 0.10,
}
Config.Street.heat.drugs = 2

-- ---------------- 0.13.0: jafuri mari (magazine, banci Fleeca), bani murdari, recompense pe cap ----------------
Config.Items.bani_murdari = { label = 'Bani murdari', desc = 'Din jafuri si droguri. Ii speli la spalatorie (pierzi o parte).', icon = 'money', rar = 'Rar', price = 0, use = 'dirty', weight = 0.0 }
Config.Items.hack         = { label = 'Dispozitiv de hack', desc = 'Pentru seifurile Fleeca. Se face la atelier.', icon = 'bolt', rar = 'Epic', price = 0, use = 'tool', weight = 1.0 }
table.insert(Config.Recipes, { id = 'hack', label = 'Dispozitiv de hack', level = 10, time = 20, needs = { electronice = 3, componente = 2 }, out = { item = 'hack', count = 1 } })

Config.Stores = {
    { name = '24/7 Strawberry',      coords = vector3(24.5, -1346.6, 29.5) },
    { name = 'LTD Grove Street',     coords = vector3(-47.2, -1757.5, 29.4) },
    { name = 'Rob\'s Liquor Vespucci', coords = vector3(-1222.9, -907.1, 12.3) },
    { name = '24/7 Mirror Park',     coords = vector3(1164.9, -322.1, 69.2) },
    { name = 'Rob\'s Liquor Morningwood', coords = vector3(-1486.6, -378.0, 40.2) },
    { name = '24/7 Route 68',        coords = vector3(549.4, 2669.8, 42.2) },
    { name = '24/7 Sandy Shores',    coords = vector3(1959.4, 3740.8, 32.3) },
    { name = '24/7 Paleto Bay',      coords = vector3(1729.4, 6416.8, 35.0) },
}
Config.StoreRob = { time = 25, reward = { 1500, 4000 }, cooldown = 20 * 60, minLevel = 3 }

Config.Fleeca = {
    { name = 'Fleeca Legion Square', vault = vector3(147.0, -1046.0, 29.37) },
    { name = 'Fleeca Burton',        vault = vector3(-353.8, -54.8, 49.04) },
    { name = 'Fleeca Great Ocean',   vault = vector3(-2956.8, 481.8, 15.7) },
    { name = 'Fleeca Route 68',      vault = vector3(1175.6, 2712.1, 38.1) },
}
Config.Heist = { minCops = 2, boxes = 3, boxTime = 12, perBox = { 6000, 12000 }, cooldown = 45 * 60, globalCooldown = 15 * 60, minLevel = 8 }

Config.Laundry = { name = 'Spalatoria de pe Mirror Park', coords = vector3(1136.0, -989.0, 46.11), cut = 0.25, max = 50000, time = 30 }
Config.Bounty = { minHeat = 10, perHeat = 500 }

-- ============================================================
--  0.14.0: mod solo, echipa NPC, afaceri, cutii speciale
-- ============================================================
-- Mod solo: cand nu e niciun politist la duty, jafurile merg oricum si vine politia NPC din GTA.
Config.Solo = { enabled = true, storeStars = 2, bankStars = 4, drugStars = 2 }

-- Echipa NPC: ii suni din meniul Y (Echipa mea) si vin la tine. Iau o parte din banii murdari.
Config.Crew = {
    max = 2,
    minutes = 30,
    roles = {
        { id = 'gunman', label = 'Pistolar', desc = 'Lupta langa tine si trage in cine te ataca. Vesta grea + pusca.', price = 4000, cut = 0.12, model = 's_m_y_blackops_01', weapon = 'WEAPON_CARBINERIFLE', armor = 100, health = 300, level = 3 },
        { id = 'hacker', label = 'Hacker',   desc = 'La seifurile Fleeca: hack mai usor si inca o incercare daca gresesti.', price = 5000, cut = 0.15, model = 'a_m_y_hipster_01', weapon = 'WEAPON_PISTOL', armor = 50, health = 200, level = 8 },
        { id = 'driver', label = 'Sofer',    desc = 'Vine cu o Kuruma blindata. Urci in spate si te duce la punctul de pe harta, sau scapa de politie.', price = 3500, cut = 0.10, model = 'g_m_y_mexgoon_01', weapon = 'WEAPON_MICROSMG', armor = 50, health = 250, level = 5, car = 'kuruma2' },
    },
}

-- Afaceri: fac bani si cand esti offline (pana se umple seiful), le aperi de atacuri.
Config.Business = {
    max = 4,
    sellBack = 0.6,
    tickMinutes = 5,               -- cat de des se adauga venitul (si offline, calculat la intrare)
    raid = { minutes = 45, chance = 0.35, minFill = 0.4, timeLimit = 300, enemies = { 4, 6 }, loss = 0.3, bonus = 0.1, models = { 'g_m_y_ballaeast_01', 'g_m_y_lost_01', 'g_m_y_mexgoon_02' } },
    upgrades = {
        { id = 'staff',    label = 'Personal',     desc = '+35% venit pe ora',             price = 0.35 },
        { id = 'storage',  label = 'Seif mai mare', desc = '+60% bani tinuti in afacere',   price = 0.30 },
        { id = 'security', label = 'Securitate',   desc = 'Atacuri mai rare, pierderi la jumatate', price = 0.25 },
    },
    list = {
        { id = 'carwash', name = 'Spalatoria auto Strawberry', price = 90000,  perHour = 1100, cap = 12000, coords = vector3(25.4, -1392.0, 29.33), level = 5,  blip = 100, perk = 'Speli banii murdari aici cu doar 15% pierdere.' },
        { id = 'garage',  name = 'Garajul de tuning La Mesa',  price = 150000, perHour = 1800, cap = 20000, coords = vector3(731.0, -1088.0, 22.17), level = 10, blip = 446, perk = 'Tuning-ul tau costa cu 25% mai putin.' },
        { id = 'club',    name = 'Clubul de pe Del Perro',     price = 250000, perHour = 3000, cap = 32000, coords = vector3(-1388.5, -586.6, 30.22), level = 15, blip = 614, perk = 'Bonus XP x1.25 cat esti in club (si prietenii tai).' },
        { id = 'depot',   name = 'Depozitul din Elysian',      price = 180000, perHour = 2400, cap = 26000, coords = vector3(152.9, -3103.6, 5.9),   level = 12, blip = 478, dirty = true, perk = 'Face bani murdari; ii speli la spalatorie.' },
    },
}

-- Cutii speciale (deschidere cu rola animata). Se castiga jucand; unele se pot cumpara cu bani din joc.
-- reward: money = {min,max} | item = id, count | weapon = true (raritate din w) | car = model | title = text | dirty = {min,max}
Config.CrateCars = {
    { model = 'elegy',    name = 'Elegy Retro',   rar = 'Rar' },
    { model = 'comet2',   name = 'Comet',         rar = 'Rar' },
    { model = 'jester',   name = 'Jester',        rar = 'Epic' },
    { model = 'infernus', name = 'Infernus',      rar = 'Epic' },
    { model = 't20',      name = 'T20',           rar = 'Legendar' },
    { model = 'emerus',   name = 'Emerus',        rar = 'Legendar' },
    { model = 'krieger',  name = 'Krieger',       rar = 'Legendar' },
}
Config.Crates = {
    { id = 'strada', label = 'Cutia de strada', color = '#5EE38E', price = 3000, desc = 'Bani, iteme utile si sanse mici la arme.',
      rewards = {
        { w = 30, rar = 'Comun', money = { 1500, 4000 } }, { w = 18, rar = 'Comun', item = 'medkit', count = 3 }, { w = 14, rar = 'Comun', item = 'sperclu', count = 2 },
        { w = 12, rar = 'Rar', item = 'bijuterii', count = 2 }, { w = 10, rar = 'Rar', money = { 5000, 9000 } }, { w = 8, rar = 'Rar', weapon = 'Rar' },
        { w = 5, rar = 'Epic', item = 'booster_xp', count = 1 }, { w = 2.5, rar = 'Epic', weapon = 'Epic' }, { w = 0.5, rar = 'Legendar', money = { 25000, 40000 } } } },
    { id = 'arme', label = 'Cutia de arme', color = '#FF9A5C', price = 14000, desc = 'Mereu o arma. Raritatea e norocul tau.',
      rewards = { { w = 50, rar = 'Comun', weapon = 'Comun' }, { w = 30, rar = 'Rar', weapon = 'Rar' }, { w = 15, rar = 'Epic', weapon = 'Epic' }, { w = 5, rar = 'Legendar', weapon = 'Legendar' } } },
    { id = 'masini', label = 'Cutia de masini', color = '#4D9DFF', price = 45000, desc = 'O masina care nu se vinde in magazin, sau bani daca o ai deja.',
      rewards = { { w = 40, rar = 'Rar', car = 'elegy' }, { w = 26, rar = 'Rar', car = 'comet2' }, { w = 14, rar = 'Epic', car = 'jester' }, { w = 10, rar = 'Epic', car = 'infernus' },
        { w = 4, rar = 'Legendar', car = 't20' }, { w = 3.5, rar = 'Legendar', car = 'emerus' }, { w = 2.5, rar = 'Legendar', car = 'krieger' } } },
    { id = 'legendara', label = 'Cutia legendara', color = '#FFC24B', price = 0, desc = 'Nu se cumpara: o castigi din raiduri, evenimente, nivele (la fiecare 10) si battlepass.',
      rewards = { { w = 30, rar = 'Epic', money = { 30000, 60000 } }, { w = 25, rar = 'Epic', weapon = 'Epic' }, { w = 18, rar = 'Legendar', weapon = 'Legendar' },
        { w = 12, rar = 'Epic', car = 'infernus' }, { w = 7, rar = 'Legendar', car = 't20' }, { w = 5, rar = 'Legendar', title = 'Norocosul' }, { w = 3, rar = 'Legendar', car = 'krieger' } } },
    { id = 'murdara', label = 'Cutia contrabandistului', color = '#C2B9FF', price = 0, desc = 'Din jafuri si afaceri ilegale: bani murdari, droguri, unelte.',
      rewards = { { w = 35, rar = 'Comun', dirty = { 4000, 9000 } }, { w = 20, rar = 'Rar', item = 'cocaina', count = 3 }, { w = 15, rar = 'Rar', item = 'hack', count = 1 },
        { w = 15, rar = 'Rar', item = 'sperclu', count = 4 }, { w = 10, rar = 'Epic', dirty = { 15000, 30000 } }, { w = 5, rar = 'Legendar', weapon = 'Legendar' } } },
}
Config.Items.cutie_strada    = { label = 'Cutia de strada',        desc = 'O deschizi din Y › Cutii sau din inventar.', icon = 'box', rar = 'Comun',    price = 0, use = 'crate', crate = 'strada' }
Config.Items.cutie_arme      = { label = 'Cutia de arme',          desc = 'O deschizi din Y › Cutii sau din inventar.', icon = 'box', rar = 'Rar',      price = 0, use = 'crate', crate = 'arme' }
Config.Items.cutie_masini    = { label = 'Cutia de masini',        desc = 'O deschizi din Y › Cutii sau din inventar.', icon = 'box', rar = 'Epic',     price = 0, use = 'crate', crate = 'masini' }
Config.Items.cutie_legendara = { label = 'Cutia legendara',        desc = 'O deschizi din Y › Cutii sau din inventar.', icon = 'box', rar = 'Legendar', price = 0, use = 'crate', crate = 'legendara' }
Config.Items.cutie_murdara   = { label = 'Cutia contrabandistului', desc = 'O deschizi din Y › Cutii sau din inventar.', icon = 'box', rar = 'Epic',    price = 0, use = 'crate', crate = 'murdara' }
for _, k in ipairs({ 'cutie_strada', 'cutie_arme', 'cutie_masini', 'cutie_legendara', 'cutie_murdara' }) do
    Config.Items[k].weight = 1.0
end
-- unde mai castigi cutii (pe langa cumparat)
Config.CrateDrops = {
    levelEvery = 10,            -- la fiecare 10 nivele: o cutie legendara
    raid = 'cutie_legendara',   -- castigatorii raidului
    heist = 'cutie_murdara',    -- la fiecare seif golit
    store = { item = 'cutie_strada', chance = 0.25 },
    event = 'cutie_strada',
}

-- /carcheck: unde verifici masinile din mod-uri (pista aeroportului, fara trafic)
Config.CarCheck = vector4(-1336.0, -3044.0, 13.94, 330.0)
