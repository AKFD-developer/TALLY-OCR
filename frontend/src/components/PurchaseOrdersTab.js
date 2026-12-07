"use client";
import { useEffect, useState } from "react";
import { Plus, RefreshCw, Send, Trash2, CheckCircle2, AlertCircle } from "lucide-react";
import { apiFetch, formatINR } from "@/lib/api";

export default function PurchaseOrdersTab({ stockItems }) {
  const [pos, setPos] = useState([]);
  const [tallyPos, setTallyPos] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [viewMode, setViewMode] = useState("local"); // local | tally
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);

  const [poNumber, setPoNumber] = useState("");
  const [poDate, setPoDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [supplierName, setSupplierName] = useState("");
  const [supplierGst, setSupplierGst] = useState("");
  const [orderedFor, setOrderedFor] = useState("");
  const [gstPercent, setGstPercent] = useState(18);
  const [remarks, setRemarks] = useState("");
  const [pushToTally, setPushToTally] = useState(true);
  const [items, setItems] = useState([{ item_name: "", quantity: 1, unit: "pcs", rate: 0 }]);

  async function loadData() {
    setLoading(true);
    try {
      const [poRes, nextRes, supRes] = await Promise.all([
        apiFetch("/api/purchase-orders"),
        apiFetch("/api/purchase-orders/next-number"),
        apiFetch("/api/tally/suppliers").catch(() => ({ suppliers: [] })),
      ]);
      setPos(poRes.purchase_orders || []);
      setPoNumber(nextRes.po_number || "");
      setSuppliers(supRes.suppliers || []);
    } finally {
      setLoading(false);
    }
  }

  async function loadTallyPos() {
    setLoading(true);
    try {
      const res = await apiFetch("/api/purchase-orders/tally?refresh=true");
      setTallyPos(res.purchase_orders || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  function addItemRow() {
    setItems([...items, { item_name: "", quantity: 1, unit: "pcs", rate: 0 }]);
  }

  function updateItem(idx, field, val) {
    const next = [...items];
    next[idx] = { ...next[idx], [field]: val };
    if (field === "item_name") {
      const match = stockItems.find((s) => s.name.toLowerCase() === String(val).toLowerCase());
      if (match) {
        next[idx].unit = match.unit || "pcs";
        if (!next[idx].rate && match.valuation_rate) next[idx].rate = match.valuation_rate;
      }
    }
    setItems(next);
  }

  function handleSupplierPick(name) {
    setSupplierName(name);
    const match = suppliers.find((s) => s.name.toLowerCase() === name.toLowerCase());
    if (match?.gst) setSupplierGst(match.gst);
  }

  const subtotal = items.reduce((acc, it) => acc + Number(it.quantity || 0) * Number(it.rate || 0), 0);
  const gstAmount = (subtotal * Number(gstPercent || 0)) / 100;
  const grandTotal = subtotal + gstAmount;

  async function handleCreatePO(e) {
    e.preventDefault();
    const validItems = items.filter((i) => i.item_name.trim());
    if (!validItems.length) return alert("Add at least one item.");
    setCreating(true);
    try {
      await apiFetch("/api/purchase-orders", {
        method: "POST",
        body: JSON.stringify({
          po_number: poNumber,
          po_date: poDate,
          supplier_name: supplierName,
          supplier_gst: supplierGst,
          ordered_for: orderedFor,
          gst_percent: Number(gstPercent),
          remarks,
          push_to_tally: pushToTally,
          items: validItems.map((i) => ({
            item_name: i.item_name,
            quantity: Number(i.quantity),
            unit: i.unit,
            rate: Number(i.rate),
          })),
        }),
      });
      setSupplierName("");
      setSupplierGst("");
      setOrderedFor("");
      setRemarks("");
      setItems([{ item_name: "", quantity: 1, unit: "pcs", rate: 0 }]);
      await loadData();
    } catch (err) {
      alert(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function handlePushToTally(poId) {
    try {
      const res = await apiFetch(`/api/purchase-orders/${poId}/push-to-tally`, { method: "POST" });
      alert(res.message);
      loadData();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleDelete(poId) {
    if (!confirm("Delete this Purchase Order?")) return;
    await apiFetch(`/api/purchase-orders/${poId}`, { method: "DELETE" });
    loadData();
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-900">Create Purchase Order (PO)</h3>
        <form onSubmit={handleCreatePO} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600">PO Number</label>
              <input
                value={poNumber}
                onChange={(e) => setPoNumber(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">PO Date</label>
              <input
                type="date"
                value={poDate}
                onChange={(e) => setPoDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Supplier (Tally Ledger)</label>
              <input
                list="tally-suppliers-list"
                value={supplierName}
                onChange={(e) => handleSupplierPick(e.target.value)}
                required
                placeholder="Search or enter supplier..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <datalist id="tally-suppliers-list">
                {suppliers.map((s) => (
                  <option key={s.name} value={s.name} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Supplier GSTIN</label>
              <input
                value={supplierGst}
                onChange={(e) => setSupplierGst(e.target.value)}
                placeholder="Optional"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2">Item (Stock / Tally)</th>
                  <th className="px-3 py-2 w-24">Qty</th>
                  <th className="px-3 py-2 w-24">Unit</th>
                  <th className="px-3 py-2 w-32">Rate (₹)</th>
                  <th className="px-3 py-2 w-32 text-right">Amount</th>
                  <th className="px-3 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="p-2">
                      <input
                        list="po-stock-items"
                        value={it.item_name}
                        onChange={(e) => updateItem(idx, "item_name", e.target.value)}
                        placeholder="Select or type item..."
                        className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        step="any"
                        value={it.quantity}
                        onChange={(e) => updateItem(idx, "quantity", e.target.value)}
                        className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        value={it.unit}
                        onChange={(e) => updateItem(idx, "unit", e.target.value)}
                        className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        step="any"
                        value={it.rate}
                        onChange={(e) => updateItem(idx, "rate", e.target.value)}
                        className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
                      />
                    </td>
                    <td className="p-2 text-right font-medium text-slate-800">
                      {formatINR(Number(it.quantity || 0) * Number(it.rate || 0))}
                    </td>
                    <td className="p-2 text-center">
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setItems(items.filter((_, i) => i !== idx))}
                          className="text-rose-500 hover:text-rose-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <datalist id="po-stock-items">
              {stockItems.map((s) => (
                <option key={s.id} value={s.name} />
              ))}
            </datalist>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={addItemRow}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" /> Add Item
            </button>

            <div className="flex flex-wrap items-center gap-4 text-sm">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600">GST %</span>
                <input
                  type="number"
                  value={gstPercent}
                  onChange={(e) => setGstPercent(e.target.value)}
                  className="w-16 rounded-md border border-slate-300 px-2 py-1 text-sm"
                />
              </div>
              <div className="text-slate-600">Subtotal: <span className="font-semibold text-slate-900">{formatINR(subtotal)}</span></div>
              <div className="text-slate-600">Grand Total: <span className="font-bold text-indigo-700">{formatINR(grandTotal)}</span></div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-4">
            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={pushToTally}
                onChange={(e) => setPushToTally(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Push Purchase Order directly to Tally Prime
            </label>
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
            >
              {creating ? "Creating PO..." : "Save Purchase Order"}
            </button>
          </div>
        </form>
      </div>

      {/* PO List */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              onClick={() => setViewMode("local")}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${viewMode === "local" ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"}`}
            >
              App POs ({pos.length})
            </button>
            <button
              onClick={() => {
                setViewMode("tally");
                loadTallyPos();
              }}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${viewMode === "tally" ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"}`}
            >
              Live Tally POs
            </button>
          </div>
          <button
            onClick={viewMode === "local" ? loadData : loadTallyPos}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>

        <div className="mt-4 overflow-x-auto">
          {viewMode === "local" ? (
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2">PO #</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Supplier</th>
                  <th className="px-3 py-2">Items / Received</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Tally</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pos.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-semibold text-slate-900">{po.po_number}</td>
                    <td className="px-3 py-2.5 text-slate-600">{po.po_date}</td>
                    <td className="px-3 py-2.5 font-medium text-slate-800">{po.supplier_name}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">
                      {po.items.map((i) => `${i.item_name} (${i.received_quantity}/${i.quantity} ${i.unit})`).join(", ")}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold">{formatINR(po.grand_total)}</td>
                    <td className="px-3 py-2.5">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        {po.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      {po.tally_synced ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" /> Synced
                        </span>
                      ) : (
                        <button
                          onClick={() => handlePushToTally(po.id)}
                          title={po.tally_error || "Push to Tally"}
                          className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          <Send className="h-3 w-3" /> Push
                        </button>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button onClick={() => handleDelete(po.id)} className="text-slate-400 hover:text-rose-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                {!pos.length && (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-slate-500">
                      No Purchase Orders yet. Create one above.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2">PO #</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Supplier</th>
                  <th className="px-3 py-2">Items</th>
                  <th className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tallyPos.map((po, i) => (
                  <tr key={i}>
                    <td className="px-3 py-2 font-semibold">{po.po_number}</td>
                    <td className="px-3 py-2 text-slate-600">{po.po_date}</td>
                    <td className="px-3 py-2">{po.supplier_name}</td>
                    <td className="px-3 py-2 text-xs text-slate-600">
                      {po.items?.map((it) => `${it.item_name} (${it.quantity} ${it.unit})`).join(", ")}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">{formatINR(po.total_amount)}</td>
                  </tr>
                ))}
                {!tallyPos.length && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      <AlertCircle className="mx-auto mb-1 h-5 w-5 text-slate-400" />
                      No Purchase Orders fetched from Tally (or Tally is offline).
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
