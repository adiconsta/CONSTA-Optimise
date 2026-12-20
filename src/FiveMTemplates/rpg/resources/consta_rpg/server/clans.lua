-- ============================================================
--  0.7.0: clanuri (tag deasupra capului si in chat, chat de clan /c, rang-uri, puncte, clasament)
--  Se salveaza in KVP 'clans'; membrii sunt pe cont (acc:nume).
-- ============================================================
local Clans = {}
local Invites = {}       -- [src] = { clan, from, untilAt }
local RANKS = { lider = 3, ofiter = 2, membru = 1 }

do
    local ok, t = pcall(json.decode, GetResourceKvpString('clans') or '{}')
    Clans = ok and type(t) == 'table' and t or {}
end
local function save() SetResourceKvp('clans', json.encode(Clans)) end

local function keyOf(src) local p = Players[src] return p and p.lic end
local function clanOf(src)
    local p = Players[src]
    local id = p and p.data.clan
    if id and Clans[id] and Clans[id].members[p.lic] then return Clans[id], id end
    return nil
end
local function rankOf(c, src) local m = c.members[keyOf(src)] return m and RANKS[m.rank] or 0 end
local function count(t) local n = 0 for _ in pairs(t) do n = n + 1 end return n end

--- tag-ul si culoarea pe jucator (le vad toti: deasupra capului + chat)
local function syncTag(src)
    local c = clanOf(src)
    Player(src).state:set('csClanTag', c and c.tag or false, true)
    Player(src).state:set('csClanColor', c and c.color or false, true)
end

