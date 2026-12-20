-- ============================================================
--  0.24.0: tastele serverului, intr-un singur loc
--  * Fiecare actiune are o tasta implicita (merge si din Setari GTA > Taste > FiveM).
--  * Din M > Taste o schimbi cu un click: merge pe loc, se salveaza pe calculatorul tau.
--    Tasta noua o citim direct de la tastatura (IsRawKeyDown, coduri Windows), cea veche nu mai porneste actiunea.
-- ============================================================
local ACTIONS = {
    -- id (comanda), nume, grup, tasta implicita (nume RegisterKeyMapping), hold = tii apasat (comenzi +/-), staff = doar staff
    { id = 'ck_menu',      label = 'Meniul principal',                         group = 'Meniuri', def = 'M' },
    { id = 'ck_inventory', label = 'Inventar',                                 group = 'Meniuri', def = 'I' },
    { id = 'ck_garage',    label = 'Garaj si tuner',                           group = 'Meniuri', def = 'K' },
    { id = 'ck_phone',     label = 'Telefon',                                  group = 'Meniuri', def = 'L' },
    { id = 'ck_self',      label = 'Meniul personajului (animatii, actiuni)',  group = 'Meniuri', def = 'Y' },
    { id = 'ck_players',   label = 'Lista de jucatori online',                 group = 'Meniuri', def = 'HOME' },
    { id = 'ck_chat',      label = 'Chat',                                     group = 'Meniuri', def = 'T' },
    { id = 'ck_cursor',    label = 'Arata / ascunde cursorul',                 group = 'Meniuri', def = 'Z' },
    { id = 'ck_radial',    label = 'Interactiune (tii apasat, click pe ce vrei)', group = 'Interactiune', def = 'LMENU', hold = true },
    { id = 'ck_emotestop', label = 'Opreste animatia',                         group = 'Interactiune', def = 'X' },
    { id = 'ck_door_yes',  label = 'Deschizi usa cand suna cineva',            group = 'Interactiune', def = 'Y' },
    { id = 'ck_door_no',   label = 'Nu deschizi usa',                          group = 'Interactiune', def = 'N' },
    { id = 'ck_hot1',      label = 'Bara rapida 1',                            group = 'Bara rapida', def = '1' },
    { id = 'ck_hot2',      label = 'Bara rapida 2',                            group = 'Bara rapida', def = '2' },
    { id = 'ck_hot3',      label = 'Bara rapida 3',                            group = 'Bara rapida', def = '3' },
    { id = 'ck_hot4',      label = 'Bara rapida 4',                            group = 'Bara rapida', def = '4' },
    { id = 'ck_hot5',      label = 'Bara rapida 5',                            group = 'Bara rapida', def = '5' },
    { id = 'ck_noclip',    label = 'Noclip',                                   group = 'Staff', def = 'F2', staff = true },
    { id = 'ck_freecam',   label = 'Freecam',                                  group = 'Staff', def = 'F3', staff = true },
    { id = 'ck_invisible', label = 'Invizibil',                                group = 'Staff', def = 'F4', staff = true },
    { id = 'ck_god',       label = 'God mode',                                 group = 'Staff', def = 'F5', staff = true },
    { id = 'ck_tpticket',  label = 'TP la ticketul activ',                     group = 'Staff', def = 'F6', staff = true },
    { id = 'ck_goback',    label = 'Inapoi unde erai',                         group = 'Staff', def = 'F7', staff = true },
    { id = 'ck_ids',       label = 'Nume si ID deasupra capului',              group = 'Staff', def = 'F9', staff = true },
    { id = 'ck_devfocus',  label = 'Dev Studio: cursor / mod liber',           group = 'Staff', def = 'F10', staff = true },
    { id = 'ck_devadd',    label = 'Dev Studio: adauga pozitia ta',            group = 'Staff', def = 'F11', staff = true },
}
local BY = {}
for _, a in ipairs(ACTIONS) do BY[a.id] = a end

-- numele tastelor implicite, cum le vezi
local DEF_LABEL = { LMENU = 'Alt', HOME = 'Home' }

-- tastele schimbate: [id] = { vk = cod Windows, label = 'J' }
local Custom = {}
do
    local ok, t = pcall(json.decode, GetResourceKvpString('consta_keys') or '{}')
    if ok and type(t) == 'table' then
        for id, k in pairs(t) do
            if BY[id] and type(k) == 'table' and tonumber(k.vk) and tonumber(k.vk) > 0 and tonumber(k.vk) < 255 then
                Custom[id] = { vk = math.floor(tonumber(k.vk)), label = tostring(k.label or '?'):sub(1, 14) }
            end
        end
    end
end
local function save() SetResourceKvp('consta_keys', json.encode(Custom)) end

