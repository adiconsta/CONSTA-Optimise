-- ============================================================
--  0.14.0: cutiile speciale: meniul (Y › Cutii) si rola animata
-- ============================================================
RegisterNetEvent('consta:crates', function(d)
    Nui('crates', d)
end)
RegisterNetEvent('consta:crateRoll', function(d)
    if not MenuOpen then OpenFocus() end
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

-- dalele din meniul Y
SELF_ACTIONS = SELF_ACTIONS or {}
CreateThread(function()
    Wait(500)
    SELF_ACTIONS.crates = function() OpenFocus() Nui('cratesOpen', {}) TriggerServerEvent('consta:cratesOpen') end
    SELF_ACTIONS.business = function() TriggerServerEvent('consta:bizOpen') end
    SELF_ACTIONS.crew = function() TriggerServerEvent('consta:crewOpen') end
end)
RegisterCommand('cutii', function() SELF_ACTIONS.crates() end, false)
RegisterCommand('afaceri', function() SELF_ACTIONS.business() end, false)
RegisterCommand('echipa', function() SELF_ACTIONS.crew() end, false)
