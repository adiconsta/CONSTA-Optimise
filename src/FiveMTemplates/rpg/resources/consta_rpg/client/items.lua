-- ============================================================
--  0.25.2: inainte sa folosesti un item verificam daca are rost (si iti spunem de ce nu),
--  ca sa nu-l pierzi degeaba. Itemele care deschid ceva (cufere, cutii) inchid intai inventarul.
-- ============================================================
ItemFx = { nitroUntil = 0, speedUntil = 0 }

local function driverVehicle()
    local ped = PlayerPedId()
    local v = GetVehiclePedIsIn(ped, false)
    if v == 0 then return nil, 'none' end
    if GetPedInVehicleSeat(v, -1) ~= ped then return nil, 'passenger' end
    return v
end

local function nearVehicle(maxd)
    local ped = PlayerPedId()
    local v = GetVehiclePedIsIn(ped, false)
    if v ~= 0 then return v end
    if PersonalVehicle and DoesEntityExist(PersonalVehicle) and #(GetEntityCoords(ped) - GetEntityCoords(PersonalVehicle)) < (maxd or 5.0) then return PersonalVehicle end
    local best = GetClosestVehicle(GetEntityCoords(ped), maxd or 5.0, 0, 70)
    return best ~= 0 and best or nil
end
NearVehicleForRepair = nearVehicle

local function damaged(v)
    return GetVehicleEngineHealth(v) < 990.0 or GetVehicleBodyHealth(v) < 990.0 or GetVehiclePetrolTankHealth(v) < 990.0 or IsVehicleDamaged(v)
end

--- poate jucatorul sa foloseasca itemul acum? -> ok, mesaj (cand nu), inchide inventarul (cand deschide altceva)
function ItemCheck(id)
    local def = Config.Items[id]
    if not def then return false, 'Itemul asta nu mai exista.' end
    if not Data or (Data.inv or {})[id] == nil or (Data.inv[id] or 0) < 1 then return false, 'Nu mai ai ' .. def.label .. '.' end
    local ped = PlayerPedId()
    if Dead or IsEntityDead(ped) then return false, 'Esti cazut: nu poti folosi nimic acum.' end
    local u = def.use
    local now = GetGameTimer()

    if u == 'heal' then
        if GetEntityHealth(ped) >= GetEntityMaxHealth(ped) then return false, 'Ai deja viata plina: pastreaza trusa pentru mai tarziu.' end
    elseif u == 'snack' then
        if GetEntityHealth(ped) >= GetEntityMaxHealth(ped) then return false, 'Nu ti-e foame: ai viata plina.' end
    elseif u == 'armor' then
        if GetPedArmour(ped) >= 100 then return false, 'Ai deja vesta plina.' end
    elseif u == 'speed' then
        if ItemFx.speedUntil > now then return false, ('Bautura energizanta inca merge (%d s).'):format(math.ceil((ItemFx.speedUntil - now) / 1000)) end
        if IsPedInAnyVehicle(ped, false) then return false, 'Coboara din masina: efectul e pentru alergat si inotat.' end
    elseif u == 'repair' then
        local v = nearVehicle(5.0)
        if not v then return false, 'Nu esti langa o masina: urca in ea sau stai langa ea ca s-o repari.' end
        if not damaged(v) then return false, 'Masina nu are nimic de reparat.' end
    elseif u == 'nitro' then
        local v, why = driverVehicle()
        if not v then return false, why == 'passenger' and 'Doar soferul poate porni nitro-ul.' or 'Nu esti intr-o masina: urca la volan ca sa instalezi butelia de nitro.' end
        local cls = GetVehicleClass(v)
        if cls == 8 or cls == 13 or cls == 14 or cls == 15 or cls == 16 then return false, 'Nitro merge doar pe masini (nu pe moto, barci sau aeronave).' end
        if ItemFx.nitroUntil > now then return false, 'Nitro e deja pornit.' end
    elseif u == 'parachute' then
        if HasPedGotWeapon(ped, GetHashKey('GADGET_PARACHUTE'), false) then return false, 'Ai deja o parasuta pe tine.' end
    elseif u == 'fireworks' then
        if IsPedInAnyVehicle(ped, false) then return false, 'Coboara din masina ca sa aprinzi artificiile.' end
        if GetInteriorFromEntity(ped) ~= 0 then return false, 'Iesi afara: artificiile nu merg in interior.' end
    elseif u == 'plate' then
        local v, why = driverVehicle()
        if not v then return false, why == 'passenger' and 'Placuta o schimba doar soferul: treci la volan.' or 'Urca la volanul masinii tale ca sa schimbi placuta.' end
        if not (AdoptOwnVehicle and AdoptOwnVehicle(v)) then return false, 'Masina asta nu e a ta: placuta o pui doar pe o masina din garajul tau.' end
        return true, nil, true
    elseif u == 'boombox' then
        if IsPedInAnyVehicle(ped, false) then return false, 'Coboara din masina ca sa pui boxa jos.' end
        return true, nil, true
    elseif u == 'seed' then
        if IsPedInAnyVehicle(ped, false) then return false, 'Coboara din masina ca sa plantezi.' end
    elseif u == 'ammo' then
        local w = GetSelectedPedWeapon(ped)
        if w == GetHashKey('WEAPON_UNARMED') then return false, 'Ia arma in mana (1-5 sau din inventar) ca sa incarci gloantele.' end
    elseif u == 'chest' or u == 'crate' or u == 'box' then
        if IsPedInAnyVehicle(ped, false) and GetEntitySpeed(ped) > 2.0 then return false, 'Opreste masina ca sa deschizi.' end
        return true, nil, true   -- inchidem inventarul: se deschide fereastra cu ce ai castigat
    elseif u == 'bag' then
        if IsPedInAnyVehicle(ped, false) then return false, 'Coboara din masina ca sa-ti pui rucsacul.' end
    elseif u == 'wallet' then
        return true, nil, true
    end
    return true
