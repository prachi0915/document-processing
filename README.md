# AI Document Processing Platform

A production-ready backend for OCR-based document processing built with **FastAPI**, **Strawberry GraphQL**, **MinIO**, **PostgreSQL**, **RabbitMQ**, **Redis**, and **WebSockets**.

---

## Architecture Overview

```
                  ┌─────────────────────────────────┐
                  │          FastAPI API              │
                  │  ┌──────────┐  ┌──────────────┐  │
 Client ──────────>  │ GraphQL  │  │  WebSocket   │  │
                  │  │ /graphql │  │  /ws/{doc_id}│  │
                  │  └────┬─────┘  └──────┬───────┘  │
                  └───────┼───────────────┼───────────┘
                          │               │
             ┌────────────┼───────────────┼─────────┐
             ▼            ▼               ▼          │
          MinIO        PostgreSQL       Redis        │
       (file store)   (metadata)     (status cache)  │
             │            │               ▲          │
             │         RabbitMQ           │          │
             │            │               │          │
             └────────────▼───────────────┘          │
                     OCR Worker                      │
                  (Tesseract + pdf2image)             │
```

## Folder Structure

```
sem-8 project/
├── app/
│   ├── __init__.py
│   ├── config/
│   │   ├── __init__.py
│   │   ├── settings.py          # Pydantic env-based config
│   │   └── logging_config.py    # Structured logging
│   ├── models/
│   │   ├── __init__.py
│   │   ├── base.py              # SQLAlchemy base
│   │   └── document.py          # Document ORM model + status enum
│   ├── services/
│   │   ├── __init__.py
│   │   ├── db_service.py        # Async DB session factory
│   │   ├── minio_service.py     # MinIO upload/download
│   │   ├── redis_service.py     # Redis status caching
│   │   ├── rabbitmq_service.py  # RabbitMQ job publisher
│   │   └── ocr_service.py       # Tesseract OCR
│   ├── graphql_schema/
│   │   ├── __init__.py
│   │   ├── types.py             # Strawberry types
│   │   ├── queries.py           # getDocument, listDocuments
│   │   ├── mutations.py         # uploadDocument
│   │   └── schema.py            # Schema assembly
│   ├── routes/
│   │   ├── __init__.py
│   │   ├── graphql_route.py     # Mounts GraphQL router
│   │   └── websocket_route.py   # /ws/{document_id}
│   └── workers/
│       ├── __init__.py
│       └── ocr_worker.py        # RabbitMQ consumer + OCR pipeline
├── alembic/
│   └── env.py
├── main.py                       # FastAPI app factory
├── requirements.txt
├── Dockerfile                    # API service
├── Dockerfile.worker             # OCR worker (includes Tesseract)
├── docker-compose.yml
├── alembic.ini
├── .env.example
└── .gitignore
```

---

## Quick Start

### Prerequisites
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed and running

### 1 — Clone & Configure

```powershell
# Copy environment template
cp .env.example .env
```

> The defaults in `.env.example` work out-of-the-box with `docker compose`.  
> Edit `.env` only if you need custom credentials or ports.

### 2 — Build & Start All Services

```powershell
docker compose up --build
```

This starts 6 services:

| Service    | Port(s)        | Purpose                        |
|------------|----------------|--------------------------------|
| `api`      | `8000`         | FastAPI + GraphQL + WebSocket  |
| `worker`   | —              | OCR worker (Tesseract)         |
| `postgres` | `5432`         | Document metadata DB           |
| `minio`    | `9000`, `9001` | File storage (S3-compatible)   |
| `rabbitmq` | `5672`, `15672`| Message queue                  |
| `redis`    | `6379`         | Status cache                   |

### 3 — Verify the API is Running

```powershell
curl http://localhost:8000/health
# → {"status": "ok", "env": "development"}
```

---

## API Usage

### GraphQL Playground

Open **http://localhost:8000/graphql** in your browser to access the interactive GraphiQL editor.

---

### Upload a Document

Use `multipart/form-data` (curl example):

