-- ============================================================
--  0.19.0: /carry (pe umar), /carry spate (in spate), ostatic din Alt (jucator sau NPC)
-- ============================================================
local ANIM = {
    carry   = { holder = { 'missfinale_c2mcs_1', 'fin_c2_mcs_1_camman', 49 }, held = { 'nm', 'firemans_carry', 33 }, at = { 0.27, 0.15, 0.63, 0.5, 0.5, 180.0 } },
    back    = { holder = { 'anim@arena@celeb@flat@paired@no_props@', 'piggyback_c_player_a', 49 }, held = { 'anim@arena@celeb@flat@paired@no_props@', 'piggyback_c_player_b', 33 }, at = { 0.0, -0.07, 0.45, 0.5, 0.5, 0.0 } },
    hostage = { holder = { 'anim@gangops@hostage@', 'perp_idle', 49 }, held = { 'anim@gangops@hostage@', 'victim_idle', 49 }, at = { -0.24, 0.11, 0.0, 0.5, 0.5, 0.0 } },
}
local state = nil       -- { role, kind, other, npc }
local ask = nil

local function loadDict(d)
    RequestAnimDict(d)
    local t = GetGameTimer()
    while not HasAnimDictLoaded(d) and GetGameTimer() - t < 3000 do Wait(0) end
end
local function play(ped, a) loadDict(a[1]) TaskPlayAnim(ped, a[1], a[2], 8.0, -8.0, -1, a[3], 0, false, false, false) end

local PISTOLS = { GetHashKey('WEAPON_PISTOL'), GetHashKey('WEAPON_COMBATPISTOL'), GetHashKey('WEAPON_HEAVYPISTOL'), GetHashKey('WEAPON_PISTOL50'), GetHashKey('WEAPON_SNSPISTOL'), GetHashKey('WEAPON_VINTAGEPISTOL'), GetHashKey('WEAPON_APPISTOL'), GetHashKey('WEAPON_REVOLVER'), GetHashKey('WEAPON_PISTOL_MK2'), GetHashKey('WEAPON_MACHINEPISTOL') }
local function hasPistol()
    local w = GetSelectedPedWeapon(PlayerPedId())
    for _, p in ipairs(PISTOLS) do if p == w then return true end end
    return false
end

local function closestPlayer(maxd)
    local me = PlayerPedId()
    local pos = GetEntityCoords(me)
    local best, bd
    for _, pl in ipairs(GetActivePlayers()) do
        local ped = GetPlayerPed(pl)
        if ped ~= me then
            local d = #(GetEntityCoords(ped) - pos)
            if d < (maxd or 3.0) and (not bd or d < bd) then best, bd = GetPlayerServerId(pl), d end
        end
    end
    return best
end

-- ---------------- comenzi ----------------
RegisterCommand('carry', function(_, args)
    if state then return TriggerServerEvent('consta:carryStop') end
    local kind = (args[1] == 'spate' or args[1] == 'back') and 'back' or 'carry'
    local t = closestPlayer(3.0)
    if not t then return ClientNotify('Nu e nimeni langa tine (maxim 3 metri).', 'error') end
    TriggerServerEvent('consta:carryReq', t, kind)
end, false)
RegisterCommand('piggyback', function() ExecuteCommand('carry spate') end, false)
TriggerEvent('chat:addSuggestion', '/carry', 'Cari pe umar jucatorul de langa tine. Din nou: il lasi jos. Daca te cara cineva: cobori', { { name = 'spate', help = 'scrie "spate" ca sa-l iei in spate' } })

-- ---------------- cererea (cel cerut) ----------------
RegisterNetEvent('consta:carryAsk', function(d)
    ask = { from = d.from, untilAt = GetGameTimer() + 12000 }
    local what = d.kind == 'carry' and 'sa te care pe umar' or d.kind == 'back' and 'sa te ia in spate' or 'sa te ia ostatic'
    ClientNotify(('%s vrea %s. Y accepti, N refuzi.'):format(d.name, what), 'info')
    CreateThread(function()
        while ask and GetGameTimer() < ask.untilAt do
            Wait(0)
            if IsControlJustReleased(0, 246) then TriggerServerEvent('consta:carryAnswer', true) ask = nil break end   -- Y
            if IsControlJustReleased(0, 306) then TriggerServerEvent('consta:carryAnswer', false) ask = nil break end  -- N
        end
        ask = nil
    end)
end)

