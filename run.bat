cd /d C:\activation-server
set PORT=3099
set JWT_SECRET=7a7afb13719e70393ebdf24d7ec33c3be141449691601ade2d5d795708d27c8e
node index.js >> server.log 2>&1
