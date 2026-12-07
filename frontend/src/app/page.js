"use client";
import { useEffect, useState } from "react";
import {
  Boxes,
  Calculator,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  RefreshCw,
  ScanLine,
  Settings,
  ShoppingCart,
  Wifi,
  WifiOff,
} from "lucide-react";
import { apiFetch, formatINR } from "@/lib/api";
import TallySettingsModal from "@/components/TallySettingsModal";
import PurchaseOrdersTab from "@/components/PurchaseOrdersTab";
import ProformaInvoicesTab from "@/components/ProformaInvoicesTab";
import StockTab from "@/components/StockTab";
import BomCostingTab from "@/components/BomCostingTab";
import OcrInvoicesTab from "@/components/OcrInvoicesTab";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "po", label: "Purchase Orders (PO)", icon: ShoppingCart },
  { id: "pi", label: "Proforma Invoices (PI)", icon: FileText },
  { id: "stock", label: "Stock Maintenance", icon: Boxes },
  { id: "bom", label: "BOM & Product Costing", icon: Calculator },
  { id: "ocr", label: "OCR Invoice -> Tally", icon: ScanLine },
];

export default function HomePage() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tallyStatus, setTallyStatus] = useState({ connected: false, url: "http://127.0.0.1:9000", company: "AKFD JOB WORK", status: "Checking..." });
  const [stockItems, setStockItems] = useState([]);
  const [totalStockValue, setTotalStockValue] = useState(0);
  const [boms, setBoms] = useState([]);
  const [poCount, setPoCount] = useState(0);
  const [piCount, setPiCount] = useState(0);
  const [invCount, setInvCount] = useState(0);
  const [syncingAll, setSyncingAll] = useState(false);

  async function refreshAll() {
    try {
      const [st, stockRes, bomRes, poRes, piRes, invRes] = await Promise.all([
        apiFetch("/api/tally/status").catch((e) => ({ connected: false, url: "http://127.0.0.1:9000", status: e.message })),
        apiFetch("/api/stock").catch(() => ({ items: [], total_stock_value: 0 })),
        apiFetch("/api/boms").catch(() => ({ boms: [] })),
        apiFetch("/api/purchase-orders").catch(() => ({ purchase_orders: [] })),
        apiFetch("/api/proforma").catch(() => ({ proforma_invoices: [] })),
        apiFetch("/api/invoices").catch(() => ({ invoices: [] })),
      ]);
      setTallyStatus(st);
      setStockItems(stockRes.items || []);
      setTotalStockValue(stockRes.total_stock_value || 0);
      setBoms(bomRes.boms || []);
      setPoCount((poRes.purchase_orders || []).length);
      setPiCount((piRes.proforma_invoices || []).length);
      setInvCount((invRes.invoices || []).length);
    } catch {
      // handled per-call
    }
  }

  useEffect(() => {
    refreshAll();
  }, []);

  async function handleQuickSyncAll() {
    setSyncingAll(true);
    try {
      const sRes = await apiFetch("/api/tally/sync-stock", { method: "POST" });
      const bRes = await apiFetch("/api/tally/sync-boms", { method: "POST" });
      alert(`${sRes.message}\n${bRes.message}`);
      await refreshAll();
    } catch (err) {
      alert(err.message);
    } finally {
      setSyncingAll(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white font-bold shadow-sm">
              T
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 leading-tight">AKFD Tally ERP Suite</h1>
              <p className="text-xs text-slate-500">PO • PI • Stock • BOM • Costing • OCR Invoices</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${
                tallyStatus.connected
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  : "bg-rose-50 text-rose-800 border border-rose-200"
              }`}
            >
              {tallyStatus.connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              <span>{tallyStatus.connected ? `Tally Online (${tallyStatus.company})` : "Tally Offline"}</span>
              <span className="hidden md:inline text-slate-500 font-normal">• {tallyStatus.url}</span>
            </div>

            <button
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Settings className="h-3.5 w-3.5" />
              Tally URL / Settings
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 p-4 sm:p-6 lg:flex-row">
        {/* Sidebar */}
        <aside className="no-print w-full shrink-0 lg:w-60">
          <nav className="flex flex-row gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-sm lg:flex-col">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                    active ? "bg-indigo-600 text-white shadow-sm" : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0">
          {activeTab === "dashboard" && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-gradient-to-r from-indigo-600 to-violet-600 p-6 text-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold">Easy Tally Prime Control Center</h2>
                    <p className="mt-1 text-sm text-indigo-100">
                      Connected to <strong>{tallyStatus.url}</strong> ({tallyStatus.company || "No Company"})
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setSettingsOpen(true)}
                      className="rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold text-white hover:bg-white/25"
                    >
                      Change Tally URL / Public Link
                    </button>
                    <button
                      onClick={handleQuickSyncAll}
                      disabled={syncingAll}
                      className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-60"
                    >
                      <RefreshCw className={`h-4 w-4 ${syncingAll ? "animate-spin" : ""}`} />
                      {syncingAll ? "Syncing..." : "Sync Stock & BOMs from Tally"}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div onClick={() => setActiveTab("stock")} className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-indigo-300">
                  <div className="text-xs font-semibold uppercase text-slate-500">Stock Items</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">{stockItems.length}</div>
                  <div className="mt-1 text-xs text-emerald-700 font-medium">Value: {formatINR(totalStockValue)}</div>
                </div>
                <div onClick={() => setActiveTab("po")} className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-indigo-300">
                  <div className="text-xs font-semibold uppercase text-slate-500">Purchase Orders</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">{poCount}</div>
                  <div className="mt-1 text-xs text-slate-500">Create &amp; push POs to Tally</div>
                </div>
                <div onClick={() => setActiveTab("bom")} className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-indigo-300">
                  <div className="text-xs font-semibold uppercase text-slate-500">Product BOMs</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">{boms.length}</div>
                  <div className="mt-1 text-xs text-slate-500">Material &amp; total product costing</div>
                </div>
                <div onClick={() => setActiveTab("ocr")} className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-indigo-300">
                  <div className="text-xs font-semibold uppercase text-slate-500">OCR Invoices</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">{invCount}</div>
                  <div className="mt-1 text-xs text-slate-500">Scan, link PO &amp; post to Tally</div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <FileSpreadsheet className="h-4 w-4 text-indigo-600" /> Quick Workflow
                  </h3>
                  <ol className="mt-3 space-y-2 text-xs text-slate-600 list-decimal list-inside">
                    <li>Configure Tally on <code className="rounded bg-slate-100 px-1">127.0.0.1:9000</code> or paste your public Tally tunnel link.</li>
                    <li>Click <strong>Sync Stock &amp; BOMs</strong> to pull items, closing rates, and BOMs from Tally.</li>
                    <li>Create <strong>Purchase Orders (PO)</strong> &amp; <strong>Proforma Invoices (PI)</strong>.</li>
                    <li>Upload supplier bills in <strong>OCR Invoice &rarr; Tally</strong>, link to PO, update stock &amp; push Purchase Voucher.</li>
                    <li>Check live <strong>Material &amp; Total Product Costing</strong> and post production Stock Journals to Tally.</li>
                  </ol>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h3 className="text-sm font-bold text-slate-900">Proforma Invoices (PI)</h3>
                  <p className="mt-1 text-xs text-slate-500">Total PIs created: <strong>{piCount}</strong></p>
                  <button
                    onClick={() => setActiveTab("pi")}
                    className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Open Proforma Invoices
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === "po" && <PurchaseOrdersTab stockItems={stockItems} />}
          {activeTab === "pi" && <ProformaInvoicesTab boms={boms} />}
          {activeTab === "stock" && <StockTab onStockChanged={refreshAll} />}
          {activeTab === "bom" && <BomCostingTab boms={boms} stockItems={stockItems} onRefresh={refreshAll} />}
          {activeTab === "ocr" && <OcrInvoicesTab onChanged={refreshAll} />}
        </main>
      </div>

      <TallySettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onSaved={refreshAll}
      />
    </div>
  );
}
