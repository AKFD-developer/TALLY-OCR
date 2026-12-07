"use client";
import { useEffect, useState } from "react";
import { Plus, Printer, Trash2 } from "lucide-react";
import { apiFetch, formatINR } from "@/lib/api";

export default function ProformaInvoicesTab({ boms = [] }) {
  const [pis, setPis] = useState([]);
  const [piNumber, setPiNumber] = useState("");
  const [piDate, setPiDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [customerName, setCustomerName] = useState("");
  const [customerGst, setCustomerGst] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [packing, setPacking] = useState(0);
  const [freight, setFreight] = useState(0);
  const [installation, setInstallation] = useState(0);
  const [gstPercent, setGstPercent] = useState(18);
  const [advance, setAdvance] = useState(0);
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState([{ product_name: "", hsn_code: "", quantity: 1, unit: "pcs", rate: 0 }]);
  const [saving, setSaving] = useState(false);

  async function loadPIs() {
    const [listRes, nextRes] = await Promise.all([
      apiFetch("/api/proforma"),
      apiFetch("/api/proforma/next-number"),
    ]);
    setPis(listRes.proforma_invoices || []);
    setPiNumber(nextRes.pi_number || "");
  }

  useEffect(() => {
    loadPIs();
  }, []);

  function updateItem(idx, field, val) {
    const next = [...items];
    next[idx] = { ...next[idx], [field]: val };
    if (field === "product_name") {
      const bom = boms.find((b) => b.product_name.toLowerCase() === String(val).toLowerCase());
      if (bom) {
        next[idx].unit = bom.base_unit || "pcs";
        if (!next[idx].rate && bom.suggested_selling_price) {
          next[idx].rate = bom.suggested_selling_price;
        }
      }
    }
    setItems(next);
  }

  const itemsTotal = items.reduce((s, i) => s + Number(i.quantity || 0) * Number(i.rate || 0), 0);
  const subtotal = itemsTotal + Number(packing || 0) + Number(freight || 0) + Number(installation || 0);
  const gstAmt = (subtotal * Number(gstPercent || 0)) / 100;
  const grandTotal = subtotal + gstAmt;
  const balanceDue = Math.max(0, grandTotal - Number(advance || 0));

  async function handleCreate(e) {
    e.preventDefault();
    const valid = items.filter((i) => i.product_name.trim());
    if (!valid.length) return alert("Add at least one product.");
    setSaving(true);
    try {
      await apiFetch("/api/proforma", {
        method: "POST",
        body: JSON.stringify({
          pi_number: piNumber,
          pi_date: piDate,
          customer_name: customerName,
          customer_gst: customerGst,
          customer_phone: customerPhone,
          customer_address: customerAddress,
          packing_charges: Number(packing || 0),
          freight_charges: Number(freight || 0),
          installation_charges: Number(installation || 0),
          gst_percent: Number(gstPercent || 0),
          advance_amount: Number(advance || 0),
          notes,
          items: valid.map((i) => ({
            product_name: i.product_name,
            hsn_code: i.hsn_code,
            quantity: Number(i.quantity),
            unit: i.unit,
            rate: Number(i.rate),
          })),
        }),
      });
      setCustomerName("");
      setCustomerGst("");
      setCustomerPhone("");
      setCustomerAddress("");
      setPacking(0);
      setFreight(0);
      setInstallation(0);
      setAdvance(0);
      setNotes("");
      setItems([{ product_name: "", hsn_code: "", quantity: 1, unit: "pcs", rate: 0 }]);
      await loadPIs();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (!confirm("Delete this Proforma Invoice?")) return;
    await apiFetch(`/api/proforma/${id}`, { method: "DELETE" });
    loadPIs();
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm no-print">
        <h3 className="text-base font-bold text-slate-900">Create Proforma Invoice (PI)</h3>
        <form onSubmit={handleCreate} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600">PI Number</label>
              <input value={piNumber} onChange={(e) => setPiNumber(e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">PI Date</label>
              <input type="date" value={piDate} onChange={(e) => setPiDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Customer / Party Name</label>
              <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} required placeholder="Client name..." className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Customer GSTIN</label>
              <input value={customerGst} onChange={(e) => setCustomerGst(e.target.value)} placeholder="Optional" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2">Product (Auto-fills Suggested Price from Costing)</th>
                  <th className="px-3 py-2 w-24">HSN</th>
                  <th className="px-3 py-2 w-20">Qty</th>
                  <th className="px-3 py-2 w-20">Unit</th>
                  <th className="px-3 py-2 w-28">Rate (₹)</th>
                  <th className="px-3 py-2 w-28 text-right">Amount</th>
                  <th className="px-3 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="p-2">
                      <input
                        list="pi-bom-products"
                        value={it.product_name}
                        onChange={(e) => updateItem(idx, "product_name", e.target.value)}
                        placeholder="Product name..."
                        className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
                      />
                    </td>
                    <td className="p-2">
                      <input value={it.hsn_code} onChange={(e) => updateItem(idx, "hsn_code", e.target.value)} className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
                    </td>
                    <td className="p-2">
                      <input type="number" step="any" value={it.quantity} onChange={(e) => updateItem(idx, "quantity", e.target.value)} className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
                    </td>
                    <td className="p-2">
                      <input value={it.unit} onChange={(e) => updateItem(idx, "unit", e.target.value)} className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
                    </td>
                    <td className="p-2">
                      <input type="number" step="any" value={it.rate} onChange={(e) => updateItem(idx, "rate", e.target.value)} className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
                    </td>
                    <td className="p-2 text-right font-medium">{formatINR(Number(it.quantity || 0) * Number(it.rate || 0))}</td>
                    <td className="p-2 text-center">
                      {items.length > 1 && (
                        <button type="button" onClick={() => setItems(items.filter((_, i) => i !== idx))} className="text-rose-500">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <datalist id="pi-bom-products">
              {boms.map((b) => (
                <option key={b.bom_id} value={b.product_name} />
              ))}
            </datalist>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Packing (₹)</label>
              <input type="number" value={packing} onChange={(e) => setPacking(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Freight (₹)</label>
              <input type="number" value={freight} onChange={(e) => setFreight(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Installation (₹)</label>
              <input type="number" value={installation} onChange={(e) => setInstallation(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">GST %</label>
              <input type="number" value={gstPercent} onChange={(e) => setGstPercent(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Advance Received (₹)</label>
              <input type="number" value={advance} onChange={(e) => setAdvance(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm" />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-4">
            <button
              type="button"
              onClick={() => setItems([...items, { product_name: "", hsn_code: "", quantity: 1, unit: "pcs", rate: 0 }])}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" /> Add Product
            </button>
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <span>Grand Total: <strong className="text-indigo-700">{formatINR(grandTotal)}</strong></span>
              <span>Balance Due: <strong className="text-emerald-700">{formatINR(balanceDue)}</strong></span>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Proforma Invoice"}
              </button>
            </div>
          </div>
        </form>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">Proforma Invoices ({pis.length})</h3>
          <button onClick={() => window.print()} className="no-print inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <Printer className="h-4 w-4" /> Print List
          </button>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-3 py-2">PI #</th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Customer</th>
                <th className="px-3 py-2">Products</th>
                <th className="px-3 py-2 text-right">Grand Total</th>
                <th className="px-3 py-2 text-right">Balance Due</th>
                <th className="px-3 py-2 no-print"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pis.map((pi) => (
                <tr key={pi.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 font-semibold text-slate-900">{pi.pi_number}</td>
                  <td className="px-3 py-2.5 text-slate-600">{pi.pi_date}</td>
                  <td className="px-3 py-2.5 font-medium">{pi.customer_name}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-600">
                    {pi.items.map((i) => `${i.product_name} (${i.quantity} ${i.unit})`).join(", ")}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold">{formatINR(pi.grand_total)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">{formatINR(pi.balance_due)}</td>
                  <td className="px-3 py-2.5 text-right no-print">
                    <button onClick={() => handleDelete(pi.id)} className="text-slate-400 hover:text-rose-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {!pis.length && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">No Proforma Invoices yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
