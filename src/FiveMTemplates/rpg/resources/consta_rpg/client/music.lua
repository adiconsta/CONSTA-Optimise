-- ============================================================
--  0.23.0: muzica (radio in masina, boxa portabila, club, case)
--  Sunetul il canta xsound (Xogy, MIT). Aici: pornim / oprim melodiile cand esti aproape,
--  le mutam dupa masina si deschidem fereastra de muzica.
-- ============================================================
local S = {}        -- [id] = date de la server
local live = {}     -- [id] = cheia melodiei pornite in xsound
local ended = {}    -- [id] = cheia melodiei care s-a terminat (nu o mai pornim din nou)
local panel = nil   -- { kind, ref }
local warned = false

local function xs() return GetResourceState('xsound') == 'started' end
local function X(fn, ...)
    if not xs() then return nil end
    local ok, r = pcall(function(...) return exports.xsound[fn](exports.xsound, ...) end, ...)
    if ok then return r end
    return nil
end
local function nameOf(id) return 'cs_' .. id:gsub('[^%w]', '_') end
local function keyOf(s) return s.url .. '@' .. s.started end

local function posOf(s)
    if s.pos then return vector3(s.pos.x, s.pos.y, s.pos.z) end
    if s.net and NetworkDoesNetworkIdExist(s.net) then
        local e = NetworkGetEntityFromNetworkId(s.net)
        if e and e ~= 0 and DoesEntityExist(e) then return GetEntityCoords(e) + vector3(0.0, 0.0, 0.6), e end
    end
    return nil
end

local function kill(id)
    if live[id] then
        local n = nameOf(id)
        if X('soundExists', n) then X('Destroy', n) end
        live[id] = nil
    end
end

local function start(id, s, pos)
    local n = nameOf(id)
    if X('soundExists', n) then X('Destroy', n) end
    X('PlayUrlPos', n, s.url, s.vol, pos, false)
    X('Distance', n, s.dist or 20.0)
    live[id] = keyOf(s)
    -- intri peste o melodie care canta deja: sari la momentul la care e acum
    local behind = GetCloudTimeAsInt() - (s.started or 0)
    if behind > 3 then
        CreateThread(function()
            local t = GetGameTimer() + 8000
            while GetGameTimer() < t and live[id] == keyOf(s) and not X('isPlaying', n) do Wait(200) end
            if live[id] == keyOf(s) and X('isPlaying', n) then X('setTimeStamp', n, GetCloudTimeAsInt() - (s.started or 0)) end
        end)
    end
end

RegisterNetEvent('consta:music', function(id, s)
    if not s then
        kill(id)
        S[id], ended[id] = nil, nil
        if panel and panel.id == id then Nui('musicNow', nil) end
        return
    end
    local old = S[id]
    S[id] = s
    if panel and panel.id == id then Nui('musicNow', { url = s.url, title = s.title, vol = s.vol }) end
    if old and old.url == s.url and old.started == s.started then return end
    kill(id)
    ended[id] = nil
end)

RegisterNetEvent('consta:musicVol', function(id, vol)
    if S[id] then S[id].vol = vol end
    if live[id] then X('setVolumeMax', nameOf(id), vol) end
end)

-- porneste / opreste sunetele dupa distanta si muta-le dupa masini
CreateThread(function()
    while true do
        local sleep = 1000
        if next(S) and xs() then
            sleep = 300
            local ped = PlayerPedId()
            local me = GetEntityCoords(ped)
            local myVeh = GetVehiclePedIsIn(ped, false)
            for id, s in pairs(S) do
                local pos, ent = posOf(s)
                if not pos then
                    kill(id)
                else
                    local near = #(me - pos) < (s.dist or 20.0) + 25.0
                    if near and not live[id] and ended[id] ~= keyOf(s) then
                        start(id, s, pos)
                    elseif live[id] then
                        local n = nameOf(id)
                        if not near then
                            kill(id)
                        elseif not X('soundExists', n) then
                            -- melodia s-a terminat
                            live[id] = nil
                            ended[id] = keyOf(s)
                        elseif ent then
                            X('Position', n, pos)
                        end
                    end
                    -- radioul nostru canta in masina ta: radioul GTA tace
                    if ent and ent == myVeh and live[id] then SetVehRadioStation(myVeh, 'OFF') end
                end
            end
        end
        Wait(sleep)
    end
end)

-- ---------------- fereastra de muzica ----------------
local function recent()
    local ok, t = pcall(json.decode, GetResourceKvpString('consta_music_recent') or '[]')
    return ok and type(t) == 'table' and t or {}
end
local function remember(url, title)
    local t = recent()
    for i = #t, 1, -1 do if t[i].url == url then table.remove(t, i) end end
    table.insert(t, 1, { url = url, title = title ~= '' and title or nil })
    while #t > 8 do table.remove(t) end
    SetResourceKvp('consta_music_recent', json.encode(t))
