-- ============================================================
--  0.5.0: evenimentele live pe client (blip-uri, avion + lada, blindat, zona KOTH)
-- ============================================================
InKoth = false
local Ev = nil            -- evenimentul curent
local blips = {}

local function clearBlips()
    for _, b in ipairs(blips) do if DoesBlipExist(b) then RemoveBlip(b) end end
    blips = {}
end

local function addBlips(x, y, z, sprite, color, label, radius)
    if radius then
        local r = AddBlipForRadius(x, y, z, radius)
        SetBlipColour(r, color) SetBlipAlpha(r, 90)
        blips[#blips + 1] = r
    end
    local b = AddBlipForCoord(x, y, z)
    SetBlipSprite(b, sprite) SetBlipColour(b, color) SetBlipScale(b, 1.15) SetBlipFlashes(b, true)
    BeginTextCommandSetBlipName('STRING') AddTextComponentSubstringPlayerName(label) EndTextCommandSetBlipName(b)
    SetBlipRoute(b, false)
    blips[#blips + 1] = b
    return b
end

local function loadModel(m)
    local h = type(m) == 'number' and m or GetHashKey(m)
    if not IsModelInCdimage(h) then return nil end
    RequestModel(h)
    local t = GetGameTimer()
    while not HasModelLoaded(h) and GetGameTimer() - t < 4000 do Wait(0) end
    return HasModelLoaded(h) and h or nil
end

local function cleanup()
    if not Ev then return end
    for _, e in ipairs(Ev.objs or {}) do if DoesEntityExist(e) then DeleteEntity(e) end end
    -- blindatul si paza le sterge doar gazda
    if Ev.host then
        for _, e in ipairs(Ev.hostEnts or {}) do if DoesEntityExist(e) then SetEntityAsMissionEntity(e, true, true) DeleteEntity(e) end end
    end
    clearBlips()
    InKoth = false
    Nui('arena', false)   -- tabela de pe HUD (refolosita)
    Nui('liveBoard', false)
    Ev = nil
end

RegisterNetEvent('consta:eventBanner', function(d)
    Nui('eventBanner', d)
    PlaySoundFrontend(-1, 'Event_Start_Text', 'GTAO_FM_Events_Soundset', true)
end)

RegisterNetEvent('consta:liveStart', function(d)
    cleanup()
    Ev = { kind = d.kind, label = d.label, c = vector3(d.x, d.y, d.z), w = d.w or 0.0, radius = d.radius, ends = GetGameTimer() + (d.left or 300) * 1000, objs = {} }
    if d.kind == 'airdrop' then
        Ev.landAt = GetGameTimer() + (d.fall or 0) * 1000
        Ev.fall = d.fall or 0
        Ev.late = d.late
        addBlips(d.x, d.y, d.z, 94, 46, 'Lada legendara', 80.0)
    elseif d.kind == 'convoy' then
        addBlips(d.x, d.y, d.z, 67, 1, 'Transport de valori', 70.0)
    elseif d.kind == 'koth' then
        addBlips(d.x, d.y, d.z, 437, 27, 'King of the Hill', d.radius)
    end
end)

RegisterNetEvent('consta:liveEnd', function() cleanup() end)

-- ---------------- airdrop: avion + lada cu parasuta ----------------
local function airdropVisual()
    local c = Ev.c
    local fall = Ev.fall
    -- avionul trece pe deasupra (doar la tine, nu e in retea)
    if fall > 4 and not Ev.late then
        local ph = loadModel('titan')
        if ph then
            local dir = math.random() * math.pi * 2
            local sx, sy = c.x - math.cos(dir) * 900.0, c.y - math.sin(dir) * 900.0
            local plane = CreateVehicle(ph, sx, sy, c.z + 260.0, math.deg(dir) - 90.0, false, false)
            SetEntityHasGravity(plane, false)
            SetVehicleEngineOn(plane, true, true, false)
            ControlLandingGear(plane, 3)
            SetEntityInvincible(plane, true)
            SetModelAsNoLongerNeeded(ph)
            Ev.objs[#Ev.objs + 1] = plane
            CreateThread(function()
                local t0 = GetGameTimer()
                while Ev and DoesEntityExist(plane) and GetGameTimer() - t0 < 30000 do
                    SetEntityVelocity(plane, math.cos(dir) * 75.0, math.sin(dir) * 75.0, 0.0)
                    Wait(0)
                end
                if DoesEntityExist(plane) then DeleteEntity(plane) end
            end)
        end
    end
    local ch = loadModel('prop_drop_crate_01')
    local pch = loadModel('p_cargo_chute_s')
    if not ch then return end
    local found, gz = GetGroundZFor_3dCoord(c.x, c.y, c.z + 100.0, false)
    local ground = found and gz or c.z
    local crate = CreateObject(ch, c.x, c.y, ground + 220.0, false, false, false)
    FreezeEntityPosition(crate, true)
    SetEntityLodDist(crate, 1000)
    Ev.objs[#Ev.objs + 1] = crate
    Ev.crate = crate
    local chute
    if pch then
        chute = CreateObject(pch, c.x, c.y, ground + 223.0, false, false, false)
        AttachEntityToEntity(chute, crate, 0, 0.0, 0.0, 0.1, 0.0, 0.0, 0.0, false, false, false, false, 2, true)
        SetEntityLodDist(chute, 1000)
        Ev.objs[#Ev.objs + 1] = chute
    end
    local smokeFx = false
    CreateThread(function()
        while Ev and DoesEntityExist(crate) do
            local left = (Ev.landAt - GetGameTimer()) / 1000
            if left <= 0 then
                SetEntityCoords(crate, c.x, c.y, ground, false, false, false, false)
                PlaceObjectOnGroundProperly(crate)
                if chute and DoesEntityExist(chute) then DeleteEntity(chute) end
                if not smokeFx then
                    smokeFx = true
                    RequestNamedPtfxAsset('core')
                    while not HasNamedPtfxAssetLoaded('core') do Wait(0) end
                    UseParticleFxAssetNextCall('core')
                    StartParticleFxLoopedAtCoord('exp_grd_flare', c.x, c.y, ground + 0.2, 0.0, 0.0, 0.0, 1.5, false, false, false, false)
                end
                break
            end
            local k = math.max(0.0, left / math.max(1, fall))
            SetEntityCoords(crate, c.x, c.y, ground + 220.0 * k, false, false, false, false)
            SetEntityRotation(crate, 0.0, 0.0, (GetGameTimer() / 40) % 360, 2, true)
            Wait(0)
        end
    end)
end

-- ---------------- convoy: gazda face blindatul si paza ----------------
RegisterNetEvent('consta:convoySpawn', function(d)
    if not Ev or Ev.kind ~= 'convoy' then return end
    Ev.host = true
    Ev.hostEnts = {}
    local vh, gh = loadModel(d.vehicle), loadModel(d.model)
    if not vh or not gh then return end
    -- blindatul sta pe cel mai apropiat drum (punctele sunt la banci; altfel aparea in cladire)
    RequestCollisionAtCoord(d.x, d.y, d.z)
    local ok, node, nh = GetClosestVehicleNodeWithHeading(d.x, d.y, d.z, 1, 3.0, 0)
    if ok and node and #(vector3(d.x, d.y, d.z) - node) < 60.0 then
        -- pe marginea drumului (dreapta), nu in mijloc
        local r = math.rad(nh)
        d.x, d.y, d.z, d.w = node.x + math.cos(r) * 2.6, node.y + math.sin(r) * 2.6, node.z + 0.5, nh
    end
    local veh = CreateVehicle(vh, d.x, d.y, d.z, d.w, true, false)
    SetVehicleOnGroundProperly(veh)
    SetVehicleDoorsLocked(veh, 2)
    SetVehicleEngineOn(veh, false, true, true)
    SetEntityAsMissionEntity(veh, true, true)
    FreezeEntityPosition(veh, true)
    Ev.hostEnts[#Ev.hostEnts + 1] = veh
    AddRelationshipGroup('CS_CONVOY')
    local grp = GetHashKey('CS_CONVOY')
    SetRelationshipBetweenGroups(5, grp, GetHashKey('PLAYER'))
    SetRelationshipBetweenGroups(5, GetHashKey('PLAYER'), grp)
    local nets = {}
    for i = 1, d.guards do
        local a = (i / d.guards) * math.pi * 2
        local ped = CreatePed(4, gh, d.x + math.cos(a) * 4.0, d.y + math.sin(a) * 4.0, d.z, d.w, true, true)
        SetEntityAsMissionEntity(ped, true, true)
        SetPedRelationshipGroupHash(ped, grp)
        GiveWeaponToPed(ped, GetHashKey(d.weapon), 300, false, true)
        SetPedArmour(ped, 100)
        SetEntityMaxHealth(ped, 300) SetEntityHealth(ped, 300)
        SetPedAccuracy(ped, 35)
        SetPedCombatAbility(ped, 2)
        SetPedCombatRange(ped, 2)
        SetPedCombatMovement(ped, 2)
        SetPedDropsWeaponsWhenDead(ped, false)
        SetPedFleeAttributes(ped, 0, false)
        SetPedCombatAttributes(ped, 46, true)
        TaskGuardCurrentPosition(ped, 15.0, 15.0, true)
        Ev.hostEnts[#Ev.hostEnts + 1] = ped
        nets[#nets + 1] = PedToNet(ped)
    end
    SetModelAsNoLongerNeeded(vh) SetModelAsNoLongerNeeded(gh)
    TriggerServerEvent('consta:convoySpawned', VehToNet(veh), nets)
end)

RegisterNetEvent('consta:convoyInfo', function(d)
    if not Ev or Ev.kind ~= 'convoy' then return end
    Ev.vehNet, Ev.guardNets = d.veh, d.guards
end)
RegisterNetEvent('consta:convoyCleared', function()
    if Ev and Ev.kind == 'convoy' then Ev.cleared = true end
end)

-- ---------------- KOTH: tabela pe HUD ----------------
RegisterNetEvent('consta:kothBoard', function(d)
    if not Ev or Ev.kind ~= 'koth' then return end
    local rows = {}
    for _, r in ipairs(d.list) do rows[#rows + 1] = { name = r.name, sc = r.pts .. 's' } end
    Nui('liveBoard', { kicker = 'EVENIMENT LIVE', title = 'King of the Hill', left = d.left, rows = rows,
        hint = InKoth and 'Esti in zona: fiecare secunda conteaza. PvP pornit!' or 'Intra in cercul de pe harta ca sa strangi puncte' })
end)

-- ---------------- bucla principala ----------------
CreateThread(function()
    local convoyAsked, holdStart = false, nil
    while true do
        local sleep = 500
        if Ev then
            local ped = PlayerPedId()
            local pos = GetEntityCoords(ped)
            local d = #(pos - Ev.c)
            if Ev.kind == 'airdrop' then
                if not Ev.crate and d < 1200.0 then airdropVisual() end
                if Ev.crate then
                    sleep = d < 200 and 0 or 300
                    if GetGameTimer() >= Ev.landAt and d < 120 then
                        DrawMarker(2, Ev.c.x, Ev.c.y, Ev.c.z + 2.0, 0, 0, 0, 0, 0, 0, 0.7, 0.7, 0.7, 255, 194, 75, 210, true, true, 2, false, nil, nil, false)
                        if d < 3.5 then
                            HelpText('~INPUT_CONTEXT~ Deschide lada legendara')
                            if IsControlJustReleased(0, 38) then TriggerServerEvent('consta:airdropClaim') end
                        end
                    end
                end
            elseif Ev.kind == 'convoy' then
                if not convoyAsked and d < 200.0 then convoyAsked = true TriggerServerEvent('consta:convoyNear') end
                if Ev.vehNet and NetworkDoesNetworkIdExist(Ev.vehNet) then
                    local veh = NetToVeh(Ev.vehNet)
                    if DoesEntityExist(veh) then
                        local rear = GetOffsetFromEntityInWorldCoords(veh, 0.0, -4.2, 0.0)
                        local dr = #(pos - rear)
                        if dr < 60 then
                            sleep = 0
                            if Ev.cleared then
                                DrawMarker(1, rear.x, rear.y, rear.z - 1.0, 0, 0, 0, 0, 0, 0, 1.4, 1.4, 0.5, 255, 194, 75, 140, false, false, 2, false, nil, nil, false)
                                if dr < 2.0 then
                                    if IsControlPressed(0, 38) then
                                        holdStart = holdStart or GetGameTimer()
                                        local p = (GetGameTimer() - holdStart) / (Config.LiveEvents.convoy.holdTime * 1000)
                                        HelpText(('Golesti blindatul... %d%%'):format(math.floor(math.min(1, p) * 100)))
                                        if p >= 1 then holdStart = nil TriggerServerEvent('consta:convoyLoot') Wait(1000) end
                                    else
                                        holdStart = nil
                                        HelpText('Tine apasat ~INPUT_CONTEXT~ ca sa golesti blindatul')
                                    end
                                end
                            end
                        end
                    end
                end
            elseif Ev.kind == 'koth' then
                local inside = d <= (Ev.radius or 35.0) and not IsPedInAnyVehicle(ped, false)
                if inside ~= InKoth then
                    InKoth = inside
                    ClientNotify(inside and 'Ai intrat in zona KOTH: PvP pornit, strangi puncte!' or 'Ai iesit din zona KOTH.', inside and 'gold' or 'info')
                end
                if d < (Ev.radius or 35) + 120 then
                    sleep = 0
                    local r = (Ev.radius or 35.0) * 2
                    DrawMarker(1, Ev.c.x, Ev.c.y, Ev.c.z - 2.0, 0, 0, 0, 0, 0, 0, r, r, 3.0, 175, 110, 255, 60, false, false, 2, false, nil, nil, false)
                end
            end
        else
            convoyAsked, holdStart = false, nil
        end
        Wait(sleep)
    end
end)

AddEventHandler('onResourceStop', function(res) if res == GetCurrentResourceName() then cleanup() end end)
