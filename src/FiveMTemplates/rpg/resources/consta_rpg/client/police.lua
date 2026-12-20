-- ============================================================
--  0.21.0: politia (client): uniforma la duty, armureria, obiecte pe drum (conuri, bariere, tepi),
--  parcarea masinii de serviciu. Idei din ars_policejob, refacute pe CONSTA.
-- ============================================================
FactionVehicle = nil

local function myFaction() return LocalPlayer.state.csFaction end
local function duty() return LocalPlayer.state.csFDuty == true end

-- ---------------- uniforma ----------------
local function wearUniform()
    local f = myFaction()
    local u = f and Config.Factions[f.id] and Config.Factions[f.id].uniform
    if not u then return end
    local ped = PlayerPedId()
    local g = GetEntityModel(ped) == GetHashKey('mp_f_freemode_01') and 'f' or 'm'
    local set = u[g]
    if not set then return end
    for c, v in pairs(set.comps or {}) do SetPedComponentVariation(ped, tonumber(c), v[1], v[2], 0) end
    for p, v in pairs(set.props or {}) do SetPedPropIndex(ped, tonumber(p), v[1], v[2], true) end
end

function ApplyUniform(on)
    if on then wearUniform()
    elseif Data and Data.look and ApplyLook then ApplyLook(Data.look) end
end
-- dupa respawn / schimbarea aspectului, la duty ramai in uniforma
AddEventHandler('consta:lookApplied', function() if duty() then SetTimeout(900, wearUniform) end end)

-- ---------------- armureria ----------------
RegisterNetEvent('consta:armory', function(list)
    local items = {}
    for _, a in ipairs(list) do
        items[#items + 1] = {
            id = a.item, title = ('%dx %s'):format(a.count, a.label), img = a.img, badge = '',
            sub = a.locked and ('Gradul %d sau mai mare'):format(a.rank) or ('Mai poti lua %d in tura asta (din %d)'):format(math.max(0, a.left), a.perDuty),
            tag = a.locked and 'BLOCAT' or (a.left >= a.count and 'DISPONIBIL' or 'TERMINAT'), tagColor = a.locked and '#FF6B5A' or (a.left >= a.count and '#5EE38E' or '#A9B4C6'),
            disabled = a.locked or a.left < a.count,
            actions = { { id = 'take', label = 'Ia', style = 'primary', disabled = a.locked or a.left < a.count } },
        }
    end
    local f = myFaction()
    OpenList({ id = 'armory', kicker = f and f.label or 'POLITIE', title = 'Armureria', desc = 'Echipament gratuit pentru tura asta. Limitele se reseteaza cand intri din nou la duty.', items = items, grid = true },
        function(item) TriggerServerEvent('consta:armoryTake', item) end)
end)

-- ---------------- masina de serviciu: obiecte din portbagaj + parcare ----------------
local function nearGarage()
    local f = myFaction()
    local g = f and Config.Factions[f.id].garage
    return g and #(GetEntityCoords(PlayerPedId()) - vector3(g.x, g.y, g.z)) < 30.0
end

local prevStreet = StreetVehicleOptions
function StreetVehicleOptions(veh, opts)
    if prevStreet then prevStreet(veh, opts) end
    if duty() and FactionVehicle and veh == FactionVehicle then
        opts[#opts + 1] = { id = 'pol:props', label = 'Obiecte din portbagaj', icon = 'box' }
        if nearGarage() then opts[#opts + 1] = { id = 'pol:park', label = 'Parcheaza la sectie', icon = 'park' } end
    end
end

local function placeProp(d)
    local ped = PlayerPedId()
    local pos = GetOffsetFromEntityInWorldCoords(ped, 0.0, 1.3, 0.0)
    local ok, gz = GetGroundZFor_3dCoord(pos.x, pos.y, pos.z + 1.0, false)
    RequestAnimDict('pickup_object')
    local t = GetGameTimer() + 1500
    while not HasAnimDictLoaded('pickup_object') and GetGameTimer() < t do Wait(20) end
    TaskPlayAnim(ped, 'pickup_object', 'pickup_low', 8.0, -8.0, 1200, 0, 0, false, false, false)
    Wait(700)
    TriggerServerEvent('consta:propPlace', d.id, pos.x, pos.y, ok and gz or pos.z - 0.98, GetEntityHeading(ped) + (d.spike and 90.0 or 0.0))
end

IxActions['pol:props'] = function()
    local f = myFaction()
    local items = {}
    for _, d in ipairs(Config.PoliceProps) do
        local locked = f and (d.rank or 1) > (f.rank or 1)
        items[#items + 1] = { id = d.id, title = d.label, sub = locked and ('Gradul %d sau mai mare'):format(d.rank) or (d.spike and 'Sparg rotile oricui trece peste' or 'Se pune in fata ta'),
            tag = d.spike and 'TEPI' or 'OBIECT', tagColor = d.spike and '#FF6B5A' or '#3D8BFF', disabled = locked,
            actions = { { id = 'place', label = 'Pune', style = 'primary', disabled = locked } } }
    end
    OpenList({ id = 'polprops', kicker = 'PORTBAGAJ', title = 'Obiecte pe drum', desc = ('Maxim %d puse odata. Le ridici cu E langa ele.'):format(Config.PolicePropMax), items = items },
        function(id)
            for _, d in ipairs(Config.PoliceProps) do if d.id == id then CloseSys() placeProp(d) end end
        end)
end

IxActions['pol:park'] = function()
    if FactionVehicle and DoesEntityExist(FactionVehicle) then
        TaskLeaveVehicle(PlayerPedId(), FactionVehicle, 0)
        local v = FactionVehicle
        FactionVehicle = nil
        SetTimeout(1500, function() DeleteVeh(v) end)
        ClientNotify('Masina a fost parcata la sectie.', 'success')
    end
end

-- ---------------- ridici obiectele (E) si tepii sparg rotile ----------------
local HASH = {}
local SPIKE = nil
for _, d in ipairs(Config.PoliceProps) do
    HASH[#HASH + 1] = GetHashKey(d.model)
    if d.spike then SPIKE = GetHashKey(d.model) end
end

CreateThread(function()
    while true do
        local sleep = 700
        local ped = PlayerPedId()
        local pos = GetEntityCoords(ped)
        -- tepi: soferul care trece peste ramane fara roti
        local veh = GetVehiclePedIsIn(ped, false)
        if SPIKE and veh ~= 0 and GetPedInVehicleSeat(veh, -1) == ped then
            sleep = 200
            local obj = GetClosestObjectOfType(pos.x, pos.y, pos.z, 6.0, SPIKE, false, false, false)
            if obj ~= 0 and IsEntityTouchingEntity(veh, obj) then
                for w = 0, 7 do if not IsVehicleTyreBurst(veh, w, false) then SetVehicleTyreBurst(veh, w, true, 1000.0) end end
            end
        end
        -- ridicat (doar la duty)
        if duty() and veh == 0 and not MenuOpen then
            for _, h in ipairs(HASH) do
                local obj = GetClosestObjectOfType(pos.x, pos.y, pos.z, 1.8, h, false, false, false)
                if obj ~= 0 and Entity(obj).state.csProp then
                    sleep = 0
                    HelpText('~INPUT_CONTEXT~ Ridica obiectul')
                    if IsControlJustReleased(0, 38) then TriggerServerEvent('consta:propRemove', ObjToNet(obj)) end
                    break
                end
            end
        end
        Wait(sleep)
    end
end)
