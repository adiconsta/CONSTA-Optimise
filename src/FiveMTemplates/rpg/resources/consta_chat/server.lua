-- CONSTA Chat (server): mesajele normale merg la toti; comenzile le ruleaza clientul
RegisterNetEvent('_chat:messageEntered', function(author, color, message)
    local src = source
    if type(message) ~= 'string' then return end
    message = message:sub(1, 256)
    if #message == 0 or message:sub(1, 1) == '/' then return end
    author = GetPlayerName(src) or author or '?'
    local tag = Player(src).state.csClanTag
    if tag then author = '[' .. tag .. '] ' .. author end
    TriggerEvent('chatMessage', src, author, message)
    if not WasEventCanceled() then
        TriggerClientEvent('chat:addMessage', -1, { args = { author, message }, kind = 'player', id = src })
    end
end)

-- sugestii pentru comenzile de pe server la care jucatorul are acces
local function sendSuggestions(src)
    local list = {}
    for _, c in ipairs(GetRegisteredCommands()) do
        if IsPlayerAceAllowed(src, ('command.%s'):format(c.name)) and not c.name:find('^cs_') and not c.name:find('^_') then
            list[#list + 1] = { name = '/' .. c.name, help = '' }
        end
    end
    TriggerClientEvent('chat:addSuggestions', src, list)
end

RegisterNetEvent('consta_chat:ready', function() sendSuggestions(source) end)

AddEventHandler('onResourceStart', function(res)
    if res ~= GetCurrentResourceName() then return end
    SetTimeout(1500, function() for _, id in ipairs(GetPlayers()) do sendSuggestions(tonumber(id)) end end)
end)
