-- ============================================================
--  0.12.0: droguri pe client: plante (modele in lume), laboratoare ascunse, dealerul, vanzarea la NPC-i
-- ============================================================
local D = Config.Drugs
local plants = {}
local props = {}
local dealerPed = nil

local function zoneAt(pos)
    for _, z in ipairs(D.zones) do if #(pos - z.coords) <= z.radius then return z end end
end

RegisterNetEvent('consta:plants', function(list)
    plants = {}
    for _, p in ipairs(list or {}) do p.readyAt = GetGameTimer() + p.left * 1000 plants[p.id] = p end
    for id, obj in pairs(props) do
        if not plants[id] then if DoesEntityExist(obj) then DeleteObject(obj) end props[id] = nil end
    end
end)
RegisterNetEvent('consta:houseEnter', function() SetTimeout(1500, function() TriggerServerEvent('consta:requestPlants') end) end)
RegisterNetEvent('consta:houseLeave', function() SetTimeout(1500, function() TriggerServerEvent('consta:requestPlants') end) end)

RegisterNetEvent('consta:plantHere', function()
    local ped = PlayerPedId()
    TaskStartScenarioInPlace(ped, 'WORLD_HUMAN_GARDENER_PLANT', 0, true)
    Wait(5000)
    ClearPedTasks(ped)
    TriggerServerEvent('consta:plant')
end)

local function propFor(p)
    local ready = GetGameTimer() >= p.readyAt
    local m = GetHashKey(ready and 'prop_weed_01' or 'prop_weed_02')
    RequestModel(m)
    local t = GetGameTimer()
    while not HasModelLoaded(m) and GetGameTimer() - t < 1500 do Wait(0) end
    if not HasModelLoaded(m) then return nil end
    local o = CreateObject(m, p.x, p.y, p.z, false, false, false)
    FreezeEntityPosition(o, true)
    SetEntityCollision(o, false, false)
    SetModelAsNoLongerNeeded(m)
    return o, ready
end

