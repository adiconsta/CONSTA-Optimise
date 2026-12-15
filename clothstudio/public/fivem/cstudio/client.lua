-- CONSTA Cloth Studio: proba live. Textura desenată acum în editor se pune peste textura originală a hainei
-- (o pagină DUI care se schimbă singură), iar haina ți se pune pe ped.
-- Comenzi: /cs (pune din nou designul), /csoff (îl scoate: vezi pachetul trimis sau haina originală), F5 = meniul Studio.
local state = nil
local duis = {}
local off = false
local lookOverride = nil
local pushMenu -- definită mai jos (meniul Studio)

local function msg(text)
  TriggerEvent('chat:addMessage', { color = { 200, 161, 90 }, multiline = true, args = { 'Cloth Studio', text } })
end

local function ensureModel(gender)
  local model = GetHashKey(gender == 'f' and 'mp_f_freemode_01' or 'mp_m_freemode_01')
  if GetEntityModel(PlayerPedId()) == model then return end
  RequestModel(model)
  local t = GetGameTimer()
  while not HasModelLoaded(model) and GetGameTimer() - t < 10000 do Wait(0) end
  if not HasModelLoaded(model) then return end
  SetPlayerModel(PlayerId(), model)
  SetModelAsNoLongerNeeded(model)
  SetPedDefaultComponentVariation(PlayerPedId())
end

-- numele pachetului fără prefixe: „mp_m_business2”, „mp_m_freemode_01_mp_m_business2” și „male_freemode_business2” devin „business2”
local function core(s)
  s = string.lower(s or '')
  s = (s:gsub('^mp_[mf]_freemode_01_', ''))
  s = (s:gsub('^mp_[mf]_', ''))
  s = (s:gsub('^male_freemode_', ''))
  s = (s:gsub('^female_freemode_', ''))
  s = (s:gsub('^male_', ''))
  s = (s:gsub('^female_', ''))
  s = (s:gsub('^freemode_', ''))
  s = (s:gsub('_0?1$', ''))
  s = (s:gsub('_0*(%d)', '%1'))
  return s
end

-- pune haina: din jocul de bază (colecția „”) cu numărul global, din DLC/mod-uri din colecția ei
local function setPiece(ped, p, coll)
  if coll == '' then
    return pcall(SetPedComponentVariation, ped, p.comp, p.drawable, p.texture, 0)
  end
  return pcall(SetPedCollectionComponentVariation, ped, p.comp, coll, p.drawable, p.texture, 0)
end

