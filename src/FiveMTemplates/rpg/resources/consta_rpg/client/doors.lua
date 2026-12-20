-- ============================================================
--  0.21.0: usi incuiate (client)
--  E langa usa = incuie / descuie (daca ai cheie), G = sperclu / politia sparge usa.
--  Admin: /usa = adaugi o usa (te uiti la ea, E; G pentru a doua usa la usile duble), /usi = lista.
-- ============================================================
local Doors = {}         -- [id] = door
local Hash = {}          -- [id] = { hash1, hash2 }
local building = false

local function hashes(d)
    local out = {}
    for i = 1, #d.doors do out[i] = GetHashKey(('csdoor_%s_%d'):format(d.id, i)) end
    return out
end

local function center(d)
    local x, y, z = 0, 0, 0
    for _, p in ipairs(d.doors) do x, y, z = x + p.x, y + p.y, z + p.z end
    local n = #d.doors
    return vector3(x / n, y / n, z / n)
end

local function apply(d)
    for i, h in ipairs(Hash[d.id] or {}) do
        local p = d.doors[i]
        if not IsDoorRegisteredWithSystem(h) then AddDoorToSystem(h, p.model, p.x, p.y, p.z, false, false, false) end
        DoorSystemSetDoorState(h, d.locked and 1 or 0, false, false)
    end
end

local function add(d)
    if Doors[d.id] then for _, h in ipairs(Hash[d.id] or {}) do if IsDoorRegisteredWithSystem(h) then RemoveDoorFromSystem(h) end end end
    d.c = center(d)
    Doors[d.id] = d
    Hash[d.id] = hashes(d)
    apply(d)
end

RegisterNetEvent('consta:doorsAll', function(list)
    for id in pairs(Doors) do for _, h in ipairs(Hash[id] or {}) do if IsDoorRegisteredWithSystem(h) then RemoveDoorFromSystem(h) end end end
    Doors, Hash = {}, {}
    for _, d in ipairs(list or {}) do add(d) end
end)
RegisterNetEvent('consta:doorAdd', function(d) add(d) end)
RegisterNetEvent('consta:doorRemove', function(id)
    for _, h in ipairs(Hash[id] or {}) do if IsDoorRegisteredWithSystem(h) then DoorSystemSetDoorState(h, 0, false, false) RemoveDoorFromSystem(h) end end
    Doors[id], Hash[id] = nil, nil
end)
RegisterNetEvent('consta:doorState', function(id, locked)
    local d = Doors[id]
    if not d then return end
    d.locked = locked
    apply(d)
    if #(GetEntityCoords(PlayerPedId()) - d.c) < 12.0 then
        PlaySoundFromCoord(-1, locked and 'Remote_Control_Close' or 'Remote_Control_Open', d.c.x, d.c.y, d.c.z, 'PI_Menu_Sounds', false, 0, false)
    end
end)

CreateThread(function()
    while not LoggedIn do Wait(1000) end
    TriggerServerEvent('consta:doorsGet')
end)

-- ghicim pe client daca ai cheie (doar pentru text; serverul decide)
local function hasKey(d)
    local st = LocalPlayer.state
    if st.csDuty and (st.csRank == 'admin' or st.csRank == 'owner') then return true end
    local a = d.access
    if a == 'everyone' then return true end
    if a == 'staff' then return st.csDuty == true end
    local f = st.csFaction
    if a == 'police' or a == 'detectives' then return f and f.id == a and st.csFDuty == true end
    if a == 'law' then return f and (f.id == 'police' or f.id == 'detectives') and st.csFDuty == true end
    return nil  -- owner / clan: nu stim sigur
end

local busy = false
local function pick(d)
    if busy then return end
    busy = true
    local ped = PlayerPedId()
    TriggerServerEvent('consta:doorPickStart', d.id)
    TaskTurnPedToFaceCoord(ped, d.c.x, d.c.y, d.c.z, 700)
    Wait(600)
    RequestAnimDict('mp_common_heist')
    local t = GetGameTimer() + 2000
    while not HasAnimDictLoaded('mp_common_heist') and GetGameTimer() < t do Wait(20) end
    TaskPlayAnim(ped, 'mp_common_heist', 'pick_door', 3.0, 3.0, -1, 49, 0, false, false, false)
    local t0 = GetGameTimer()
    local ok = SkillCheck and SkillCheck(4, 1.1) or true
    -- minim lockpickTime secunde, ca sa se vada efortul (si serverul verifica)
    while GetGameTimer() - t0 < Config.Doors.lockpickTime * 1000 do Wait(100) end
    ClearPedTasks(ped)
    TriggerServerEvent('consta:doorPickEnd', ok)
    busy = false
end

