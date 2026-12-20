-- ============================================================
--  0.21.0: politia (idei din ars_policejob): armurerie cu limita pe tura, obiecte pe drum
--  (conuri, bariere, tepi), salariu cat esti la duty
-- ============================================================
local Used = {}       -- [src] = { [item] = luate in tura asta }
local NextPay = {}    -- [src] = os.time() cand primeste salariul
local Props = {}      -- [netId] = { owner = src, id }

local function onDuty(src) return Player(src).state.csFDuty == true end

-- tura noua de duty: limitele de la armurerie se reseteaza, salariul incepe sa curga
AddStateBagChangeHandler('csFDuty', nil, function(bag, _, value)
    local src = GetPlayerFromStateBagName(bag)
    if not src or src == 0 then return end
    if value then Used[src] = {} NextPay[src] = os.time() + Config.FactionPay.every
    else NextPay[src] = nil end
end)

AddEventHandler('playerDropped', function()
    local src = source
    Used[src], NextPay[src] = nil, nil
    for net, p in pairs(Props) do
        if p.owner == src then
            local e = NetworkGetEntityFromNetworkId(net)
            if e and e ~= 0 and DoesEntityExist(e) then DeleteEntity(e) end
            Props[net] = nil
        end
    end
end)

-- salariu
CreateThread(function()
    while true do
        Wait(30000)
        local now = os.time()
        for src, t in pairs(NextPay) do
            if now >= t then
                local fid, rank = FactionOf(src)
                if fid and onDuty(src) and Players[src] then
                    local pay = Config.FactionPay.base + Config.FactionPay.perRank * ((rank or 1) - 1)
                    AddMoney(src, pay)
                    Notify(src, ('Salariu %s: +%s'):format(Config.Factions[fid].short, FormatMoney(pay)), 'gold')
                    NextPay[src] = now + Config.FactionPay.every
                else
                    NextPay[src] = nil
                end
            end
        end
    end
end)

-- ---------------- armureria ----------------
local function armoryList(src)
    local _, rank = FactionOf(src)
    local list = {}
    for _, a in ipairs(Config.Armory) do
        local it = Config.Items[a.item]
        if it then
            list[#list + 1] = { item = a.item, label = it.label, img = it.img, count = a.count, rank = a.rank, locked = (rank or 0) < a.rank,
                left = a.perDuty - ((Used[src] or {})[a.item] or 0), perDuty = a.perDuty }
        end
    end
    return list
end

local function nearArmory(src)
    local fid = FactionOf(src)
    local c = fid and Config.Factions[fid].armory
    return c and #(GetEntityCoords(GetPlayerPed(src)) - c) <= 4.0
end

RegisterNetEvent('consta:armoryOpen', function()
    local src = source
    if not FactionOf(src) or not onDuty(src) or not nearArmory(src) then return end
    TriggerClientEvent('consta:armory', src, armoryList(src))
end)

RegisterNetEvent('consta:armoryTake', function(item)
    local src = source
    local fid, rank = FactionOf(src)
    local p = Players[src]
    if not fid or not p or not onDuty(src) or not nearArmory(src) then return end
    for _, a in ipairs(Config.Armory) do
        if a.item == item then
            Used[src] = Used[src] or {}
            local took = Used[src][item] or 0
            if rank < a.rank then return Notify(src, 'Gradul tau nu are acces.', 'error') end
            if took + a.count > a.perDuty then return Notify(src, 'Ai luat deja cat se poate in tura asta.', 'error') end
            if InvWeight(p.data) + (Config.Items[item].weight or 0) * a.count > MaxWeightOf(p.data) + 0.001 then return Notify(src, 'Nu mai ai loc in inventar.', 'error') end
            Used[src][item] = took + a.count
            GiveItem(src, item, a.count)
            Notify(src, ('Ai luat %dx %s.'):format(a.count, Config.Items[item].label), 'success')
            return TriggerClientEvent('consta:armory', src, armoryList(src))
        end
    end
end)

-- ---------------- obiecte pe drum ----------------
local function propDef(id) for _, d in ipairs(Config.PoliceProps) do if d.id == id then return d end end end

RegisterNetEvent('consta:propPlace', function(id, x, y, z, h)
    local src = source
    local fid, rank = FactionOf(src)
    local d = propDef(id)
    x, y, z, h = tonumber(x), tonumber(y), tonumber(z), tonumber(h) or 0.0
    if not fid or not d or not x or not y or not z or not onDuty(src) then return end
    if (d.rank or 1) > rank then return Notify(src, 'Gradul tau nu are acces la ' .. d.label .. '.', 'error') end
    if #(GetEntityCoords(GetPlayerPed(src)) - vector3(x, y, z)) > 4.0 then return end
    local n = 0
    for _, p in pairs(Props) do if p.owner == src then n = n + 1 end end
    if n >= Config.PolicePropMax then return Notify(src, ('Ai pus deja %d obiecte. Ridica din ele (E langa ele).'):format(n), 'error') end
    local obj = CreateObjectNoOffset(GetHashKey(d.model), x, y, z, true, true, false)
    local t = GetGameTimer() + 2000
    while not DoesEntityExist(obj) and GetGameTimer() < t do Wait(0) end
    if not DoesEntityExist(obj) then return end
    SetEntityHeading(obj, h)
    FreezeEntityPosition(obj, true)
    local net = NetworkGetNetworkIdFromEntity(obj)
    Entity(obj).state:set('csProp', { id = d.id, spike = d.spike == true, owner = src }, true)
    Props[net] = { owner = src, id = d.id }
end)

RegisterNetEvent('consta:propRemove', function(net)
    local src = source
    local p = Props[tonumber(net) or -1]
    if not p or not FactionOf(src) or not onDuty(src) then return end
    local e = NetworkGetEntityFromNetworkId(tonumber(net))
    if e and e ~= 0 and DoesEntityExist(e) then
        if #(GetEntityCoords(GetPlayerPed(src)) - GetEntityCoords(e)) > 4.0 then return end
        DeleteEntity(e)
    end
    Props[tonumber(net)] = nil
end)
