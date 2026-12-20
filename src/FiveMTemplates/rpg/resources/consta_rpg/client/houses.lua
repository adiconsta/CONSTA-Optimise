-- ============================================================
--  0.6.0: case pe client (blip-uri, usa, interior, dulap, pat, sonerie)
-- ============================================================
local houseBlips = {}
local inHouse = nil       -- { id, mine, interior, owner }
function InHouseInfo() return inHouse end
local doorbell = nil      -- { visitor, name, until }

local function buildBlips()
    for _, b in ipairs(houseBlips) do RemoveBlip(b) end
    houseBlips = {}
    for _, h in ipairs(Config.Houses) do
        local mine = Data and Data.houses and Data.houses[h.id]
        local b = AddBlipForCoord(h.door.x, h.door.y, h.door.z)
        SetBlipSprite(b, mine and 40 or 374)
        SetBlipColour(b, mine and 2 or 0)
        SetBlipScale(b, mine and 0.9 or 0.6)
        SetBlipAsShortRange(b, not mine)
        BeginTextCommandSetBlipName('STRING')
        AddTextComponentSubstringPlayerName(mine and ('Casa ta: ' .. h.name) or ('De vanzare: ' .. h.name))
        EndTextCommandSetBlipName(b)
        houseBlips[#houseBlips + 1] = b
    end
end

local lastKey = ''
RegisterNetEvent('consta:data', function(d)
    local key = json.encode(d.houses or {})
    if key ~= lastKey then lastKey = key SetTimeout(200, buildBlips) end
end)
AddEventHandler('consta:configChanged', function() if Data then buildBlips() end end)

local function marker(c, r, g, b)
    DrawMarker(1, c.x, c.y, c.z - 1.0, 0, 0, 0, 0, 0, 0, 1.0, 1.0, 0.35, r or 61, g or 214, b or 245, 120, false, false, 2, false, nil, nil, false)
end

-- ---------------- card-ul casei (la usa) ----------------
RegisterNetEvent('consta:houseCard', function(d)
    Nui('houseCard', d)
    MenuOpen = true
    SetNuiFocus(true, true)
end)
RegisterNUICallback('houseAct', function(d, cb)
    MenuOpen = false
    SetNuiFocus(false, false)
    if d.act == 'enter' then TriggerServerEvent('consta:houseEnter', d.id)
    elseif d.act == 'buy' then TriggerServerEvent('consta:houseBuy', d.id)
    elseif d.act == 'sell' then TriggerServerEvent('consta:houseSell', d.id)
    elseif d.act == 'ring' then TriggerServerEvent('consta:houseRing', d.id, d.owner) end
    cb('ok')
end)

RegisterNetEvent('consta:houseBought', function(id)
    PlaySoundFrontend(-1, 'PROPERTY_PURCHASE', 'HUD_AWARDS', true)
    Nui('eventBanner', { title = 'Casa noua!', sub = 'Intra cu E la usa. Dulapul tine obiecte, iar patul te lasa sa apari aici cand intri pe server.', kind = 'drop' })
end)

local function tpTo(c)
    DoScreenFadeOut(350)
    Wait(400)
    local ped = PlayerPedId()
    RequestCollisionAtCoord(c.x, c.y, c.z)
    SetEntityCoords(ped, c.x, c.y, c.z, false, false, false, false)
    SetEntityHeading(ped, c.w or 0.0)
    local t = GetGameTimer()
    while not HasCollisionLoadedAroundEntity(ped) and GetGameTimer() - t < 2500 do Wait(0) end
    DoScreenFadeIn(500)
end

RegisterNetEvent('consta:houseEnter', function(d)
    inHouse = { id = d.id, mine = d.mine, interior = d.interior, owner = d.owner }
    tpTo(d.enter)
    ClientNotify(d.mine and ('Bine ai venit acasa! Dulapul si patul sunt marcate.') or ('Esti in vizita la ' .. (d.ownerName or 'un prieten') .. '.'), 'info')
end)

RegisterNetEvent('consta:houseLeave', function(c)
    inHouse = nil
    tpTo(c)
end)

-- ---------------- sonerie ----------------
RegisterNetEvent('consta:houseDoorbell', function(d)
    doorbell = { visitor = d.visitor, name = d.name, untilAt = GetGameTimer() + 25000 }
    DoorbellActive = true
    SetTimeout(25000, function() DoorbellActive = false end)
    PlaySoundFrontend(-1, 'DOOR_BUZZ', 'MP_PLAYER_APARTMENT', true)
    Nui('doorbell', { name = d.name, seconds = 25 })
end)
local function answer(yes)
    if not doorbell or GetGameTimer() > doorbell.untilAt then doorbell = nil return end
    TriggerServerEvent('consta:houseAnswer', doorbell.visitor, yes)
    doorbell = nil
    DoorbellActive = false
    Nui('doorbell', false)
end
RegisterCommand('cs_door_yes', function() answer(true) end, false)
RegisterCommand('cs_door_no', function() answer(false) end, false)
RegisterKeyMapping('cs_door_yes', 'CONSTA: deschizi usa (sonerie)', 'keyboard', 'Y')
RegisterKeyMapping('cs_door_no', 'CONSTA: nu deschizi usa (sonerie)', 'keyboard', 'N')

-- ---------------- bucla: usi + interior ----------------
CreateThread(function()
    while true do
        local sleep = 700
        if Data and LoggedIn and not MenuOpen then
            local ped = PlayerPedId()
            local pos = GetEntityCoords(ped)
            if inHouse then
                local it = Config.Interiors[inHouse.interior]
                if it then
                    sleep = 0
                    local spots = { { c = it.exit, text = '~INPUT_CONTEXT~ Iesi din casa', act = 'exit' } }
                    if inHouse.mine then
                        spots[#spots + 1] = { c = it.wardrobe, text = '~INPUT_CONTEXT~ Dulap (obiectele tale)', act = 'wardrobe' }
                        spots[#spots + 1] = { c = it.bed, text = '~INPUT_CONTEXT~ Apari aici cand intri pe server', act = 'bed' }
                    end
                    for _, s in ipairs(spots) do
                        local d = #(pos - s.c)
                        if d < 8.0 then marker(s.c, 255, 194, 75) end
                        if d < 1.4 then
                            HelpText(s.text)
                            if IsControlJustReleased(0, 38) then
                                if s.act == 'exit' then TriggerServerEvent('consta:houseExit')
                                elseif s.act == 'wardrobe' then TriggerServerEvent('consta:storageOpen', 'house', 0, inHouse.id)
                                elseif s.act == 'bed' then TriggerServerEvent('consta:houseSetSpawn') end
                            end
                        end
                    end
                end
            elseif not IsPedInAnyVehicle(ped, false) then
                for _, h in ipairs(Config.Houses) do
                    local c = vector3(h.door.x, h.door.y, h.door.z)
                    local d = #(pos - c)
                    if d < 25.0 then
                        sleep = 0
                        local mine = Data.houses and Data.houses[h.id]
                        if mine then marker(c, 94, 227, 142) else marker(c) end
                        if d < 1.5 then
                            HelpText(mine and ('~INPUT_CONTEXT~ ' .. h.name) or ('~INPUT_CONTEXT~ ' .. h.name .. ' · ' .. FormatMoney(h.price) .. Config.Currency))
                            if IsControlJustReleased(0, 38) then TriggerServerEvent('consta:houseInfo', h.id) end
                        end
                    end
                end
            end
        end
        Wait(sleep)
    end
end)

-- in casa nu folosesti armele si nu pornesti activitati
CreateThread(function()
    while true do
        if inHouse then
            DisablePlayerFiring(PlayerId(), true)
            DisableControlAction(0, 24, true) DisableControlAction(0, 25, true) DisableControlAction(0, 140, true)
            Wait(0)
        else
            Wait(500)
        end
    end
end)

function InHouse() return inHouse ~= nil end
