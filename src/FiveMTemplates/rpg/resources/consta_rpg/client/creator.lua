-- ============================================================
--  Crearea personajului: apare la prima intrare; /personaj o redeschide
-- ============================================================
Creating = false
local Look = nil
local cam = nil
local zoomFace = false

local DEFAULTS = {
    m = { sex = 'm', mom = 21, dad = 0, shape = 50, skin = 50, hair = 2, hairColor = 0, hairHl = 0, brows = 0, browsColor = 0, beard = -1, beardColor = 0, eyes = 0,
          top = 0, topTex = 0, under = 15, underTex = 0, arms = 0, legs = 0, legsTex = 0, shoes = 1, shoesTex = 0 },
    f = { sex = 'f', mom = 21, dad = 0, shape = 30, skin = 50, hair = 4, hairColor = 0, hairHl = 0, brows = 0, browsColor = 0, beard = -1, beardColor = 0, eyes = 0,
          top = 0, topTex = 0, under = 14, underTex = 0, arms = 0, legs = 0, legsTex = 0, shoes = 0, shoesTex = 0 },
}

local function copy(t)
    local o = {}
    for k, v in pairs(t) do o[k] = v end
    return o
end

local function loadModel(hash)
    RequestModel(hash)
    local t = GetGameTimer() + 10000
    while not HasModelLoaded(hash) and GetGameTimer() < t do Wait(25) end
    return HasModelLoaded(hash)
end

--- aplica aspectul pe ped-ul jucatorului (schimba modelul la freemode daca e nevoie)
function ApplyLook(look)
    if type(look) ~= 'table' then return end
    local model = GetHashKey(look.sex == 'f' and 'mp_f_freemode_01' or 'mp_m_freemode_01')
    if GetEntityModel(PlayerPedId()) ~= model then
        if not loadModel(model) then return end
        SetPlayerModel(PlayerId(), model)
        SetModelAsNoLongerNeeded(model)
        SetPedDefaultComponentVariation(PlayerPedId())
    end
    local ped = PlayerPedId()
    SetPedHeadBlendData(ped, look.mom or 21, look.dad or 0, 0, look.mom or 21, look.dad or 0, 0, (look.shape or 50) / 100.0, (look.skin or 50) / 100.0, 0.0, false)
    SetPedComponentVariation(ped, 2, look.hair or 0, 0, 0)
    SetPedHairColor(ped, look.hairColor or 0, look.hairHl or 0)
    SetPedHeadOverlay(ped, 2, look.brows or 0, 1.0)
    SetPedHeadOverlayColor(ped, 2, 1, look.browsColor or 0, look.browsColor or 0)
    if (look.beard or -1) >= 0 then
        SetPedHeadOverlay(ped, 1, look.beard, 1.0)
        SetPedHeadOverlayColor(ped, 1, 1, look.beardColor or 0, look.beardColor or 0)
    else
        SetPedHeadOverlay(ped, 1, 255, 0.0)
    end
    SetPedEyeColor(ped, look.eyes or 0)
    SetPedComponentVariation(ped, 11, look.top or 0, look.topTex or 0, 0)
    SetPedComponentVariation(ped, 8, look.under or 15, look.underTex or 0, 0)
    SetPedComponentVariation(ped, 3, look.arms or 0, 0, 0)
    SetPedComponentVariation(ped, 4, look.legs or 0, look.legsTex or 0, 0)
    SetPedComponentVariation(ped, 6, look.shoes or 0, look.shoesTex or 0, 0)
end

local function limits()
    local ped = PlayerPedId()
    local function draw(c) return math.max(0, GetNumberOfPedDrawableVariations(ped, c) - 1) end
    local function tex(c, d) return math.max(0, GetNumberOfPedTextureVariations(ped, c, d) - 1) end
    return {
        mom = 45, dad = 45, hair = draw(2), hairColor = math.max(0, GetNumHairColors() - 1), hairHl = math.max(0, GetNumHairColors() - 1),
        brows = math.max(0, GetPedHeadOverlayNum(2) - 1), browsColor = 63, beard = math.max(0, GetPedHeadOverlayNum(1) - 1), beardColor = 63, eyes = 31,
        top = draw(11), topTex = tex(11, Look.top), under = draw(8), underTex = tex(8, Look.under), arms = draw(3),
        legs = draw(4), legsTex = tex(4, Look.legs), shoes = draw(6), shoesTex = tex(6, Look.shoes),
    }
end

