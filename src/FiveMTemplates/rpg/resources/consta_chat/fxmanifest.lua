fx_version 'cerulean'
game 'gta5'
lua54 'yes'

author 'CONSTA'
description 'CONSTA Chat: transparent, scris mic, istoric cu sageata sus, sugestii de comenzi'
version '0.2.0'

-- inlocuieste chat-ul de baza (foloseste aceleasi evenimente: chat:addMessage, chat:addSuggestion...)
provide 'chat'

server_script 'server.lua'
client_script 'client.lua'

ui_page 'html/index.html'

files {
    'html/index.html',
    'html/style.css',
    'html/app.js',
}
