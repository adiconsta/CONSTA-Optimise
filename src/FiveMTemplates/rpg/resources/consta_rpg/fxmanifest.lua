fx_version 'cerulean'
game 'gta5'
lua54 'yes'

author 'CONSTA'
description 'CONSTA RPG Fun: nivele, misiuni, curse, evenimente, magazin si HUD'
version '0.14.0'

shared_scripts {
    'config.lua',
    'shared.lua',
    'dev_shared.lua',
}

server_scripts {
    'server/sha256.lua',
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
    'server/dev.lua',
    'server/interact.lua',
    'server/death.lua',
    'server/events.lua',
    'server/houses.lua',
    'server/auth.lua',
    'server/craft.lua',
    'server/clans.lua',
    'server/phone.lua',
    'server/profile.lua',
    'server/street.lua',
    'server/factions.lua',
    'server/drugs.lua',
    'server/heists.lua',
    'server/crates.lua',
    'server/crew.lua',
    'server/business.lua',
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
    'client/dev.lua',
    'client/interact.lua',
    'client/death.lua',
    'client/events.lua',
    'client/houses.lua',
    'client/auth.lua',
    'client/craft.lua',
    'client/phone.lua',
    'client/street.lua',
    'client/factions.lua',
    'client/drugs.lua',
    'client/heists.lua',
    'client/voice.lua',
    'client/crew.lua',
    'client/business.lua',
    'client/crates.lua',
}

ui_page 'html/index.html'

files {
    'html/index.html',
    'html/style.css',
    'html/app.js',
    'html/menus.js',
    'html/bag.js',
    'html/bag.css',
    'html/dev.js',
    'html/dev.css',
    'html/radial.js',
    'html/radial.css',
    'html/live.js',
    'html/live.css',
    'html/auth.js',
    'html/auth.css',
    'html/craft.js',
    'html/craft.css',
    'html/phone.js',
    'html/phone.css',
    'html/hub.js',
    'html/hub.css',
    'html/ix.js',
    'html/ix.css',
    'html/street.js',
    'html/street.css',
    'html/faction.js',
    'html/faction.css',
    'html/extra.js',
    'html/extra.css',
}
