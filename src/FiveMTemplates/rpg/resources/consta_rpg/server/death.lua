-- ============================================================
--  0.5.0: moarte, spital, chemat medic, reanimare cu trusa medicala, /revive
-- ============================================================
Dead = {}                 -- [src] = { at = os.time() }
local medicCd = {}

local function nearestHospital(pos)
    local best, bd
    for _, h in ipairs(Config.Death.hospitals) do
        local d = #(pos - vector3(h.coords.x, h.coords.y, h.coords.z))
        if not bd or d < bd then best, bd = h, d end
    end
    return best
end

RegisterNetEvent('consta:died', function(killer)
    local src = source
    local p = Players[src]
    if not p or Dead[src] then return end
    Dead[src] = { at = os.time() }
    p.data.stats.deaths = (p.data.stats.deaths or 0) + 1
    killer = tonumber(killer)
    if killer and killer ~= src and Players[killer] then
        local k = Players[killer]
        k.data.stats.kills = (k.data.stats.kills or 0) + 1
        TriggerClientEvent('consta:feed', -1, { killer = k.name, victim = p.name })
    end
end)

RegisterNetEvent('consta:respawn', function()
    local src = source
    local p = Players[src]
    local st = Dead[src]
    if not p or not st then return end
    if os.time() - st.at < Config.Death.respawnWait - 1 then return end
    Dead[src] = nil
    local pos = GetEntityCoords(GetPlayerPed(src))
    local h = nearestHospital(pos)
    local cost, paid = Config.Death.cost, 'gratuit'
    local d = p.data
    if d.money >= cost then d.money = d.money - cost paid = FormatMoney(cost) .. Config.Currency
    elseif (d.bank or 0) >= cost then d.bank = d.bank - cost paid = FormatMoney(cost) .. Config.Currency .. ' din banca' end
    SavePlayer(src)
    SendData(src)
    TriggerClientEvent('consta:respawnAt', src, h.coords, h.name, paid)
end)

RegisterNetEvent('consta:callMedic', function()
    local src = source
    local p = Players[src]
    if not p or not Dead[src] then return end
    if (medicCd[src] or 0) > os.time() then return Notify(src, 'Ai chemat deja un medic. Asteapta putin.', 'error') end
    medicCd[src] = os.time() + Config.Death.medicCooldown
    local pos = GetEntityCoords(GetPlayerPed(src))
    local sent = 0
    for _, s in ipairs(GetPlayers()) do
        local id = tonumber(s)
        if id ~= src and Players[id] then
            local medic = JobName and JobName(id) == 'paramedic'
            local staff = Player(id).state.csDuty
            if medic or staff or (Players[id].data.inv.medkit or 0) > 0 then
                TriggerClientEvent('consta:medicCall', id, { id = src, name = p.name, x = pos.x, y = pos.y, z = pos.z, medic = medic })
                sent = sent + 1
            end
        end
    end
    Notify(src, sent > 0 and ('Semnalul a plecat la %d %s. Rezista!'):format(sent, sent == 1 and 'jucator' or 'jucatori') or 'Nu e nimeni cu trusa medicala online acum.', sent > 0 and 'success' or 'error')
end)

local function revive(target, by)
    Dead[target] = nil
    TriggerClientEvent('consta:revived', target, by)
end

RegisterNetEvent('consta:reviveTarget', function(target)
    local src = source
    target = tonumber(target)
    if not Players[src] or not target or not Dead[target] or Dead[src] then return end
    if #(GetEntityCoords(GetPlayerPed(src)) - GetEntityCoords(GetPlayerPed(target))) > 3.5 then return Notify(src, 'Apropie-te de el.', 'error') end
    if not RemoveItem(src, 'medkit', 1) then return Notify(src, 'Iti trebuie o trusa medicala.', 'error') end
    revive(target, Players[src].name)
    local onJob = JobName and JobName(src) == 'paramedic'
    AddMoney(src, Config.Death.reviveMoney * (onJob and 2 or 1))
    AddXP(src, Config.Death.reviveXp, 'Reanimare')
    Notify(src, ('L-ai reanimat pe %s!'):format(Players[target].name), 'success')
end)

RegisterCommand('revive', function(src, args)
    if src ~= 0 and not HasRank(src, 'admin') then return Notify(src, 'Nu ai drept de admin.', 'error') end
    local id = tonumber(args[1]) or src
    if not Players[id] then return end
    revive(id, src == 0 and 'Consola' or Players[src].name)
    if src ~= 0 then Notify(src, 'L-ai reanimat pe ' .. Players[id].name .. '.', 'success') end
end, false)

AddEventHandler('playerDropped', function() Dead[source] = nil medicCd[source] = nil end)
