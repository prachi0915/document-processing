# =============================================================================
# run_worker.ps1  —  Start the OCR worker (in a separate terminal)
# =============================================================================
& .\.venv\Scripts\Activate.ps1
python -m app.workers.ocr_worker
