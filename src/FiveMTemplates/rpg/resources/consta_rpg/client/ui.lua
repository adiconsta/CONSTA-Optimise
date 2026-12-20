-- ============================================================
--  0.24.0: meniul de pauza CONSTA (Esc / P), lista de jucatori (Home), prompt-urile cu taste
-- ============================================================
local pauseOpen = false
local joinedAt = nil
UiClosedAt = 0

-- ---------------- prompt-urile „Apasa E” ----------------
-- HelpText(text) se cheama in fiecare frame; aici trimitem textul la pagina doar cand se schimba
local hp = { text = nil, last = 0, shown = nil }
function HelpText(text)
    hp.text, hp.last = text, GetGameTimer()
end

local KEYS = { INPUT_CONTEXT = 38, INPUT_DETONATE = 47, INPUT_FRONTEND_ACCEPT = 201, INPUT_FRONTEND_RRIGHT = 194, INPUT_VEH_HORN = 86, INPUT_COVER = 44, INPUT_JUMP = 22 }
local DEFAULT = { [38] = 'E', [47] = 'G', [201] = 'Enter', [194] = 'Backspace', [86] = 'E', [44] = 'Q', [22] = 'Space' }
local function keyName(id)
    local b = GetControlInstructionalButton(0, id, true)
    if type(b) == 'string' and b:sub(1, 2) == 't_' then return b:sub(3) end
    return DEFAULT[id] or '?'
end

