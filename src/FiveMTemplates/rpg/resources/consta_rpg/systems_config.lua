-- ============================================================
--  0.21.0: usi incuiate, rucsaci, autobuz + gunoier refacut, politie (uniforma, armurerie, obiecte)
--  Idei luate din ox_doorlock, keep-bags, qb-busjob, qb-garbagejob, ars_policejob, refacute pe sistemele CONSTA.
-- ============================================================

-- ---------------- usi incuiate ----------------
-- Usile se adauga din joc cu /usa (admin): te uiti la usa, apesi E. Se salveaza pe server (KVP 'doors').
-- Cine are acces (se alege la fiecare usa):
Config.DoorAccess = {
    { id = 'police',     label = 'Politia LS (la duty)' },
    { id = 'detectives', label = 'Brigada de Detectivi (la duty)' },
    { id = 'law',        label = 'Politie + detectivi (la duty)' },
    { id = 'staff',      label = 'Doar staff-ul (la /adminduty)' },
    { id = 'owner',      label = 'Doar contul care a facut usa' },
    { id = 'clan',       label = 'Clanul celui care a facut usa' },
    { id = 'everyone',   label = 'Oricine (doar se inchide / deschide)' },
}
Config.Doors = {
    distance = 2.2,          -- de cat aproape poti incuia / descuia
    lockpickTime = 7,        -- secunde cu spercluul
    lockpickChance = 0.55,   -- sansa sa reusesti (spercluul se rupe cand nu reusesti)
    breachTime = 4,          -- politia la duty sparge orice usa (mandat)
}

-- ---------------- rucsaci ----------------
-- Rucsacul purtat iti mareste greutatea maxima. Il pui din inventar (dublu-click) si il scoti din slotul Rucsac.
-- cloth: componenta 5 (geanta), pe barbat (m) si femeie (f): { model, culoare }
Config.Bags = {
    rucsac_mic   = { kg = 10, cloth = { m = { 66, 0 }, f = { 1, 0 } } },
    geanta_sport = { kg = 15, cloth = { m = { 82, 4 }, f = { 85, 13 } } },
    rucsac_mare  = { kg = 25, cloth = { m = { 36, 1 }, f = { 85, 13 } } },
}
Config.Items.rucsac_mic   = { label = 'Rucsac mic',     desc = '+10 kg in inventar cat il porti. Dublu-click il pune pe tine.', icon = 'bag', img = 'bags/school_backpack',   rar = 'Comun', price = 2500,  use = 'bag', weight = 1.0 }
Config.Items.geanta_sport = { label = 'Geanta de sport', desc = '+15 kg in inventar cat o porti.',                               icon = 'bag', img = 'bags/gym_bag',          rar = 'Rar',   price = 6000,  use = 'bag', weight = 1.5 }
Config.Items.rucsac_mare  = { label = 'Rucsac tactic',  desc = '+25 kg in inventar cat il porti. Cel mai mare rucsac.',          icon = 'bag', img = 'bags/tactical_backpack', rar = 'Epic',  price = 15000, use = 'bag', weight = 2.0 }
table.insert(Config.ItemShop, 'rucsac_mic')
table.insert(Config.ItemShop, 'geanta_sport')
table.insert(Config.ItemShop, 'rucsac_mare')

--- greutatea maxima a unui jucator (cu rucsacul purtat)
function MaxWeightOf(data)
    local b = data and data.bag and Config.Bags[data.bag]
    return Config.MaxWeight + (b and b.kg or 0)
end

