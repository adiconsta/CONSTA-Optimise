fx_version 'cerulean'
game 'gta5'
lua54 'yes'

author 'CONSTA'
description 'CONSTA Chat: transparent, scris mic, istoric cu sageata sus, sugestii de comenzi'
version '0.3.1'

-- inlocuieste chat-ul de baza (foloseste aceleasi evenimente: chat:addMessage, chat:addSuggestion...)
provide 'chat'

server_script 'server.lua'
client_script 'client.lua'

ui_page 'html/index.html'

files {
    'html/fonts/fonts.css',
    'html/fonts/inter.woff2',
    'html/fonts/inter-ext.woff2',
    'html/fonts/archivo.woff2',
    'html/fonts/archivo-ext.woff2',
    'html/index.html',
    'html/style.css',
    'html/app.js',
}