local function findCollection(ped, p)
  if p.dlc == 'base' or p.dlc == '' then return '' end
  local want = string.lower(p.dlc)
  local folder = string.lower(p.folder or '')
  local cw = core(p.dlc)
  local cf = core(p.folder)
  local n = GetPedCollectionsCount(ped)
  local names, best, bestLen = {}, nil, 0
  for i = 0, n - 1 do
    local c = GetPedCollectionName(ped, i)
    if c and c ~= '' then
      names[#names + 1] = c
      local lc = string.lower(c)
      local cc = core(c)
      if lc == want or lc == folder or cc == cw or cc == cf then return c end
      if #cc > 2 and #cf > 2 and (cc:find(cf, 1, true) or cf:find(cc, 1, true)) and #cc > bestLen then best, bestLen = c, #cc end
    end
  end
  if best then return best end
  print('[cstudio] nu găsesc pachetul ' .. p.dlc .. ' printre colecțiile pedului: ' .. table.concat(names, ', '))
  return nil
end

-- cum arată pedul (aleși din Cloth Studio): păr, barbă, sprâncene
local LOOKS = {
  mafiot = { m = { hair = 9, beard = 10 }, f = { hair = 4 } },
  scurt  = { m = { hair = 12, beard = 11 }, f = { hair = 10 } },
  chel   = { m = { hair = 0, beard = 18 }, f = { hair = 4 } },
  simplu = { m = { hair = 0 }, f = { hair = 0 } },
}

local function applyLook(ped, gender, look)
  local L = LOOKS[look or 'mafiot']
  if not L then return end
  local g = gender == 'f' and 'f' or 'm'
  local s = L[g]
  if g == 'm' then
    SetPedHeadBlendData(ped, 4, 21, 0, 4, 21, 0, 0.15, 0.25, 0.0, false)
  else
    SetPedHeadBlendData(ped, 4, 21, 0, 4, 21, 0, 0.85, 0.75, 0.0, false)
  end
  SetPedComponentVariation(ped, 2, s.hair or 0, 0, 0)
  SetPedHairColor(ped, 0, 0)
  if s.beard then
    SetPedHeadOverlay(ped, 1, s.beard, 1.0)
    SetPedHeadOverlayColor(ped, 1, 1, 0, 0)
  else
    SetPedHeadOverlay(ped, 1, 255, 0.0)
  end
  SetPedHeadOverlay(ped, 2, g == 'm' and 12 or 1, 1.0)
  SetPedHeadOverlayColor(ped, 2, 1, 0, 0)
end

-- hainele „pe piele” (pantaloni / bluze cu _whi, _bla…): jocul le amestecă cu pielea pedului o singură dată,
-- deci după ce schimbăm textura refacem amestecul (altfel rămâne textura veche)
local blendFlip = false
local function reblend()
  if not state or not state.pieces then return end
  local any = false
  for _, p in ipairs(state.pieces) do if p.blend then any = true end end
  if not any then return end
  local ped = PlayerPedId()
  blendFlip = not blendFlip
  local e = blendFlip and 0.001 or 0.0
  local g = state.pieces[1].gender
  if g == 'f' then
    SetPedHeadBlendData(ped, 4, 21, 0, 4, 21, 0, 0.85 + e, 0.75 + e, 0.0, false)
  else
    SetPedHeadBlendData(ped, 4, 21, 0, 4, 21, 0, 0.15 + e, 0.25 + e, 0.0, false)
  end
  if FinalizeHeadBlend then FinalizeHeadBlend(ped) end
end

local reported = {}
local function report(lines)
  TriggerServerEvent('cstudio:report', lines)
end

-- ce haine am pus noi pe ped și ce era acolo înainte, ca o haină scoasă din Cloth Studio să iasă și din joc
local worn, orig, lastGender = {}, {}, 'm'
local DEFAULTS = {
  m = { [1] = 0, [3] = 15, [4] = 21, [5] = 0, [6] = 34, [7] = 0, [8] = 15, [9] = 0, [10] = 0, [11] = 15 },
  f = { [1] = 0, [3] = 15, [4] = 15, [5] = 0, [6] = 35, [7] = 0, [8] = 14, [9] = 0, [10] = 0, [11] = 15 },
}
local function restoreUnworn(ped, current)
  for comp in pairs(worn) do
    if not current[comp] then
      local o = orig[comp]
      if o then SetPedComponentVariation(ped, comp, o[1], o[2], 0)
      else SetPedComponentVariation(ped, comp, (DEFAULTS[lastGender] or DEFAULTS.m)[comp] or 0, 0, 0) end
      worn[comp] = nil
    end
  end
end

-- hainele „pe piele” (_r): jocul le amestecă textura cu pielea o singură dată, când haina se pune.
-- Ca să ia designul nou, o dăm jos o clipă și o punem la loc (după ce pagina cu designul s-a desenat).
local function rewearBlend()
  if not state or not state.pieces then return end
  local ped = PlayerPedId()
  for _, p in ipairs(state.pieces) do
    if p.blend and p.tex ~= false and p.comp and p.comp >= 0 then
      local coll = findCollection(ped, p)
      if coll then
        local cur = GetPedDrawableVariation(ped, p.comp)
        SetPedComponentVariation(ped, p.comp, cur == 0 and 1 or 0, 0, 0)
        Wait(0) Wait(0)
        setPiece(ped, p, coll)
      end
    end
  end
  reblend()
end

local function wear()
  if not state or not state.pieces or #state.pieces == 0 then return end
  if state.pieces[1].gender ~= lastGender then orig = {} end
  lastGender = state.pieces[1].gender
  ensureModel(state.pieces[1].gender)
  local ped = PlayerPedId()
  applyLook(ped, state.pieces[1].gender, lookOverride or state.look)
  local lines = {}
  local current = {}
  CreateThread(function() Wait(900) rewearBlend() end)
  for _, p in ipairs(state.pieces) do
    if p.comp and p.comp >= 0 then
      local coll = findCollection(ped, p)
      if coll then
        if not worn[p.comp] and not orig[p.comp] then
          orig[p.comp] = { GetPedDrawableVariation(ped, p.comp), GetPedTextureVariation(ped, p.comp) }
        end
        worn[p.comp] = true
        current[p.comp] = true
        local ok = setPiece(ped, p, coll)
        local g = GetPedDrawableVariation(ped, p.comp)
        lines[#lines + 1] = string.format('%s %s: colecția „%s”, model %d (global %d), textura %d din %d, %d texturi înlocuite',
          ok and '✓' or '✗', p.name, coll, p.drawable, g, p.texture, GetNumberOfPedTextureVariations(ped, p.comp, g), #(p.targets or {}))
        if not ok then msg('Nu am putut pune ' .. p.name) end
        -- ce găsește jocul sub fiecare nume de textură (0x0 = numele nu există în joc)
        local seen = {}
        for _, t in ipairs(p.targets or {}) do
          local r = GetTextureResolution(t[1], t[2])
          seen[#seen + 1] = string.format('%s → %dx%d', t[1], math.floor(r.x or 0), math.floor(r.y or 0))
        end
        local d = duis[p.key]
        lines[#lines + 1] = '   pagina designului: ' .. ((d and IsDuiAvailable(d.obj)) and 'gata' or 'nu e gata') .. ' · ' .. table.concat(seen, ' | ')
      else
        lines[#lines + 1] = '✗ ' .. p.name .. ': nu găsesc pachetul „' .. p.dlc .. '” în joc'
        if not reported[p.key] then
          msg('Nu găsesc în joc pachetul ' .. p.dlc .. ' (pentru ' .. p.name .. '). Dacă e un mod: ieși și intră din nou în joc ca serverul să ți-l trimită.')
          reported[p.key] = true
        end
      end
    end
  end
  restoreUnworn(ped, current)
  local names = {}
  for i = 0, GetPedCollectionsCount(ped) - 1 do names[#names + 1] = GetPedCollectionName(ped, i) or '?' end
  lines[#lines + 1] = 'colecțiile pedului: ' .. table.concat(names, ', ')
  report(lines)
end

local function destroyD(d)
  if d.objs then for _, o in pairs(d.objs) do DestroyDui(o) end elseif d.obj then DestroyDui(d.obj) end
end

local function removeAll(keep)
  for key, d in pairs(duis) do
    if not keep or not keep[key] then
      for _, t in ipairs(d.targets or {}) do RemoveReplaceTexture(t[1], t[2]) end
      if not keep then
        -- păstrăm pagina DUI, ca /cs să meargă repede
      else
        destroyD(d)
        duis[key] = nil
      end
    end
  end
end

-- „mipmap-uri” pentru proba live: după cât de mare se vede pedul pe ecran alegem pagina potrivită
local function lodLevel()
  local ped = PlayerPedId()
  local cam = GetFinalRenderedCamCoord()
  local dist = #(cam - GetEntityCoords(ped))
  local fov = GetFinalRenderedCamFov()
  local _, sh = GetActiveScreenResolution()
  -- câți pixeli pe verticală are un metru de haină pe ecran
  local px = sh / (2.0 * math.max(0.3, dist) * math.tan(math.rad(fov) / 2.0))
  if px > 700 then return 1 elseif px > 330 then return 2 else return 3 end
end

CreateThread(function()
  while true do
    Wait(250)
    if next(duis) ~= nil then
      local lvl = lodLevel()
      for _, d in pairs(duis) do
        if d.rtxds and d.level ~= lvl and d.rtxds[lvl] then
          d.level = lvl
          d.rtxd = d.rtxds[lvl]
          for _, t in ipairs(d.targets or {}) do AddReplaceTexture(t[1], t[2], d.rtxd, 'tex') end
        end
      end
    end
  end
end)

local function applyTextures()
  for _, p in ipairs(state.pieces) do
    if p.tex == false then
      -- haina fără design: o purtăm cu textura ei; dacă avusese design, îl scoatem
      local old = duis[p.key]
      if old then
        for _, t in ipairs(old.targets or {}) do RemoveReplaceTexture(t[1], t[2]) end
        destroyD(old)
        duis[p.key] = nil
      end
      goto continue
    end
    local d = duis[p.key]
    if d and (d.w ~= p.w or d.h ~= p.h) then
      -- s-a schimbat calitatea probei: pagina se face din nou la mărimea nouă
      for _, t in ipairs(d.targets or {}) do RemoveReplaceTexture(t[1], t[2]) end
      destroyD(d)
      duis[p.key] = nil
      d = nil
    end
    if not d then
      -- 3 pagini: mărime întreagă, 1/2 și 1/4. Pagina din joc n-are mipmap-uri, deci de la distanță folosim una mai mică
      -- (ca mipmap-urile din joc); altfel țesăturile fine apar „cu purici”.
      d = { objs = {}, rtxds = {}, w = p.w, h = p.h, level = 1 }
      for lvl = 1, 3 do
        local f = 2 ^ (lvl - 1)
        local obj = CreateDui(p.url, math.max(128, math.floor(p.w / f)), math.max(128, math.floor(p.h / f)))
        local t = GetGameTimer()
        while not IsDuiAvailable(obj) and GetGameTimer() - t < 10000 do Wait(50) end
        local txdName = 'cstudio_' .. p.key .. '_' .. lvl
        local txd = CreateRuntimeTxd(txdName)
        CreateRuntimeTextureFromDuiHandle(txd, 'tex', GetDuiHandle(obj))
        d.objs[lvl] = obj
        d.rtxds[lvl] = txdName
      end
      d.obj = d.objs[1]
      d.rtxd = d.rtxds[1]
      duis[p.key] = d
    end
    d.targets = p.targets or {}
    d.rtxd = d.rtxds[d.level] or d.rtxds[1]
    for _, t in ipairs(d.targets) do AddReplaceTexture(t[1], t[2], d.rtxd, 'tex') end
    ::continue::
  end
end

RegisterNetEvent('cstudio:state', function(s)
  local first = state == nil
  state = s
  CreateThread(function()
    local keep = {}
    for _, p in ipairs(s.pieces or {}) do keep[p.key] = true end
    removeAll(keep)
    if #(s.pieces or {}) == 0 then
      restoreUnworn(PlayerPedId(), {})
      if not first then msg('Proba live s-a oprit din Cloth Studio.') end
      return
    end
    if off then return end
    applyTextures()
    wear()
    if first then
      msg('Designul din Cloth Studio e pe tine și se schimbă live. F5 = meniul Studio, /cs îl pune din nou, /csoff îl scoate.')
    end
    if pushMenu then pushMenu() end
  end)
end)

-- designul s-a schimbat în editor: hainele „pe piele” trebuie amestecate din nou (pagina din joc se actualizează în ~0,5 s)
local lastTick = 0
RegisterNetEvent('cstudio:tick', function()
  if off then return end
  local now = GetGameTimer()
  if now - lastTick < 700 then return end
  lastTick = now
  CreateThread(function() Wait(900) rewearBlend() end)
end)

AddEventHandler('playerSpawned', function()
  if state and not off then CreateThread(function() Wait(500) wear() end) end
end)

CreateThread(function()
  Wait(3000)
  TriggerServerEvent('cstudio:hello')
end)

RegisterCommand('cs', function()
  off = false
  if not state or not state.pieces or #state.pieces == 0 then
    msg('Nu vine nimic din Cloth Studio: apasă „Probă live” în aplicație.')
    return
  end
  CreateThread(function() applyTextures() wear() end)
end, false)

RegisterCommand('csoff', function()
  off = true
  removeAll(nil)
  msg('Ai scos proba live: acum vezi pachetul trimis pe server (sau haina originală). /cs o pune înapoi.')
end, false)

-- ================= ecranul de încărcare =================
-- rămâne „CONSTA · CLOTH STUDIO” până pedul e în joc (și designul pe el, dacă proba live merge)
CreateThread(function()
  local t = GetGameTimer()
  while not NetworkIsPlayerActive(PlayerId()) or not DoesEntityExist(PlayerPedId()) do
    Wait(200)
    if GetGameTimer() - t > 120000 then break end
  end
  local w = GetGameTimer()
  while state == nil and GetGameTimer() - w < 6000 do Wait(200) end
  Wait(1200)
  ShutdownLoadingScreen()
  ShutdownLoadingScreenNui()
end)

-- ================= meniul Studio (F5) =================
local menuOpen = false
local cam = nil
local orbit = { yaw = 0.0, dist = 2.6, h = 0.0, pitch = 0.0, auto = false }
local hud = false
local forcedTime = nil
local currentWeapon = nil

local ALL_WEAPONS = { 'WEAPON_PISTOL', 'WEAPON_PISTOL50', 'WEAPON_REVOLVER', 'WEAPON_COMBATPISTOL', 'WEAPON_MICROSMG', 'WEAPON_SMG',
  'WEAPON_GUSENBERG', 'WEAPON_ASSAULTRIFLE', 'WEAPON_CARBINERIFLE', 'WEAPON_PUMPSHOTGUN', 'WEAPON_SNIPERRIFLE', 'WEAPON_KNIFE',
  'WEAPON_MACHETE', 'WEAPON_KNUCKLE', 'WEAPON_BAT' }

local function giveWeapon(name, equip)
  local ped = PlayerPedId()
  local h = GetHashKey(name)
  if not HasPedGotWeapon(ped, h, false) then GiveWeaponToPed(ped, h, 250, false, equip) end
  if equip then SetCurrentPedWeapon(ped, h, true) currentWeapon = name end
end

local function menuState()
  local names = {}
  for _, p in ipairs((state and state.pieces) or {}) do names[#names + 1] = p.name end
  return {
    live = state ~= nil and #((state and state.pieces) or {}) > 0 and not off,
    pieces = names,
    look = lookOverride or (state and state.look) or 'mafiot',
    cam = cam ~= nil, auto = orbit.auto, hud = hud, weapon = currentWeapon,
  }
end

pushMenu = function()
  if menuOpen then SendNUIMessage({ type = 'state', state = menuState() }) end
end

local nuiReady = false
RegisterNUICallback('ready', function(_, cb) nuiReady = true cb('ok') end)

local function setMenu(open)
  if open and not nuiReady then
    msg('Meniul Studio încă se încarcă: mai apasă F5 peste o secundă.')
    return
  end
  menuOpen = open
  SetNuiFocus(open, open)
  SetNuiFocusKeepInput(false)
  SendNUIMessage({ type = open and 'open' or 'close', state = menuState() })
  if open then
    -- cât meniul e deschis: cursorul rămâne, iar click-urile nu trag cu arma și nu deschid pauza / roata de arme
    CreateThread(function()
      while menuOpen do
        if not IsNuiFocused() then SetNuiFocus(true, true) end
        for _, c in ipairs({ 24, 25, 37, 140, 141, 142, 199, 200, 257, 263 }) do DisableControlAction(0, c, true) end
        Wait(0)
      end
    end)
  end
end

RegisterCommand('studio', function() setMenu(not menuOpen) end, false)
RegisterKeyMapping('studio', 'Meniul CONSTA Cloth Studio', 'keyboard', 'F5')
RegisterNUICallback('close', function(_, cb) setMenu(false) cb('ok') end)

-- camera studio: pedul stă pe loc, camera se rotește în jurul lui
local function camPlace()
  if not cam then return end
  local ped = PlayerPedId()
  local p = GetEntityCoords(ped)
  local a = math.rad(GetEntityHeading(ped) + orbit.yaw)
  local cz = p.z + orbit.h + orbit.pitch
  SetCamCoord(cam, p.x - math.sin(a) * orbit.dist, p.y + math.cos(a) * orbit.dist, cz)
  PointCamAtCoord(cam, p.x, p.y, p.z + orbit.h)
end

local function camOn()
  if cam then return end
  local ped = PlayerPedId()
  ClearPedTasksImmediately(ped)
  FreezeEntityPosition(ped, true)
  cam = CreateCam('DEFAULT_SCRIPTED_CAMERA', true)
  SetCamFov(cam, 40.0)
  camPlace()
  SetCamActive(cam, true)
  RenderScriptCams(true, true, 600, true, true)
  CreateThread(function()
    while cam do
      if orbit.auto then orbit.yaw = (orbit.yaw + 0.35) % 360 end
      camPlace()
      DisableControlAction(0, 1, true)
      DisableControlAction(0, 2, true)
      Wait(0)
    end
  end)
end

local function camOff()
  if not cam then return end
  RenderScriptCams(false, true, 600, true, true)
  DestroyCam(cam, false)
  cam = nil
  orbit.auto = false
  FreezeEntityPosition(PlayerPedId(), false)
end

RegisterNUICallback('orbit', function(d, cb)
  if cam then
    orbit.yaw = (orbit.yaw - (tonumber(d.dx) or 0) * 0.35) % 360
    orbit.pitch = math.max(-1.0, math.min(1.6, orbit.pitch + (tonumber(d.dy) or 0) * 0.006))
  end
  cb('ok')
end)

RegisterNUICallback('zoom', function(d, cb)
  if cam then orbit.dist = math.max(0.7, math.min(6.0, orbit.dist + (tonumber(d.d) or 0) * 0.25)) end
  cb('ok')
end)

-- HUD ascuns pentru poze
CreateThread(function()
  while true do
    if hud then HideHudAndRadarThisFrame() Wait(0) else Wait(250) end
  end
end)

-- ora ținută pe loc (altfel trece timpul)
CreateThread(function()
  while true do
    -- în fiecare cadru: altfel sincronizarea de timp a serverului (vMenu) o trage înapoi și pâlpâie
    if forcedTime then NetworkOverrideClockTime(forcedTime, 0, 0) Wait(0) else Wait(500) end
  end
end)

local PLACES = {
  maze    = { -75.2, -818.9, 326.2, 160.0, true },
  casino  = { 924.5, 46.2, 81.1, 60.0 },
  villa   = { -817.0, 177.5, 72.2, 110.0 },
  port    = { 1050.0, -3050.0, 6.0, 90.0 },
  pier    = { -1659.0, -1009.0, 13.0, 50.0 },
  airport = { -1336.0, -3044.0, 13.9, 240.0 },
  sign    = { 733.0, 1196.0, 326.0, 0.0 },
}

local function teleport(pl)
  local ped = PlayerPedId()
  local x, y, z, h, exact = pl[1], pl[2], pl[3], pl[4], pl[5]
  DoScreenFadeOut(300)
  while not IsScreenFadedOut() do Wait(0) end
  FreezeEntityPosition(ped, true)
  SetEntityCoordsNoOffset(ped, x, y, z, false, false, false)
  if not exact then
    local t = GetGameTimer()
    while GetGameTimer() - t < 4000 do
      RequestCollisionAtCoord(x, y, z)
      local ok, gz = GetGroundZFor_3dCoord(x, y, z + 60.0, false)
      if ok then z = gz break end
      Wait(50)
    end
  end
  SetEntityCoords(ped, x, y, z, false, false, false, false)
  SetEntityHeading(ped, h)
  if not cam then FreezeEntityPosition(ped, false) end
  Wait(300)
  DoScreenFadeIn(400)
end

local POSES = {
  arms  = { dict = 'amb@world_human_hang_out_street@female_arms_crossed@base', anim = 'base' },
  guard = { scenario = 'WORLD_HUMAN_GUARD_STAND' },
  smoke = { scenario = 'WORLD_HUMAN_SMOKING' },
  phone = { scenario = 'WORLD_HUMAN_STAND_MOBILE' },
}

local function pose(v)
  local ped = PlayerPedId()
  ClearPedTasks(ped)
  local p = POSES[v]
  if not p then return end
  if p.scenario then
    TaskStartScenarioInPlace(ped, p.scenario, 0, true)
  else
    RequestAnimDict(p.dict)
    local t = GetGameTimer()
    while not HasAnimDictLoaded(p.dict) and GetGameTimer() - t < 3000 do Wait(0) end
    TaskPlayAnim(ped, p.dict, p.anim, 4.0, -4.0, -1, 1, 0.0, false, false, false)
  end
end

local FRAMES = { full = { 2.6, 0.0 }, chest = { 1.15, 0.45 }, legs = { 1.5, -0.55 } }

RegisterNUICallback('action', function(d, cb)
  cb('ok')
  local a, v = d.a, d.v
  CreateThread(function()
    if a == 'cs' then ExecuteCommand('cs')
    elseif a == 'csoff' then ExecuteCommand('csoff')
    elseif a == 'cam' then if cam then camOff() else camOn() end
    elseif a == 'auto' then if not cam then camOn() end orbit.auto = not orbit.auto
    elseif a == 'view' then if not cam then camOn() end orbit.auto = false orbit.yaw = tonumber(v) or 0
    elseif a == 'frame' then
      if not cam then camOn() end
      local f = FRAMES[v] or FRAMES.full
      orbit.dist, orbit.h, orbit.pitch = f[1], f[2], 0.0
    elseif a == 'look' then
      lookOverride = v
      if state and state.pieces and #state.pieces > 0 then applyLook(PlayerPedId(), state.pieces[1].gender, v)
      else applyLook(PlayerPedId(), 'm', v) end
    elseif a == 'pose' then pose(v)
    elseif a == 'weapon' then giveWeapon(v, true)
    elseif a == 'wall' then for _, w in ipairs(ALL_WEAPONS) do giveWeapon(w, false) end
    elseif a == 'wnone' then RemoveAllPedWeapons(PlayerPedId(), true) currentWeapon = nil
    elseif a == 'wholster' then SetCurrentPedWeapon(PlayerPedId(), GetHashKey('WEAPON_UNARMED'), true) currentWeapon = nil
    elseif a == 'wtint' then
      local ped = PlayerPedId()
      local ok, h = GetCurrentPedWeapon(ped, true)
      if ok and h ~= GetHashKey('WEAPON_UNARMED') then SetPedWeaponTintIndex(ped, h, tonumber(v) or 0) end
    elseif a == 'time' then forcedTime = tonumber(v) NetworkOverrideClockTime(forcedTime, 0, 0)
    elseif a == 'weather' then
      ClearOverrideWeather()
      ClearWeatherTypePersist()
      SetWeatherTypeOvertimePersist(v, 2.0)
      Wait(2100)
      SetWeatherTypeNowPersist(v)
      SetOverrideWeather(v)
    elseif a == 'hud' then hud = not hud DisplayRadar(not hud)
    elseif a == 'tp' then local pl = PLACES[v] if pl then teleport(pl) end
    end
    pushMenu()
  end)
end)

AddEventHandler('onResourceStop', function(name)
  if name ~= GetCurrentResourceName() then return end
  if cam then RenderScriptCams(false, false, 0, true, true) end
  SetNuiFocus(false, false)
  FreezeEntityPosition(PlayerPedId(), false)
end)
