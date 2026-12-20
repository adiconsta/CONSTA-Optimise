-- ============================================================
--  CONSTA Dev Studio (/dev, doar admin) – 0.22.0
--  Locatii editabile din config, blip-uri pe harta, mutare fina cu tastele, inspector de entitati,
--  obiecte si vehicule, verificare automata a locatiilor, istoric cu anulare, ghid "cum fac".
--  F10 = cursor / mod liber · F11 = adauga pozitia ta · in mutarea fina: sageti, PgUp/PgDn, Q/E, Enter.
-- ============================================================
local Over = {}
local devOpen, devFocus = false, false
local selected = nil              -- id-ul setului ales
local selIdx = 1                  -- punctul ales din set
local opt = { all = false, blips = true, blipScope = 'all', groups = {}, dist = 600.0, inspector = true, labels = true }
local edit = nil                  -- mutarea fina: { kind = 'point'|'entity', id, i, p = {x,y,z,h}, ent }
local placed = {}                 -- obiecte puse din Dev Studio: { ent, model, name }
local blips = {}
local measureA = nil

local function myPoint()
    local ped = PlayerPedId()
    local ent = IsPedInAnyVehicle(ped, false) and GetVehiclePedIsIn(ped, false) or ped
    local c = GetEntityCoords(ent)
    return { x = c.x, y = c.y, z = c.z, h = GetEntityHeading(ent) }
end

local function sets() return DevPayload(Over) end
local function setValue(id) local s = DevSets[id] return s and s.get() end

local function focus(on)
    devFocus = on
    MenuOpen = on
    SetNuiFocus(on, on)
    Nui('devFocus', on)
end

local function beep(ok) PlaySoundFrontend(-1, ok == false and 'ERROR' or 'SELECT', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true) end

-- ---------------- blip-uri pe harta ----------------
local function clearBlips()
    for _, b in ipairs(blips) do if DoesBlipExist(b) then RemoveBlip(b) end end
    blips = {}
end

local function visibleSet(id)
    local s = DevSets[id]
    if not s then return false end
    if opt.groups[s.group] == false then return false end
    if opt.blipScope == 'set' then return id == selected end
    if opt.blipScope == 'group' then return selected and DevSets[selected] and DevSets[selected].group == s.group end
    return true
end

