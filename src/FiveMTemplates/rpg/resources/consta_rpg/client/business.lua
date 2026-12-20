-- ============================================================
--  0.14.0: afaceri pe client: blipuri, marcaje, meniul afacerii si atacurile de aparat
-- ============================================================
local owned = {}
local blips = {}
local raid = nil      -- { id, coords, untilAt, peds = {}, blip, spawned }

local function bdef(id) for _, b in ipairs(Config.Business.list) do if b.id == id then return b end end end

local function drawBlips()
    for _, b in pairs(blips) do if DoesBlipExist(b) then RemoveBlip(b) end end
    blips = {}
    for _, b in ipairs(Config.Business.list) do
        local bl = AddBlipForCoord(b.coords.x, b.coords.y, b.coords.z)
        SetBlipSprite(bl, b.blip or 475)
        SetBlipColour(bl, owned[b.id] and 5 or 4)
        SetBlipScale(bl, owned[b.id] and 0.85 or 0.65)
        SetBlipAsShortRange(bl, not owned[b.id])
        BeginTextCommandSetBlipName('STRING')
        AddTextComponentSubstringPlayerName((owned[b.id] and 'Afacerea ta: ' or 'De vanzare: ') .. b.name)
        EndTextCommandSetBlipName(bl)
        blips[b.id] = bl
    end
end

RegisterNetEvent('consta:bizOwned', function(map)
    owned = {}
    for id in pairs(map or {}) do owned[id] = true end
    drawBlips()
end)

RegisterNetEvent('consta:bizMenu', function(d)
    local pos = GetEntityCoords(PlayerPedId())
    for _, row in ipairs(d.list) do row.here = #(pos - vector3(row.coords.x, row.coords.y, row.coords.z)) < 8.0 end
    Nui('bizMenu', d)
end)

RegisterNUICallback('bizAct', function(d, cb)
    cb('ok')
    local act, id = tostring(d.act or ''), tostring(d.id or '')
    if act == 'buy' then TriggerServerEvent('consta:bizBuy', id)
    elseif act == 'collect' then TriggerServerEvent('consta:bizCollect', id)
    elseif act == 'sell' then TriggerServerEvent('consta:bizSell', id)
    elseif act == 'upgrade' then TriggerServerEvent('consta:bizUpgrade', id, tostring(d.up or ''))
    elseif act == 'launder' then CloseFocus() TriggerServerEvent('consta:launder')
    elseif act == 'raidgps' then CloseFocus()
    elseif act == 'gps' then
        local b = bdef(id)
        if b then SetNewWaypoint(b.coords.x, b.coords.y) ClientNotify('GPS setat: ' .. b.name, 'info') end
    end
end)

-- marcajul de la usa afacerii
CreateThread(function()
    while true do
        local sleep = 800
        if LoggedIn and not MenuOpen and not InArena and not InRaid then
            local pos = GetEntityCoords(PlayerPedId())
            for _, b in ipairs(Config.Business.list) do
                local d = #(pos - b.coords)
                if d < 20.0 then
                    sleep = 0
                    local c = owned[b.id] and { 255, 194, 75 } or { 169, 180, 198 }
                    DrawMarker(29, b.coords.x, b.coords.y, b.coords.z + 0.2, 0, 0, 0, 0, 0, 0, 0.7, 0.7, 0.7, c[1], c[2], c[3], 170, true, true, 2, false, nil, nil, false)
                    if d < 1.8 and not IsPedInAnyVehicle(PlayerPedId(), false) then
                        HelpText(owned[b.id] and ('~INPUT_CONTEXT~ ' .. b.name .. ' (iei banii, upgrade-uri)') or ('~INPUT_CONTEXT~ ' .. b.name .. ': de vanzare'))
                        if IsControlJustReleased(0, 38) then OpenHub('business') end
                    end
                end
            end
        end
        Wait(sleep)
    end
end)

-- ---------------- atacuri ----------------
local function cleanupRaid()
    if not raid then return end
    for _, p in ipairs(raid.peds) do
        local b = GetBlipFromEntity(p)
        if b ~= 0 then RemoveBlip(b) end
        if DoesEntityExist(p) then SetEntityAsNoLongerNeeded(p) end
    end
    if raid.blip and DoesBlipExist(raid.blip) then RemoveBlip(raid.blip) end
    Nui('bizRaid', { on = false })
    raid = nil
