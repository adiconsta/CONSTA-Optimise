-- ============================================================
--  0.19.0: legatura cu EasyAdmin (banuri, avertismente, capturi de ecran, rapoarte, Discord)
--  Rangurile CONSTA devin grupuri EasyAdmin automat, pe cont:
--    owner / admin -> group.admin (tot), moderator -> group.moderator, helper -> group.helper
--  Drepturile EasyAdmin le ai doar la /adminduty (owner-ul le are mereu).
--  Rapoartele din EasyAdmin (/report) devin tickete CONSTA.
-- ============================================================
local RPG = exports.consta_rpg
local GROUPS = { 'group.admin', 'group.moderator', 'group.helper' }
local given = {}   -- [src] = grupul dat acum

local function eaOn() return GetResourceState('EasyAdmin') == 'started' end

local function groupFor(src)
    local r = RPG:GetRank(src)
    if not r or r == 'player' then return nil end
    local onDuty = Player(src).state.csDuty
    if r == 'owner' then return 'group.admin' end
    if not onDuty then return nil end
    if r == 'admin' then return 'group.admin' end
    if r == 'moderator' then return 'group.moderator' end
    if r == 'helper' then return 'group.helper' end
    return nil
end

function EaSync(src)
    src = tonumber(src)
    if not src or not GetPlayerName(src) then return end
    local want = groupFor(src)
    if given[src] == want then return end
    for _, g in ipairs(GROUPS) do ExecuteCommand(('remove_principal player.%d %s'):format(src, g)) end
    if want then ExecuteCommand(('add_principal player.%d %s'):format(src, want)) end
    given[src] = want
    if eaOn() then pcall(function() exports.EasyAdmin:NotifyPlayerListChanged() end) end
end

-- rangul (la login, /setrank) si duty-ul vin prin state bags
AddStateBagChangeHandler('csRank', nil, function(bag) local src = tonumber(bag:match('player:(%d+)')) if src then SetTimeout(200, function() EaSync(src) end) end end)
AddStateBagChangeHandler('csDuty', nil, function(bag) local src = tonumber(bag:match('player:(%d+)')) if src then SetTimeout(200, function() EaSync(src) end) end end)
AddEventHandler('playerDropped', function()
    local src = source
    if given[src] then for _, g in ipairs(GROUPS) do ExecuteCommand(('remove_principal player.%d %s'):format(src, g)) end end
    given[src] = nil
end)

-- rapoartele EasyAdmin devin tickete CONSTA
AddEventHandler('EasyAdmin:reportAdded', function(t)
    if type(t) ~= 'table' or not t.reporter then return end
    local text = tostring(t.reason or '')
    if t.reportedName then text = ('[raport la %s] %s'):format(t.reportedName, text) end
    if CreateTicketFrom then CreateTicketFrom(tonumber(t.reporter), t.reported and 'Raport jucator' or 'Intrebare', text, t.id) end
end)

-- butoanele din /cadmin si din tickete: le trimite clientul adminului direct la EasyAdmin
-- (EasyAdmin verifica singur dreptul fiecarui admin). Aici doar spunem clientului daca EasyAdmin ruleaza.
RegisterNetEvent('consta_staff:eaState', function()
    TriggerClientEvent('consta_staff:eaState', source, eaOn())
end)