```bash
curl -X POST http://localhost:8000/graphql \
  -F 'operations={"query": "mutation Upload($file: Upload!) { uploadDocument(file: $file) { id filename status message } }", "variables": {"file": null}}' \
  -F 'map={"0": ["variables.file"]}' \
  -F '0=@/path/to/your/document.png'
```

**Response:**
```json
{
  "data": {
    "uploadDocument": {
      "id": "a1b2c3d4-...",
      "filename": "document.png",
      "status": "PENDING",
      "message": "Document uploaded and queued for OCR processing."
    }
  }
}
```

---

### Query a Document

```graphql
query {
  getDocument(documentId: "a1b2c3d4-...") {
    id
    filename
    status
    extractedText
    errorMessage
    createdAt
    updatedAt
  }
}
```

---

### List Documents

```graphql
query {
  listDocuments(limit: 10, offset: 0) {
    id
    filename
    status
    createdAt
  }
}
```

---

### Real-Time Status via WebSocket

Connect to the WebSocket in a browser console:

```javascript
const ws = new WebSocket("ws://localhost:8000/ws/a1b2c3d4-...");
ws.onmessage = (evt) => console.log(JSON.parse(evt.data));
// {"document_id": "a1b2c3d4-...", "status": "PENDING"}
// {"document_id": "a1b2c3d4-...", "status": "PROCESSING"}
// {"document_id": "a1b2c3d4-...", "status": "DONE"}
```

The connection closes automatically when `DONE` or `FAILED` is reached.

---

## Admin UIs

| Service     | URL                                                | Credentials              |
|-------------|-----------------------------------------------------|--------------------------|
| MinIO       | [http://localhost:9001](http://localhost:9001)       | `minioadmin` / `minioadmin` |
| RabbitMQ    | [http://localhost:15672](http://localhost:15672)     | `guest` / `guest`        |
| GraphiQL    | [http://localhost:8000/graphql](http://localhost:8000/graphql) | —              |
| API Docs    | [http://localhost:8000/docs](http://localhost:8000/docs) | —                   |

---

## Database Migrations (Alembic)

```powershell
# Run inside the api container
docker compose exec api alembic revision --autogenerate -m "initial"
docker compose exec api alembic upgrade head
```

> **Note:** The app auto-creates tables at startup via `create_all_tables()` for development convenience.  
> Use Alembic for production schema management.

---

## Supported File Types

| Type         | Extension(s)            | Engine              |
|--------------|-------------------------|---------------------|
| Images       | `.png`, `.jpg`, `.jpeg`, `.tiff`, `.bmp` | Tesseract OCR  |
| PDF          | `.pdf`                  | pdf2image + Tesseract |

---

## Environment Variables Reference

| Variable              | Default                                            | Description                      |
|-----------------------|----------------------------------------------------|----------------------------------|
| `DATABASE_URL`        | `postgresql+asyncpg://docuser:docpassword@postgres:5432/docdb` | PostgreSQL connection string |
| `MINIO_ENDPOINT`      | `minio:9000`                                       | MinIO host:port                  |
| `MINIO_ACCESS_KEY`    | `minioadmin`                                       | MinIO access key                 |
| `MINIO_SECRET_KEY`    | `minioadmin`                                       | MinIO secret key                 |
| `MINIO_BUCKET`        | `documents`                                        | Target bucket name               |
| `RABBITMQ_URL`        | `amqp://guest:guest@rabbitmq:5672/`                | AMQP connection string           |
| `RABBITMQ_QUEUE`      | `ocr_jobs`                                         | Queue name for OCR jobs          |
| `REDIS_URL`           | `redis://redis:6379/0`                             | Redis connection string          |
| `REDIS_STATUS_TTL`    | `3600`                                             | Cache TTL in seconds             |
| `APP_LOG_LEVEL`       | `INFO`                                             | Logging level                    |
| `WORKER_PREFETCH_COUNT` | `1`                                              | RabbitMQ message prefetch count  |

---

## Stopping the Stack

```powershell
# Stop all containers (keep volumes/data)
docker compose down

# Stop and remove all volumes (full reset)
docker compose down -v
```
