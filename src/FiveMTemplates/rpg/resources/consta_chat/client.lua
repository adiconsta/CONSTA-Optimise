-- CONSTA Chat (client)
local open = false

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

local function openChat()
    if open or IsPauseMenuActive() or IsNuiFocused() then return end
    open = true
    SetNuiFocus(true, false)
    SetNuiFocusKeepInput(false)
    nui('open', nil)
end

RegisterCommand('cs_chat', openChat, false)
RegisterKeyMapping('cs_chat', 'CONSTA: deschide chat-ul', 'keyboard', 'T')

RegisterNUICallback('send', function(d, cb)
    open = false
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
