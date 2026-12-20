-- ============================================================
--  0.5.0: cand mori (in afara arenei si raidului): ecran nou, spital sau medic
--  E = spital (dupa cateva secunde) · G = cheama un medic
--  + nivel nou cinematic (camera se roteste in jurul tau)
-- ============================================================
Dead = false
local deadAt = 0
local medicBlips = {}

local WEAPON_NAMES = {}
CreateThread(function()
    for _, w in pairs(Config.Weapons) do WEAPON_NAMES[GetHashKey(w.hash)] = w.label end
    WEAPON_NAMES[GetHashKey('WEAPON_RUN_OVER_BY_CAR')] = 'Calcat de masina'
    WEAPON_NAMES[GetHashKey('WEAPON_RAMMED_BY_CAR')] = 'Lovit de masina'
    WEAPON_NAMES[GetHashKey('WEAPON_FALL')] = 'Cazatura'
    WEAPON_NAMES[GetHashKey('WEAPON_DROWNING')] = 'Inec'
    WEAPON_NAMES[GetHashKey('WEAPON_EXPLOSION')] = 'Explozie'
    WEAPON_NAMES[GetHashKey('WEAPON_FIRE')] = 'Foc'
    WEAPON_NAMES[GetHashKey('WEAPON_UNARMED')] = 'Pumni'
    WEAPON_NAMES[GetHashKey('WEAPON_COMBATMG')] = 'Mitraliera'
end)

-- spawnmanager nu ne mai invie singur (dupa primul spawn); ne ocupam noi
local function noAutoSpawn() pcall(function() exports.spawnmanager:setAutoSpawn(false) end) end
AddEventHandler('playerSpawned', function() SetTimeout(500, noAutoSpawn) end)
CreateThread(function()
    while not NetworkIsPlayerActive(PlayerId()) do Wait(500) end
    Wait(3000)
    noAutoSpawn()
end)

local function resurrect(c, health)
    local ped = PlayerPedId()
    DoScreenFadeOut(400)
    Wait(450)
    NetworkResurrectLocalPlayer(c.x, c.y, c.z, c.w or GetEntityHeading(ped), true, false)
    ped = PlayerPedId()
    ClearPedTasksImmediately(ped)
    ClearPedBloodDamage(ped)
    SetEntityHealth(ped, health or GetEntityMaxHealth(ped))
    AnimpostfxStopAll()
    if Data and Data.look and ApplyLook then ApplyLook(Data.look) end
    if ApplyLoadout then ApplyLoadout(true) end
    Dead = false
    Nui('deathEnd', nil)
    DoScreenFadeIn(700)
end

local function onDeath()
    Dead = true
    deadAt = GetGameTimer()
    local ped = PlayerPedId()
    local killerPed = GetPedSourceOfDeath(ped)
    local killerName, killerId
    if killerPed and killerPed ~= 0 and killerPed ~= ped and IsPedAPlayer(killerPed) then
        local pl = NetworkGetPlayerIndexFromPed(killerPed)
        killerName, killerId = GetPlayerName(pl), GetPlayerServerId(pl)
    elseif killerPed and killerPed ~= 0 and killerPed ~= ped and IsEntityAPed(killerPed) then
        killerName = 'Un NPC'
    end
    local cause = WEAPON_NAMES[GetPedCauseOfDeath(ped)] or 'Necunoscut'
    TriggerServerEvent('consta:died', killerId)
    if MenuOpen then CloseFocus() end
    AnimpostfxPlay('DeathFailMPIn', 0, true)
    PlaySoundFrontend(-1, 'Bed', 'WastedSounds', true)
    Nui('death', { killer = killerName, cause = cause, wait = Config.Death.respawnWait, bleed = Config.Death.bleedout, cost = Config.Death.cost })
end

