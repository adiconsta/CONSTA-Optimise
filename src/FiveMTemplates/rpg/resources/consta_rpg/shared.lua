-- functii comune pentru server si client

--- XP necesar ca sa treci de la nivelul `level` la urmatorul
function XpFor(level)
    return Config.XpBase + (level - 1) * Config.XpStep
end

local function findBy(list, key, value)
    for _, item in ipairs(list) do
        if item[key] == value then return item end
    end
    return nil
end

function FindMission(id) return findBy(Config.Missions, 'id', id) end
function FindRace(id) return findBy(Config.Races, 'id', id) end
function FindVehicle(model) return findBy(Config.Vehicles, 'model', model) end

--- masinile care se deblocheaza exact la nivelul dat
function UnlocksAt(level)
    local out = {}
    for _, v in ipairs(Config.Vehicles) do
        if v.level == level then out[#out + 1] = { kind = 'Masina', name = v.name } end
    end
    return out
end

--- 12500 -> "12.500"
function FormatMoney(n)
    local s = tostring(math.floor(n or 0))
    local neg = s:sub(1, 1) == '-'
    if neg then s = s:sub(2) end
    local out = s:reverse():gsub('(%d%d%d)', '%1.'):reverse()
    if out:sub(1, 1) == '.' then out = out:sub(2) end
    return (neg and '-' or '') .. out
end

--- treapta de battlepass pentru XP-ul de sezon dat (0 = nicio treapta)
function BpTier(xp)
    local t = math.floor((xp or 0) / Config.Battlepass.tierXp)
    return math.min(t, #Config.Battlepass.tiers)
end

--- textul unei recompense de battlepass
function RewardText(r)
    if r.vehicle then return 'Masina: ' .. (r.name or r.vehicle) end
    if r.item then
        local it = Config.Items[r.item]
        return (r.count or 1) .. 'x ' .. (it and it.label or r.item)
    end
    if r.money then return FormatMoney(r.money) .. ' bani' end
    if r.title then return 'Titlu: ' .. r.title end
    return '?'
end
