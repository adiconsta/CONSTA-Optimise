-- ============================================================
--  Meniul M (battlepass, teleport), personajul, garajul K si tuner-ul
-- ============================================================
local Cooldown = { tp = {}, garage = {} }

AddEventHandler('playerDropped', function()
    Cooldown.tp[source] = nil
    Cooldown.garage[source] = nil
end)

local function owns(p, model)
    for _, m in ipairs(p.data.vehicles) do if m == model then return true end end
    return false
end

-- ---------------- personaj ----------------
RegisterNetEvent('consta:saveLook', function(look)
    local src = source
    local p = Players[src]
    if not p or type(look) ~= 'table' then return end
    -- pastram doar campurile cunoscute, ca numere
    local clean = { sex = look.sex == 'f' and 'f' or 'm' }
    for _, k in ipairs({ 'mom', 'dad', 'shape', 'skin', 'hair', 'hairColor', 'hairHl', 'brows', 'browsColor', 'beard', 'beardColor', 'eyes',
        'top', 'topTex', 'under', 'underTex', 'arms', 'legs', 'legsTex', 'shoes', 'shoesTex',
        'hat', 'hatTex', 'glasses', 'glassesTex', 'mask', 'maskTex', 'chain', 'bag', 'watch', 'ears' }) do
        clean[k] = math.floor(tonumber(look[k]) or 0)
    end
    -- hainele din colectii (DLC si add-on): colectia + numarul in colectie, ca sa nu se schimbe cand adaugi alte haine
    if type(look.col) == 'table' then
        clean.col = {}
        for k, v in pairs(look.col) do
            if type(k) == 'string' and k:match('^[cp]%d+$') and type(v) == 'table' and type(v[1]) == 'string' and v[1]:match('^[%w_]+$') and #v[1] <= 64 and tonumber(v[2]) then
                clean.col[k] = { v[1], math.floor(tonumber(v[2])) }
            end
        end
    end
    local first = not p.data.look
    p.data.look = clean
    SavePlayer(src)
    SendData(src)
    if first then Notify(src, 'Bine ai venit pe ' .. Config.ServerName .. '! Apasa M pentru meniu, I pentru inventar, K pentru garaj.', 'success') end
end)

-- ---------------- battlepass ----------------
local function claimed(p, tier)
    for _, t in ipairs(p.data.bp.claimed) do if t == tier then return true end end
    return false
end

RegisterNetEvent('consta:claimTier', function(tier)
    local src = source
    local p = Players[src]
    tier = math.floor(tonumber(tier) or 0)
    local r = Config.Battlepass.tiers[tier]
    if not p or not r then return end
    if BpTier(p.data.bp.xp) < tier then return Notify(src, 'Treapta nu e inca deblocata.', 'error') end
    if claimed(p, tier) then return Notify(src, 'Ai luat deja recompensa.', 'info') end
    table.insert(p.data.bp.claimed, tier)
    if r.money then p.data.money = p.data.money + r.money end
    if r.item then p.data.inv[r.item] = (p.data.inv[r.item] or 0) + (r.count or 1) end
    if r.title then p.data.title = r.title end
    if r.vehicle and not owns(p, r.vehicle) then table.insert(p.data.vehicles, r.vehicle) end
    SavePlayer(src)
    SendData(src)
    Notify(src, ('Treapta %d: %s'):format(tier, RewardText(r)), 'gold')
end)

-- ---------------- teleport ----------------
RegisterNetEvent('consta:teleport', function(index)
    local src = source
    local p = Players[src]
    local t = Config.Teleports[tonumber(index) or 0]
    if not p or not t then return end
    local now = os.time()
    local left = (Cooldown.tp[src] or 0) - now
    if left > 0 then
        if (p.data.inv.bilet_tp or 0) > 0 then
            RemoveItem(src, 'bilet_tp', 1)
            Notify(src, 'Ai folosit un bilet de teleport.', 'info')
        else
            return Notify(src, ('Poti sa te teleportezi din nou in %d secunde.'):format(left), 'error')
        end
    end
    Cooldown.tp[src] = now + Config.TeleportCooldown
    TriggerClientEvent('consta:doTeleport', src, { x = t.coords.x, y = t.coords.y, z = t.coords.z, w = t.coords.w, name = t.name })
end)

