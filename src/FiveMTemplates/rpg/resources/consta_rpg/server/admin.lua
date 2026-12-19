-- ============================================================
--  Comenzi de admin (merg si din consola serverului / din aplicatie)
--    /givexp <id> <xp>        /givemoney <id> <suma>
--    /setlevel <id> <nivel>   /resetprogress <id>
--    /setrank <id> <owner|admin|moderator|helper|none>
--    /startevent              /level  (iti arata nivelul)
-- ============================================================
local function reply(src, msg, kind)
    if src == 0 then print('[CONSTA] ' .. msg) else Notify(src, msg, kind or 'info') end
end

local function target(src, arg)
    local id = tonumber(arg)
    if not id and src ~= 0 then id = src end
    if not id or not Players[id] then reply(src, 'Jucatorul nu e online (foloseste ID-ul din F9 sau /players).', 'error') return nil end
    return id
end

local function admin(src)
    if HasRank(src, 'admin') then return true end
    reply(src, 'Nu ai drept de admin.', 'error')
    return false
end

RegisterCommand('givexp', function(src, args)
    if not admin(src) then return end
    local id = target(src, args[1]); if not id then return end
    local n = tonumber(args[2]) or 1000
    AddXP(id, n, 'Admin')
    reply(src, ('+%d XP pentru %s'):format(n, Players[id].name), 'success')
end, false)

RegisterCommand('givemoney', function(src, args)
    if not admin(src) then return end
    local id = target(src, args[1]); if not id then return end
    local n = tonumber(args[2]) or 10000
    AddMoney(id, n)
    reply(src, ('+%s%s pentru %s'):format(FormatMoney(n), Config.Currency, Players[id].name), 'success')
end, false)

RegisterCommand('setlevel', function(src, args)
    if not admin(src) then return end
    local id = target(src, args[1]); if not id then return end
    local n = tonumber(args[2]); if not n then return reply(src, 'Scrie si nivelul: /setlevel <id> <nivel>', 'error') end
    SetLevel(id, n)
    reply(src, ('%s are acum nivelul %d'):format(Players[id].name, n), 'success')
end, false)

RegisterCommand('resetprogress', function(src, args)
    if not admin(src) then return end
    local id = target(src, args[1]); if not id then return end
    ResetPlayer(id)
    reply(src, 'Progresul lui ' .. Players[id].name .. ' a fost resetat.', 'success')
end, false)

RegisterCommand('startevent', function(src)
    if not admin(src) then return end
    StartDrop()
    reply(src, 'Eveniment pornit.', 'success')
end, false)

RegisterCommand('setrank', function(src, args)
    if not admin(src) then return end
    local id = tonumber(args[1])
    local rank = (args[2] or ''):lower()
    if not id or not Players[id] or rank == '' then return reply(src, 'Foloseste: /setrank <id> <admin|moderator|helper|none>', 'error') end
    if rank == 'none' then rank = nil end
    -- doar owner-ul (sau consola) poate face alti admini / owneri
    local mine = src == 0 and 99 or RankLevel(GetRank(src))
    if rank and RankLevel(rank) >= RankLevel('admin') and mine < RankLevel('owner') then return reply(src, 'Doar owner-ul poate da rang de admin.', 'error') end
    if RankLevel(GetRank(id)) >= mine then return reply(src, 'Nu poti schimba rangul cuiva egal sau mai mare ca tine.', 'error') end
    if not SetRankFor(id, rank) then return reply(src, 'Rang necunoscut.', 'error') end
    reply(src, ('%s are acum rangul: %s'):format(Players[id].name, rank or 'fara'), 'success')
    Notify(id, 'Rangul tau de staff: ' .. (rank or 'fara'), 'info')
end, false)

RegisterCommand('players', function(src)
    local lines = {}
    for id, p in pairs(Players) do
        lines[#lines + 1] = ('[%d] %s - nivel %d%s'):format(id, p.name, p.data.level, GetRank(id) and (' (' .. GetRank(id) .. ')') or '')
    end
    local text = #lines > 0 and table.concat(lines, '\n') or 'Niciun jucator.'
    if src == 0 then print(text) else TriggerClientEvent('chat:addMessage', src, { multiline = true, args = { 'Jucatori', text } }) end
end, false)

RegisterCommand('level', function(src)
    local p = Players[src]
    if not p then return end
    reply(src, ('Nivel %d · %d / %d XP · %s%s'):format(p.data.level, p.data.xp, XpFor(p.data.level), FormatMoney(p.data.money), Config.Currency), 'info')
end, false)