-- ---------------- inceput / sfarsit ----------------
RegisterNetEvent('consta:carryStart', function(d)
    state = d
    local me = PlayerPedId()
    local a = ANIM[d.kind]
    ClearPedTasksImmediately(me)
    if d.role == 'held' then
        local other = GetPlayerPed(GetPlayerFromServerId(d.other))
        local o = a.at
        AttachEntityToEntity(me, other, 0, o[1], o[2], o[3], o[4], o[5], o[6], false, false, false, false, 2, false)
        SetEntityCollision(me, false, false)   -- nu-l mai blochezi pe cel care te tine
        play(me, a.held)
    else
        play(me, a.holder)
        if d.kind == 'hostage' then ClientNotify('Ai un ostatic. G ii dai drumul, H il impingi.', 'info') else ClientNotify('/carry sau X il lasi jos.', 'info') end
    end
    -- tine animatia (alte animatii o pot opri)
    CreateThread(function()
        while state == d do
            Wait(0)
            local ped = PlayerPedId()
            local an = d.role == 'held' and a.held or a.holder
            if not IsEntityPlayingAnim(ped, an[1], an[2], 3) then play(ped, an) end
            local op = d.other and GetPlayerPed(GetPlayerFromServerId(d.other))
            if op and op ~= 0 and DoesEntityExist(op) then SetEntityNoCollisionEntity(ped, op, true) SetEntityNoCollisionEntity(op, ped, true) end
            if d.role == 'held' then
                DisableControlAction(0, 21, true) DisableControlAction(0, 22, true) DisableControlAction(0, 24, true) DisableControlAction(0, 25, true)
                DisableControlAction(0, 30, true) DisableControlAction(0, 31, true) DisableControlAction(0, 140, true)
            else
                DisableControlAction(0, 21, true) DisableControlAction(0, 22, true)  -- fara sprint si salt cu cineva in brate
                if d.kind ~= 'hostage' then DisableControlAction(0, 24, true) DisableControlAction(0, 25, true) end
                if d.kind == 'hostage' then
                    if IsControlJustReleased(0, 47) then TriggerServerEvent('consta:carryStop', 'release') end       -- G
                    if IsControlJustReleased(0, 74) then TriggerServerEvent('consta:carryStop', 'shove') end         -- H
                elseif IsControlJustReleased(0, 73) then TriggerServerEvent('consta:carryStop') end                   -- X
            end
        end
    end)
end)

RegisterNetEvent('consta:carryStop', function(d)
    local me = PlayerPedId()
    local was = state
    state = nil
    if d.role == 'held' then DetachEntity(me, true, false) SetEntityCollision(me, true, true) end
    ClearPedTasks(me)
    if d.how == 'shove' then
        if d.role == 'holder' then play(me, { 'reaction@shove', 'shove_var_a', 120 })
        else SetPedToRagdoll(me, 1500, 1500, 0, false, false, false) end
    end
    if was and was.role == 'held' and d.kind == 'carry' then
        local f = GetOffsetFromEntityInWorldCoords(me, 0.0, 0.6, 0.0)
        SetEntityCoords(me, f.x, f.y, f.z - 0.9, false, false, false, false)
    end
end)

-- ---------------- ostatic NPC (tinut de clientul tau) ----------------
local npcHostage = nil
local function releaseNpc(shove)
    local npc = npcHostage
    npcHostage = nil
    TriggerServerEvent('consta:hostageNpc', false)
    SetPoliceIgnorePlayer(PlayerId(), false)
    ClearPedTasks(PlayerPedId())
    if npc and DoesEntityExist(npc) then
        DetachEntity(npc, true, false)
        SetEntityCollision(npc, true, true)
        SetPedCanRagdoll(npc, true)
        local f = GetOffsetFromEntityInWorldCoords(PlayerPedId(), 0.0, 0.9, 0.0)
        SetEntityCoords(npc, f.x, f.y, f.z - 0.98, false, false, false, false)
        ClearPedTasksImmediately(npc)
        if shove then SetPedToRagdoll(npc, 1500, 1500, 0, false, false, false) Wait(1500) end
        TaskReactAndFleePed(npc, PlayerPedId())
        SetEntityAsNoLongerNeeded(npc)
    end
