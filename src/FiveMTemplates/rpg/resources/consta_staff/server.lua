-- ============================================================
--  CONSTA Staff (server)
--  Rang-uri (din consta_rpg): helper < moderator < admin < owner
--    helper:    tickete, /tp, /bring, /goback
--    moderator: + noclip, freecam, invizibil, god, /freeze, /kick
--    admin:     + /cadmin (XP, bani, nivel, evenimente), /announce
--  Uneltele merg doar la duty (/adminduty). Tot ce face staff-ul se scrie in jurnal.
-- ============================================================
local RPG = exports.consta_rpg
local Duty = {}
local Tickets = {}
local NextId = 1000
local Back = {} -- [src] = pozitia dinainte de teleport

local function rank(src) return RPG:GetRank(src) end
local function has(src, need) return src == 0 or RPG:HasRank(src, need) end
local function notify(src, msg, kind) TriggerClientEvent('consta:notify', src, msg, kind or 'info') end
local function name(src) return GetPlayerName(src) or ('#' .. tostring(src)) end

local function log(src, action)
    local line = ('%s [%s] %s: %s'):format(os.date('%Y-%m-%d %H:%M:%S'), rank(src) or '-', name(src), action)
    print('[CONSTA staff] ' .. line)
    local raw = GetResourceKvpString('stafflog') or ''
    raw = raw .. line .. '\n'
    if #raw > 60000 then raw = raw:sub(-50000) end
    SetResourceKvp('stafflog', raw)
end

local function licenseOf(src)
    for _, id in ipairs(GetPlayerIdentifiers(src)) do
        if id:sub(1, 8) == 'license:' then return id end
    end
    return 'src:' .. src
end

-- ---------------- tickete: salvate in KVP ----------------
do
    local ok, t = pcall(json.decode, GetResourceKvpString('tickets') or '[]')
    if ok and type(t) == 'table' then Tickets = t end
    for _, t2 in ipairs(Tickets) do if t2.id >= NextId then NextId = t2.id + 1 end end
end

local function saveTickets()
    -- pastram ultimele 200
    while #Tickets > 200 do table.remove(Tickets, 1) end
    SetResourceKvp('tickets', json.encode(Tickets))
end

local function findTicket(id)
    id = tonumber(id)
    for _, t in ipairs(Tickets) do if t.id == id then return t end end
    return nil
end

local function onlineByLicense(lic)
    for _, s in ipairs(GetPlayers()) do
        local src = tonumber(s)
        if licenseOf(src) == lic then return src end
    end
    return nil
end

