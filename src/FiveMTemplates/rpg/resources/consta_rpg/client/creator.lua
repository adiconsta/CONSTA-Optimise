-- ============================================================
--  Crearea personajului: apare la prima intrare; /personaj o redeschide
-- ============================================================
Creating = false
local Look = nil
local cam = nil
local zoomFace = false

local DEFAULTS = {
    m = { sex = 'm', mom = 21, dad = 0, shape = 50, skin = 50, hair = 2, hairColor = 0, hairHl = 0, brows = 0, browsColor = 0, beard = -1, beardColor = 0, eyes = 0,
          top = 0, topTex = 0, under = 15, underTex = 0, arms = 0, legs = 0, legsTex = 0, shoes = 1, shoesTex = 0,
          hat = -1, hatTex = 0, glasses = -1, glassesTex = 0, mask = -1, maskTex = 0, chain = -1, bag = -1, watch = -1, ears = -1 },
    f = { sex = 'f', mom = 21, dad = 0, shape = 30, skin = 50, hair = 4, hairColor = 0, hairHl = 0, brows = 0, browsColor = 0, beard = -1, beardColor = 0, eyes = 0,
          top = 0, topTex = 0, under = 14, underTex = 0, arms = 0, legs = 0, legsTex = 0, shoes = 0, shoesTex = 0,
          hat = -1, hatTex = 0, glasses = -1, glassesTex = 0, mask = -1, maskTex = 0, chain = -1, bag = -1, watch = -1, ears = -1 },
}

-- "fara" (valoarea -1 in meniu): ce haina pune GTA cand nu porti nimic
local NONE = { m = { [11] = 15, [8] = 15, [3] = 15, [4] = 61, [6] = 34 }, f = { [11] = 15, [8] = 14, [3] = 15, [4] = 15, [6] = 35 } }

-- haina din meniu -> componenta (c) sau prop (p) din GTA
local SLOT = { top = 'c11', under = 'c8', arms = 'c3', legs = 'c4', shoes = 'c6', mask = 'c1', chain = 'c7', bag = 'c5',
               hat = 'p0', glasses = 'p1', ears = 'p2', watch = 'p6' }
local HAS_COL = GetPedCollectionNameFromDrawable ~= nil and GetPedDrawableGlobalIndexFromCollection ~= nil

--- colectia si numarul in colectie pentru o haina (componenta sau prop); nil daca nu se poate afla
function ClothCollection(ped, slot, v)
    if not HAS_COL or (v or -1) < 0 then return nil end
    local kind, n = slot:sub(1, 1), tonumber(slot:sub(2))
    local ok, name, idx = pcall(function()
        if kind == 'c' then return GetPedCollectionNameFromDrawable(ped, n, v), GetPedCollectionLocalIndexFromDrawable(ped, n, v) end
        return GetPedCollectionNameFromProp(ped, n, v), GetPedCollectionLocalIndexFromProp(ped, n, v)
    end)
    if not ok or type(name) ~= 'string' or name == '' or (idx or -1) < 0 then return nil end
    return name, idx
end

--- tine minte colectia fiecarei haine (look.col), ca sa ramana aceeasi haina cand se adauga alte pachete
local function rememberCollections(look)
    if not HAS_COL then return end
    local ped = PlayerPedId()
    look.col = {}
    for key, slot in pairs(SLOT) do
        local name, idx = ClothCollection(ped, slot, look[key])
        if name then look.col[slot] = { name, idx } end
    end
end

--- numele hainelor add-on alese (din aplicatie, Server FiveM › Haine)
local function clothNames(look)
    local out, ped = {}, PlayerPedId()
    for key, slot in pairs(SLOT) do
        local name, idx = ClothCollection(ped, slot, look[key])
        local lab = name and ClothLabel and ClothLabel(name, slot:sub(1, 1) == 'p' and ('p' .. slot:sub(2)) or slot:sub(2), idx)
        if lab then out[key] = lab end
    end
    return out
