# Start dev servers
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting backend (port 3001)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\server'; node --watch src/app.js" -WindowStyle Minimized

Write-Host "Starting frontend (port 5173)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$root\client'; npx vite --host" -WindowStyle Minimized

Start-Sleep -Seconds 3
Write-Host "Dev servers started!" -ForegroundColor Green
Write-Host "  Frontend: http://localhost:5173" -ForegroundColor Yellow
Write-Host "  Backend:  http://localhost:3001" -ForegroundColor Yellow
Write-Host "Run 'stop-servers.ps1' to stop them." -ForegroundColor Gray