local function staffOnline()
    local out = {}
    for _, s in ipairs(GetPlayers()) do
        local src = tonumber(s)
        if has(src, 'helper') then out[#out + 1] = src end
    end
    return out
end

local function openCount()
    local n = 0
    for _, t in ipairs(Tickets) do if t.status ~= 'closed' then n = n + 1 end end
    GlobalState.cs_openTickets = n
    return n
end

local function sendList(src)
    local out = {}
    for i = #Tickets, 1, -1 do
        local t = Tickets[i]
        local who = onlineByLicense(t.lic)
        out[#out + 1] = {
            id = t.id, cat = t.cat, text = t.text, player = t.player, created = t.created, status = t.status,
            taker = t.taker, messages = t.messages, online = who ~= nil, pid = who,
        }
        if #out >= 60 then break end
    end
    TriggerClientEvent('consta_staff:tickets', src, out, rank(src), name(src))
end

local function createTicket(src, cat, text)
    text = tostring(text or ''):sub(1, 400)
    if #text < 3 then return notify(src, 'Scrie problema ta: /ticket <text>', 'error') end
    local t = {
        id = NextId, cat = cat or 'Intrebare', text = text, player = name(src), lic = licenseOf(src),
        created = os.time(), status = 'open', taker = nil, messages = {},
    }
    NextId = NextId + 1
    table.insert(Tickets, t)
    saveTickets()
    openCount()
    notify(src, ('Ticketul #%d a fost trimis. Un membru staff te ajuta curand.'):format(t.id), 'success')
    for _, s in ipairs(staffOnline()) do
        TriggerClientEvent('consta_staff:newTicket', s, { id = t.id, player = t.player, cat = t.cat, text = t.text })
    end
end

-- folosit de legatura cu EasyAdmin: un /report devine ticket
function CreateTicketFrom(src, cat, text, eaId)
    if not src or not GetPlayerName(src) then return end
    createTicket(src, cat, text)
    if eaId and Tickets[#Tickets] then Tickets[#Tickets].ea = eaId saveTickets() end
end

RegisterCommand('ticket', function(src, args)
    if src == 0 then return end
    if #args == 0 then TriggerClientEvent('consta_staff:ticketForm', src) return end
    createTicket(src, 'Intrebare', table.concat(args, ' '))
end, false)

RegisterNetEvent('consta_staff:create', function(cat, text)
    local cats = { Bug = true, Intrebare = true, ['Raport jucator'] = true }
    createTicket(source, cats[cat] and cat or 'Intrebare', text)
end)

-- ---------------- duty ----------------
local function setDuty(src, on)
    Duty[src] = on or nil
    Player(src).state:set('csDuty', on and true or false, true)
    Player(src).state:set('csStaffName', name(src), true)
    TriggerClientEvent('consta_staff:duty', src, on, rank(src))
    TriggerClientEvent('chat:addMessage', -1, { color = { 139, 124, 255 }, args = { 'STAFF', ('%s %s'):format(name(src), on and 'a intrat la datorie' or 'a iesit de la datorie') } })
    log(src, on and 'adminduty ON' or 'adminduty OFF')
    if on then openCount() end
end

RegisterCommand('adminduty', function(src)
    if src == 0 then return end
    if not has(src, 'helper') then return notify(src, 'Nu esti in staff.', 'error') end
    setDuty(src, not Duty[src])
end, false)

AddEventHandler('playerDropped', function()
    Duty[source] = nil
    Back[source] = nil
end)

local function onDuty(src, need)
    if src == 0 then return true end
    if not has(src, need or 'helper') then notify(src, 'Nu ai rangul necesar.', 'error') return false end
    if not Duty[src] then notify(src, 'Intra intai la datorie: /adminduty', 'error') return false end
    return true
end

-- ---------------- teleport ----------------
local function coordsOf(src)
    local ped = GetPlayerPed(src)
    if not ped or ped == 0 then return nil end
    return GetEntityCoords(ped)
end

local function teleport(who, to)
    local c = coordsOf(who)
    if c then Back[who] = { x = c.x, y = c.y, z = c.z } end
    TriggerClientEvent('consta_staff:teleport', who, { x = to.x, y = to.y, z = to.z })
end

local function tpTo(src, target)
    local c = target and coordsOf(target)
    if not c then return notify(src, 'Jucatorul nu e online.', 'error') end
    teleport(src, c)
    log(src, 'tp la ' .. name(target))
end

local function bring(src, target)
    local c = coordsOf(src)
    if not target or not c or not coordsOf(target) then return notify(src, 'Jucatorul nu e online.', 'error') end
    teleport(target, c)
    notify(target, 'Ai fost adus de staff: ' .. name(src), 'info')
    log(src, 'bring ' .. name(target))
end

RegisterCommand('tp', function(src, args) if onDuty(src, 'helper') then tpTo(src, tonumber(args[1])) end end, false)
RegisterCommand('bring', function(src, args) if onDuty(src, 'helper') then bring(src, tonumber(args[1])) end end, false)
RegisterCommand('goback', function(src)
    if not onDuty(src, 'helper') then return end
    local b = Back[src]
    if not b then return notify(src, 'Nu ai unde sa te intorci.', 'error') end
    Back[src] = nil
    TriggerClientEvent('consta_staff:teleport', src, b)
end, false)

RegisterCommand('freeze', function(src, args)
    if not onDuty(src, 'moderator') then return end
    local t = tonumber(args[1])
    if not t or not coordsOf(t) then return notify(src, 'Jucatorul nu e online.', 'error') end
    TriggerClientEvent('consta_staff:freeze', t)
    log(src, 'freeze ' .. name(t))
end, false)

RegisterCommand('kick', function(src, args)
    if not onDuty(src, 'moderator') then return end
    local t = tonumber(args[1])
    if not t or not coordsOf(t) then return notify(src, 'Jucatorul nu e online.', 'error') end
    if RPG:RankLevel(rank(t)) >= RPG:RankLevel(rank(src)) and src ~= 0 then return notify(src, 'Nu poti da kick cuiva cu rang egal sau mai mare.', 'error') end
    table.remove(args, 1)
    local reason = #args > 0 and table.concat(args, ' ') or 'Kick de la staff'
    log(src, 'kick ' .. name(t) .. ': ' .. reason)
    DropPlayer(t, reason)
end, false)

RegisterCommand('announce', function(src, args)
    if not onDuty(src, 'admin') then return end
    local msg = table.concat(args, ' ')
    if #msg == 0 then return end
    TriggerClientEvent('consta_staff:announce', -1, msg)
    log(src, 'announce: ' .. msg)
end, false)

-- ---------------- vehicule, vreme, ora, vindecare ----------------
--  /car <model>   (admin)        masina oricare din joc, langa tine
--  /dv            (moderator)    sterge masina in care esti / cea mai apropiata
--  /fix           (moderator)    repara masina in care esti
--  /heal [id]     (moderator)    viata + armura
--  /tpm           (moderator)    teleport la waypoint (pe harta)
--  /weather <tip> (admin)        CLEAR, EXTRASUNNY, CLOUDS, RAIN, THUNDER, FOGGY, SNOW, XMAS, HALLOWEEN, reset
--  /time <ora>    (admin)        0-23 sau reset
RegisterCommand('car', function(src, args)
    if not onDuty(src, 'admin') then return end
    local model = (args[1] or ''):lower()
    if model == '' then return notify(src, 'Foloseste: /car <model> (ex: /car adder)', 'error') end
    TriggerClientEvent('consta_staff:spawnCar', src, model)
    log(src, 'car ' .. model)
end, false)

RegisterCommand('dv', function(src) if onDuty(src, 'moderator') then TriggerClientEvent('consta_staff:dv', src) end end, false)
RegisterCommand('fix', function(src) if onDuty(src, 'moderator') then TriggerClientEvent('consta:itemEffect', src, 'repair', 'Reparatie staff') end end, false)
RegisterCommand('tpm', function(src) if onDuty(src, 'moderator') then TriggerClientEvent('consta_staff:tpm', src) end end, false)

RegisterCommand('heal', function(src, args)
    if not onDuty(src, 'moderator') then return end
    local t = tonumber(args[1]) or src
    if not coordsOf(t) then return notify(src, 'Jucatorul nu e online.', 'error') end
    TriggerClientEvent('consta:itemEffect', t, 'heal', 'Vindecare')
    TriggerClientEvent('consta:itemEffect', t, 'armor', 'Armura')
    log(src, 'heal ' .. name(t))
end, false)

local WEATHERS = { CLEAR = true, EXTRASUNNY = true, CLOUDS = true, OVERCAST = true, RAIN = true, CLEARING = true, THUNDER = true, SMOG = true, FOGGY = true, SNOW = true, SNOWLIGHT = true, BLIZZARD = true, XMAS = true, HALLOWEEN = true }
RegisterCommand('weather', function(src, args)
    if not onDuty(src, 'admin') then return end
    local w = (args[1] or ''):upper()
    if w == 'RESET' then GlobalState.cs_weather = '' return notify(src, 'Vremea revine la normal.', 'success') end
    if not WEATHERS[w] then return notify(src, 'Vremi: CLEAR, EXTRASUNNY, CLOUDS, RAIN, THUNDER, FOGGY, SNOW, XMAS, HALLOWEEN sau reset', 'error') end
    GlobalState.cs_weather = w
    log(src, 'weather ' .. w)
    notify(src, 'Vremea: ' .. w, 'success')
end, false)

RegisterCommand('time', function(src, args)
    if not onDuty(src, 'admin') then return end
    local a = (args[1] or ''):lower()
    if a == 'reset' then GlobalState.cs_hour = -1 return notify(src, 'Ora revine la normal.', 'success') end
    local h = tonumber(a)
    if not h or h < 0 or h > 23 then return notify(src, 'Foloseste: /time <0-23> sau /time reset', 'error') end
    GlobalState.cs_hour = math.floor(h)
    log(src, 'time ' .. h)
    notify(src, ('Ora: %02d:00'):format(h), 'success')
end, false)

-- ---------------- tickete: actiunile staff-ului ----------------
RegisterNetEvent('consta_staff:list', function()
    local src = source
    if has(src, 'helper') then sendList(src) end
end)

RegisterNetEvent('consta_staff:action', function(act, id, text)
    local src = source
    if not has(src, 'helper') then return end
    local t = findTicket(id)
    if not t then return end
    local target = onlineByLicense(t.lic)
    if act == 'take' then
        t.status = 'taken'; t.taker = name(src)
        if target then notify(target, ('%s a preluat ticketul tau #%d.'):format(name(src), t.id), 'success') end
        log(src, 'a preluat ticketul #' .. t.id)
    elseif act == 'close' then
        t.status = 'closed'; t.taker = t.taker or name(src)
        if target then notify(target, ('Ticketul #%d a fost rezolvat. Multumim!'):format(t.id), 'success') end
        log(src, 'a inchis ticketul #' .. t.id)
    elseif act == 'reply' then
        text = tostring(text or ''):sub(1, 300)
        if #text == 0 then return end
        table.insert(t.messages, { from = name(src), staff = true, text = text, t = os.time() })
        if target then TriggerClientEvent('chat:addMessage', target, { color = { 139, 124, 255 }, args = { ('Staff · %s (#%d)'):format(name(src), t.id), text } }) end
    elseif act == 'tp' then
        if not onDuty(src, 'helper') then return end
        if t.status == 'open' then t.status = 'taken'; t.taker = name(src) end
        tpTo(src, target)
        TriggerClientEvent('consta_staff:activeTicket', src, { id = t.id, player = t.player, text = t.text })
    elseif act == 'bring' then
        if not onDuty(src, 'helper') then return end
        bring(src, target)
    end
    saveTickets()
    openCount()
    sendList(src)
end)

-- jucatorul raspunde in chat la ticketul lui: /r <text>
RegisterCommand('r', function(src, args)
    local lic = licenseOf(src)
    for i = #Tickets, 1, -1 do
        local t = Tickets[i]
        if t.lic == lic and t.status ~= 'closed' then
            local text = table.concat(args, ' '):sub(1, 300)
            if #text == 0 then return end
            table.insert(t.messages, { from = name(src), staff = false, text = text, t = os.time() })
            saveTickets()
            for _, s in ipairs(staffOnline()) do
                TriggerClientEvent('chat:addMessage', s, { color = { 139, 124, 255 }, args = { ('Ticket #%d · %s'):format(t.id, name(src)), text } })
            end
            return notify(src, 'Mesaj trimis la staff.', 'success')
        end
    end
    notify(src, 'Nu ai niciun ticket deschis. /ticket <problema>', 'error')
end, false)

-- ---------------- /cadmin: panoul de admin ----------------
RegisterNetEvent('consta_staff:players', function()
    local src = source
    if not has(src, 'admin') then return end
    local list = {}
    for _, s in ipairs(GetPlayers()) do
        local id = tonumber(s)
        local d = RPG:PublicData(id)
        list[#list + 1] = { id = id, name = name(id), level = d and d.level or 0, xp = d and d.xp or 0, money = d and d.money or 0, rank = rank(id) or '' }
    end
    TriggerClientEvent('consta_staff:players', src, list, RPG:ItemList())
end)

RegisterNetEvent('consta_staff:give', function(target, kind, id, amount)
    local src = source
    if not has(src, 'admin') then return end
    target = tonumber(target)
    if not target or not coordsOf(target) then return notify(src, 'Alege un jucator online.', 'error') end
    if kind == 'item' then
        local n = math.max(1, math.min(999, math.floor(tonumber(amount) or 1)))
        if RPG:GiveItem(target, id, n) then notify(src, ('Ai dat %dx %s lui %s.'):format(n, id, name(target)), 'success') log(src, ('giveitem %s %dx %s'):format(name(target), n, id)) end
    elseif kind == 'weapon' then
        local w = RPG:GiveWeaponLoot(target, id, amount)
        if w then notify(src, ('Ai dat %s (%s) lui %s.'):format(id, w.r, name(target)), 'success') log(src, ('giveweapon %s %s %s'):format(name(target), id, w.r)) end
    elseif kind == 'money' then
        local n = math.max(1, math.min(100000000, math.floor(tonumber(amount) or 0)))
        RPG:AddMoney(target, n)
        notify(src, ('Ai dat %s bani lui %s.'):format(fmtMoney and fmtMoney(n) or n, name(target)), 'success')
        log(src, ('givemoney %s %d'):format(name(target), n))
    elseif kind == 'vehicle' then
        if RPG:GiveVehicle(target, id) then notify(src, ('Ai dat masina %s lui %s.'):format(id, name(target)), 'success') log(src, ('givevehicle %s %s'):format(name(target), id))
        else notify(src, name(target) .. ' are deja masina asta.', 'error') end
    end
    TriggerClientEvent('consta_staff:given', src, kind, id, amount, name(target), target)
end)

RegisterNetEvent('consta_staff:admin', function(act, target, value)
    local src = source
    if not has(src, 'admin') then return end
    target = tonumber(target)
    if act == 'event' then
        if not RPG:StartLiveEvent() then return notify(src, 'Deja ruleaza un eveniment. /startevent stop il opreste.', 'error') end
        log(src, 'a pornit un eveniment')
        return notify(src, 'Eveniment pornit.', 'success')
    end
    if not target or not coordsOf(target) then return notify(src, 'Alege un jucator online.', 'error') end
    if act == 'xp' then RPG:AddXP(target, tonumber(value) or 1000, 'Admin')
    elseif act == 'money' then RPG:AddMoney(target, tonumber(value) or 10000)
    elseif act == 'level' then
        local d = RPG:PublicData(target)
        RPG:SetLevel(target, (tonumber(value) or ((d and d.level or 1) + 1)))
    elseif act == 'reset' then RPG:ResetPlayer(target)
    elseif act == 'tp' then tpTo(src, target)
    elseif act == 'bring' then bring(src, target)
    else return end
    log(src, ('cadmin %s %s %s'):format(act, name(target), tostring(value or '')))
    notify(src, 'Gata.', 'success')
    TriggerEvent('consta_staff:refreshPlayers', src)
end)

AddEventHandler('consta_staff:refreshPlayers', function(src)
    local list = {}
    for _, s in ipairs(GetPlayers()) do
        local id = tonumber(s)
        local d = RPG:PublicData(id)
        list[#list + 1] = { id = id, name = name(id), level = d and d.level or 0, xp = d and d.xp or 0, money = d and d.money or 0, rank = rank(id) or '' }
    end
    TriggerClientEvent('consta_staff:players', src, list)
end)

RegisterCommand('stafflog', function(src)
    if not has(src, 'admin') then return end
    local raw = GetResourceKvpString('stafflog') or ''
    local tail = raw:sub(-1500)
    if src == 0 then print(raw:sub(-6000)) else TriggerClientEvent('chat:addMessage', src, { multiline = true, args = { 'Jurnal staff', tail } }) end
end, false)

CreateThread(function()
    Wait(1000)
    openCount()
end)
