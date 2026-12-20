-- ============================================================
--  Datele jucatorilor (nivel, XP, bani, masini) + rang-urile de staff
--  Se salveaza in KVP-ul serverului (fara baza de date), pe licenta Rockstar.
-- ============================================================
Players = {}            -- [src] = { lic, name, data }
local Ranks = {}        -- [licenta] = 'owner' | 'admin' | 'moderator' | 'helper'
local RankOrder = { helper = 1, moderator = 2, admin = 3, owner = 4 }

function RockstarLicense(src)
    for _, id in ipairs(GetPlayerIdentifiers(src)) do
        if id:sub(1, 8) == 'license:' then return id end
    end
    return nil
end

--- 0.6.0: datele sunt pe cont (login), nu pe licenta; fara login nu se incarca nimic
local function licenseOf(src)
    local acc = Player(src).state.csAccount
    if acc then return 'acc:' .. acc end
    return nil
end

local function defaultData()
    return {
        level = 1, xp = 0, money = Config.StartMoney, bank = 0,
        storage = {},
        plates = {},
        houses = {},              -- [id] = true
        spawnHouse = false,       -- apari la usa casei tale
        clan = false,             -- id-ul clanului              -- [model] = textul de pe numar             -- portbagaj / torpedou: ['trunk:model'] = { inv = {}, weapons = {} }
        vehicles = { 'blista' },
        daily = { last = '', streak = 0 },
        stats = { missions = 0, races = 0, drops = 0 },
        records = {},
        inv = {},                 -- [item] = bucati
        bp = { season = Config.Battlepass.season, xp = 0, claimed = {} },
        look = false,             -- aspectul personajului (false = nu l-a facut inca)
        title = '',
        tune = {},                -- [model] = tuning-ul salvat
        weapons = {},             -- armele: { id, w, r }
        equipped = {},            -- id-urile armelor echipate
        nextWid = 0,
        hotbar = {},              -- bara rapida: ['1'..'5'] = 'i:item' sau 'w:id'
        jobStats = {},            -- [job] = opriri facute
        boostUntil = 0,           -- booster XP x2 activ pana la (os.time)
        created = os.time(),
    }
end

local function loadRanks()
    local raw = GetResourceKvpString('ranks')
    local ok, t = pcall(json.decode, raw or '{}')
    Ranks = (ok and type(t) == 'table') and t or {}
end
loadRanks()

local function saveRanks() SetResourceKvp('ranks', json.encode(Ranks)) end

local function hasOwner()
    for _, r in pairs(Ranks) do if r == 'owner' then return true end end
    return false
end

--- ocupat cu ceva (misiune, cursa, job, arena, raid)? intoarce numele activitatii sau nil
function IsBusy(src)
    return (ActivityOf and ActivityOf(src)) or (JobOf and JobOf(src)) or (ArenaOf and ArenaOf(src)) or (RaidOf and RaidOf(src)) or nil
end

function Notify(src, msg, kind)
    TriggerClientEvent('consta:notify', src, msg, kind or 'info')
end

function Announce(msg)
    TriggerClientEvent('chat:addMessage', -1, { color = { 61, 214, 245 }, multiline = true, args = { 'CONSTA', msg } })
end

-- ---------------- rang-uri ----------------
function GetRank(src)
    local p = Players[src]
    local lic = p and p.lic or licenseOf(src)
    if lic and Ranks[lic] then return Ranks[lic] end
    if IsPlayerAceAllowed(src, 'consta.admin') then return 'admin' end
    return nil
end

function HasRank(src, need)
    if src == 0 then return true end -- consola serverului (si aplicatia) are toate drepturile
    local r = GetRank(src)
    return r ~= nil and RankOrder[r] ~= nil and RankOrder[r] >= (RankOrder[need] or 99)
end

local function syncRank(src)
    Player(src).state:set('csRank', GetRank(src) or false, true)
end

--- schimba rangul unui jucator online; rank = nil scoate rangul
function SetRankFor(target, rank)
    local p = Players[target]
    if not p then return false end
    if rank ~= nil and not RankOrder[rank] then return false end
    Ranks[p.lic] = rank
    saveRanks()
    syncRank(target)
    TriggerClientEvent('consta:data', target, PublicData(target))
    return true
end

function RankLevel(r) return RankOrder[r] or 0 end