-- „~INPUT_CONTEXT~ Ia sacul” -> [ {k='E'}, {t=' Ia sacul'} ]; ~b~X~s~ = tasta X; celelalte coduri de culoare dispar
local function parse(text)
    local parts = {}
    local i = 1
    while i <= #text do
        local a, b, tok = text:find('~([%w_]+)~', i)
        if not a then parts[#parts + 1] = { t = text:sub(i) } break end
        if a > i then parts[#parts + 1] = { t = text:sub(i, a - 1) } end
        if tok:sub(1, 6) == 'INPUT_' then
            parts[#parts + 1] = { k = KEYS[tok] and keyName(KEYS[tok]) or tok:sub(7) }
            i = b + 1
        elseif tok == 'b' then
            local c, d, inner = text:find('^(.-)~s~', b + 1)
            if c and #inner <= 12 then parts[#parts + 1] = { k = inner } i = d + 1 else i = b + 1 end
        else
            i = b + 1
        end
    end
    -- curata: fara bucati goale
    local out = {}
    for _, p in ipairs(parts) do if p.k or (p.t and p.t:gsub('%s', '') ~= '') then out[#out + 1] = p end end
    return out
end

CreateThread(function()
    while true do
        Wait(60)
        local on = hp.text and GetGameTimer() - hp.last < 220 and not MenuOpen and not IsPauseMenuActive() and not pauseOpen
        if on then
            if hp.shown ~= hp.text then hp.shown = hp.text Nui('keyPrompt', parse(hp.text)) end
        elseif hp.shown then
            hp.shown = nil
            Nui('keyPrompt', nil)
        end
    end
end)

-- ---------------- meniul de pauza ----------------
local function pausePayload()
    local d = Data or {}
    local now = GetGameTimer()
    local c = GetEntityCoords(PlayerPedId())
    local street = GetStreetNameFromHashKey(GetStreetNameAtCoord(c.x, c.y, c.z))
    return {
        server = Config.ServerInfo.name, discord = Config.ServerInfo.discord ~= '' and Config.ServerInfo.discord or nil,
        rules = Config.ServerInfo.rules, news = Config.ServerInfo.news,
        name = d.name, id = GetPlayerServerId(PlayerId()), level = d.level, xp = d.xp, need = d.need, money = d.money, bank = d.bank,
        online = GlobalState.cs_online or 1, slots = GlobalState.cs_slots or 32,
        session = joinedAt and math.floor((now - joinedAt) / 1000) or 0, playtime = d.playtime,
        clan = LocalPlayer.state.csClanTag or nil, street = street,
    }
end

function OpenPause()
    if pauseOpen or not LoggedIn then return end
    pauseOpen = true
    Nui('pause', pausePayload())
    OpenFocus()
    PlaySoundFrontend(-1, 'SELECT', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
end

local function closePause()
    if not pauseOpen then return end
    pauseOpen = false
    Nui('pause', nil)
    CloseFocus()
end

local function frontend(menu)
    closePause()
    CreateThread(function()
        Wait(120)
        ActivateFrontendMenu(GetHashKey(menu), false, -1)
    end)
end

RegisterNUICallback('pauseAct', function(d, cb)
    cb('ok')
    local a = d and d.act
    if a == 'resume' then closePause()
    elseif a == 'map' then frontend('FE_MENU_VERSION_MP_PAUSE')
    elseif a == 'settings' then frontend('FE_MENU_VERSION_LANDING_MENU')
    elseif a == 'hub' or a == 'keys' or a == 'battlepass' then
        closePause()
        CreateThread(function() Wait(120) if OpenHub then OpenHub(a == 'hub' and 'profile' or a) end end)
    elseif a == 'players' then
        closePause()
        CreateThread(function() Wait(120) ExecuteCommand('ck_players') end)
    elseif a == 'quit' then
        closePause()
        CreateThread(function() Wait(200) ExecuteCommand('disconnect') end)
    end
end)
RegisterNUICallback('pauseClose', function(_, cb) cb('ok') closePause() end)

-- Esc si P deschid meniul nostru (harta si setarile GTA sunt butoane in el)
CreateThread(function()
    while true do
        local sleep = 250
        if IsPauseMenuActive() then
            UiClosedAt = GetGameTimer()   -- Esc-ul care inchide harta GTA nu redeschide meniul nostru
            sleep = 100
        elseif LoggedIn and not Creating then
            sleep = 0
            DisableControlAction(0, 200, true)
            DisableControlAction(0, 199, true)
            if (IsDisabledControlJustReleased(0, 200) or IsDisabledControlJustReleased(0, 199)) and GetGameTimer() - UiClosedAt > 450 then
                if pauseOpen then
                    closePause()   -- meniul a pierdut cursorul (F8 / Alt+Tab): Esc il inchide
                elseif MenuOpen then
                    -- un meniu ramas deschis fara cursor: Esc il inchide
                    TriggerEvent('consta:escAll')
                    CloseFocus()
                else
                    OpenPause()
                end
            end
        end
        Wait(sleep)
    end
end)

CreateThread(function()
    while not LoggedIn do Wait(500) end
    joinedAt = GetGameTimer()
end)

-- ---------------- lista de jucatori (Home) ----------------
local listOpen = false
RegisterCommand('ck_players', function()
    if listOpen then
        listOpen = false
        Nui('players', nil)
        CloseFocus()
        return
    end
    if MenuOpen or not LoggedIn then return end
    listOpen = true
    TriggerServerEvent('consta:playersList')
end, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste
TriggerEvent('chat:addSuggestion', '/jucatori', 'Lista de jucatori online (tasta Home)')
RegisterCommand('jucatori', function() ExecuteCommand('ck_players') end, false)

RegisterNetEvent('consta:playersList', function(d)
    if not listOpen then return end
    d.me = GetPlayerServerId(PlayerId())
    d.key = KeyLabel and KeyLabel('ck_players') or 'Home'
    d.server = Config.ServerInfo.name
    Nui('players', d)
    OpenFocus()
end)
RegisterNUICallback('playersRefresh', function(_, cb) cb('ok') if listOpen then TriggerServerEvent('consta:playersList') end end)
RegisterNUICallback('playersClose', function(_, cb)
    cb('ok')
    listOpen = false
    CloseFocus()
end)

AddEventHandler('consta:escAll', function()
    if pauseOpen then pauseOpen = false Nui('pause', nil) end
    if listOpen then listOpen = false Nui('players', nil) end
end)