local function onlineMembers(id)
    local list = {}
    for src, p in pairs(Players) do if p.data.clan == id and Clans[id] and Clans[id].members[p.lic] then list[#list + 1] = src end end
    return list
end

local function tell(id, msg)
    for _, s in ipairs(onlineMembers(id)) do Notify(s, msg, 'info') end
end

function AddClanPoints(src, n)
    local c = clanOf(src)
    if not c or not n or n <= 0 then return end
    c.points = (c.points or 0) + n
    local m = c.members[keyOf(src)]
    if m then m.points = (m.points or 0) + n end
    c.dirty = true
end

-- salvare rara (punctele vin des)
CreateThread(function()
    while true do
        Wait(30000)
        local any = false
        for _, c in pairs(Clans) do if c.dirty then c.dirty = nil any = true end end
        if any then save() end
    end
end)

--- datele pentru pagina "Clan" din meniul M
local function payload(src)
    local c, id = clanOf(src)
    local top = {}
    for cid, x in pairs(Clans) do top[#top + 1] = { id = cid, name = x.name, tag = x.tag, color = x.color, points = x.points or 0, members = count(x.members) } end
    table.sort(top, function(a, b) return a.points > b.points end)
    local out = { top = { table.unpack(top, 1, math.min(10, #top)) }, cost = Config.Clans.createCost, colors = Config.Clans.colors, money = Players[src].data.money, invite = false }
    local inv = Invites[src]
    if inv and inv.untilAt > os.time() and Clans[inv.clan] then out.invite = { clan = Clans[inv.clan].name, tag = Clans[inv.clan].tag, from = inv.from } end
    if c then
        local members = {}
        local online = {}
        for _, s in ipairs(onlineMembers(id)) do online[keyOf(s)] = s end
        for k, m in pairs(c.members) do members[#members + 1] = { key = k, name = m.name, rank = m.rank, points = m.points or 0, online = online[k] ~= nil, id = online[k] } end
        table.sort(members, function(a, b) return (RANKS[a.rank] or 0) > (RANKS[b.rank] or 0) or ((RANKS[a.rank] or 0) == (RANKS[b.rank] or 0) and a.points > b.points) end)
        local pos = 0
        for i, t in ipairs(top) do if t.id == id then pos = i end end
        out.clan = { id = id, name = c.name, tag = c.tag, color = c.color, points = c.points or 0, members = members, max = Config.Clans.maxMembers, myRank = c.members[keyOf(src)].rank, pos = pos, motd = c.motd or '' }
    end
    return out
end

local function refresh(src) TriggerClientEvent('consta:clanData', src, payload(src)) end
RegisterNetEvent('consta:clanInfo', function() if Players[source] then refresh(source) end end)

RegisterNetEvent('consta:clanCreate', function(name, tag, color)
    local src = source
    local p = Players[src]
    if not p or clanOf(src) then return end
    name = tostring(name or ''):gsub('[^%w %-_]', ''):sub(1, 20)
    tag = tostring(tag or ''):upper():gsub('[^A-Z0-9]', ''):sub(1, 4)
    if #name < 3 or #tag < 2 then return Notify(src, 'Numele: 3-20 caractere. Tag-ul: 2-4 litere sau cifre.', 'error') end
    for _, c in pairs(Clans) do
        if c.tag == tag then return Notify(src, 'Tag-ul ' .. tag .. ' e deja folosit.', 'error') end
        if c.name:lower() == name:lower() then return Notify(src, 'Numele e deja folosit.', 'error') end
    end
    local okColor = false
    for _, c in ipairs(Config.Clans.colors) do if c == color then okColor = true end end
    if not okColor then color = Config.Clans.colors[1] end
    if not RemoveMoney(src, Config.Clans.createCost) then return Notify(src, 'Nu ai destui bani la tine.', 'error') end
    local id = tag:lower() .. tostring(os.time()):sub(-5)
    Clans[id] = { name = name, tag = tag, color = color, owner = p.lic, created = os.time(), points = 0, members = { [p.lic] = { name = p.name, rank = 'lider', points = 0 } } }
    p.data.clan = id
    save()
    SavePlayer(src)
    syncTag(src)
    refresh(src)
    Announce(('S-a infiintat clanul [%s] %s, condus de %s!'):format(tag, name, p.name))
end)

RegisterNetEvent('consta:clanInvite', function(target)
    local src = source
    target = tonumber(target)
    local c, id = clanOf(src)
    if not c or rankOf(c, src) < 2 or not target or not Players[target] then return end
    if clanOf(target) then return Notify(src, Players[target].name .. ' e deja intr-un clan.', 'error') end
    if count(c.members) >= Config.Clans.maxMembers then return Notify(src, 'Clanul e plin.', 'error') end
    Invites[target] = { clan = id, from = Players[src].name, untilAt = os.time() + 120 }
    TriggerClientEvent('consta:clanInvited', target, { clan = c.name, tag = c.tag, from = Players[src].name })
    Notify(src, 'Invitatie trimisa lui ' .. Players[target].name .. '.', 'success')
end)

RegisterNetEvent('consta:clanAccept', function(yes)
    local src = source
    local inv = Invites[src]
    Invites[src] = nil
    local p = Players[src]
    if not p or not inv or inv.untilAt < os.time() or clanOf(src) then return end
    local c = Clans[inv.clan]
    if not c then return end
    if not yes then return end
    if count(c.members) >= Config.Clans.maxMembers then return Notify(src, 'Clanul s-a umplut.', 'error') end
    c.members[p.lic] = { name = p.name, rank = 'membru', points = 0 }
    p.data.clan = inv.clan
    save()
    SavePlayer(src)
    syncTag(src)
    tell(inv.clan, ('%s a intrat in clan!'):format(p.name))
    refresh(src)
end)

RegisterNetEvent('consta:clanAction', function(act, key, value)
    local src = source
    local c, id = clanOf(src)
    if not c then return end
    local my = rankOf(c, src)
    local m = key and c.members[key]
    if act == 'leave' then
        if c.owner == keyOf(src) then return Notify(src, 'Esti liderul: da conducerea altcuiva sau desfiinteaza clanul.', 'error') end
        c.members[keyOf(src)] = nil
        Players[src].data.clan = false
        save() SavePlayer(src) syncTag(src) refresh(src)
        return tell(id, Players[src].name .. ' a parasit clanul.')
    elseif act == 'disband' then
        if c.owner ~= keyOf(src) then return end
        local members = onlineMembers(id)
        Clans[id] = nil
        save()
        for _, s in ipairs(members) do Players[s].data.clan = false SavePlayer(s) syncTag(s) refresh(s) end
        return Announce(('Clanul [%s] %s a fost desfiintat.'):format(c.tag, c.name))
    elseif act == 'kick' and m and key ~= keyOf(src) then
        if my < 2 or (RANKS[m.rank] or 0) >= my then return Notify(src, 'Nu poti da afara pe cineva cu rang egal sau mai mare.', 'error') end
        c.members[key] = nil
        for s, p in pairs(Players) do if p.lic == key then p.data.clan = false SavePlayer(s) syncTag(s) Notify(s, 'Ai fost scos din clan.', 'error') end end
        save()
        tell(id, m.name .. ' a fost scos din clan.')
    elseif act == 'promote' and m and my == 3 and key ~= keyOf(src) then
        m.rank = m.rank == 'membru' and 'ofiter' or 'membru'
        save()
        tell(id, ('%s este acum %s.'):format(m.name, m.rank))
    elseif act == 'lead' and m and my == 3 and key ~= keyOf(src) then
        c.members[keyOf(src)].rank = 'ofiter'
        m.rank = 'lider'
        c.owner = key
        save()
        tell(id, m.name .. ' e noul lider al clanului.')
    elseif act == 'motd' and my >= 2 then
        c.motd = tostring(value or ''):sub(1, 120)
        save()
    end
    for _, s in ipairs(onlineMembers(id)) do refresh(s) end
end)

-- /c <mesaj> = chat de clan
RegisterCommand('c', function(src, args)
    local c, id = clanOf(src)
    if not c then return Notify(src, 'Nu esti intr-un clan. Meniul M › Clan.', 'error') end
    local msg = table.concat(args, ' '):sub(1, 200)
    if msg == '' then return end
    for _, s in ipairs(onlineMembers(id)) do
        TriggerClientEvent('chat:addMessage', s, { color = { 185, 140, 255 }, args = { '[' .. c.tag .. '] ' .. Players[src].name, msg } })
    end
end, false)

AddEventHandler('consta:playerReady', function(src)
    syncTag(src)
    local c = clanOf(src)
    if c and c.motd and c.motd ~= '' then SetTimeout(7000, function() Notify(src, ('[%s] %s'):format(c.tag, c.motd), 'info') end) end
    -- numele de pe cont se actualizeaza in clan
    if c then c.members[keyOf(src)].name = Players[src].name end
end)
AddEventHandler('playerDropped', function() Invites[source] = nil end)