-- ---------------- incarcare / salvare ----------------
function LoadPlayer(src)
    local lic = licenseOf(src)
    if not lic then return nil end
    local raw = GetResourceKvpString('p:' .. lic)
    -- progresul de dinainte de conturi (pe licenta) trece pe primul cont facut de pe licenta asta
    if not raw then
        local rl = RockstarLicense(src)
        local old = rl and GetResourceKvpString('p:' .. rl)
        if old and not GetResourceKvpString('migrated:' .. rl) then
            raw = old
            SetResourceKvp('migrated:' .. rl, lic)
        end
    end
    local ok, d = pcall(json.decode, raw or '')
    if not ok or type(d) ~= 'table' then d = defaultData() end
    local fresh = d.created == nil
    for k, v in pairs(defaultData()) do
        if d[k] == nil then d[k] = v end
    end
    if fresh then for item, n in pairs(Config.StartItems) do d.inv[item] = n end end
    -- sezon nou de battlepass: XP-ul de sezon o ia de la zero
    if type(d.bp) ~= 'table' or d.bp.season ~= Config.Battlepass.season then
        d.bp = { season = Config.Battlepass.season, xp = 0, claimed = {} }
    end
    Players[src] = { lic = lic, name = GetPlayerName(src) or ('#' .. src), data = d }

    -- contul de owner din server.cfg (consta_owner_user) are mereu owner
    local ownerUser = GetConvar('consta_owner_user', '')
    if ownerUser ~= '' and lic == 'acc:' .. ownerUser:lower() and Ranks[lic] ~= 'owner' then
        Ranks[lic] = 'owner'
        saveRanks()
    end
    -- rangul de pe licenta (dinainte de conturi) trece pe cont
    local rl = RockstarLicense(src)
    if rl and Ranks[rl] and not Ranks[lic] then Ranks[lic] = Ranks[rl] saveRanks() end
    -- fara cont de owner setat: primul jucator care intra pe server devine owner
    if ownerUser == '' and not hasOwner() then
        Ranks[lic] = 'owner'
        saveRanks()
        print(('[CONSTA] %s este owner-ul serverului (primul jucator intrat).'):format(Players[src].name))
        SetTimeout(4000, function()
            Notify(src, 'Esti owner-ul serverului: ai toate drepturile de staff. /adminduty, /tickete, /cadmin', 'success')
        end)
    end
    syncRank(src)
    return Players[src]
end

function SavePlayer(src)
    local p = Players[src]
    if p then SetResourceKvp('p:' .. p.lic, json.encode(p.data)) end
end

function PublicData(src)
    local p = Players[src]
    if not p then return nil end
    local d = p.data
    local claimed = {}
    for _, t in ipairs(d.bp.claimed or {}) do claimed[tostring(t)] = true end
    return {
        name = p.name, level = d.level, xp = d.xp, need = XpFor(d.level), money = d.money, bank = d.bank or 0,
        vehicles = d.vehicles, rank = GetRank(src), records = d.records, serverName = Config.ServerName,
        inv = d.inv, title = d.title, stats = d.stats, look = d.look,
        boost = math.max(0, (d.boostUntil or 0) - os.time()),
        bp = { xp = d.bp.xp, tier = BpTier(d.bp.xp), claimed = claimed },
        streak = d.daily.streak, dailyReady = d.daily.last ~= os.date('%Y-%m-%d'),
        weapons = d.weapons, equipped = d.equipped, jobStats = d.jobStats, hotbar = d.hotbar or {}, plates = d.plates or {}, houses = d.houses or {}, spawnHouse = d.spawnHouse or false, phone = d.phone or {},
        playtime = d.playtime or 0, playToday = (d.playDay and d.playDay.date == os.date('%Y-%m-%d')) and d.playDay.secs or 0,
        session = p.joinedAt and (os.time() - p.joinedAt) or 0, created = d.created, account = Player(src).state.csAccount,
        bag = d.bag or false, settings = d.settings or {}, clanTag = Player(src).state.csClanTag or false, heat = HeatOf and HeatOf(src) or 0,
    }
end

function SendData(src)
    TriggerClientEvent('consta:data', src, PublicData(src))
end

-- ---------------- bani si XP ----------------
function AddMoney(src, amount)
    local p = Players[src]
    if not p then return false end
    p.data.money = math.max(0, math.floor(p.data.money + amount))
    SavePlayer(src)
    SendData(src)
    return true
end

function RemoveMoney(src, amount)
    local p = Players[src]
    if not p or p.data.money < amount then return false end
    p.data.money = math.floor(p.data.money - amount)
    SavePlayer(src)
    SendData(src)
    return true
end

function AddXP(src, amount, reason)
    local p = Players[src]
    if not p or amount <= 0 then return end
    local d = p.data
    if (d.boostUntil or 0) > os.time() then amount = amount * 2 end
    if XpBonusOf then amount = amount * XpBonusOf(src) end
    amount = math.floor(amount)
    d.xp = d.xp + amount
    -- acelasi XP intra si in battlepass
    local before = BpTier(d.bp.xp)
    d.bp.xp = d.bp.xp + amount
    local after = BpTier(d.bp.xp)
    if after > before then
        TriggerClientEvent('consta:notify', src, ('Battlepass: ai ajuns la treapta %d! Ia-ti recompensa din meniul M.'):format(after), 'gold')
    end
    TriggerClientEvent('consta:xp', src, amount, reason or '')
    while d.level < Config.MaxLevel and d.xp >= XpFor(d.level) do
        d.xp = d.xp - XpFor(d.level)
        d.level = d.level + 1
        local bonus = d.level * Config.LevelBonus
        d.money = d.money + bonus
        TriggerClientEvent('consta:levelup', src, { level = d.level, unlocks = UnlocksAt(d.level), bonus = bonus, name = p.name })
        Announce(('%s a ajuns la nivelul %d'):format(p.name, d.level))
        if Config.CrateDrops and d.level % Config.CrateDrops.levelEvery == 0 then
            d.inv.cutie_legendara = (d.inv.cutie_legendara or 0) + 1
            Notify(src, ('Nivelul %d: ai primit o Cutie legendara! O deschizi din Y › Cutii.'):format(d.level), 'gold')
        end
    end
    SavePlayer(src)
    SendData(src)