CreateThread(function()
    local respawnSent = false
    while true do
        local ped = PlayerPedId()
        if not Dead then
            respawnSent = false
            if IsEntityDead(ped) and not InArena and not InRaid and not Creating and Data then onDeath() end
            Wait(250)
        else
            local secs = (GetGameTimer() - deadAt) / 1000
            DisableAllControlActions(0)
            EnableControlAction(0, 1, true) EnableControlAction(0, 2, true)       -- camera
            EnableControlAction(0, 245, true) EnableControlAction(0, 249, true)   -- chat, voce
            EnableControlAction(0, 38, true) EnableControlAction(0, 47, true)     -- E, G
            if not respawnSent and ((secs >= Config.Death.respawnWait and IsDisabledControlJustReleased(0, 38)) or secs >= Config.Death.bleedout) then
                respawnSent = true
                TriggerServerEvent('consta:respawn')
                SetTimeout(4000, function() respawnSent = false end)
            end
            if IsDisabledControlJustReleased(0, 47) then TriggerServerEvent('consta:callMedic') end
            -- inviat de altcineva (arena/raid il inviau ele) sau de alt script
            if not IsEntityDead(ped) and secs > 1.0 then Dead = false AnimpostfxStopAll() Nui('deathEnd', nil) end
            Wait(0)
        end
    end
end)

RegisterNetEvent('consta:respawnAt', function(c, name, paid)
    resurrect(c)
    ClientNotify(('Ai fost tratat la spitalul %s (%s).'):format(name, paid), 'info')
end)

RegisterNetEvent('consta:revived', function(by)
    if not Dead then return end
    local c = GetEntityCoords(PlayerPedId())
    resurrect(vector4(c.x, c.y, c.z, GetEntityHeading(PlayerPedId())), 150)
    ClientNotify(('Te-a reanimat %s!'):format(by or 'cineva'), 'success')
end)

-- semnal de la un jucator cazut: blip 90 de secunde
RegisterNetEvent('consta:medicCall', function(d)
    local b = AddBlipForCoord(d.x, d.y, d.z)
    SetBlipSprite(b, 153) SetBlipColour(b, 1) SetBlipScale(b, 1.1) SetBlipFlashes(b, true)
    BeginTextCommandSetBlipName('STRING') AddTextComponentSubstringPlayerName('Ranit: ' .. d.name) EndTextCommandSetBlipName(b)
    medicBlips[#medicBlips + 1] = b
    PlaySoundFrontend(-1, 'Event_Message_Purple', 'GTAO_FM_Events_Soundset', true)
    ClientNotify(('%s (ID %d) are nevoie de un medic! E marcat pe harta. Tine Alt langa el › Reanimeaza (iti trebuie o trusa medicala).'):format(d.name, d.id), 'gold')
    SetTimeout(90000, function() if DoesBlipExist(b) then RemoveBlip(b) end end)
end)

-- ---------------- nivel nou: camera cinematica ----------------
local cinematic = false
function CinematicLevelUp()
    local ped = PlayerPedId()
    if cinematic or Dead or InArena or InRaid or Creating or IsPedInAnyVehicle(ped, false) or IsActivityRunning() or MenuOpen then return end
    cinematic = true
    CreateThread(function()
        local cam = CreateCam('DEFAULT_SCRIPTED_CAMERA', true)
        local dict = 'anim@mp_player_intcelebrationmale@thumbs_up'
        RequestAnimDict(dict)
        local t0 = GetGameTimer()
        while not HasAnimDictLoaded(dict) and GetGameTimer() - t0 < 1000 do Wait(0) end
        if HasAnimDictLoaded(dict) then TaskPlayAnim(ped, dict, 'thumbs_up', 4.0, 4.0, 2500, 48, 0, false, false, false) end
        AnimpostfxPlay('HeistCelebPass', 0, false)
        SetCamActive(cam, true)
        RenderScriptCams(true, true, 600, true, false)
        local start = GetGameTimer()
        local base = GetEntityHeading(ped) + 180.0
        while GetGameTimer() - start < 4200 do
            local k = (GetGameTimer() - start) / 4200.0
            local a = math.rad(base + k * 140.0)
            local c = GetEntityCoords(ped)
            local r = 3.2 - k * 0.8
            SetCamCoord(cam, c.x + math.sin(a) * r, c.y - math.cos(a) * r, c.z + 0.55 - k * 0.15)
            PointCamAtCoord(cam, c.x, c.y, c.z + 0.35)
            DisableControlAction(0, 30, true) DisableControlAction(0, 31, true) DisableControlAction(0, 24, true)
            Wait(0)
        end
        RenderScriptCams(false, true, 800, true, false)
        DestroyCam(cam, false)
        AnimpostfxStop('HeistCelebPass')
        RemoveAnimDict(dict)
        cinematic = false
    end)
end
