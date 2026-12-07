# AKFD Tally ERP Suite

Standalone Tally Prime integration extracted from `Module1-LoginPage`. Runs directly on the server hosting Tally on port `9000` **or** connects remotely via a public Tally tunnel URL (Cloudflare Tunnel / ngrok / LAN IP).

## Features
- **Configurable Tally Connection**: Switch between `http://127.0.0.1:9000` and any public Tally link in the UI (`Tally URL / Settings`) with live connection testing.
- **Purchase Orders (PO)**: Create POs with Tally Supplier & Stock Item autocomplete, track received quantities, and push POs directly to Tally Prime.
- **Proforma Invoices (PI)**: Create, manage, and print PIs with packing, freight, installation, GST, and advance tracking.
- **Stock Maintenance**: Two-way Tally stock sync, group filtering (`STORE`, `Wood Department`, `Parts`, `Finished Goods`), manual IN/OUT/Adjust, and stock movement ledger.
- **Product BOM & Material Tracking**: Sync BOMs from Tally or create/edit BOMs with wastage %, record production batches, and post Stock Journals to Tally.
- **Material & Total Product Costing**: Weighted-average material valuation from Tally + OCR invoices, plus labour, packing, other direct costs, overhead %, and target margin pricing.
- **OCR Invoice Scanning -> PO -> Tally**: Upload PDF/Image invoices (Gemini AI OCR + PDF text fallback), link to POs, update stock & costing, and push Purchase Vouchers to Tally with PO reference.

## Quick Start
- **Mac / Linux**: `chmod +x start.sh && ./start.sh`
- **Windows Server (with Tally on port 9000)**: `.\start.ps1`
- Open `http://localhost:3000`