local function rebuildBlips()
    clearBlips()
    if not devOpen or not opt.blips then return end
    for _, id in ipairs(DevOrder) do
        if visibleSet(id) then
            local s = DevSets[id]
            local st = DevStyle(s.group)
            local v = s.get()
            local pts = s.kind == 'one' and { v } or v
            for i, p in ipairs(pts or {}) do
                if p then
                    local b = AddBlipForCoord(p.x, p.y, p.z)
                    SetBlipSprite(b, s.kind == 'list' and 1 or 162)
                    SetBlipColour(b, st.blip)
                    SetBlipScale(b, id == selected and 0.95 or 0.7)
                    SetBlipAsShortRange(b, false)
                    if s.kind == 'list' and #pts <= 99 then ShowNumberOnBlip(b, i) end
                    SetBlipCategory(b, 10)
                    BeginTextCommandSetBlipName('STRING')
                    AddTextComponentSubstringPlayerName('DEV · ' .. s.label .. (s.kind == 'list' and (' #' .. i) or ''))
                    EndTextCommandSetBlipName(b)
                    blips[#blips + 1] = b
                end
            end
        end
    end
end

-- ---------------- sincronizare ----------------
RegisterNetEvent('consta:devSync', function(o)
    Over = o or {}
    DevApply(Over)
    TriggerEvent('consta:configChanged')
    if devOpen then Nui('devSets', sets()) rebuildBlips() TriggerServerEvent('consta:devHistory') end
end)

AddEventHandler('onClientResourceStart', function(res)
    if res == GetCurrentResourceName() then TriggerServerEvent('consta:devRequest') end
end)

-- 0.24.2: obiectele salvate pe server (le vad toti, raman dupa restart): [id] = { ent, rec }
local World, WorldList = {}, {}
local function placedList()
    local o = {}
    for _, r in ipairs(WorldList) do
        o[#o + 1] = { i = r.id, name = r.model, x = r.x, y = r.y, z = r.z, h = r.h }
    end
    return o
end

RegisterNetEvent('consta:devOpen', function(o)
    Over = o or Over
    devOpen = true
    Nui('dev', { sets = sets(), selected = selected, opt = opt, placed = placedList() })
    focus(true)
    rebuildBlips()
    TriggerServerEvent('consta:devHistory')
end)
RegisterNetEvent('consta:devHistory', function(list) if devOpen then Nui('devHistory', list) end end)

local function closeDev()
    devOpen = false
    edit = nil
    focus(false)
    clearBlips()
    Nui('devHide', nil)
end

RegisterCommand('dev', function()
    if devOpen then focus(not devFocus) return end
    TriggerServerEvent('consta:devOpen')
end, false)
RegisterCommand('ck_devfocus', function() if devOpen and not edit then focus(not devFocus) end end, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste

local function addPoint(id, p)
    local s = DevSets[id]
    if not s then ClientNotify('Alege intai o locatie din lista /dev.', 'error') return end
    if s.kind == 'one' then
        TriggerServerEvent('consta:devSet', id, p)
    else
        local v = setValue(id) or {}
        if s.named then p.name = p.name or ('Punct nou ' .. (#v + 1)) p.area = p.area or '' end
        v[#v + 1] = p
        selIdx = #v
        TriggerServerEvent('consta:devSet', id, v)
    end
    beep()
end

RegisterCommand('ck_devadd', function() if devOpen and not edit then addPoint(selected, myPoint()) end end, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste

local function groundZ(x, y, z)
    RequestCollisionAtCoord(x, y, z)
    for _, top in ipairs({ z + 2.0, z + 50.0, 1000.0 }) do
        local ok, gz = GetGroundZFor_3dCoord(x, y, top, false)
        if ok and gz ~= 0.0 then return gz end
    end
    return nil
end

local function waypoint()
    local b = GetFirstBlipInfoId(8)
    if not DoesBlipExist(b) then return nil end
    local c = GetBlipInfoIdCoord(b)
    return { x = c.x, y = c.y, z = c.z }
end

-- ---------------- mutarea fina (punct sau obiect) ----------------
local function startEdit(kind, data)
    edit = data
    edit.kind = kind
    focus(false)
    Nui('devEdit', { on = true, kind = kind, p = edit.p, label = edit.label })
    beep()
end

local function stopEdit(save)
    if not edit then return end
    local e = edit
    edit = nil
    Nui('devEdit', { on = false })
    if e.kind == 'point' then
        if save then
            local s = DevSets[e.id]
            if s then
                local p = { x = e.p.x, y = e.p.y, z = e.p.z, h = e.p.h }
                if s.kind == 'one' then TriggerServerEvent('consta:devSet', e.id, p)
                else
                    local v = setValue(e.id)
                    if v[e.i] then
                        p.name, p.area = v[e.i].name, v[e.i].area
                        v[e.i] = p
                        TriggerServerEvent('consta:devSet', e.id, v)
                    end
                end
            end
            beep()
        end
    elseif e.kind == 'entity' and e.newModel then
        -- obiect nou: il salvam pe server (apare la toti); cel de proba dispare
        if save and DoesEntityExist(e.ent) then
            local c = GetEntityCoords(e.ent)
            TriggerServerEvent('consta:devObjSave', { model = e.newModel, x = c.x, y = c.y, z = c.z, h = GetEntityHeading(e.ent) })
            ClientNotify('Obiect salvat: il vad toti si ramane dupa restart si update.', 'success')
        end
        if DoesEntityExist(e.ent) then DeleteEntity(e.ent) end
    elseif e.kind == 'entity' and e.objId then
        if save and DoesEntityExist(e.ent) then
            local c = GetEntityCoords(e.ent)
            FreezeEntityPosition(e.ent, true)
            TriggerServerEvent('consta:devObjSave', { id = e.objId, model = e.model, x = c.x, y = c.y, z = c.z, h = GetEntityHeading(e.ent) })
        elseif e.orig and DoesEntityExist(e.ent) then
            SetEntityCoords(e.ent, e.orig.x, e.orig.y, e.orig.z, false, false, false, false)
            SetEntityHeading(e.ent, e.orig.h)
            FreezeEntityPosition(e.ent, true)
        end
    elseif e.kind == 'entity' then
        if not save and e.orig and DoesEntityExist(e.ent) then
            SetEntityCoords(e.ent, e.orig.x, e.orig.y, e.orig.z, false, false, false, false)
            SetEntityHeading(e.ent, e.orig.h)
        end
        if DoesEntityExist(e.ent) then FreezeEntityPosition(e.ent, true) end
        Nui('devPlaced', placedList())
    end
    if devOpen then focus(true) end
end

CreateThread(function()
    local lastUi = 0
    while true do
        if edit then
            -- tastele jocului pe care le folosim nu mai fac altceva
            for _, c in ipairs({ 172, 173, 174, 175, 10, 11, 44, 38, 47, 191, 194, 21, 36, 23, 140, 141, 142, 37, 45, 80 }) do DisableControlAction(0, c, true) end
            local fast = IsDisabledControlPressed(0, 21) and 5.0 or 1.0
            local fine = IsDisabledControlPressed(0, 36) and 0.15 or 1.0
            local step = 0.05 * fast * fine
            local rot = GetGameplayCamRot(2).z
            local fx, fy = -math.sin(math.rad(rot)), math.cos(math.rad(rot))
            local rx, ry = fy, -fx
            local p = edit.p
            if IsDisabledControlPressed(0, 172) then p.x, p.y = p.x + fx * step, p.y + fy * step end
            if IsDisabledControlPressed(0, 173) then p.x, p.y = p.x - fx * step, p.y - fy * step end
            if IsDisabledControlPressed(0, 175) then p.x, p.y = p.x + rx * step, p.y + ry * step end
            if IsDisabledControlPressed(0, 174) then p.x, p.y = p.x - rx * step, p.y - ry * step end
            if IsDisabledControlPressed(0, 10) then p.z = p.z + step end
            if IsDisabledControlPressed(0, 11) then p.z = p.z - step end
            if IsDisabledControlPressed(0, 44) then p.h = ((p.h or 0) + 1.5 * fast * fine) % 360 end
            if IsDisabledControlPressed(0, 38) then p.h = ((p.h or 0) - 1.5 * fast * fine) % 360 end
            if IsDisabledControlJustPressed(0, 47) then
                local gz = groundZ(p.x, p.y, p.z)
                if gz then p.z = gz + (edit.kind == 'point' and 0.98 or 0.0) beep() else beep(false) end
            end
            if IsDisabledControlJustPressed(0, 23) then local m = myPoint() p.x, p.y, p.z, p.h = m.x, m.y, m.z, m.h end
            if edit.kind == 'entity' and DoesEntityExist(edit.ent) then
                SetEntityCoordsNoOffset(edit.ent, p.x, p.y, p.z, false, false, false)
                SetEntityHeading(edit.ent, p.h or 0.0)
                SetEntityDrawOutline(edit.ent, true)
            else
                DrawMarker(28, p.x, p.y, p.z, 0, 0, 0, 0, 0, 0, 0.3, 0.3, 0.3, 61, 214, 245, 200, false, false, 2, false, nil, nil, false)
                DrawMarker(1, p.x, p.y, p.z - 0.98, 0, 0, 0, 0, 0, 0, 1.4, 1.4, 0.3, 61, 214, 245, 90, false, false, 2, false, nil, nil, false)
            end
            -- axe: X rosu, Y verde, Z albastru + directia
            DrawLine(p.x, p.y, p.z, p.x + 1.2, p.y, p.z, 255, 80, 80, 255)
            DrawLine(p.x, p.y, p.z, p.x, p.y + 1.2, p.z, 80, 255, 120, 255)
            DrawLine(p.x, p.y, p.z, p.x, p.y, p.z + 1.2, 80, 150, 255, 255)
            local hx, hy = -math.sin(math.rad(p.h or 0)) * 1.8, math.cos(math.rad(p.h or 0)) * 1.8
            DrawLine(p.x, p.y, p.z, p.x + hx, p.y + hy, p.z, 255, 194, 75, 255)
            if IsDisabledControlJustPressed(0, 191) then
                if edit.kind == 'entity' then SetEntityDrawOutline(edit.ent, false) end
                stopEdit(true)
            elseif IsDisabledControlJustPressed(0, 194) then
                if edit.kind == 'entity' and DoesEntityExist(edit.ent) then SetEntityDrawOutline(edit.ent, false) end
                stopEdit(false)
            else
                if GetGameTimer() - lastUi > 80 then lastUi = GetGameTimer() Nui('devEditLive', p) end
            end
            Wait(0)
        else
            Wait(250)
        end
    end
end)

-- ---------------- inspector (ce te uiti) ----------------
local function camDir()
    local r = GetGameplayCamRot(2)
    local x, z = math.rad(r.x), math.rad(r.z)
    return vector3(-math.sin(z) * math.abs(math.cos(x)), math.cos(z) * math.abs(math.cos(x)), math.sin(x))
end

local aimEnt = nil
local function aimed()
    local from = GetGameplayCamCoord()
    local to = from + camDir() * 80.0
    local ray = StartExpensiveSynchronousShapeTestLosProbe(from.x, from.y, from.z, to.x, to.y, to.z, -1, PlayerPedId(), 7)
    local _, hit, pos, _, ent = GetShapeTestResult(ray)
    aimEnt = nil
    if hit ~= 1 then return nil end
    local info = { x = pos.x, y = pos.y, z = pos.z, dist = #(GetEntityCoords(PlayerPedId()) - pos) }
    if ent and ent ~= 0 and DoesEntityExist(ent) then
        local t = GetEntityType(ent)
        if t > 0 then
            aimEnt = ent
            info.type = ({ [1] = IsPedAPlayer(ent) and 'Jucator' or 'NPC', [2] = 'Vehicul', [3] = 'Obiect' })[t] or 'Harta'
            info.model = GetEntityModel(ent)
            info.hex = ('0x%08X'):format(info.model % 0x100000000)
            if t == 2 then info.name = GetDisplayNameFromVehicleModel(info.model):lower() info.plate = GetVehicleNumberPlateText(ent) end
            local c = GetEntityCoords(ent)
            local r = GetEntityRotation(ent, 2)
            info.ex, info.ey, info.ez, info.eh = c.x, c.y, c.z, GetEntityHeading(ent)
            info.rx, info.ry, info.rz = r.x, r.y, r.z
            info.health = GetEntityHealth(ent)
            info.net = NetworkGetEntityIsNetworked(ent) and NetworkGetNetworkIdFromEntity(ent) or nil
            info.mission = IsEntityAMissionEntity(ent)
            info.frozen = IsEntityPositionFrozen(ent)
        end
    end
    return info
end

-- ---------------- marcaje in lume ----------------
local function txt3d(x, y, z, s, r, g, b, scale)
    local on, sx, sy = World3dToScreen2d(x, y, z)
    if not on then return end
    SetTextScale(0.0, scale or 0.32)
    SetTextFont(4)
    SetTextCentre(true)
    SetTextOutline()
    SetTextColour(r or 255, g or 255, b or 255, 235)
    BeginTextCommandDisplayText('STRING')
    AddTextComponentSubstringPlayerName(s)
    EndTextCommandDisplayText(sx, sy)
end

local function drawSet(id, bright)
    local s = DevSets[id]
    if not s then return end
    local v = s.get()
    local pts = s.kind == 'one' and { v } or v
    local me = GetEntityCoords(PlayerPedId())
    local c = DevStyle(s.group).rgb
    local r, g, b = c[1], c[2], c[3]
    for i, p in ipairs(pts or {}) do
        local skip = edit and edit.kind == 'point' and edit.id == id and edit.i == i
        if p and not skip and #(me - vector3(p.x, p.y, p.z)) < opt.dist then
            local cur = bright and (s.kind == 'one' or i == selIdx)
            local a = bright and 200 or 110
            DrawMarker(28, p.x, p.y, p.z, 0, 0, 0, 0, 0, 0, cur and 0.42 or 0.3, cur and 0.42 or 0.3, cur and 0.42 or 0.3, r, g, b, a, false, false, 2, false, nil, nil, false)
            DrawMarker(1, p.x, p.y, p.z - 1.0, 0, 0, 0, 0, 0, 0, 1.2, 1.2, 0.35, r, g, b, bright and 80 or 40, false, false, 2, false, nil, nil, false)
            if p.h then
                local hx, hy = -math.sin(math.rad(p.h)) * 1.4, math.cos(math.rad(p.h)) * 1.4
                DrawLine(p.x, p.y, p.z, p.x + hx, p.y + hy, p.z, 255, 255, 255, 220)
            end
            if opt.labels and (bright or #(me - vector3(p.x, p.y, p.z)) < 60.0) then
                local label = s.kind == 'one' and s.label or ('#' .. i .. (p.name and (' · ' .. p.name) or '') .. (bright and '' or (' · ' .. s.label)))
                txt3d(p.x, p.y, p.z + 0.55, label, r, g, b, cur and 0.38 or 0.3)
            end
        end
        local n = pts[i + 1]
        if s.kind == 'list' and n and p then DrawLine(p.x, p.y, p.z, n.x, n.y, n.z, r, g, b, bright and 220 or 90) end
    end
end

CreateThread(function()
    local lastLive = 0
    while true do
        if devOpen then
            if opt.all then
                for _, id in ipairs(DevOrder) do
                    if id ~= selected and opt.groups[DevSets[id].group] ~= false then drawSet(id, false) end
                end
            end
            if selected then drawSet(selected, true) end
            if measureA then
                local m = GetEntityCoords(PlayerPedId())
                DrawLine(measureA.x, measureA.y, measureA.z, m.x, m.y, m.z, 255, 194, 75, 255)
                txt3d((measureA.x + m.x) / 2, (measureA.y + m.y) / 2, (measureA.z + m.z) / 2 + 0.3, ('%.2f m'):format(#(m - vector3(measureA.x, measureA.y, measureA.z))), 255, 226, 154, 0.4)
            end
            local aim = opt.inspector and not devFocus and aimed() or nil
            if aim and opt.inspector and not devFocus then
                local from = GetEntityCoords(PlayerPedId()) + vector3(0, 0, 0.6)
                DrawLine(from.x, from.y, from.z, aim.x, aim.y, aim.z, 61, 214, 245, 180)
                DrawMarker(28, aim.x, aim.y, aim.z, 0, 0, 0, 0, 0, 0, 0.06, 0.06, 0.06, 61, 214, 245, 255, false, false, 2, false, nil, nil, false)
            end
            if GetGameTimer() - lastLive > 200 then
                lastLive = GetGameTimer()
                local p = myPoint()
                local gz = groundZ(p.x, p.y, p.z + 0.5)
                Nui('devLive', {
                    x = p.x, y = p.y, z = p.z, h = p.h, street = GetStreetNameFromHashKey(GetStreetNameAtCoord(p.x, p.y, p.z)),
                    zone = GetLabelText(GetNameOfZone(p.x, p.y, p.z)), aim = aim, veh = IsPedInAnyVehicle(PlayerPedId(), false),
                    interior = GetInteriorFromEntity(PlayerPedId()), ground = gz and (p.z - gz) or nil, fps = math.floor(1.0 / math.max(GetFrameTime(), 0.001)),
                    wp = waypoint(), measure = measureA and #(vector3(p.x, p.y, p.z) - vector3(measureA.x, measureA.y, measureA.z)) or nil,
                })
            end
            Wait(0)
        else
            Wait(500)
        end
    end
end)

-- ---------------- verificarea automata (TP pe rand la fiecare punct) ----------------
local auditing = false
local function audit(ids)
    if auditing then return end
    auditing = true
    local ped = PlayerPedId()
    local start = myPoint()
    local res = {}
    focus(false)
    FreezeEntityPosition(ped, true)
    SetEntityInvincible(ped, true)
    local total, done = 0, 0
    for _, id in ipairs(ids) do local v = setValue(id) total = total + (DevSets[id].kind == 'one' and 1 or #v) end
    for _, id in ipairs(ids) do
        local s = DevSets[id]
        local v = setValue(id)
        local pts = s.kind == 'one' and { v } or v
        for i, p in ipairs(pts) do
            if not auditing then break end
            done = done + 1
            Nui('devAuditProgress', { done = done, total = total, label = s.label .. (s.kind == 'list' and (' #' .. i) or '') })
            SetEntityCoordsNoOffset(ped, p.x, p.y, p.z + 1.0, false, false, false)
            RequestCollisionAtCoord(p.x, p.y, p.z)
            local t = GetGameTimer() + 2500
            while not HasCollisionLoadedAroundEntity(ped) and GetGameTimer() < t do Wait(50) end
            Wait(250)
            local gz = groundZ(p.x, p.y, p.z)
            local water = TestVerticalProbeAgainstAllWater(p.x, p.y, p.z + 2.0, 0, 0)
            local status, diff = 'ok', gz and (p.z - gz) or nil
            if water == 1 or (type(water) == 'boolean' and water) then status = 'water'
            elseif not gz then status = 'noground'
            elseif diff < -0.6 then status = 'under'
            elseif diff > 3.0 then status = 'air' end
            res[#res + 1] = { id = id, i = i, label = s.label .. (s.kind == 'list' and (' #' .. i) or ''), status = status, diff = diff, gz = gz, group = s.group,
                x = p.x, y = p.y, z = p.z, h = p.h, interior = GetInteriorAtCoords(p.x, p.y, p.z) ~= 0 }
        end
    end
    SetEntityCoordsNoOffset(ped, start.x, start.y, start.z, false, false, false)
    SetEntityHeading(ped, start.h)
    FreezeEntityPosition(ped, false)
    SetEntityInvincible(ped, false)
    auditing = false
    Nui('devAudit', res)
    if devOpen then focus(true) end
end

-- ---------------- callback-uri din pagina ----------------
local function cbs(name, fn) RegisterNUICallback(name, function(d, cb) cb('ok') fn(d or {}) end) end

cbs('devSelect', function(d) selected = d.id selIdx = tonumber(d.i) or 1 rebuildBlips() end)
cbs('devOpt', function(d)
    for k, v in pairs(d) do if opt[k] ~= nil or k == 'groups' then opt[k] = v end end
    if d.dist then opt.dist = tonumber(d.dist) + 0.0 end
    rebuildBlips()
end)
cbs('devAddHere', function(d) addPoint(d.id, myPoint()) end)
cbs('devAddWaypoint', function(d)
    local w = waypoint()
    if not w then return ClientNotify('Pune intai un waypoint pe harta.', 'error') end
    local gz = groundZ(w.x, w.y, 100.0)
    if not gz then ClientNotify('Nu stiu inaltimea solului acolo (zona nu e incarcata). Am pus punctul; verifica-l cu TP.', 'info') end
    addPoint(d.id, { x = w.x, y = w.y, z = (gz or w.z) + 0.98, h = 0.0 })
end)
cbs('devMoveHere', function(d)
    local s = DevSets[d.id]
    if not s then return end
    local p = myPoint()
    if s.kind == 'list' then
        local v = setValue(d.id)
        if v[d.i] then
            if s.named then p.name, p.area = v[d.i].name, v[d.i].area end
            v[d.i] = p
            TriggerServerEvent('consta:devSet', d.id, v)
        end
    else
        TriggerServerEvent('consta:devSet', d.id, p)
    end
    beep()
end)
cbs('devEditPoint', function(d)
    local s = DevSets[d.id]
    if not s then return end
    local v = setValue(d.id)
    local p = s.kind == 'one' and v or v[d.i]
    if not p then return end
    selected, selIdx = d.id, d.i or 1
    startEdit('point', { id = d.id, i = d.i or 1, p = { x = p.x, y = p.y, z = p.z, h = p.h or 0.0 }, label = s.label })
end)
cbs('devSet', function(d) TriggerServerEvent('consta:devSet', d.id, d.value) end)
cbs('devReset', function(d) TriggerServerEvent('consta:devReset', d.id) end)
cbs('devUndo', function(d) TriggerServerEvent('consta:devUndo', d.i) end)
cbs('devHistory', function() TriggerServerEvent('consta:devHistory') end)
cbs('devTp', function(d)
    local ped = PlayerPedId()
    local ent = IsPedInAnyVehicle(ped, false) and GetVehiclePedIsIn(ped, false) or ped
    local x, y, z = tonumber(d.x), tonumber(d.y), tonumber(d.z)
    if not x or not y or not z then return end
    RequestCollisionAtCoord(x, y, z)
    SetEntityCoords(ent, x + 0.0, y + 0.0, z + 0.0, false, false, false, false)
    if d.h then SetEntityHeading(ent, tonumber(d.h) + 0.0) end
end)
cbs('devWaypoint', function(d) SetNewWaypoint(tonumber(d.x) + 0.0, tonumber(d.y) + 0.0) ClientNotify('Waypoint pus pe harta.', 'info') end)
cbs('devMap', function()
    focus(false)
    ActivateFrontendMenu(GetHashKey('FE_MENU_VERSION_MP_PAUSE'), false, -1)
end)
cbs('devCmd', function(d)
    local cmd = tostring(d.cmd or '')
    local okCmds = { car = true, dv = true, fix = true, heal = true, tpm = true, weather = true, time = true, coords = true, giveitem = true, giveweapon = true, ck_noclip = true }
    local first = cmd:match('^(%S+)')
    if first and okCmds[first] then ExecuteCommand(cmd) end
end)
cbs('devMeasure', function(d) if d.clear then measureA = nil else measureA = myPoint() end end)
cbs('devAudit', function(d)
    local ids = {}
    for _, id in ipairs(DevOrder) do
        local s = DevSets[id]
        if d.scope == 'all' or (d.scope == 'set' and id == selected) or (d.scope == 'group' and s.group == d.group) then ids[#ids + 1] = id end
    end
    if #ids == 0 then return ClientNotify('Nimic de verificat.', 'error') end
    CreateThread(function() audit(ids) end)
end)
cbs('devAuditStop', function() auditing = false end)
cbs('devSnap', function(d)
    -- pune un punct pe sol (din rezultatele verificarii)
    local s = DevSets[d.id]
    if not s or not tonumber(d.gz) then return end
    local v = setValue(d.id)
    local z = tonumber(d.gz) + 0.98
    if s.kind == 'one' then v.z = z TriggerServerEvent('consta:devSet', d.id, v)
    elseif v[d.i] then v[d.i].z = z TriggerServerEvent('consta:devSet', d.id, v) end
end)

-- obiecte si vehicule puse din Dev Studio
cbs('devSpawnObject', function(d)
    local name = tostring(d.model or ''):gsub('%s', '')
    if name == '' then return end
    local h = tonumber(name) or GetHashKey(name)
    if not IsModelInCdimage(h) then return ClientNotify('Modelul "' .. name .. '" nu exista in joc.', 'error') end
    RequestModel(h)
    local t = GetGameTimer() + 5000
    while not HasModelLoaded(h) and GetGameTimer() < t do Wait(20) end
    local p = GetOffsetFromEntityInWorldCoords(PlayerPedId(), 0.0, 2.5, 0.0)
    local gz = groundZ(p.x, p.y, p.z + 1.0)
    -- obiect de proba (doar la tine) pana apesi Enter; atunci se salveaza pe server si apare la toti
    local ent = CreateObject(h, p.x, p.y, gz or p.z, false, false, false)
    SetModelAsNoLongerNeeded(h)
    SetEntityHeading(ent, GetEntityHeading(PlayerPedId()))
    FreezeEntityPosition(ent, true)
    local c = GetEntityCoords(ent)
    startEdit('entity', { ent = ent, newModel = name, p = { x = c.x, y = c.y, z = c.z, h = GetEntityHeading(ent) }, orig = { x = c.x, y = c.y, z = c.z, h = GetEntityHeading(ent) }, label = name .. ' (Enter = salveaza)' })
end)
cbs('devPlacedEdit', function(d)
    local w = World[tonumber(d.i) or 0]
    if not w or not DoesEntityExist(w.ent) then return ClientNotify('Obiectul nu e incarcat (du-te mai aproape de el).', 'error') end
    local c = GetEntityCoords(w.ent)
    startEdit('entity', { ent = w.ent, objId = w.rec.id, model = w.rec.model, p = { x = c.x, y = c.y, z = c.z, h = GetEntityHeading(w.ent) }, orig = { x = c.x, y = c.y, z = c.z, h = GetEntityHeading(w.ent) }, label = w.rec.model })
end)
cbs('devPlacedDelete', function(d)
    TriggerServerEvent('consta:devObjDel', tonumber(d.i))
end)
cbs('devAimDelete', function()
    -- sterge entitatea la care te-ai uitat ultima data (doar vehicule / obiecte / NPC, niciodata jucatori)
    local e = aimEnt
    if not e or not DoesEntityExist(e) or (GetEntityType(e) == 1 and IsPedAPlayer(e)) then return ClientNotify('Uita-te la un vehicul, obiect sau NPC.', 'error') end
    NetworkRequestControlOfEntity(e)
    SetEntityAsMissionEntity(e, true, true)
    DeleteEntity(e)
    beep()
end)
cbs('devAimEdit', function()
    local e = aimEnt
    if not e or not DoesEntityExist(e) or GetEntityType(e) ~= 3 then return ClientNotify('Uita-te la un obiect (nu la harta).', 'error') end
    NetworkRequestControlOfEntity(e)
    local c = GetEntityCoords(e)
    startEdit('entity', { ent = e, p = { x = c.x, y = c.y, z = c.z, h = GetEntityHeading(e) }, orig = { x = c.x, y = c.y, z = c.z, h = GetEntityHeading(e) }, label = ('0x%08X'):format(GetEntityModel(e) % 0x100000000) })
end)
cbs('devFree', function() focus(false) end)
AddEventHandler('consta:escAll', function() if devOpen then if edit then stopEdit(false) end devFocus = false Nui('devFocus', false) end end)
cbs('devClose', function() closeDev() end)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    clearBlips()
    for _, e in ipairs(placed) do if DoesEntityExist(e.ent) then DeleteEntity(e.ent) end end
    for _, w in pairs(World) do if DoesEntityExist(w.ent) then DeleteEntity(w.ent) end end
end)

-- obiectele salvate: le pune fiecare client la el (nu se misca, nu se pot lua)
local function sameRec(a, b) return a and b and a.model == b.model and a.x == b.x and a.y == b.y and a.z == b.z and a.h == b.h end
RegisterNetEvent('consta:devObjects', function(list)
    WorldList = type(list) == 'table' and list or {}
    local keep = {}
    for _, r in ipairs(WorldList) do
        keep[r.id] = true
        local w = World[r.id]
        local editing = edit and edit.objId == r.id
        if w and (not DoesEntityExist(w.ent) or (not sameRec(w.rec, r) and not editing)) then
            if DoesEntityExist(w.ent) then DeleteEntity(w.ent) end
            World[r.id], w = nil, nil
        end
        if not w then
            local h = tonumber(r.model) or GetHashKey(r.model)
            if IsModelInCdimage(h) then
                RequestModel(h)
                local t = GetGameTimer() + 5000
                while not HasModelLoaded(h) and GetGameTimer() < t do Wait(20) end
                local ent = CreateObjectNoOffset(h, r.x, r.y, r.z, false, false, false)
                SetModelAsNoLongerNeeded(h)
                SetEntityHeading(ent, r.h or 0.0)
                FreezeEntityPosition(ent, true)
                World[r.id] = { ent = ent, rec = r }
            end
        elseif editing then
            w.rec = r
        end
    end
    for id, w in pairs(World) do
        if not keep[id] then
            if DoesEntityExist(w.ent) then DeleteEntity(w.ent) end
            World[id] = nil
        end
    end
    if devOpen then Nui('devPlaced', placedList()) end
end)
CreateThread(function()
    while not LoggedIn do Wait(1000) end
    TriggerServerEvent('consta:devObjSync')
end)
