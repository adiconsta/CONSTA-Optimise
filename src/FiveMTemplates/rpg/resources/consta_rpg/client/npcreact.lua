-- ============================================================
--  0.22.2: NPC-ii reactioneaza cand tintesti spre ei cu o arma
--  pe jos: se opresc si ridica mainile; soferii franeaza, coboara si ridica mainile.
--  Politia NPC si armata nu se predau. Jaful il faci tot din Alt (Jefuieste).
-- ============================================================
local scared = {}   -- [ped] = GetGameTimer() pana cand tine mainile sus
local SKIP = { [6] = true, [27] = true, [29] = true }   -- politie, SWAT, armata

local function armed(ped)
    local w = GetSelectedPedWeapon(ped)
    return w ~= GetHashKey('WEAPON_UNARMED') and GetWeapontypeGroup(w) ~= GetHashKey('GROUP_UNARMED')
end

local function scare(npc)
    local now = GetGameTimer()
    if scared[npc] and scared[npc] > now then scared[npc] = now + 8000 return end
    scared[npc] = now + 8000
    SetBlockingOfNonTemporaryEvents(npc, true)
    local veh = GetVehiclePedIsIn(npc, false)
    if veh ~= 0 and GetPedInVehicleSeat(veh, -1) == npc then
        TaskVehicleTempAction(npc, veh, 6, 2500)   -- franeaza
        SetTimeout(1200, function()
            if DoesEntityExist(npc) and not IsEntityDead(npc) then
                TaskLeaveVehicle(npc, veh, 256)
                SetTimeout(1800, function()
                    if DoesEntityExist(npc) and not IsEntityDead(npc) then TaskHandsUp(npc, 8000, PlayerPedId(), -1, true) end
                end)
            end
        end)
    elseif veh == 0 then
        ClearPedTasks(npc)
        TaskHandsUp(npc, 8000, PlayerPedId(), -1, true)
    end
end

CreateThread(function()
    while true do
        local sleep = 250
        local me = PlayerPedId()
        if LoggedIn and not InArena and not InRaid and IsPlayerFreeAiming(PlayerId()) and armed(me) then
            sleep = 100
            local ok, ent = GetEntityPlayerIsFreeAimingAt(PlayerId())
            if ok and ent and ent ~= 0 and DoesEntityExist(ent) then
                if GetEntityType(ent) == 2 then ent = GetPedInVehicleSeat(ent, -1) end   -- tintesti masina: soferul
                if ent and ent ~= 0 and GetEntityType(ent) == 1 and not IsPedAPlayer(ent) and not IsEntityDead(ent)
                    and not SKIP[GetPedType(ent)] and #(GetEntityCoords(me) - GetEntityCoords(ent)) < 25.0 then
                    scare(ent)
                end
            end
        end
        -- dupa ce trece frica, isi vad de drum (sau fug, daca inca ai arma in mana)
        local now = GetGameTimer()
        for npc, t in pairs(scared) do
            if now > t then
                scared[npc] = nil
                if DoesEntityExist(npc) and not IsEntityDead(npc) then
                    SetBlockingOfNonTemporaryEvents(npc, false)
                    ClearPedTasks(npc)
                    if armed(me) and #(GetEntityCoords(me) - GetEntityCoords(npc)) < 30.0 then TaskSmartFleePed(npc, me, 120.0, -1, false, false)
                    else TaskWanderStandard(npc, 10.0, 10) end
                end
            end
        end
        Wait(sleep)
    end
end)
