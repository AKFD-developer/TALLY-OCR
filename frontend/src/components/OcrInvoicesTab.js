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
      <div className="border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-3">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-accent">OCR &amp; Voucher Sync</span>
            <h3 className="text-base font-semibold tracking-tight text-foreground">OCR Invoice Scanning &rarr; Link PO &rarr; Push to Tally</h3>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 bg-foreground px-4 py-2 font-mono text-xs font-medium text-surface transition-colors hover:bg-accent">
            <FileUp className="h-3.5 w-3.5" />
            {scanning ? "SCANNING..." : "UPLOAD & SCAN INVOICE"}
            <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        {ocrSource && (
          <div className="mt-3 border border-accent/40 bg-accent/5 px-3 py-2 font-mono text-xs text-foreground">
            OCR MODE: <strong>{ocrSource}</strong> {filePath ? "· FILE SAVED" : ""}
          </div>
        )}

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-muted">Invoice Number</label>
              <input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} required className="mt-1 w-full border border-border bg-background px-3 py-2 font-mono text-xs focus:border-foreground focus:outline-none" />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-muted">Invoice Date</label>
              <input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className="mt-1 w-full border border-border bg-background px-3 py-2 font-mono text-xs" />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-muted">Vendor Name</label>
              <input value={vendorName} onChange={(e) => setVendorName(e.target.value)} required className="mt-1 w-full border border-border bg-background px-3 py-2 text-sm focus:border-foreground focus:outline-none" />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-muted">Link to Purchase Order</label>
              <select value={poId} onChange={(e) => setPoId(e.target.value)} className="mt-1 w-full border border-border bg-background px-2.5 py-2 font-mono text-xs">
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
            <div className="border border-accent/40 bg-accent/5 p-3 font-mono text-xs text-foreground">
              <div className="flex items-center gap-1.5 font-semibold">
                <Link2 className="h-3.5 w-3.5 text-accent" /> LINKED PO: {linkedPo.po_number} ({linkedPo.supplier_name})
              </div>
              <div className="mt-1 text-[11px] text-muted">
                Ordered: {linkedPo.items.map((i) => `${i.item_name} (${i.received_quantity}/${i.quantity} ${i.unit} @ ${formatINR(i.rate)})`).join(" | ")}
              </div>
            </div>
          )}

          <div className="overflow-x-auto border border-border">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-background font-mono text-[10px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-3 py-2">Item Name</th>
                  <th className="px-3 py-2 w-24">Qty</th>
                  <th className="px-3 py-2 w-24">Unit</th>
                  <th className="px-3 py-2 w-28">Rate (₹)</th>
                  <th className="px-3 py-2 w-32 text-right">Line Total</th>
                  <th className="px-3 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="p-2">
                      <input value={it.item_name} onChange={(e) => updateItem(idx, "item_name", e.target.value)} className="w-full border border-border bg-background px-2.5 py-1.5 text-sm focus:border-foreground focus:outline-none" />
                    </td>
                    <td className="p-2">
                      <input type="number" step="any" value={it.quantity} onChange={(e) => updateItem(idx, "quantity", e.target.value)} className="w-full border border-border bg-background px-2 py-1.5 font-mono text-xs" />
                    </td>
                    <td className="p-2">
                      <input value={it.unit} onChange={(e) => updateItem(idx, "unit", e.target.value)} className="w-full border border-border bg-background px-2 py-1.5 font-mono text-xs" />
                    </td>
                    <td className="p-2">
                      <input type="number" step="any" value={it.rate} onChange={(e) => updateItem(idx, "rate", e.target.value)} className="w-full border border-border bg-background px-2 py-1.5 font-mono text-xs" />
                    </td>
                    <td className="p-2 text-right font-mono text-xs font-semibold">{formatINR(it.total)}</td>
                    <td className="p-2 text-center">
                      {items.length > 1 && (
                        <button type="button" onClick={() => setItems(items.filter((_, i) => i !== idx))} className="text-muted hover:text-accent">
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
              className="inline-flex items-center gap-1.5 border border-border bg-background px-3 py-1.5 font-mono text-[11px] font-medium text-foreground hover:border-foreground"
            >
              <Plus className="h-3.5 w-3.5" /> ADD ITEM
            </button>
            <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
              <div>
                <span className="text-muted">GROUP: </span>
                <select value={stockGroup} onChange={(e) => setStockGroup(e.target.value)} className="border border-border bg-background px-2 py-1 text-xs">
                  <option value="STORE">STORE</option>
                  <option value="Wood Department">Wood Department</option>
                  <option value="Parts">Parts</option>
                </select>
              </div>
              <div>
                <span className="text-muted">TOTAL (₹): </span>
                <input type="number" step="any" value={totalAmount} onChange={(e) => setTotalAmount(e.target.value)} className="w-28 border border-border bg-background px-2 py-1 text-xs font-semibold" />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
            <div className="flex flex-wrap gap-4 font-mono text-xs">
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={updateStock} onChange={(e) => setUpdateStock(e.target.checked)} className="h-4 w-4 accent-foreground" />
                Update Stock &amp; Costing
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={pushToTally} onChange={(e) => setPushToTally(e.target.checked)} className="h-4 w-4 accent-foreground" />
                Push Purchase Voucher to Tally
              </label>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="bg-foreground px-5 py-2 font-mono text-xs font-medium text-surface transition-colors hover:bg-accent disabled:opacity-50"
            >
              {saving ? "PROCESSING..." : "SAVE INVOICE & SYNC"}
            </button>
          </div>
        </form>
      </div>

      <div className="border border-border bg-surface p-5">
        <h3 className="border-b border-border pb-3 text-base font-semibold text-foreground">Processed Purchase Invoices ({invoices.length})</h3>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-background font-mono text-[10px] uppercase tracking-wider text-muted">
              <tr>
                <th className="px-3 py-2">Invoice #</th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Vendor</th>
                <th className="px-3 py-2">Linked PO</th>
                <th className="px-3 py-2 text-right">Amount</th>
                <th className="px-3 py-2">Tally</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-background">
                  <td className="px-3 py-2.5 font-mono text-xs font-semibold">{inv.invoice_number}</td>
                  <td className="px-3 py-2.5 font-mono text-xs text-muted">{inv.invoice_date}</td>
                  <td className="px-3 py-2.5">{inv.vendor_name}</td>
                  <td className="px-3 py-2.5 font-mono text-xs text-accent">{inv.po_number || "-"}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-xs font-semibold">{formatINR(inv.total_amount)}</td>
                  <td className="px-3 py-2.5">
                    {inv.tally_synced ? (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" /> SYNCED
                      </span>
                    ) : (
                      <button
                        onClick={() => handlePush(inv.id)}
                        title={inv.tally_error || "Push to Tally"}
                        className="inline-flex items-center gap-1 border border-accent/40 bg-accent/10 px-2 py-1 font-mono text-[10px] uppercase text-accent hover:bg-accent hover:text-surface"
                      >
                        <Send className="h-3 w-3" /> PUSH
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!invoices.length && (
                <tr>
                  <td colSpan={6} className="py-8 text-center font-mono text-xs text-muted">No invoices scanned or saved yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
