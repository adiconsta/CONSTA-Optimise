-- ============================================================
--  0.13.0: jafuri mari: magazine, banci Fleeca (echipa + hack + seif), bani murdari, spalatorie,
--  recompense pe cap, stiri automate pe Chirp
-- ============================================================
local StoreCd = {}       -- [i] = os.time() cand se poate jefui iar
local BankCd = {}
local lastHeist = 0
local Active = {}        -- [src] = { kind, i, started, boxes }
local BankOpen = {}      -- [i] = { until, boxes = { [n] = true } }

local function cops() return OfficersOnDuty and #OfficersOnDuty('police') + #OfficersOnDuty('detectives') or 0 end
local function near(src, c, d) return #(GetEntityCoords(GetPlayerPed(src)) - c) <= (d or 3.0) end

-- ---------------- stiri pe Chirp ----------------
function NewsPost(text)
    if not PostChirp then return end
    PostChirp({ name = 'LS News', handle = 'lsnews', text = text, t = os.time(), tag = 'STIRI' })
end

-- ---------------- magazine ----------------
RegisterNetEvent('consta:storeRob', function(i)
    local src = source
    local p = Players[src]
    local st = Config.Stores[tonumber(i) or 0]
    if not p or not st or Active[src] then return end
    if p.data.level < Config.StoreRob.minLevel then return Notify(src, ('Iti trebuie nivelul %d.'):format(Config.StoreRob.minLevel), 'error') end
    if not near(src, st.coords, 3.0) or GetPlayerRoutingBucket(src) ~= 0 then return end
    local now = os.time()
    if (StoreCd[i] or 0) > now then return Notify(src, ('Casa e goala. Revino in %d minute.'):format(math.ceil((StoreCd[i] - now) / 60)), 'error') end
    StoreCd[i] = now + Config.StoreRob.cooldown
    Active[src] = { kind = 'store', i = i, started = now }
    TriggerClientEvent('consta:storeRobStart', src, Config.StoreRob.time, cops() == 0 and Config.Solo.enabled and Config.Solo.storeStars or nil)
    TriggerEvent('consta:dispatch', { kind = 'store', src = src, coords = st.coords, masked = GetPedDrawableVariation(GetPlayerPed(src), 1) > 0, heat = 4 })
    if AddHeat then AddHeat(src, 3) end
end)

RegisterNetEvent('consta:storeRobDone', function()
    local src = source
    local a = Active[src]
    if not a or a.kind ~= 'store' then return end
    Active[src] = nil
    local st = Config.Stores[a.i]
    if os.time() - a.started < Config.StoreRob.time - 1 or not near(src, st.coords, 6.0) then return Notify(src, 'Jaful a esuat: ai plecat prea repede.', 'error') end
    local cash = PayDirty(src, math.random(Config.StoreRob.reward[1], Config.StoreRob.reward[2]), 'jaful de la magazin')
    Notify(src, ('Ai luat %s%s bani murdari. Spala-i la spalatorie.'):format(FormatMoney(cash), Config.Currency), 'gold')
    local cd = Config.CrateDrops and Config.CrateDrops.store
    if cd and math.random() < cd.chance and GiveCrate then GiveCrate(src, cd.item, 'Sub tejghea') end
    NewsPost(('Jaf armat la %s! Politia cauta suspectul.'):format(st.name))
end)
RegisterNetEvent('consta:robCancel', function() Active[source] = nil end)

-- ---------------- banci Fleeca ----------------
RegisterNetEvent('consta:bankHack', function(i)
    local src = source
    local p = Players[src]
    local b = Config.Fleeca[tonumber(i) or 0]
    if not p or not b or not near(src, b.vault, 3.0) or GetPlayerRoutingBucket(src) ~= 0 then return end
    local H = Config.Heist
    local now = os.time()
    if p.data.level < H.minLevel then return Notify(src, ('Iti trebuie nivelul %d.'):format(H.minLevel), 'error') end
    local solo = false
    if cops() < H.minCops then
        -- mod solo: fara politisti jucatori, raspunde politia NPC din GTA (mai multe stele)
        if Config.Solo.enabled and cops() == 0 then solo = true
        elseif not HasRank(src, 'admin') then return Notify(src, ('Prea putini politisti la duty (%d/%d). Jaful la banca are nevoie de cineva care sa raspunda.'):format(cops(), H.minCops), 'error') end
    end
    if (BankCd[i] or 0) > now then return Notify(src, ('Seiful e gol. Revino in %d minute.'):format(math.ceil((BankCd[i] - now) / 60)), 'error') end
    if now - lastHeist < H.globalCooldown and not HasRank(src, 'admin') then return Notify(src, 'Politia e in alerta dupa ultimul jaf. Mai asteapta.', 'error') end
    if (p.data.inv.hack or 0) < 1 then return Notify(src, 'Iti trebuie un Dispozitiv de hack (atelier, nivel 10).', 'error') end
    Active[src] = { kind = 'hack', i = i, started = now }
    TriggerClientEvent('consta:bankHackStart', src, i, { solo = solo and Config.Solo.bankStars or nil, hacker = HasCrew and HasCrew(src, 'hacker') or false })
    if solo then Notify(src, 'Mod solo: niciun politist la duty, asa ca vine politia orasului. Pregateste-te de urmarire!', 'info') end
end)

