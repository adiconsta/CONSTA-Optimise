-- ============================================================
--  0.27.2: preturi realiste pentru masinile din mod-uri (dolari, pret de nou in 2025-2026)
--  Cautam in: numele de spawn + numele afisat + marca + titlul pack-ului.
--  Ordinea conteaza: intai modelele exacte, apoi marca (pretul mediu al marcii).
--  Surse: KBB / Motor1 / CarWhere (Rolls-Royce, Lamborghini, Koenigsegg, Bugatti) si
--  preturile de lista ale producatorilor pentru restul. Adminul poate schimba orice pret din showroom.
-- ============================================================
CarPriceTable = {
    -- ---------- Bugatti ----------
    { { 'tourbillon' }, 4100000 }, { { 'bolide' }, 4700000 }, { { 'divo' }, 5400000 }, { { 'mistral' }, 5000000 },
    { { 'centodieci', '110' .. 'ans' }, 9000000 }, { { 'voiturenoire', 'lavoiture' }, 12000000 },
    { { 'chiron' }, 3000000 }, { { 'veyron' }, 1900000 }, { { 'bugatti' }, 3000000 },
    -- ---------- Koenigsegg ----------
    { { 'cc850' }, 3700000 }, { { 'jesko' }, 3000000 }, { { 'gemera' }, 1700000 }, { { 'regera' }, 1900000 },
    { { 'one1', 'agerao' }, 2850000 }, { { 'agerars', 'agera' }, 1650000 }, { { 'ccxr', 'ccx' }, 1600000 },
    { { 'koenigsegg', 'koenig' }, 2500000 },
    -- ---------- Pagani / Rimac / alte hypercar ----------
    { { 'utopia' }, 3100000 }, { { 'huayra' }, 2800000 }, { { 'zonda' }, 6000000 }, { { 'pagani' }, 3000000 },
    { { 'nevera' }, 2200000 }, { { 'rimac' }, 2200000 }, { { 'valkyrie' }, 3200000 }, { { 'evija' }, 2100000 },
    { { 'speedtail' }, 2250000 }, { { 'mclarenf1' }, 20000000 }, { { 'p1gtr' }, 3000000 }, { { 'mclarenp1' }, 1500000 },
    { { 'senna' }, 1000000 }, { { 'elva' }, 1700000 }, { { 'mclarenw1' }, 2100000 },
    { { 'laferrari' }, 3500000 }, { { 'enzo' }, 3000000 }, { { 'ferrarif40', 'f40' }, 2800000 }, { { 'f50' }, 4500000 },
    { { 'ferrarif80' }, 3900000 }, { { 'daytonasp3', 'sp3' }, 2250000 }, { { 'monzasp' }, 1800000 },
    { { 'sian' }, 3600000 }, { { 'countach' }, 2650000 }, { { 'venenno', 'veneno' }, 4500000 }, { { 'centenario' }, 1900000 },
    { { 'mercedesamgone', 'amgone' }, 2700000 }, { { 'porsche918', '918' }, 1800000 }, { { 'carreragt' }, 1600000 },
    { { 'fordgt', 'gt40' }, 500000 }, { { 'ssctuatara', 'tuatara' }, 1900000 }, { { 'venomf5', 'hennessey' }, 2100000 },
    { { 'aspark' }, 3200000 }, { { 'lotus' .. 'emira', 'emira' }, 100000 }, { { 'lotus' }, 120000 },
    -- ---------- Lamborghini ----------
    { { 'revuelto' }, 610000 }, { { 'temerario' }, 360000 }, { { 'aventadorsvj', 'svj' }, 520000 },
    { { 'aventador', 'lp700', 'lp750', 'lp770', 'ultimae' }, 470000 }, { { 'murcielago' }, 350000 },
    { { 'sterrato' }, 280000 }, { { 'huracansto' }, 330000 }, { { 'huracan', 'lp610', 'lp640', 'evo' .. 'spyder', 'tecnica' }, 250000 },
    { { 'gallardo' }, 180000 }, { { 'diablo' }, 300000 }, { { 'urus' }, 262000 }, { { 'lambo' }, 400000 },
    -- ---------- Ferrari ----------
    { { 'purosangue' }, 400000 }, { { 'sf90' }, 525000 }, { { '12cilindri' }, 425000 }, { { '812' }, 400000 },
    { { '296' }, 340000 }, { { 'f8tributo', 'ferrarif8', 'f8spider' }, 280000 }, { { '488' }, 260000 }, { { '458' }, 230000 }, { { 'roma' }, 250000 },
    { { 'portofino' }, 230000 }, { { 'f12' }, 330000 }, { { 'gtc4' }, 300000 }, { { 'ferrari' }, 350000 },
    -- ---------- Rolls-Royce / Bentley / Maybach ----------
    { { 'phantom' }, 528000 }, { { 'cullinan' }, 432000 }, { { 'spectre' }, 398000 }, { { 'ghost' }, 371000 },
    { { 'wraith' }, 345000 }, { { 'dawn' }, 360000 }, { { 'rolls', 'rrphantom', 'royce' }, 450000 },
    { { 'mulsanne' }, 340000 }, { { 'bentayga' }, 210000 }, { { 'continental', 'conti' }, 250000 }, { { 'bentley' }, 250000 },
    { { 'maybach', 'mayb' }, 230000 },
    -- ---------- McLaren / Aston Martin / Maserati ----------
    { { '765lt' }, 380000 }, { { '750s' }, 330000 }, { { '720s' }, 300000 }, { { '600lt' }, 250000 },
    { { '570s' }, 200000 }, { { 'artura' }, 250000 }, { { 'mclaren' }, 300000 },
    { { 'valhalla' }, 1000000 }, { { 'dbs' }, 330000 }, { { 'db11', 'db12' }, 250000 }, { { 'vantage' }, 190000 },
    { { 'dbx' }, 250000 }, { { 'aston' }, 260000 }, { { 'mc20' }, 240000 }, { { 'maserati' }, 130000 },
    -- ---------- Porsche ----------
    { { 'gt2rs' }, 340000 }, { { 'gt3rs' }, 245000 }, { { 'gt3' }, 190000 }, { { 'turbos', '992turbo', 'turbo s' }, 230000 },
    { { '911', '992', '991', '997', '964', '930' }, 130000 }, { { 'taycan' }, 120000 }, { { 'cayenne' }, 100000 },
    { { 'panamera' }, 115000 }, { { 'macan' }, 75000 }, { { 'cayman', 'boxster', '718' }, 90000 }, { { 'porsche' }, 130000 },
    -- ---------- Mercedes ----------
    { { 'g63', 'g65', 'gwagon', 'g500', 'brabus' }, 185000 }, { { 'sls' }, 280000 }, { { 'amggtbs', 'blackseries' }, 330000 },
    { { 'amggt', 'gt63', 'gtr' .. 'pro' }, 140000 }, { { 's63', 's65', 'sclass', 's500', 's580' }, 135000 },
    { { 'e63' }, 115000 }, { { 'c63' }, 85000 }, { { 'cla45', 'a45' }, 65000 }, { { 'gle63', 'gle', 'gls' }, 120000 },
    { { 'eqs' }, 110000 }, { { 'sprinter' }, 55000 }, { { 'mercedes', 'benz', 'amg' }, 95000 },
    -- ---------- BMW ----------
    { { 'bmwxm' }, 160000 }, { { 'm8' }, 135000 }, { { 'm5' }, 120000 }, { { 'i8' }, 150000 }, { { 'x5m', 'x6m' }, 125000 },
    { { 'm4' }, 85000 }, { { 'm3' }, 80000 }, { { 'm2' }, 65000 }, { { 'i7', 'm760', '760li' }, 125000 },
    { { 'bmw' }, 70000 },
    -- ---------- Audi ----------
    { { 'r8' }, 165000 }, { { 'rsq8' }, 130000 }, { { 'rs7', 'rs6' }, 125000 }, { { 'etrongt' }, 110000 },
    { { 'rs5', 'rs3' }, 70000 }, { { 'audi' }, 65000 },
    -- ---------- Tesla / electrice ----------
    { { 'roadster' .. '2', 'tesla' .. 'roadster' }, 200000 }, { { 'cybertruck', 'cyber' }, 82000 },
    { { 'plaid', 'modelsp', 'teslas', 'p100d', 'p90d', 'p85d' }, 90000 }, { { 'modelx', 'teslax' }, 100000 },
    { { 'model3', 'tesla3' }, 45000 }, { { 'modely', 'teslay' }, 48000 }, { { 'tesla' }, 80000 },
    { { 'lucid', 'air' .. 'sapphire' }, 250000 }, { { 'rivian' }, 85000 },
    -- ---------- Japonia ----------
    { { 'r35', 'gtr' }, 120000 }, { { 'r34', 'skyline' }, 250000 }, { { 'nismo' }, 220000 }, { { 'nissanz', '370z', '350z' }, 45000 },
    { { 'lfa' }, 900000 }, { { 'supra', 'mk4', 'mk5' }, 65000 }, { { 'lexus' }, 90000 }, { { 'toyota' }, 40000 },
    { { 'nsx' }, 170000 }, { { 'typer', 'civic' }, 45000 }, { { 'honda' }, 35000 }, { { 'lancerevo', 'evox', 'evo9', 'lancer' }, 45000 },
    { { 'wrx', 'sti', 'subaru' }, 45000 }, { { 'rx7', 'mazda' }, 45000 }, { { 'nissan' }, 40000 },
    -- ---------- America ----------
    { { 'demon' }, 120000 }, { { 'hellcat', 'trackhawk', 'redeye' }, 85000 }, { { 'challenger', 'charger' }, 55000 },
    { { 'viper' }, 120000 }, { { 'dodge', 'ram' .. 'trx', 'trx' }, 95000 }, { { 'corvettez06', 'z06', 'zr1' }, 130000 },
    { { 'corvette', 'c8', 'c7' }, 75000 }, { { 'camaro' }, 50000 }, { { 'escalade', 'cadillac' }, 110000 },
    { { 'gt500', 'shelby' }, 85000 }, { { 'mustang' }, 50000 }, { { 'raptor', 'f150' }, 80000 }, { { 'bronco' }, 55000 },
    { { 'chevrolet', 'chevy', 'silverado' }, 55000 }, { { 'jeep', 'wrangler' }, 55000 }, { { 'ford' }, 50000 },
    -- ---------- SUV-uri de lux / altele ----------
    { { 'rangerover', 'rrsport', 'svr' }, 130000 }, { { 'defender' }, 90000 }, { { 'landrover' }, 100000 },
    { { 'golfr', 'golf', 'gti' }, 45000 }, { { 'volkswagen', 'vw' .. 'golf' }, 40000 }, { { 'alfa', 'giulia' }, 80000 },
    { { 'volvo' }, 60000 }, { { 'dacia', 'logan', 'duster' }, 18000 }, { { 'skoda', 'octavia' }, 30000 },
    -- ---------- moto ----------
    { { 'h2r', 'ninjah2' }, 60000 }, { { 'ducati', 'panigale' }, 35000 }, { { 'harley' }, 30000 },
    { { 's1000', 'r1m', 'cbr1000', 'zx10' }, 30000 }, { { 'yamaha', 'kawasaki', 'suzuki', 'ktm' }, 18000 },
}

local function squash(s) return (tostring(s or ''):lower():gsub('[^%w]', '')) end

--- pretul realist dupa model / nume / marca / pack; nil daca nu stim masina
function RealCarPrice(...)
    local parts = {}
    for i = 1, select('#', ...) do parts[#parts + 1] = squash((select(i, ...))) end
    local text = table.concat(parts, '|')
    if text == '' then return nil end
    for _, e in ipairs(CarPriceTable) do
        for _, k in ipairs(e[1]) do
            if #k >= 2 and text:find(k, 1, true) then return e[2] end
        end
    end
    return nil
end
