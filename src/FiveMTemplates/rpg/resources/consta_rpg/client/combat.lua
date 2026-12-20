-- ============================================================
--  Client: armele cu raritate (loadout), PvP, arene si raiduri
-- ============================================================
InArena, InRaid = false, false
local savedPos = nil
local lastLoadout = ''

local function rarity(id)
    for _, r in ipairs(Config.Rarities) do if r.id == id then return r end end
    return Config.Rarities[1]
end

local function findWeapon(id)
    for _, w in ipairs(Data and Data.weapons or {}) do if w.id == id then return w end end
    return nil
end

--- da armele echipate (cu accesorii, vopsea si damage dupa raritate)
function ApplyLoadout(force)
    if InArena or InRaid or not Data then return end
    local key = json.encode(Data.equipped or {})
    if not force and key == lastLoadout then return end
    lastLoadout = key
    local ped = PlayerPedId()
    RemoveAllPedWeapons(ped, true)
    for _, id in ipairs(Data.equipped or {}) do
        local w = findWeapon(id)
        local def = w and Config.Weapons[w.w]
        if def then
            local hash = GetHashKey(def.hash)
            local r = rarity(w.r)
            GiveWeaponToPed(ped, hash, 0, false, false)
            SetPedAmmo(ped, hash, w.ammo or 0)
            for i = 1, math.min(r.comps, #def.comps) do GiveWeaponComponentToPed(ped, hash, GetHashKey(def.comps[i])) end
            if r.tint > 0 then SetPedWeaponTintIndex(ped, hash, r.tint) end
            SetWeaponDamageModifier(hash, r.dmg)
        end
    end
    SetCurrentPedWeapon(ped, GetHashKey('WEAPON_UNARMED'), true)
end

RegisterNetEvent('consta:data', function() ApplyLoadout(false) end)
AddEventHandler('playerSpawned', function() SetTimeout(1500, function() ApplyLoadout(true) end) end)

RegisterNetEvent('consta:setAmmo', function(hash, n)
    SetPedAmmo(PlayerPedId(), GetHashKey(hash), n)
end)

-- gloantele trase se scad din inventar (o data la 10 secunde, cand s-a schimbat ceva)
CreateThread(function()
    local last = {}
    while true do
        Wait(10000)
        if Data and not InArena then
            local ped = PlayerPedId()
            local out, any = {}, false
            for _, id in ipairs(Data.equipped or {}) do
                local w = findWeapon(id)
                local def = w and Config.Weapons[w.w]
                if def and HasPedGotWeapon(ped, GetHashKey(def.hash), false) then
                    local n = GetAmmoInPedWeapon(ped, GetHashKey(def.hash))
                    if n ~= last[id] and n < (w.ammo or 0) then out[tostring(id)] = n any = true end
                    last[id] = n
                end
            end
            if any then TriggerServerEvent('consta:syncAmmo', out) end
        end
    end
end)

RegisterNetEvent('consta:chestOpened', function(c)
    Nui('chest', c)
    -- cu cursor, ca sa poti apasa butonul; il inchizi si cursorul dispare
    MenuOpen = true
    SetNuiFocus(true, true)
    PlaySoundFrontend(-1, 'PICK_UP_COLLECTIBLE', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
end)

RegisterNetEvent('consta:weaponLoot', function(w)
    Nui('loot', w)
    PlaySoundFrontend(-1, w.r == 'Legendar' and 'RANK_UP' or 'PICK_UP_WEAPON', w.r == 'Legendar' and 'HUD_AWARDS' or 'HUD_FRONTEND_CUSTOM_SOUNDSET', true)
end)

RegisterNUICallback('equipWeapon', function(d, cb) TriggerServerEvent('consta:equipWeapon', d.id) cb('ok') end)
RegisterNUICallback('scrapWeapon', function(d, cb) TriggerServerEvent('consta:scrapWeapon', d.id) cb('ok') end)

-- PvP in lumea libera (doar daca e pornit din config); in arene si raiduri e mereu pornit
CreateThread(function()
    while true do
        local pvp = Config.FreeRoamPvP or InArena or InRaid or InKoth
        local ped = PlayerPedId()
        NetworkSetFriendlyFireOption(pvp)
        SetCanAttackFriendly(ped, pvp, false)
        Wait(1000)
    end
end)

-- ---------------- respawn in arena / raid ----------------
local function resurrectAt(c)
    local ped = PlayerPedId()
    DoScreenFadeOut(300)
    Wait(350)
    NetworkResurrectLocalPlayer(c.x, c.y, c.z, c.w or 0.0, true, false)
    ped = PlayerPedId()
    SetEntityHealth(ped, GetEntityMaxHealth(ped))
    ClearPedBloodDamage(ped)
    SetPedArmour(ped, 50)
    DoScreenFadeIn(500)
end

local function enterInstance()
    local ped = PlayerPedId()
    local c = GetEntityCoords(ped)
    savedPos = vector4(c.x, c.y, c.z, GetEntityHeading(ped))
    pcall(function() exports.spawnmanager:setAutoSpawn(false) end)
    if IsPedInAnyVehicle(ped, false) then TaskLeaveAnyVehicle(ped, 0, 16) Wait(800) end
end

local function leaveInstance()
    local ped = PlayerPedId()
    RemoveAllPedWeapons(ped, true)
    local back = savedPos or Config.Hub.spawn
    if IsEntityDead(ped) then resurrectAt(back) else
        DoScreenFadeOut(300) Wait(350)
        SetEntityCoords(ped, back.x, back.y, back.z, false, false, false, false)
        SetEntityHeading(ped, back.w or 0.0)
        DoScreenFadeIn(500)
    end
    SetEntityHealth(PlayerPedId(), GetEntityMaxHealth(PlayerPedId()))
    lastLoadout = ''
    ApplyLoadout(true)
end

local function killerServerId()
    local ped = PlayerPedId()
    local k = GetPedSourceOfDeath(ped)
    if k and k ~= 0 and IsEntityAPed(k) and IsPedAPlayer(k) then
        return GetPlayerServerId(NetworkGetPlayerIndexFromPed(k))
    end
    return -1
end

-- ============================================================
--  ARENE
-- ============================================================
local arenaMode, ggIndex = nil, 1

local function giveArenaWeapons()
    local ped = PlayerPedId()
    RemoveAllPedWeapons(ped, true)
    local m = Config.Arena.modes[arenaMode]
    if not m then return end
    if arenaMode == 'gungame' then
        local h = GetHashKey(m.ladder[ggIndex] or m.ladder[1])
        GiveWeaponToPed(ped, h, 999, false, true)
        SetCurrentPedWeapon(ped, h, true)
    else
        for _, w in ipairs(m.loadout) do GiveWeaponToPed(ped, GetHashKey(w), 999, false, false) end
        SetCurrentPedWeapon(ped, GetHashKey(m.loadout[#m.loadout]), true)
    end
    for _, w in pairs(Config.Weapons) do SetWeaponDamageModifier(GetHashKey(w.hash), 1.0) end -- in arena toti sunt egali
end

local function arenaSpawn(i)
    local s = Config.Arena.spawns[i or math.random(#Config.Arena.spawns)]
    return s
end

RegisterNetEvent('consta:arenaStart', function(d)
    if InRaid then return end
    enterInstance()
    InArena, arenaMode, ggIndex = true, d.mode, 1
    local s = arenaSpawn(d.spawn)
    DoScreenFadeOut(300) Wait(350)
    SetEntityCoords(PlayerPedId(), s.x, s.y, s.z, false, false, false, false)
    SetEntityHeading(PlayerPedId(), s.w)
    SetEntityHealth(PlayerPedId(), GetEntityMaxHealth(PlayerPedId()))
    SetPedArmour(PlayerPedId(), 50)
    giveArenaWeapons()
    DoScreenFadeIn(500)
    CloseFocus()
    Nui('countdown', 'LUPTA!')
    PlaySoundFrontend(-1, 'GO', 'HUD_MINI_GAME_SOUNDSET', true)
end)

RegisterNetEvent('consta:arenaWeapon', function(hash, index, total)
    ggIndex = index
    if not IsEntityDead(PlayerPedId()) then giveArenaWeapons() end
    ClientNotify(('Arma %d / %d'):format(index, total), 'info')
    PlaySoundFrontend(-1, 'CHECKPOINT_PERFECT', 'HUD_MINI_GAME_SOUNDSET', true)
end)

RegisterNetEvent('consta:arenaScore', function(sb)
    Nui('arena', sb)
end)

RegisterNetEvent('consta:arenaFeed', function(f) Nui('feed', f) end)

RegisterNetEvent('consta:arenaEnd', function()
    InArena, arenaMode = false, nil
    Nui('arena', false)
    leaveInstance()
end)

-- ============================================================
--  RAID
-- ============================================================
local raidLeader = false
local raidPeds = {}
local raidWave = 0
local RAID_GROUP = nil

local function raidGroup()
    if not RAID_GROUP then
        local _, g = AddRelationshipGroup('CS_RAID')
        RAID_GROUP = g
    end
    local player = GetHashKey('PLAYER')
    SetRelationshipBetweenGroups(5, RAID_GROUP, player)
    SetRelationshipBetweenGroups(5, player, RAID_GROUP)
    SetRelationshipBetweenGroups(0, RAID_GROUP, RAID_GROUP)
    return RAID_GROUP
end

local function clearRaidPeds()
    for _, p in ipairs(raidPeds) do
        if DoesEntityExist(p.ped) then
            if p.blip then RemoveBlip(p.blip) end
            SetEntityAsMissionEntity(p.ped, true, true)
            DeletePed(p.ped)
        end
    end
    raidPeds = {}
end

local function loadModel(m)
    local h = GetHashKey(m)
    if not IsModelInCdimage(h) then return nil end
    RequestModel(h)
    local t = GetGameTimer() + 8000
    while not HasModelLoaded(h) and GetGameTimer() < t do Wait(25) end
    return HasModelLoaded(h) and h or nil
end

local function spawnEnemy(model, weapon, health, armor, boss)
    local h = loadModel(model) or loadModel('g_m_y_mexgoon_01')
    if not h then return end
    local c = Config.Raid.center
    local ang = math.random() * math.pi * 2
    local dist = boss and 4.0 or (8.0 + math.random() * 22.0)
    local x, y = c.x + math.cos(ang) * dist, c.y + math.sin(ang) * dist
    local found, gz = GetGroundZFor_3dCoord(x, y, c.z + 30.0, false)
    local ped = CreatePed(4, h, x, y, found and gz or c.z, math.random(0, 359) + 0.0, true, true)
    SetModelAsNoLongerNeeded(h)
    SetPedRelationshipGroupHash(ped, raidGroup())
    GiveWeaponToPed(ped, GetHashKey(weapon), 999, false, true)
    SetEntityMaxHealth(ped, health)
    SetEntityHealth(ped, health)
    SetPedArmour(ped, armor)
    SetPedAccuracy(ped, boss and 45 or 28)
    SetPedCombatAbility(ped, 2)
    SetPedCombatRange(ped, 2)
    SetPedCombatMovement(ped, boss and 1 or 2)
    SetPedFleeAttributes(ped, 0, false)
    SetPedCombatAttributes(ped, 46, true)
    SetPedCombatAttributes(ped, 5, true)
    SetPedDropsWeaponsWhenDead(ped, false)
    SetPedKeepTask(ped, true)
    if boss then SetPedSuffersCriticalHits(ped, false) end
    TaskCombatHatedTargetsAroundPed(ped, 150.0, 0)
    local b = AddBlipForEntity(ped)
    SetBlipColour(b, 1)
    SetBlipScale(b, boss and 1.1 or 0.7)
    if boss then
        SetBlipSprite(b, 303)
        BeginTextCommandSetBlipName('STRING')
        AddTextComponentSubstringPlayerName(Config.Raid.boss.name)
        EndTextCommandSetBlipName(b)
    end
    raidPeds[#raidPeds + 1] = { ped = ped, blip = b }
end

RegisterNetEvent('consta:raidStart', function(d)
    if InArena then return end
    enterInstance()
    InRaid, raidLeader, raidWave = true, d.leader, 0
    raidGroup()
    local s = Config.Raid.start
    DoScreenFadeOut(300) Wait(350)
    SetEntityCoords(PlayerPedId(), s.x, s.y, s.z, false, false, false, false)
    SetEntityHeading(PlayerPedId(), s.w)
    SetPedArmour(PlayerPedId(), 100)
    lastLoadout = ''
    -- in raid iti iei armele tale cu raritate
    local wasIn = InRaid
    InRaid = false
    ApplyLoadout(true)
    InRaid = wasIn
    DoScreenFadeIn(500)
    CloseFocus()
    ClientNotify('Pregatiti-va! Primul val vine in cateva secunde.', 'info')
end)

-- doar liderul primeste asta: el creeaza inamicii
RegisterNetEvent('consta:raidSpawn', function(wave)
    if not InRaid or not raidLeader then return end
    raidWave = wave
    clearRaidPeds()
    local cfg = Config.Raid
    if wave > #cfg.waves then
        local b = cfg.boss
        spawnEnemy(b.model, b.weapon, b.health, b.armor, true)
        for _ = 1, 4 do spawnEnemy(cfg.enemyModels[math.random(#cfg.enemyModels)], 'WEAPON_SMG', 220, 50, false) end
    else
        local w = cfg.waves[wave]
        for _ = 1, w.count do spawnEnemy(cfg.enemyModels[math.random(#cfg.enemyModels)], w.weapon, w.health, w.armor, false) end
    end
end)

RegisterNetEvent('consta:raidWave', function(d)
    Nui('countdown', d.boss and 'SEFUL!' or ('VALUL ' .. d.wave))
    PlaySoundFrontend(-1, d.boss and 'Event_Start_Text' or 'CHECKPOINT_NORMAL', d.boss and 'GTAO_FM_Events_Soundset' or 'HUD_MINI_GAME_SOUNDSET', true)
end)

RegisterNetEvent('consta:raidState', function(st) Nui('raid', st) end)

RegisterNetEvent('consta:raidEnd', function()
    if raidLeader then clearRaidPeds() end
    InRaid, raidLeader, raidWave = false, false, 0
    Nui('raid', false)
    leaveInstance()
end)

-- liderul urmareste cati inamici mai traiesc
CreateThread(function()
    local lastAlive = -1
    while true do
        if InRaid and raidLeader and raidWave > 0 and #raidPeds > 0 then
            local alive = 0
            for _, p in ipairs(raidPeds) do
                if DoesEntityExist(p.ped) and not IsEntityDead(p.ped) then
                    alive = alive + 1
                    -- garzile care s-au oprit primesc din nou ordinul de atac
                    if not IsPedInCombat(p.ped, 0) then TaskCombatHatedTargetsAroundPed(p.ped, 150.0, 0) end
                elseif p.blip then
                    RemoveBlip(p.blip)
                    p.blip = nil
                end
            end
            if alive ~= lastAlive then
                lastAlive = alive
                TriggerServerEvent('consta:raidAlive', alive)
            end
            if alive == 0 then
                local w = raidWave
                raidWave = 0
                TriggerServerEvent('consta:raidCleared', w)
            end
            Wait(1000)
        else
            lastAlive = -1
            Wait(1500)
        end
    end
end)

-- ---------------- moarte si limite (arena + raid) ----------------
CreateThread(function()
    while true do
        if InArena or InRaid then
            local ped = PlayerPedId()
            if IsEntityDead(ped) then
                if InArena then TriggerServerEvent('consta:arenaDied', killerServerId()) end
                Wait(InArena and 3000 or 5000)
                if InArena then
                    resurrectAt(arenaSpawn())
                    giveArenaWeapons()
                elseif InRaid then
                    resurrectAt(Config.Raid.start)
                    lastLoadout = ''
                    local wasIn = InRaid
                    InRaid = false
                    ApplyLoadout(true)
                    InRaid = wasIn
                end
            elseif InArena and #(GetEntityCoords(ped) - Config.Arena.center) > Config.Arena.radius then
                ClientNotify('Ai iesit din arena!', 'error')
                local s = arenaSpawn()
                SetEntityCoords(ped, s.x, s.y, s.z, false, false, false, false)
            end
            Wait(250)
        else
            Wait(1000)
        end
    end
end)

-- ---------------- meniuri ----------------
RegisterNetEvent('consta:arenaInfo', function(st)
    local modes = {}
    for k, m in pairs(Config.Arena.modes) do modes[#modes + 1] = { id = k, name = m.name, desc = m.desc, time = m.time, target = m.target or (m.ladder and #m.ladder) } end
    table.sort(modes, function(a, b) return a.id < b.id end)
    Nui('menu', { kind = 'arenas', list = modes, level = Data and Data.level or 1, current = st, rewards = Config.Arena.rewards })
    OpenFocus()
end)

RegisterNetEvent('consta:raidInfo', function(st)
    Nui('menu', { kind = 'raids', list = { { id = 'raid', name = Config.Raid.name, desc = Config.Raid.desc, minLevel = Config.Raid.minLevel, waves = #Config.Raid.waves, boss = Config.Raid.boss.name, time = Config.Raid.time, reward = Config.Raid.reward } },
        level = Data and Data.level or 1, current = st })
    OpenFocus()
end)

RegisterNUICallback('arenaJoin', function(d, cb) CloseFocus() TriggerServerEvent('consta:arenaJoin', d.id) cb('ok') end)
RegisterNUICallback('arenaLeave', function(_, cb) CloseFocus() TriggerServerEvent('consta:arenaLeave') cb('ok') end)
RegisterNUICallback('raidJoin', function(_, cb) CloseFocus() TriggerServerEvent('consta:raidJoin') cb('ok') end)
RegisterNUICallback('raidLeave', function(_, cb) CloseFocus() TriggerServerEvent('consta:raidLeave') cb('ok') end)
RegisterNUICallback('raidGo', function(_, cb) CloseFocus() TriggerServerEvent('consta:raidGo') cb('ok') end)

RegisterCommand('arena', function() TriggerServerEvent('consta:arenaInfo') end, false)
RegisterCommand('raid', function() TriggerServerEvent('consta:raidInfo') end, false)
RegisterCommand('iesi', function()
    if InArena then TriggerServerEvent('consta:arenaLeave') elseif InRaid then TriggerServerEvent('consta:raidLeave') end
end, false)
TriggerEvent('chat:addSuggestion', '/arena', 'Arene PvP: deathmatch si gun game')
TriggerEvent('chat:addSuggestion', '/raid', 'Raid co-op cu prietenii')
TriggerEvent('chat:addSuggestion', '/iesi', 'Iesi din arena sau din raid')

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    if raidLeader then clearRaidPeds() end
end)

RegisterNUICallback('chestClose', function(d, cb)
    cb('ok')
    if d and d.keep then return end   -- inventarul e inca deschis
    MenuOpen = false
    SetNuiFocus(false, false)
end)