-- ---------------- joburi: autobuz + gunoier refacut ----------------
-- Ruta (route = true): mergi pe opriri in ordine, apoi te intorci la depou pentru bonusul de tura.
Config.Jobs.autobuz = {
    name = 'Sofer de autobuz', desc = 'Iei autobuzul de la depou si mergi pe ruta. La fiecare statie urca si coboara pasageri; esti platit pe fiecare pasager. La final, la depou, primesti bonusul de tura.',
    vehicle = 'bus', minLevel = 1, route = true, bus = true, payBase = 120, payPerPassenger = 90, xp = 45, shiftBonus = 0.20, maxOnboard = 14,
    depot = vector3(462.2, -641.2, 28.45), spawn = vector4(462.2, -641.2, 28.45, 175.0),
    stops = {
        vector3(304.36, -764.56, 29.31), vector3(-250.14, -886.78, 30.63), vector3(-692.63, -670.44, 30.86),
        vector3(-712.83, -824.56, 23.54), vector3(-110.31, -1686.29, 29.31),
    },
}
-- gunoierul: depou, 6-9 opriri pe tura, 2-5 saci la fiecare; iei sacul (E) si il arunci in spatele camionului (E)
Config.Jobs.gunoier = {
    name = 'Gunoier', desc = 'Iei camionul de la depou. La fiecare oprire duci 2-5 saci in spatele camionului (E). Platit pe fiecare sac, plus bonusul de tura cand aduci camionul inapoi.',
    vehicle = 'trash', minLevel = 1, route = true, garbage = true, payBase = 80, payPerBag = 110, xp = 40, shiftBonus = 0.20,
    bags = { 2, 5 }, stopsPerShift = { 6, 9 },
    depot = vector3(-322.2, -1546.0, 31.0), spawn = vector4(-333.84, -1527.28, 27.28, 2.0),
    stops = {
        vector3(-168.07, -1662.8, 33.31), vector3(118.06, -1943.96, 20.43), vector3(297.94, -2018.26, 20.49), vector3(424.98, -1523.57, 29.28),
        vector3(488.49, -1284.1, 29.24), vector3(307.47, -1033.6, 29.03), vector3(239.19, -681.5, 37.15), vector3(543.51, -204.41, 54.16),
        vector3(268.72, -25.92, 73.36), vector3(267.03, 276.01, 105.54), vector3(21.65, 375.44, 112.67), vector3(-546.9, 286.57, 82.85),
        vector3(-683.23, -169.62, 37.74), vector3(-771.02, -218.06, 37.05), vector3(-1057.06, -515.45, 35.83), vector3(-1558.64, -478.22, 35.18),
        vector3(-1350.0, -895.64, 13.36), vector3(-1243.73, -1359.72, 3.93), vector3(-845.87, -1113.07, 6.91), vector3(-635.21, -1226.45, 11.8),
        vector3(-587.74, -1739.13, 22.47),
    },
}

-- ---------------- politia: uniforma, armurerie, obiecte pe drum, salariu ----------------
-- uniforma la duty (componente GTA: [componenta] = { model, culoare }; props: [prop] = { model, culoare })
Config.Factions.police.uniform = {
    m = { comps = { [11] = { 55, 0 }, [8] = { 58, 0 }, [3] = { 41, 0 }, [4] = { 35, 0 }, [6] = { 25, 0 } }, props = { [0] = { 46, 0 } } },
    f = { comps = { [11] = { 48, 0 }, [8] = { 35, 0 }, [3] = { 44, 0 }, [4] = { 34, 0 }, [6] = { 25, 0 } }, props = { [0] = { 45, 0 } } },
}
Config.Factions.police.armory = vector3(452.3, -980.0, 30.69)
Config.Factions.detectives.armory = vector3(-558.0, -133.5, 38.43)
-- ce iei din armurerie (gratis, cu limita pe tura de duty); rank = gradul minim
Config.Armory = {
    { item = 'medkit',       count = 2, rank = 1, perDuty = 4 },
    { item = 'armura',       count = 1, rank = 1, perDuty = 2 },
    { item = 'ammo_pistol',  count = 2, rank = 1, perDuty = 6 },
    { item = 'ammo_shotgun', count = 1, rank = 2, perDuty = 3 },
    { item = 'ammo_rifle',   count = 2, rank = 3, perDuty = 6 },
    { item = 'energizant',   count = 1, rank = 1, perDuty = 2 },
}
-- obiecte puse pe drum din portbagajul masinii de serviciu (Alt pe masina)
Config.PoliceProps = {
    { id = 'con',      label = 'Con',                model = 'prop_roadcone02a' },
    { id = 'bariera',  label = 'Bariera',            model = 'prop_barrier_work05' },
    { id = 'tepi',     label = 'Tepi (sparg rotile)', model = 'p_ld_stinger_s', spike = true, rank = 2 },
    { id = 'lumina',   label = 'Lumina de lucru',    model = 'prop_worklight_03b' },
}
Config.PolicePropMax = 10
-- salariu cat esti la duty: la fiecare 15 minute, pe grad
Config.FactionPay = { every = 15 * 60, base = 900, perRank = 300 }

