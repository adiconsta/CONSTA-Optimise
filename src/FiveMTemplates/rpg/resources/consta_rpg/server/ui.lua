-- ============================================================
--  0.24.0: lista de jucatori online (tasta Home) si datele pentru meniul de pauza
-- ============================================================
local RankLabel = { helper = 'Helper', moderator = 'Moderator', admin = 'Admin', owner = 'Owner' }

local function playersList()
    local list = {}
    for src, p in pairs(Players) do
        local st = Player(src).state
        local fid = FactionOf and FactionOf(src)
        local f = fid and Config.Factions[fid]
        local job = JobName and JobName(src)
        list[#list + 1] = {
            id = src, name = p.name or GetPlayerName(src) or ('Jucator ' .. src), level = p.data and p.data.level or 1,
            clan = st.csClanTag or nil, clanColor = st.csClanColor or nil,
            rank = RankLabel[GetRank(src) or ''] or nil,
            faction = f and st.csFDuty and f.label or nil,
            job = job and Config.Jobs[job] and Config.Jobs[job].name or nil,
            ping = GetPlayerPing(src),
        }
    end
    table.sort(list, function(a, b) return a.id < b.id end)
    return list
end

local last = {}
RegisterNetEvent('consta:playersList', function()
    local src = source
    if last[src] and os.clock() - last[src] < 1.0 then return end
    last[src] = os.clock()
    TriggerClientEvent('consta:playersList', src, { list = playersList(), slots = GetConvarInt('sv_maxclients', 32) })
end)
AddEventHandler('playerDropped', function() last[source] = nil end)
