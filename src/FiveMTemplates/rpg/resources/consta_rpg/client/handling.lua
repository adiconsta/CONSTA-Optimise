-- ============================================================
--  0.27.0: editorul de handling (/handling, doar admin): schimbi pe loc, testezi, salvezi pe model.
--  Idei luate din kerminal/vehicleDebug (editare live + masuratori) si editorele de handling.meta.
-- ============================================================
local FIELDS = {
    -- { camp, grup, nume, explicatie, min, max, pas }
    { 'fInitialDriveForce', 'Motor', 'Puterea motorului', 'Cat de tare trage motorul. Mai mare = accelerezi mai repede.', 0.05, 2.5, 0.005 },
    { 'fInitialDriveMaxFlatVel', 'Motor', 'Viteza maxima', 'Viteza maxima pe drum drept. Mai mare = merge mai repede (si e nevoie de putere ca s-o atinga).', 50, 600, 1 },
    { 'fDriveInertia', 'Motor', 'Turatia', 'Cat de repede urca si coboara turatia motorului.', 0.1, 2.0, 0.01 },
    { 'nInitialDriveGears', 'Motor', 'Numar de trepte', 'Cate trepte are cutia de viteze.', 1, 10, 1 },
    { 'fClutchChangeRateScaleUpShift', 'Motor', 'Schimbare in sus', 'Cat de repede schimba treapta in sus.', 0.5, 12, 0.1 },
    { 'fClutchChangeRateScaleDownShift', 'Motor', 'Schimbare in jos', 'Cat de repede schimba treapta in jos.', 0.5, 12, 0.1 },
    { 'fDriveBiasFront', 'Motor', 'Tractiune fata / spate', '0 = spate, 1 = fata, 0.5 = 4x4.', 0, 1, 0.01 },
    { 'fBrakeForce', 'Frane', 'Puterea franei', 'Cat de repede opreste. Prea mare = blocheaza rotile.', 0.1, 3.0, 0.01 },
    { 'fBrakeBiasFront', 'Frane', 'Frana fata / spate', 'Cata frana e pe rotile din fata (0.5 = egal).', 0, 1, 0.01 },
    { 'fHandBrakeForce', 'Frane', 'Frana de mana', 'Cat de tare tine frana de mana (pentru drift / intoarceri).', 0.1, 3.0, 0.01 },
    { 'fTractionCurveMax', 'Aderenta', 'Aderenta in viraje', 'Cat de bine tine drumul. Mai mare = mai lipita de asfalt.', 0.5, 4.0, 0.01 },
    { 'fTractionCurveMin', 'Aderenta', 'Aderenta cand derapeaza', 'Cata aderenta are cand alunecă. Mai mic = drift mai usor.', 0.5, 4.0, 0.01 },
    { 'fTractionCurveLateral', 'Aderenta', 'Unghiul de derapaj', 'La ce unghi incepe sa alunece in lateral.', 5, 35, 0.1 },
    { 'fTractionLossMult', 'Aderenta', 'Pierdere pe iarba / pamant', 'Cata aderenta pierde in afara asfaltului.', 0, 2, 0.01 },
    { 'fLowSpeedTractionLossMult', 'Aderenta', 'Patinare la plecare', 'Cat patineaza rotile cand pleci de pe loc (burnout).', 0, 3, 0.01 },
    { 'fTractionBiasFront', 'Aderenta', 'Aderenta fata / spate', 'Cata aderenta e pe fata (0.5 = egal).', 0.01, 0.99, 0.01 },
    { 'fSteeringLock', 'Directie', 'Unghiul volanului', 'Cat de mult vireaza rotile. Mai mare = intoarce mai strans.', 10, 75, 0.5 },
    { 'fSuspensionForce', 'Suspensie', 'Tarie suspensie', 'Mai mare = suspensie mai tare (sport).', 0.5, 5, 0.01 },
    { 'fSuspensionCompDamp', 'Suspensie', 'Amortizare la apasare', 'Cat de repede se comprima suspensia.', 0.1, 3, 0.01 },
    { 'fSuspensionReboundDamp', 'Suspensie', 'Amortizare la revenire', 'Cat de repede revine suspensia.', 0.1, 4, 0.01 },
    { 'fSuspensionRaise', 'Suspensie', 'Inaltimea masinii', 'Negativ = mai jos (stance), pozitiv = mai sus.', -0.15, 0.15, 0.001 },
    { 'fSuspensionUpperLimit', 'Suspensie', 'Cursa in sus', 'Cat urca roata in aripa.', 0, 0.3, 0.001 },
    { 'fSuspensionLowerLimit', 'Suspensie', 'Cursa in jos', 'Cat coboara roata.', -0.3, 0, 0.001 },
    { 'fAntiRollBarForce', 'Suspensie', 'Bara antiruliu', 'Cat se inclina in viraje. Mai mare = se inclina mai putin.', 0, 3, 0.01 },
    { 'fRollCentreHeightFront', 'Suspensie', 'Centrul de ruliu fata', 'Mai mare = se inclina mai putin in fata.', -0.2, 0.6, 0.01 },
    { 'fRollCentreHeightRear', 'Suspensie', 'Centrul de ruliu spate', 'Mai mare = se inclina mai putin in spate.', -0.2, 0.6, 0.01 },
    { 'fMass', 'Caroserie', 'Masa (kg)', 'Greutatea masinii. Grea = stabila dar leneasa; usoara = vioaie.', 300, 10000, 10 },
    { 'fInitialDragCoeff', 'Caroserie', 'Frecarea cu aerul', 'Mai mic = mai putina rezistenta (viteza mai mare).', 0, 100, 0.1 },
    { 'fDownforceModifier', 'Caroserie', 'Apasare aerodinamica', 'Mai mare = lipita de drum la viteza mare.', 0, 100, 0.1 },
    { 'fCollisionDamageMult', 'Daune', 'Daune la ciocnire', 'Cat de tare se strica la impact.', 0, 5, 0.01 },
    { 'fDeformationDamageMult', 'Daune', 'Deformare', 'Cat se indoaie caroseria.', 0, 5, 0.01 },
    { 'fEngineDamageMult', 'Daune', 'Daune la motor', 'Cat de usor se strica motorul.', 0, 5, 0.01 },
}

