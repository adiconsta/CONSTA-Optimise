-- ============================================================
--  CONSTA Staff (client): STAFF deasupra capului, noclip, freecam, invizibil, god,
--  ID-uri deasupra capului, panoul de tickete si /cadmin
-- ============================================================
local RankOrder = { helper = 1, moderator = 2, admin = 3, owner = 4 }
local onDuty, myRank = false, nil
local noclip, freecam, invisible, god, showIds = false, false, false, false, false
local activeTicket = nil
local panelOpen = false
local speeds = { 0.2, 0.6, 1.4, 3.0, 6.0 }
local speedIdx = 3

-- 0.24.0: anunta consta_rpg cand pagina asta are cursorul (tastele schimbate din M > Taste nu pornesc cat scrii aici)
local _setNuiFocus = SetNuiFocus
SetNuiFocus = function(on, cursor)
    _setNuiFocus(on, cursor)
    TriggerEvent('consta:uiFocus', GetCurrentResourceName(), on == true)
end

local function can(need) return onDuty and myRank and (RankOrder[myRank] or 0) >= (RankOrder[need] or 99) end
local function nui(kind, data) SendNUIMessage({ type = kind, data = data }) end
local function note(msg, kind) TriggerEvent('consta:notify', msg, kind or 'info') end

local function updateDutyHud()
    nui('duty', { on = onDuty, rank = myRank, noclip = noclip, freecam = freecam, invisible = invisible, god = god, ids = showIds, speed = speedIdx, ticket = activeTicket })
end

-- ---------------- duty ----------------
RegisterNetEvent('consta_staff:duty', function(on, rank)
    onDuty, myRank = on, rank
    if not on then
        if noclip then ExecuteCommand('ck_noclip') end
        if freecam then ExecuteCommand('ck_freecam') end
        invisible, god, showIds = false, false, false
        local ped = PlayerPedId()
        SetEntityVisible(ped, true, false)
        SetEntityInvincible(ped, false)
        ResetEntityAlpha(ped)
    end
    updateDutyHud()
end)

-- numarul de tickete deschise in bannerul de duty
CreateThread(function()
    while true do
        if onDuty then nui('count', GlobalState.cs_openTickets or 0) end
        Wait(2000)
    end
end)

-- ---------------- OWNER / ADMIN / MOD / STAFF deasupra capului (la duty) ----------------
RANK_TAG = {
    owner = { 'OWNER', 255, 194, 75 },
    admin = { 'ADMIN', 255, 90, 90 },
    moderator = { 'MOD', 61, 214, 245 },
    helper = { 'STAFF', 139, 124, 255 },
}
function IsFirstPersonView() return GetFollowPedCamViewMode() == 4 and not IsPedInAnyVehicle(PlayerPedId(), false) end
local function text3d(x, y, z, text, r, g, b, scale)
    SetDrawOrigin(x, y, z, 0)
    SetTextScale(0.0, scale or 0.4)
    SetTextFont(4)
    SetTextProportional(true)
    SetTextColour(r, g, b, 255)
    SetTextOutline()
    SetTextCentre(true)
    BeginTextCommandDisplayText('STRING')
    AddTextComponentSubstringPlayerName(text)
    EndTextCommandDisplayText(0.0, 0.0)
    ClearDrawOrigin()
end

CreateThread(function()
    while true do
        local sleep = 400
        local me = PlayerPedId()
        local myPos = GetEntityCoords(me)
        for _, pl in ipairs(GetActivePlayers()) do
            local ped = GetPlayerPed(pl)
            local sid = GetPlayerServerId(pl)
            local st = Player(sid).state
            local duty = st and st.csDuty
            if (duty or showIds) and DoesEntityExist(ped) then
                local head = GetPedBoneCoords(ped, 31086, 0.0, 0.0, 0.0)
                local dist = #(myPos - head)
                local maxDist = showIds and 120.0 or 40.0
                -- il vezi si pe tine (camera din spate); in freecam/noclip la fel
                if dist < maxDist and (ped ~= me or not IsFirstPersonView()) and IsEntityVisible(ped) then
                    sleep = 0
                    local z = head.z + 0.38
                    if duty then
                        local r = RANK_TAG[st.csRank or ''] or RANK_TAG.helper
                        text3d(head.x, head.y, z + 0.13, r[1], r[2], r[3], r[4], 0.55)
                        z = z - 0.02
                    end
                    local label = showIds and ('[' .. sid .. '] ' .. GetPlayerName(pl)) or (duty and GetPlayerName(pl) or nil)
                    if label then text3d(head.x, head.y, z, label, 238, 242, 248, 0.33) end
                end
            end
        end
        Wait(sleep)
    end
end)

