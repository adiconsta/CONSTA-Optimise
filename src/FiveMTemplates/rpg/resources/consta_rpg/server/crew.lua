-- ============================================================
--  0.14.0: echipa NPC. Ii angajezi pe bani, stau cu tine Config.Crew.minutes si iau o parte din banii murdari.
--  Pedestrii ii face clientul (sunt ai tai); serverul tine cine e angajat si cat mai sta.
-- ============================================================
local function role(id) for _, r in ipairs(Config.Crew.roles) do if r.id == id then return r end end end

local function active(src)
    local p = Players[src]
    if not p then return {} end
    p.data.crew = p.data.crew or {}
    local now, out = os.time(), {}
    for id, untilAt in pairs(p.data.crew) do
        if untilAt > now and role(id) then out[id] = untilAt else p.data.crew[id] = nil end
    end
    return out
end

local function sync(src)
    local list = {}
    for id, untilAt in pairs(active(src)) do list[#list + 1] = { id = id, left = untilAt - os.time() } end
    TriggerClientEvent('consta:crewSync', src, list)
end

function HasCrew(src, id) return active(src)[id] ~= nil end

-- partea echipei din banii murdari
function CrewCut(src)
    local cut = 0
    for id in pairs(active(src)) do cut = cut + role(id).cut end
    return cut
end

--- banii murdari dintr-un jaf, cu partea echipei scazuta
function PayDirty(src, amount, what)
    local cut = math.floor(amount * CrewCut(src))
    GiveItem(src, 'bani_murdari', amount - cut)
    if cut > 0 then Notify(src, ('Echipa ta a luat %s%s din %s.'):format(FormatMoney(cut), Config.Currency, what or 'jaf'), 'info') end
    return amount - cut
end

local function payload(src)
    local p = Players[src]
    local act = active(src)
    local roles = {}
    for _, r in ipairs(Config.Crew.roles) do
        roles[#roles + 1] = { id = r.id, label = r.label, desc = r.desc, price = r.price, cut = math.floor(r.cut * 100), level = r.level, hired = act[r.id] and (act[r.id] - os.time()) or false, locked = p.data.level < r.level }
    end
    local n = 0 for _ in pairs(act) do n = n + 1 end
    return { roles = roles, max = Config.Crew.max, count = n, minutes = Config.Crew.minutes, money = p.data.money }
end

RegisterNetEvent('consta:crewOpen', function()
    local src = source
    if not Players[src] then return end
    TriggerClientEvent('consta:crewMenu', src, payload(src))
end)

RegisterNetEvent('consta:crewHire', function(id)
    local src = source
    local p = Players[src]
    local r = role(tostring(id))
    if not p or not r then return end
    if GetPlayerRoutingBucket(src) ~= 0 then return Notify(src, 'Echipa nu poate veni aici.', 'error') end
    if p.data.level < r.level then return Notify(src, ('%s se deblocheaza la nivelul %d.'):format(r.label, r.level), 'error') end
    local act = active(src)
    if act[r.id] then return Notify(src, r.label .. ' lucreaza deja cu tine.', 'info') end
    local n = 0 for _ in pairs(act) do n = n + 1 end
    if n >= Config.Crew.max then return Notify(src, ('Poti avea maxim %d oameni in echipa.'):format(Config.Crew.max), 'error') end
    if not RemoveMoney(src, r.price) then return Notify(src, 'Nu ai destui bani.', 'error') end
    p.data.crew[r.id] = os.time() + Config.Crew.minutes * 60
    SavePlayer(src)
    Notify(src, ('%s vine spre tine. Sta cu tine %d minute si ia %d%% din banii murdari.'):format(r.label, Config.Crew.minutes, math.floor(r.cut * 100)), 'success')
    sync(src)
    TriggerClientEvent('consta:crewMenu', src, payload(src))
end)

RegisterNetEvent('consta:crewDismiss', function(id)
    local src = source
    local p = Players[src]
    if not p or not p.data.crew then return end
    p.data.crew[tostring(id)] = nil
    SavePlayer(src)
    sync(src)
    TriggerClientEvent('consta:crewMenu', src, payload(src))
end)

RegisterNetEvent('consta:crewDied', function(id)
    local src = source
    local p = Players[src]
    local r = role(tostring(id))
    if not p or not r or not p.data.crew or not p.data.crew[r.id] then return end
    p.data.crew[r.id] = nil
    SavePlayer(src)
    Notify(src, r.label .. ' a cazut. Il poti angaja din nou din Y › Echipa mea.', 'error')
    sync(src)
end)

AddEventHandler('consta:playerReady', function(src) SetTimeout(4000, function() if Players[src] then sync(src) end end) end)
CreateThread(function()
    while true do
        Wait(30000)
        for src, p in pairs(Players) do
            if p.data.crew then
                for id, untilAt in pairs(p.data.crew) do
                    if untilAt <= os.time() then
                        p.data.crew[id] = nil
                        local r = role(id)
                        if r then Notify(src, r.label .. ' a terminat tura si a plecat.', 'info') end
                        sync(src)
                    end
                end
            end
        end
    end
end)
