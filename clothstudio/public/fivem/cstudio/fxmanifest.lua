fx_version 'cerulean'
game 'gta5'

author 'CONSTA Cloth Studio'
description 'Serverul de test: proba live a designului, ecranul de incarcare si meniul Studio (F5)'

loadscreen 'loadscreen.html'
loadscreen_manual_shutdown 'yes'
ui_page 'ui/index.html'

files {
  'loadscreen.html',
  'ui/index.html',
}

client_script 'client.lua'
server_script 'server.lua'