local Saved, ver = {}, 0      -- [hash text] = { vals, orig, label }
local applied = {}            -- [vehicul] = versiunea aplicata
local hd = nil                -- editorul deschis: { veh, key, label, orig }

local function getVal(veh, k)
    if k:sub(1, 1) == 'n' then return GetVehicleHandlingInt(veh, 'CHandlingData', k) end
    return GetVehicleHandlingFloat(veh, 'CHandlingData', k)
end
local function setVal(veh, k, v)
    v = tonumber(v)
    if not v then return end
    if k:sub(1, 1) == 'n' then SetVehicleHandlingInt(veh, 'CHandlingData', k, math.floor(v))
    else SetVehicleHandlingFloat(veh, 'CHandlingData', k, v + 0.0) end
end
local function applyAll(veh, vals)
    for k, v in pairs(vals or {}) do setVal(veh, k, v) end
    -- viteza maxima si puterea se recalculeaza doar asa
    ModifyVehicleTopSpeed(veh, 1.0)
end
local function readAll(veh)
    local o = {}
    for _, f in ipairs(FIELDS) do o[f[1]] = getVal(veh, f[1]) end
    return o
end
local function labelOf(veh)
    local dn = GetDisplayNameFromVehicleModel(GetEntityModel(veh))
    local l = GetLabelText(dn)
    if l and l ~= 'NULL' and l ~= '' then return l end
    return dn ~= 'CARNOTFOUND' and dn or 'Masina'
end

RegisterNetEvent('consta:handlingAll', function(all)
    Saved = type(all) == 'table' and all or {}
    ver = ver + 1
end)
RegisterNetEvent('consta:handlingRestore', function(key, orig)
    local veh = GetVehiclePedIsIn(PlayerPedId(), false)
    if veh ~= 0 and tostring(GetEntityModel(veh)) == key then applyAll(veh, orig) applied[veh] = ver end
    if hd and hd.key == key then Nui('hdValues', { vals = readAll(hd.veh), saved = false }) end
end)

-- handling-ul salvat se pune cand conduci modelul (cine conduce simuleaza masina)
CreateThread(function()
    while not LoggedIn do Wait(1000) end
    TriggerServerEvent('consta:handlingSync')
    while true do
        Wait(500)
        local ped = PlayerPedId()
        local veh = GetVehiclePedIsIn(ped, false)
        if veh ~= 0 and GetPedInVehicleSeat(veh, -1) == ped and applied[veh] ~= ver then
            local e = Saved[tostring(GetEntityModel(veh))]
            if e and e.vals and not (hd and hd.veh == veh) then applyAll(veh, e.vals) end
            applied[veh] = ver
        end
    end
end)

