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
