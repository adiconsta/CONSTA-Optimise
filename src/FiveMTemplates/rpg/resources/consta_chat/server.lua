-- CONSTA Chat (server): mesajele normale ajung doar la cei de langa tine (si apar deasupra capului),
-- /gc ajunge la toti. Comenzile le ruleaza clientul.
local RANGE = GetConvarInt('consta_chat_range', 25)
local GC_COOLDOWN = GetConvarInt('consta_chat_gc_cooldown', 4)
local lastGc = {}

local function authorOf(src)
    local author = GetPlayerName(src) or '?'
    local tag = Player(src).state.csClanTag
    if tag then author = '[' .. tag .. '] ' .. author end
    return author
end

-- jucatorii din aceeasi lume (routing bucket) aflati la maxim `range` metri
local function nearby(src, range)
    local c = GetEntityCoords(GetPlayerPed(src))
    local b = GetPlayerRoutingBucket(src)
    local out = {}
    for _, id in ipairs(GetPlayers()) do
        id = tonumber(id)
        if GetPlayerRoutingBucket(id) == b and #(GetEntityCoords(GetPlayerPed(id)) - c) <= range then out[#out + 1] = id end
    end
    return out
end

local function clean(message)
    if type(message) ~= 'string' then return nil end
    message = message:gsub('[%c]', ' '):gsub('^%s+', ''):gsub('%s+$', ''):sub(1, 256)
    if #message == 0 then return nil end
    return message
end

RegisterNetEvent('_chat:messageEntered', function(_, _, message)
    local src = source
    message = clean(message)
    if not message or message:sub(1, 1) == '/' then return end
    local author = authorOf(src)
    TriggerEvent('chatMessage', src, author, message)
    if WasEventCanceled() then return end
    for _, id in ipairs(nearby(src, RANGE)) do
        TriggerClientEvent('chat:addMessage', id, { args = { author, message }, kind = 'local', id = src })
    end
    -- bula deasupra capului: o vad si cei putin mai departe (doar bula, nu si chat-ul)
    for _, id in ipairs(nearby(src, RANGE + 15)) do TriggerClientEvent('consta_chat:bubble', id, src, message) end
end)

-- chat global: vede toata lumea
RegisterCommand('gc', function(src, args)
    if src == 0 then return end
    local message = clean(table.concat(args, ' '))
    if not message then return TriggerClientEvent('chat:addMessage', src, { args = { 'CHAT', 'Scrie: /gc <mesaj> (il vede tot serverul)' }, kind = 'system' }) end
    local now = os.time()
    if (lastGc[src] or 0) + GC_COOLDOWN > now then
        return TriggerClientEvent('chat:addMessage', src, { args = { 'CHAT', ('Asteapta %d secunde intre mesajele globale.'):format(lastGc[src] + GC_COOLDOWN - now) }, kind = 'system' })
    end
    lastGc[src] = now
    local author = authorOf(src)
    TriggerEvent('chatMessage', src, author, message)
    if WasEventCanceled() then return end
    TriggerClientEvent('chat:addMessage', -1, { args = { author, message }, kind = 'global', id = src })
end, false)

AddEventHandler('playerDropped', function() lastGc[source] = nil end)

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

RegisterNetEvent('consta_chat:ready', function()
    local src = source
    sendSuggestions(src)
    TriggerClientEvent('consta_chat:cfg', src, { range = RANGE })
    TriggerClientEvent('chat:addSuggestion', src, '/gc', 'Chat global: il vede tot serverul', { { name = 'mesaj', help = 'textul tau' } })
end)

AddEventHandler('onResourceStart', function(res)
    if res ~= GetCurrentResourceName() then return end
    SetTimeout(1500, function() for _, id in ipairs(GetPlayers()) do sendSuggestions(tonumber(id)) end end)
end)