local function breach(d)
    if busy then return end
    busy = true
    local ped = PlayerPedId()
    TaskTurnPedToFaceCoord(ped, d.c.x, d.c.y, d.c.z, 700)
    Wait(500)
    RequestAnimDict('missheistfbi3b_ig7')
    local t = GetGameTimer() + 2000
    while not HasAnimDictLoaded('missheistfbi3b_ig7') and GetGameTimer() < t do Wait(20) end
    TaskPlayAnim(ped, 'missheistfbi3b_ig7', 'lift_fibagent_loop', 3.0, 3.0, -1, 1, 0, false, false, false)
    Wait(Config.Doors.breachTime * 1000)
    ClearPedTasks(ped)
    TriggerServerEvent('consta:doorBreach', d.id)
    busy = false
end

-- usa cea mai apropiata: text + taste
CreateThread(function()
    while true do
        local sleep = 600
        if LoggedIn and not building and next(Doors) then
            local pos = GetEntityCoords(PlayerPedId())
            local best, bd
            for _, d in pairs(Doors) do
                local dist = #(pos - d.c)
                if dist < 12.0 and (not bd or dist < bd) then best, bd = d, dist end
            end
            if best then
                sleep = bd < 4.0 and 0 or 250
                if bd < Config.Doors.distance + 0.6 and not MenuOpen and not IsPedInAnyVehicle(PlayerPedId(), false) then
                    sleep = 0
                    local key = hasKey(best)
                    local txt = (best.locked and '~r~INCUIAT' or '~g~DESCUIAT') .. '~s~ · ' .. best.label
                    if key ~= false then txt = txt .. '\n~b~[E]~s~ ' .. (best.locked and 'Descuie' or 'Incuie') end
                    local cop = LocalPlayer.state.csFDuty == true
                    local hasPick = Data and Data.inv and (Data.inv.sperclu or 0) > 0
                    if best.locked and not key then
                        if cop then txt = txt .. '\n~b~[G]~s~ Sparge usa'
                        elseif best.lockpick and hasPick then txt = txt .. '\n~b~[G]~s~ Sperclu' end
                    end
                    Text3D(best.c.x, best.c.y, best.c.z + 0.2, txt, 0.34)
                    if not busy then
                        if IsControlJustReleased(0, 38) and key ~= false then TriggerServerEvent('consta:doorToggle', best.id)
                        elseif IsControlJustReleased(0, 47) and best.locked and not key then
                            if cop then breach(best) elseif best.lockpick and hasPick then pick(best) end
                        end
                    end
                end
            end
        end
        Wait(sleep)
    end
end)

-- ---------------- admin: /usa (adaugi) si /usi (lista) ----------------
local function camDir()
    local r = GetGameplayCamRot(2)
    local x, z = math.rad(r.x), math.rad(r.z)
    return vector3(-math.sin(z) * math.abs(math.cos(x)), math.cos(z) * math.abs(math.cos(x)), math.sin(x))
end
local function aimedObject()
    local from = GetGameplayCamCoord()
    local to = from + camDir() * 8.0
    local ray = StartExpensiveSynchronousShapeTestLosProbe(from.x, from.y, from.z, to.x, to.y, to.z, 16, PlayerPedId(), 7)
    local _, hit, _, _, ent = GetShapeTestResult(ray)
    if hit == 1 and ent ~= 0 and GetEntityType(ent) == 3 then return ent end
    return nil
end

