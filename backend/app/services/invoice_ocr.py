import base64
import json
import logging
import mimetypes
import re
import urllib.request
from pathlib import Path
from typing import Dict, List

from app.services.tally_service import get_runtime_tally_config

logger = logging.getLogger("invoice_ocr")

NON_STOCK_TERMS = (
    "freight",
    "cartage",
    "transport",
    "delivery",
    "shipping",
    "packing",
    "loading",
    "unloading",
    "cgst",
    "sgst",
    "igst",
    "round off",
    "rounding",
    "discount",
)


def is_non_stock_charge(name: str) -> bool:
    low = (name or "").strip().lower()
    return any(t in low for t in NON_STOCK_TERMS)


def parse_pdf_text_deterministically(file_path: str) -> Dict:
    from pypdf import PdfReader

    reader = PdfReader(file_path)
    full_text = "\n".join((page.extract_text() or "") for page in reader.pages)
    if not full_text.strip():
        return {
            "vendor_name": "",
            "vendor_gst": "",
            "invoice_number": "",
            "invoice_date": "",
            "subtotal": 0.0,
            "gst_amount": 0.0,
            "total_amount": 0.0,
            "items": [],
            "ocr_source": "pdf_empty_needs_gemini_or_manual",
        }

    gst_m = re.search(r"\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b", full_text)
    inv_m = re.search(r"(?:Invoice\s*(?:No|Number|#)|Bill\s*No)[:.\s#-]*([A-Z0-9/-]{3,30})", full_text, re.I)
    date_m = re.search(r"(\d{2,4}[-/]\d{2}[-/]\d{2,4})", full_text)

    total_m = re.findall(r"(?:Grand\s*Total|Total\s*Amount|Net\s*Payable)[:\s₹Rs.]*([\d,]+\.\d{2})", full_text, re.I)
    total_amt = float(total_m[-1].replace(",", "")) if total_m else 0.0

    lines = [ln.strip() for ln in full_text.splitlines() if ln.strip()]
    vendor_name = lines[0][:100] if lines else ""

    items: List[dict] = []
    # Basic line-item regex: description qty unit rate amount
    item_pat = re.compile(
        r"^(.{3,60}?)\s+(\d+(?:\.\d+)?)\s+(pcs|nos|kg|mtr|sqft|cft|box|set|roll|ltr)\s+([\d,]+(?:\.\d+)?)\s+([\d,]+(?:\.\d+)?)$",
        re.I,
    )
    for ln in lines:
        m = item_pat.match(ln)
        if m:
            name = m.group(1).strip()
            if is_non_stock_charge(name):
                continue
            qty = float(m.group(2))
            unit = m.group(3)
            rate = float(m.group(4).replace(",", ""))
            amt = float(m.group(5).replace(",", ""))
            items.append(
                {
                    "item_name": name,
                    "quantity": qty,
                    "unit": unit,
                    "rate": rate,
                    "total": amt,
                }
            )

    return {
        "vendor_name": vendor_name,
        "vendor_gst": gst_m.group(0) if gst_m else "",
        "invoice_number": inv_m.group(1).strip() if inv_m else "",
        "invoice_date": date_m.group(1).strip() if date_m else "",
        "gst_type": "CGST_SGST",
        "gst_percent": 18.0,
        "cgst_amount": 0.0,
        "sgst_amount": 0.0,
        "igst_amount": 0.0,
        "freight_charges": 0.0,
        "packing_charges": 0.0,
        "other_charges": 0.0,
        "other_charges_label": "",
        "round_off": 0.0,
        "subtotal": round(sum(i["total"] for i in items), 2) if items else total_amt,
        "gst_amount": 0.0,
        "total_amount": total_amt or round(sum(i["total"] for i in items), 2),
        "items": items,
        "ocr_source": "deterministic_pdf",
    }


def scan_invoice_file(file_path: str) -> Dict:
    """
    Uses Gemini 2.5 Flash if GEMINI_API_KEY is configured, otherwise falls back to
    deterministic PDF text extraction (or returns an editable template for images).
    """
    _, _, _, api_key = get_runtime_tally_config()
    ext = Path(file_path).suffix.lower()

    if api_key:
        try:
            mime_type, _ = mimetypes.guess_type(file_path)
            if not mime_type:
                mime_type = "application/pdf" if ext == ".pdf" else "image/jpeg"

            with open(file_path, "rb") as f:
                b64_data = base64.b64encode(f.read()).decode("utf-8")

            prompt = (
                "Extract structured purchase invoice data from this document and return ONLY valid JSON with keys:\n"
                '{"vendor_name": str, "vendor_gst": str, "invoice_number": str, "invoice_date": "YYYY-MM-DD", '
                '"gst_type": "CGST_SGST" | "IGST" | "NONE", "gst_percent": float, '
                '"cgst_amount": float, "sgst_amount": float, "igst_amount": float, '
                '"freight_charges": float, "packing_charges": float, "other_charges": float, '
                '"other_charges_label": str, "round_off": float, '
                '"subtotal": float, "gst_amount": float, "total_amount": float, '
                '"items": [{"item_name": str, "quantity": float, "unit": str, "rate": float, "gst_percent": float, "total": float}]}\n'
                "Put tax/freight/packing/loading/round-off into their dedicated fields and exclude them from items. Use standard units (pcs, KG, Mtr, Sqft, Cft, Box, Set, LTR)."
            )

            payload = {
                "contents": [
                    {
                        "parts": [
                            {"text": prompt},
                            {"inline_data": {"mime_type": mime_type, "data": b64_data}},
                        ]
                    }
                ],
                "generationConfig": {"response_mime_type": "application/json"},
            }
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}"
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=45) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
                parsed = json.loads(raw_text)
                if isinstance(parsed, list) and parsed:
                    parsed = parsed[0]
                parsed["items"] = [it for it in (parsed.get("items") or []) if not is_non_stock_charge(it.get("item_name", ""))]
                parsed["ocr_source"] = "gemini_ai"
                return parsed
        except Exception as e:
            logger.warning(f"Gemini OCR failed, falling back: {e}")

    if ext == ".pdf":
        try:
            return parse_pdf_text_deterministically(file_path)
        except Exception as e:
            logger.warning(f"PDF text parse failed: {e}")

    return {
        "vendor_name": "",
        "vendor_gst": "",
        "invoice_number": "",
        "invoice_date": "",
        "gst_type": "CGST_SGST",
        "gst_percent": 18.0,
        "cgst_amount": 0.0,
        "sgst_amount": 0.0,
        "igst_amount": 0.0,
        "freight_charges": 0.0,
        "packing_charges": 0.0,
        "other_charges": 0.0,
        "other_charges_label": "",
        "round_off": 0.0,
        "subtotal": 0.0,
        "gst_amount": 0.0,
        "total_amount": 0.0,
        "items": [],
        "ocr_source": "manual_entry_required",
    }
