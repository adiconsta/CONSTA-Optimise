-- ============================================================
--  0.10.0: strada: jaf la NPC-i, masinile NPC (torpedou / portbagaj), martori + caldura, amanet
--  Tot ce da bani sau obiecte se hotaraste aici; clientul doar cere.
-- ============================================================
local S = Config.Street
local Robbed = {}        -- [netId] = os.time() (NPC-i si masini deja jefuite)
local Hour = {}          -- [src] = { n, untilAt }
local Cd = {}            -- [src] = ultima actiune

local function rnd(a) return math.random(a[1], a[2]) end

local function budget(src)
    local h = Hour[src]
    local now = os.time()
    if not h or h.untilAt < now then h = { n = 0, untilAt = now + 3600 } Hour[src] = h end
    if h.n >= S.robPerHour then
        Notify(src, ('Ai facut destule pentru ora asta. Mai incearca in %d minute.'):format(math.ceil((h.untilAt - now) / 60)), 'error')
        return false
    end
    if (Cd[src] or 0) > now then return false end
    Cd[src] = now + 3
    h.n = h.n + 1
    return true
end

local function rollLoot(src, tbl)
    local out = {}
    local cash = tbl.cash and rnd(tbl.cash) or 0
    if cash > 0 then
        AddMoney(src, cash)
        out[#out + 1] = { text = FormatMoney(cash) .. Config.Currency .. ' cash', r = 'Comun' }
    end
    for _, l in ipairs(tbl.items or {}) do
        if math.random() < l.chance and Config.Items[l.item] then
            local n = l.count and rnd(l.count) or 1
            GiveItem(src, l.item, n)
            out[#out + 1] = { text = n .. 'x ' .. Config.Items[l.item].label, r = Config.Items[l.item].rar }
        end
    end
    if #out == 0 then out[1] = { text = 'Nimic de valoare', r = 'Comun' } end
    return out
end

-- caldura: cat de "cautat" esti; scade in timp
local function heatOf(p)
    local h = p.data.heat or { v = 0, t = os.time() }
    local dec = math.floor((os.time() - h.t) / S.heatDecay)
    return math.max(0, h.v - dec)
end
local function addHeat(src, n)
    local p = Players[src]
    if not p then return 0 end
    local v = math.min(20, heatOf(p) + n)
    p.data.heat = { v = v, t = os.time() }
    return v
end
HeatOf = function(src) local p = Players[src] return p and heatOf(p) or 0 end
AddHeat = addHeat

local function validEntity(src, netId, maxDist)
    local ent = NetworkGetEntityFromNetworkId(tonumber(netId) or 0)
    if not ent or ent == 0 or not DoesEntityExist(ent) then return nil end
    if GetPlayerRoutingBucket(src) ~= 0 then return nil end
    if #(GetEntityCoords(GetPlayerPed(src)) - GetEntityCoords(ent)) > (maxDist or 5.0) then return nil end
    return ent
end

-- ---------------- jaf la NPC ----------------
RegisterNetEvent('consta:npcRob', function(netId)
    local src = source
    if not Players[src] then return end
    local ent = validEntity(src, netId, 6.0)
    if not ent or GetEntityType(ent) ~= 1 or IsPedAPlayer(ent) then return end
    if Robbed['p' .. netId] then return Notify(src, 'L-ai jefuit deja, nu mai are nimic.', 'error') end
    if not budget(src) then return end
    Robbed['p' .. netId] = os.time()
    local items = rollLoot(src, S.npcLoot)
    TriggerClientEvent('consta:chestOpened', src, { name = 'Jaf', items = items })
    addHeat(src, S.heat.rob)
end)

-- ---------------- masinile NPC ----------------
local function playerCar(ent)
    local plate = (GetVehicleNumberPlateText(ent) or ''):gsub('%s+$', '')
    if plate == 'CONSTA' or plate == 'STAFF' then return true end
    local ok, t = pcall(json.decode, GetResourceKvpString('plates') or '{}')
    return ok and t and t[plate] ~= nil
end

RegisterNetEvent('consta:vehLoot', function(netId, spot, class)
    local src = source
    if not Players[src] or (spot ~= 'glove' and spot ~= 'trunk') then return end
    local ent = validEntity(src, netId, spot == 'glove' and 3.0 or 6.0)
    if not ent or GetEntityType(ent) ~= 2 then return end
    if playerCar(ent) then return Notify(src, 'Masina asta e a unui jucator.', 'error') end
    local key = 'v' .. netId .. spot
    if Robbed[key] then return Notify(src, spot == 'glove' and 'Torpedoul e gol.' or 'Portbagajul e gol.', 'error') end
    if not budget(src) then return end
    Robbed[key] = os.time()
    class = tonumber(class) or 1
    local tbl = (class == 6 or class == 7) and S.vehLoot.lux or ((class == 10 or class == 11 or class == 12 or class == 20) and S.vehLoot.work or S.vehLoot.normal)
    local items = rollLoot(src, tbl)
    TriggerClientEvent('consta:chestOpened', src, { name = spot == 'glove' and 'Torpedou' or 'Portbagaj', items = items })
end)

-- spercluri: uneori se rup
RegisterNetEvent('consta:lockpickUsed', function(ok)
    local src = source
    local p = Players[src]
    if not p or (p.data.inv.sperclu or 0) < 1 then return end
    if not ok or math.random() < 0.25 then
        RemoveItem(src, 'sperclu', 1)
        Notify(src, 'Spercluul s-a rupt.', 'error')
    end
end)

-- ---------------- martori: crima raportata ----------------
-- clientul spune ce s-a intamplat dupa ce un martor a sunat; serverul tine caldura si da stelele
RegisterNetEvent('consta:crime', function(kind, masked, plate)
    local src = source
    local p = Players[src]
    if not p or not S.heat[kind] then return end
    if GetPlayerRoutingBucket(src) ~= 0 then return end
    if Player(src).state.csDuty then return end   -- staff la /adminduty: fara wanted
    local v = addHeat(src, S.heat[kind])
    local stars = math.min(5, 1 + math.floor(v / 4))
    if masked then stars = math.max(1, stars - 1) end
    -- cu politisti-jucatori la duty, politia AI e mai blanda (ii lasa pe ei)
    if OfficersOnDuty and #OfficersOnDuty() > 0 then stars = math.max(1, stars - 1) end
    TriggerClientEvent('consta:wanted', src, stars, v)
    -- apelul ajunge la facțiuni (0.11.0) prin evenimentul de mai jos
    TriggerEvent('consta:dispatch', { kind = kind, src = src, coords = GetEntityCoords(GetPlayerPed(src)), masked = masked, plate = plate, heat = v })
end)

-- ---------------- amanet ----------------
local function pawnPrice(item)
    local base = Config.Pawn.prices[item]
    if not base then return nil end
    -- pretul se schimba din ora in ora (+-20%)
    local h = tonumber(os.date('%H')) + #item
    return math.floor(base * (1.0 + 0.2 * math.sin(h)))
end

RegisterNetEvent('consta:pawnOpen', function()
    local src = source
    local p = Players[src]
    if not p or #(GetEntityCoords(GetPlayerPed(src)) - Config.Pawn.coords) > 4.0 then return end
    local list = {}
    for item in pairs(Config.Pawn.prices) do
        list[#list + 1] = { id = item, label = Config.Items[item].label, price = pawnPrice(item), have = p.data.inv[item] or 0, icon = Config.Items[item].icon, img = Config.Items[item].img, rar = Config.Items[item].rar }
    end
    table.sort(list, function(a, b) return a.price > b.price end)
    TriggerClientEvent('consta:pawnMenu', src, { name = Config.Pawn.name, list = list, heat = heatOf(p) })
end)

RegisterNetEvent('consta:pawnSell', function(item, count)
    local src = source
    local p = Players[src]
    local price = pawnPrice(item)
    count = math.max(1, math.floor(tonumber(count) or 1))
    if not p or not price or #(GetEntityCoords(GetPlayerPed(src)) - Config.Pawn.coords) > 4.0 then return end
    count = math.min(count, p.data.inv[item] or 0)
    if count < 1 or not RemoveItem(src, item, count) then return end
    AddMoney(src, price * count)
    Notify(src, ('Ai vandut %dx %s pentru %s%s.'):format(count, Config.Items[item].label, FormatMoney(price * count), Config.Currency), 'success')
    TriggerClientEvent('consta:pawnSold', src)
end)

-- portofelul furat se deschide din inventar
function OpenWallet(src)
    if not RemoveItem(src, 'portofel', 1) then return end
    local cash = math.random(20, 180)
    AddMoney(src, cash)
    Notify(src, ('In portofel erau %s%s.'):format(FormatMoney(cash), Config.Currency), 'gold')
end

-- curatenie: jafurile vechi se uita dupa o ora
CreateThread(function()
    while true do
        Wait(300000)
        local now = os.time()
        for k, t in pairs(Robbed) do if now - t > 3600 then Robbed[k] = nil end end
    end
end)

AddEventHandler('playerDropped', function() Hour[source] = nil Cd[source] = nil end)
