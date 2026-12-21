-- ============================================================
--  0.25.0: showroom cu masinile din mod-urile tale (preturi pe server, plata cash sau card)
-- ============================================================
local SR = Config.Showroom
local Prices = {}
do
    local ok, t = pcall(json.decode, GetResourceKvpString('carprices') or '{}')
    if ok and type(t) == 'table' then Prices = t end
end
-- de unde vine fiecare pret: manual (pus de admin) | real (tabelul carprices.lua) | auto (clasa x viteza)
local PriceSrc = {}
do
    local ok, t = pcall(json.decode, GetResourceKvpString('carprices_src') or '{}')
    if ok and type(t) == 'table' then PriceSrc = t end
end
local function savePrices()
    SetResourceKvp('carprices', json.encode(Prices))
    SetResourceKvp('carprices_src', json.encode(PriceSrc))
end

local function brandOf(c)
    local t = tostring(c.title or c.res or '')
    local b = t:match('·%s*(.+)$') or t:match('%-%s*(.+)$') or t
    return b ~= '' and b or 'Mod'
end

-- masinile de vanzare: doar din mod-uri, fara cele stricate, cu pret
local function catalog()
    local list, seen, dirty = {}, {}, false
    for _, c in ipairs(ModCarsGood and ModCarsGood() or {}) do
        local m = tostring(c.model):lower()
        if not seen[m] then
            seen[m] = true
            local brand = brandOf(c)
            -- pret realist (Koenigsegg, Lambo, Rolls...), doar daca adminul nu a pus el unul
            if PriceSrc[m] ~= 'manual' and RealCarPrice then
                local real = RealCarPrice(m, c.title, c.res, brand)
                if real and (Prices[m] ~= real or PriceSrc[m] ~= 'real') then Prices[m], PriceSrc[m], dirty = real, 'real', true end
            end
            list[#list + 1] = { model = m, brand = brand, pack = c.res, price = Prices[m], src = PriceSrc[m] }
        end
    end
    if dirty then savePrices() end
    return list
end
local function inCatalog(model)
    for _, c in ipairs(catalog()) do if c.model == model then return c end end
end

local function owns(p, model)
    for _, m in ipairs(p.data.vehicles or {}) do if m == model then return true end end
    return false
end

RegisterNetEvent('consta:srOpen', function(mode)
    local src = source
    local p = Players[src]
    if not p then return end
    TriggerClientEvent('consta:srData', src, {
        mode = mode == 'garage' and 'garage' or 'shop', cars = catalog(), owned = p.data.vehicles or {},
        money = p.data.money or 0, bank = p.data.bank or 0, admin = HasRank(src, 'admin'), paints = SR.paints,
    })
end)

RegisterNetEvent('consta:srBuy', function(model, method, color)
    local src = source
    local p = Players[src]
    model = type(model) == 'string' and model:lower() or nil
    if not p or not model then return end
    local c = inCatalog(model)
    if not c then return Notify(src, 'Masina asta nu e de vanzare.', 'error') end
    local price = tonumber(Prices[model])
    if not price or price <= 0 then return Notify(src, 'Masina asta nu are pret inca. Un admin il pune din showroom.', 'error') end
    if owns(p, model) then return Notify(src, 'Ai deja masina asta in garaj.', 'info') end
    if method == 'card' then
        if (p.data.bank or 0) < price then return Notify(src, 'Nu ai destui bani pe card (in banca).', 'error') end
        p.data.bank = p.data.bank - price
    else
        if (p.data.money or 0) < price then return Notify(src, 'Nu ai destui bani cash.', 'error') end
        p.data.money = p.data.money - price
    end
    p.data.vehicles = p.data.vehicles or {}
    table.insert(p.data.vehicles, model)
    color = tonumber(color)
    if color then
        for _, pt in ipairs(SR.paints) do
            if pt[1] == color then
                p.data.tune = p.data.tune or {}
                p.data.tune[model] = p.data.tune[model] or {}
                p.data.tune[model].color1, p.data.tune[model].color2 = color, color
            end
        end
    end
    SavePlayer(src)
    SendData(src)
    Notify(src, ('Felicitari! Masina e in garajul tau (%s, %s$).'):format(method == 'card' and 'card' or 'cash', FormatMoney(price)), 'success')
    TriggerClientEvent('consta:srBought', src, model, p.data.money, p.data.bank)
end)

-- adminul: pretul unei masini (0 = scoasa de la vanzare)
RegisterNetEvent('consta:srSetPrice', function(model, price)
    local src = source
    if not HasRank(src, 'admin') or type(model) ~= 'string' then return end
    model = model:lower()
    if not inCatalog(model) then return end
    price = math.floor(tonumber(price) or -1)
    if price < 0 or price > 100000000 then return end
    Prices[model] = price
    PriceSrc[model] = 'manual'
    savePrices()
    Notify(src, ('Pret salvat: %s = %s$.'):format(model, FormatMoney(price)), 'success')
end)

-- adminul deschide showroom-ul: masinile fara pret primesc pretul calculat din clasa si viteza (o singura data)
RegisterNetEvent('consta:srAutoPrices', function(map)
    local src = source
    if not HasRank(src, 'admin') or type(map) ~= 'table' then return end
    local n = 0
    for model, price in pairs(map) do
        if model == '_real' then goto skip end
        model = tostring(model):lower()
        price = math.floor(tonumber(price) or 0)
        local from = PriceSrc[model]
        if from ~= 'manual' and from ~= 'real' and price > 0 and price <= 100000000 and Prices[model] ~= price and inCatalog(model) then
            Prices[model], PriceSrc[model] = price, (type(map._real) == 'table' and map._real[model]) and 'real' or 'auto'
            n = n + 1
        end
        ::skip::
    end
    if n > 0 then savePrices() print(('[consta_rpg] showroom: %d preturi noi calculate automat'):format(n)) end
end)

-- ============================================================
--  remat: dai masina ta si primesti un procent din valoarea ei (Config.Scrapyard.pct)
-- ============================================================
function CarValue(model)
    local v = tonumber(Prices[model])
    if v and v > 0 then return v end
    local base = FindVehicle and FindVehicle(model)
    if base and (base.price or 0) > 0 then return base.price end
    return nil
end

local function scrapCheck(src, model)
    local p = Players[src]
    if not p or type(model) ~= 'string' or not owns(p, model) then return nil, 'Masina asta nu e a ta.' end
    local ped = GetPlayerPed(src)
    local veh = GetVehiclePedIsIn(ped, false)
    if veh == 0 then return nil, 'Trebuie sa fii in masina.' end
    if #(GetEntityCoords(ped) - Config.Scrapyard.coords) > 15.0 then return nil, 'Du masina la remat (marcat pe harta).' end
    local value = CarValue(model)
    if not value then return nil, 'Masina asta nu are valoare la remat (a fost gratis).' end
    return p, math.floor(value * Config.Scrapyard.pct), value
end

RegisterNetEvent('consta:scrapQuote', function(model)
    local src = source
    local p, pay, value = scrapCheck(src, model)
    if not p then return Notify(src, pay, 'error') end
    TriggerClientEvent('consta:scrapQuote', src, { model = model, pay = pay, value = value, pct = math.floor(Config.Scrapyard.pct * 100) })
end)

RegisterNetEvent('consta:scrapCar', function(model)
    local src = source
    local p, pay = scrapCheck(src, model)
    if not p then return Notify(src, pay, 'error') end
    for i = #p.data.vehicles, 1, -1 do if p.data.vehicles[i] == model then table.remove(p.data.vehicles, i) break end end
    if p.data.tune then p.data.tune[model] = nil end
    if p.data.plates then p.data.plates[model] = nil end
    p.data.money = (p.data.money or 0) + pay
    SavePlayer(src)
    SendData(src)
    TriggerClientEvent('consta:scrapDone', src, model)
    Notify(src, ('Masina a fost data la remat. Ai primit %s$.'):format(FormatMoney(pay)), 'gold')
    print(('[consta_rpg] remat: %s a dat %s pe %d$'):format(GetPlayerName(src) or src, model, pay))
end)
