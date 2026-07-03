@echo off
cd /d C:\app\equipment-trading-platform\server
echo [%date% %time%] Equipment Server starting...
:loop
node src\app.js
echo [%date% %time%] Server stopped - restarting in 5s...
timeout /t 5 /nobreak >nul
goto loop
