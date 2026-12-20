-- ============================================================
--  0.10.0: strada pe client: jaf la NPC (cu arma), masinile NPC, martori care suna la politie, amanet
-- ============================================================
local S = Config.Street
local robbedLocal = {}
local skillP = nil

local function hasGun() local ped = PlayerPedId() return IsPedArmed(ped, 4) and GetSelectedPedWeapon(ped) ~= GetHashKey('WEAPON_UNARMED') end
local function masked() return GetPedDrawableVariation(PlayerPedId(), 1) > 0 end
local function myPlate()
    local v = GetVehiclePedIsIn(PlayerPedId(), false)
    if v ~= 0 then return (GetVehicleNumberPlateText(v) or ''):gsub('%s+$', '') end
    return nil
end
local function netOf(ent)
    if not NetworkGetEntityIsNetworked(ent) then NetworkRegisterEntityAsNetworked(ent) end
    local t = GetGameTimer()
    while not NetworkGetEntityIsNetworked(ent) and GetGameTimer() - t < 1000 do Wait(0) end
    return NetworkGetNetworkIdFromEntity(ent)
end
local function loadDict(d)
    RequestAnimDict(d)
    local t = GetGameTimer()
    while not HasAnimDictLoaded(d) and GetGameTimer() - t < 1500 do Wait(0) end
end

-- ---------------- minijoc de indemanare (sperclu) ----------------
function SkillCheck(rounds, speed)
    skillP = promise.new()
    Nui('skill', { rounds = rounds or 3, speed = speed or 1.0 })
    local wasOpen = MenuOpen
    MenuOpen = true
    SetNuiFocus(true, false)
    local ok = Citizen.Await(skillP)
    SetNuiFocus(false, false)
    MenuOpen = wasOpen
    skillP = nil
    return ok
end
RegisterNUICallback('skillResult', function(d, cb)
    if skillP then skillP:resolve(d.ok and true or false) end
    cb('ok')
end)

-- ---------------- martori (0.24.1) ----------------
-- Politia afla doar daca te VEDE cineva: un NPC in raza, cu vedere libera spre tine si
-- care se uita spre tine (sau e foarte aproape si aude). Fara martori = nimeni nu suna.
-- Exceptie: la droguri, cumparatorul insusi te poate turna.
local witnessBusy = false
local function isStaffDuty() return LocalPlayer.state.csDuty == true end

