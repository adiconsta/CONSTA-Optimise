-- ============================================================
--  0.8.0: telefonul (tasta L): mesaje intre conturi, banca cu transfer, Chirp, contacte
--  Fiecare cont are "numarul" @nume_cont. Mesajele ajung si cand celalalt e offline.
-- ============================================================
local Chirp = {}
local lastChirp, lastMsg = {}, {}

do
    local ok, t = pcall(json.decode, GetResourceKvpString('chirp') or '[]')
    Chirp = ok and type(t) == 'table' and t or {}
end

function PostChirp(post)
    table.insert(Chirp, 1, post)
    while #Chirp > 80 do table.remove(Chirp) end
    SetResourceKvp('chirp', json.encode(Chirp))
    TriggerClientEvent('consta:phoneChirpNew', -1, post)
end

local function handleOf(src)
    local acc = Player(src).state.csAccount
    return acc
end
local function srcOfHandle(h)
    for src in pairs(Players) do if handleOf(src) == h then return src end end
end
local function accountExists(h) return GetResourceKvpString('acc:' .. h) ~= nil end

local function loadMsgs(h)
    local ok, t = pcall(json.decode, GetResourceKvpString('pm:' .. h) or '[]')
    return ok and type(t) == 'table' and t or {}
end
local function pushMsg(h, m)
    local list = loadMsgs(h)
    list[#list + 1] = m
    while #list > 250 do table.remove(list, 1) end
    SetResourceKvp('pm:' .. h, json.encode(list))
end

local function bankLog(p, text, amount)
    p.data.bankLog = p.data.bankLog or {}
    table.insert(p.data.bankLog, 1, { text = text, amount = amount, t = os.time() })
    while #p.data.bankLog > 25 do table.remove(p.data.bankLog) end
end
BankLog = bankLog

--- tot ce afiseaza telefonul la deschidere
RegisterNetEvent('consta:phoneData', function()
    local src = source
    local p = Players[src]
    local me = handleOf(src)
    if not p or not me then return end
    local online = {}
    for s, q in pairs(Players) do
        local h = handleOf(s)
        if h and s ~= src then online[#online + 1] = { id = s, name = q.name, handle = h } end
    end
    TriggerClientEvent('consta:phoneData', src, {
        me = me, name = p.name, msgs = loadMsgs(me), contacts = p.data.contacts or {}, chirp = Chirp,
        cash = p.data.money, bank = p.data.bank or 0, bankLog = p.data.bankLog or {}, online = online,
        settings = p.data.phone or {}, clan = Player(src).state.csClanTag or false,
    })
end)

RegisterNetEvent('consta:phoneSend', function(to, text)
    local src = source
    local p = Players[src]
    local me = handleOf(src)
    if not p or not me then return end
    to = tostring(to or ''):lower():gsub('^@', '')
    text = tostring(text or ''):sub(1, 300)
    if text:gsub('%s', '') == '' then return end
    if (lastMsg[src] or 0) > GetGameTimer() then return end
    lastMsg[src] = GetGameTimer() + 800
    -- dupa ID de jucator online
    if tonumber(to) and Players[tonumber(to)] then to = handleOf(tonumber(to)) or '' end
    if to == me then return end
    if to == '' or not accountExists(to) then return TriggerClientEvent('consta:phoneError', src, 'Nu exista contul @' .. to) end
    local m = { from = me, to = to, text = text, t = os.time(), fname = p.name }
    pushMsg(me, m)
    pushMsg(to, m)
    TriggerClientEvent('consta:phoneMsg', src, m)
    local dst = srcOfHandle(to)
    if dst then TriggerClientEvent('consta:phoneMsg', dst, { from = m.from, to = m.to, text = m.text, t = m.t, fname = m.fname, inc = true }) end
end)

RegisterNetEvent('consta:phoneContact', function(handle, label, remove)
    local src = source
    local p = Players[src]
    if not p then return end
    handle = tostring(handle or ''):lower():gsub('^@', ''):sub(1, 16)
    p.data.contacts = p.data.contacts or {}
    if remove then p.data.contacts[handle] = nil
    else
        if not accountExists(handle) then return TriggerClientEvent('consta:phoneError', src, 'Nu exista contul @' .. handle) end
        p.data.contacts[handle] = tostring(label or handle):sub(1, 24)
    end
    SavePlayer(src)
    TriggerClientEvent('consta:phoneContacts', src, p.data.contacts)
end)

RegisterNetEvent('consta:phoneChirp', function(text)
    local src = source
    local p = Players[src]
    local me = handleOf(src)
    if not p or not me then return end
    text = tostring(text or ''):sub(1, 200)
    if text:gsub('%s', '') == '' then return end
    if (lastChirp[src] or 0) > os.time() then return TriggerClientEvent('consta:phoneError', src, 'Asteapta putin intre postari.') end
    lastChirp[src] = os.time() + 30
    PostChirp({ name = p.name, handle = me, text = text, t = os.time(), tag = Player(src).state.csClanTag or nil })
end)

RegisterNetEvent('consta:phoneTransfer', function(to, amount)
    local src = source
    local p = Players[src]
    local me = handleOf(src)
    amount = math.floor(tonumber(amount) or 0)
    if not p or not me or amount < 1 or amount > 100000000 then return end
    to = tostring(to or ''):lower():gsub('^@', '')
    local dst = tonumber(to) and Players[tonumber(to)] and tonumber(to) or srcOfHandle(to)
    if not dst or dst == src then return TriggerClientEvent('consta:phoneError', src, 'Destinatarul trebuie sa fie online (ID sau @cont).') end
    if (p.data.bank or 0) < amount then return TriggerClientEvent('consta:phoneError', src, 'Nu ai atatia bani in banca. Depune la un bancomat.') end
    local q = Players[dst]
    p.data.bank = p.data.bank - amount
    q.data.bank = (q.data.bank or 0) + amount
    bankLog(p, 'Transfer catre ' .. q.name, -amount)
    bankLog(q, 'Transfer de la ' .. p.name, amount)
    SavePlayer(src) SavePlayer(dst)
    SendData(src) SendData(dst)
    TriggerClientEvent('consta:phoneBank', src, { bank = p.data.bank, cash = p.data.money, log = p.data.bankLog })
    TriggerClientEvent('consta:phoneBank', dst, { bank = q.data.bank, cash = q.data.money, log = q.data.bankLog })
    Notify(dst, ('Ai primit %s%s in banca de la %s.'):format(FormatMoney(amount), Config.Currency, p.name), 'gold')
    print(('[consta_rpg] transfer: %s -> %s: %d'):format(p.name, q.name, amount))
end)

RegisterNetEvent('consta:phoneSettings', function(s)
    local src = source
    local p = Players[src]
    if not p or type(s) ~= 'table' then return end
    p.data.phone = { wall = math.max(1, math.min(8, math.floor(tonumber(s.wall) or 1))), silent = s.silent == true }
    SavePlayer(src)
end)

AddEventHandler('playerDropped', function() lastChirp[source] = nil lastMsg[source] = nil end)
