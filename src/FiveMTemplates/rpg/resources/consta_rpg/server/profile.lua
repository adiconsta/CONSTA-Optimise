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

local ALLOWED = { hudScale = 'num', speedoScale = 'num', chatSize = 'num', showTags = 'bool', sounds = 'bool', showKeys = 'bool', showCompass = 'bool', showMinimap = 'bool', streamer = 'bool' }
RegisterNetEvent('consta:saveSettings', function(s)
    local src = source
    local p = Players[src]
    if not p or type(s) ~= 'table' then return end
    local out = {}
    for k, kind in pairs(ALLOWED) do
        local v = s[k]
        if kind == 'num' and tonumber(v) then out[k] = math.max(0.6, math.min(1.6, tonumber(v)))
        elseif kind == 'bool' and type(v) == 'boolean' then out[k] = v end
    end
    p.data.settings = out
    SavePlayer(src)
    SendData(src)
end)
