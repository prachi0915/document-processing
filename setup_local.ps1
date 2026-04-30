# =============================================================================
# setup_local.ps1
# One-time setup script for local development (no Docker).
# Run from project root: .\setup_local.ps1
# =============================================================================

Write-Host "`n[1/3] Creating Python virtual environment..." -ForegroundColor Cyan
python -m venv .venv

Write-Host "`n[2/3] Activating venv and installing dependencies..." -ForegroundColor Cyan
& .\.venv\Scripts\Activate.ps1
pip install --upgrade pip
pip install -r requirements.txt

Write-Host "`n[3/3] Copying .env.local -> .env..." -ForegroundColor Cyan
Copy-Item -Path ".env.local" -Destination ".env" -Force

Write-Host "`nSetup complete!" -ForegroundColor Green
Write-Host "Next: start your local services (PostgreSQL, Redis, RabbitMQ, MinIO)," -ForegroundColor Yellow
Write-Host "      then run: .\run_api.ps1  and  .\run_worker.ps1" -ForegroundColor Yellow
