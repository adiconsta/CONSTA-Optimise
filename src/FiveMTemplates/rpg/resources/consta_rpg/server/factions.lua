-- ============================================================
--  0.11.0: factiuni: Politia LS + Brigada de Detectivi
--  Aplicari din joc (limita pe zi), grade, duty, catuse, escorta, perchezitie, amenzi, jail (max 30 min),
--  dispecerat (apelurile martorilor), MDT, probe la locul faptei + laborator (detectivi).
-- ============================================================
local F = {}             -- [fid] = { members = { [acc] = { name, rank } }, apps = { ... }, accepted = { date, n } }
local Calls = {}         -- apeluri recente (max 25)
local Evidence = {}      -- probe pe harta (detectivi)
local nextCall, nextEv = 0, 0

do
    local ok, t = pcall(json.decode, GetResourceKvpString('factions') or '{}')
    F = ok and type(t) == 'table' and t or {}
    for fid in pairs(Config.Factions) do F[fid] = F[fid] or { members = {}, apps = {}, accepted = { date = '', n = 0 } } end
end
local function save() SetResourceKvp('factions', json.encode(F)) end

local function accOf(src) return Player(src).state.csAccount end
local function count(t) local n = 0 for _ in pairs(t or {}) do n = n + 1 end return n end

function FactionOf(src)
    local acc = accOf(src)
    if not acc then return nil end
    for fid, f in pairs(F) do
        local m = f.members[acc]
        if m and Config.Factions[fid] then return fid, m.rank, m end
    end
    return nil
end

local function onDuty(src) return Player(src).state.csFDuty == true end
local function isOfficer(src) local fid = FactionOf(src) return fid ~= nil and onDuty(src), fid end

local function syncState(src)
    local fid, rank = FactionOf(src)
    local cfg = fid and Config.Factions[fid]
    Player(src).state:set('csFaction', fid and { id = fid, rank = rank, label = cfg.label, short = cfg.short, color = cfg.color, rankName = cfg.ranks[rank] } or false, true)
    if not fid then Player(src).state:set('csFDuty', false, true) end
end

