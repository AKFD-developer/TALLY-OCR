from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.database import Base, engine
from app.routers import boms, invoices, proforma, purchase_orders, stock, tally

Base.metadata.create_all(bind=engine)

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