RegisterNetEvent('consta:bankHackResult', function(ok)
    local src = source
    local a = Active[src]
    if not a or a.kind ~= 'hack' then return end
    Active[src] = nil
    RemoveItem(src, 'hack', 1)
    local b = Config.Fleeca[a.i]
    TriggerEvent('consta:dispatch', { kind = 'bank', src = src, coords = b.vault, masked = GetPedDrawableVariation(GetPlayerPed(src), 1) > 0, heat = 8 })
    if AddHeat then AddHeat(src, 6) end
    if not ok then return Notify(src, 'Hack-ul a esuat si alarma a pornit!', 'error') end
    local now = os.time()
    BankCd[a.i] = now + Config.Heist.cooldown
    lastHeist = now
    BankOpen[a.i] = { untilAt = now + 600, boxes = {} }
    TriggerClientEvent('consta:bankOpen', -1, a.i, true)
    Notify(src, 'Seiful e deschis! Goleste cutiile de valori (E la seif).', 'gold')
    NewsPost(('Jaf in desfasurare la %s! Politia se indreapta spre banca.'):format(b.name))
end)

RegisterNetEvent('consta:bankBox', function(i)
    local src = source
    i = tonumber(i)
    local o = BankOpen[i or 0]
    local b = Config.Fleeca[i or 0]
    if not o or not b or not near(src, b.vault, 6.0) or Active[src] then return end
    local n = 0
    for _ in pairs(o.boxes) do n = n + 1 end
    if n >= Config.Heist.boxes then return Notify(src, 'Seiful e gol.', 'error') end
    Active[src] = { kind = 'box', i = i, started = os.time() }
    TriggerClientEvent('consta:bankBoxStart', src, Config.Heist.boxTime)
end)

RegisterNetEvent('consta:bankBoxDone', function()
    local src = source
    local a = Active[src]
    if not a or a.kind ~= 'box' then return end
    Active[src] = nil
    local o = BankOpen[a.i]
    local b = Config.Fleeca[a.i]
    if not o or os.time() - a.started < Config.Heist.boxTime - 1 or not near(src, b.vault, 6.0) then return end
    local n = 0
    for _ in pairs(o.boxes) do n = n + 1 end
    if n >= Config.Heist.boxes then return end
    o.boxes[n + 1] = true
    local cash = PayDirty(src, math.random(Config.Heist.perBox[1], Config.Heist.perBox[2]), 'cutia de valori')
    Notify(src, ('Cutia %d/%d: +%s%s bani murdari.'):format(n + 1, Config.Heist.boxes, FormatMoney(cash), Config.Currency), 'gold')
    if n + 1 >= Config.Heist.boxes then
        BankOpen[a.i] = nil
        TriggerClientEvent('consta:bankOpen', -1, a.i, false)
        if GiveCrate and Config.CrateDrops then GiveCrate(src, Config.CrateDrops.heist, 'Seiful golit') end
        NewsPost(('Hotii au golit seiful de la %s si au fugit!'):format(b.name))
    end
end)

-- ---------------- spalatoria ----------------
RegisterNetEvent('consta:launder', function()
    local src = source
    local p = Players[src]
    local L = Config.Laundry
    local cut = L.cut
    if not p or Active[src] then return end
    if not near(src, L.coords, 3.0) then
        local cw = OwnedBusinessNear and OwnedBusinessNear(src, 'carwash')
        if not cw then return end
        cut = 0.15
    end
    local have = p.data.inv.bani_murdari or 0
    if have < 1 then return Notify(src, 'Nu ai bani murdari.', 'error') end
    local amount = math.min(have, L.max)
    RemoveItem(src, 'bani_murdari', amount)
    Active[src] = { kind = 'launder', amount = amount, started = os.time(), cut = cut }
    TriggerClientEvent('consta:launderStart', src, L.time, amount)
end)

RegisterNetEvent('consta:launderDone', function()
    local src = source
    local a = Active[src]
    if not a or a.kind ~= 'launder' then return end
    Active[src] = nil
    if os.time() - a.started < Config.Laundry.time - 1 then
        GiveItem(src, 'bani_murdari', a.amount)
        return Notify(src, 'Ai plecat prea repede: banii ti-au ramas murdari.', 'error')
    end
    local clean = math.floor(a.amount * (1 - (a.cut or Config.Laundry.cut)))
    AddMoney(src, clean)
    Notify(src, ('Ai spalat %s%s si ai primit %s%s curati.'):format(FormatMoney(a.amount), Config.Currency, FormatMoney(clean), Config.Currency), 'success')
end)

AddEventHandler('playerDropped', function()
    local a = Active[source]
    if a and a.kind == 'launder' and Players[source] then
        Players[source].data.inv.bani_murdari = (Players[source].data.inv.bani_murdari or 0) + a.amount
    end
    Active[source] = nil
end)

-- ---------------- recompense pe cap ----------------
function BountyOf(src)
    local h = HeatOf and HeatOf(src) or 0
    if h < Config.Bounty.minHeat then return 0 end
    return h * Config.Bounty.perHeat
end
exports('BountyOf', BountyOf)