end

RegisterNetEvent('consta:bizRaid', function(d)
    cleanupRaid()
    local c = vector3(d.coords.x, d.coords.y, d.coords.z)
    raid = { id = d.id, name = d.name, coords = c, untilAt = GetGameTimer() + d.time * 1000, peds = {}, n = d.enemies, models = d.models }
    raid.blip = AddBlipForRadius(c.x, c.y, c.z, 60.0)
    SetBlipColour(raid.blip, 1) SetBlipAlpha(raid.blip, 120) SetBlipFlashes(raid.blip, true)
    SetNewWaypoint(c.x, c.y)
    PlaySoundFrontend(-1, 'CHECKPOINT_MISSED', 'HUD_MINI_GAME_SOUNDSET', true)
    ClientNotify(('%s e atacata! Ai %d minute sa ajungi si sa scapi de ei, altfel fura din seif.'):format(d.name, math.floor(d.time / 60)), 'error')
    Nui('bizRaid', { on = true, name = d.name, left = d.time, total = d.enemies, alive = d.enemies })
end)

RegisterNetEvent('consta:bizRaidEnd', function() cleanupRaid() end)

local function spawnEnemies()
    AddRelationshipGroup('CS_BIZRAID')
    local grp = GetHashKey('CS_BIZRAID')
    SetRelationshipBetweenGroups(5, grp, GetHashKey('PLAYER'))
    SetRelationshipBetweenGroups(5, GetHashKey('PLAYER'), grp)
    local guns = { 'WEAPON_PISTOL', 'WEAPON_MICROSMG', 'WEAPON_SAWNOFFSHOTGUN' }
    for i = 1, raid.n do
        local m = GetHashKey(raid.models[math.random(#raid.models)])
        RequestModel(m)
        local t = GetGameTimer()
        while not HasModelLoaded(m) and GetGameTimer() - t < 4000 do Wait(0) end
        local a = math.random() * math.pi * 2
        local r = math.random(6, 14) + 0.0
        local x, y = raid.coords.x + math.cos(a) * r, raid.coords.y + math.sin(a) * r
        local ok, z = GetGroundZFor_3dCoord(x, y, raid.coords.z + 10.0, false)
        local ped = CreatePed(4, m, x, y, ok and z or raid.coords.z, 0.0, true, false)
        SetModelAsNoLongerNeeded(m)
        SetPedRelationshipGroupHash(ped, grp)
        GiveWeaponToPed(ped, GetHashKey(guns[math.random(#guns)]), 250, false, true)
        SetPedArmour(ped, 40)
        SetPedAccuracy(ped, 35)
        SetPedCombatAbility(ped, 1)
        SetPedFleeAttributes(ped, 0, false)
        SetPedCombatAttributes(ped, 46, true)
        TaskCombatPed(ped, PlayerPedId(), 0, 16)
        local bl = AddBlipForEntity(ped)
        SetBlipColour(bl, 1) SetBlipScale(bl, 0.7)
        raid.peds[#raid.peds + 1] = ped
    end
end

CreateThread(function()
    while true do
        Wait(500)
        if raid then
            local left = math.max(0, math.floor((raid.untilAt - GetGameTimer()) / 1000))
            local pos = GetEntityCoords(PlayerPedId())
            if not raid.spawned and #(pos - raid.coords) < 120.0 then
                raid.spawned = true
                ClientNotify('Atacatorii sunt acolo. Scapa de toti!', 'error')
                spawnEnemies()
            end
            local alive = raid.n
            if raid.spawned then
                alive = 0
                for _, p in ipairs(raid.peds) do if DoesEntityExist(p) and not IsEntityDead(p) then alive = alive + 1 end end
                if alive == 0 and not raid.won then
                    raid.won = true
                    TriggerServerEvent('consta:bizRaidWin')
                end
            end
            if raid then Nui('bizRaid', { on = true, name = raid.name, left = left, total = raid.n, alive = alive }) end
        end
    end
end)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() or not raid then return end
    for _, p in ipairs(raid.peds) do if DoesEntityExist(p) then DeletePed(p) end end
end)
