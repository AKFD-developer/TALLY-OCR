$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting AKFD Tally ERP Backend on port 8000..." -ForegroundColor Cyan
Set-Location "$RootDir\backend"
if (-not (Test-Path "venv")) {
    python -m venv venv
}
.\venv\Scripts\Activate.ps1
pip install -q -r requirements.txt
if (-not (Test-Path ".env")) {
    Copy-Item ".env.example" ".env"
}
Start-Process -NoNewWindow -FilePath ".\venv\Scripts\uvicorn.exe" -ArgumentList "app.main:app --host 0.0.0.0 --port 8000"

Write-Host "Starting AKFD Tally ERP Frontend on port 3000..." -ForegroundColor Cyan
Set-Location "$RootDir\frontend"
if (-not (Test-Path "node_modules")) {
    npm install
}
npm run dev
