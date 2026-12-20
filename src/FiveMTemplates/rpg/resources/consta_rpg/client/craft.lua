-- ============================================================
--  0.7.0: ateliere de crafting + tag-ul de clan deasupra capului + pagina Clan
-- ============================================================
local benchBlips = {}
local crafting = nil

local function buildBlips()
    for _, b in ipairs(benchBlips) do RemoveBlip(b) end
    benchBlips = {}
    for _, b in ipairs(Config.CraftBenches) do
        local bl = AddBlipForCoord(b.coords.x, b.coords.y, b.coords.z)
        SetBlipSprite(bl, 566) SetBlipColour(bl, 47) SetBlipScale(bl, 0.8) SetBlipAsShortRange(bl, true)
        BeginTextCommandSetBlipName('STRING') AddTextComponentSubstringPlayerName('Atelier de crafting') EndTextCommandSetBlipName(bl)
        benchBlips[#benchBlips + 1] = bl
    end
end
CreateThread(buildBlips)
AddEventHandler('consta:configChanged', buildBlips)

CreateThread(function()
    while true do
        local sleep = 800
        if Data and LoggedIn and not MenuOpen then
            local pos = GetEntityCoords(PlayerPedId())
            for _, b in ipairs(Config.CraftBenches) do
                local d = #(pos - b.coords)
                if d < 20.0 then
                    sleep = 0
                    DrawMarker(1, b.coords.x, b.coords.y, b.coords.z - 1.0, 0, 0, 0, 0, 0, 0, 1.2, 1.2, 0.35, 255, 160, 60, 130, false, false, 2, false, nil, nil, false)
                    if d < 1.6 then
                        HelpText(crafting and ('Lucrezi: ' .. crafting.label .. ' · ~INPUT_CONTEXT~ atelier') or ('~INPUT_CONTEXT~ ' .. b.name))
                        if IsControlJustReleased(0, 38) then TriggerServerEvent('consta:craftOpen') end
                    end
                end
            end
        end
        Wait(sleep)
    end
end)

RegisterNetEvent('consta:craftMenu', function(d)
    Nui('craft', d)
    OpenFocus()
end)
RegisterNUICallback('craftStart', function(d, cb) TriggerServerEvent('consta:craftStart', d.id, d.times) cb('ok') end)

RegisterNetEvent('consta:craftProgress', function(d)
    crafting = { label = d.label, untilAt = GetGameTimer() + d.seconds * 1000 }
    Nui('craftProgress', d)
    CreateThread(function()
        local ped = PlayerPedId()
        TaskStartScenarioInPlace(ped, 'PROP_HUMAN_BUM_BIN', 0, true)
        while crafting and GetGameTimer() < crafting.untilAt do Wait(200) end
        ClearPedTasks(PlayerPedId())
    end)
end)
RegisterNetEvent('consta:craftDone', function(d)
    crafting = nil
    Nui('craftDone', d)
    PlaySoundFrontend(-1, 'PICK_UP', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
    ClientNotify(('Gata: %s%s'):format(d.times > 1 and (d.times .. 'x ') or '', d.label), 'success')
end)

-- ---------------- clan: tag deasupra capului ----------------
local function hexRgb(h)
    h = tostring(h or '#3DD6F5'):gsub('#', '')
    return tonumber(h:sub(1, 2), 16) or 61, tonumber(h:sub(3, 4), 16) or 214, tonumber(h:sub(5, 6), 16) or 245
end
CreateThread(function()
    while true do
        local sleep = 500
        if LoggedIn and (not Settings or Settings.showTags ~= false) then
            local me = PlayerPedId()
            local pos = GetEntityCoords(me)
            for _, pl in ipairs(GetActivePlayers()) do
                local ped = GetPlayerPed(pl)
                if ped ~= me then
                    local tag = Player(GetPlayerServerId(pl)).state.csClanTag
                    if tag then
                        local c = GetEntityCoords(ped)
                        if #(pos - c) < 25.0 and HasEntityClearLosToEntity(me, ped, 17) then
                            sleep = 0
                            local on, sx, sy = World3dToScreen2d(c.x, c.y, c.z + 1.15)
                            if on then
                                local r, g, b = hexRgb(Player(GetPlayerServerId(pl)).state.csClanColor)
                                SetTextScale(0.0, 0.32) SetTextFont(4) SetTextCentre(true) SetTextOutline()
                                SetTextColour(r, g, b, 230)
                                BeginTextCommandDisplayText('STRING') AddTextComponentSubstringPlayerName('[' .. tag .. ']') EndTextCommandDisplayText(sx, sy)
                            end
                        end
                    end
                end
            end
        end
        Wait(sleep)
    end
end)

-- ---------------- clan: pagina din meniul M ----------------
RegisterNUICallback('clanInfo', function(_, cb) TriggerServerEvent('consta:clanInfo') cb('ok') end)
RegisterNUICallback('clanCreate', function(d, cb) TriggerServerEvent('consta:clanCreate', d.name, d.tag, d.color) cb('ok') end)
RegisterNUICallback('clanInvite', function(d, cb) TriggerServerEvent('consta:clanInvite', d.target) cb('ok') end)
RegisterNUICallback('clanAccept', function(d, cb) TriggerServerEvent('consta:clanAccept', d.yes) cb('ok') end)
RegisterNUICallback('clanAction', function(d, cb) TriggerServerEvent('consta:clanAction', d.act, d.key, d.value) cb('ok') end)
RegisterNetEvent('consta:clanData', function(d) Nui('clanData', d) end)
RegisterNetEvent('consta:clanInvited', function(d)
    PlaySoundFrontend(-1, 'Event_Message_Purple', 'GTAO_FM_Events_Soundset', true)
    ClientNotify(('%s te invita in clanul [%s] %s. Deschide meniul M › Clan ca sa accepti (2 minute).'):format(d.from, d.tag, d.clan), 'gold')
end)
