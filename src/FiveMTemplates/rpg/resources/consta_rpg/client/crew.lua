-- ============================================================
--  0.14.0: echipa NPC pe client. Oamenii tai te urmeaza, lupta langa tine, soferul te duce unde vrei.
-- ============================================================
local members = {}   -- [id] = { ped, car, blip, role }
local hired = {}     -- [id] = secunde ramase (la sync)

local function roleDef(id) for _, r in ipairs(Config.Crew.roles) do if r.id == id then return r end end end

local function loadModel(m)
    local h = GetHashKey(m)
    RequestModel(h)
    local t = GetGameTimer()
    while not HasModelLoaded(h) and GetGameTimer() - t < 5000 do Wait(0) end
    return HasModelLoaded(h) and h or nil
end

local function remove(id)
    local m = members[id]
    if not m then return end
    if m.blip and DoesBlipExist(m.blip) then RemoveBlip(m.blip) end
    if m.ped and DoesEntityExist(m.ped) then SetEntityAsMissionEntity(m.ped, true, true) DeletePed(m.ped) end
    if m.car and DoesEntityExist(m.car) then SetEntityAsMissionEntity(m.car, true, true) DeleteVehicle(m.car) end
    members[id] = nil
end

local function setupPed(ped, r, follow)
    SetEntityAsMissionEntity(ped, true, true)
    SetPedRelationshipGroupHash(ped, GetPedRelationshipGroupHash(PlayerPedId()))
    SetEntityMaxHealth(ped, r.health or 200)
    SetEntityHealth(ped, r.health or 200)
    SetPedArmour(ped, r.armor or 0)
    GiveWeaponToPed(ped, GetHashKey(r.weapon or 'WEAPON_PISTOL'), 999, false, true)
    SetPedCombatAbility(ped, 2)
    SetPedCombatRange(ped, 1)
    SetPedAccuracy(ped, 55)
    SetPedFleeAttributes(ped, 0, false)
    SetPedCombatAttributes(ped, 46, true)
    SetPedCombatAttributes(ped, 5, true)
    SetPedCanRagdollFromPlayerImpact(ped, false)
    SetPedDropsWeaponsWhenDead(ped, false)
    if follow then
        local grp = GetPedGroupIndex(PlayerPedId())
        SetPedAsGroupMember(ped, grp)
        SetPedNeverLeavesGroup(ped, true)
        SetGroupSeparationRange(grp, 120.0)
    end
end

local function addBlip(ent, label)
    local b = AddBlipForEntity(ent)
    SetBlipSprite(b, 1) SetBlipColour(b, 3) SetBlipScale(b, 0.7)
    BeginTextCommandSetBlipName('STRING') AddTextComponentSubstringPlayerName('Echipa: ' .. label) EndTextCommandSetBlipName(b)
    return b
end

local function spawnFoot(id, r)
    local h = loadModel(r.model)
    if not h then return end
    local me = PlayerPedId()
    local pos = GetOffsetFromEntityInWorldCoords(me, math.random(-4, 4) + 0.0, -9.0, 0.0)
    local ok, z = GetGroundZFor_3dCoord(pos.x, pos.y, pos.z + 5.0, false)
    local ped = CreatePed(4, h, pos.x, pos.y, ok and z or pos.z, GetEntityHeading(me), true, false)
    SetModelAsNoLongerNeeded(h)
    setupPed(ped, r, true)
    members[id] = { ped = ped, role = r, blip = addBlip(ped, r.label) }
end

-- soferul vine cu masina pana la tine
local function driveTo(m, target, speed)
    if not (m.ped and m.car and DoesEntityExist(m.car)) then return end
    TaskVehicleDriveToCoordLongrange(m.ped, m.car, target.x, target.y, target.z, speed or 30.0, 786988, 8.0)
end

local function spawnDriver(id, r)
    local h, ch = loadModel(r.model), loadModel(r.car or 'kuruma2')
    if not h or not ch then return end
    local me = GetEntityCoords(PlayerPedId())
    local ok, node, heading = GetNthClosestVehicleNodeWithHeading(me.x, me.y, me.z, 12, 0, 0, 0)
    if not ok then node, heading = me + vector3(10.0, 0.0, 0.0), 0.0 end
    local car = CreateVehicle(ch, node.x, node.y, node.z, heading, true, false)
    SetModelAsNoLongerNeeded(ch)
    SetVehicleOnGroundProperly(car)
    SetEntityAsMissionEntity(car, true, true)
    SetVehicleDoorsLocked(car, 1)
    SetVehicleMod(car, 16, 4, false) -- blindaj
    local ped = CreatePedInsideVehicle(car, 4, h, -1, true, false)
    SetModelAsNoLongerNeeded(h)
    setupPed(ped, r, false)
    SetBlockingOfNonTemporaryEvents(ped, true)
    SetDriverAbility(ped, 1.0)
    SetDriverAggressiveness(ped, 0.6)
    local m = { ped = ped, car = car, role = r, blip = addBlip(car, r.label) }
    members[id] = m
    driveTo(m, me, 25.0)
