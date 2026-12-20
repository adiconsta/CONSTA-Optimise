-- ============================================================
--  /dev: meniul de dezvoltator (doar admin)
--  F10 = cursor / mod liber (meniul ramane pe ecran, te poti misca)
--  F11 = adauga pozitia ta in locatia selectata
-- ============================================================
local Over = {}
local devOpen, devFocus = false, false
local selected = nil
local showAll = false

local function myPoint()
    local ped = PlayerPedId()
    local ent = IsPedInAnyVehicle(ped, false) and GetVehiclePedIsIn(ped, false) or ped
    local c = GetEntityCoords(ent)
    return { x = c.x, y = c.y, z = c.z, h = GetEntityHeading(ent) }
end

local function sets() return DevPayload(Over) end

local function setValue(id)
    local s = DevSets[id]
    return s and s.get()
end

local function focus(on)
    devFocus = on
    MenuOpen = on
    SetNuiFocus(on, on)
    Nui('devFocus', on)
end

RegisterNetEvent('consta:devSync', function(o)
    Over = o or {}
    DevApply(Over)
    TriggerEvent('consta:configChanged')
    if devOpen then Nui('devSets', sets()) end
end)

AddEventHandler('onClientResourceStart', function(res)
    if res == GetCurrentResourceName() then TriggerServerEvent('consta:devRequest') end
end)

RegisterNetEvent('consta:devOpen', function(o)
    Over = o or Over
    devOpen = true
    Nui('dev', { sets = sets(), selected = selected })
    focus(true)
end)

RegisterCommand('dev', function()
    if devOpen then
        if devFocus then focus(false) else focus(true) end
        return
    end
    TriggerServerEvent('consta:devOpen')
end, false)

RegisterCommand('cs_devfocus', function() if devOpen then focus(not devFocus) end end, false)
RegisterKeyMapping('cs_devfocus', 'Dev: cursor / mod liber in meniul /dev', 'keyboard', 'F10')