-- ruleaza actiunea (o comanda din consta_rpg, consta_chat sau consta_staff)
local function run(a, down)
    if a.hold then ExecuteCommand((down and '+' or '-') .. a.id)
    elseif down then ExecuteCommand(a.id) end
end

-- tasta implicita: prin key mapping-ul FiveM (merge si cand o schimbi din Setari GTA), doar daca n-ai pus alta din M > Taste
for _, a in ipairs(ACTIONS) do
    local proxy = 'kb_' .. a.id:sub(4)
    if a.hold then
        RegisterCommand('+' .. proxy, function() if not Custom[a.id] then run(a, true) end end, false)
        RegisterCommand('-' .. proxy, function() if not Custom[a.id] then run(a, false) end end, false)
        RegisterKeyMapping('+' .. proxy, 'CONSTA: ' .. a.label, 'keyboard', a.def)
    else
        RegisterCommand(proxy, function() if not Custom[a.id] then run(a, true) end end, false)
        RegisterKeyMapping(proxy, (a.staff and 'Staff: ' or 'CONSTA: ') .. a.label, 'keyboard', a.def)
    end
end

-- cine are cursorul acum (consta_rpg, chat-ul, panoul de staff): atunci tastele schimbate nu pornesc nimic
local otherFocus = {}
AddEventHandler('consta:uiFocus', function(res, on) otherFocus[res] = on or nil end)
local function blocked()
    if IsNuiFocused() or IsPauseMenuActive() or next(otherFocus) then return true end
    if Creating then return true end
    return false
end
local function isStaff() return LocalPlayer.state.csRank and LocalPlayer.state.csRank ~= false end

-- tastele schimbate: le citim direct de la tastatura
CreateThread(function()
    local down = {}
    while true do
        if next(Custom) and IsRawKeyDown then
            local stop = blocked()
            for id, k in pairs(Custom) do
                local a = BY[id]
                local r = IsRawKeyDown(k.vk)
                local isDown = r == true or r == 1
                if isDown and not down[id] then
                    down[id] = true
                    if not stop and (not a.staff or isStaff()) then
                        down[id] = 'fired'
                        run(a, true)
                    end
                elseif not isDown and down[id] then
                    if down[id] == 'fired' and a.hold then run(a, false) end
                    down[id] = nil
                end
            end
            Wait(0)
        else
            Wait(500)
        end
    end
end)

-- ---------------- pentru M > Taste ----------------
function KeyBinds()
    local staff = isStaff()
    local list = {}
    for _, a in ipairs(ACTIONS) do
        if not a.staff or staff then
            local c = Custom[a.id]
            list[#list + 1] = { id = a.id, label = a.label, group = a.group, key = c and c.label or (DEF_LABEL[a.def] or a.def),
                                def = DEF_LABEL[a.def] or a.def, custom = c ~= nil, vk = c and c.vk or nil, hold = a.hold == true }
        end
    end
    return { list = list, raw = IsRawKeyDown ~= nil }
end

--- eticheta tastei curente pentru o actiune (pentru indicii pe ecran)
function KeyLabel(id)
    local a = BY[id]
    if not a then return '?' end
    return Custom[id] and Custom[id].label or (DEF_LABEL[a.def] or a.def)
end

RegisterNUICallback('keySet', function(d, cb)
    cb('ok')
    local a = d and BY[d.id]
    if not a then return end
    if a.staff and not isStaff() then return end
    if d.reset then
        Custom[a.id] = nil
    else
        local vk = math.floor(tonumber(d.vk) or 0)
        if vk <= 0 or vk >= 255 or vk == 27 then return end   -- Esc ramane pentru meniuri
        if not IsRawKeyDown then return ClientNotify('Jocul tau nu stie sa citeasca tastele direct. Schimba tasta din Esc > Setari GTA > Taste > FiveM.', 'error') end
        Custom[a.id] = { vk = vk, label = tostring(d.label or '?'):sub(1, 14) }
    end
    save()
    Nui('keybinds', KeyBinds())
    if not d.quiet then ClientNotify(d.reset and (a.label .. ': inapoi la ' .. (DEF_LABEL[a.def] or a.def)) or (a.label .. ': acum pe ' .. Custom[a.id].label), 'success') end
end)

RegisterNUICallback('keyResetAll', function(_, cb)
    cb('ok')
    Custom = {}
    save()
    Nui('keybinds', KeyBinds())
    ClientNotify('Toate tastele sunt inapoi la normal.', 'success')
end)

-- la intrare: HUD-ul arata tastele tale
CreateThread(function()
    while not LoggedIn do Wait(1000) end
    Wait(1500)
    Nui('keybinds', KeyBinds())
end)