-- ============================================================
--  0.23.0: joburi de tractare + camionagiu (adaptate din Qbox-project/qbx_towjob si qbx_truckerjob, GPL-3.0)
--  Locatiile (sediul, platforma, depozitul, masinile stricate, magazinele) sunt cele din proiectele Qbox.
-- ============================================================
-- tractarea: la fiecare oprire e o masina stricata; o pui pe platforma (E langa ea) si o duci la depozit
Config.Jobs.tractare = {
    name = 'Tractari auto', desc = 'Iei platforma de la sediu. Mergi la masinile stricate din oras, le urci pe platforma (E langa ele) si le duci la depozit. Platit pe fiecare masina (si pe km), plus bonus la final.',
    vehicle = 'flatbed', minLevel = 3, route = true, tow = true, payBase = 600, payPerKm = 350, xp = 55, shiftBonus = 0.15, stopsPerShift = { 3, 5 },
    depot = vector3(471.39, -1311.03, 29.21), spawn = vector4(489.65, -1331.82, 29.33, 306.5),
    dropoff = vector3(491.0, -1314.69, 29.25),
    models = { 'sultanrs', 'zion', 'oracle', 'chino', 'baller2', 'stanier', 'washington', 'buffalo', 'feltzer2', 'asea', 'fq2', 'jackal' },
    stops = {
        vector3(-2480.87, -211.96, 17.4), vector3(-2723.39, 13.21, 15.13), vector3(-3169.62, 976.18, 15.04), vector3(-3139.76, 1078.72, 20.19),
        vector3(-1656.94, -246.16, 54.51), vector3(-1586.66, -647.56, 29.44), vector3(-1036.15, -491.06, 36.21), vector3(-1029.19, -475.53, 36.42),
        vector3(75.21, 164.85, 104.69), vector3(-534.6, -756.72, 31.6), vector3(487.24, -30.83, 88.86), vector3(-772.2, -1281.81, 4.56),
        vector3(-663.84, -1206.99, 10.17), vector3(719.12, -767.78, 24.89), vector3(-970.95, -2410.45, 13.34), vector3(-1067.52, -2571.41, 13.21),
        vector3(-619.24, -2207.29, 5.57), vector3(1192.08, -1336.91, 35.11), vector3(-432.81, -2166.05, 9.89), vector3(-451.82, -2269.35, 7.17),
        vector3(939.27, -2197.54, 30.55), vector3(-556.11, -1794.73, 22.04), vector3(591.74, -2628.22, 5.57), vector3(1654.52, -2535.83, 74.49),
        vector3(1642.61, -2413.32, 93.14), vector3(1371.32, -2549.53, 47.58), vector3(383.84, -1652.87, 37.28), vector3(27.22, -1030.88, 29.41),
        vector3(229.26, -365.91, 43.75), vector3(-85.81, -51.67, 61.11), vector3(-4.6, -670.27, 31.86), vector3(-111.9, 91.97, 71.08),
        vector3(-314.26, -698.23, 32.55), vector3(-366.91, 115.54, 65.58), vector3(-592.07, 138.21, 60.07), vector3(-1613.86, 18.76, 61.8),
        vector3(-1709.8, 55.11, 65.71), vector3(-521.89, -266.78, 34.94), vector3(-451.09, -333.52, 34.02), vector3(322.36, -1900.5, 25.77),
    },
}
-- camionagiul: iei capul tractor + remorca din port, duci marfa la 2-4 magazine, te intorci cu remorca
Config.Jobs.camionagiu = {
    name = 'Camionagiu', desc = 'Iei camionul cu remorca din port. Duci marfa la magazinele de pe ruta (si in nordul hartii). Nu pierde remorca! Platit pe km, plus bonus cand aduci remorca inapoi.',
    vehicle = 'phantom', trailer = 'trailers2', minLevel = 5, route = true, truck = true, payBase = 800, payPerKm = 450, xp = 70, shiftBonus = 0.20, stopsPerShift = { 2, 4 },
    depot = vector3(153.0, -3211.68, 5.91), spawn = vector4(141.12, -3204.31, 5.85, 267.5),
    stops = {
        vector3(-41.07, -1747.91, 29.4), vector3(31.62, -1315.87, 29.52), vector3(-1226.48, -907.58, 12.32), vector3(-714.13, -909.13, 19.21),
        vector3(-1469.78, -366.72, 40.2), vector3(-1829.15, 791.99, 138.26), vector3(-2959.92, 396.77, 15.02), vector3(-3047.58, 589.89, 7.78),
        vector3(-3245.85, 1008.25, 12.83), vector3(1735.54, 6416.28, 35.03), vector3(1702.84, 4917.28, 42.22), vector3(1960.47, 3753.59, 32.26),
        vector3(1169.27, 2707.7, 38.15), vector3(543.47, 2658.81, 42.17), vector3(2678.09, 3288.43, 55.24), vector3(2553.0, 399.32, 108.61),
        vector3(1155.97, -319.76, 69.2), vector3(1119.78, -983.99, 46.29), vector3(382.13, 326.2, 103.56), vector3(89.33, -1745.44, 30.08),
        vector3(2704.09, 3457.55, 55.53),
    },
}

