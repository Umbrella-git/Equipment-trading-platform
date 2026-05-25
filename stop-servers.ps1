# Stop dev servers by port
$ports = @(3001, 5173)
foreach ($port in $ports) {
    $conns = netstat -ano | Select-String ":$port "
    foreach ($conn in $conns) {
        $pid = ($conn -split '\s+')[-1]
        if ($pid -match '^\d+$') {
            Stop-Process -Id $pid -Force -ErrorAction SilentlyContinue
        }
    }
}
Write-Host "Dev servers on ports 3001, 5173 stopped."