local function accessOptions()
    local o = {}
    for _, a in ipairs(Config.DoorAccess) do o[#o + 1] = { v = a.id, l = a.label } end
    return o
end

local function doorForm(existing, parts)
    OpenForm({
        id = 'door', kicker = 'USI', title = existing and ('Usa #' .. existing.id) or 'Usa noua',
        desc = existing and 'Schimbi numele, cine are cheie si restul.' or ((#parts == 2 and 'Usa dubla. ' or '') .. 'Alege cine are cheie. Se salveaza pe server si o vad toti imediat.'),
        fields = {
            { key = 'label', label = 'Nume (apare langa usa)', type = 'text', value = existing and existing.label or 'Usa', max = 40 },
            { key = 'access', label = 'Cine are cheie', type = 'select', options = accessOptions(), value = existing and existing.access or 'police' },
            { key = 'auto', label = 'Se incuie singura dupa (secunde, 0 = niciodata)', type = 'number', value = existing and existing.auto or 0, min = 0, max = 600 },
            { key = 'lockpick', label = 'Se poate descuia cu spercluul', type = 'check', value = existing and existing.lockpick or false },
        },
        ok = 'Salveaza usa',
    }, function(v)
        TriggerServerEvent('consta:doorSave', { id = existing and existing.id or nil, doors = parts, label = v.label, access = v.access, auto = v.auto, lockpick = v.lockpick })
    end)
end

local function isAdmin() local r = LocalPlayer.state.csRank return r == 'admin' or r == 'owner' end

RegisterCommand('usa', function()
    if not isAdmin() then return ClientNotify('Doar adminii pot adauga usi.', 'error') end
    if building then building = false return end
    building = true
    local parts, outlined = {}, nil
    ClientNotify('Mod usi: te uiti la usa si apesi E. Pentru usa dubla, G pe a doua. Enter salveaza, Backspace iese.', 'info')
    CreateThread(function()
        while building do
            local ent = aimedObject()
            if outlined and outlined ~= ent then if DoesEntityExist(outlined) then SetEntityDrawOutline(outlined, false) end outlined = nil end
            if ent and not outlined then SetEntityDrawOutline(ent, true) SetEntityDrawOutlineColor(61, 214, 245, 255) outlined = ent end
            HelpText(('~INPUT_CONTEXT~ usa  ~INPUT_DETONATE~ a doua usa  ~INPUT_FRONTEND_ACCEPT~ salveaza (%d alese)  ~INPUT_FRONTEND_RRIGHT~ iesi'):format(#parts))
            for _, p in ipairs(parts) do DrawMarker(0, p.x, p.y, p.z + 1.2, 0, 0, 0, 0, 0, 0, 0.25, 0.25, 0.25, 61, 214, 245, 200, true, true, 2, false, nil, nil, false) end
            if ent and (IsControlJustReleased(0, 38) or IsControlJustReleased(0, 47)) then
                local c = GetEntityCoords(ent)
                local p = { model = GetEntityModel(ent), x = c.x, y = c.y, z = c.z }
                if IsControlJustReleased(0, 38) then parts = { p } else if #parts == 0 then parts = { p } elseif #parts == 1 then parts[2] = p else parts[2] = p end end
                PlaySoundFrontend(-1, 'SELECT', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
            end
            if IsControlJustReleased(0, 191) and #parts > 0 then
                building = false
                doorForm(nil, parts)
            end
            if IsControlJustReleased(0, 194) then building = false end
            Wait(0)
        end
        if outlined and DoesEntityExist(outlined) then SetEntityDrawOutline(outlined, false) end
    end)
end, false)

local function doorList()
    local items = {}
    local pos = GetEntityCoords(PlayerPedId())
    local acc = {}
    for _, a in ipairs(Config.DoorAccess) do acc[a.id] = a.label end
    local list = {}
    for _, d in pairs(Doors) do list[#list + 1] = d end
    table.sort(list, function(a, b) return #(pos - a.c) < #(pos - b.c) end)
    for _, d in ipairs(list) do
        items[#items + 1] = {
            id = d.id, title = ('#%s · %s'):format(d.id, d.label), sub = ('%s · %d m · %s'):format(acc[d.access] or d.access, math.floor(#(pos - d.c)), #d.doors == 2 and 'usa dubla' or 'usa'),
            tag = d.locked and 'INCUIATA' or 'DESCUIATA', tagColor = d.locked and '#FF6B5A' or '#5EE38E', badge = '',
            actions = { { id = 'tp', label = 'TP' }, { id = 'edit', label = 'Schimba' }, { id = 'toggle', label = d.locked and 'Descuie' or 'Incuie' }, { id = 'del', label = 'Sterge', style = 'bad' } },
        }
    end
    OpenList({ id = 'doors', kicker = 'ADMIN', title = 'Usi incuiate', desc = 'Usile de pe server, cele mai apropiate primele. /usa adauga una noua.', items = items, empty = 'Nicio usa inca. Scrie /usa si uita-te la o usa.' },
        function(id, action)
            local d = Doors[id]
            if not d then return end
            if action == 'tp' then CloseSys() SetEntityCoords(PlayerPedId(), d.c.x, d.c.y, d.c.z - 0.9, false, false, false, false)
            elseif action == 'edit' then CloseSys() doorForm(d, d.doors)
            elseif action == 'toggle' then TriggerServerEvent('consta:doorToggle', id) SetTimeout(300, doorList)
            elseif action == 'del' then TriggerServerEvent('consta:doorDelete', id) SetTimeout(300, doorList) end
        end)
end
RegisterCommand('usi', function() if isAdmin() then doorList() end end, false)
TriggerEvent('chat:addSuggestion', '/usa', 'Admin: adaugi o usa incuiata (te uiti la ea, E)')
TriggerEvent('chat:addSuggestion', '/usi', 'Admin: lista usilor incuiate')

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    for id in pairs(Doors) do for _, h in ipairs(Hash[id] or {}) do if IsDoorRegisteredWithSystem(h) then DoorSystemSetDoorState(h, 0, false, false) RemoveDoorFromSystem(h) end end end
end)
