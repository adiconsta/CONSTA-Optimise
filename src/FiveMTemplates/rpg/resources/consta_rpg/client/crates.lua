-- ============================================================
--  0.14.0: cutiile speciale: meniul (Y › Cutii) si rola animata
-- ============================================================
RegisterNetEvent('consta:crates', function(d)
    Nui('crates', d)
end)
RegisterNetEvent('consta:crateRoll', function(d)
    OpenHub('crates')
    Wait(150)
    Nui('crateRoll', d)
end)
RegisterNUICallback('crateAct', function(d, cb)
    cb('ok')
    if d.act == 'open' then TriggerServerEvent('consta:crateOpen', tostring(d.id or ''))
    elseif d.act == 'buy' then TriggerServerEvent('consta:crateBuy', tostring(d.id or ''), tonumber(d.n) or 1) end
end)
RegisterNUICallback('crateTick', function(d, cb)
    PlaySoundFrontend(-1, d.win and 'PURCHASE' or 'NAV_LEFT_RIGHT', 'HUD_FRONTEND_DEFAULT_SOUNDSET', true)
    cb('ok')
end)
RegisterNUICallback('extraClose', function(_, cb) CloseFocus() cb('ok') end)

-- paginile din M cer datele cand le deschizi
RegisterNUICallback('extraLoad', function(d, cb)
    cb('ok')
    if d.what == 'crates' then TriggerServerEvent('consta:cratesOpen')
    elseif d.what == 'business' then TriggerServerEvent('consta:bizOpen')
    elseif d.what == 'crew' then TriggerServerEvent('consta:crewOpen') end
end)
RegisterCommand('cutii', function() OpenHub('crates') end, false)
RegisterCommand('afaceri', function() OpenHub('business') end, false)
RegisterCommand('echipa', function() OpenHub('crew') end, false)