end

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
    TriggerEvent('consta:lookApplied')
    if type(look) ~= 'table' then return end
    local model = GetHashKey(look.sex == 'f' and 'mp_f_freemode_01' or 'mp_m_freemode_01')
    if GetEntityModel(PlayerPedId()) ~= model then
        if not loadModel(model) then return end
        SetPlayerModel(PlayerId(), model)
        SetModelAsNoLongerNeeded(model)
        SetPedDefaultComponentVariation(PlayerPedId())
        -- schimbarea modelului sterge armele: le punem inapoi
        if ApplyLoadout then SetTimeout(200, function() ApplyLoadout(true) end) end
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
    -- hainele salvate pe colectie: numarul global se poate schimba cand adaugi pachete noi
    if HAS_COL and type(look.col) == 'table' then
        for key, slot in pairs(SLOT) do
            local e = look.col[slot]
            if e and (look[key] or -1) >= 0 then
                local n = tonumber(slot:sub(2))
                local ok, g = pcall(function()
                    if slot:sub(1, 1) == 'c' then return GetPedDrawableGlobalIndexFromCollection(ped, n, e[1], e[2]) end
                    return GetPedPropGlobalIndexFromCollection(ped, n, e[1], e[2])
                end)
                if ok and g and g >= 0 then look[key] = g end
            end
        end
    end
    local none = NONE[look.sex == 'f' and 'f' or 'm']
    local function comp(c, v, tex)
        v = v or 0
        if v < 0 then SetPedComponentVariation(ped, c, none[c] or 0, 0, 0) else SetPedComponentVariation(ped, c, v, tex or 0, 0) end
    end
    comp(11, look.top, look.topTex)
    comp(8, look.under or 15, look.underTex)
    comp(3, look.arms)
    comp(4, look.legs, look.legsTex)
    comp(6, look.shoes, look.shoesTex)
    -- accesorii (-1 = fara)
    SetPedComponentVariation(ped, 1, math.max(0, look.mask or -1), (look.mask or -1) >= 0 and (look.maskTex or 0) or 0, 0)
    SetPedComponentVariation(ped, 7, math.max(0, look.chain or -1), 0, 0)
    SetPedComponentVariation(ped, 5, math.max(0, look.bag or -1), 0, 0)
    local function prop(p, v, tex)
        if (v or -1) < 0 then ClearPedProp(ped, p) else SetPedPropIndex(ped, p, v, tex or 0, true) end
    end
    prop(0, look.hat, look.hatTex)
    prop(1, look.glasses, look.glassesTex)
    prop(2, look.ears, 0)
    prop(6, look.watch, 0)
end

