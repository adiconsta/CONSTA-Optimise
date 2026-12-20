-- ============================================================
--  0.9.0: timp petrecut pe server + setarile jucatorului (meniul M)
-- ============================================================
CreateThread(function()
    while true do
        Wait(60000)
        local today = os.date('%Y-%m-%d')
        for _, p in pairs(Players) do
            local d = p.data
            d.playtime = (d.playtime or 0) + 60
            if not d.playDay or d.playDay.date ~= today then d.playDay = { date = today, secs = 0 } end
            d.playDay.secs = d.playDay.secs + 60
        end
    end
end)

AddEventHandler('consta:playerReady', function(src)
    local p = Players[src]
    if p and not p.joinedAt then p.joinedAt = os.time() end
end)

local HUD_BLOCKS = { brand = true, status = true, bottom = true, speedo = true, keys = true, event = true, notes = true }
local ALLOWED = { speedoStyle = 'style', hudPos = 'pos', hudScale = 'num', speedoScale = 'num', chatSize = 'num', showTags = 'bool', sounds = 'bool', showKeys = 'bool', showCompass = 'bool', showMinimap = 'bool', streamer = 'bool' }
RegisterNetEvent('consta:saveSettings', function(s)
    local src = source
    local p = Players[src]
    if not p or type(s) ~= 'table' then return end
    local out = {}
    for k, kind in pairs(ALLOWED) do
        local v = s[k]
        if kind == 'num' and tonumber(v) then out[k] = math.max(0.6, math.min(1.6, tonumber(v)))
        elseif kind == 'bool' and type(v) == 'boolean' then out[k] = v
        elseif kind == 'style' and (v == 'arc' or v == 'digital' or v == 'minimal') then out[k] = v
        elseif kind == 'pos' and type(v) == 'table' then
            local pos = {}
            for id, xy in pairs(v) do
                if HUD_BLOCKS[id] and type(xy) == 'table' and tonumber(xy.x) and tonumber(xy.y) then
                    pos[id] = { x = math.max(-95, math.min(95, math.floor(tonumber(xy.x) * 10 + 0.5) / 10)), y = math.max(-95, math.min(95, math.floor(tonumber(xy.y) * 10 + 0.5) / 10)) }
                end
            end
            out[k] = pos
        end
    end
    p.data.settings = out
    SavePlayer(src)
    SendData(src)
end)
