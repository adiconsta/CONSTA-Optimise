-- ============================================================
--  0.21.0: rucsacul purtat se vede pe personaj (componenta 5)
-- ============================================================
local wearing = false

function ApplyBagCloth()
    local ped = PlayerPedId()
    local b = Data and Data.bag and Config.Bags[Data.bag]
    if b then
        local g = GetEntityModel(ped) == GetHashKey('mp_f_freemode_01') and 'f' or 'm'
        local c = b.cloth[g]
        if c and (GetPedDrawableVariation(ped, 5) ~= c[1] or GetPedTextureVariation(ped, 5) ~= c[2]) then SetPedComponentVariation(ped, 5, c[1], c[2], 0) end
        wearing = true
    elseif wearing then
        wearing = false
        local lb = Data and Data.look and Data.look.bag or -1
        SetPedComponentVariation(ped, 5, math.max(0, lb), 0, 0)
    end
end

RegisterNetEvent('consta:bagWear', function()
    SetTimeout(250, function()
        ApplyBagCloth()
        if ClothState and IsNuiFocused() then Nui('invClothes', ClothState()) end
    end)
end)
AddEventHandler('consta:lookApplied', function() SetTimeout(800, ApplyBagCloth) end)

-- dupa respawn / schimbare de model, rucsacul se pune din nou
CreateThread(function()
    while true do
        Wait(3000)
        if LoggedIn and Data and (Data.bag or wearing) then ApplyBagCloth() end
    end
end)
