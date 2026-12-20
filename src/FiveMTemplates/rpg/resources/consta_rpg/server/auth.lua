-- ============================================================
--  0.6.0: conturi (login / register) + alegerea locului de spawn
--  Parolele se salveaza doar ca hash cu sare (server/sha256.lua).
--  Contul de owner vine de la aplicatia CONSTA Optimise la pornire (+set consta_owner_user / _salt / _hash),
--  doar ca hash; sau din server.cfg cu set consta_owner_user "..." si set consta_owner_pass "...".
-- ============================================================
local MaxPerLicense = 3
local tries = {}            -- [src] = { n, until }

local function accKey(user) return 'acc:' .. user end
local function getAcc(user)
    local raw = GetResourceKvpString(accKey(user))
    if not raw then return nil end
    local ok, t = pcall(json.decode, raw)
    return ok and t or nil
end
local function saveAcc(user, a) SetResourceKvp(accKey(user), json.encode(a)) end

local function newSalt()
    local t = {}
    for i = 1, 16 do t[i] = string.format('%02x', math.random(0, 255)) end
    return table.concat(t)
end

local function validUser(u) return type(u) == 'string' and #u >= 3 and #u <= 16 and u:match('^[a-z0-9_]+$') ~= nil end
local function validPass(p) return type(p) == 'string' and #p >= 6 and #p <= 64 end

local function online(user)
    for _, s in ipairs(GetPlayers()) do
        if Player(tonumber(s)).state.csAccount == user then return true end
    end
    return false
end

-- contul de owner din server.cfg (creat la pornire, daca nu exista)
CreateThread(function()
    math.randomseed(os.time())
    local u = GetConvar('consta_owner_user', ''):lower()
    local p, salt, hash = GetConvar('consta_owner_pass', ''), GetConvar('consta_owner_salt', ''), GetConvar('consta_owner_hash', '')
    if u == '' or not validUser(u) or getAcc(u) then return end
    if hash ~= '' and salt ~= '' then
        saveAcc(u, { salt = salt, hash = hash, created = os.time(), owner = true })
    elseif p ~= '' then
        salt = newSalt()
        saveAcc(u, { salt = salt, hash = HashPassword(p, salt), created = os.time(), owner = true })
    else
        return
    end
    print(('[consta_rpg] Contul de owner "%s" a fost creat. Schimba parola din joc cu /parola.'):format(u))
end)