--- NPC-ii care te vad acum (cei mai apropiati primii); victim = cel jefuit (nu se pune)
function WitnessesOf(victim)
    local me = PlayerPedId()
    local pos = GetEntityCoords(me)
    local list = {}
    for _, p in ipairs(GetGamePool('CPed')) do
        if p ~= me and p ~= victim and not IsPedAPlayer(p) and not IsEntityDead(p) and GetPedType(p) ~= 28 then
            local inVeh = IsPedInAnyVehicle(p, false)
            local d = #(GetEntityCoords(p) - pos)
            local range = inVeh and S.witnessRadius * 0.55 or S.witnessRadius
            if d < range and HasEntityClearLosToEntity(p, me, 17) then
                -- se uita spre tine (in fata lui) sau e la cativa metri si aude
                if d < 7.0 or HasEntityClearLosToEntityInFront(p, me) then list[#list + 1] = { ped = p, d = d } end
            end
        end
    end
    table.sort(list, function(x, y) return x.d < y.d end)
    return list
end

function ReportCrime(kind, victim)
    if witnessBusy or InArena or InRaid or (InHouse and InHouse()) or isStaffDuty() then return end
    local seen = WitnessesOf(victim)
    if #seen == 0 and kind == 'drugs' and victim and DoesEntityExist(victim) and not IsEntityDead(victim) then seen = { { ped = victim, d = 0 } } end
    if #seen == 0 then
        if kind == 'rob' then ClientNotify('Nu te-a vazut nimeni. Politia nu afla nimic.', 'success') end
        return
    end
    witnessBusy = true
    local plate, mask = myPlate(), masked()
    CreateThread(function()
        local called = false
        -- primul martor scoate telefonul; daca il opresti (il tintesti), poate suna urmatorul care te vede
        for i = 1, math.min(3, #seen) do
            local w = seen[i].ped
            if DoesEntityExist(w) and not IsEntityDead(w) and (i == 1 or HasEntityClearLosToEntity(w, PlayerPedId(), 17)) then
                ClearPedTasks(w)
                SetBlockingOfNonTemporaryEvents(w, true)
                if not IsPedInAnyVehicle(w, false) then TaskStartScenarioInPlace(w, 'WORLD_HUMAN_STAND_MOBILE', 0, true) end
                local heat = (Data and Data.heat) or 0
                local delay = math.max(2.5, S.witnessDelay - heat * 0.3) * 1000
                local t0 = GetGameTimer()
                ClientNotify(#seen > 1 and ('Te-au vazut %d martori! Unul scoate telefonul: tinteste-l sau pleaca.'):format(#seen)
                    or 'Un martor te-a vazut si scoate telefonul! Tinteste-l sau pleaca repede.', 'error')
                local stopped = false
                while GetGameTimer() - t0 < delay do
                    if not DoesEntityExist(w) or IsEntityDead(w) or isStaffDuty() then stopped = true break end
                    if IsPlayerFreeAimingAtEntity(PlayerId(), w) then
                        stopped = true
                        ClearPedTasks(w)
                        TaskHandsUp(w, 6000, PlayerPedId(), -1, true)
                        ClientNotify('L-ai speriat: martorul nu mai suna.', 'success')
                        break
                    end
                    local c = GetEntityCoords(w)
                    DrawMarker(0, c.x, c.y, c.z + 1.25, 0, 0, 0, 0, 0, 0, 0.25, 0.25, 0.25, 255, 70, 70, 220, true, true, 2, false, nil, nil, false)
                    Wait(0)
                end
                SetBlockingOfNonTemporaryEvents(w, false)
                if not stopped then
                    TriggerServerEvent('consta:crime', kind, mask, plate)
                    ClearPedTasks(w)
                    TaskSmartFleePed(w, PlayerPedId(), 150.0, -1, false, false)
                    called = true
                    break
                end
            end
        end
        witnessBusy = false
    end)
end

RegisterNetEvent('consta:wanted', function(stars, heat)
    if Data then Data.heat = heat end
    if isStaffDuty() then return end
    SetPlayerWantedLevel(PlayerId(), stars, false)
    SetPlayerWantedLevelNow(PlayerId(), false)
    ClientNotify(('Un martor a sunat la politie! Esti cautat (%d %s).'):format(stars, stars == 1 and 'stea' or 'stele'), 'error')
    PlaySoundFrontend(-1, 'Lose_1st', 'GTAO_FM_Events_Soundset', true)
end)

-- focuri si masini furate din trafic = martori
CreateThread(function()
    local lastShot, lastJack = 0, 0
    while true do
        local ped = PlayerPedId()
        if LoggedIn and not InArena and not InRaid then
            if IsPedShooting(ped) and GetGameTimer() - lastShot > 30000 then
                lastShot = GetGameTimer()
                ReportCrime('shoot')
                TriggerServerEvent('consta:evidence', GetSelectedPedWeapon(ped))
            end
            if IsPedJacking(ped) and GetGameTimer() - lastJack > 30000 then lastJack = GetGameTimer() ReportCrime('carjack') end
            Wait(0)
        else
            Wait(1000)
        end
    end
end)

-- ---------------- optiuni noi in meniul Alt ----------------
function NpcOptions(npc, items)
    if IsEntityDead(npc) then return end
    if hasGun() and not robbedLocal[npc] then
        local n = #WitnessesOf(npc)
        table.insert(items, 1, { id = 'npcrob', label = n == 0 and 'Jefuieste · nu te vede nimeni' or ('Jefuieste · te vad %d martori'):format(n), icon = 'money' })
    end
end

function StreetVehicleOptions(veh, opts)
    if IsPersonalVehicle(veh) then return end
    local locked = GetVehicleDoorLockStatus(veh)
    if locked >= 2 then
        if Data and (Data.inv.sperclu or 0) > 0 then opts[#opts + 1] = { id = 'lockpick', label = 'Descuie cu sperclu', icon = 'key' } end
        opts[#opts + 1] = { id = 'smash', label = 'Sparge geamul', icon = 'window' }
    elseif IsVehicleSeatFree(veh, -1) then
        opts[#opts + 1] = { id = 'searchtrunk', label = 'Cauta in portbagaj', icon = 'box' }
    end
end

function InVehicleOptions(veh, opts)
    table.insert(opts, 1, { id = 'searchglove', label = 'Cauta in torpedou', icon = 'box' })
end

local function progress(label, ms, dict, anim, scenario)
    local ped = PlayerPedId()
    if scenario then TaskStartScenarioInPlace(ped, scenario, 0, true)
    elseif dict then loadDict(dict) TaskPlayAnim(ped, dict, anim, 4.0, 4.0, -1, 49, 0, false, false, false) end
    Nui('craftProgress', { label = label, seconds = ms / 1000, times = 1 })
    local t0 = GetGameTimer()
    local okp = true
    while GetGameTimer() - t0 < ms do
        if IsEntityDead(ped) then okp = false break end
        Wait(100)
    end
    ClearPedTasks(ped)
    Nui('craftDone', {})
    return okp
end

local A = IxActions
A.npcrob = function()
    local npc = IxTarget().ent
    local me = PlayerPedId()
    if not DoesEntityExist(npc) or IsEntityDead(npc) then return end
    robbedLocal[npc] = true
    -- reactia: se apara, fuge sau se preda
    local r = math.random()
    if r < S.resistChance then
        SetBlockingOfNonTemporaryEvents(npc, false)
        GiveWeaponToPed(npc, GetHashKey('WEAPON_PISTOL'), 40, false, true)
        TaskCombatPed(npc, me, 0, 16)
        ClientNotify('S-a aparat! Are o arma!', 'error')
        return ReportCrime('rob', npc)
    elseif r < S.resistChance + S.fleeChance then
        TaskSmartFleePed(npc, me, 200.0, -1, false, false)
        ClientNotify('A fugit!', 'error')
        return ReportCrime('rob', npc)
    end
    ClearPedTasksImmediately(npc)
    SetBlockingOfNonTemporaryEvents(npc, true)
    TaskTurnPedToFaceEntity(npc, me, 800)
    Wait(700)
    loadDict('random@arrests@busted')
    TaskPlayAnim(npc, 'random@arrests@busted', 'idle_a', 4.0, 4.0, -1, 1, 0, false, false, false)
    ClientNotify('Tine-l la arma...', 'info')
    local t0 = GetGameTimer()
    local okRob = true
    Nui('craftProgress', { label = 'Jaf', seconds = S.robTime, times = 1 })
    while GetGameTimer() - t0 < S.robTime * 1000 do
        if not DoesEntityExist(npc) or IsEntityDead(npc) or #(GetEntityCoords(npc) - GetEntityCoords(me)) > 7.0 or not hasGun() then okRob = false break end
        Wait(100)
    end
    Nui('craftDone', {})
    if okRob then
        TriggerServerEvent('consta:npcRob', netOf(npc))
        PlaySoundFrontend(-1, 'PICK_UP', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
    else
        ClientNotify('Jaful a esuat.', 'error')
    end
    -- ramane in genunchi putin, apoi fuge si suna
    SetTimeout(5000, function()
        if DoesEntityExist(npc) and not IsEntityDead(npc) then
            ClearPedTasks(npc)
            SetBlockingOfNonTemporaryEvents(npc, false)
            TaskSmartFleePed(npc, PlayerPedId(), 200.0, -1, false, false)
        end
    end)
    ReportCrime('rob', npc)
end

A.lockpick = function()
    local veh = IxTarget().ent
    local ped = PlayerPedId()
    TaskTurnPedToFaceEntity(ped, veh, 800)
    Wait(600)
    loadDict('veh@break_in@0h@p_m_one@')
    TaskPlayAnim(ped, 'veh@break_in@0h@p_m_one@', 'low_force_entry_ds', 4.0, 4.0, -1, 49, 0, false, false, false)
    local ok = SkillCheck(3, 1.0)
    ClearPedTasks(ped)
    TriggerServerEvent('consta:lockpickUsed', ok)
    if ok then
        NetworkRequestControlOfEntity(veh)
        SetVehicleDoorsLocked(veh, 1)
        SetVehicleNeedsToBeHotwired(veh, true)
        ClientNotify('Ai descuiat masina.', 'success')
        if math.random() < 0.35 then ReportCrime('lockpick') end
    else
        ClientNotify('Nu ai reusit.', 'error')
        if math.random() < 0.5 then ReportCrime('lockpick') end
    end
end

A.smash = function()
    local veh = IxTarget().ent
    NetworkRequestControlOfEntity(veh)
    SmashVehicleWindow(veh, 0)
    SetVehicleAlarm(veh, true)
    StartVehicleAlarm(veh)
    SetVehicleDoorsLocked(veh, 1)
    SetVehicleNeedsToBeHotwired(veh, true)
    ClientNotify('Ai spart geamul: alarma suna!', 'error')
    ReportCrime('smash')
end

A.searchtrunk = function()
    local veh = IxTarget().ent
    NetworkRequestControlOfEntity(veh)
    SetVehicleDoorOpen(veh, 5, false, false)
    if progress('Cauti in portbagaj', 4000, nil, nil, 'PROP_HUMAN_BUM_BIN') then
        TriggerServerEvent('consta:vehLoot', netOf(veh), 'trunk', GetVehicleClass(veh))
    end
    SetVehicleDoorShut(veh, 5, false)
end

A.searchglove = function()
    local veh = IxTarget().ent
    if progress('Cauti in torpedou', 3500, 'veh@low@front_ps@base', 'sit') then
        TriggerServerEvent('consta:vehLoot', netOf(veh), 'glove', GetVehicleClass(veh))
    end
end

-- ---------------- amanetul ----------------
CreateThread(function()
    local b = AddBlipForCoord(Config.Pawn.coords.x, Config.Pawn.coords.y, Config.Pawn.coords.z)
    SetBlipSprite(b, 617) SetBlipColour(b, 46) SetBlipScale(b, 0.8) SetBlipAsShortRange(b, true)
    BeginTextCommandSetBlipName('STRING') AddTextComponentSubstringPlayerName('Amanet') EndTextCommandSetBlipName(b)
    while true do
        local sleep = 800
        if LoggedIn and not MenuOpen then
            local c = Config.Pawn.coords
            local d = #(GetEntityCoords(PlayerPedId()) - c)
            if d < 15.0 then
                sleep = 0
                DrawMarker(1, c.x, c.y, c.z - 1.0, 0, 0, 0, 0, 0, 0, 1.2, 1.2, 0.35, 255, 194, 75, 130, false, false, 2, false, nil, nil, false)
                if d < 1.6 then
                    HelpText('~INPUT_CONTEXT~ ' .. Config.Pawn.name)
                    if IsControlJustReleased(0, 38) then TriggerServerEvent('consta:pawnOpen') end
                end
            end
        end
        Wait(sleep)
    end
end)
RegisterNetEvent('consta:pawnMenu', function(d) Nui('pawn', d) OpenFocus() end)
RegisterNetEvent('consta:pawnSold', function() TriggerServerEvent('consta:pawnOpen') end)
RegisterNUICallback('pawnSell', function(d, cb) TriggerServerEvent('consta:pawnSell', d.id, d.count) cb('ok') end)

-- ---------------- staff la /adminduty: fara wanted (0.24.1) ----------------
CreateThread(function()
    local was = false
    while true do
        local duty = isStaffDuty()
        if duty then
            if GetPlayerWantedLevel(PlayerId()) > 0 then ClearPlayerWantedLevel(PlayerId()) end
            SetMaxWantedLevel(0)
            SetPoliceIgnorePlayer(PlayerId(), true)
            SetEveryoneIgnorePlayer(PlayerId(), true)
            was = true
            Wait(0)
        else
            if was then
                was = false
                SetMaxWantedLevel(5)
                SetPoliceIgnorePlayer(PlayerId(), false)
                SetEveryoneIgnorePlayer(PlayerId(), false)
            end
            Wait(500)
        end
    end
end)
