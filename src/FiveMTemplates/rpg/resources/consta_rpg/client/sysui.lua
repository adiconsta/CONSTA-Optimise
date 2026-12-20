-- ============================================================
--  0.21.0: ferestrele generice (formular + lista cu actiuni) din html/systems.js
-- ============================================================
local Cb = {}   -- [id] = { form = fn(values), list = fn(item, action), close = fn() }

--- deschide un formular; onSubmit(values) primeste valorile campurilor
function OpenForm(def, onSubmit, onClose)
    Cb[def.id] = { form = onSubmit, close = onClose }
    Nui('sysForm', def)
    OpenFocus()
end

--- deschide o lista; onAction(itemId, actionId). Lista ramane deschisa (o reimprospatezi cu acelasi id).
function OpenList(def, onAction, onClose)
    Cb[def.id] = { list = onAction, close = onClose }
    Nui('sysList', def)
    OpenFocus()
end

function CloseSys()
    Nui('sysClose', true)
    CloseFocus()
end

RegisterNUICallback('sysForm', function(d, cb)
    cb('ok')
    CloseFocus()
    local c = Cb[d.id]
    if c and c.form then c.form(d.values or {}) end
end)

RegisterNUICallback('sysList', function(d, cb)
    cb('ok')
    local c = Cb[d.id]
    if c and c.list then c.list(d.item, d.action) end
end)

RegisterNUICallback('sysClose', function(_, cb)
    cb('ok')
    CloseFocus()
    for id, c in pairs(Cb) do if c.close then c.close() end Cb[id] = nil end
end)

--- text 3D mic deasupra unui punct din lume
function Text3D(x, y, z, text, scale)
    local on, sx, sy = World3dToScreen2d(x, y, z)
    if not on then return end
    SetTextScale(0.0, scale or 0.32)
    SetTextFont(4)
    SetTextProportional(true)
    SetTextColour(255, 255, 255, 235)
    SetTextOutline()
    SetTextCentre(true)
    BeginTextCommandDisplayText('STRING')
    AddTextComponentSubstringPlayerName(text)
    EndTextCommandDisplayText(sx, sy)
end