--- ce vede ecranul de login (numele contului sugerat pentru licenta asta)
function AuthInfo(src, hint)
    local lic = RockstarLicense(src)
    local list = lic and json.decode(GetResourceKvpString('acclic:' .. lic) or '[]') or {}
    -- ultimul cont cu care a intrat de pe jocul asta (il tinem minte la fiecare login, pe server si pe calculatorul lui)
    local last = (lic and GetResourceKvpString('lastacc:' .. lic)) or list[#list]
    if not last and type(hint) == 'string' and validUser(hint:lower()) then last = hint:lower() end
    local info = { server = Config.ServerName, name = GetPlayerName(src) }
    local a = last and getAcc(last)
    if a then
        info.last = last
        info.seen = a.last
        local ok, d = pcall(json.decode, GetResourceKvpString('p:acc:' .. last) or '{}')
        if ok and type(d) == 'table' then info.level = d.level end
    end
    return info
end

local function blocked(src)
    local t = tries[src]
    if t and t.untilAt and t.untilAt > os.time() then
        TriggerClientEvent('consta:authResult', src, { ok = false, msg = ('Prea multe incercari. Mai incearca in %ds.'):format(t.untilAt - os.time()) })
        return true
    end
    return false
end

local function fail(src, msg)
    local t = tries[src] or { n = 0 }
    t.n = t.n + 1
    if t.n >= 5 then t.untilAt = os.time() + 60 t.n = 0 end
    tries[src] = t
    TriggerClientEvent('consta:authResult', src, { ok = false, msg = msg })
end

--- optiunile de spawn dupa login
local function spawnOptions(src)
    local p = Players[src]
    local d = p.data
    local houses = {}
    for _, h in ipairs(Config.Houses) do
        if d.houses and d.houses[h.id] then houses[#houses + 1] = { id = h.id, name = h.name, area = h.area } end
    end
    local lp = d.lastPos
    local street = lp and true or false
    return { houses = houses, last = street and { x = lp.x, y = lp.y, z = lp.z } or false, hub = Config.Teleports[1] and Config.Teleports[1].area or 'Legion Square', name = p.name, level = d.level,
        prev = d.lastSpawn or false, money = d.money, bank = d.bank or 0 }
end

local function loggedIn(src, user)
    tries[src] = nil
    Player(src).state:set('csAccount', user, false)
    local lic = RockstarLicense(src)
    local a = getAcc(user)
    a.last = os.time()
    a.lic = a.lic or lic
    saveAcc(user, a)
    if lic then SetResourceKvp('lastacc:' .. lic, user) end
    if not PlayerLoggedIn(src) then return TriggerClientEvent('consta:authResult', src, { ok = false, msg = 'Nu am putut incarca datele contului.' }) end
    local d = Players[src].data
    TriggerClientEvent('consta:authResult', src, { ok = true, user = user, needCreator = not d.look, spawn = d.look and spawnOptions(src) or false })
    print(('[consta_rpg] %s s-a logat pe contul "%s"'):format(GetPlayerName(src), user))
end

RegisterNetEvent('consta:register', function(user, pass)
    local src = source
    if blocked(src) or Player(src).state.csAccount then return end
    user = tostring(user or ''):lower()
    if not validUser(user) then return fail(src, 'Numele: 3-16 caractere, doar litere mici, cifre si _.') end
    if not validPass(pass) then return fail(src, 'Parola trebuie sa aiba minim 6 caractere.') end
    if getAcc(user) then return fail(src, 'Numele e deja luat. Alege altul sau logheaza-te.') end
    local lic = RockstarLicense(src)
    if not lic then return fail(src, 'Nu am gasit licenta Rockstar. Reporneste FiveM.') end
    local list = json.decode(GetResourceKvpString('acclic:' .. lic) or '[]')
    if #list >= MaxPerLicense then return fail(src, ('Poti avea maxim %d conturi pe acelasi joc.'):format(MaxPerLicense)) end
    local salt = newSalt()
    saveAcc(user, { salt = salt, hash = HashPassword(pass, salt), created = os.time(), lic = lic })
    list[#list + 1] = user
    SetResourceKvp('acclic:' .. lic, json.encode(list))
    loggedIn(src, user)
end)

RegisterNetEvent('consta:login', function(user, pass)
    local src = source
    if blocked(src) or Player(src).state.csAccount then return end
    user = tostring(user or ''):lower()
    local a = validUser(user) and getAcc(user)
    if not a or type(pass) ~= 'string' or HashPassword(pass, a.salt) ~= a.hash then return fail(src, 'Nume sau parola gresita.') end
    if online(user) then return fail(src, 'Contul e deja conectat pe server.') end
    loggedIn(src, user)
end)

-- schimbi parola din joc: /parola <veche> <noua>
local function changePassword(src, old, new)
    local user = Player(src).state.csAccount
    if not user then return false end
    local a = getAcc(user)
    if not a or not old or not new then Notify(src, 'Foloseste: /parola <parola veche> <parola noua>', 'error') return false end
    if HashPassword(old, a.salt) ~= a.hash then Notify(src, 'Parola veche e gresita.', 'error') return false end
    if not validPass(new) then Notify(src, 'Parola noua: minim 6 caractere.', 'error') return false end
    a.salt = newSalt()
    a.hash = HashPassword(new, a.salt)
    saveAcc(user, a)
    Notify(src, 'Parola a fost schimbata.', 'success')
    return true
end
RegisterCommand('parola', function(src, args) changePassword(src, args[1], args[2]) end, false)
RegisterNetEvent('consta:changePassword', function(old, new)
    local src = source
    local ok = changePassword(src, tostring(old or ''), tostring(new or ''))
    TriggerClientEvent('consta:passwordResult', src, ok)
end)

-- pagina "Contul meu" din meniul M
RegisterNetEvent('consta:accountInfo', function()
    local src = source
    local user = Player(src).state.csAccount
    if not user then return end
    local a = getAcc(user) or {}
    local lic = RockstarLicense(src)
    local list = lic and json.decode(GetResourceKvpString('acclic:' .. lic) or '[]') or {}
    local others = {}
    for _, u in ipairs(list) do if u ~= user then others[#others + 1] = u end end
    TriggerClientEvent('consta:accountInfo', src, { user = user, created = a.created, last = a.last, others = others, owner = a.owner or false })
end)

-- ---------------- spawn ----------------
RegisterNetEvent('consta:spawnChoose', function(kind, id)
    local src = source
    local p = Players[src]
    if not p or p.spawned then return end
    local d = p.data
    local at
    if kind == 'house' then
        for _, h in ipairs(Config.Houses) do
            if h.id == id and d.houses and d.houses[id] then at = h.door end
        end
    elseif kind == 'last' and d.lastPos then
        at = vector4(d.lastPos.x, d.lastPos.y, d.lastPos.z, d.lastPos.h or 0.0)
    end
    at = at or Config.Hub.spawn
    d.lastSpawn = { kind = kind, id = id }
    p.spawned = true
    TriggerClientEvent('consta:spawnAt', src, { x = at.x, y = at.y, z = at.z, w = at.w or 0.0 })
end)

-- jucatorii noi (dupa crearea personajului) apar direct in hub
RegisterNetEvent('consta:spawnDefault', function()
    local p = Players[source]
    if p then p.spawned = true end
end)

-- ultima locatie se salveaza o data pe minut
CreateThread(function()
    while true do
        Wait(60000)
        for src, p in pairs(Players) do
            if p.spawned and GetPlayerRoutingBucket(src) == 0 and not (Dead and Dead[src]) then
                local ped = GetPlayerPed(src)
                if ped ~= 0 and GetEntityHealth(ped) > 0 then
                    local c = GetEntityCoords(ped)
                    p.data.lastPos = { x = c.x, y = c.y, z = c.z, h = GetEntityHeading(ped) }
                end
            end
        end
    end
end)

AddEventHandler('playerDropped', function() tries[source] = nil end)
