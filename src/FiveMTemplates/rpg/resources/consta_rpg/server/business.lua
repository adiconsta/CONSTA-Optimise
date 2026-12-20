-- ============================================================
--  0.14.0: afaceri. Fiecare jucator are afacerile lui (ca in GTA Online). Venitul se aduna si cand
--  esti offline (pana se umple seiful); il iei de la afacere. Uneori afacerea e atacata.
-- ============================================================
local B = Config.Business
local Raids = {}   -- [src] = { id, untilAt, enemies }

local function def(id) for _, b in ipairs(B.list) do if b.id == id then return b end end end
local function bizOf(src) local p = Players[src] if not p then return {} end p.data.biz = p.data.biz or {} return p.data.biz end
local function rate(b, st) return b.perHour * (st.up.staff and 1.35 or 1.0) end
local function cap(b, st) return math.floor(b.cap * (st.up.storage and 1.6 or 1.0)) end

-- adauga venitul de la ultima socoteala (si pentru timpul offline)
local function settle(b, st)
    local now = os.time()
    local hours = math.max(0, now - (st.last or now)) / 3600
    st.stock = math.min(cap(b, st), (st.stock or 0) + rate(b, st) * hours)
    st.last = now
end

function OwnsBusiness(src, id) return bizOf(src)[id] ~= nil end
function OwnedBusinessNear(src, id, dist)
    local b, st = def(id), bizOf(src)[id]
    if not b or not st or GetPlayerRoutingBucket(src) ~= 0 then return false end
    return #(GetEntityCoords(GetPlayerPed(src)) - b.coords) <= (dist or 6.0)
end
-- clubul: XP x1.25 pentru oricine e in clubul unui jucator (cat timp proprietarul e online)
function XpBonusOf(src)
    local club = def('club')
    if not club or GetPlayerRoutingBucket(src) ~= 0 then return 1.0 end
    if #(GetEntityCoords(GetPlayerPed(src)) - club.coords) > 40.0 then return 1.0 end
    for s in pairs(Players) do if bizOf(s).club then return 1.25 end end
    return 1.0
end

