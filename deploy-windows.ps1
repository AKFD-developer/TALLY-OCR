param(
    [int]$BackendPort = 8002,
    [int]$FrontendPort = 3003
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "=== AKFD Tally ERP Suite - Windows Deployment ===" -ForegroundColor Cyan
Write-Host "Backend Port: $BackendPort | Frontend Port: $FrontendPort" -ForegroundColor Gray

# 1. Check Python & Node
python --version
node --version

# 2. Setup Backend
Write-Host "`n[1/4] Setting up Python backend..." -ForegroundColor Yellow
Set-Location "$RootDir\backend"
if (-not (Test-Path "venv")) {
    python -m venv venv
}
.\venv\Scripts\python.exe -m pip install --upgrade pip -q
.\venv\Scripts\pip.exe install -r requirements.txt -q
if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
}

# 3. Setup & Build Frontend
Write-Host "`n[2/4] Building Next.js frontend..." -ForegroundColor Yellow
Set-Location "$RootDir\frontend"
"BACKEND_INTERNAL_URL=http://127.0.0.1:$BackendPort" | Out-File -FilePath ".env.local" -Encoding utf8
npm install
npm run build

# 4. Start with PM2 if available, otherwise start directly
Set-Location $RootDir
$pm2Exists = Get-Command pm2 -ErrorAction SilentlyContinue
if ($pm2Exists) {
    Write-Host "`n[3/4] Starting services with PM2..." -ForegroundColor Yellow
    pm2 delete tally-erp-backend 2>$null
    pm2 delete tally-erp-frontend 2>$null

    pm2 start "$RootDir\backend\venv\Scripts\python.exe" --name "tally-erp-backend" --cwd "$RootDir\backend" -- -m uvicorn app.main:app --host 0.0.0.0 --port $BackendPort
    pm2 start "$RootDir\frontend\node_modules\next\dist\bin\next" --name "tally-erp-frontend" --cwd "$RootDir\frontend" -- start -p $FrontendPort -H 0.0.0.0
    pm2 save
    Write-Host "`n[4/4] Deployed via PM2!" -ForegroundColor Green
    pm2 status
} else {
    Write-Host "`n[3/4] PM2 not found; starting in current window..." -ForegroundColor Yellow
    Start-Process -NoNewWindow -FilePath "$RootDir\backend\venv\Scripts\python.exe" -ArgumentList "-m uvicorn app.main:app --host 0.0.0.0 --port $BackendPort" -WorkingDirectory "$RootDir\backend"
    Set-Location "$RootDir\frontend"
    npx next start -p $FrontendPort -H 0.0.0.0
}

Write-Host "`nOpen http://localhost:$FrontendPort in your browser!" -ForegroundColor Green
