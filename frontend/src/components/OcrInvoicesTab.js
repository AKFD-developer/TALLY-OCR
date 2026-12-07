"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, FileUp, Link2, Plus, Send, Trash2 } from "lucide-react";
import { apiFetch, formatINR } from "@/lib/api";

export default function OcrInvoicesTab({ onChanged }) {
  const [invoices, setInvoices] = useState([]);
  const [pos, setPos] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);

  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [vendorName, setVendorName] = useState("");
  const [vendorGst, setVendorGst] = useState("");
  const [poId, setPoId] = useState("");
  const [stockGroup, setStockGroup] = useState("STORE");
  const [subtotal, setSubtotal] = useState(0);
  const [gstAmount, setGstAmount] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [filePath, setFilePath] = useState("");
  const [ocrSource, setOcrSource] = useState("");
  const [updateStock, setUpdateStock] = useState(true);
  const [pushToTally, setPushToTally] = useState(true);
  const [items, setItems] = useState([{ item_name: "", quantity: 1, unit: "pcs", rate: 0, total: 0 }]);

  async function loadData() {
    const [invRes, poRes] = await Promise.all([
      apiFetch("/api/invoices"),
      apiFetch("/api/purchase-orders"),
    ]);
    setInvoices(invRes.invoices || []);
    setPos(poRes.purchase_orders || []);
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanning(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const data = await apiFetch("/api/invoices/scan", { method: "POST", body: fd });
      setVendorName(data.vendor_name || "");
      setVendorGst(data.vendor_gst || "");
      setInvoiceNumber(data.invoice_number || "");
      if (data.invoice_date) setInvoiceDate(data.invoice_date);
      setSubtotal(data.subtotal || 0);
      setGstAmount(data.gst_amount || 0);
      setTotalAmount(data.total_amount || 0);
      setFilePath(data.file_path || "");
      setOcrSource(data.ocr_source || "");
      if (data.suggested_po?.id) setPoId(data.suggested_po.id);
      if (data.items?.length) {
        setItems(data.items);
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setScanning(false);
    }
  }

  function updateItem(idx, field, val) {
    const next = [...items];
    next[idx] = { ...next[idx], [field]: val };
    if (field === "quantity" || field === "rate") {
      next[idx].total = Number(next[idx].quantity || 0) * Number(next[idx].rate || 0);
    }
    setItems(next);
    const sub = next.reduce((s, i) => s + Number(i.total || 0), 0);
    setSubtotal(sub);
    setTotalAmount(sub + Number(gstAmount || 0));
  }

  async function handleSave(e) {
    e.preventDefault();
    const valid = items.filter((i) => i.item_name.trim());
    if (!valid.length) return alert("Add at least one line item.");
    setSaving(true);
    try {
      const selectedPo = pos.find((p) => p.id === poId);
      await apiFetch("/api/invoices", {
        method: "POST",
        body: JSON.stringify({
          invoice_number: invoiceNumber,
          invoice_date: invoiceDate,
          vendor_name: vendorName,
          vendor_gst: vendorGst,
          po_id: poId || null,
          po_number: selectedPo?.po_number || "",
          stock_group: stockGroup,
          subtotal: Number(subtotal || 0),
          gst_amount: Number(gstAmount || 0),
          total_amount: Number(totalAmount || 0),
          file_path: filePath || null,
          update_stock: updateStock,
          push_to_tally: pushToTally,
          items: valid.map((i) => ({
            item_name: i.item_name,
            quantity: Number(i.quantity || 0),
            unit: i.unit || "pcs",
            rate: Number(i.rate || 0),
            total: Number(i.total || 0),
          })),
        }),
      });
      setInvoiceNumber("");
      setVendorName("");
      setVendorGst("");
      setPoId("");
      setSubtotal(0);
      setGstAmount(0);
      setTotalAmount(0);
      setFilePath("");
      setItems([{ item_name: "", quantity: 1, unit: "pcs", rate: 0, total: 0 }]);
      await loadData();
      onChanged?.();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handlePush(id) {
    const res = await apiFetch(`/api/invoices/${id}/push-to-tally`, { method: "POST" });
    alert(res.message);
    loadData();
  }

  const linkedPo = pos.find((p) => p.id === poId);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">OCR Invoice Scanning &rarr; Link to PO &rarr; Push to Tally</h3>
            <p className="text-xs text-slate-500">Upload a supplier bill (PDF/Image), link it to a PO, update stock &amp; costing, and post Purchase Voucher to Tally.</p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">
            <FileUp className="h-4 w-4" />
            {scanning ? "Scanning Invoice..." : "Upload & Scan Invoice (OCR)"}
            <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        {ocrSource && (
          <div className="mt-3 rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
            OCR Mode: <strong>{ocrSource}</strong> {filePath ? `• File saved` : ""}
          </div>
        )}

        <form onSubmit={handleSave} className="mt-4 space-y-4 border-t pt-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Invoice Number</label>
              <input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Invoice Date</label>
              <input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Vendor Name</label>
              <input value={vendorName} onChange={(e) => setVendorName(e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">Link to Purchase Order (PO)</label>
              <select value={poId} onChange={(e) => setPoId(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm">
                <option value="">-- No PO Linked --</option>
                {pos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.po_number} - {p.supplier_name} ({formatINR(p.grand_total)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {linkedPo && (
            <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
              <div className="flex items-center gap-1.5 font-semibold">
                <Link2 className="h-4 w-4" /> Linked PO: {linkedPo.po_number} ({linkedPo.supplier_name})
              </div>
              <div className="mt-1">
                Ordered Items: {linkedPo.items.map((i) => `${i.item_name} (${i.received_quantity}/${i.quantity} ${i.unit} @ ${formatINR(i.rate)})`).join(" | ")}
              </div>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2">Item Name</th>
                  <th className="px-3 py-2 w-24">Qty</th>
                  <th className="px-3 py-2 w-24">Unit</th>
                  <th className="px-3 py-2 w-28">Rate (₹)</th>
                  <th className="px-3 py-2 w-32 text-right">Line Total</th>
                  <th className="px-3 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="p-2">
                      <input value={it.item_name} onChange={(e) => updateItem(idx, "item_name", e.target.value)} className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm" />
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
                    <td className="p-2 text-right font-medium">{formatINR(it.total)}</td>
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
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setItems([...items, { item_name: "", quantity: 1, unit: "pcs", rate: 0, total: 0 }])}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" /> Add Item
            </button>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <div>
                <span className="text-xs text-slate-500">Stock Group: </span>
                <select value={stockGroup} onChange={(e) => setStockGroup(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1 text-xs">
                  <option value="STORE">STORE</option>
                  <option value="Wood Department">Wood Department</option>
                  <option value="Parts">Parts</option>
                </select>
              </div>
              <div>
                <span className="text-xs text-slate-500">Total (₹): </span>
                <input type="number" step="any" value={totalAmount} onChange={(e) => setTotalAmount(e.target.value)} className="w-28 rounded-md border border-slate-300 px-2 py-1 text-sm font-bold" />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-4">
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={updateStock} onChange={(e) => setUpdateStock(e.target.checked)} className="h-4 w-4" />
                Update Stock &amp; Weighted Avg Costing
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={pushToTally} onChange={(e) => setPushToTally(e.target.checked)} className="h-4 w-4" />
                Push Purchase Voucher to Tally (with PO Ref)
              </label>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? "Processing..." : "Save Invoice & Sync"}
            </button>
          </div>
        </form>
      </div>

      {/* Saved Invoices */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-900">Processed Purchase Invoices ({invoices.length})</h3>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-3 py-2">Invoice #</th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Vendor</th>
                <th className="px-3 py-2">Linked PO</th>
                <th className="px-3 py-2 text-right">Amount</th>
                <th className="px-3 py-2">Tally</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2.5 font-semibold">{inv.invoice_number}</td>
                  <td className="px-3 py-2.5 text-slate-600">{inv.invoice_date}</td>
                  <td className="px-3 py-2.5">{inv.vendor_name}</td>
                  <td className="px-3 py-2.5 text-xs font-medium text-indigo-700">{inv.po_number || "-"}</td>
                  <td className="px-3 py-2.5 text-right font-semibold">{formatINR(inv.total_amount)}</td>
                  <td className="px-3 py-2.5">
                    {inv.tally_synced ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" /> Synced
                      </span>
                    ) : (
                      <button
                        onClick={() => handlePush(inv.id)}
                        title={inv.tally_error || "Push to Tally"}
                        className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        <Send className="h-3 w-3" /> Push to Tally
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!invoices.length && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">No invoices scanned or saved yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