end

local function takeNpc(npc)
    if npcHostage or state then return end
    if not hasPistol() then return ClientNotify('Iti trebuie un pistol in mana.', 'error') end
    NetworkRequestControlOfEntity(npc)
    local t = GetGameTimer()
    while not NetworkHasControlOfEntity(npc) and GetGameTimer() - t < 1000 do Wait(0) NetworkRequestControlOfEntity(npc) end
    SetEntityAsMissionEntity(npc, true, true)
    SetBlockingOfNonTemporaryEvents(npc, true)
    ClearPedTasksImmediately(npc)
    local me = PlayerPedId()
    local a = ANIM.hostage
    AttachEntityToEntity(npc, me, 0, a.at[1], a.at[2], a.at[3], a.at[4], a.at[5], a.at[6], false, false, false, false, 2, false)
    play(npc, a.held)
    play(me, a.holder)
    npcHostage = npc
    TriggerServerEvent('consta:hostageNpc', true)
    SetPedCanRagdoll(npc, false)
    SetEntityCollision(npc, false, false)   -- prins de tine: nu se mai loveste de tine, merge odata cu tine
    -- politia afla doar daca te vede cineva (martorii din street.lua)
    if ReportCrime then ReportCrime('rob', npc) end
    ClientNotify('Ai un ostatic. Cat stai pe loc, politia nu trage. G ii dai drumul, H il impingi.', 'info')
    CreateThread(function()
        while npcHostage do
            Wait(0)
            local ped = PlayerPedId()
            if not DoesEntityExist(npcHostage) or IsEntityDead(npcHostage) or IsEntityDead(ped) then releaseNpc(false) break end
            if not IsEntityPlayingAnim(ped, a.holder[1], a.holder[2], 3) then play(ped, a.holder) end
            if not IsEntityPlayingAnim(npcHostage, a.held[1], a.held[2], 3) then play(npcHostage, a.held) end
            SetEntityNoCollisionEntity(ped, npcHostage, true)
            SetEntityNoCollisionEntity(npcHostage, ped, true)
            DisableControlAction(0, 21, true) DisableControlAction(0, 22, true)
            -- cu ostaticul in brate si fara sa fugi, politia NPC nu trage
            SetPoliceIgnorePlayer(PlayerId(), GetEntitySpeed(ped) < 1.5)
            if IsControlJustReleased(0, 47) then releaseNpc(false) break end
            if IsControlJustReleased(0, 74) then releaseNpc(true) break end
        end
    end)
end

-- ---------------- meniul Alt ----------------
local prevPlayer = PlayerExtraOptions
function PlayerExtraOptions(ent, sid, items)
    if prevPlayer then prevPlayer(ent, sid, items) end
    if state then return end
    local down = IsEntityDead(ent) or GetEntityHealth(ent) <= 101
    items[#items + 1] = { id = 'carry:carry', label = down and 'Cara-l (e cazut)' or 'Cara-l pe umar', icon = 'user' }
    if not down then items[#items + 1] = { id = 'carry:back', label = 'Ia-l in spate', icon = 'user' } end
    if hasPistol() and not down then items[#items + 1] = { id = 'carry:hostage', label = 'Ia ostatic', icon = 'lock' } end
end
local prevNpc2 = NpcOptions
function NpcOptions(npc, items)
    if prevNpc2 then prevNpc2(npc, items) end
    if IsEntityDead(npc) or npcHostage or state then return end
    if hasPistol() then items[#items + 1] = { id = 'carry:npchostage', label = 'Ia ostatic', icon = 'lock' } end
end
for _, k in ipairs({ 'carry', 'back', 'hostage' }) do
    IxActions['carry:' .. k] = function()
        local t = IxTarget()
        if t and t.sid then TriggerServerEvent('consta:carryReq', t.sid, k) end
    end
end
IxActions['carry:npchostage'] = function()
    local t = IxTarget()
    if t and t.ent and DoesEntityExist(t.ent) then takeNpc(t.ent) end
end

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    if npcHostage and DoesEntityExist(npcHostage) then DetachEntity(npcHostage, true, false) end
    if state and state.role == 'held' then DetachEntity(PlayerPedId(), true, false) SetEntityCollision(PlayerPedId(), true, true) end
end)
