"use client";
import { useEffect, useState } from "react";
import { ArrowDownUp, RefreshCw, Search } from "lucide-react";
import { apiFetch, formatINR } from "@/lib/api";

export default function StockTab({ onStockChanged }) {
  const [items, setItems] = useState([]);
  const [totalValue, setTotalValue] = useState(0);
  const [movements, setMovements] = useState([]);
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("all");
  const [syncing, setSyncing] = useState(false);

  const [adjName, setAdjName] = useState("");
  const [adjType, setAdjType] = useState("IN");
  const [adjQty, setAdjQty] = useState(1);
  const [adjUnit, setAdjUnit] = useState("pcs");
  const [adjRate, setAdjRate] = useState(0);
  const [adjGroup, setAdjGroup] = useState("STORE");
  const [adjNotes, setAdjNotes] = useState("");

  async function loadStock() {
    const [stRes, mvRes] = await Promise.all([
      apiFetch(`/api/stock?search=${encodeURIComponent(search)}&group=${encodeURIComponent(group)}`),
      apiFetch("/api/stock/movements?limit=30"),
    ]);
    setItems(stRes.items || []);
    setTotalValue(stRes.total_stock_value || 0);
    setMovements(mvRes.movements || []);
  }

  useEffect(() => {
    loadStock();
  }, [search, group]);

  async function handleSyncTally() {
    setSyncing(true);
    try {
      const res = await apiFetch("/api/tally/sync-stock", { method: "POST" });
      alert(res.message);
      await loadStock();
      onStockChanged?.();
    } catch (err) {
      alert(err.message);
    } finally {
      setSyncing(false);
    }
  }

  async function handleAdjust(e) {
    e.preventDefault();
    try {
      await apiFetch("/api/stock/adjust", {
        method: "POST",
        body: JSON.stringify({
          item_name: adjName,
          movement_type: adjType,
          quantity: Number(adjQty),
          unit: adjUnit,
          rate: Number(adjRate || 0),
          tally_parent: adjGroup,
          notes: adjNotes,
        }),
      });
      setAdjName("");
      setAdjQty(1);
      setAdjRate(0);
      setAdjNotes("");
      await loadStock();
      onStockChanged?.();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div className="space-y-6">
      {/* Quick Stock Adjustment */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Stock Maintenance & Tally Sync</h3>
            <p className="text-xs text-slate-500">Total Filtered Stock Valuation: <strong className="text-slate-900">{formatINR(totalValue)}</strong></p>
          </div>
          <button
            onClick={handleSyncTally}
            disabled={syncing}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing Tally Stock..." : "Sync Stock from Tally"}
          </button>
        </div>

        <form onSubmit={handleAdjust} className="mt-4 grid grid-cols-1 gap-3 border-t pt-4 sm:grid-cols-6">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600">Item Name</label>
            <input
              list="stock-adj-list"
              value={adjName}
              onChange={(e) => setAdjName(e.target.value)}
              required
              placeholder="Existing or new item..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <datalist id="stock-adj-list">
              {items.map((i) => (
                <option key={i.id} value={i.name} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Action</label>
            <select value={adjType} onChange={(e) => setAdjType(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm">
              <option value="IN">Stock IN (+)</option>
              <option value="OUT">Issue / OUT (-)</option>
              <option value="ADJUST">Set Exact Qty</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Qty & Unit</label>
            <div className="mt-1 flex gap-1">
              <input type="number" step="any" value={adjQty} onChange={(e) => setAdjQty(e.target.value)} required className="w-20 rounded-lg border border-slate-300 px-2 py-2 text-sm" />
              <input value={adjUnit} onChange={(e) => setAdjUnit(e.target.value)} className="w-16 rounded-lg border border-slate-300 px-2 py-2 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">Rate (₹)</label>
            <input type="number" step="any" value={adjRate} onChange={(e) => setAdjRate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm" />
          </div>
          <div className="flex items-end">
            <button type="submit" className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
              <ArrowDownUp className="h-4 w-4" /> Update Stock
            </button>
          </div>
        </form>
      </div>

      {/* Inventory Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search stock items..."
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <div className="flex gap-1.5">
            {["all", "store", "wood", "parts", "finished"].map((g) => (
              <button
                key={g}
                onClick={() => setGroup(g)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${group === g ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"}`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto max-h-[420px]">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-3 py-2">Item Name</th>
                <th className="px-3 py-2">Group</th>
                <th className="px-3 py-2 text-right">Stock Qty</th>
                <th className="px-3 py-2 text-right">Valuation Rate</th>
                <th className="px-3 py-2 text-right">Total Value</th>
                <th className="px-3 py-2">Rate Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((it) => (
                <tr key={it.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2 font-medium text-slate-900">{it.name}</td>
                  <td className="px-3 py-2 text-xs text-slate-600">{it.tally_parent}</td>
                  <td className="px-3 py-2 text-right font-semibold">{it.stock_quantity} {it.unit}</td>
                  <td className="px-3 py-2 text-right">{formatINR(it.valuation_rate)}</td>
                  <td className="px-3 py-2 text-right font-semibold text-slate-900">{formatINR(it.total_value)}</td>
                  <td className="px-3 py-2 text-xs text-slate-500">{it.rate_source}</td>
                </tr>
              ))}
              {!items.length && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">No stock items found. Click "Sync Stock from Tally" or add items above.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Movements */}
      {movements.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h4 className="text-sm font-bold text-slate-900">Recent Stock Movements</h4>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2">Ref</th>
                  <th className="px-3 py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.slice(0, 12).map((m) => (
                  <tr key={m.id}>
                    <td className="px-3 py-1.5 font-semibold">{m.movement_type}</td>
                    <td className="px-3 py-1.5">{m.item_name}</td>
                    <td className="px-3 py-1.5 text-right">{m.quantity} {m.unit}</td>
                    <td className="px-3 py-1.5 text-slate-500">{m.reference_type} {m.reference_no}</td>
                    <td className="px-3 py-1.5 text-slate-500">{m.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
