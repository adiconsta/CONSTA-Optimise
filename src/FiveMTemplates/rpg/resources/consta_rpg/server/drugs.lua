-- ============================================================
--  0.12.0: droguri: plantatii de cannabis, laboratoare, dealer, vanzare la NPC-i pe zone
-- ============================================================
local D = Config.Drugs
local Plants = {}        -- [id] = { pos, owner(acc), ownerName, planted, house, bucket }
local nextPlant = 0
local Demand = {}        -- [zone] = 0.4 .. 1.2
local ZoneSales = {}     -- [zone] = { [clanTag] = vanzari in ultimele 24h }
local SoldPeds = {}
local Working = {}       -- [src] = laboratorul la care lucreaza

do
    local ok, t = pcall(json.decode, GetResourceKvpString('plants') or '[]')
    if ok and type(t) == 'table' then
        for _, p in ipairs(t) do
            nextPlant = nextPlant + 1
            p.pos = vector3(p.x, p.y, p.z)
            Plants[nextPlant] = p
        end
    end
    for _, z in ipairs(D.zones) do Demand[z.id] = 1.0 ZoneSales[z.id] = {} end
end
local function savePlants()
    local list = {}
    for _, p in pairs(Plants) do list[#list + 1] = { x = p.pos.x, y = p.pos.y, z = p.pos.z, owner = p.owner, ownerName = p.ownerName, planted = p.planted, house = p.house, bucket = p.bucket } end
    SetResourceKvp('plants', json.encode(list))
end

local function accOf(src) return Player(src).state.csAccount end
-- plantele din casa se vad doar in casa proprietarului (instanta lui), cele de afara de toti
local function visible(pl, src)
    if pl.house then
        local ins = Inside and Inside[src]
        return ins ~= nil and ins.house == pl.house and accOf(ins.owner) == pl.owner
    end
    return GetPlayerRoutingBucket(src) == 0
end
local function publicPlants(src)
    local out = {}
    for id, p in pairs(Plants) do
        if visible(p, src) then out[#out + 1] = { id = id, x = p.pos.x, y = p.pos.y, z = p.pos.z, owner = p.owner, ownerName = p.ownerName, left = math.max(0, p.planted + D.growTime - os.time()) } end
    end
    return out
end
local function syncPlants(target)
    if target then return TriggerClientEvent('consta:plants', target, publicPlants(target)) end
    for src in pairs(Players) do TriggerClientEvent('consta:plants', src, publicPlants(src)) end
end

-- ---------------- plantare / recoltare ----------------
RegisterNetEvent('consta:plant', function()
    local src = source
    local p = Players[src]
    if not p or (p.data.inv.seminte or 0) < 1 then return Notify(src, 'Iti trebuie seminte (de la dealer).', 'error') end
    local pos = GetEntityCoords(GetPlayerPed(src))
    local bucket = GetPlayerRoutingBucket(src)
    local inHouse = Inside and Inside[src] and Inside[src].owner == src
    local okSpot = false
    if inHouse then okSpot = true
    else for _, s in ipairs(D.growSpots) do if #(pos - s) < 25.0 then okSpot = true end end end
    if not okSpot then return Notify(src, 'Aici nu creste nimic. Planteaza la o plantatie ascunsa sau in casa ta.', 'error') end
    local mine, near = 0, false
    for _, pl in pairs(Plants) do
        if pl.owner == accOf(src) then mine = mine + 1 end
        if visible(pl, src) and #(pl.pos - pos) < 1.2 then near = true end
    end
    if near then return Notify(src, 'E prea aproape de alta planta.', 'error') end
    if mine >= (inHouse and D.houseMaxPlants or D.maxPlants) then return Notify(src, 'Ai prea multe plante deodata.', 'error') end
    RemoveItem(src, 'seminte', 1)
    nextPlant = nextPlant + 1
    Plants[nextPlant] = { pos = vector3(pos.x, pos.y, pos.z - 0.98), owner = accOf(src), ownerName = p.name, planted = os.time(), house = inHouse and Inside[src].house or nil, bucket = bucket }
    savePlants()
    syncPlants()
    Notify(src, ('Ai plantat. Creste in %d minute.'):format(math.floor(D.growTime / 60)), 'success')
end)

RegisterNetEvent('consta:plantAct', function(id, act)
    local src = source
    local p = Players[src]
    local pl = Plants[tonumber(id) or -1]
    if not p or not pl or not visible(pl, src) then return end
    if #(GetEntityCoords(GetPlayerPed(src)) - pl.pos) > 3.0 then return end
    if act == 'destroy' then
        local fid = FactionOf and FactionOf(src)
        if not fid or Player(src).state.csFDuty ~= true then return end
        Plants[id] = nil
        savePlants() syncPlants()
        Notify(src, 'Planta a fost distrusa.', 'success')
        if AddXP then AddXP(src, 40, 'Plantatie distrusa') end
        return
    end
    if os.time() < pl.planted + D.growTime then return Notify(src, 'Nu e gata inca.', 'error') end
    local n = math.random(D.harvest[1], D.harvest[2])
    if not GiveItem(src, 'iarba_cruda', n) then return end
    Plants[id] = nil
    savePlants() syncPlants()
    if pl.owner ~= accOf(src) then
        Notify(src, ('Ai furat recolta lui %s: %dx cannabis crud.'):format(pl.ownerName or '?', n), 'gold')
        if AddHeat then AddHeat(src, 1) end
    else
        Notify(src, ('Ai recoltat %dx cannabis crud. Du-l la masa de procesare.'):format(n), 'success')
    end
end)

-- ---------------- laboratoare ----------------
RegisterNetEvent('consta:labStart', function(kind)
    local src = source
    local p = Players[src]
    if not p or Working[src] then return end
    local lab
    for _, l in ipairs(D.labs) do if l.kind == kind then lab = l end end
    if not lab or #(GetEntityCoords(GetPlayerPed(src)) - lab.coords) > 4.0 then return end
    for item, n in pairs(lab.needs) do
        if (p.data.inv[item] or 0) < n then return Notify(src, ('Iti trebuie: %s.'):format(table.concat((function() local t = {} for i, m in pairs(lab.needs) do t[#t + 1] = m .. 'x ' .. Config.Items[i].label end return t end)(), ', ')), 'error') end
    end
    for item, n in pairs(lab.needs) do RemoveItem(src, item, n) end
    Working[src] = { lab = lab, done = os.time() + lab.time }
    TriggerClientEvent('consta:labWork', src, lab.label, lab.time)
end)

CreateThread(function()
    while true do
        Wait(1000)
        local now = os.time()
        for src, w in pairs(Working) do
            if now >= w.done then
                Working[src] = nil
                if Players[src] then
                    if #(GetEntityCoords(GetPlayerPed(src)) - w.lab.coords) > 8.0 then
                        Notify(src, 'Ai plecat de la masa: marfa s-a stricat.', 'error')
                    else
                        local n = math.random(w.lab.yield[1], w.lab.yield[2])
                        -- calitatea: uneori iese pura (+1 bucata)
                        local q = math.random()
                        if q > 0.8 then n = n + 1 end
                        GiveItem(src, w.lab.out, n)
                        Notify(src, ('Gata: %dx %s%s.'):format(n, Config.Items[w.lab.out].label, q > 0.8 and ' (calitate pura!)' or ''), 'gold')
                    end
                end
            end
        end
    end
end)

-- ---------------- dealerul ----------------
RegisterNetEvent('consta:dealerOpen', function()
    local src = source
    local p = Players[src]
    local c = D.dealer.coords
    if not p or #(GetEntityCoords(GetPlayerPed(src)) - vector3(c.x, c.y, c.z)) > 4.0 then return end
    local list = {}
    for item, price in pairs(D.dealer.sells) do list[#list + 1] = { id = item, label = Config.Items[item].label, price = price, have = p.data.inv[item] or 0, icon = Config.Items[item].icon, img = Config.Items[item].img } end
    table.sort(list, function(a, b) return a.price < b.price end)
    TriggerClientEvent('consta:dealerMenu', src, { name = 'Dealerul', list = list, mode = 'buy' })
end)

RegisterNetEvent('consta:dealerBuy', function(item, count)
    local src = source
    local p = Players[src]
    local price = D.dealer.sells[item]
    local c = D.dealer.coords
    count = math.max(1, math.min(20, math.floor(tonumber(count) or 1)))
    if not p or not price or #(GetEntityCoords(GetPlayerPed(src)) - vector3(c.x, c.y, c.z)) > 4.0 then return end
    if InvWeight(p.data) + (Config.Items[item].weight or 0) * count > MaxWeightOf(p.data) then return Notify(src, 'Rucsacul e prea greu.', 'error') end
    if not RemoveMoney(src, price * count) then return Notify(src, 'Dealerul vrea cash. Nu ai destul la tine.', 'error') end
    GiveItem(src, item, count)
    Notify(src, ('Ai luat %dx %s.'):format(count, Config.Items[item].label), 'success')
    TriggerClientEvent('consta:dealerBought', src)
end)

-- ---------------- vanzarea la NPC-i ----------------
local function zoneAt(pos)
    for _, z in ipairs(D.zones) do if #(pos - z.coords) <= z.radius then return z end end
end
local function zoneOwner(zid)
    local best, bn = nil, 0
    for tag, n in pairs(ZoneSales[zid] or {}) do if n > bn then best, bn = tag, n end end
    return best, bn
end

RegisterNetEvent('consta:drugSell', function(netId, item)
    local src = source
    local p = Players[src]
    local base = D.prices[item]
    if not p or not base or (p.data.inv[item] or 0) < 1 or GetPlayerRoutingBucket(src) ~= 0 then return end
    local ped = NetworkGetEntityFromNetworkId(tonumber(netId) or 0)
    if not ped or ped == 0 or not DoesEntityExist(ped) or IsPedAPlayer(ped) then return end
    local pos = GetEntityCoords(GetPlayerPed(src))
    if #(pos - GetEntityCoords(ped)) > 4.0 then return end
    local z = zoneAt(pos)
    if not z then return Notify(src, 'Aici nu cumpara nimeni. Cauta zonele de vanzare (zvonuri de la NPC-i).', 'error') end
    if SoldPeds[netId] then return Notify(src, 'A cumparat deja.', 'error') end
    SoldPeds[netId] = os.time()
    local r = math.random()
    if r < D.undercoverChance then
        TriggerClientEvent('consta:drugResult', src, { result = 'undercover' })
        TriggerEvent('consta:dispatch', { kind = 'drugs', src = src, coords = pos, masked = false, heat = 5 })
        if AddHeat then AddHeat(src, 5) end
        return
    end
    if r < D.undercoverChance + D.refuseChance then
        local snitch = math.random() < D.snitchChance
        return TriggerClientEvent('consta:drugResult', src, { result = 'refuse', snitch = snitch })
    end
    RemoveItem(src, item, 1)
    local hour = tonumber(os.date('%H'))
    local night = hour >= 20 or hour < 5
    local mult = Demand[z.id] * (night and D.nightBonus or 1.0) * (0.85 + math.random() * 0.3)
    local tag = Player(src).state.csClanTag
    local owner = zoneOwner(z.id)
    if tag and owner == tag then mult = mult + D.clanBonus end
    local price = math.floor(base * mult)
    GiveItem(src, 'bani_murdari', price)
    Demand[z.id] = math.max(0.4, Demand[z.id] - 0.04)
    if tag then
        ZoneSales[z.id][tag] = (ZoneSales[z.id][tag] or 0) + 1
        local newOwner = zoneOwner(z.id)
        if newOwner == tag and owner ~= tag then Announce(('Clanul [%s] controleaza acum vanzarile din %s!'):format(tag, z.name)) end
    end
    if AddHeat then AddHeat(src, 1) end
    TriggerClientEvent('consta:drugResult', src, { result = 'sold', price = price, zone = z.name, demand = math.floor(Demand[z.id] * 100) })
end)

-- cererea revine incet; vanzarile de clan se uita in 24h (aproximativ: scadem treptat)
CreateThread(function()
    while true do
        Wait(60000)
        for id in pairs(Demand) do Demand[id] = math.min(1.2, Demand[id] + 0.02) end
        for zid, t in pairs(ZoneSales) do for tag, n in pairs(t) do t[tag] = n > 0 and n - 0.02 or nil end end
        local now = os.time()
        for k, t in pairs(SoldPeds) do if now - t > 1800 then SoldPeds[k] = nil end end
    end
end)

RegisterNetEvent('consta:requestPlants', function() syncPlants(source) end)
AddEventHandler('consta:playerReady', function(src) syncPlants(src) end)
AddEventHandler('playerDropped', function() Working[source] = nil end)

-- cererea pe zone (pentru telefon / M, mai tarziu)
exports('DrugDemand', function() return Demand end)