end

--- folosire din inventar sau din bara rapida
function UseItemChecked(id)
    local ok, msg, close = ItemCheck(id)
    if not ok then
        PlaySoundFrontend(-1, 'ERROR', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
        -- inchidem inventarul ca sa vezi clar de ce nu merge
        if MenuOpen then Nui('close', nil) CloseFocus() end
        return ClientNotify(msg, 'error')
    end
    if close and MenuOpen then
        Nui('close', nil)
        CloseFocus()
    end
    TriggerServerEvent('consta:useItem', id)
end

-- ---------------- /flip si /repair ----------------
local lastFlip, lastRepair = 0, 0

RegisterCommand('flip', function()
    local ped = PlayerPedId()
    local v = GetVehiclePedIsIn(ped, false)
    if v == 0 then v = GetClosestVehicle(GetEntityCoords(ped), 5.0, 0, 70) end
    if not v or v == 0 then return ClientNotify('Nu e nicio masina langa tine (sub 5 metri).', 'error') end
    if GetEntitySpeed(v) > 2.0 then return ClientNotify('Masina inca se misca.', 'error') end
    local roll = math.abs(GetEntityRoll(v))
    if IsVehicleOnAllWheels(v) and roll < 30.0 then return ClientNotify('Masina e deja pe roti.', 'info') end
    if GetGameTimer() - lastFlip < 10000 then return ClientNotify('Asteapta putin inainte s-o intorci din nou.', 'error') end
    lastFlip = GetGameTimer()
    NetworkRequestControlOfEntity(v)
    local t = GetGameTimer() + 1000
    while not NetworkHasControlOfEntity(v) and GetGameTimer() < t do Wait(0) NetworkRequestControlOfEntity(v) end
    -- impingi masina (animatie) apoi o pui pe roti
    if GetVehiclePedIsIn(ped, false) == 0 then
        TaskTurnPedToFaceEntity(ped, v, 600)
        Wait(600)
        RequestAnimDict('missfinale_c2ig_11')
        local t2 = GetGameTimer() + 2000
        while not HasAnimDictLoaded('missfinale_c2ig_11') and GetGameTimer() < t2 do Wait(10) end
        TaskPlayAnim(ped, 'missfinale_c2ig_11', 'pushcar_offcliff_m', 2.0, -2.0, 2500, 1, 0, false, false, false)
        Wait(2200)
        ClearPedTasks(ped)
    end
    local c = GetEntityCoords(v)
    SetEntityRotation(v, 0.0, 0.0, GetEntityHeading(v), 2, true)
    SetEntityCoords(v, c.x, c.y, c.z + 0.6, false, false, false, false)
    SetVehicleOnGroundProperly(v)
    PlaySoundFrontend(-1, 'PICK_UP', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
    ClientNotify('Masina e din nou pe roti.', 'success')
end, false)
TriggerEvent('chat:addSuggestion', '/flip', 'Pui pe roti masina rasturnata de langa tine')

RegisterCommand('repair', function()
    local v = nearVehicle(5.0)
    if not v then return ClientNotify('Nu esti langa o masina (sau in ea).', 'error') end
    if not damaged(v) then return ClientNotify('Masina nu are nimic de reparat.', 'info') end
    if GetEntitySpeed(v) > 1.0 then return ClientNotify('Opreste masina ca s-o repari.', 'error') end
    if GetGameTimer() - lastRepair < 5000 then return end
    lastRepair = GetGameTimer()
    TriggerServerEvent('consta:repairCmd')
end, false)
TriggerEvent('chat:addSuggestion', '/repair', 'Repari masina in care esti sau de langa tine (costa bani; staff-ul la /adminduty gratis)')
RegisterCommand('repara', function() ExecuteCommand('repair') end, false)

RegisterNetEvent('consta:repairDo', function(price)
    local ped = PlayerPedId()
    local v = nearVehicle(5.0)
    if not v then return end
    local inside = GetVehiclePedIsIn(ped, false) == v
    if not inside then
        -- reparatie cu capota deschisa
        TaskTurnPedToFaceEntity(ped, v, 600)
        Wait(600)
        SetVehicleDoorOpen(v, 4, false, false)
        TaskStartScenarioInPlace(ped, 'PROP_HUMAN_BUM_BIN', 0, true)
    end
    Nui('craftProgress', { label = 'Repari masina', seconds = inside and 3 or 6, times = 1 })
    Wait(inside and 3000 or 6000)
    Nui('craftDone', {})
    ClearPedTasks(ped)
    if not DoesEntityExist(v) then return end
    NetworkRequestControlOfEntity(v)
    SetVehicleFixed(v)
    SetVehicleDeformationFixed(v)
    SetVehicleEngineHealth(v, 1000.0)
    SetVehicleBodyHealth(v, 1000.0)
    SetVehiclePetrolTankHealth(v, 1000.0)
    SetVehicleUndriveable(v, false)
    SetVehicleDoorShut(v, 4, false)
    PlaySoundFrontend(-1, 'PICK_UP', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
    ClientNotify(price > 0 and ('Masina e reparata (%s$).'):format(FormatMoney(price)) or 'Masina e reparata.', 'success')
end)
