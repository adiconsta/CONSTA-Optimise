-- ============================================================
--  0.14.0: cutii speciale. Rezultatul il decide serverul; clientul doar arata rola.
-- ============================================================
local function crateDef(id) for _, c in ipairs(Config.Crates) do if c.id == id then return c end end end
local function crateItem(id) return 'cutie_' .. id end
local function carName(model)
    for _, v in ipairs(Config.CrateCars) do if v.model == model then return v.name end end
    for _, v in ipairs(Config.Vehicles) do if v.model == model then return v.name end end
    return model
end

local function pick(rewards)
    local total = 0
    for _, r in ipairs(rewards) do total = total + r.w end
    local x = math.random() * total
    for _, r in ipairs(rewards) do x = x - r.w if x <= 0 then return r end end
    return rewards[#rewards]
end

local function rollAmount(r) return math.random(r[1], r[2]) end

-- ce scrie pe un cartonas din rola
local function display(r, amount)
    if r.money then return { label = FormatMoney(amount or math.random(r.money[1], r.money[2])) .. Config.Currency, sub = 'Bani', icon = 'money', rar = r.rar } end
    if r.dirty then return { label = FormatMoney(amount or math.random(r.dirty[1], r.dirty[2])) .. Config.Currency, sub = 'Bani murdari', icon = 'money', rar = r.rar } end
    if r.item then local it = Config.Items[r.item] return { label = (r.count or 1) .. 'x ' .. (it and it.label or r.item), sub = 'Item', icon = it and it.icon or 'box', rar = r.rar } end
    if r.weapon then return { label = 'Arma ' .. r.weapon, sub = 'Arma aleatorie', icon = 'gun', rar = r.rar } end
    if r.car then return { label = carName(r.car), sub = 'Masina', icon = 'car', rar = r.rar } end
    if r.title then return { label = r.title, sub = 'Titlu', icon = 'star', rar = r.rar } end
    return { label = '?', sub = '', icon = 'box', rar = r.rar }
end

local function owns(p, model) for _, m in ipairs(p.data.vehicles) do if m == model then return true end end return false end

-- da recompensa; intoarce cartonasul castigator + textul
local function grant(src, c, r)
    local p = Players[src]
    if r.money then local a = rollAmount(r.money) AddMoney(src, a) return display(r, a), '+' .. FormatMoney(a) .. Config.Currency end
    if r.dirty then local a = rollAmount(r.dirty) GiveItem(src, 'bani_murdari', a) return display(r, a), '+' .. FormatMoney(a) .. Config.Currency .. ' bani murdari' end
    if r.item then GiveItem(src, r.item, r.count or 1) return display(r), display(r).label end
    if r.weapon then
        local w = GiveWeaponLoot(src, nil, r.weapon, true)
        if not w then AddMoney(src, 8000) return display(r), 'Inventar de arme plin: +8.000' .. Config.Currency end
        local card = display(r)
        card.label = Config.Weapons[w.w].label
        card.sub = 'Arma ' .. w.r
        return card, card.label .. ' · ' .. w.r
    end
    if r.car then
        local card = display(r)
        if owns(p, r.car) then
            local back = math.max(10000, math.floor((c.price > 0 and c.price or 60000) * 0.6))
            AddMoney(src, back)
            card.sub = 'O aveai deja: +' .. FormatMoney(back) .. Config.Currency
            return card, carName(r.car) .. ' (o aveai deja, ai primit ' .. FormatMoney(back) .. Config.Currency .. ')'
        end
        table.insert(p.data.vehicles, r.car)
        return card, carName(r.car) .. ' e acum in garajul tau (K)'
    end
    if r.title then p.data.title = r.title return display(r), 'Titlul tau nou: ' .. r.title end
    return display(r), ''
end

local function payload(src)
    local p = Players[src]
    local list = {}
    for _, c in ipairs(Config.Crates) do
        local total = 0
        for _, r in ipairs(c.rewards) do total = total + r.w end
        local prev = {}
        for _, r in ipairs(c.rewards) do local d = display(r) d.chance = math.floor(r.w / total * 1000 + 0.5) / 10 prev[#prev + 1] = d end
        list[#list + 1] = { id = c.id, label = c.label, color = c.color, price = c.price, desc = c.desc, have = p.data.inv[crateItem(c.id)] or 0, rewards = prev }
    end
    return { crates = list, money = p.data.money }
end

RegisterNetEvent('consta:cratesOpen', function()
    local src = source
    if not Players[src] then return end
    TriggerClientEvent('consta:crates', src, payload(src))
end)

RegisterNetEvent('consta:crateBuy', function(id, n)
    local src = source
    local p = Players[src]
    local c = crateDef(tostring(id))
    n = math.max(1, math.min(10, math.floor(tonumber(n) or 1)))
    if not p or not c then return end
    if c.price <= 0 then return Notify(src, c.label .. ' nu se cumpara: o castigi jucand.', 'error') end
    if not RemoveMoney(src, c.price * n) then return Notify(src, 'Nu ai destui bani.', 'error') end
    GiveItem(src, crateItem(c.id), n)
    TriggerClientEvent('consta:crates', src, payload(src))
end)

local opening = {}
function OpenCrate(src, id)
    local p = Players[src]
    local c = crateDef(tostring(id))
    if not p or not c then return end
    if (opening[src] or 0) > GetGameTimer() then return end
    if (p.data.inv[crateItem(c.id)] or 0) < 1 then return Notify(src, 'Nu ai ' .. c.label .. '.', 'error') end
    opening[src] = GetGameTimer() + 6500
    RemoveItem(src, crateItem(c.id), 1)
    local r = pick(c.rewards)
    local card, text = grant(src, c, r)
    -- rola: 48 de cartonase, castigatorul pe pozitia 41
    local reel = {}
    for i = 1, 48 do reel[i] = (i == 41) and card or display(pick(c.rewards)) end
    SavePlayer(src)
    TriggerClientEvent('consta:crateRoll', src, { crate = c.id, color = c.color, label = c.label, reel = reel, win = 41, text = text, rar = r.rar })
    SetTimeout(6500, function()
        if not Players[src] then return end
        SendData(src)
        TriggerClientEvent('consta:crates', src, payload(src))
        if r.rar == 'Legendar' then Announce(('%s a scos %s dintr-o %s!'):format(p.name, card.label, c.label)) end
    end)
end
RegisterNetEvent('consta:crateOpen', function(id) OpenCrate(source, id) end)
AddEventHandler('playerDropped', function() opening[source] = nil end)

-- cutii castigate jucand (apelat de alte sisteme)
function GiveCrate(src, item, why)
    if not Config.Items[item] then return end
    GiveItem(src, item, 1)
    Notify(src, ('%s: ai primit %s! O deschizi din Y › Cutii.'):format(why or 'Bonus', Config.Items[item].label), 'gold')
end
exports('GiveCrate', GiveCrate)
