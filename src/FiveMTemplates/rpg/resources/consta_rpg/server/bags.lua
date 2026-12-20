-- ============================================================
--  0.21.0: rucsaci (idee din keep-bags): rucsacul purtat da kg in plus
-- ============================================================
function EquipBag(src, item)
    local p = Players[src]
    local b = Config.Bags[item]
    if not p or not b or (p.data.inv[item] or 0) < 1 then return end
    local old = p.data.bag
    if old == item then return Notify(src, 'Porti deja rucsacul asta.', 'info') end
    -- dupa schimb: itemul nou iese din inventar, cel vechi intra inapoi
    local after = InvWeight(p.data) - (Config.Items[item].weight or 0) + (old and Config.Items[old] and Config.Items[old].weight or 0)
    if after > Config.MaxWeight + b.kg + 0.001 then return Notify(src, 'Nu incap toate in rucsacul asta. Goleste intai din inventar.', 'error') end
    p.data.inv[item] = p.data.inv[item] - 1
    if p.data.inv[item] <= 0 then p.data.inv[item] = nil end
    if old and Config.Items[old] then p.data.inv[old] = (p.data.inv[old] or 0) + 1 end
    p.data.bag = item
    SavePlayer(src)
    SendData(src)
    TriggerClientEvent('consta:bagWear', src)
    Notify(src, ('Ai pus %s: +%d kg in inventar.'):format(Config.Items[item].label, b.kg), 'success')
end

RegisterNetEvent('consta:bagOff', function()
    local src = source
    local p = Players[src]
    if not p or not p.data.bag then return end
    local item = p.data.bag
    local w = Config.Items[item] and Config.Items[item].weight or 0
    if InvWeight(p.data) + w > Config.MaxWeight + 0.001 then
        return Notify(src, ('Fara rucsac ai maxim %s kg. Scoate intai din inventar ce e in plus.'):format(Config.MaxWeight), 'error')
    end
    p.data.bag = nil
    p.data.inv[item] = (p.data.inv[item] or 0) + 1
    SavePlayer(src)
    SendData(src)
    TriggerClientEvent('consta:bagWear', src)
end)