local function addHere(id)
    local s = DevSets[id]
    if not s then return ClientNotify('Alege intai o locatie din lista /dev.', 'error') end
    local p = myPoint()
    if s.kind == 'one' then
        TriggerServerEvent('consta:devSet', id, p)
    else
        local v = setValue(id) or {}
        if s.named then p.name = 'Punct nou ' .. (#v + 1) p.area = '' end
        v[#v + 1] = p
        TriggerServerEvent('consta:devSet', id, v)
    end
    PlaySoundFrontend(-1, 'SELECT', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
end

RegisterCommand('cs_devadd', function()
    if not devOpen then return end
    addHere(selected)
end, false)
RegisterKeyMapping('cs_devadd', 'Dev: adauga pozitia ta in locatia selectata', 'keyboard', 'F11')

-- ---------------- callback-uri ----------------
RegisterNUICallback('devSelect', function(d, cb) selected = d.id cb('ok') end)
RegisterNUICallback('devShowAll', function(d, cb) showAll = d.on and true or false cb('ok') end)
RegisterNUICallback('devAddHere', function(d, cb) addHere(d.id) cb('ok') end)
RegisterNUICallback('devMoveHere', function(d, cb)
    local s = DevSets[d.id]
    if s and s.kind == 'list' then
        local v = setValue(d.id)
        local p = myPoint()
        if v[d.i] then
            if s.named then p.name, p.area = v[d.i].name, v[d.i].area end
            v[d.i] = p
            TriggerServerEvent('consta:devSet', d.id, v)
        end
    elseif s then
        TriggerServerEvent('consta:devSet', d.id, myPoint())
    end
    cb('ok')
end)
RegisterNUICallback('devSet', function(d, cb) TriggerServerEvent('consta:devSet', d.id, d.value) cb('ok') end)
RegisterNUICallback('devReset', function(d, cb) TriggerServerEvent('consta:devReset', d.id) cb('ok') end)
RegisterNUICallback('devTp', function(d, cb)
    local ped = PlayerPedId()
    local ent = IsPedInAnyVehicle(ped, false) and GetVehiclePedIsIn(ped, false) or ped
    SetEntityCoords(ent, d.x + 0.0, d.y + 0.0, d.z + 0.0, false, false, false, false)
    if d.h then SetEntityHeading(ent, d.h + 0.0) end
    cb('ok')
end)
RegisterNUICallback('devCmd', function(d, cb)
    local cmd = tostring(d.cmd or '')
    -- doar comenzile de staff (verificate oricum pe server)
    local okCmds = { car = true, dv = true, fix = true, heal = true, tpm = true, weather = true, time = true, coords = true, giveitem = true, giveweapon = true }
    local first = cmd:match('^(%S+)')
    if first and okCmds[first] then ExecuteCommand(cmd) end
    cb('ok')
end)
RegisterNUICallback('devFree', function(_, cb) focus(false) cb('ok') end)
RegisterNUICallback('devClose', function(_, cb)
    devOpen = false
    focus(false)
    Nui('devHide', nil)
    cb('ok')
end)

-- ---------------- ce te uiti (entitate) ----------------
local function camDir()
    local r = GetGameplayCamRot(2)
    local x, z = math.rad(r.x), math.rad(r.z)
    return vector3(-math.sin(z) * math.abs(math.cos(x)), math.cos(z) * math.abs(math.cos(x)), math.sin(x))
end

local function aimed()
    local from = GetGameplayCamCoord()
    local to = from + camDir() * 60.0
    local ray = StartExpensiveSynchronousShapeTestLosProbe(from.x, from.y, from.z, to.x, to.y, to.z, -1, PlayerPedId(), 7)
    local _, hit, pos, _, ent = GetShapeTestResult(ray)
    if hit ~= 1 then return nil end
    local info = { x = pos.x, y = pos.y, z = pos.z }
    if ent and ent ~= 0 and DoesEntityExist(ent) then
        local t = GetEntityType(ent)
        info.type = ({ [1] = 'NPC / jucator', [2] = 'Vehicul', [3] = 'Obiect' })[t] or 'Harta'
        info.model = GetEntityModel(ent)
        if t == 2 then info.name = GetDisplayNameFromVehicleModel(info.model) end
        local c = GetEntityCoords(ent)
        info.ex, info.ey, info.ez, info.eh = c.x, c.y, c.z, GetEntityHeading(ent)
    end
    return info
end

-- ---------------- marcaje + informatii live ----------------
local function txt3d(x, y, z, s, r, g, b)
    local on, sx, sy = World3dToScreen2d(x, y, z)
    if not on then return end
    SetTextScale(0.0, 0.34)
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
    local r, g, b = 61, 214, 245
    if not bright then r, g, b = 255, 194, 75 end
    for i, p in ipairs(pts) do
        if p and #(me - vector3(p.x, p.y, p.z)) < 600.0 then
            DrawMarker(28, p.x, p.y, p.z, 0, 0, 0, 0, 0, 0, 0.35, 0.35, 0.35, r, g, b, 160, false, false, 2, false, nil, nil, false)
            DrawMarker(1, p.x, p.y, p.z - 1.0, 0, 0, 0, 0, 0, 0, 1.2, 1.2, 0.4, r, g, b, 70, false, false, 2, false, nil, nil, false)
            if p.h then
                local hx, hy = -math.sin(math.rad(p.h)) * 1.4, math.cos(math.rad(p.h)) * 1.4
                DrawLine(p.x, p.y, p.z, p.x + hx, p.y + hy, p.z, 255, 255, 255, 220)
            end
            local label = s.kind == 'one' and s.label or ('#' .. i .. (p.name and (' ' .. p.name) or ''))
            txt3d(p.x, p.y, p.z + 0.55, label, r, g, b)
        end
        local n = pts[i + 1]
        if s.kind == 'list' and n then
            DrawLine(p.x, p.y, p.z, n.x, n.y, n.z, r, g, b, 200)
        end
    end
end

CreateThread(function()
    local lastLive = 0
    while true do
        if devOpen then
            if showAll then
                for id in pairs(DevSets) do if id ~= selected then drawSet(id, false) end end
            end
            if selected then drawSet(selected, true) end
            if GetGameTimer() - lastLive > 250 then
                lastLive = GetGameTimer()
                local p = myPoint()
                local street = GetStreetNameFromHashKey(GetStreetNameAtCoord(p.x, p.y, p.z))
                Nui('devLive', { x = p.x, y = p.y, z = p.z, h = p.h, street = street, zone = GetLabelText(GetNameOfZone(p.x, p.y, p.z)), aim = aimed(),
                    veh = IsPedInAnyVehicle(PlayerPedId(), false) })
            end
            Wait(0)
        else
            Wait(500)
        end
    end
end)