local function limits()
    local ped = PlayerPedId()
    local function draw(c) return math.max(0, GetNumberOfPedDrawableVariations(ped, c) - 1) end
    local function tex(c, d) return math.max(0, GetNumberOfPedTextureVariations(ped, c, d) - 1) end
    local function pdraw(p) return math.max(0, GetNumberOfPedPropDrawableVariations(ped, p) - 1) end
    local function ptex(p, d) if (d or -1) < 0 then return 0 end return math.max(0, GetNumberOfPedPropTextureVariations(ped, p, d) - 1) end
    return {
        mom = 45, dad = 45, hair = draw(2), hairColor = math.max(0, GetNumHairColors() - 1), hairHl = math.max(0, GetNumHairColors() - 1),
        brows = math.max(0, GetPedHeadOverlayNum(2) - 1), browsColor = 63, beard = math.max(0, GetPedHeadOverlayNum(1) - 1), beardColor = 63, eyes = 31,
        top = draw(11), topTex = tex(11, Look.top), under = draw(8), underTex = tex(8, Look.under), arms = draw(3),
        legs = draw(4), legsTex = tex(4, Look.legs), shoes = draw(6), shoesTex = tex(6, Look.shoes),
        mask = draw(1), maskTex = tex(1, math.max(0, Look.mask or 0)), chain = draw(7), bag = draw(5),
        hat = pdraw(0), hatTex = ptex(0, Look.hat), glasses = pdraw(1), glassesTex = ptex(1, Look.glasses), ears = pdraw(2), watch = pdraw(6),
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
    for k, v in pairs(DEFAULTS[sex]) do if Look[k] == nil then Look[k] = v end end
    DoScreenFadeOut(300)
    Wait(400)
    ApplyLook(Look)
    local ped = PlayerPedId()
    local r = Config.Creator.room
    RequestCollisionAtCoord(r.x, r.y, r.z)
    FreezeEntityPosition(ped, false)
    SetEntityCoords(ped, r.x, r.y, r.z, false, false, false, false)
    SetEntityHeading(ped, r.w)
    local t0 = GetGameTimer()
    while not HasCollisionLoadedAroundEntity(ped) and GetGameTimer() - t0 < 3000 do Wait(0) end
    -- pe podea (altfel ramane in aer, cu capul in tavan)
    local ok, gz = GetGroundZFor_3dCoord(r.x, r.y, r.z + 0.5, false)
    if ok and math.abs(gz - r.z) < 3.0 then SetEntityCoords(ped, r.x, r.y, gz, false, false, false, false) end
    Wait(200)
    FreezeEntityPosition(ped, true)
    SetEntityInvincible(ped, true)
    ClearPedTasksImmediately(ped)
    zoomFace = false
    Wait(300)
    placeCam()
    DisplayRadar(false)
    Nui('creator', { look = Look, limits = limits(), names = clothNames(Look), first = existing == nil })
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
        elseif key == 'legs' then Look.legsTex = 0 elseif key == 'shoes' then Look.shoesTex = 0
        elseif key == 'hat' then Look.hatTex = 0 elseif key == 'glasses' then Look.glassesTex = 0 elseif key == 'mask' then Look.maskTex = 0 end
    end
    if key ~= 'sex' and Look.col and SLOT[key] then Look.col[SLOT[key]] = nil end
    ApplyLook(Look)
    if key == 'sex' then placeCam() end
    rememberCollections(Look)
    cb({ look = Look, limits = limits(), names = clothNames(Look) })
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
    cb({ look = Look, limits = limits(), names = clothNames(Look) })
end)

RegisterNUICallback('creatorSave', function(_, cb)
    if not Creating then return cb('ok') end
    rememberCollections(Look)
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

-- ---------------- /haineid: ID-urile hainelor de pe tine ----------------
local NAMES = { top = 'Geaca / tricou', under = 'Sub geaca', arms = 'Brate', legs = 'Pantaloni', shoes = 'Pantofi', mask = 'Masca', chain = 'Lant',
                bag = 'Rucsac', hat = 'Palarie', glasses = 'Ochelari', ears = 'Cercei', watch = 'Ceas' }
local ORDER = { 'top', 'under', 'arms', 'legs', 'shoes', 'mask', 'chain', 'bag', 'hat', 'glasses', 'ears', 'watch' }
RegisterCommand('haineid', function()
    local ped = PlayerPedId()
    local lines = {}
    for _, key in ipairs(ORDER) do
        local slot = SLOT[key]
        local n = tonumber(slot:sub(2))
        local v, t
        if slot:sub(1, 1) == 'c' then v, t = GetPedDrawableVariation(ped, n), GetPedTextureVariation(ped, n)
        else v, t = GetPedPropIndex(ped, n), GetPedPropTextureIndex(ped, n) end
        local line = ('%s (%s %d): #%d, culoarea %d'):format(NAMES[key], slot:sub(1, 1) == 'c' and 'comp' or 'prop', n, v, t)
        local col, idx = ClothCollection(ped, slot, v)
        if col then
            line = line .. (' · colectia %s #%d'):format(col, idx)
            local lab = ClothLabel and ClothLabel(col, slot:sub(1, 1) == 'p' and slot or slot:sub(2), idx)
            if lab then line = line .. ' · ' .. lab end
        end
        if v >= 0 then lines[#lines + 1] = line end
        print(line)
    end
    TriggerEvent('chat:addMessage', { args = { 'Haine', 'ID-urile hainelor de pe tine (si in F8):' } })
    for _, l in ipairs(lines) do TriggerEvent('chat:addMessage', { args = { '', l } }) end
end, false)
TriggerEvent('chat:addSuggestion', '/haineid', 'Arata ID-urile hainelor de pe tine (colectie + numar)')