-- ---------------- noclip ----------------
local function camDirection()
    local rot = GetGameplayCamRot(2)
    local z, x = math.rad(rot.z), math.rad(rot.x)
    local n = math.abs(math.cos(x))
    return vector3(-math.sin(z) * n, math.cos(z) * n, math.sin(x)), rot
end

RegisterCommand('ck_noclip', function()
    if not noclip and not can('moderator') then return note('Noclip: intra la datorie (/adminduty), rang minim moderator.', 'error') end
    noclip = not noclip
    local ped = PlayerPedId()
    local veh = GetVehiclePedIsIn(ped, false)
    local ent = veh ~= 0 and veh or ped
    if noclip then
        SetEntityCollision(ent, false, false)
        FreezeEntityPosition(ent, true)
        SetEntityInvincible(ent, true)
        if not invisible then SetEntityAlpha(ent, 140, false) end
    else
        SetEntityCollision(ent, true, true)
        FreezeEntityPosition(ent, false)
        SetEntityInvincible(ent, god)
        if not invisible then ResetEntityAlpha(ent) end
        local c = GetEntityCoords(ent)
        local found, gz = GetGroundZFor_3dCoord(c.x, c.y, c.z, false)
        if found and c.z - gz < 3.0 then SetEntityCoords(ent, c.x, c.y, gz, false, false, false, false) end
    end
    updateDutyHud()
end, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste

CreateThread(function()
    while true do
        if noclip then
            local ped = PlayerPedId()
            local veh = GetVehiclePedIsIn(ped, false)
            local ent = veh ~= 0 and veh or ped
            local dir, rot = camDirection()
            local pos = GetEntityCoords(ent)
            DisableControlAction(0, 21, true) -- shift (sprint)
            DisableControlAction(0, 36, true) -- ctrl
            DisableControlAction(0, 44, true) -- Q (cover)
            DisableControlAction(0, 38, true) -- E
            if IsDisabledControlJustPressed(0, 21) then speedIdx = math.min(#speeds, speedIdx + 1); updateDutyHud() end
            if IsDisabledControlJustPressed(0, 36) then speedIdx = math.max(1, speedIdx - 1); updateDutyHud() end
            local s = speeds[speedIdx]
            local move = vector3(0.0, 0.0, 0.0)
            if IsControlPressed(0, 32) then move = move + dir * s end
            if IsControlPressed(0, 33) then move = move - dir * s end
            local right = vector3(dir.y, -dir.x, 0.0)
            if IsControlPressed(0, 35) then move = move + right * s end
            if IsControlPressed(0, 34) then move = move - right * s end
            if IsDisabledControlPressed(0, 38) then move = move + vector3(0.0, 0.0, s) end
            if IsDisabledControlPressed(0, 44) then move = move - vector3(0.0, 0.0, s) end
            local np = pos + move
            SetEntityCoordsNoOffset(ent, np.x, np.y, np.z, true, true, true)
            SetEntityHeading(ent, rot.z)
            Wait(0)
        else
            Wait(250)
        end
    end
end)

-- ---------------- freecam ----------------
local cam = nil
RegisterCommand('ck_freecam', function()
    if not freecam and not can('moderator') then return note('Freecam: intra la datorie, rang minim moderator.', 'error') end
    freecam = not freecam
    local ped = PlayerPedId()
    if freecam then
        local c, r = GetGameplayCamCoord(), GetGameplayCamRot(2)
        cam = CreateCam('DEFAULT_SCRIPTED_CAMERA', true)
        SetCamCoord(cam, c.x, c.y, c.z)
        SetCamRot(cam, r.x, r.y, r.z, 2)
        SetCamFov(cam, 60.0)
        RenderScriptCams(true, true, 300, true, true)
        FreezeEntityPosition(ped, true)
    else
        RenderScriptCams(false, true, 300, true, true)
        if cam then DestroyCam(cam, false) cam = nil end
        ClearFocus()
        FreezeEntityPosition(ped, false)
    end
    updateDutyHud()
end, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste

CreateThread(function()
    while true do
        if freecam and cam then
            DisableAllControlActions(0)
            EnableControlAction(0, 245, true) -- chat (T)
            EnableControlAction(0, 249, true) -- push to talk
            local c = GetCamCoord(cam)
            local r = GetCamRot(cam, 2)
            local mx, my = GetDisabledControlNormal(0, 1), GetDisabledControlNormal(0, 2)
            local rx = math.max(-89.0, math.min(89.0, r.x - my * 8.0))
            local rz = r.z - mx * 8.0
            SetCamRot(cam, rx, 0.0, rz, 2)
            local zr, xr = math.rad(rz), math.rad(rx)
            local n = math.abs(math.cos(xr))
            local fwd = vector3(-math.sin(zr) * n, math.cos(zr) * n, math.sin(xr))
            local right = vector3(fwd.y, -fwd.x, 0.0)
            local s = speeds[speedIdx] * (IsDisabledControlPressed(0, 21) and 3.0 or 1.0)
            local move = vector3(0.0, 0.0, 0.0)
            if IsDisabledControlPressed(0, 32) then move = move + fwd * s end
            if IsDisabledControlPressed(0, 33) then move = move - fwd * s end
            if IsDisabledControlPressed(0, 35) then move = move + right * s end
            if IsDisabledControlPressed(0, 34) then move = move - right * s end
            if IsDisabledControlPressed(0, 38) then move = move + vector3(0.0, 0.0, s) end
            if IsDisabledControlPressed(0, 44) then move = move - vector3(0.0, 0.0, s) end
            local np = c + move
            SetCamCoord(cam, np.x, np.y, np.z)
            SetFocusPosAndVel(np.x, np.y, np.z, 0.0, 0.0, 0.0)
            Wait(0)
        else
            Wait(250)
        end
    end
end)

-- ---------------- invizibil / god / ID-uri ----------------
RegisterCommand('ck_invisible', function()
    if not can('moderator') then return note('Invizibil: intra la datorie, rang minim moderator.', 'error') end
    invisible = not invisible
    local ped = PlayerPedId()
    SetEntityVisible(ped, not invisible, false)
    if invisible then SetEntityAlpha(ped, 90, false) else ResetEntityAlpha(ped) end
    updateDutyHud()
end, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste

RegisterCommand('ck_god', function()
    if not can('moderator') then return note('God mode: intra la datorie, rang minim moderator.', 'error') end
    god = not god
    SetEntityInvincible(PlayerPedId(), god)
    updateDutyHud()
end, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste

CreateThread(function()
    while true do
        if god then SetEntityInvincible(PlayerPedId(), true) end
        if invisible then SetEntityVisible(PlayerPedId(), false, false) end
        Wait(1000)
    end
end)

RegisterCommand('ck_ids', function()
    if not can('helper') then return note('ID-uri: intra la datorie (/adminduty).', 'error') end
    showIds = not showIds
    updateDutyHud()
end, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste

-- ---------------- teleport ----------------
RegisterNetEvent('consta_staff:teleport', function(c)
    local ped = PlayerPedId()
    local veh = GetVehiclePedIsIn(ped, false)
    local ent = veh ~= 0 and GetPedInVehicleSeat(veh, -1) == ped and veh or ped
    DoScreenFadeOut(200)
    Wait(250)
    RequestCollisionAtCoord(c.x, c.y, c.z)
    SetEntityCoords(ent, c.x + 1.0, c.y, c.z, false, false, false, false)
    local t = GetGameTimer() + 2000
    while not HasCollisionLoadedAroundEntity(ent) and GetGameTimer() < t do Wait(50) end
    DoScreenFadeIn(300)
end)

RegisterNetEvent('consta_staff:activeTicket', function(t)
    activeTicket = t
    updateDutyHud()
end)

RegisterCommand('ck_tpticket', function()
    if not activeTicket then return note('Nu ai un ticket activ. Deschide /tickete.', 'error') end
    TriggerServerEvent('consta_staff:action', 'tp', activeTicket.id)
end, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste

RegisterCommand('ck_goback', function() ExecuteCommand('goback') end, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste

local frozen = false
RegisterNetEvent('consta_staff:freeze', function()
    frozen = not frozen
    FreezeEntityPosition(PlayerPedId(), frozen)
    note(frozen and 'Ai fost inghetat de staff.' or 'Poti sa te misti din nou.', frozen and 'error' or 'success')
end)

RegisterNetEvent('consta_staff:announce', function(msg)
    nui('announce', msg)
    PlaySoundFrontend(-1, 'Event_Message_Purple', 'GTAO_FM_Events_Soundset', true)
end)

-- ---------------- vehicule si waypoint ----------------
RegisterNetEvent('consta_staff:spawnCar', function(model)
    local hash = GetHashKey(model)
    if not IsModelInCdimage(hash) or not IsModelAVehicle(hash) then return note('Modelul „' .. model .. '” nu exista.', 'error') end
    RequestModel(hash)
    local t = GetGameTimer() + 8000
    while not HasModelLoaded(hash) and GetGameTimer() < t do Wait(50) end
    local ped = PlayerPedId()
    local old = GetVehiclePedIsIn(ped, false)
    if old ~= 0 then SetEntityAsMissionEntity(old, true, true) DeleteVehicle(old) end
    local c = GetEntityCoords(ped)
    local veh = CreateVehicle(hash, c.x, c.y, c.z, GetEntityHeading(ped), true, false)
    SetVehicleNumberPlateText(veh, 'STAFF')
    SetVehicleOnGroundProperly(veh)
    TaskWarpPedIntoVehicle(ped, veh, -1)
    SetModelAsNoLongerNeeded(hash)
    note('Masina: ' .. model, 'success')
end)

RegisterNetEvent('consta_staff:dv', function()
    local ped = PlayerPedId()
    local veh = GetVehiclePedIsIn(ped, false)
    if veh == 0 then
        local c = GetEntityCoords(ped)
        veh = GetClosestVehicle(c.x, c.y, c.z, 6.0, 0, 70)
    end
    if veh == 0 or not DoesEntityExist(veh) then return note('Nicio masina langa tine.', 'error') end
    SetEntityAsMissionEntity(veh, true, true)
    DeleteVehicle(veh)
    note('Masina stearsa.', 'success')
end)

RegisterNetEvent('consta_staff:tpm', function()
    local blip = GetFirstBlipInfoId(8)
    if not DoesBlipExist(blip) then return note('Pune intai un punct pe harta (waypoint).', 'error') end
    local w = GetBlipInfoIdCoord(blip)
    local ped = PlayerPedId()
    local veh = GetVehiclePedIsIn(ped, false)
    local ent = (veh ~= 0 and GetPedInVehicleSeat(veh, -1) == ped) and veh or ped
    DoScreenFadeOut(250)
    Wait(300)
    local z = 0.0
    for h = 1000.0, 0.0, -25.0 do
        SetEntityCoordsNoOffset(ent, w.x, w.y, h, false, false, false)
        RequestCollisionAtCoord(w.x, w.y, h)
        Wait(20)
        local found, gz = GetGroundZFor_3dCoord(w.x, w.y, h, false)
        if found then z = gz break end
    end
    SetEntityCoordsNoOffset(ent, w.x, w.y, z + 1.0, false, false, false)
    DoScreenFadeIn(400)
end)

-- ---------------- panoul: tickete + admin ----------------
local function openPanel(tab)
    panelOpen = true
    SetNuiFocus(true, true)
    nui('open', { tab = tab, rank = myRank, duty = onDuty })
    TriggerServerEvent('consta_staff:list')
    if tab == 'admin' then TriggerServerEvent('consta_staff:players') end
end

RegisterCommand('tickete', function()
    if not myRank then myRank = LocalPlayer.state.csRank or nil end
    if not myRank then return note('Nu esti in staff.', 'error') end
    openPanel('tickets')
end, false)

RegisterCommand('cadmin', function()
    myRank = LocalPlayer.state.csRank or myRank
    if not myRank or (RankOrder[myRank] or 0) < RankOrder.admin then return note('Doar adminii au acces la /cadmin.', 'error') end
    openPanel('admin')
end, false)

RegisterNetEvent('consta_staff:tickets', function(list, rank, me)
    myRank = rank or myRank
    nui('tickets', { list = list, me = me })
end)

RegisterNetEvent('consta_staff:players', function(list, catalog) nui('players', { list = list, catalog = catalog }) end)
RegisterNetEvent('consta_staff:given', function(kind, id, amount, name, target) nui('given', { kind = kind, id = id, amount = amount, name = name, target = target }) end)

RegisterNetEvent('consta_staff:newTicket', function(t)
    nui('newTicket', t)
    TriggerEvent('chat:addMessage', { color = { 139, 124, 255 }, args = { 'Ticket nou #' .. t.id, ('%s (%s): %s · /tickete'):format(t.player, t.cat, t.text) } })
    PlaySoundFrontend(-1, 'Text_Arrive_Tone', 'Phone_SoundSet_Default', true)
end)

RegisterNetEvent('consta_staff:ticketForm', function()
    panelOpen = true
    SetNuiFocus(true, true)
    nui('ticketForm', nil)
end)

RegisterNUICallback('close', function(_, cb)
    panelOpen = false
    SetNuiFocus(false, false)
    cb('ok')
end)

RegisterNUICallback('action', function(d, cb)
    TriggerServerEvent('consta_staff:action', d.act, d.id, d.text)
    if d.act == 'tp' or d.act == 'bring' then
        panelOpen = false
        SetNuiFocus(false, false)
        nui('hide', nil)
    end
    cb('ok')
end)

RegisterNUICallback('give', function(d, cb)
    TriggerServerEvent('consta_staff:give', d.target, d.kind, d.id, d.amount)
    cb('ok')
end)

RegisterNUICallback('admin', function(d, cb)
    TriggerServerEvent('consta_staff:admin', d.act, d.target, d.value)
    if d.act == 'tp' or d.act == 'bring' then
        panelOpen = false
        SetNuiFocus(false, false)
        nui('hide', nil)
    end
    cb('ok')
end)

-- EasyAdmin: trimitem direct la EasyAdmin (el verifica dreptul tau din grupul dat de rangul CONSTA)
RegisterNUICallback('ea', function(d, cb)
    cb('ok')
    if GetResourceState('EasyAdmin') ~= 'started' then
        return TriggerEvent('consta:notify', 'EasyAdmin nu ruleaza pe server (il instaleaza aplicatia la pornire).', 'error')
    end
    local id = tonumber(d.target)
    if d.act == 'open' then
        panelOpen = false
        SetNuiFocus(false, false)
        nui('hide', nil)
        ExecuteCommand('easyadmin')
        return
    end
    if not id then return TriggerEvent('consta:notify', 'Alege un jucator.', 'error') end
    if d.act == 'warn' then TriggerServerEvent('EasyAdmin:warnPlayer', id, d.reason)
    elseif d.act == 'ban' then
        local secs = tonumber(d.value) or 0
        -- EasyAdmin: o valoare mica = durata in secunde; 10444633200 = permanent
        TriggerServerEvent('EasyAdmin:banPlayer', id, d.reason, secs > 0 and secs or 10444633200)
    elseif d.act == 'screenshot' then TriggerServerEvent('EasyAdmin:TakeScreenshot', id) end
    TriggerEvent('consta:notify', 'Trimis la EasyAdmin.', 'info')
end)

RegisterNUICallback('toggle', function(d, cb)
    local map = { noclip = 'ck_noclip', freecam = 'ck_freecam', invisible = 'ck_invisible', god = 'ck_god', ids = 'ck_ids' }
    if map[d.what] then ExecuteCommand(map[d.what]) end
    cb('ok')
end)

RegisterNUICallback('refresh', function(_, cb)
    TriggerServerEvent('consta_staff:list')
    TriggerServerEvent('consta_staff:players')
    cb('ok')
end)

RegisterNUICallback('createTicket', function(d, cb)
    panelOpen = false
    SetNuiFocus(false, false)
    TriggerServerEvent('consta_staff:create', d.cat, d.text)
    cb('ok')
end)

TriggerEvent('chat:addSuggestion', '/ticket', 'Cere ajutor de la staff', { { name = 'text', help = 'problema ta (sau gol pentru formular)' } })
TriggerEvent('chat:addSuggestion', '/r', 'Raspunde la ticketul tau', { { name = 'text', help = 'mesajul' } })
TriggerEvent('chat:addSuggestion', '/adminduty', 'Staff: intri / iesi de la datorie')
TriggerEvent('chat:addSuggestion', '/tickete', 'Staff: panoul de tickete')
TriggerEvent('chat:addSuggestion', '/cadmin', 'Admin: panoul de admin')
TriggerEvent('chat:addSuggestion', '/tp', 'Staff: teleport la jucator', { { name = 'id', help = 'ID-ul jucatorului (F9)' } })
TriggerEvent('chat:addSuggestion', '/bring', 'Staff: aduce jucatorul la tine', { { name = 'id', help = 'ID-ul jucatorului' } })
TriggerEvent('chat:addSuggestion', '/goback', 'Staff: inapoi unde erai')
TriggerEvent('chat:addSuggestion', '/car', 'Admin: spawn masina', { { name = 'model', help = 'ex: adder, zentorno, t20' } })
TriggerEvent('chat:addSuggestion', '/dv', 'Staff: sterge masina')
TriggerEvent('chat:addSuggestion', '/fix', 'Staff: repara masina')
TriggerEvent('chat:addSuggestion', '/heal', 'Staff: viata + armura', { { name = 'id', help = 'gol = tu' } })
TriggerEvent('chat:addSuggestion', '/tpm', 'Staff: teleport la waypoint')
TriggerEvent('chat:addSuggestion', '/weather', 'Admin: vremea', { { name = 'tip', help = 'CLEAR, RAIN, THUNDER, SNOW, XMAS... sau reset' } })
TriggerEvent('chat:addSuggestion', '/time', 'Admin: ora', { { name = 'ora', help = '0-23 sau reset' } })
TriggerEvent('chat:addSuggestion', '/announce', 'Admin: anunt pe ecran pentru toti', { { name = 'text', help = 'mesajul' } })
TriggerEvent('chat:addSuggestion', '/giveitem', 'Admin: iti dai un item', { { name = 'item', help = 'medkit, armura, nitro, cufar_arme, ammo_pistol...' }, { name = 'bucati', help = 'cate' } })
TriggerEvent('chat:addSuggestion', '/giveweapon', 'Admin: iti dai o arma', { { name = 'arma', help = 'pistol, smg, rifle, carbine, sniper...' }, { name = 'raritate', help = 'Comun / Rar / Epic / Legendar' } })
TriggerEvent('chat:addSuggestion', '/startarena', 'Admin: porneste lobby-ul de arena acum (merge si singur)')
TriggerEvent('chat:addSuggestion', '/stoparena', 'Admin: opreste arena')
TriggerEvent('chat:addSuggestion', '/stopraid', 'Admin: opreste raidul')
TriggerEvent('chat:addSuggestion', '/setrank', 'Admin: rang de staff', { { name = 'id', help = 'ID' }, { name = 'rang', help = 'admin / moderator / helper / none' } })

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    if freecam then RenderScriptCams(false, false, 0, true, true) ClearFocus() end
    local ped = PlayerPedId()
    SetEntityVisible(ped, true, false)
    ResetEntityAlpha(ped)
    SetEntityCollision(ped, true, true)
    FreezeEntityPosition(ped, false)
end)