end

local TITLES = { veh = 'Radio in masina', box = 'Boxa portabila', club = 'Muzica in club', house = 'Muzica in casa' }

function OpenMusic(kind, ref)
    if not xs() then
        return ClientNotify('Muzica nu merge: lipseste resursa xsound. Porneste serverul din aplicatie ca s-o descarce.', 'error')
    end
    TriggerServerEvent('consta:musicAsk', kind, ref)
end

RegisterNetEvent('consta:musicPanel', function(d)
    local id = d.kind == 'veh' and ('veh:' .. tostring(NetworkGetNetworkIdFromEntity(GetVehiclePedIsIn(PlayerPedId(), false))))
        or d.kind == 'box' and ('box:' .. tostring(d.ref)) or d.kind == 'club' and 'club' or ('house:' .. tostring(GetPlayerServerId(PlayerId())))
    panel = { kind = d.kind, ref = d.ref, id = id }
    Nui('musicPanel', { title = TITLES[d.kind] or 'Muzica', kind = d.kind, now = d.now, presets = d.presets, recent = recent(),
                        vol = d.now and d.now.vol or Config.Music.volume })
    OpenFocus()
end)

RegisterNUICallback('musicPlay', function(d, cb)
    cb('ok')
    if not panel or type(d.url) ~= 'string' then return end
    local title = type(d.title) == 'string' and d.title or ''
    TriggerServerEvent('consta:musicPlay', panel.kind, panel.ref, d.url, tonumber(d.vol) or Config.Music.volume, title)
    remember(d.url, title)
end)
RegisterNUICallback('musicVol', function(d, cb)
    cb('ok')
    if panel then TriggerServerEvent('consta:musicVol', panel.kind, panel.ref, tonumber(d.vol)) end
end)
RegisterNUICallback('musicStop', function(_, cb)
    cb('ok')
    if panel then TriggerServerEvent('consta:musicStop', panel.kind, panel.ref) end
end)
RegisterNUICallback('musicClose', function(_, cb)
    cb('ok')
    panel = nil
    CloseFocus()
end)

-- ---------------- boxa portabila ----------------
local function nearBox()
    local me = GetEntityCoords(PlayerPedId())
    local best, bd
    for _, o in ipairs(GetGamePool('CObject')) do
        local st = Entity(o).state.csBox
        if st then
            local d = #(me - GetEntityCoords(o))
            if d < 2.2 and (not bd or d < bd) then best, bd = o, d end
        end
    end
    return best
end

RegisterNetEvent('consta:boxPlaced', function(net)
    ClientNotify('Ai pus boxa. Alege ce sa cante. Langa ea: E (melodia), G (o iei).', 'success')
    OpenMusic('box', net)
end)

CreateThread(function()
    local box, check = nil, 0
    while true do
        local sleep = 500
        if LoggedIn and not MenuOpen then
            if GetGameTimer() > check then box = nearBox() check = GetGameTimer() + 600 end
            if box and DoesEntityExist(box) then
                sleep = 0
                local st = Entity(box).state.csBox or {}
                local c = GetEntityCoords(box)
                Text3D(c.x, c.y, c.z + 0.55, 'Boxa' .. (st.name and st.name ~= '' and (' lui ' .. st.name) or ''), 0.3)
                HelpText('~INPUT_CONTEXT~ Alege melodia   ~INPUT_DETONATE~ Ia boxa')
                if IsControlJustReleased(0, 38) then OpenMusic('box', NetworkGetNetworkIdFromEntity(box)) end
                if IsControlJustReleased(0, 47) then TriggerServerEvent('consta:boxTake', NetworkGetNetworkIdFromEntity(box)) box = nil end
            end
        end
        Wait(sleep)
    end
end)

-- ---------------- /muzica: alege singur locul ----------------
RegisterCommand('muzica', function()
    local ped = PlayerPedId()
    if GetVehiclePedIsIn(ped, false) ~= 0 then return OpenMusic('veh') end
    local b = nearBox()
    if b then return OpenMusic('box', NetworkGetNetworkIdFromEntity(b)) end
    local h = InHouseInfo and InHouseInfo()
    if h then return OpenMusic('house') end
    for _, biz in ipairs(Config.Business.list) do
        if biz.id == 'club' and #(GetEntityCoords(ped) - biz.coords) < Config.Music.clubRange then return OpenMusic('club') end
    end
    ClientNotify('Muzica merge in masina, langa boxa ta, in casa ta sau la clubul tau.', 'info')
end, false)
TriggerEvent('chat:addSuggestion', '/muzica', 'Pune muzica: in masina, la boxa, in casa ta sau la club (link YouTube sau mp3)')

-- dupa login: ce canta deja pe server
CreateThread(function()
    while not LoggedIn do Wait(1000) end
    Wait(2000)
    TriggerServerEvent('consta:musicSync')
end)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    for id in pairs(live) do kill(id) end
end)
