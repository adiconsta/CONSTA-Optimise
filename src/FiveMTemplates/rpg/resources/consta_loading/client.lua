-- ecranul de incarcare ramane pana apare login-ul (consta_rpg); daca ceva nu merge, se inchide singur
local done = false
local function finish()
    if done then return end
    done = true
    ShutdownLoadingScreen()
    ShutdownLoadingScreenNui()
end
AddEventHandler('consta:loadingDone', finish)
RegisterNetEvent('consta:auth', function() SetTimeout(300, finish) end)
AddEventHandler('playerSpawned', function() SetTimeout(20000, finish) end)
CreateThread(function()
    while not NetworkIsPlayerActive(PlayerId()) do Wait(500) end
    Wait(30000)
    finish()
end)
