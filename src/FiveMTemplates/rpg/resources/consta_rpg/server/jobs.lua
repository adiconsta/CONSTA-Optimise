-- ============================================================
--  Joburi: ture cu opriri (taxi, paramedic, pilot) si ture pe ruta (autobuz, gunoier; 0.21.0)
--  Serverul alege opririle, numara pasagerii / sacii si plateste doar daca jucatorul chiar e acolo.
-- ============================================================
local Shift = {} -- [src] = { job, phase, stop, from, last, streak, count, earned, started, route, idx, onboard, bags }

function JobOf(src) return Shift[src] and 'job' or nil end
function JobName(src) return Shift[src] and Shift[src].job or nil end

local function distance(a, b)
    local dx, dy, dz = a.x - b.x, a.y - b.y, a.z - b.z
    return math.sqrt(dx * dx + dy * dy + dz * dz)
end

local function pickStop(j, except)
    local n = #j.stops
    if n == 1 then return 1 end
    local i
    repeat i = math.random(n) until i ~= except
    return i
end

-- ruta: autobuzul merge pe toate statiile in ordine; gunoierul pe cateva opriri la intamplare
local function makeRoute(j)
    local r = {}
    if j.bus then
        for i = 1, #j.stops do r[i] = i end
        return r
    end
    local all = {}
    for i = 1, #j.stops do all[i] = i end
    for i = #all, 2, -1 do local k = math.random(i) all[i], all[k] = all[k], all[i] end
    local n = math.min(#all, math.random(j.stopsPerShift and j.stopsPerShift[1] or 6, j.stopsPerShift and j.stopsPerShift[2] or 9))
    for i = 1, n do r[i] = all[i] end
    return r
end

local function target(s, j)
    if s.phase == 'depot' or s.phase == 'return' then return j.depot end
    if j.route then return j.stops[s.route[s.idx]] end
    if s.phase == 'drop' and s.job == 'paramedic' then return j.hospital end
    return j.stops[s.stop]
end

local function sendNext(src, extra)
    local s = Shift[src]
    local j = Config.Jobs[s.job]
    local t = target(s, j)
    local d = {
        job = s.job, phase = s.phase, x = t.x, y = t.y, z = t.z, count = s.count, earned = s.earned, streak = s.streak,
        idx = s.idx, total = s.route and #s.route or nil, onboard = s.onboard, board = s.board, alight = s.alight, bags = s.bags,
    }
    if extra then for k, v in pairs(extra) do d[k] = v end end
    TriggerClientEvent('consta:jobNext', src, d)
end

-- pregateste oprirea curenta a rutei (cati urca / coboara, cati saci)
local function prepStop(s, j)
    if j.bus then
        local last = s.idx == #s.route
        s.alight = last and s.onboard or math.random(0, s.onboard)
        local free = j.maxOnboard - (s.onboard - s.alight)
        s.board = last and 0 or math.min(free, math.random(1, 4))
    elseif j.garbage then
        s.bags = math.random(j.bags[1], j.bags[2])
    end
end

AddEventHandler('playerDropped', function() Shift[source] = nil end)

RegisterNetEvent('consta:jobStart', function(job)
    local src = source
    local p, j = Players[src], Config.Jobs[job]
    if not p or not j then return end
    if IsBusy(src) then return Notify(src, 'Termina intai activitatea pornita (/anuleaza).', 'error') end
    if p.data.level < j.minLevel then return Notify(src, ('Jobul cere nivelul %d.'):format(j.minLevel), 'error') end
    if j.route then
        Shift[src] = { job = job, phase = 'depot', last = os.time() - 60, streak = 0, count = 0, earned = 0, started = os.time(), route = makeRoute(j), idx = 1, onboard = 0 }
    else
        Shift[src] = { job = job, phase = j.passenger and 'pickup' or 'stop', stop = j.air and 1 or pickStop(j), last = os.time(), streak = 0, count = 0, earned = 0, started = os.time() }
    end
    TriggerClientEvent('consta:jobStart', src, job)
    sendNext(src)
end)

local function pay(src, s, j, amount, label)
    local bonus = math.min(0.5, s.streak * Config.JobStreakBonus)
    local money = math.floor(amount * (1 + bonus))
    s.earned = s.earned + money
    s.count = s.count + 1
    s.streak = s.streak + 1
    local p = Players[src]
    p.data.jobStats[s.job] = (p.data.jobStats[s.job] or 0) + 1
    AddMoney(src, money)
    AddXP(src, j.xp, j.name)
    if RollMaterials then RollMaterials(src, 'job') end
    if AddClanPoints then AddClanPoints(src, Config.Clans.points.job) end
    Notify(src, ('+%s bani%s%s'):format(FormatMoney(money), label and (' · ' .. label) or '', bonus > 0 and (' (serie +' .. math.floor(bonus * 100) .. '%)') or ''), 'gold')
    if s.count % 5 == 0 then RollActivityDrop(src) end
end

local function finish(src, reason, bonus)
    local s = Shift[src]
    if not s then return end
    Shift[src] = nil
    local j = Config.Jobs[s.job]
    if bonus and bonus > 0 then AddMoney(src, bonus) s.earned = s.earned + bonus end
    local mins = math.max(1, math.floor((os.time() - s.started) / 60))
    TriggerClientEvent('consta:jobEnded', src)
    if s.count > 0 then
        TriggerClientEvent('consta:result', src, {
            kind = 'TURA TERMINATA', title = j.name, big = FormatMoney(s.earned), sub = reason or 'Bani castigati in tura asta',
            stats = { { label = j.bus and 'Statii' or j.garbage and 'Opriri' or 'Opriri', value = tostring(s.count) }, { label = 'Durata', value = mins .. ' min' },
                      { label = bonus and 'Bonus de tura' or 'Pe ora', value = bonus and FormatMoney(bonus) or FormatMoney(math.floor(s.earned / mins * 60)) } },
            xp = j.xp * s.count, money = s.earned,
        })
    end
end

RegisterNetEvent('consta:jobArrive', function()
    local src = source
    local s = Shift[src]
    if not s then return end
    local j = Config.Jobs[s.job]
    local ped = GetPlayerPed(src)
    local pos = ped and ped ~= 0 and GetEntityCoords(ped)
    if not pos then return end
    local t = target(s, j)
    if distance(pos, t) > (j.air and 90.0 or 30.0) then return end

    -- ---------------- ture pe ruta (autobuz, gunoier) ----------------
    if j.route then
        if s.phase == 'depot' then
            s.phase, s.last = 'stop', os.time()
            prepStop(s, j)
            return sendNext(src, { spawn = true })
        end
        if s.phase == 'return' then
            local bonus = math.floor(s.earned * (j.shiftBonus or 0))
            return finish(src, 'Ai adus vehiculul inapoi la depou', bonus)
        end
        -- statie / oprire: timpul minim depinde de cati pasageri / saci
        local need = j.bus and (6 + 2 * ((s.board or 0) + (s.alight or 0))) or (j.garbage and math.max(6, (s.bags or 1) * 3)) or 8
        if os.time() - s.last < need * 0.6 then return end
        if j.bus then
            s.onboard = s.onboard - (s.alight or 0) + (s.board or 0)
            pay(src, s, j, j.payBase + j.payPerPassenger * (s.board or 0), ('%d au urcat'):format(s.board or 0))
        else
            pay(src, s, j, j.payBase + j.payPerBag * (s.bags or 1), ('%d saci'):format(s.bags or 1))
        end
        s.idx = s.idx + 1
        s.last = os.time()
        if s.idx > #s.route then
            s.phase = 'return'
            Notify(src, 'Ruta e gata. Du vehiculul inapoi la depou pentru bonusul de tura.', 'info')
        else
            prepStop(s, j)
        end
        return sendNext(src)
    end

    -- ---------------- taxi, paramedic, pilot ----------------
    if os.time() - s.last < (j.air and 8 or 10) then return end
    if s.phase == 'pickup' then
        s.from = t
        s.phase = 'drop'
        if s.job ~= 'paramedic' then s.stop = pickStop(j, s.stop) end
        s.last = os.time()
        return sendNext(src)
    end
    local km = s.from and distance(s.from, t) / 1000.0 or 0
    pay(src, s, j, j.payBase + (j.payPerKm or 0) * km)
    s.last = os.time()
    if j.passenger then
        s.phase = 'pickup'
        s.stop = pickStop(j, s.stop)
    elseif j.air then
        s.stop = (s.stop % #j.stops) + 1
    else
        s.stop = pickStop(j, s.stop)
    end
    s.from = t
    sendNext(src)
end)

RegisterNetEvent('consta:jobEnd', function(reason) finish(source, reason) end)

RegisterNetEvent('consta:jobInfo', function()
    local src = source
    local p = Players[src]
    TriggerClientEvent('consta:jobInfo', src, p and p.data.jobStats or {})
end)
