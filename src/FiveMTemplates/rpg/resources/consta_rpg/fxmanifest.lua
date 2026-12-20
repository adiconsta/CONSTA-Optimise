fx_version 'cerulean'
game 'gta5'
lua54 'yes'

author 'CONSTA'
description 'CONSTA RPG Fun: nivele, misiuni, curse, evenimente, magazin si HUD'
version '0.3.1'

shared_scripts {
    'config.lua',
    'shared.lua',
}

server_scripts {
    'server/data.lua',
    'server/activities.lua',
    'server/admin.lua',
    'server/inventory.lua',
    'server/menu.lua',
    'server/weapons.lua',
    'server/bag.lua',
    'server/arena.lua',
    'server/raid.lua',
    'server/jobs.lua',
}

client_scripts {
    'client/main.lua',
    'client/hub.lua',
    'client/activities.lua',
    'client/creator.lua',
    'client/menu.lua',
    'client/combat.lua',
    'client/bag.lua',
    'client/jobs.lua',
}

ui_page 'html/index.html'

files {
    'html/index.html',
    'html/style.css',
    'html/app.js',
    'html/menus.js',
    'html/bag.js',
    'html/bag.css',
}