local readyShown = {}
CreateThread(function()
    while true do
        local sleep = 700
        if LoggedIn and Data then
            local ped = PlayerPedId()
            local pos = GetEntityCoords(ped)
            local myAcc = Data.account
            local f = LocalPlayer.state.csFaction
            local cop = f and LocalPlayer.state.csFDuty
            -- plante
            for id, p in pairs(plants) do
                local c = vector3(p.x, p.y, p.z)
                local d = #(pos - c)
                if d < 60.0 then
                    local ready = GetGameTimer() >= p.readyAt
                    if not props[id] or (ready and not readyShown[id]) then
                        if props[id] and DoesEntityExist(props[id]) then DeleteObject(props[id]) end
                        props[id] = propFor(p)
                        readyShown[id] = ready
                    end
                    if d < 2.0 and not MenuOpen then
                        sleep = 0
                        local mine = p.owner == myAcc
                        if cop then
                            HelpText('~INPUT_CONTEXT~ Distruge planta')
                            if IsControlJustReleased(0, 38) then TriggerServerEvent('consta:plantAct', id, 'destroy') end
                        elseif ready then
                            HelpText(mine and '~INPUT_CONTEXT~ Recolteaza' or ('~INPUT_CONTEXT~ Fura recolta lui ' .. tostring(p.ownerName)))
                            if IsControlJustReleased(0, 38) then
                                TaskStartScenarioInPlace(ped, 'WORLD_HUMAN_GARDENER_PLANT', 0, true)
                                Wait(4000) ClearPedTasks(ped)
                                TriggerServerEvent('consta:plantAct', id, 'harvest')
                            end
                        else
                            local left = math.ceil((p.readyAt - GetGameTimer()) / 60000)
                            HelpText(('%s · gata in %d min'):format(mine and 'Planta ta' or ('Planta lui ' .. tostring(p.ownerName)), left))
                        end
                    end
                elseif props[id] then
                    if DoesEntityExist(props[id]) then DeleteObject(props[id]) end
                    props[id] = nil
                    readyShown[id] = nil
                end
            end
            -- laboratoare ascunse (vizibile doar de aproape)
            for _, l in ipairs(D.labs) do
                local d = #(pos - l.coords)
                if d < 12.0 then
                    sleep = 0
                    DrawMarker(1, l.coords.x, l.coords.y, l.coords.z - 1.0, 0, 0, 0, 0, 0, 0, 1.1, 1.1, 0.3, 120, 220, 120, 110, false, false, 2, false, nil, nil, false)
                    if d < 1.5 and not MenuOpen then
                        local need = {}
                        for item, n in pairs(l.needs) do need[#need + 1] = n .. ' ' .. Config.Items[item].label end
                        HelpText('~INPUT_CONTEXT~ ' .. l.label .. ' (' .. table.concat(need, ' + ') .. ')')
                        if IsControlJustReleased(0, 38) then TriggerServerEvent('consta:labStart', l.kind) end
                    end
                end
            end
            -- dealerul
            local dc = D.dealer.coords
            local dd = #(pos - vector3(dc.x, dc.y, dc.z))
            if dd < 80.0 and not dealerPed then
                local m = GetHashKey(D.dealer.model)
                RequestModel(m)
                local t = GetGameTimer()
                while not HasModelLoaded(m) and GetGameTimer() - t < 2000 do Wait(0) end
                if HasModelLoaded(m) then
                    dealerPed = CreatePed(4, m, dc.x, dc.y, dc.z - 1.0, dc.w, false, false)
                    SetEntityInvincible(dealerPed, true) FreezeEntityPosition(dealerPed, true) SetBlockingOfNonTemporaryEvents(dealerPed, true)
                    TaskStartScenarioInPlace(dealerPed, 'WORLD_HUMAN_SMOKING', 0, true)
                    SetModelAsNoLongerNeeded(m)
                end
            elseif dd > 100.0 and dealerPed then
                DeleteEntity(dealerPed) dealerPed = nil
            end
            if dd < 2.0 and not MenuOpen then
                sleep = 0
                HelpText('~INPUT_CONTEXT~ Vorbeste cu dealerul')
                if IsControlJustReleased(0, 38) then TriggerServerEvent('consta:dealerOpen') end
            end
        end
        Wait(sleep)
    end
end)

RegisterNetEvent('consta:labWork', function(label, secs)
    local ped = PlayerPedId()
    TaskStartScenarioInPlace(ped, 'PROP_HUMAN_PARKING_METER', 0, true)
    Nui('craftProgress', { label = label, seconds = secs, times = 1 })
    SetTimeout(secs * 1000, function() ClearPedTasks(PlayerPedId()) Nui('craftDone', {}) end)
end)

RegisterNetEvent('consta:dealerMenu', function(d) Nui('pawn', d) OpenFocus() end)
RegisterNetEvent('consta:dealerBought', function() TriggerServerEvent('consta:dealerOpen') end)
RegisterNUICallback('dealerBuy', function(d, cb) TriggerServerEvent('consta:dealerBuy', d.id, d.count) cb('ok') end)

-- ---------------- vanzarea la NPC-i (Alt pe ei) ----------------
local prevNpc = NpcOptions
function NpcOptions(npc, items)
    if prevNpc then prevNpc(npc, items) end
    if IsEntityDead(npc) or not Data then return end
    if not zoneAt(GetEntityCoords(PlayerPedId())) then return end
    for _, item in ipairs({ 'iarba', 'pastile', 'cocaina' }) do
        if (Data.inv[item] or 0) > 0 then items[#items + 1] = { id = 'sell:' .. item, label = 'Vinde ' .. Config.Items[item].label, icon = 'money' } end
    end
end

local lastBuyer = nil
for _, item in ipairs({ 'iarba', 'pastile', 'cocaina' }) do
    IxActions['sell:' .. item] = function()
        local npc = IxTarget().ent
        if not DoesEntityExist(npc) then return end
        lastBuyer = npc
        TaskTurnPedToFaceEntity(npc, PlayerPedId(), 1500)
        Wait(800)
        if not NetworkGetEntityIsNetworked(npc) then NetworkRegisterEntityAsNetworked(npc) end
        TriggerServerEvent('consta:drugSell', NetworkGetNetworkIdFromEntity(npc), item)
    end
end

RegisterNetEvent('consta:drugResult', function(r)
    local npc = lastBuyer
    local ped = PlayerPedId()
    if r.result == 'sold' then
        RequestAnimDict('mp_common')
        local t = GetGameTimer()
        while not HasAnimDictLoaded('mp_common') and GetGameTimer() - t < 1000 do Wait(0) end
        TaskPlayAnim(ped, 'mp_common', 'givetake1_a', 8.0, -8.0, 2000, 49, 0, false, false, false)
        if npc and DoesEntityExist(npc) then TaskPlayAnim(npc, 'mp_common', 'givetake1_b', 8.0, -8.0, 2000, 49, 0, false, false, false) end
        ClientNotify(('Vandut cu %s%s bani murdari · %s (cerere %d%%)'):format(FormatMoney(r.price), Config.Currency, r.zone, r.demand), 'gold')
    elseif r.result == 'refuse' then
        ClientNotify(r.snitch and 'Nu vrea si scoate telefonul! Pleaca de aici.' or 'Nu e interesat.', 'error')
        if npc and DoesEntityExist(npc) then TaskWanderStandard(npc, 10.0, 10) end
        if r.snitch and ReportCrime then ReportCrime('drugs', npc) end
    elseif r.result == 'undercover' then
        ClientNotify('Era un detectiv sub acoperire! Fugi!', 'error')
        SetPlayerWantedLevel(PlayerId(), 3, false)
        SetPlayerWantedLevelNow(PlayerId(), false)
        PlaySoundFrontend(-1, 'Lose_1st', 'GTAO_FM_Events_Soundset', true)
    end
end)

AddEventHandler('onResourceStop', function(res)
    if res ~= GetCurrentResourceName() then return end
    for _, o in pairs(props) do if DoesEntityExist(o) then DeleteObject(o) end end
    if dealerPed then DeleteEntity(dealerPed) end
end)
