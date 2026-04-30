"""
scripts/setup_hasura.py
───────────────────────
Configures Hasura GraphQL Engine programmatically via the Metadata API:
  - Tracks documents and users tables
  - Sets up row-level permissions for user/admin roles
  - Creates event trigger for document insert → OCR dispatch
"""
import httpx
import sys
import time
import os

HASURA_URL = os.environ.get("HASURA_URL", "http://localhost:8080")
HASURA_ADMIN_SECRET = os.environ.get("HASURA_ADMIN_SECRET", "hasura_admin_secret")
FASTAPI_INTERNAL_URL = os.environ.get("FASTAPI_INTERNAL_URL", "http://api:8000")

HEADERS = {
    "Content-Type": "application/json",
    "X-Hasura-Admin-Secret": HASURA_ADMIN_SECRET,
}


def wait_for_hasura():
    """Wait until Hasura is healthy."""
    print("Waiting for Hasura to be ready...")
    for i in range(30):
        try:
            r = httpx.get(f"{HASURA_URL}/healthz", timeout=5)
            if r.status_code == 200:
                print("✓ Hasura is ready!")
                return
        except Exception:
            pass
        time.sleep(2)
    print("✗ Hasura did not become healthy in time.")
    sys.exit(1)


def run_metadata_query(query_type: str, args: dict):
    """Execute a Hasura Metadata API call."""
    payload = {"type": query_type, "args": args}
    r = httpx.post(
        f"{HASURA_URL}/v1/metadata",
        json=payload,
        headers=HEADERS,
        timeout=10,
    )
    if r.status_code not in (200, 201):
        # Ignore "already tracked" errors
        body = r.json() if r.headers.get("content-type", "").startswith("application/json") else {}
        error = body.get("error", "")
        if "already tracked" in error.lower() or "already exists" in error.lower():
            return body
        print(f"  ⚠ Warning ({query_type}): {r.status_code} - {r.text[:200]}")
    return r.json()


def track_table(table_name: str):
    """Track a PostgreSQL table in Hasura."""
    print(f"  Tracking table: {table_name}...")
    return run_metadata_query("pg_track_table", {
        "source": "default",
        "table": {"schema": "public", "name": table_name},
    })


def set_select_permission(table: str, role: str, columns: list, filter_expr: dict, allow_aggregations: bool = False):
    """Set SELECT permission for a role on a table."""
    print(f"  Setting SELECT permission on {table} for role '{role}'...")
    return run_metadata_query("pg_create_select_permission", {
        "source": "default",
        "table": {"schema": "public", "name": table},
        "role": role,
        "permission": {
            "columns": columns,
            "filter": filter_expr,
            "allow_aggregations": allow_aggregations,
        },
    })


def set_insert_permission(table: str, role: str, columns: list, check: dict, set_vals: dict = None):
    """Set INSERT permission for a role on a table."""
    print(f"  Setting INSERT permission on {table} for role '{role}'...")
    args = {
        "source": "default",
        "table": {"schema": "public", "name": table},
        "role": role,
        "permission": {
            "columns": columns,
            "check": check,
        },
    }
    if set_vals:
        args["permission"]["set"] = set_vals
    return run_metadata_query("pg_create_insert_permission", args)


def set_update_permission(table: str, role: str, columns: list, filter_expr: dict):
    """Set UPDATE permission for a role on a table."""
    print(f"  Setting UPDATE permission on {table} for role '{role}'...")
    return run_metadata_query("pg_create_update_permission", {
        "source": "default",
        "table": {"schema": "public", "name": table},
        "role": role,
        "permission": {
            "columns": columns,
            "filter": filter_expr,
        },
    })


def set_delete_permission(table: str, role: str, filter_expr: dict):
    """Set DELETE permission for a role on a table."""
    print(f"  Setting DELETE permission on {table} for role '{role}'...")
    return run_metadata_query("pg_create_delete_permission", {
        "source": "default",
        "table": {"schema": "public", "name": table},
        "role": role,
        "permission": {
            "filter": filter_expr,
        },
    })


def create_event_trigger():
    """Create event trigger: on document INSERT → call FastAPI webhook."""
    print("  Creating event trigger: on_document_insert...")
    # Try to delete first if it exists, then create fresh
    run_metadata_query("pg_delete_event_trigger", {
        "name": "on_document_insert",
        "source": "default",
    })
    return run_metadata_query("pg_create_event_trigger", {
        "name": "on_document_insert",
        "source": "default",
        "table": {"schema": "public", "name": "documents"},
        "webhook": f"{FASTAPI_INTERNAL_URL}/api/webhooks/document-inserted",
        "insert": {"columns": "*"},
        "headers": [
            {"name": "x-hasura-admin-secret", "value": HASURA_ADMIN_SECRET}
        ],
        "retry_conf": {
            "num_retries": 3,
            "interval_sec": 10,
            "timeout_sec": 60,
        },
    })


def main():
    wait_for_hasura()

    print("\n── Step 1: Track Tables ────────────────────────────────────")
    track_table("documents")
    track_table("users")

    print("\n── Step 2: Document Permissions ────────────────────────────")

    # --- Admin: full access ---
    doc_columns = [
        "id", "filename", "object_key", "content_type", "status",
        "extracted_text", "structured_data", "summary", "ocr_metadata",
        "batch_id", "user_id", "error_message", "created_at", "updated_at"
    ]
    set_select_permission("documents", "admin", doc_columns, {}, True)
    set_insert_permission("documents", "admin", doc_columns, {})
    set_update_permission("documents", "admin", doc_columns, {})
    set_delete_permission("documents", "admin", {})

    # --- User: own documents only ---
    set_select_permission("documents", "user", doc_columns,
                         {"user_id": {"_eq": "X-Hasura-User-Id"}}, True)
    set_insert_permission("documents", "user",
                         ["filename", "object_key", "content_type", "status", "batch_id"],
                         {"user_id": {"_eq": "X-Hasura-User-Id"}},
                         set_vals={"user_id": "X-Hasura-User-Id"})
    set_update_permission("documents", "user",
                         ["extracted_text", "structured_data", "ocr_metadata"],
                         {"user_id": {"_eq": "X-Hasura-User-Id"}})

    print("\n── Step 3: User Permissions ────────────────────────────────")

    user_columns = [
        "id", "username", "email", "role", "is_active",
        "created_by", "updated_by", "created_at", "updated_at"
    ]
    # Admin: full access
    set_select_permission("users", "admin", user_columns, {}, True)
    set_update_permission("users", "admin", user_columns, {})
    set_delete_permission("users", "admin", {})

    # User: own profile only
    set_select_permission("users", "user", 
                         ["id", "username", "email", "role", "created_at"],
                         {"id": {"_eq": "X-Hasura-User-Id"}})

    print("\n── Step 4: Event Triggers ──────────────────────────────────")
    create_event_trigger()

    print("\n✅ Hasura setup complete!")
    print(f"   Console: {HASURA_URL}/console")
    print(f"   GraphQL: {HASURA_URL}/v1/graphql")


if __name__ == "__main__":
    main()
