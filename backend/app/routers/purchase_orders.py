from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import PurchaseOrder, PurchaseOrderItem
from app.services.tally_service import create_tally_purchase_order, fetch_tally_purchase_orders

router = APIRouter(prefix="/api/purchase-orders", tags=["purchase-orders"])


class POItemIn(BaseModel):
    item_name: str
    description: Optional[str] = ""
    quantity: float = 1.0
    unit: str = "pcs"
    rate: float = 0.0
    gst_percent: Optional[float] = None


class POCreate(BaseModel):
    po_number: Optional[str] = None
    po_date: Optional[str] = None
    supplier_name: str
    supplier_gst: Optional[str] = ""
    supplier_address: Optional[str] = ""
    supplier_phone: Optional[str] = ""
    supplier_state: Optional[str] = ""
    ordered_for: Optional[str] = ""
    delivery_terms: Optional[str] = ""
    payment_terms: Optional[str] = ""
    remarks: Optional[str] = ""
    gst_percent: float = 18.0
    push_to_tally: bool = True
    items: List[POItemIn]


def next_po_number(db: Session) -> str:
    year = datetime.now().year
    prefix = f"PO-{year}-"
    rows = db.query(PurchaseOrder.po_number).filter(PurchaseOrder.po_number.like(f"{prefix}%")).all()
    max_seq = 0
    for (num,) in rows:
        try:
            seq = int(num.split("-")[-1])
            max_seq = max(max_seq, seq)
        except Exception:
            pass
    return f"{prefix}{max_seq + 1:04d}"


def serialize_po(po: PurchaseOrder) -> dict:
    return {
        "id": po.id,
        "po_number": po.po_number,
        "po_date": po.po_date,
        "supplier_name": po.supplier_name,
        "supplier_gst": po.supplier_gst,
        "supplier_address": po.supplier_address,
        "supplier_phone": po.supplier_phone,
        "supplier_state": po.supplier_state,
        "ordered_for": po.ordered_for,
        "delivery_terms": po.delivery_terms,
        "payment_terms": po.payment_terms,
        "remarks": po.remarks,
        "gst_percent": po.gst_percent,
        "subtotal": po.subtotal,
        "gst_amount": po.gst_amount,
        "grand_total": po.grand_total,
        "status": po.status,
        "tally_synced": po.tally_synced,
        "tally_voucher_number": po.tally_voucher_number,
        "tally_error": po.tally_error,
        "created_at": po.created_at.isoformat() if po.created_at else None,
        "items": [
            {
                "id": it.id,
                "item_name": it.item_name,
                "description": it.description,
                "quantity": it.quantity,
                "received_quantity": it.received_quantity,
                "unit": it.unit,
                "rate": it.rate,
                "gst_percent": it.gst_percent,
                "amount": it.amount,
            }
            for it in po.items
        ],
    }


@router.get("/next-number")
def get_next_po_number(db: Session = Depends(get_db)):
    return {"po_number": next_po_number(db)}


@router.get("/tally")
def get_tally_pos(refresh: bool = False):
    try:
        return {"purchase_orders": fetch_tally_purchase_orders(force_refresh=refresh)}
    except Exception as e:
        return {"purchase_orders": [], "warning": f"Tally offline: {e}"}


