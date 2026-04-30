# =============================================================================
# run_api.ps1  —  Start the FastAPI development server
# =============================================================================
& .\.venv\Scripts\Activate.ps1
$env:DOTENV_FILE = ".env"
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