-- ---------------- garaj ----------------
RegisterNetEvent('consta:garageSpawn', function(model)
    local src = source
    local p = Players[src]
    if not p or not owns(p, model) then return end
    local now = os.time()
    local left = (Cooldown.garage[src] or 0) - now
    if left > 0 then return Notify(src, ('Asteapta %d secunde inainte sa scoti alta masina.'):format(left), 'error') end
    Cooldown.garage[src] = now + Config.GarageCooldown
    TriggerClientEvent('consta:garageSpawn', src, model, (p.data.tune or {})[model] or false)
end)

-- /repair: costa Config.RepairPrice; staff-ul la /adminduty gratis
RegisterNetEvent('consta:repairCmd', function()
    local src = source
    if not Players[src] then return end
    local free = Player(src).state.csDuty == true
    if not free and not RemoveMoney(src, Config.RepairPrice) then
        return Notify(src, ('Reparatia costa %s$ si nu ai destui bani cash.'):format(FormatMoney(Config.RepairPrice)), 'error')
    end
    TriggerClientEvent('consta:repairDo', src, free and 0 or Config.RepairPrice)
end)

RegisterNetEvent('consta:repairVehicle', function()
    local src = source
    if not RemoveMoney(src, Config.RepairPrice) then return Notify(src, 'Nu ai destui bani pentru reparatie.', 'error') end
    TriggerClientEvent('consta:itemEffect', src, 'repair', 'Reparatie')
end)

-- ---------------- tuner ----------------
local COSMETIC = { 'color1', 'color2', 'tint', 'xenon', 'neon', 'neonColor', 'wheels', 'spoiler' }

local function tuneCost(old, new)
    local cost = 0
    for key, def in pairs(Config.Tune) do
        if type(def) == 'table' then
            local a, b = tonumber(old[key]) or 0, tonumber(new[key]) or 0
            if key == 'turbo' then a, b = (old.turbo and 1 or 0), (new.turbo and 1 or 0) end
            if b > a then cost = cost + (b - a) * def.price end
        end
    end
    for _, k in ipairs(COSMETIC) do
        if tostring(old[k]) ~= tostring(new[k]) then cost = cost + Config.Tune.cosmetic end
    end
    return cost
end

local function cleanTune(t)
    local out = {}
    for key, def in pairs(Config.Tune) do
        if type(def) == 'table' and key ~= 'turbo' then
            out[key] = math.max(0, math.min(def.max, math.floor(tonumber(t[key]) or 0)))
        end
    end
    out.turbo = t.turbo == true
    out.xenon = t.xenon == true
    out.neon = t.neon == true
    out.color1 = math.floor(tonumber(t.color1) or 0)
    out.color2 = math.floor(tonumber(t.color2) or 0)
    out.tint = math.max(0, math.min(6, math.floor(tonumber(t.tint) or 0)))
    out.wheels = math.floor(tonumber(t.wheels) or -1)
    out.spoiler = math.floor(tonumber(t.spoiler) or -1)
    local c = type(t.neonColor) == 'table' and t.neonColor or {}
    out.neonColor = { math.floor(tonumber(c[1]) or 61), math.floor(tonumber(c[2]) or 214), math.floor(tonumber(c[3]) or 245) }
    return out
end

RegisterNetEvent('consta:buyTune', function(model, tune)
    local src = source
    local p = Players[src]
    if not p or type(tune) ~= 'table' or not owns(p, model) then return end
    p.data.tune = p.data.tune or {}
    local old = p.data.tune[model] or {}
    local new = cleanTune(tune)
    local cost = tuneCost(old, new)
    if OwnsBusiness and OwnsBusiness(src, 'garage') then cost = math.floor(cost * 0.75) end
    if cost > 0 and not RemoveMoney(src, cost) then
        TriggerClientEvent('consta:tuneResult', src, false, old)
        return Notify(src, ('Tuning-ul costa %s. Nu ai destui bani.'):format(FormatMoney(cost)), 'error')
    end
    p.data.tune[model] = new
    SavePlayer(src)
    TriggerClientEvent('consta:tuneResult', src, true, new)
    Notify(src, cost > 0 and ('Tuning salvat: -%s bani'):format(FormatMoney(cost)) or 'Tuning salvat.', 'success')
end)

RegisterNetEvent('consta:tuneQuote', function(model, tune)
    local src = source
    local p = Players[src]
    if not p or type(tune) ~= 'table' then return end
    local old = (p.data.tune or {})[model] or {}
    TriggerClientEvent('consta:tuneQuote', src, tuneCost(old, cleanTune(tune)))
end)

RegisterNetEvent('consta:getTune', function(model)
    local src = source
    local p = Players[src]
    if not p then return end
    TriggerClientEvent('consta:tuneData', src, model, (p.data.tune or {})[model] or false)
end)
