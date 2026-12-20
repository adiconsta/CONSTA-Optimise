-- ============================================================
--  0.14.0: vocea (pma-voice): indicator in HUD (vorbesti / raza / statie) si microfon deasupra
--  capului celor care vorbesc langa tine. Daca pma-voice nu ruleaza, indicatorul nu apare.
-- ============================================================
local MODES = { Whisper = 'Soapta', Normal = 'Normal', Shouting = 'Strigat', Custom = 'Special' }

local function voiceOn() return GetResourceState('pma-voice') == 'started' end

CreateThread(function()
    local last = ''
    while true do
        local sleep = 150
        if LoggedIn and voiceOn() then
            local prox = LocalPlayer.state.proximity or {}
            local radio = LocalPlayer.state.radioChannel or 0
            local talking = NetworkIsPlayerTalking(PlayerId())
            local d = { on = true, talking = talking, mode = MODES[prox.mode or 'Normal'] or 'Normal', level = prox.index or 2, radio = radio, radioTalking = LocalPlayer.state.radioActive == true }
            local key = json.encode(d)
            if key ~= last then last = key Nui('voice', d) end
        elseif last ~= 'off' then
            last = 'off'
            Nui('voice', { on = false })
        else sleep = 1000 end
        Wait(sleep)
    end
end)

-- microfon deasupra capului celor care vorbesc (pana la 20 m)
CreateThread(function()
    RequestStreamedTextureDict('mpleaderboard', false)
    while true do
        local sleep = 500
        if LoggedIn and voiceOn() then
            local myPos = GetEntityCoords(PlayerPedId())
            for _, p in ipairs(GetActivePlayers()) do
                if p ~= PlayerId() and NetworkIsPlayerTalking(p) then
                    local ped = GetPlayerPed(p)
                    if ped ~= 0 and IsEntityVisible(ped) then
                        local pos = GetPedBoneCoords(ped, 31086, 0.0, 0.0, 0.0)
                        local dist = #(pos - myPos)
                        if dist < 20.0 then
                            sleep = 0
                            local ok, x, y = World3dToScreen2d(pos.x, pos.y, pos.z + 0.3)
                            if ok then
                                local s = math.max(0.6, 1.0 - dist / 30.0)
                                DrawSprite('mpleaderboard', 'leaderboard_audio_3', x, y, 0.018 * s, 0.032 * s, 0.0, 61, 214, 245, 230)
                            end
                        end
                    end
                end
            end
        end
        Wait(sleep)
    end
end)