-- ============================================================
--  0.23.0: muzica pe server (xsound de Xogy, MIT): radio in masina, boxa portabila, club, case
-- ============================================================
Config.Music = {
    maxLen = 300,                 -- lungimea maxima a unui link
    -- ce linkuri merg: YouTube sau fisiere audio directe (mp3, ogg, wav, m4a)
    volume = 0.35,                -- volumul de start (0.0 - 1.0)
    dist = { veh = 14.0, box = 22.0, club = 45.0, house = 30.0 },   -- de la cati metri se aude
    clubRange = 35.0,             -- cat de aproape de club trebuie sa fii ca sa pui muzica
    boxModel = 'prop_boombox_01',
    maxBoxes = 1,                 -- cate boxe poate pune un jucator
    -- radiouri gata facute, apar ca butoane in fereastra de muzica: { name = 'Nume', url = 'https://...' }
    -- (pune doar fluxuri audio directe .mp3 / .aac sau linkuri YouTube care merg; le adaugi aici sau din Dev Studio)
    presets = {
    },
}
Config.Items.boxa = { label = 'Boxa portabila', desc = 'O pui jos si canta pentru toti din jur. Dublu-click o pune langa tine; langa ea apesi E (melodia) sau G (o iei).', icon = 'music', img = 'tech/portable_speaker', rar = 'Rar', price = 7500, use = 'boombox', weight = 1.5 }
table.insert(Config.ItemShop, 'boxa')

-- ============================================================
--  0.24.0: meniul de pauza (Esc), lista de jucatori, prompt-urile cu taste
-- ============================================================
Config.ServerInfo = {
    name = 'CONSTA RPG Fun',
    discord = '',               -- link-ul de Discord (ex. 'https://discord.gg/abc'); gol = butonul nu apare
    rules = {                   -- regulile scurte din meniul de pauza
        'Fara cheaturi, mod-uri de trisat sau exploit-uri.',
        'Respecta jucatorii si staff-ul. Fara injurii de familie.',
        'Nu omori la intamplare in hub si la spawn.',
        'Bug gasit? /ticket si primesti o recompensa.',
    },
    -- noutatile din meniul de pauza (cele mai noi sus)
    news = {
        { v = '0.24.0', t = 'Meniu de pauza nou pe Esc, lista de jucatori pe Home, prompt-uri noi cu taste, 3 stiluri de vitezometru (M > Setari).' },
        { v = '0.23.0', t = 'Muzica: radio in masina, boxa portabila, club si case. Joburi noi: Tractari auto si Camionagiu.' },
        { v = '0.22.3', t = 'Meniul Alt merge din nou, cufere animate, click pe obiect in inventar, Z arata / ascunde cursorul.' },
        { v = '0.22.0', t = 'Dev Studio refacut: harta, inspector, obiecte, verificare locatii, istoric cu anulare.' },
        { v = '0.21.0', t = 'Usi incuiate, rucsaci, sofer de autobuz, gunoier refacut, armurerie de politie.' },
    },
}

-- ============================================================
--  0.25.0: showroom (doar masinile din mod-urile tale) + garajul in acelasi stil
-- ============================================================
Config.Showroom = {
    -- unde sta masina in showroom-ul Premium Deluxe Motorsport (pozitie luata din qb-vehicleshop, GPL-3.0)
    spot = vector4(-43.31, -1099.02, 25.44, 52.5),
    camAngle = 35.0,          -- din ce parte o vezi (grade fata de botul masinii)
    camHeight = 1.05,
    spin = 0.22,              -- cat de repede se roteste singura (grade pe frame)
    -- pretul de pornire pe clasa GTA (se inmulteste cu viteza masinii); adminul il schimba din showroom
    classPrice = { [0] = 18000, [1] = 26000, [2] = 45000, [3] = 42000, [4] = 48000, [5] = 85000, [6] = 120000, [7] = 320000,
                   [8] = 24000, [9] = 40000, [10] = 60000, [11] = 35000, [12] = 30000, [13] = 1500, [14] = 90000, [15] = 650000,
                   [16] = 900000, [17] = 32000, [18] = 60000, [19] = 400000, [20] = 70000, [21] = 999999, [22] = 450000 },
    -- culorile din care alegi la cumparare (index de culoare GTA, nume, culoare pe ecran)
    paints = { { 0, 'Negru', '#0e0f12' }, { 112, 'Alb', '#eef0f2' }, { 4, 'Argintiu', '#a4a8ad' }, { 1, 'Grafit', '#3a3d42' },
               { 27, 'Rosu', '#b5121b' }, { 38, 'Portocaliu', '#e2661a' }, { 89, 'Galben', '#f2c414' }, { 92, 'Verde', '#6cc624' },
               { 64, 'Albastru', '#1f4aa8' }, { 70, 'Albastru deschis', '#2f86e0' }, { 145, 'Mov', '#6a2bb0' }, { 135, 'Roz', '#e0559f' } },
}
Config.Points.shop.label = 'Garaj'
-- intrarea in showroom (Premium Deluxe Motorsport); o muti din /dev
Config.Showroom.entry = vector3(-40.5, -1095.0, 26.42)
Config.Showroom.blip = 326

-- remat: vii cu masina ta si o dai pe bani (procent din valoarea ei)
Config.Scrapyard = {
    coords = vector3(-469.4, -1718.1, 18.69),   -- Rogers Salvage & Scrap
    pct = 0.30,
    blip = 380,
}
