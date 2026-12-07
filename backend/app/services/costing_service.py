from typing import Dict, List
from sqlalchemy.orm import Session

from app.models import ProductBom, StockItem


def update_stock_weighted_avg(
    db: Session,
    item_name: str,
    added_qty: float,
    unit_rate: float,
    unit: str = "pcs",
    tally_parent: str = "STORE",
    source: str = "Invoice Receipt",
) -> StockItem:
    """
    Updates or creates a StockItem and computes the new weighted-average valuation rate.
    """
    item = db.query(StockItem).filter(StockItem.name == item_name).first()
    if not item:
        item = StockItem(
            name=item_name,
            stock_quantity=max(0.0, added_qty),
            unit=unit or "pcs",
            category="Wood Material" if "wood" in tally_parent.lower() else ("Part" if "part" in tally_parent.lower() else "Material"),
            tally_parent=tally_parent or "STORE",
            valuation_rate=max(0.0, unit_rate),
            rate_source=source,
        )
        db.add(item)
        db.flush()
        return item

    old_qty = max(0.0, float(item.stock_quantity or 0.0))
    old_rate = max(0.0, float(item.valuation_rate or 0.0))
    new_qty = old_qty + added_qty

    if unit_rate > 0 and added_qty > 0:
        if old_qty > 0 and old_rate > 0:
            item.valuation_rate = round(((old_qty * old_rate) + (added_qty * unit_rate)) / new_qty, 2)
        else:
            item.valuation_rate = round(unit_rate, 2)
        item.rate_source = source

    item.stock_quantity = round(new_qty, 4)
    db.flush()
    return item


def calculate_product_costing(db: Session, bom: ProductBom) -> Dict:
    """
    Computes Material Costing and Total Product Costing for a ProductBom.
    """
    comp_names = [c.item_name for c in bom.components]
    stock_map = {
        s.name: s
        for s in db.query(StockItem).filter(StockItem.name.in_(comp_names)).all()
    } if comp_names else {}

    material_lines: List[dict] = []
    total_material_cost = 0.0

    for c in bom.components:
        st = stock_map.get(c.item_name)
        rate = float(st.valuation_rate or 0.0) if st else 0.0
        available_qty = float(st.stock_quantity or 0.0) if st else 0.0
        wastage_mult = 1.0 + (float(c.wastage_percent or 0.0) / 100.0)
        eff_qty = float(c.quantity or 0.0) * wastage_mult
        line_cost = round(eff_qty * rate, 2)
        total_material_cost += line_cost
        material_lines.append(
            {
                "id": c.id,
                "item_name": c.item_name,
                "quantity": c.quantity,
                "wastage_percent": c.wastage_percent,
                "effective_quantity": round(eff_qty, 4),
                "unit": c.unit,
                "unit_rate": round(rate, 2),
                "line_cost": line_cost,
                "available_stock": available_qty,
                "rate_source": st.rate_source if st else "Not in Stock",
                "godown": c.godown,
            }
        )

    total_material_cost = round(total_material_cost, 2)
    labour = round(float(bom.labour_cost or 0.0), 2)
    packing = round(float(bom.packing_cost or 0.0), 2)
    other = round(float(bom.other_cost or 0.0), 2)

    direct_cost = round(total_material_cost + labour + packing + other, 2)
    overhead_pct = float(bom.overhead_percent or 0.0)
    overhead_amount = round(direct_cost * (overhead_pct / 100.0), 2)
    total_cost = round(direct_cost + overhead_amount, 2)

    base_qty = float(bom.base_quantity or 1.0) or 1.0
    unit_cost = round(total_cost / base_qty, 2)
    margin_pct = float(bom.target_margin_percent or 0.0)
    suggested_price = round(unit_cost * (1.0 + margin_pct / 100.0), 2)

    return {
        "bom_id": bom.id,
        "product_name": bom.product_name,
        "bom_name": bom.bom_name,
        "base_quantity": base_qty,
        "base_unit": bom.base_unit,
        "parent_group": bom.parent_group,
        "source": bom.source,
        "material_cost": total_material_cost,
        "labour_cost": labour,
        "packing_cost": packing,
        "other_cost": other,
        "direct_cost": direct_cost,
        "overhead_percent": overhead_pct,
        "overhead_amount": overhead_amount,
        "total_cost": total_cost,
        "unit_cost": unit_cost,
        "target_margin_percent": margin_pct,
        "suggested_selling_price": suggested_price,
        "materials": material_lines,
    }