local function officersOnDuty(fid)
    local list = {}
    for src in pairs(Players) do
        local f = FactionOf(src)
        if f and onDuty(src) and (not fid or f == fid) then list[#list + 1] = src end
    end
    return list
end
OfficersOnDuty = officersOnDuty

local function factionNotify(fid, msg, kind)
    for _, s in ipairs(officersOnDuty(fid)) do Notify(s, msg, kind or 'info') end
end

-- ---------------- cazier (pe cont) ----------------
local function addRecord(acc, entry)
    local ok, t = pcall(json.decode, GetResourceKvpString('record:' .. acc) or '[]')
    t = ok and t or {}
    table.insert(t, 1, entry)
    while #t > 40 do table.remove(t) end
    SetResourceKvp('record:' .. acc, json.encode(t))
end
local function getRecord(acc)
    local ok, t = pcall(json.decode, GetResourceKvpString('record:' .. acc) or '[]')
    return ok and t or {}
end

-- ---------------- pagina "Factiune" din meniul M ----------------
local function payload(src)
    local fid, rank = FactionOf(src)
    local out = { factions = {}, mine = false, duty = onDuty(src), level = Players[src] and Players[src].data.level or 1 }
    local today = os.date('%Y-%m-%d')
    for id, cfg in pairs(Config.Factions) do
        local f = F[id]
        local acc = f.accepted.date == today and f.accepted.n or 0
        local applied = false
        for _, a in ipairs(f.apps) do if a.acc == accOf(src) then applied = true end end
        out.factions[#out.factions + 1] = { id = id, label = cfg.label, short = cfg.short, color = cfg.color, members = count(f.members), max = cfg.maxMembers,
            today = acc, perDay = cfg.acceptPerDay, minLevel = cfg.minLevel, ranks = cfg.ranks, applied = applied, online = #officersOnDuty(id) }
    end
    table.sort(out.factions, function(a, b) return a.id > b.id end)
    if fid then
        local cfg = Config.Factions[fid]
        local f = F[fid]
        local members = {}
        local online = {}
        for s in pairs(Players) do if accOf(s) then online[accOf(s)] = s end end
        for acc, m in pairs(f.members) do members[#members + 1] = { acc = acc, name = m.name, rank = m.rank, rankName = cfg.ranks[m.rank], online = online[acc] ~= nil, duty = online[acc] and onDuty(online[acc]) or false } end
        table.sort(members, function(a, b) return a.rank > b.rank end)
        local leader = rank >= #cfg.ranks - 1 or HasRank(src, 'admin')
        out.mine = { id = fid, label = cfg.label, color = cfg.color, rank = rank, rankName = cfg.ranks[rank], ranks = cfg.ranks, members = members, leader = leader,
            apps = leader and f.apps or {}, calls = Calls, vehicles = cfg.vehicles, lab = cfg.lab and true or false }
    end
    return out
end
local function refresh(src) TriggerClientEvent('consta:factionData', src, payload(src)) end
RegisterNetEvent('consta:factionInfo', function() if Players[source] then refresh(source) end end)

-- ---------------- aplicari ----------------
RegisterNetEvent('consta:factionApply', function(fid, text, hours)
    local src = source
    local p = Players[src]
    local cfg = Config.Factions[fid]
    if not p or not cfg or FactionOf(src) then return end
    if p.data.level < cfg.minLevel then return Notify(src, ('Iti trebuie nivelul %d ca sa aplici.'):format(cfg.minLevel), 'error') end
    local f = F[fid]
    if count(f.members) >= cfg.maxMembers then return Notify(src, cfg.label .. ' e plina acum.', 'error') end
    for _, a in ipairs(f.apps) do if a.acc == accOf(src) then return Notify(src, 'Ai aplicat deja. Asteapta raspunsul.', 'error') end end
    if #f.apps >= 50 then return Notify(src, 'Sunt prea multe aplicari in asteptare. Incearca mai tarziu.', 'error') end
    f.apps[#f.apps + 1] = { acc = accOf(src), name = p.name, level = p.data.level, text = tostring(text or ''):sub(1, 400), hours = tostring(hours or ''):sub(1, 60), t = os.time(), playtime = p.data.playtime or 0 }
    save()
    Notify(src, 'Aplicarea a fost trimisa la ' .. cfg.label .. '. Primesti raspuns pe telefon.', 'success')
    for s in pairs(Players) do
        local sf, sr = FactionOf(s)
        if sf == fid and sr >= #cfg.ranks - 1 then Notify(s, 'Aplicare noua la ' .. cfg.label .. ': ' .. p.name .. ' (M › Factiune)', 'gold') end
    end
    refresh(src)
end)

local function canLead(src, fid)
    local f, r = FactionOf(src)
    return HasRank(src, 'admin') or (f == fid and r >= #Config.Factions[fid].ranks - 1)
end

local function pmAccount(acc, text)
    -- mesaj pe telefon (aplicatia Mesaje), ajunge si offline
    local ok, list = pcall(json.decode, GetResourceKvpString('pm:' .. acc) or '[]')
    list = ok and list or {}
    local m = { from = 'dispecerat', to = acc, text = text, t = os.time(), fname = 'Dispecerat' }
    list[#list + 1] = m
    SetResourceKvp('pm:' .. acc, json.encode(list))
    for s in pairs(Players) do if accOf(s) == acc then TriggerClientEvent('consta:phoneMsg', s, { from = m.from, to = acc, text = text, t = m.t, fname = m.fname, inc = true }) end end
end

RegisterNetEvent('consta:factionDecide', function(fid, acc, accept)
    local src = source
    local cfg = Config.Factions[fid]
    if not cfg or not canLead(src, fid) then return end
    local f = F[fid]
    local idx
    for i, a in ipairs(f.apps) do if a.acc == acc then idx = i end end
    if not idx then return end
    local app = table.remove(f.apps, idx)
    if accept then
        local today = os.date('%Y-%m-%d')
        if f.accepted.date ~= today then f.accepted = { date = today, n = 0 } end
        if f.accepted.n >= cfg.acceptPerDay and not HasRank(src, 'admin') then
            table.insert(f.apps, idx, app)
            return Notify(src, ('Limita pe azi: %d acceptari. Mai incearca maine.'):format(cfg.acceptPerDay), 'error')
        end
        for other, of in pairs(F) do if of.members[acc] then of.members[acc] = nil end end
        f.members[acc] = { name = app.name, rank = 1 }
        f.accepted.n = f.accepted.n + 1
        pmAccount(acc, ('Felicitari! Ai fost acceptat in %s ca %s. Mergi la sectie (GPS pe telefon) si intra la duty.'):format(cfg.label, cfg.ranks[1]))
    else
        pmAccount(acc, ('Aplicarea ta la %s a fost refuzata. Mai poti incerca peste cateva zile.'):format(cfg.label))
    end
    save()
    for s in pairs(Players) do if accOf(s) == acc then syncState(s) end end
    refresh(src)
end)

RegisterNetEvent('consta:factionMember', function(acc, act)
    local src = source
    local fid = FactionOf(src)
    if HasRank(src, 'admin') and not fid then
        for id, f in pairs(F) do if f.members[acc] then fid = id end end
    end
    if not fid or not canLead(src, fid) then return end
    local cfg = Config.Factions[fid]
    local m = F[fid].members[acc]
    if not m or acc == accOf(src) then return end
    if act == 'up' then m.rank = math.min(#cfg.ranks, m.rank + 1)
    elseif act == 'down' then m.rank = math.max(1, m.rank - 1)
    elseif act == 'kick' then F[fid].members[acc] = nil pmAccount(acc, 'Ai fost scos din ' .. cfg.label .. '.') end
    save()
    for s in pairs(Players) do if accOf(s) == acc then syncState(s) if act == 'kick' then Player(s).state:set('csFDuty', false, true) TriggerClientEvent('consta:factionDuty', s, false) end end end
    refresh(src)
end)

-- admin: pune pe cineva direct in factiune: /setfaction <id> <police|detectives|none> [grad]
RegisterCommand('setfaction', function(src, args)
    if src ~= 0 and not HasRank(src, 'admin') then return end
    local t, fid, rank = tonumber(args[1]), args[2], tonumber(args[3]) or 1
    if not t or not Players[t] or not accOf(t) then return Notify(src, 'Foloseste: /setfaction <id> <police|detectives|none> [grad]', 'error') end
    local acc = accOf(t)
    for _, f in pairs(F) do f.members[acc] = nil end
    if Config.Factions[fid] then F[fid].members[acc] = { name = Players[t].name, rank = math.max(1, math.min(#Config.Factions[fid].ranks, rank)) } end
    save()
    syncState(t)
    if src ~= 0 then Notify(src, 'Gata.', 'success') end
end, false)

-- ---------------- duty, vehicule, armurerie ----------------
local function nearStation(src, fid)
    return #(GetEntityCoords(GetPlayerPed(src)) - Config.Factions[fid].station) <= 4.0
end

RegisterNetEvent('consta:factionDuty', function()
    local src = source
    local fid = FactionOf(src)
    if not fid or not nearStation(src, fid) then return end
    local on = not onDuty(src)
    Player(src).state:set('csFDuty', on, true)
    TriggerClientEvent('consta:factionDuty', src, on)
    if GetResourceState('pma-voice') == 'started' then exports['pma-voice']:setPlayerRadio(src, on and 1 or 0) end
    factionNotify(fid, ('%s %s duty.'):format(Players[src].name, on and 'a intrat la' or 'a iesit de la'))
end)

RegisterNetEvent('consta:factionVehicle', function(model)
    local src = source
    local fid, rank = FactionOf(src)
    if not fid or not onDuty(src) then return end
    local cfg = Config.Factions[fid]
    if #(GetEntityCoords(GetPlayerPed(src)) - vector3(cfg.garage.x, cfg.garage.y, cfg.garage.z)) > 30.0 then return Notify(src, 'Mergi la garajul sectiei.', 'error') end
    for _, v in ipairs(cfg.vehicles) do
        if v.model == model then
            if rank < v.rank then return Notify(src, 'Gradul tau nu are acces la vehiculul asta.', 'error') end
            return TriggerClientEvent('consta:factionVehicle', src, model, cfg.garage, cfg.short)
        end
    end
end)

-- ---------------- actiuni pe jucatori ----------------
local function nearPlayer(a, b, d) return Players[b] and #(GetEntityCoords(GetPlayerPed(a)) - GetEntityCoords(GetPlayerPed(b))) <= (d or 3.0) end

RegisterNetEvent('consta:copAction', function(target, act, a1, a2)
    local src = source
    target = tonumber(target)
    if not isOfficer(src) or not target or target == src or not nearPlayer(src, target, act == 'jail' and 6.0 or 3.5) then return end
    local tp = Players[target]
    local st = Player(target).state
    if act == 'cuff' then
        local on = not st.csCuffed
        st:set('csCuffed', on, true)
        if not on then st:set('csEscortBy', false, true) end
        Notify(target, on and 'Ai fost incatusat.' or 'Ti-au fost scoase catusele.', on and 'error' or 'info')
    elseif act == 'escort' then
        if not st.csCuffed then return Notify(src, 'Pune-i intai catusele.', 'error') end
        st:set('csEscortBy', st.csEscortBy == src and false or src, true)
    elseif act == 'seat' then
        if not st.csCuffed then return Notify(src, 'Pune-i intai catusele.', 'error') end
        st:set('csEscortBy', false, true)
        TriggerClientEvent('consta:putInVehicle', target, tonumber(a1))
    elseif act == 'frisk' then
        local inv, weps = {}, {}
        for k, n in pairs(tp.data.inv) do if Config.Items[k] then inv[#inv + 1] = { id = k, label = Config.Items[k].label, n = n, icon = Config.Items[k].icon, img = Config.Items[k].img } end end
        for _, w in ipairs(tp.data.weapons) do weps[#weps + 1] = { id = w.id, label = Config.Weapons[w.w].label, r = w.r } end
        TriggerClientEvent('consta:friskResult', src, { target = target, name = tp.name, cash = tp.data.money, inv = inv, weapons = weps })
        Notify(target, 'Esti perchezitionat.', 'info')
    elseif act == 'seize' then
        if a1 == 'weapon' then
            local id = tonumber(a2)
            for i, w in ipairs(tp.data.weapons) do
                if w.id == id then
                    table.remove(tp.data.weapons, i)
                    for j = #tp.data.equipped, 1, -1 do if tp.data.equipped[j] == id then table.remove(tp.data.equipped, j) end end
                    break
                end
            end
            SavePlayer(target) SendData(target)
        elseif Config.Items[a1] then
            RemoveItem(target, a1, math.max(1, math.floor(tonumber(a2) or 1)))
        end
        Notify(target, 'Ti s-a confiscat un obiect.', 'error')
        addRecord(accOf(target), { kind = 'confiscare', text = tostring(a1), by = Players[src].name, t = os.time() })
    elseif act == 'fine' then
        local amount = math.max(50, math.min(50000, math.floor(tonumber(a1) or 0)))
        local reason = tostring(a2 or 'Amenda'):sub(1, 80)
        local d = tp.data
        local paid = math.min(amount, (d.bank or 0) + d.money)
        local fromBank = math.min(d.bank or 0, paid)
        d.bank = (d.bank or 0) - fromBank
        d.money = d.money - (paid - fromBank)
        SavePlayer(target) SendData(target)
        Notify(target, ('Ai primit amenda de %s%s: %s'):format(FormatMoney(amount), Config.Currency, reason), 'error')
        Notify(src, ('Amenda aplicata lui %s.'):format(tp.name), 'success')
        addRecord(accOf(target), { kind = 'amenda', text = reason, amount = amount, by = Players[src].name, t = os.time() })
    elseif act == 'jail' then
        if not st.csCuffed then return Notify(src, 'Pune-i intai catusele.', 'error') end
        local bounty = BountyOf and BountyOf(target) or 0
        JailPlayer(target, tonumber(a1) or 5, tostring(a2 or ''), Players[src].name)
        if bounty > 0 then
            AddMoney(src, bounty)
            if Players[target] then Players[target].data.heat = { v = 0, t = os.time() } end
            Notify(src, ('Recompensa pe cap: +%s%s!'):format(FormatMoney(bounty), Config.Currency), 'gold')
            if NewsPost then NewsPost(('%s, unul dintre cei mai cautati din oras, a fost arestat de %s.'):format(tp.name, Players[src].name)) end
        end
    end
end)

-- ---------------- jail ----------------
function JailPlayer(target, minutes, reason, by)
    local p = Players[target]
    if not p then return end
    minutes = math.max(1, math.min(Config.Jail.maxMinutes, math.floor(minutes)))
    p.data.jail = { untilAt = os.time() + minutes * 60, reason = reason ~= '' and reason or 'fara motiv', by = by }
    Player(target).state:set('csCuffed', false, true)
    Player(target).state:set('csEscortBy', false, true)
    SavePlayer(target)
    TriggerClientEvent('consta:jail', target, p.data.jail.untilAt - os.time(), p.data.jail.reason)
    addRecord(accOf(target), { kind = 'jail', text = p.data.jail.reason, minutes = minutes, by = by, t = os.time() })
    Announce(('%s a fost trimis la inchisoare pentru %d minute.'):format(p.name, minutes))
end

RegisterCommand('jail', function(src, args)
    if src ~= 0 and not HasRank(src, 'admin') then return end
    local t = tonumber(args[1])
    if not t or not Players[t] then return Notify(src, 'Foloseste: /jail <id> <minute> <motiv>', 'error') end
    JailPlayer(t, tonumber(args[2]) or 5, table.concat(args, ' ', 3), src == 0 and 'Consola' or Players[src].name)
end, false)
RegisterCommand('unjail', function(src, args)
    if src ~= 0 and not HasRank(src, 'admin') then return end
    local t = tonumber(args[1])
    if not t or not Players[t] then return end
    Players[t].data.jail = nil
    SavePlayer(t)
    TriggerClientEvent('consta:jailEnd', t, Config.Jail.release)
end, false)

local jobCd = {}
RegisterNetEvent('consta:jailWork', function()
    local src = source
    local p = Players[src]
    if not p or not p.data.jail or (jobCd[src] or 0) > os.time() then return end
    jobCd[src] = os.time() + 20
    p.data.jail.untilAt = p.data.jail.untilAt - Config.Jail.jobCut
    TriggerClientEvent('consta:jailTime', src, math.max(0, p.data.jail.untilAt - os.time()))
end)

CreateThread(function()
    while true do
        Wait(5000)
        local now = os.time()
        for src, p in pairs(Players) do
            if p.data.jail and p.data.jail.untilAt <= now then
                p.data.jail = nil
                SavePlayer(src)
                TriggerClientEvent('consta:jailEnd', src, Config.Jail.release)
            end
        end
    end
end)

-- ---------------- dispecerat (apelurile martorilor, panica) ----------------
local function pushCall(c)
    nextCall = nextCall + 1
    c.id = nextCall
    c.t = os.time()
    table.insert(Calls, 1, c)
    while #Calls > 25 do table.remove(Calls) end
    for _, s in ipairs(officersOnDuty()) do TriggerClientEvent('consta:dispatchCall', s, c) end
end

local KIND_TXT = { door = 'Usa sparta (efractie)', hostage = 'LUARE DE OSTATICI', store = 'Jaf la magazin', bank = 'JAF LA BANCA', drugs = 'Vanzare de droguri', rob = 'Jaf armat', smash = 'Masina sparta', lockpick = 'Furt de masina', carjack = 'Masina furata din trafic', shoot = 'Focuri de arma', kill = 'Om impuscat' }
AddEventHandler('consta:dispatch', function(d)
    local desc = d.masked and 'Persoana mascata' or (Players[d.src] and Players[d.src].name or 'Necunoscut')
    pushCall({ kind = d.kind, title = KIND_TXT[d.kind] or 'Incident', desc = desc, plate = d.plate, x = d.coords.x, y = d.coords.y, z = d.coords.z, suspect = d.src })
end)

RegisterNetEvent('consta:panic', function()
    local src = source
    if not isOfficer(src) then return end
    local c = GetEntityCoords(GetPlayerPed(src))
    pushCall({ kind = 'panic', title = 'PANICA: ofiter in pericol', desc = Players[src].name, x = c.x, y = c.y, z = c.z })
end)

-- radio de factiune: /r mesaj
RegisterCommand('r', function(src, args)
    local fid = FactionOf(src)
    if not fid then return Notify(src, 'Nu esti intr-o factiune.', 'error') end
    local msg = table.concat(args, ' '):sub(1, 200)
    if msg == '' then return end
    local cfg = Config.Factions[fid]
    for s in pairs(Players) do
        if FactionOf(s) == fid then TriggerClientEvent('chat:addMessage', s, { color = { 61, 139, 255 }, args = { '[' .. cfg.short .. ' RADIO] ' .. Players[src].name, msg } }) end
    end
end, false)

-- ---------------- MDT: cautare dupa nume sau placuta ----------------
RegisterNetEvent('consta:mdtSearch', function(q)
    local src = source
    if not FactionOf(src) then return end
    q = tostring(q or ''):upper():gsub('^%s+', ''):gsub('%s+$', '')
    local res = {}
    local ok, plates = pcall(json.decode, GetResourceKvpString('plates') or '{}')
    if ok and plates and plates[q] then
        local acc = plates[q].lic:gsub('^acc:', '')
        res[#res + 1] = { kind = 'Placuta', title = q, sub = 'Masina ' .. tostring(plates[q].model) .. ' · cont @' .. acc, record = getRecord(acc) }
    end
    for s, p in pairs(Players) do
        if p.name:upper():find(q, 1, true) or (accOf(s) or ''):upper() == q then
            local bounty = BountyOf and BountyOf(s) or 0
            res[#res + 1] = { kind = 'Persoana', title = p.name, sub = '@' .. (accOf(s) or '?') .. ' · ID ' .. s .. ' · caldura ' .. (HeatOf and HeatOf(s) or 0) .. (bounty > 0 and (' · RECOMPENSA ' .. FormatMoney(bounty) .. '$') or ''), record = getRecord(accOf(s) or '') }
        end
    end
    TriggerClientEvent('consta:mdtResult', src, res)
end)

-- ---------------- probe (detectivi) ----------------
RegisterNetEvent('consta:evidence', function(weaponHash)
    local src = source
    local p = Players[src]
    if not p or GetPlayerRoutingBucket(src) ~= 0 then return end
    local c = GetEntityCoords(GetPlayerPed(src))
    -- o singura proba la 20 m (nu umplem harta)
    for _, e in pairs(Evidence) do if #(e.pos - c) < 20.0 and os.time() - e.t < 600 then return end end
    local label, rar = 'Arma necunoscuta', 'Comun'
    for _, wid in ipairs(p.data.equipped or {}) do
        for _, w in ipairs(p.data.weapons) do
            if w.id == wid and GetHashKey(Config.Weapons[w.w].hash) == weaponHash then label, rar = Config.Weapons[w.w].label, w.r end
        end
    end
    nextEv = nextEv + 1
    Evidence[nextEv] = { id = nextEv, pos = c, t = os.time(), shooter = accOf(src), name = p.name, clan = Player(src).state.csClanTag or false, weapon = label, rar = rar }
    for _, s in ipairs(officersOnDuty('detectives')) do TriggerClientEvent('consta:evidenceAdd', s, { id = nextEv, x = c.x, y = c.y, z = c.z }) end
end)

RegisterNetEvent('consta:evidencePick', function(id)
    local src = source
    local fid = FactionOf(src)
    local e = Evidence[tonumber(id) or -1]
    if fid ~= 'detectives' or not onDuty(src) or not e then return end
    if #(GetEntityCoords(GetPlayerPed(src)) - e.pos) > 4.0 then return end
    Evidence[e.id] = nil
    local p = Players[src]
    p.data.evidence = p.data.evidence or {}
    table.insert(p.data.evidence, e)
    SavePlayer(src)
    for _, s in ipairs(officersOnDuty('detectives')) do TriggerClientEvent('consta:evidenceRemove', s, e.id) end
    Notify(src, 'Ai strans o proba (tuburi de cartus). Du-o la laborator.', 'success')
end)

RegisterNetEvent('consta:labAnalyze', function()
    local src = source
    local fid = FactionOf(src)
    local p = Players[src]
    local cfg = Config.Factions.detectives
    if fid ~= 'detectives' or not p or not cfg.lab or #(GetEntityCoords(GetPlayerPed(src)) - cfg.lab) > 4.0 then return end
    local list = p.data.evidence or {}
    if #list == 0 then return Notify(src, 'Nu ai probe de analizat.', 'error') end
    p.data.evidence = {}
    SavePlayer(src)
    local results = {}
    for _, e in ipairs(list) do
        -- arma rara = usor de identificat
        local chance = ({ Comun = 0.45, Rar = 0.6, Epic = 0.8, Legendar = 0.95 })[e.rar] or 0.5
        local who = math.random() < chance and (e.name .. ' (@' .. tostring(e.shooter) .. ')') or (e.clan and ('cineva din clanul [' .. e.clan .. ']') or 'neidentificat')
        results[#results + 1] = { weapon = e.weapon .. ' · ' .. e.rar, who = who, when = e.t }
    end
    TriggerClientEvent('consta:labResult', src, results)
end)

CreateThread(function()
    while true do
        Wait(60000)
        local now = os.time()
        for id, e in pairs(Evidence) do if now - e.t > 3600 then Evidence[id] = nil end end
    end
end)

AddEventHandler('consta:playerReady', function(src)
    syncState(src)
    Player(src).state:set('csFDuty', false, true)
    local p = Players[src]
    if p and p.data.jail and p.data.jail.untilAt > os.time() then
        SetTimeout(4000, function() TriggerClientEvent('consta:jail', src, p.data.jail.untilAt - os.time(), p.data.jail.reason) end)
    end
    -- probele de pe harta pentru detectivi (se trimit cand intra la duty)
end)

RegisterNetEvent('consta:evidenceSync', function()
    local src = source
    if FactionOf(src) ~= 'detectives' then return end
    for _, e in pairs(Evidence) do TriggerClientEvent('consta:evidenceAdd', src, { id = e.id, x = e.pos.x, y = e.pos.y, z = e.pos.z }) end
end)