local function placeCam()
    local ped = PlayerPedId()
    local c = GetEntityCoords(ped)
    local front = GetOffsetFromEntityInWorldCoords(ped, 0.0, zoomFace and 0.85 or 2.4, zoomFace and 0.65 or 0.15)
    if not cam then cam = CreateCam('DEFAULT_SCRIPTED_CAMERA', true) end
    SetCamCoord(cam, front.x, front.y, front.z)
    PointCamAtCoord(cam, c.x, c.y, c.z + (zoomFace and 0.65 or 0.0))
    SetCamFov(cam, zoomFace and 35.0 or 50.0)
    RenderScriptCams(true, true, 400, true, true)
end

function StartCreator(existing)
    if Creating then return end
    Creating = true
    if MenuOpen then CloseFocus() end
    local sex = (type(existing) == 'table' and existing.sex == 'f') and 'f' or 'm'
    Look = type(existing) == 'table' and copy(existing) or copy(DEFAULTS[sex])
    DoScreenFadeOut(300)
    Wait(400)
    ApplyLook(Look)
    local ped = PlayerPedId()
    local r = Config.Creator.room
    RequestCollisionAtCoord(r.x, r.y, r.z)
    SetEntityCoords(ped, r.x, r.y, r.z, false, false, false, false)
    SetEntityHeading(ped, r.w)
    FreezeEntityPosition(ped, true)
    SetEntityInvincible(ped, true)
    ClearPedTasksImmediately(ped)
    zoomFace = false
    Wait(300)
    placeCam()
    DisplayRadar(false)
    Nui('creator', { look = Look, limits = limits(), first = existing == nil })
    SetNuiFocus(true, true)
    DoScreenFadeIn(500)
end

local function finishCreator()
    Creating = false
    RenderScriptCams(false, true, 500, true, true)
    if cam then DestroyCam(cam, false) cam = nil end
    SetNuiFocus(false, false)
    DisplayRadar(true)
    local ped = PlayerPedId()
    FreezeEntityPosition(ped, false)
    SetEntityInvincible(ped, false)
    local s = Config.Hub.spawn
    DoScreenFadeOut(300)
    Wait(350)
    SetEntityCoords(ped, s.x, s.y, s.z, false, false, false, false)
    SetEntityHeading(ped, s.w)
    DoScreenFadeIn(600)
end

RegisterNUICallback('creatorSet', function(d, cb)
    if not Creating then return cb({}) end
    local key, value = d.key, d.value
    if key == 'sex' then
        Look = copy(DEFAULTS[value == 'f' and 'f' or 'm'])
    elseif Look[key] ~= nil then
        Look[key] = tonumber(value) or 0
        -- texturile depind de haina aleasa: le resetam
        if key == 'top' then Look.topTex = 0 elseif key == 'under' then Look.underTex = 0
        elseif key == 'legs' then Look.legsTex = 0 elseif key == 'shoes' then Look.shoesTex = 0 end
    end
    ApplyLook(Look)
    if key == 'sex' then placeCam() end
    cb({ look = Look, limits = limits() })
end)

RegisterNUICallback('creatorCam', function(d, cb)
    if d.zoom ~= nil then zoomFace = d.zoom == 'face' end
    if d.rotate then
        local ped = PlayerPedId()
        SetEntityHeading(ped, GetEntityHeading(ped) + (tonumber(d.rotate) or 0))
    end
    placeCam()
    cb('ok')
end)

RegisterNUICallback('creatorRandom', function(_, cb)
    local l = limits()
    Look.mom, Look.dad = math.random(0, 45), math.random(0, 45)
    Look.shape, Look.skin = math.random(0, 100), math.random(0, 100)
    Look.hair = math.random(0, l.hair)
    Look.hairColor = math.random(0, math.min(20, l.hairColor))
    Look.eyes = math.random(0, 8)
    Look.brows = math.random(0, l.brows)
    if Look.sex == 'm' then Look.beard = math.random(-1, math.min(10, l.beard)) end
    ApplyLook(Look)
    cb({ look = Look, limits = limits() })
end)

RegisterNUICallback('creatorSave', function(_, cb)
    if not Creating then return cb('ok') end
    TriggerServerEvent('consta:saveLook', Look)
    if Data then Data.look = Look end
    finishCreator()
    cb('ok')
end)

RegisterCommand('personaj', function()
    if IsActivityRunning and IsActivityRunning() then return ClientNotify('Termina intai activitatea pornita.', 'error') end
    StartCreator(Data and Data.look or nil)
end, false)

TriggerEvent('chat:addSuggestion', '/personaj', 'Schimba aspectul personajului')
