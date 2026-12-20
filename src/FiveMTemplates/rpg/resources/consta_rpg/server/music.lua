-- ============================================================
--  0.23.0: muzica pe server (sunetul il canta xsound de Xogy, MIT)
--  Serverul tine lista cu ce canta (masina, boxa, club, casa) si o trimite la toti,
--  ca toata lumea din jur sa auda aceeasi melodie, din acelasi punct.
-- ============================================================
local Sounds = {}   -- [id] = { kind, url, vol, started, owner, net, pos, house, title }
local Boxes = {}    -- [net] = { owner }
local M = Config.Music

local function okUrl(u)
    if type(u) ~= 'string' then return false end
    u = u:gsub('^%s+', ''):gsub('%s+$', '')
    if #u < 10 or #u > M.maxLen or not u:match('^https://') then return false end
    if u:find('[%s"\'<>\\]') then return false end
    local host = u:match('^https://([^/:?#]+)')
    if not host then return false end
    host = host:lower()
    if host:find('youtube%.com$') or host == 'youtu.be' then
        -- orice forma de link YouTube (watch?v=, youtu.be/, shorts/, live/, embed/) -> watch?v=ID (asa il intelege xsound)
        local vid = u:match('[?&]v=([%w_%-]+)') or (host == 'youtu.be' and u:match('^https://[^/]+/([%w_%-]+)'))
            or u:match('/shorts/([%w_%-]+)') or u:match('/live/([%w_%-]+)') or u:match('/embed/([%w_%-]+)')
        if not vid or #vid ~= 11 then return false end
        return 'https://www.youtube.com/watch?v=' .. vid
    end
    local path = u:match('^https://[^/]+(/[^?#]*)') or ''
    if path:lower():match('%.mp3$') or path:lower():match('%.ogg$') or path:lower():match('%.wav$') or path:lower():match('%.m4a$') or path:lower():match('%.aac[p]?$') then return u end
    for _, p in ipairs(M.presets or {}) do if p.url == u then return u end end
    return false
end

