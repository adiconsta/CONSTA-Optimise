-- ============================================================
--  0.11.0: factiuni pe client: sectie (duty, garaj, armurerie), catuse, escorta, perchezitie,
--  amenzi, jail, dispecerat, probe + laborator (detectivi)
-- ============================================================
local onDuty = false
local callBlips = {}
local evid = {}          -- [id] = { x, y, z }
local jailLeft = nil

local function myFaction() return LocalPlayer.state.csFaction end

local function giveDutyWeapons(on)
    local f = myFaction()
    local ped = PlayerPedId()
    local cfg = f and Config.Factions[f.id]
    if not cfg then return end
    for _, w in ipairs(cfg.weapons) do
        local h = GetHashKey(w)
        if on then GiveWeaponToPed(ped, h, 250, false, false) else RemoveWeaponFromPed(ped, h) end
    end
end

RegisterNetEvent('consta:factionDuty', function(on)
    onDuty = on
    giveDutyWeapons(on)
    if ApplyUniform then ApplyUniform(on) end
    if on then
        local f = myFaction()
        ClientNotify(('Esti la duty in %s ca %s. Apelurile 112 ajung la tine. /r = radio, /panica = ajutor.'):format(f.label, f.rankName), 'success')
        TriggerServerEvent('consta:evidenceSync')
    else
        for id in pairs(evid) do evid[id] = nil end
        if ApplyLoadout then ApplyLoadout(true) end
        ClientNotify('Ai iesit de la duty.', 'info')
    end
end)

