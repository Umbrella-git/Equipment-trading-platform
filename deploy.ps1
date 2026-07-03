param(
  [string]$ItemJsSource,
  [string]$DistTarGz
)

$ErrorActionPreference = "Stop"
$AppDir = "C:\app\equipment-trading-platform"
$ServerDir = "$AppDir\server"
$ClientDir = "$AppDir\client"

# 1. Validate server JS syntax before touching anything
if ($ItemJsSource -and (Test-Path $ItemJsSource)) {
  Write-Host "[1/4] Validating items.js syntax..."
  # Make a temp copy in the server dir for validation
  $tempCheck = "$ServerDir\src\controllers\items_check.js"
  Copy-Item $ItemJsSource $tempCheck -Force
  $checkResult = & node --check $tempCheck 2>&1
  if ($LASTEXITCODE -ne 0) {
    Write-Host "SYNTAX ERROR in items.js:" -ForegroundColor Red
    Write-Host $checkResult -ForegroundColor Red
    Remove-Item $tempCheck -Force -ErrorAction SilentlyContinue
    Write-Host "Deploy ABORTED - server not restarted." -ForegroundColor Yellow
    exit 1
  }
  Remove-Item $tempCheck -Force -ErrorAction SilentlyContinue
  Write-Host "  Syntax OK"
}

# 2. Deploy items.js
if ($ItemJsSource -and (Test-Path $ItemJsSource)) {
  Write-Host "[2/4] Deploying items.js..."
  Copy-Item $ItemJsSource "$ServerDir\src\controllers\items.js" -Force
  Write-Host "  Done"
}

# 3. Deploy frontend dist
if ($DistTarGz -and (Test-Path $DistTarGz)) {
  Write-Host "[3/4] Deploying frontend..."
  $distDir = "$ClientDir\dist"
  if (Test-Path $distDir) { Remove-Item $distDir -Recurse -Force }
  New-Item -ItemType Directory -Path $distDir -Force | Out-Null
  & tar -xzf $DistTarGz -C $distDir
  Write-Host "  Done"
}

# 4. Restart server
Write-Host "[4/4] Restarting server..."
taskkill /f /im node.exe 2>$null
Start-Sleep -Seconds 2
schtasks /run /tn EquipmentServer
Start-Sleep -Seconds 3

# Verify
try {
  $response = Invoke-WebRequest -Uri "http://localhost:3001/api/items/fields" -TimeoutSec 5 -UseBasicParsing
  if ($response.StatusCode -eq 200) {
    Write-Host "Server is UP" -ForegroundColor Green
  }
} catch {
  Write-Host "Server may still be starting..." -ForegroundColor Yellow
}