-- cine aude: muzica din casa doar cei din casa; restul, toata lumea (clientul o porneste doar cand e aproape)
local function targets(s)
    if not s.house then return { -1 } end
    local t = {}
    for src, st in pairs(Inside or {}) do if st.owner == s.house then t[#t + 1] = src end end
    return t
end

local function payload(id, s)
    return { id = id, kind = s.kind, url = s.url, vol = s.vol, started = s.started, net = s.net,
             pos = s.pos and { x = s.pos.x, y = s.pos.y, z = s.pos.z } or nil, dist = M.dist[s.kind] or 20.0, title = s.title }
end

local function push(id, s, to)
    for _, t in ipairs(to or targets(s)) do TriggerClientEvent('consta:music', t, id, s and payload(id, s) or nil) end
end

local function stop(id)
    local s = Sounds[id]
    if not s then return end
    local to = targets(s)
    Sounds[id] = nil
    for _, t in ipairs(to) do TriggerClientEvent('consta:music', t, id, nil) end
end

local function ped(src) return GetPlayerPed(src) end

-- unde poate jucatorul sa puna muzica acum (masina in care e, boxa lui de langa el, clubul lui, casa lui)
local function resolve(src, kind, ref)
    local p = ped(src)
    if not p or p == 0 then return nil end
    if kind == 'veh' then
        local veh = GetVehiclePedIsIn(p, false)
        if not veh or veh == 0 then return nil, 'Trebuie sa fii intr-o masina.' end
        return 'veh:' .. NetworkGetNetworkIdFromEntity(veh), { net = NetworkGetNetworkIdFromEntity(veh) }
    elseif kind == 'box' then
        local net = tonumber(ref)
        local b = net and Boxes[net]
        if not b then return nil, 'Boxa nu mai exista.' end
        local e = NetworkGetEntityFromNetworkId(net)
        if not e or e == 0 or not DoesEntityExist(e) then return nil, 'Boxa nu mai exista.' end
        if #(GetEntityCoords(p) - GetEntityCoords(e)) > 4.0 then return nil, 'Du-te mai aproape de boxa.' end
        return 'box:' .. net, { net = net }
    elseif kind == 'club' then
        if not OwnedBusinessNear or not OwnsBusiness or not OwnsBusiness(src, 'club') then return nil, 'Doar proprietarul clubului pune muzica in club.' end
        local def
        for _, b in ipairs(Config.Business.list) do if b.id == 'club' then def = b end end
        if not def or #(GetEntityCoords(p) - def.coords) > M.clubRange or GetPlayerRoutingBucket(src) ~= 0 then return nil, 'Du-te la club ca sa pui muzica.' end
        return 'club', { pos = def.coords }
    elseif kind == 'house' then
        local st = Inside and Inside[src]
        if not st then return nil, 'Trebuie sa fii in casa ta.' end
        if st.owner ~= src then return nil, 'Doar proprietarul pune muzica in casa.' end
        return 'house:' .. src, { pos = GetEntityCoords(p), house = src }
    end
    return nil
end

RegisterNetEvent('consta:musicPlay', function(kind, ref, url, vol, title)
    local src = source
    if not Players[src] then return end
    local u = okUrl(url)
    if not u then return Notify(src, 'Link invalid. Merge un link YouTube sau un fisier audio (https://... .mp3).', 'error') end
    local id, where = resolve(src, kind, ref)
    if not id then return Notify(src, where or 'Nu poti pune muzica aici.', 'error') end
    vol = math.max(0.02, math.min(1.0, tonumber(vol) or M.volume))
    local old = Sounds[id]
    if old and old.house and old.house ~= where.house then stop(id) end
    Sounds[id] = { kind = kind, url = u, vol = vol, started = os.time(), owner = src, net = where.net, pos = where.pos, house = where.house,
                   title = type(title) == 'string' and title:sub(1, 60) or nil }
    push(id, Sounds[id])
end)

RegisterNetEvent('consta:musicVol', function(kind, ref, vol)
    local src = source
    local id = resolve(src, kind, ref)
    local s = id and Sounds[id]
    if not s then return end
    s.vol = math.max(0.02, math.min(1.0, tonumber(vol) or s.vol))
    for _, t in ipairs(targets(s)) do TriggerClientEvent('consta:musicVol', t, id, s.vol) end
end)

RegisterNetEvent('consta:musicStop', function(kind, ref)
    local src = source
    local id = resolve(src, kind, ref)
    if id then stop(id) end
end)

-- fereastra de muzica: ce canta acum in locul asta
RegisterNetEvent('consta:musicAsk', function(kind, ref)
    local src = source
    local id, err = resolve(src, kind, ref)
    if not id then return Notify(src, err or 'Nu poti pune muzica aici.', 'error') end
    local s = Sounds[id]
    TriggerClientEvent('consta:musicPanel', src, { kind = kind, ref = ref, now = s and { url = s.url, vol = s.vol, title = s.title } or nil, presets = M.presets or {} })
end)

-- jucatorul abia a intrat: ii trimitem tot ce canta pe strada
RegisterNetEvent('consta:musicSync', function()
    local src = source
    for id, s in pairs(Sounds) do if not s.house then TriggerClientEvent('consta:music', src, id, payload(id, s)) end end
end)

-- casele: cand intri vezi muzica din casa, cand iesi se opreste pentru tine
function MusicHouseEnter(src, owner)
    local s = Sounds['house:' .. owner]
    if s then TriggerClientEvent('consta:music', src, 'house:' .. owner, payload('house:' .. owner, s)) end
end
function MusicHouseLeave(src, owner)
    TriggerClientEvent('consta:music', src, 'house:' .. owner, nil)
    if owner == src then stop('house:' .. src) end
end

-- ---------------- boxa portabila ----------------
function PlaceBoombox(src, item)
    local p = ped(src)
    if not p or p == 0 then return end
    if GetVehiclePedIsIn(p, false) ~= 0 then return Notify(src, 'Coboara din masina ca sa pui boxa.', 'error') end
    if GetPlayerRoutingBucket(src) ~= 0 and not (Inside and Inside[src]) then return Notify(src, 'Aici nu poti pune boxa.', 'error') end
    local n = 0
    for _, b in pairs(Boxes) do if b.owner == src then n = n + 1 end end
    if n >= M.maxBoxes then return Notify(src, 'Ai pus deja o boxa. Ia-o (G langa ea) ca s-o muti.', 'error') end
    if not RemoveItem(src, item, 1) then return end
    local c = GetEntityCoords(p)
    local h = GetEntityHeading(p)
    local fx, fy = c.x + math.sin(-math.rad(h)) * 0.8, c.y + math.cos(-math.rad(h)) * 0.8
    local obj = CreateObjectNoOffset(GetHashKey(M.boxModel), fx, fy, c.z - 0.98, true, true, false)
    local t = GetGameTimer() + 2000
    while not DoesEntityExist(obj) and GetGameTimer() < t do Wait(0) end
    if not DoesEntityExist(obj) then GiveItem(src, item, 1) return end
    SetEntityHeading(obj, h + 180.0)
    FreezeEntityPosition(obj, true)
    SetEntityRoutingBucket(obj, GetPlayerRoutingBucket(src))
    local net = NetworkGetNetworkIdFromEntity(obj)
    Boxes[net] = { owner = src, item = item }
    Entity(obj).state:set('csBox', { owner = src, name = Players[src] and Players[src].name or '' }, true)
    TriggerClientEvent('consta:boxPlaced', src, net)
end

RegisterNetEvent('consta:boxTake', function(net)
    local src = source
    net = tonumber(net)
    local b = net and Boxes[net]
    if not b then return end
    if b.owner ~= src and not HasRank(src, 'moderator') then return Notify(src, 'Boxa nu e a ta.', 'error') end
    local e = NetworkGetEntityFromNetworkId(net)
    if e and e ~= 0 and DoesEntityExist(e) then
        if #(GetEntityCoords(ped(src)) - GetEntityCoords(e)) > 4.0 then return end
        DeleteEntity(e)
    end
    stop('box:' .. net)
    Boxes[net] = nil
    if b.owner == src then GiveItem(src, b.item or 'boxa', 1) Notify(src, 'Ai luat boxa inapoi.', 'success') end
end)

-- curatenie: masini disparute, boxe ale jucatorilor iesiti
AddEventHandler('playerDropped', function()
    local src = source
    for net, b in pairs(Boxes) do
        if b.owner == src then
            local e = NetworkGetEntityFromNetworkId(net)
            if e and e ~= 0 and DoesEntityExist(e) then DeleteEntity(e) end
            stop('box:' .. net)
            Boxes[net] = nil
        end
    end
    stop('house:' .. src)
end)

CreateThread(function()
    while true do
        Wait(5000)
        for id, s in pairs(Sounds) do
            if s.net then
                local e = NetworkGetEntityFromNetworkId(s.net)
                if not e or e == 0 or not DoesEntityExist(e) then stop(id) end
            end
        end
    end
end)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    for net in pairs(Boxes) do
        local e = NetworkGetEntityFromNetworkId(net)
        if e and e ~= 0 and DoesEntityExist(e) then DeleteEntity(e) end
    end
end)
