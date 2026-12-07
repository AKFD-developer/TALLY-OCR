"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, Globe, Server, X, XCircle } from "lucide-react";
import { apiFetch } from "@/lib/api";

export default function TallySettingsModal({ open, onClose, onSaved }) {
  const [tallyUrl, setTallyUrl] = useState("http://127.0.0.1:9000");
  const [tallyCompany, setTallyCompany] = useState("AKFD JOB WORK");
  const [purchaseLedger, setPurchaseLedger] = useState("Purchase Ledger");
  const [geminiKey, setGeminiKey] = useState("");
  const [hasGeminiKey, setHasGeminiKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState(null);

  useEffect(() => {
    if (!open) return;
    apiFetch("/api/tally/settings")
      .then((d) => {
        setTallyUrl(d.tally_url || "http://127.0.0.1:9000");
        setTallyCompany(d.tally_company || "AKFD JOB WORK");
        setPurchaseLedger(d.purchase_ledger || "Purchase Ledger");
        setHasGeminiKey(Boolean(d.has_gemini_key));
        setTestResult(null);
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  async function handleTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await apiFetch("/api/tally/test-connection", {
        method: "POST",
        body: JSON.stringify({ tally_url: tallyUrl, tally_company: tallyCompany }),
      });
      setTestResult(res);
      if (res.connected && res.companies?.length && !res.companies.includes(tallyCompany)) {
        setTallyCompany(res.companies[0]);
      }
    } catch (e) {
      setTestResult({ connected: false, status: e.message });
    } finally {
      setTesting(false);
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/tally/settings", {
        method: "PUT",
        body: JSON.stringify({
          tally_url: tallyUrl,
          tally_company: tallyCompany,
          purchase_ledger: purchaseLedger,
          gemini_api_key: geminiKey.trim() || undefined,
        }),
      });
      onSaved?.();
      onClose();
    } catch (e) {
      alert(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b pb-3">
          <h2 className="text-lg font-bold text-slate-900">Tally Prime & OCR Connection</h2>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Tally XML Gateway URL (Local Port 9000 or Public Link)
            </label>
            <input
              type="text"
              required
              value={tallyUrl}
              onChange={(e) => setTallyUrl(e.target.value)}
              placeholder="http://127.0.0.1:9000 or https://tally.yourdomain.com"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <div className="mt-1.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTallyUrl("http://127.0.0.1:9000")}
                className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
              >
                <Server className="h-3 w-3" /> Local Server (127.0.0.1:9000)
              </button>
              <button
                type="button"
                onClick={() => setTallyUrl("https://")}
                className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
              >
                <Globe className="h-3 w-3" /> Public Tunnel Link
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Tally Company Name
              </label>
              <input
                type="text"
                required
                value={tallyCompany}
                onChange={(e) => setTallyCompany(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Purchase Ledger Name
              </label>
              <input
                type="text"
                required
                value={purchaseLedger}
                onChange={(e) => setPurchaseLedger(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Gemini API Key (for AI Invoice OCR) {hasGeminiKey ? <span className="text-emerald-600">(Configured)</span> : ""}
            </label>
            <input
              type="password"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder={hasGeminiKey ? "Leave blank to keep existing key" : "AIza... (optional, enables image/PDF AI OCR)"}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {testResult && (
            <div
              className={`flex items-start gap-2 rounded-lg p-3 text-xs ${
                testResult.connected ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"
              }`}
            >
              {testResult.connected ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" />}
              <div>
                <div className="font-semibold">{testResult.connected ? "Connected to Tally Prime!" : "Connection Failed"}</div>
                <div>{testResult.status}</div>
                {testResult.companies?.length > 0 && (
                  <div className="mt-1">Companies found: {testResult.companies.join(", ")}</div>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between border-t pt-4">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {testing ? "Testing..." : "Test Tally Connection"}
            </button>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Settings"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