end

local function spawn(id)
    local r = roleDef(id)
    if not r or members[id] or not LoggedIn then return end
    if r.car then spawnDriver(id, r) else spawnFoot(id, r) end
end

RegisterNetEvent('consta:crewSync', function(list)
    local keep = {}
    hired = {}
    for _, x in ipairs(list or {}) do keep[x.id] = true hired[x.id] = x.left end
    for id in pairs(members) do if not keep[id] then remove(id) end end
    for id in pairs(keep) do CreateThread(function() spawn(id) end) end
end)

-- cheama soferul la tine
function CrewCallDriver()
    local m = members.driver
    if not m then return ClientNotify('Nu ai sofer in echipa. Il angajezi din Y › Echipa mea.', 'error') end
    driveTo(m, GetEntityCoords(PlayerPedId()), 30.0)
    ClientNotify('Soferul vine spre tine. Urca in spate (F) si pune un punct pe harta.', 'info')
end
RegisterCommand('sofer', CrewCallDriver, false)

-- paza: morti, prea departe, soferul care te duce
CreateThread(function()
    local wasIn = false
    while true do
        Wait(1000)
        local me = PlayerPedId()
        local myPos = GetEntityCoords(me)
        for id, m in pairs(members) do
            if not DoesEntityExist(m.ped) or IsEntityDead(m.ped) then
                TriggerServerEvent('consta:crewDied', id)
                remove(id)
            elseif not m.car then
                -- pe jos: daca ramane prea departe (ai condus repede), apare langa tine
                if #(GetEntityCoords(m.ped) - myPos) > 140.0 and not IsPedInAnyVehicle(m.ped, false) then
                    local p = GetOffsetFromEntityInWorldCoords(me, 2.0, -6.0, 0.0)
                    SetEntityCoords(m.ped, p.x, p.y, p.z, false, false, false, false)
                end
            elseif DoesEntityExist(m.car) then
                local inCar = GetVehiclePedIsIn(me, false) == m.car and GetPedInVehicleSeat(m.car, -1) == m.ped
                local wp = IsWaypointActive() and GetBlipInfoIdCoord(GetFirstBlipInfoId(8)) or nil
                if inCar and not wasIn then
                    if wp then
                        m.lastWp = wp
                        driveTo(m, vector3(wp.x, wp.y, wp.z), 40.0)
                        ClientNotify('Soferul: "Te duc la punctul de pe harta."', 'info')
                    elseif GetPlayerWantedLevel(PlayerId()) > 0 then
                        TaskVehicleDriveWander(m.ped, m.car, 45.0, 786468)
                        ClientNotify('Soferul: "Tine-te bine, scapam de ei!"', 'info')
                    else
                        ClientNotify('Soferul: "Unde mergem? Pune un punct pe harta."', 'info')
                    end
                elseif inCar and wp and (not m.lastWp or #(vector3(wp.x, wp.y, 0.0) - vector3(m.lastWp.x, m.lastWp.y, 0.0)) > 5.0) then
                    -- ai pus un punct nou pe harta din masina
                    m.lastWp = wp
                    driveTo(m, vector3(wp.x, wp.y, wp.z), 40.0)
                    ClientNotify('Soferul: "Am inteles, schimbam directia."', 'info')
                end
                wasIn = inCar
            end
        end
    end
end)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    for id in pairs(members) do remove(id) end
end)

-- meniul echipei
RegisterNetEvent('consta:crewMenu', function(d)
    d.driverOut = members.driver ~= nil
    Nui('crewMenu', d)
    OpenFocus()
end)
RegisterNUICallback('crewHire', function(d, cb) TriggerServerEvent('consta:crewHire', d.id) cb('ok') end)
RegisterNUICallback('crewDismiss', function(d, cb) TriggerServerEvent('consta:crewDismiss', d.id) cb('ok') end)
RegisterNUICallback('crewCall', function(_, cb) CloseFocus() CrewCallDriver() cb('ok') end)
