fx_version 'cerulean'
game 'gta5'
lua54 'yes'

author 'CONSTA'
description 'CONSTA RPG Fun: nivele, misiuni, curse, evenimente, magazin si HUD'
version '0.1.0'

shared_scripts {
    'config.lua',
    'shared.lua',
}

server_scripts {
    'server/data.lua',
    'server/activities.lua',
    'server/admin.lua',
}

client_scripts {
    'client/main.lua',
    'client/hub.lua',
    'client/activities.lua',
}

ui_page 'html/index.html'

files {
    'html/index.html',
    'html/style.css',
    'html/app.js',
}
