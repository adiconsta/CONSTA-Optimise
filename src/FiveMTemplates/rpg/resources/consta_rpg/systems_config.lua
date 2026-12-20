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