-- ---------------- sectia: duty, garaj, laborator ----------------
CreateThread(function()
    while true do
        local sleep = 800
        local f = myFaction()
        if f and LoggedIn and not MenuOpen then
            local cfg = Config.Factions[f.id]
            local pos = GetEntityCoords(PlayerPedId())
            local spots = { { c = cfg.station, txt = onDuty and '~INPUT_CONTEXT~ Iesi de la duty' or '~INPUT_CONTEXT~ Intra la duty (' .. f.label .. ')', act = 'duty' } }
            if onDuty then spots[#spots + 1] = { c = vector3(cfg.garage.x, cfg.garage.y, cfg.garage.z), txt = '~INPUT_CONTEXT~ Garajul de serviciu', act = 'garage' } end
            if onDuty and cfg.armory then spots[#spots + 1] = { c = cfg.armory, txt = '~INPUT_CONTEXT~ Armureria', act = 'armory' } end
            if onDuty and cfg.lab then spots[#spots + 1] = { c = cfg.lab, txt = '~INPUT_CONTEXT~ Laborator: analizeaza probele', act = 'lab' } end
            for _, s in ipairs(spots) do
                local d = #(pos - s.c)
                if d < 20.0 then
                    sleep = 0
                    DrawMarker(1, s.c.x, s.c.y, s.c.z - 1.0, 0, 0, 0, 0, 0, 0, 1.3, 1.3, 0.35, 61, 139, 255, 140, false, false, 2, false, nil, nil, false)
                    if d < 1.6 then
                        HelpText(s.txt)
                        if IsControlJustReleased(0, 38) then
                            if s.act == 'duty' then TriggerServerEvent('consta:factionDuty')
                            elseif s.act == 'garage' then Nui('facGarage', { vehicles = cfg.vehicles, rank = f.rank, label = f.label }) OpenFocus()
                            elseif s.act == 'armory' then TriggerServerEvent('consta:armoryOpen')
                            elseif s.act == 'lab' then TriggerServerEvent('consta:labAnalyze') end
                        end
                    end
                end
            end
            -- probele de pe harta (doar detectivii la duty le vad)
            if onDuty and f.id == 'detectives' then
                for id, e in pairs(evid) do
                    local d = #(pos - vector3(e.x, e.y, e.z))
                    if d < 40.0 then
                        sleep = 0
                        DrawMarker(21, e.x, e.y, e.z - 0.7, 0, 0, 0, 0, 0, 0, 0.3, 0.3, 0.3, 255, 194, 75, 200, true, true, 2, false, nil, nil, false)
                        if d < 1.6 then
                            HelpText('~INPUT_CONTEXT~ Strange proba (tuburi de cartus)')
                            if IsControlJustReleased(0, 38) then TriggerServerEvent('consta:evidencePick', id) end
                        end
                    end
                end
            end
        end
        Wait(sleep)
    end
end)

RegisterNUICallback('facVehicle', function(d, cb) CloseFocus() TriggerServerEvent('consta:factionVehicle', d.model) cb('ok') end)
RegisterNetEvent('consta:factionVehicle', function(model, at, short)
    if FactionVehicle and DoesEntityExist(FactionVehicle) then DeleteVeh(FactionVehicle) end
    local veh = SpawnVehicle(model, at, true)
    FactionVehicle = veh
    if veh then
        SetVehicleNumberPlateText(veh, short .. math.random(100, 999))
        SetVehicleLivery(veh, 0)
        SetVehicleDirtLevel(veh, 0.0)
    end
end)

-- ---------------- dispecerat ----------------
RegisterNetEvent('consta:dispatchCall', function(c)
    local b = AddBlipForCoord(c.x, c.y, c.z)
    SetBlipSprite(b, c.kind == 'panic' and 526 or 161)
    SetBlipColour(b, c.kind == 'panic' and 1 or 3)
    SetBlipScale(b, 1.0)
    SetBlipFlashes(b, true)
    BeginTextCommandSetBlipName('STRING') AddTextComponentSubstringPlayerName('112: ' .. c.title) EndTextCommandSetBlipName(b)
    callBlips[#callBlips + 1] = b
    SetTimeout(120000, function() if DoesBlipExist(b) then RemoveBlip(b) end end)
    PlaySoundFrontend(-1, c.kind == 'panic' and 'Beep_Red' or 'Event_Message_Purple', c.kind == 'panic' and 'DLC_HEIST_HACKING_SNAKE_SOUNDS' or 'GTAO_FM_Events_Soundset', true)
    Nui('dispatch', c)
end)
RegisterNUICallback('dispatchGps', function(d, cb) SetNewWaypoint(d.x + 0.0, d.y + 0.0) cb('ok') end)
RegisterCommand('panica', function() if onDuty then TriggerServerEvent('consta:panic') ClientNotify('Ai apasat butonul de panica!', 'error') end end, false)

-- ---------------- actiuni pe jucatori (meniul Alt) ----------------
function PlayerExtraOptions(ent, sid, items)
    if not onDuty then return end
    local st = Player(sid).state
    local cuffed = st.csCuffed
    table.insert(items, 1, { id = 'cop:cuff', label = cuffed and 'Scoate catusele' or 'Pune catusele', icon = 'lock' })
    if cuffed then
        table.insert(items, 2, { id = 'cop:escort', label = st.csEscortBy and 'Lasa-l' or 'Escorteaza', icon = 'user' })
        table.insert(items, 3, { id = 'cop:seat', label = 'Baga-l in masina', icon = 'car' })
        table.insert(items, 4, { id = 'cop:jail', label = 'Trimite la inchisoare', icon = 'lock' })
    end
    table.insert(items, { id = 'cop:frisk', label = 'Perchezitioneaza', icon = 'bag' })
    table.insert(items, { id = 'cop:fine', label = 'Amenda', icon = 'money' })
end

local A = IxActions
A['cop:cuff'] = function()
    local t = IxTarget()
    local ped = PlayerPedId()
    RequestAnimDict('mp_arresting')
    local t0 = GetGameTimer()
    while not HasAnimDictLoaded('mp_arresting') and GetGameTimer() - t0 < 1000 do Wait(0) end
    TaskPlayAnim(ped, 'mp_arresting', 'a_uncuff', 8.0, -8.0, 3000, 48, 0, false, false, false)
    TriggerServerEvent('consta:copAction', t.sid, 'cuff')
end
A['cop:escort'] = function() TriggerServerEvent('consta:copAction', IxTarget().sid, 'escort') end
A['cop:seat'] = function()
    local me = GetEntityCoords(PlayerPedId())
    local best, bd
    for _, v in ipairs(GetGamePool('CVehicle')) do
        local d = #(GetEntityCoords(v) - me)
        if d < 8.0 and (not bd or d < bd) then best, bd = v, d end
    end
    if not best then return ClientNotify('Nu e nicio masina aproape.', 'error') end
    NetworkRegisterEntityAsNetworked(best)
    TriggerServerEvent('consta:copAction', IxTarget().sid, 'seat', VehToNet(best))
end
A['cop:frisk'] = function() TriggerServerEvent('consta:copAction', IxTarget().sid, 'frisk') end
A['cop:fine'] = function()
    local t = IxTarget()
    Nui('copPrompt', { kind = 'fine', target = t.sid, name = t.name })
    MenuOpen = true SetNuiFocus(true, true)
end
A['cop:jail'] = function()
    local t = IxTarget()
    Nui('copPrompt', { kind = 'jail', target = t.sid, name = t.name, max = Config.Jail.maxMinutes })
    MenuOpen = true SetNuiFocus(true, true)
end
RegisterNUICallback('copSubmit', function(d, cb)
    MenuOpen = false SetNuiFocus(false, false)
    TriggerServerEvent('consta:copAction', d.target, d.kind, d.amount, d.reason)
    cb('ok')
end)
RegisterNetEvent('consta:friskResult', function(d) Nui('frisk', d) OpenFocus() end)
RegisterNUICallback('copSeize', function(d, cb) TriggerServerEvent('consta:copAction', d.target, 'seize', d.what, d.n) cb('ok') end)

-- ---------------- tu, incatusat / escortat ----------------
CreateThread(function()
    local attached = false
    while true do
        local st = LocalPlayer.state
        if st.csCuffed then
            local ped = PlayerPedId()
            if not IsEntityPlayingAnim(ped, 'mp_arresting', 'idle', 3) and not IsPedInAnyVehicle(ped, false) then
                RequestAnimDict('mp_arresting')
                if HasAnimDictLoaded('mp_arresting') then TaskPlayAnim(ped, 'mp_arresting', 'idle', 8.0, -8.0, -1, 49, 0, false, false, false) end
            end
            SetEnableHandcuffs(ped, true)
            SetCurrentPedWeapon(ped, GetHashKey('WEAPON_UNARMED'), true)
            DisableControlAction(0, 24, true) DisableControlAction(0, 25, true) DisableControlAction(0, 21, true) DisableControlAction(0, 22, true)
            DisableControlAction(0, 23, true) DisableControlAction(0, 37, true) DisableControlAction(0, 44, true) DisableControlAction(0, 140, true)
            DisableControlAction(0, 75, true)
            local by = st.csEscortBy
            if by then
                local op = GetPlayerPed(GetPlayerFromServerId(by))
                if op ~= 0 and not attached then AttachEntityToEntity(ped, op, 11816, 0.54, 0.44, 0.0, 0.0, 0.0, 0.0, false, false, false, false, 2, true) attached = true end
            elseif attached then
                DetachEntity(ped, true, false) attached = false
            end
            Wait(0)
        else
            if attached then DetachEntity(PlayerPedId(), true, false) attached = false end
            if IsEntityPlayingAnim(PlayerPedId(), 'mp_arresting', 'idle', 3) then ClearPedTasks(PlayerPedId()) SetEnableHandcuffs(PlayerPedId(), false) end
            Wait(400)
        end
    end
end)

RegisterNetEvent('consta:putInVehicle', function(net)
    local veh = NetToVeh(net)
    if not DoesEntityExist(veh) then return end
    DetachEntity(PlayerPedId(), true, false)
    for seat = 1, 2 do
        if IsVehicleSeatFree(veh, seat) then return TaskWarpPedIntoVehicle(PlayerPedId(), veh, seat) end
    end
    TaskWarpPedIntoVehicle(PlayerPedId(), veh, 0)
end)

-- ---------------- inchisoarea ----------------
local function tp(c)
    DoScreenFadeOut(400) Wait(450)
    local ped = PlayerPedId()
    SetEntityCoords(ped, c.x, c.y, c.z, false, false, false, false)
    if c.w then SetEntityHeading(ped, c.w) end
    DoScreenFadeIn(600)
end
RegisterNetEvent('consta:jail', function(secs, reason)
    jailLeft = secs
    RemoveAllPedWeapons(PlayerPedId(), true)
    if PersonalVehicle and DeleteVeh then DeleteVeh(PersonalVehicle) PersonalVehicle = nil end
    tp(Config.Jail.cell)
    Nui('jail', { secs = secs, reason = reason })
    ClientNotify('Esti la inchisoare. Muncile din curte (marcate) iti scad timpul.', 'error')
end)
RegisterNetEvent('consta:jailTime', function(secs) jailLeft = secs Nui('jail', { secs = secs }) ClientNotify('-' .. Config.Jail.jobCut .. 's din pedeapsa.', 'success') end)
RegisterNetEvent('consta:jailEnd', function(rel)
    jailLeft = nil
    Nui('jail', false)
    tp(rel)
    if ApplyLoadout then ApplyLoadout(true) end
    ClientNotify('Ai iesit din inchisoare. Fii cuminte!', 'success')
end)
CreateThread(function()
    while true do
        if jailLeft then
            local ped = PlayerPedId()
            local pos = GetEntityCoords(ped)
            if #(pos - Config.Jail.center) > Config.Jail.radius then tp(Config.Jail.cell) end
            DisableControlAction(0, 24, true) DisableControlAction(0, 25, true)
            for _, j in ipairs(Config.Jail.jobs) do
                local d = #(pos - j)
                if d < 25.0 then
                    DrawMarker(1, j.x, j.y, j.z - 1.0, 0, 0, 0, 0, 0, 0, 1.2, 1.2, 0.3, 255, 160, 60, 130, false, false, 2, false, nil, nil, false)
                    if d < 1.5 then
                        HelpText('~INPUT_CONTEXT~ Munceste (-' .. Config.Jail.jobCut .. 's)')
                        if IsControlJustReleased(0, 38) then
                            TaskStartScenarioInPlace(ped, 'WORLD_HUMAN_JANITOR', 0, true)
                            Wait(6000)
                            ClearPedTasks(ped)
                            TriggerServerEvent('consta:jailWork')
                        end
                    end
                end
            end
            Wait(0)
        else
            Wait(1000)
        end
    end
end)

-- ---------------- probe ----------------
RegisterNetEvent('consta:evidenceAdd', function(e) evid[e.id] = e end)
RegisterNetEvent('consta:evidenceRemove', function(id) evid[id] = nil end)
RegisterNetEvent('consta:labResult', function(list) Nui('labResult', list) OpenFocus() end)

-- ---------------- pagina Factiune / MDT (meniul M) ----------------
RegisterNUICallback('factionInfo', function(_, cb) TriggerServerEvent('consta:factionInfo') cb('ok') end)
RegisterNetEvent('consta:factionData', function(d) Nui('factionData', d) end)
RegisterNUICallback('factionApply', function(d, cb) TriggerServerEvent('consta:factionApply', d.id, d.text, d.hours) cb('ok') end)
RegisterNUICallback('factionDecide', function(d, cb) TriggerServerEvent('consta:factionDecide', d.id, d.acc, d.accept) cb('ok') end)
RegisterNUICallback('factionMember', function(d, cb) TriggerServerEvent('consta:factionMember', d.acc, d.act) cb('ok') end)
RegisterNUICallback('mdtSearch', function(d, cb) TriggerServerEvent('consta:mdtSearch', d.q) cb('ok') end)
RegisterNetEvent('consta:mdtResult', function(r) Nui('mdtResult', r) end)
