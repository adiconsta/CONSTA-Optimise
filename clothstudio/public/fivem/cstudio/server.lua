-- CONSTA Cloth Studio: serverul întreabă aplicația ce haine sunt în probă și le trimite jucătorilor.
local base = GetConvar('cstudio_url', 'http://127.0.0.1:30125')
local layout, current, versions = nil, nil, nil

CreateThread(function()
  while true do
    PerformHttpRequest(base .. '/state', function(code, body)
      if code ~= 200 or not body then return end
      local ok, s = pcall(json.decode, body)
      if ok and s and s.layout then
        local v = 0
        for _, p in ipairs(s.pieces or {}) do v = v + (p.v or 0) end
        if s.layout ~= layout then
          layout = s.layout
          current = s
          versions = v
          TriggerClientEvent('cstudio:state', -1, s)
        elseif v ~= versions then
          versions = v
          current = s
          TriggerClientEvent('cstudio:tick', -1)
        end
      end
    end, 'GET', '', {})
    Wait(1000)
  end
end)

RegisterNetEvent('cstudio:report', function(lines)
  PerformHttpRequest(base .. '/report', function() end, 'POST', json.encode({ lines = lines }), { ['Content-Type'] = 'application/json' })
end)

RegisterNetEvent('cstudio:hello', function()
  local src = source
  if current then TriggerClientEvent('cstudio:state', src, current) end
end)