end

function SetLevel(src, level)
    local p = Players[src]
    if not p then return false end
    p.data.level = math.max(1, math.min(Config.MaxLevel, math.floor(level)))
    p.data.xp = 0
    SavePlayer(src)
    SendData(src)
    return true
end

function ResetPlayer(src)
    local p = Players[src]
    if not p then return false end
    p.data = defaultData()
    SavePlayer(src)
    SendData(src)
    return true
end

exports('GetRank', GetRank)
exports('HasRank', HasRank)
exports('RankLevel', RankLevel)
exports('SetRankFor', SetRankFor)
exports('AddXP', AddXP)
exports('AddMoney', AddMoney)
exports('SetLevel', SetLevel)
exports('ResetPlayer', ResetPlayer)
exports('PublicData', PublicData)

-- ---------------- evenimente ----------------
--- dupa login (server/auth.lua) sau la reconectarea resursei
function PlayerLoggedIn(src)
    if not Players[src] then LoadPlayer(src) end
    if not Players[src] then return false end
    EnsureStarterWeapon(src)
    SendData(src)
    TriggerEvent('consta:playerReady', src)
    if Players[src].data.daily.last ~= os.date('%Y-%m-%d') then
        SetTimeout(9000, function() Notify(src, 'Recompensa zilnica e gata: scrie /zilnic', 'gold') end)
    end
    return true
end

RegisterNetEvent('consta:ready', function(hint)
    local src = source
    -- fara cont logat: ecranul de login (hint = ultimul cont tinut minte pe calculatorul jucatorului)
    if not Player(src).state.csAccount then return TriggerClientEvent('consta:auth', src, AuthInfo and AuthInfo(src, hint) or {}) end
    if Players[src] then return SendData(src) end
    PlayerLoggedIn(src)
end)

AddEventHandler('playerDropped', function()
    local src = source
    if CraftRefund then CraftRefund(src) end
    local p = Players[src]
    if p and GetPlayerRoutingBucket(src) == 0 then
        local ped = GetPlayerPed(src)
        if ped ~= 0 and GetEntityHealth(ped) > 0 then
            local c = GetEntityCoords(ped)
            p.data.lastPos = { x = c.x, y = c.y, z = c.z, h = GetEntityHeading(ped) }
        end
    end
    SavePlayer(src)
    Players[src] = nil
end)

-- resursa repornita cu jucatori pe server
AddEventHandler('onResourceStart', function(res)
    if res ~= GetCurrentResourceName() then return end
    for _, id in ipairs(GetPlayers()) do if Player(tonumber(id)).state.csAccount then LoadPlayer(tonumber(id)) end end
end)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    for src in pairs(Players) do SavePlayer(src) end
end)

-- salvare periodica + jucatori online pentru HUD
CreateThread(function()
    local n = 0
    while true do
        Wait(10000)
        GlobalState.cs_online = #GetPlayers()
        GlobalState.cs_slots = GetConvarInt('sv_maxclients', 10)
        n = n + 1
        if n % 12 == 0 then
            for src in pairs(Players) do SavePlayer(src) end
        end
    end
end)

-- ---------------- recompensa zilnica ----------------
RegisterCommand('zilnic', function(src)
    local p = Players[src]
    if not p then return end
    local today = os.date('%Y-%m-%d')
    local d = p.data.daily
    if d.last == today then return Notify(src, 'Ai luat deja recompensa de azi. Revino maine!', 'error') end
    local yesterday = os.date('%Y-%m-%d', os.time() - 86400)
    d.streak = (d.last == yesterday) and (d.streak + 1) or 1
    d.last = today
    local r = Config.Daily[((d.streak - 1) % #Config.Daily) + 1]
    p.data.money = p.data.money + r.money
    Notify(src, ('Recompensa zilnica (ziua %d): +%s%s'):format(d.streak, FormatMoney(r.money), Config.Currency), 'gold')
    if d.streak % 7 == 0 and Config.Items.cutie then
        p.data.inv.cutie = (p.data.inv.cutie or 0) + 1
        Notify(src, 'Ziua 7: ai primit o Cutie misterioasa!', 'gold')
    end
    AddXP(src, r.xp, 'Recompensa zilnica')
end, false)
