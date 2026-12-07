from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ProductBom, ProductBomComponent, StockItem, StockMovement
from app.services.costing_service import calculate_product_costing
from app.services.tally_service import push_manufacturing_journal_to_tally

router = APIRouter(prefix="/api/boms", tags=["boms-and-costing"])


class BomComponentIn(BaseModel):
    item_name: str
    quantity: float = 1.0
    unit: str = "pcs"
    wastage_percent: float = 0.0
    department: str = "store"
    godown: str = "Store"


class BomCreate(BaseModel):
    product_name: str
    bom_name: str = "Standard BOM"
    base_quantity: float = 1.0
    base_unit: str = "pcs"
    parent_group: str = "Finished Goods"
    labour_cost: float = 0.0
    packing_cost: float = 0.0
    other_cost: float = 0.0
    overhead_percent: float = 10.0
    target_margin_percent: float = 20.0
    components: List[BomComponentIn]


class ProduceRequest(BaseModel):
    quantity: float = 1.0
    date_str: Optional[str] = None
    push_to_tally: bool = True
    narration: Optional[str] = ""


@router.get("")
def list_boms_with_costing(db: Session = Depends(get_db)):
    boms = db.query(ProductBom).order_by(ProductBom.product_name.asc()).all()
    return {"boms": [calculate_product_costing(db, b) for b in boms]}


@router.post("", status_code=201)
def save_bom(payload: BomCreate, db: Session = Depends(get_db)):
    prod_name = payload.product_name.strip()
    if not prod_name:
        raise HTTPException(status_code=400, detail="Product name is required.")

    bom = db.query(ProductBom).filter(ProductBom.product_name == prod_name).first()
    if not bom:
        bom = ProductBom(product_name=prod_name, source="MANUAL")
        db.add(bom)
        db.flush()
    else:
        bom.components.clear()
        db.flush()

    bom.bom_name = payload.bom_name.strip() or "Standard BOM"
    bom.base_quantity = float(payload.base_quantity or 1.0)
    bom.base_unit = payload.base_unit.strip() or "pcs"
    bom.parent_group = payload.parent_group.strip() or "Finished Goods"
    bom.labour_cost = float(payload.labour_cost or 0.0)
    bom.packing_cost = float(payload.packing_cost or 0.0)
    bom.other_cost = float(payload.other_cost or 0.0)
    bom.overhead_percent = float(payload.overhead_percent or 0.0)
    bom.target_margin_percent = float(payload.target_margin_percent or 0.0)

    for c in payload.components:
        if not c.item_name.strip():
            continue
        bom.components.append(
            ProductBomComponent(
                item_name=c.item_name.strip(),
                quantity=float(c.quantity or 0.0),
                unit=c.unit.strip() or "pcs",
                wastage_percent=float(c.wastage_percent or 0.0),
                department=c.department.strip() or "store",
                godown=c.godown.strip() or "Store",
            )
        )

    db.commit()
    db.refresh(bom)
    return calculate_product_costing(db, bom)


@router.post("/{bom_id}/produce")
def produce_from_bom(bom_id: str, payload: ProduceRequest, db: Session = Depends(get_db)):
    bom = db.query(ProductBom).filter(ProductBom.id == bom_id).first()
    if not bom:
        raise HTTPException(status_code=404, detail="Product BOM not found.")

    prod_qty = float(payload.quantity or 1.0)
    if prod_qty <= 0:
        raise HTTPException(status_code=400, detail="Production quantity must be greater than 0.")

    costing = calculate_product_costing(db, bom)
    scale = prod_qty / (float(bom.base_quantity or 1.0) or 1.0)

    tally_components = []
    for m in costing["materials"]:
        used_qty = round(m["effective_quantity"] * scale, 4)
        st = db.query(StockItem).filter(StockItem.name == m["item_name"]).first()
        if st:
            st.stock_quantity = round(max(0.0, float(st.stock_quantity or 0.0) - used_qty), 4)
        db.add(
            StockMovement(
                stock_item_id=st.id if st else None,
                item_name=m["item_name"],
                movement_type="PRODUCTION",
                quantity=-used_qty,
                unit=m["unit"],
                rate=m["unit_rate"],
                reference_type="PRODUCTION",
                reference_no=bom.product_name,
                notes=f"Consumed for {prod_qty} {bom.base_unit} of {bom.product_name}",
            )
        )
        tally_components.append(
            {
                "item_name": m["item_name"],
                "quantity": used_qty,
                "unit": m["unit"],
                "rate": m["unit_rate"],
                "godown": m.get("godown") or "Store",
            }
        )

    # Add produced finished good to stock
    fg = db.query(StockItem).filter(StockItem.name == bom.product_name).first()
    if not fg:
        fg = StockItem(
            name=bom.product_name,
            stock_quantity=prod_qty,
            unit=bom.base_unit,
            category="Finished Good",
            tally_parent=bom.parent_group or "Finished Goods",
            valuation_rate=costing["unit_cost"],
            rate_source="BOM Production Cost",
        )
        db.add(fg)
    else:
        fg.stock_quantity = round(float(fg.stock_quantity or 0.0) + prod_qty, 4)
        fg.valuation_rate = costing["unit_cost"]
        fg.rate_source = "BOM Production Cost"

    tally_result = None
    if payload.push_to_tally:
        tally_result = push_manufacturing_journal_to_tally(
            product_name=bom.product_name,
            produced_qty=prod_qty,
            produced_unit=bom.base_unit,
            components=tally_components,
            date_str=payload.date_str,
            narration=payload.narration or f"Produced {prod_qty} {bom.base_unit} of {bom.product_name}",
        )

    db.commit()
    return {
        "success": True,
        "produced_quantity": prod_qty,
        "unit_cost": costing["unit_cost"],
        "total_batch_cost": round(costing["unit_cost"] * prod_qty, 2),
        "tally_result": tally_result,
    }


@router.delete("/{bom_id}")
def delete_bom(bom_id: str, db: Session = Depends(get_db)):
    bom = db.query(ProductBom).filter(ProductBom.id == bom_id).first()
    if not bom:
        raise HTTPException(status_code=404, detail="Product BOM not found.")
    db.delete(bom)
    db.commit()
    return {"deleted": True}