@router.get("")
def list_purchase_orders(status: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(PurchaseOrder).order_by(PurchaseOrder.created_at.desc())
    if status:
        q = q.filter(PurchaseOrder.status == status)
    return {"purchase_orders": [serialize_po(p) for p in q.all()]}


@router.post("", status_code=201)
def create_purchase_order(payload: POCreate, db: Session = Depends(get_db)):
    if not payload.items:
        raise HTTPException(status_code=400, detail="At least one line item is required.")

    po_num = (payload.po_number or "").strip() or next_po_number(db)
    if db.query(PurchaseOrder).filter(PurchaseOrder.po_number == po_num).first():
        raise HTTPException(status_code=409, detail=f"PO Number {po_num} already exists.")

    po_date = (payload.po_date or "").strip() or datetime.now().strftime("%Y-%m-%d")
    subtotal = 0.0
    gst_total = 0.0
    po_items = []

    for it in payload.items:
        qty = float(it.quantity or 0)
        rate = float(it.rate or 0)
        amt = round(qty * rate, 2)
        item_gst = float(it.gst_percent if it.gst_percent is not None else payload.gst_percent)
        subtotal += amt
        gst_total += round(amt * (item_gst / 100.0), 2)
        po_items.append(
            PurchaseOrderItem(
                item_name=it.item_name.strip(),
                description=(it.description or "").strip(),
                quantity=qty,
                received_quantity=0.0,
                unit=it.unit.strip() or "pcs",
                rate=rate,
                gst_percent=item_gst,
                amount=amt,
            )
        )

    subtotal = round(subtotal, 2)
    gst_total = round(gst_total, 2)
    grand_total = round(subtotal + gst_total, 2)

    po = PurchaseOrder(
        po_number=po_num,
        po_date=po_date,
        supplier_name=payload.supplier_name.strip(),
        supplier_gst=(payload.supplier_gst or "").strip(),
        supplier_address=(payload.supplier_address or "").strip(),
        supplier_phone=(payload.supplier_phone or "").strip(),
        supplier_state=(payload.supplier_state or "").strip(),
        ordered_for=(payload.ordered_for or "").strip(),
        delivery_terms=(payload.delivery_terms or "").strip(),
        payment_terms=(payload.payment_terms or "").strip(),
        remarks=(payload.remarks or "").strip(),
        gst_percent=payload.gst_percent,
        subtotal=subtotal,
        gst_amount=gst_total,
        grand_total=grand_total,
        status="OPEN",
        items=po_items,
    )
    db.add(po)
    db.flush()

    if payload.push_to_tally:
        res = create_tally_purchase_order(
            {
                "po_number": po.po_number,
                "po_date": po.po_date,
                "supplier_name": po.supplier_name,
                "ordered_for": po.ordered_for,
                "remarks": po.remarks,
                "items": [
                    {
                        "item_name": i.item_name,
                        "quantity": i.quantity,
                        "unit": i.unit,
                        "rate": i.rate,
                        "amount": i.amount,
                    }
                    for i in po.items
                ],
            }
        )
        po.tally_synced = bool(res.get("success"))
        po.tally_voucher_number = res.get("tally_voucher_number")
        po.tally_error = None if po.tally_synced else res.get("message")

    db.commit()
    db.refresh(po)
    return serialize_po(po)


@router.post("/{po_id}/push-to-tally")
def push_po_to_tally(po_id: str, db: Session = Depends(get_db)):
    po = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not po:
        raise HTTPException(status_code=404, detail="Purchase Order not found.")

    res = create_tally_purchase_order(
        {
            "po_number": po.po_number,
            "po_date": po.po_date,
            "supplier_name": po.supplier_name,
            "ordered_for": po.ordered_for,
            "remarks": po.remarks,
            "items": [
                {
                    "item_name": i.item_name,
                    "quantity": i.quantity,
                    "unit": i.unit,
                    "rate": i.rate,
                    "amount": i.amount,
                }
                for i in po.items
            ],
        }
    )
    po.tally_synced = bool(res.get("success"))
    po.tally_voucher_number = res.get("tally_voucher_number")
    po.tally_error = None if po.tally_synced else res.get("message")
    db.commit()
    return {"success": po.tally_synced, "message": res.get("message"), "po": serialize_po(po)}


@router.delete("/{po_id}")
def delete_purchase_order(po_id: str, db: Session = Depends(get_db)):
    po = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not po:
        raise HTTPException(status_code=404, detail="Purchase Order not found.")
    db.delete(po)
    db.commit()
    return {"deleted": True}
