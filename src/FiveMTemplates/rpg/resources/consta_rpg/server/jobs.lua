-- ============================================================
--  Joburi: ture cu opriri (taxi, paramedic, gunoier, pilot)
--  Serverul alege opririle si plateste doar daca jucatorul chiar e acolo.
-- ============================================================
local Shift = {} -- [src] = { job, phase, stop, from, last, streak, count, earned, started }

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

local function sendNext(src)
    local s = Shift[src]
    local j = Config.Jobs[s.job]
    local target = (s.phase == 'drop' and s.job == 'paramedic') and j.hospital or j.stops[s.stop]
    TriggerClientEvent('consta:jobNext', src, {
        job = s.job, phase = s.phase, x = target.x, y = target.y, z = target.z, count = s.count, earned = s.earned, streak = s.streak,
    })
end

AddEventHandler('playerDropped', function() Shift[source] = nil end)

RegisterNetEvent('consta:jobStart', function(job)
    local src = source
    local p, j = Players[src], Config.Jobs[job]
    if not p or not j then return end
    if IsBusy(src) then return Notify(src, 'Termina intai activitatea pornita (/anuleaza).', 'error') end
    if p.data.level < j.minLevel then return Notify(src, ('Jobul cere nivelul %d.'):format(j.minLevel), 'error') end
    Shift[src] = { job = job, phase = j.passenger and 'pickup' or 'stop', stop = j.air and 1 or pickStop(j), last = os.time(), streak = 0, count = 0, earned = 0, started = os.time() }
    TriggerClientEvent('consta:jobStart', src, job)
    sendNext(src)
end)

RegisterNetEvent('consta:jobArrive', function()
    local src = source
    local s = Shift[src]
    if not s then return end
    local j = Config.Jobs[s.job]
    local ped = GetPlayerPed(src)
    local pos = ped and ped ~= 0 and GetEntityCoords(ped)
    if not pos then return end
    local target = (s.phase == 'drop' and s.job == 'paramedic') and j.hospital or j.stops[s.stop]
    if distance(pos, target) > (j.air and 90.0 or 30.0) then return end
    if os.time() - s.last < (j.air and 8 or 10) then return end

    if s.phase == 'pickup' then
        s.from = target
        s.phase = 'drop'
        if s.job ~= 'paramedic' then s.stop = pickStop(j, s.stop) end
        s.last = os.time()
        return sendNext(src)
    end

    -- plata: de baza + pe kilometri + bonus de serie
    local km = s.from and distance(s.from, target) / 1000.0 or 0
    local bonus = math.min(0.5, s.streak * Config.JobStreakBonus)
    local pay = math.floor((j.payBase + j.payPerKm * km) * (1 + bonus))
    s.earned = s.earned + pay
    s.count = s.count + 1
    s.streak = s.streak + 1
    s.last = os.time()
    local p = Players[src]
    p.data.jobStats[s.job] = (p.data.jobStats[s.job] or 0) + 1
    AddMoney(src, pay)
    AddXP(src, j.xp, j.name)
    if RollMaterials then RollMaterials(src, 'job') end
    if AddClanPoints then AddClanPoints(src, Config.Clans.points.job) end
    Notify(src, ('+%s bani%s'):format(FormatMoney(pay), bonus > 0 and (' (serie +' .. math.floor(bonus * 100) .. '%)') or ''), 'gold')
    if s.count % 5 == 0 then RollActivityDrop(src) end

    if j.passenger then
        s.phase = 'pickup'
        s.stop = pickStop(j, s.stop)
    elseif j.air then
        s.stop = (s.stop % #j.stops) + 1
    else
        s.stop = pickStop(j, s.stop)
    end
    s.from = target
    sendNext(src)
end)

RegisterNetEvent('consta:jobEnd', function(reason)
    local src = source
    local s = Shift[src]
    if not s then return end
    Shift[src] = nil
    local j = Config.Jobs[s.job]
    local mins = math.max(1, math.floor((os.time() - s.started) / 60))
    TriggerClientEvent('consta:jobEnded', src)
    if s.count > 0 then
        TriggerClientEvent('consta:result', src, {
            kind = 'TURA TERMINATA', title = j.name, big = FormatMoney(s.earned), sub = reason or 'Bani castigati in tura asta',
            stats = { { label = 'Opriri', value = tostring(s.count) }, { label = 'Durata', value = mins .. ' min' }, { label = 'Pe ora', value = FormatMoney(math.floor(s.earned / mins * 60)) } },
            xp = j.xp * s.count, money = s.earned,
        })
    end
end)

RegisterNetEvent('consta:jobInfo', function()
    local src = source
    local p = Players[src]
    TriggerClientEvent('consta:jobInfo', src, p and p.data.jobStats or {})
end)
