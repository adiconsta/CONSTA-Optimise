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
        { item = 'kit_reparatii', count = 3 }, { money = 10000 }, { item = 'bilet_tp', count = 5 }, { item = 'cutie', count = 2 }, { vehicle = 'comet2', name = 'Pfister Comet' },
        { money = 12500 }, { item = 'artificii', count = 5 }, { item = 'booster_xp', count = 2 }, { money = 15000 }, { title = 'Legenda strazii' },
        { item = 'cutie', count = 3 }, { money = 20000 }, { item = 'nitro', count = 4 }, { item = 'armura', count = 5 }, { vehicle = 'infernus', name = 'Pegassi Infernus' },
        { money = 30000 }, { item = 'booster_xp', count = 3 }, { item = 'cutie', count = 5 }, { money = 50000 }, { vehicle = 'cheetah', name = 'Grotti Cheetah', title = 'Regele sezonului' },
    },
}

-- crearea personajului (camera de creare din joc)
Config.Creator = {
    room = vector4(402.86, -996.73, -99.0, 180.0),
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
