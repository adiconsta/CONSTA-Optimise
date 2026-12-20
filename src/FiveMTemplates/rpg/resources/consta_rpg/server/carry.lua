-- ============================================================
--  0.19.0: cari un jucator (/carry), in spate (/carry spate), ostatic (Alt pe jucator / NPC)
--  Serverul tine cine pe cine tine: unul singur odata, distanta verificata, eliberare la iesire / moarte.
-- ============================================================
local Hold = {}     -- [src] = { other = src2 | nil, kind, npc = netId | nil }
local HeldBy = {}   -- [src2] = src
local Ask = {}      -- [target] = { from, kind, untilAt }

local function near(a, b, d) return #(GetEntityCoords(GetPlayerPed(a)) - GetEntityCoords(GetPlayerPed(b))) <= (d or 3.5) end
local function busy(s) return Hold[s] or HeldBy[s] end
local function isDown(s) return GetEntityHealth(GetPlayerPed(s)) <= 101 or Player(s).state.csDead == true end

local function start(src, t, kind)
    Hold[src] = { other = t, kind = kind }
    HeldBy[t] = src
    TriggerClientEvent('consta:carryStart', src, { role = 'holder', kind = kind, other = t })
    TriggerClientEvent('consta:carryStart', t, { role = 'held', kind = kind, other = src })
end

function CarryStop(src, how)
    local h = Hold[src]
    local holder = src
    if not h and HeldBy[src] then holder = HeldBy[src] h = Hold[holder] end
    if not h then return end
    Hold[holder] = nil
    if h.other then
        HeldBy[h.other] = nil
        TriggerClientEvent('consta:carryStop', h.other, { kind = h.kind, how = how, role = 'held' })
    end
    TriggerClientEvent('consta:carryStop', holder, { kind = h.kind, how = how, role = 'holder' })
end

RegisterNetEvent('consta:carryReq', function(target, kind)
    local src = source
    target = tonumber(target)
    if kind ~= 'carry' and kind ~= 'back' and kind ~= 'hostage' then return end
    if not Players[src] or not target or not Players[target] or target == src then return end
    if busy(src) then return CarryStop(src, 'cmd') end
    if busy(target) then return Notify(src, 'Persoana e deja tinuta de altcineva.', 'error') end
    if GetPlayerRoutingBucket(src) ~= GetPlayerRoutingBucket(target) or not near(src, target) then return Notify(src, 'Stai langa el (maxim 3 metri).', 'error') end
    -- carat pe umar / in spate: fara acceptare; cel luat scrie /carry (sau /carry spate) ca sa coboare
    if kind == 'carry' or kind == 'back' then
        start(src, target, kind)
        if not isDown(target) then
            Notify(target, ('%s te-a luat %s. Scrie /carry ca sa cobori.'):format(Players[src].name, kind == 'back' and 'in spate' or 'pe umar'), 'info')
        end
        return
    end
    -- ostatic: fara cerere daca are catuse
    if kind == 'hostage' and Player(target).state.csCuffed then return start(src, target, kind) end
    Ask[target] = { from = src, kind = kind, untilAt = os.time() + 12 }
    TriggerClientEvent('consta:carryAsk', target, { from = src, name = Players[src].name, kind = kind })
    Notify(src, 'Ai trimis cererea. Asteapta sa accepte (Y).', 'info')
end)

RegisterNetEvent('consta:carryAnswer', function(ok)
    local t = source
    local a = Ask[t]
    Ask[t] = nil
    if not a or a.untilAt < os.time() or not Players[a.from] then return end
    if not ok then return Notify(a.from, 'A refuzat.', 'error') end
    if busy(a.from) or busy(t) or not near(a.from, t, 4.5) then return end
    start(a.from, t, a.kind)
end)

RegisterNetEvent('consta:carryStop', function(how) CarryStop(source, how == 'shove' and 'shove' or 'cmd') end)

-- ostatic NPC: doar ne notam (pedestrul il tine clientul), pentru apelul de la poliție si stele
RegisterNetEvent('consta:hostageNpc', function(on)
    local src = source
    if not Players[src] then return end
    if on then
        Hold[src] = { kind = 'hostage', npc = true }
        if AddHeat then AddHeat(src, 3) end
        TriggerEvent('consta:dispatch', { kind = 'hostage', src = src, coords = GetEntityCoords(GetPlayerPed(src)), masked = GetPedDrawableVariation(GetPlayerPed(src), 1) > 0, heat = 6 })
    elseif Hold[src] and Hold[src].npc then
        Hold[src] = nil
    end
end)

AddEventHandler('playerDropped', function()
    local src = source
    Ask[src] = nil
    if busy(src) then CarryStop(src, 'drop') end
end)

-- verificare: daca se despart (teleport, masina), se opreste
CreateThread(function()
    while true do
        Wait(2000)
        for holder, h in pairs(Hold) do
            if h.other and (not GetPlayerName(h.other) or not GetPlayerName(holder) or not near(holder, h.other, 6.0)) then CarryStop(holder, 'far') end
        end
    end
end)
