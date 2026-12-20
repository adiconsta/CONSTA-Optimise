fx_version 'cerulean'
game 'gta5'
lua54 'yes'

author 'CONSTA'
description 'CONSTA Staff: /adminduty, STAFF deasupra capului, noclip, freecam, tickete, panou admin'
version '0.3.2'

dependency 'consta_rpg'

server_scripts { 'server.lua', 'easyadmin.lua' }
client_script 'client.lua'

ui_page 'html/index.html'

files {
    'html/index.html',
    'html/style.css',
    'html/app.js',
}
