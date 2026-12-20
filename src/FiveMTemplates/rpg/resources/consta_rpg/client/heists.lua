-- ============================================================
--  0.13.0: jafuri mari pe client: magazine, banci Fleeca, spalatoria de bani
-- ============================================================
local bankOpen = {}
local busy = false

local function hasGun() local ped = PlayerPedId() return IsPedArmed(ped, 4) end

local function hold(label, secs, center, maxDist, scenario)
    local ped = PlayerPedId()
    if scenario then TaskStartScenarioInPlace(ped, scenario, 0, true) end
    Nui('craftProgress', { label = label, seconds = secs, times = 1 })
    local t0 = GetGameTimer()
    local ok = true
    while GetGameTimer() - t0 < secs * 1000 do
        if IsEntityDead(ped) or #(GetEntityCoords(ped) - center) > maxDist then ok = false break end
        Wait(200)
    end
    ClearPedTasks(ped)
    Nui('craftDone', {})
    return ok
end

RegisterNetEvent('consta:storeRobStart', function(secs, soloStars)
    busy = true
    local c = GetEntityCoords(PlayerPedId())
    ClientNotify('Alarma a pornit! Tine pozitia langa casa de marcat.', 'error')
    SetPlayerWantedLevel(PlayerId(), math.max(soloStars or 2, GetPlayerWantedLevel(PlayerId())), false)
    SetPlayerWantedLevelNow(PlayerId(), false)
    if hold('Golesti casa de marcat', secs, c, 6.0, 'PROP_HUMAN_PARKING_METER') then TriggerServerEvent('consta:storeRobDone')
    else TriggerServerEvent('consta:robCancel') ClientNotify('Ai plecat: jaful a esuat.', 'error') end
    busy = false
end)

RegisterNetEvent('consta:bankHackStart', function(i, opt)
    opt = opt or {}
    busy = true
    local ped = PlayerPedId()
    TaskStartScenarioInPlace(ped, 'WORLD_HUMAN_STAND_MOBILE', 0, true)
    -- cu hackerul in echipa: minijoc mai usor si inca o incercare
    local ok = SkillCheck and SkillCheck(opt.hacker and 4 or 5, opt.hacker and 1.15 or 1.45) or false
    if not ok and opt.hacker and SkillCheck then
        ClientNotify('Hackerul: "Stai, mai incerc o data!"', 'info')
        ok = SkillCheck(4, 1.0)
    end
    ClearPedTasks(ped)
    TriggerServerEvent('consta:bankHackResult', ok)
    SetPlayerWantedLevel(PlayerId(), opt.solo or 3, false)
    SetPlayerWantedLevelNow(PlayerId(), false)
    busy = false
end)

local function vaultDoor(i, open)
    local b = Config.Fleeca[i]
    if not b then return end
    local obj = GetClosestObjectOfType(b.vault.x, b.vault.y, b.vault.z, 8.0, GetHashKey('v_ilev_gb_vauldr'), false, false, false)
    if obj ~= 0 then
        FreezeEntityPosition(obj, true)
        local h = GetEntityHeading(obj)
        SetEntityHeading(obj, open and h - 110.0 or h + 110.0)
    end
end
RegisterNetEvent('consta:bankOpen', function(i, open)
    bankOpen[i] = open or nil
    vaultDoor(i, open)
end)

RegisterNetEvent('consta:bankBoxStart', function(secs)
    busy = true
    local c = GetEntityCoords(PlayerPedId())
    if hold('Spargi o cutie de valori', secs, c, 4.0, 'WORLD_HUMAN_WELDING') then TriggerServerEvent('consta:bankBoxDone')
    else TriggerServerEvent('consta:robCancel') end
    busy = false
end)

RegisterNetEvent('consta:launderStart', function(secs, amount)
    busy = true
    local c = GetEntityCoords(PlayerPedId())
    if hold('Speli ' .. FormatMoney(amount) .. Config.Currency, secs, c, 5.0, 'PROP_HUMAN_PARKING_METER') then TriggerServerEvent('consta:launderDone')
    else TriggerServerEvent('consta:launderDone') end
    busy = false
end)

CreateThread(function()
    local lb = AddBlipForCoord(Config.Laundry.coords.x, Config.Laundry.coords.y, Config.Laundry.coords.z)
    SetBlipSprite(lb, 500) SetBlipColour(lb, 2) SetBlipScale(lb, 0.7) SetBlipAsShortRange(lb, true)
    BeginTextCommandSetBlipName('STRING') AddTextComponentSubstringPlayerName('Spalatorie') EndTextCommandSetBlipName(lb)
    while true do
        local sleep = 800
        if LoggedIn and not MenuOpen and not busy and not InArena and not InRaid then
            local pos = GetEntityCoords(PlayerPedId())
            for i, st in ipairs(Config.Stores) do
                local d = #(pos - st.coords)
                if d < 1.6 then
                    sleep = 0
                    if hasGun() then
                        HelpText('~INPUT_CONTEXT~ Jefuieste casa de marcat (' .. st.name .. ')')
                        if IsControlJustReleased(0, 38) then TriggerServerEvent('consta:storeRob', i) end
                    end
                elseif d < 10.0 then sleep = math.min(sleep, 200) end
            end
            for i, b in ipairs(Config.Fleeca) do
                local d = #(pos - b.vault)
                if d < 15.0 then
                    sleep = 0
                    if bankOpen[i] then
                        DrawMarker(1, b.vault.x, b.vault.y, b.vault.z - 1.0, 0, 0, 0, 0, 0, 0, 1.3, 1.3, 0.3, 255, 194, 75, 150, false, false, 2, false, nil, nil, false)
                        if d < 2.0 then
                            HelpText('~INPUT_CONTEXT~ Goleste o cutie de valori')
                            if IsControlJustReleased(0, 38) then TriggerServerEvent('consta:bankBox', i) end
                        end
                    elseif d < 1.6 and Data and (Data.inv.hack or 0) > 0 then
                        HelpText('~INPUT_CONTEXT~ Sparge seiful cu dispozitivul de hack')
                        if IsControlJustReleased(0, 38) then TriggerServerEvent('consta:bankHack', i) end
                    end
                end
            end
            local L = Config.Laundry.coords
            local dl = #(pos - L)
            if dl < 15.0 then
                sleep = 0
                DrawMarker(1, L.x, L.y, L.z - 1.0, 0, 0, 0, 0, 0, 0, 1.2, 1.2, 0.3, 94, 227, 142, 130, false, false, 2, false, nil, nil, false)
                if dl < 1.6 then
                    HelpText(('~INPUT_CONTEXT~ Spala banii murdari (pierzi %d%%)'):format(math.floor(Config.Laundry.cut * 100)))
                    if IsControlJustReleased(0, 38) then TriggerServerEvent('consta:launder') end
                end
            end
        end
        Wait(sleep)
    end
end)