local function payload(src)
    local p = Players[src]
    local mine = bizOf(src)
    local list = {}
    for _, b in ipairs(B.list) do
        local st = mine[b.id]
        local row = { id = b.id, name = b.name, price = b.price, level = b.level, perk = b.perk, dirty = b.dirty or false, perHour = b.perHour, cap = b.cap, coords = { x = b.coords.x, y = b.coords.y, z = b.coords.z }, owned = st ~= nil, locked = p.data.level < b.level }
        if st then
            settle(b, st)
            row.stock = math.floor(st.stock)
            row.cap = cap(b, st)
            row.perHour = math.floor(rate(b, st))
            row.full = st.stock >= row.cap - 1
            row.ups = {}
            for _, u in ipairs(B.upgrades) do row.ups[#row.ups + 1] = { id = u.id, label = u.label, desc = u.desc, price = math.floor(b.price * u.price), has = st.up[u.id] or false } end
            row.raid = Raids[src] and Raids[src].id == b.id and (Raids[src].untilAt - os.time()) or false
            row.sell = math.floor(b.price * B.sellBack)
        end
        list[#list + 1] = row
    end
    local n = 0 for _ in pairs(mine) do n = n + 1 end
    return { list = list, owned = n, max = B.max, money = p.data.money }
end
local function refresh(src) TriggerClientEvent('consta:bizMenu', src, payload(src)) end

RegisterNetEvent('consta:bizOpen', function() if Players[source] then refresh(source) end end)

RegisterNetEvent('consta:bizBuy', function(id)
    local src = source
    local p, b = Players[src], def(tostring(id))
    if not p or not b then return end
    local mine = bizOf(src)
    if mine[b.id] then return end
    local n = 0 for _ in pairs(mine) do n = n + 1 end
    if n >= B.max then return Notify(src, ('Poti avea maxim %d afaceri.'):format(B.max), 'error') end
    if p.data.level < b.level then return Notify(src, ('Se deblocheaza la nivelul %d.'):format(b.level), 'error') end
    if not RemoveMoney(src, b.price) then return Notify(src, 'Nu ai destui bani.', 'error') end
    mine[b.id] = { stock = 0, last = os.time(), up = {}, nextRaid = os.time() + B.raid.minutes * 60 }
    SavePlayer(src)
    Notify(src, b.name .. ' e a ta! Face bani si cand esti offline. Treci pe la ea sa iei banii.', 'gold')
    TriggerClientEvent('consta:bizOwned', src, mine)
    refresh(src)
end)

RegisterNetEvent('consta:bizUpgrade', function(id, up)
    local src = source
    local b, st = def(tostring(id)), bizOf(src)[tostring(id)]
    if not b or not st then return end
    for _, u in ipairs(B.upgrades) do
        if u.id == up and not st.up[u.id] then
            settle(b, st)
            if not RemoveMoney(src, math.floor(b.price * u.price)) then return Notify(src, 'Nu ai destui bani.', 'error') end
            st.up[u.id] = true
            SavePlayer(src)
            Notify(src, ('%s: %s cumparat.'):format(b.name, u.label), 'success')
            return refresh(src)
        end
    end
end)

RegisterNetEvent('consta:bizCollect', function(id)
    local src = source
    local b, st = def(tostring(id)), bizOf(src)[tostring(id)]
    if not b or not st then return end
    if not OwnedBusinessNear(src, b.id, 8.0) then return Notify(src, 'Banii ii iei de la afacere: pune GPS-ul si du-te acolo.', 'error') end
    if Raids[src] and Raids[src].id == b.id then return Notify(src, 'Afacerea e atacata! Scapa intai de atacatori.', 'error') end
    settle(b, st)
    local amount = math.floor(st.stock)
    if amount < 1 then return Notify(src, 'Seiful e gol. Revino mai tarziu.', 'info') end
    st.stock = 0
    if b.dirty then GiveItem(src, 'bani_murdari', amount) else AddMoney(src, amount) end
    SavePlayer(src)
    Notify(src, ('%s: ai luat %s%s%s.'):format(b.name, FormatMoney(amount), Config.Currency, b.dirty and ' bani murdari' or ''), 'gold')
    if AddXP then AddXP(src, 40, 'Afacere') end
    refresh(src)
end)

RegisterNetEvent('consta:bizSell', function(id)
    local src = source
    local b, mine = def(tostring(id)), bizOf(src)
    if not b or not mine[b.id] then return end
    if Raids[src] and Raids[src].id == b.id then return Notify(src, 'Nu poti vinde in timpul unui atac.', 'error') end
    mine[b.id] = nil
    AddMoney(src, math.floor(b.price * B.sellBack))
    SavePlayer(src)
    Notify(src, b.name .. ' vanduta.', 'info')
    TriggerClientEvent('consta:bizOwned', src, mine)
    refresh(src)
end)

-- ---------------- atacuri ----------------
local function endRaid(src, won)
    local r = Raids[src]
    if not r then return end
    Raids[src] = nil
    local b, st = def(r.id), bizOf(src)[r.id]
    TriggerClientEvent('consta:bizRaidEnd', src, won)
    if not b or not st then return end
    settle(b, st)
    if won then
        st.stock = math.min(cap(b, st), st.stock + cap(b, st) * B.raid.bonus)
        Notify(src, ('Ai aparat %s! Bonus in seif: +%d%%.'):format(b.name, math.floor(B.raid.bonus * 100)), 'gold')
        if AddXP then AddXP(src, 300, 'Afacere aparata') end
    else
        local loss = B.raid.loss * (st.up.security and 0.5 or 1.0)
        st.stock = st.stock * (1 - loss)
        Notify(src, ('Atacatorii au furat %d%% din seiful de la %s.'):format(math.floor(loss * 100), b.name), 'error')
    end
    SavePlayer(src)
end

RegisterNetEvent('consta:bizRaidWin', function()
    local src = source
    local r = Raids[src]
    if not r or os.time() > r.untilAt or os.time() - r.started < 15 then return end
    if not OwnedBusinessNear(src, r.id, 150.0) then return end
    endRaid(src, true)
end)

CreateThread(function()
    while true do
        Wait(60000)
        local now = os.time()
        for src in pairs(Players) do
            local r = Raids[src]
            if r and now > r.untilAt then endRaid(src, false)
            elseif not r and GetPlayerRoutingBucket(src) == 0 and not (IsBusy and IsBusy(src)) then
                for id, st in pairs(bizOf(src)) do
                    local b = def(id)
                    if b and now >= (st.nextRaid or 0) then
                        st.nextRaid = now + B.raid.minutes * 60 + math.random(0, 900)
                        settle(b, st)
                        local chance = B.raid.chance * (st.up.security and 0.5 or 1.0)
                        if st.stock >= cap(b, st) * B.raid.minFill and math.random() < chance then
                            local n = math.random(B.raid.enemies[1], B.raid.enemies[2])
                            Raids[src] = { id = id, untilAt = now + B.raid.timeLimit, started = now }
                            TriggerClientEvent('consta:bizRaid', src, { id = id, name = b.name, coords = b.coords, enemies = n, models = B.raid.models, time = B.raid.timeLimit })
                            break
                        end
                    end
                end
            end
        end
    end
end)

AddEventHandler('consta:playerReady', function(src)
    SetTimeout(3000, function() if Players[src] then TriggerClientEvent('consta:bizOwned', src, bizOf(src)) end end)
end)
AddEventHandler('playerDropped', function() Raids[source] = nil end)

-- admin: porneste un atac acum la prima ta afacere
RegisterCommand('bizraid', function(src)
    if src == 0 or not HasRank(src, 'admin') then return end
    for id in pairs(bizOf(src)) do
        local b = def(id)
        Raids[src] = { id = id, untilAt = os.time() + B.raid.timeLimit, started = os.time() }
        TriggerClientEvent('consta:bizRaid', src, { id = id, name = b.name, coords = b.coords, enemies = 5, models = B.raid.models, time = B.raid.timeLimit })
        return
    end
    Notify(src, 'Nu ai nicio afacere.', 'error')
end, false)
