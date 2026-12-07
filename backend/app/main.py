from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from sqlalchemy import text
from app.config import settings
from app.database import Base, engine
from app.routers import boms, invoices, proforma, purchase_orders, stock, tally

Base.metadata.create_all(bind=engine)


def _ensure_sqlite_columns():
    """Add new GST/extra-charge columns to existing SQLite tables."""
    if not settings.DATABASE_URL.startswith("sqlite"):
        return
    table_migrations = {
        "purchase_orders": [
            ("gst_type", "VARCHAR(20) NOT NULL DEFAULT 'CGST_SGST'"),
            ("cgst_amount", "FLOAT NOT NULL DEFAULT 0.0"),
            ("sgst_amount", "FLOAT NOT NULL DEFAULT 0.0"),
            ("igst_amount", "FLOAT NOT NULL DEFAULT 0.0"),
            ("freight_charges", "FLOAT NOT NULL DEFAULT 0.0"),
            ("packing_charges", "FLOAT NOT NULL DEFAULT 0.0"),
            ("other_charges", "FLOAT NOT NULL DEFAULT 0.0"),
            ("other_charges_label", "VARCHAR(100) DEFAULT ''"),
            ("round_off", "FLOAT NOT NULL DEFAULT 0.0"),
        ],
        "scanned_invoices": [
            ("gst_type", "VARCHAR(20) NOT NULL DEFAULT 'CGST_SGST'"),
            ("gst_percent", "FLOAT NOT NULL DEFAULT 18.0"),
            ("cgst_amount", "FLOAT NOT NULL DEFAULT 0.0"),
            ("sgst_amount", "FLOAT NOT NULL DEFAULT 0.0"),
            ("igst_amount", "FLOAT NOT NULL DEFAULT 0.0"),
            ("freight_charges", "FLOAT NOT NULL DEFAULT 0.0"),
            ("packing_charges", "FLOAT NOT NULL DEFAULT 0.0"),
            ("other_charges", "FLOAT NOT NULL DEFAULT 0.0"),
            ("other_charges_label", "VARCHAR(100) DEFAULT ''"),
            ("round_off", "FLOAT NOT NULL DEFAULT 0.0"),
        ],
    }
    with engine.begin() as conn:
        for table_name, cols_to_add in table_migrations.items():
            existing = {row[1] for row in conn.execute(text(f"PRAGMA table_info({table_name})")).fetchall()}
            for col_name, col_def in cols_to_add:
                if col_name not in existing:
                    conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}"))


_ensure_sqlite_columns()

app = FastAPI(
    title="AKFD Tally ERP Integration Suite",
    description="Standalone Tally Prime integration for PO, PI, Stock, BOM, Product Costing, and OCR Invoice Scanning.",
    version="1.0.0",
)

origins = [o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()] or ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

uploads_dir = Path(__file__).resolve().parents[1] / "uploads"
uploads_dir.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(uploads_dir)), name="uploads")

app.include_router(tally.router)
app.include_router(purchase_orders.router)
app.include_router(proforma.router)
app.include_router(stock.router)
app.include_router(boms.router)
app.include_router(invoices.router)


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "tally-erp-suite"}
