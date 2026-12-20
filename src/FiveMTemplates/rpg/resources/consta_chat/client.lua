-- CONSTA Chat (client)
local open = false

-- 0.24.0: anunta consta_rpg cand pagina asta are cursorul (tastele schimbate din M > Taste nu pornesc cat scrii aici)
local _setNuiFocus = SetNuiFocus
SetNuiFocus = function(on, cursor)
    _setNuiFocus(on, cursor)
    TriggerEvent('consta:uiFocus', GetCurrentResourceName(), on == true)
end

-- pana se incarca interfata, mesajele asteapta aici (altfel s-ar pierde)
local uiReady, queue = false, {}
local function nui(kind, data)
    if not uiReady then queue[#queue + 1] = { type = kind, data = data } return end
    SendNUIMessage({ type = kind, data = data })
end

RegisterNUICallback('loaded', function(_, cb)
    uiReady = true
    for _, m in ipairs(queue) do SendNUIMessage(m) end
    queue = {}
    cb('ok')
end)

RegisterNetEvent('chat:addMessage', function(msg)
    if type(msg) == 'string' then msg = { args = { msg } } end
    nui('message', msg)
end)

-- vechiul format: TriggerClientEvent('chatMessage', src, autor, culoare, text)
RegisterNetEvent('chatMessage', function(author, color, text)
    local args = { text }
    if author and author ~= '' then args = { author, text } end
    nui('message', { args = args, color = color })
end)

RegisterNetEvent('chat:addSuggestion', function(name, help, params) nui('suggest', { { name = name, help = help or '', params = params or {} } }) end)
RegisterNetEvent('chat:addSuggestions', function(list) nui('suggest', list) end)
RegisterNetEvent('chat:removeSuggestion', function(name) nui('unsuggest', name) end)
RegisterNetEvent('chat:clear', function() nui('clear', nil) end)
-- marimea textului din setarile jucatorului (meniul M › Setari)
AddEventHandler('consta_chat:settings', function(s) nui('settings', s) end)
AddEventHandler('chat:addTemplate', function() end)

local function setTyping(on)
    if LocalPlayer.state.csTyping ~= on then LocalPlayer.state:set('csTyping', on, true) end
end

local function openChat()
    if open or IsPauseMenuActive() or IsNuiFocused() then return end
    open = true
    setTyping(true)
    SetNuiFocus(true, false)
    SetNuiFocusKeepInput(false)
    nui('open', nil)
end

RegisterCommand('ck_chat', openChat, false)
-- tasta: vezi client/keys.lua (consta_rpg) - se schimba din M > Taste

RegisterNUICallback('send', function(d, cb)
    open = false
    setTyping(false)
    SetNuiFocus(false, false)
    local text = tostring(d.text or ''):gsub('^%s+', ''):gsub('%s+$', '')
    if #text > 0 then
        if text:sub(1, 1) == '/' then
            ExecuteCommand(text:sub(2))
        else
            TriggerServerEvent('_chat:messageEntered', GetPlayerName(PlayerId()), { 255, 255, 255 }, text)
        end
    end
    cb('ok')
end)

RegisterNUICallback('close', function(_, cb)
    open = false
    setTyping(false)
    SetNuiFocus(false, false)
    cb('ok')
end)

-- chat-ul de baza al jocului nu are voie sa se deschida peste al nostru
CreateThread(function()
    while true do
        DisableControlAction(0, 245, true)
        if open then
            DisableControlAction(0, 1, true)
            DisableControlAction(0, 2, true)
        end
        Wait(0)
    end
end)

CreateThread(function()
    Wait(2000)
    TriggerServerEvent('consta_chat:ready')
    -- comenzile de pe client (/coords, /hud, /personaj...)
    local list = {}
    for _, c in ipairs(GetRegisteredCommands()) do
        if not c.name:find('^cs_') and not c.name:find('^[+-]') and not c.name:find('^_') then list[#list + 1] = { name = '/' .. c.name, help = '' } end
    end
    nui('suggest', list)
end)

-- HUD-ul ascuns (meniul de pauza): ascundem si chat-ul
CreateThread(function()
    local hidden = false
    while true do
        local h = IsPauseMenuActive()
        if h ~= hidden then hidden = h nui('hidden', h) end
        Wait(300)
    end
end)

RegisterNetEvent('consta_chat:cfg', function(cfg) nui('cfg', cfg) end)

-- ============================================================
--  bule deasupra capului (mesajele locale) si "..." cand cineva scrie
-- ============================================================
local bubbles = {}   -- [serverId] = { lines = {...}, untilAt = ms }

local function wrap(text)
    local lines, line = {}, ''
    for word in text:gmatch('%S+') do
        if #word > 34 then word = word:sub(1, 34) end
        if #line + #word + 1 > 34 then lines[#lines + 1] = line line = word else line = (#line > 0 and (line .. ' ') or '') .. word end
        if #lines == 3 then break end
    end
    if #lines < 3 and #line > 0 then lines[#lines + 1] = line end
    if #lines == 3 and #text > 100 then lines[3] = lines[3]:sub(1, 31) .. '...' end
    return lines
end

RegisterNetEvent('consta_chat:bubble', function(serverId, text)
    if type(text) ~= 'string' then return end
    bubbles[serverId] = { lines = wrap(text), untilAt = GetGameTimer() + math.min(12000, 4000 + #text * 60) }
end)

local function drawLines(x, y, lines, scale, typing)
    local h = 0.026 * scale * 1.6
    local w = 0
    for _, l in ipairs(lines) do w = math.max(w, #l) end
    w = (w * 0.0058 + 0.02) * scale * 1.6
    local total = h * #lines + 0.008
    DrawRect(x, y - total / 2 + 0.004, w, total, 10, 14, 22, typing and 150 or 175)
    DrawRect(x, y + 0.0055, w, 0.0016 * scale * 1.6, 61, 214, 245, 200)
    for i, l in ipairs(lines) do
        SetTextFont(4)
        SetTextScale(0.0, 0.36 * scale)
        SetTextColour(238, 242, 248, 255)
        SetTextCentre(true)
        SetTextOutline()
        BeginTextCommandDisplayText('STRING')
        AddTextComponentSubstringPlayerName(l)
        EndTextCommandDisplayText(x, y - total + 0.004 + (i - 1) * h)
    end
end

CreateThread(function()
    while true do
        local sleep = 400
        local now = GetGameTimer()
        local me = PlayerPedId()
        local myPos = GetEntityCoords(me)
        for _, p in ipairs(GetActivePlayers()) do
            local sid = GetPlayerServerId(p)
            local ped = GetPlayerPed(p)
            local b = bubbles[sid]
            if b and b.untilAt < now then bubbles[sid] = nil b = nil end
            local typing = p ~= PlayerId() and Player(sid).state.csTyping
            if (b or typing) and ped ~= 0 and IsEntityVisible(ped) then
                local pos = GetPedBoneCoords(ped, 31086, 0.0, 0.0, 0.0)
                local d = #(pos - myPos)
                if d < 40.0 then
                    sleep = 0
                    local ok, x, y = World3dToScreen2d(pos.x, pos.y, pos.z + 0.42)
                    if ok then
                        local scale = math.max(0.55, 1.0 - d / 60.0)
                        if b then drawLines(x, y, b.lines, scale, false)
                        else drawLines(x, y, { ({ '.', '..', '...' })[math.floor(now / 350) % 3 + 1] }, scale, true) end
                    end
                end
            end
        end
        Wait(sleep)
    end
end)