-- ---------------- editorul ----------------
RegisterCommand('handling', function()
    local ped = PlayerPedId()
    local veh = GetVehiclePedIsIn(ped, false)
    if veh == 0 or GetPedInVehicleSeat(veh, -1) ~= ped then return ClientNotify('Urca la volanul masinii pe care vrei s-o reglezi.', 'error') end
    TriggerServerEvent('consta:handlingOpen')
end, false)
TriggerEvent('chat:addSuggestion', '/handling', 'Admin: editorul de handling pentru masina in care esti (se salveaza pe model)')

local tele = nil
RegisterNetEvent('consta:handlingOpen', function(all)
    Saved = all or Saved
    local ped = PlayerPedId()
    local veh = GetVehiclePedIsIn(ped, false)
    if veh == 0 then return end
    local key = tostring(GetEntityModel(veh))
    local e = Saved[key]
    local cur = readAll(veh)
    hd = { veh = veh, key = key, label = labelOf(veh), orig = (e and e.orig and next(e.orig)) and e.orig or cur }
    local fields = {}
    for i, f in ipairs(FIELDS) do fields[i] = { k = f[1], g = f[2], n = f[3], d = f[4], min = f[5], max = f[6], step = f[7] } end
    Nui('handling', { label = hd.label, key = key, fields = fields, vals = cur, orig = hd.orig, saved = e ~= nil, by = e and e.by or nil })
    OpenFocus()
    tele = { top = 0, t0 = nil, zero100 = nil, brakeFrom = nil, brakeDist = nil }
    CreateThread(function()
        while hd do
            local v = hd.veh
            if not DoesEntityExist(v) then break end
            local sp = GetEntitySpeed(v) * 3.6
            if sp > tele.top then tele.top = sp end
            -- 0-100: pornesti de pe loc
            if sp < 1.0 then tele.t0 = GetGameTimer() elseif tele.t0 and sp >= 100.0 then tele.zero100 = (GetGameTimer() - tele.t0) / 1000 tele.t0 = nil end
            -- 100-0: franezi de la 100
            if sp >= 100.0 and IsControlPressed(0, 72) and not tele.brakeFrom then tele.brakeFrom = GetEntityCoords(v) end
            if tele.brakeFrom and sp < 1.0 then tele.brakeDist = #(GetEntityCoords(v) - tele.brakeFrom) tele.brakeFrom = nil end
            if tele.brakeFrom and not IsControlPressed(0, 72) and sp > 5.0 then tele.brakeFrom = nil end
            Nui('hdTele', { speed = math.floor(sp), top = math.floor(tele.top), z100 = tele.zero100, brake = tele.brakeDist, gear = GetVehicleCurrentGear(v), rpm = GetVehicleCurrentRpm(v) })
            Wait(100)
        end
    end)
end)

RegisterNUICallback('hdSet', function(d, cb)
    cb('ok')
    if not hd or not DoesEntityExist(hd.veh) or type(d.k) ~= 'string' then return end
    setVal(hd.veh, d.k, d.v)
    if d.k == 'fInitialDriveMaxFlatVel' or d.k == 'fInitialDriveForce' then ModifyVehicleTopSpeed(hd.veh, 1.0) end
end)
RegisterNUICallback('hdSetAll', function(d, cb)
    cb('ok')
    if hd and DoesEntityExist(hd.veh) then applyAll(hd.veh, d.vals) end
end)
RegisterNUICallback('hdSave', function(d, cb)
    cb('ok')
    if not hd then return end
    TriggerServerEvent('consta:handlingSave', hd.key, d.vals, hd.orig, hd.label)
end)
RegisterNUICallback('hdReset', function(_, cb)
    cb('ok')
    if not hd then return end
    applyAll(hd.veh, hd.orig)
    TriggerServerEvent('consta:handlingReset', hd.key)
    Nui('hdValues', { vals = readAll(hd.veh), saved = false })
end)
RegisterNUICallback('hdTeleReset', function(_, cb) cb('ok') if tele then tele.top, tele.zero100, tele.brakeDist = 0, nil, nil end end)
RegisterNUICallback('hdClose', function(_, cb)
    cb('ok')
    hd = nil
    Nui('handling', nil)
    CloseFocus()
end)
AddEventHandler('consta:escAll', function() if hd then hd = nil Nui('handling', nil) end end)
