import { useEffect, useState } from "react";
import { FileBarChart, Download, RefreshCw, AlertTriangle } from "lucide-react";
import { fetchHistory } from "../api/client";
import { Card, Button, VerdictBadge } from "../components/ui";

export default function Reports() {
  const [history, setHistory] = useState([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadHistory = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetchHistory();
      setHistory(Array.isArray(response.data) ? response.data : []);
    } catch {
      setError("We couldn't load your scan history. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const filtered = filter === "all" ? history : history.filter((h) => h.verdict === filter);

  const exportCsv = () => {
    const rows = [["Type", "Input", "Verdict", "Risk score", "Timestamp"]];
    filtered.forEach((s) => rows.push([s.scan_type, String(s.input_value || "").replace(/\n/g, " "), s.verdict, s.risk_score, s.created_at]));
    const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "phishguard-report.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-5xl mx-auto px-8 py-12">
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2.5">
          <FileBarChart className="w-6 h-6 text-brand" />
          <h1 className="font-display text-2xl font-semibold">Reporting Suite</h1>
        </div>
        <Button variant="secondary" onClick={exportCsv} disabled={loading || !!error || filtered.length === 0}>
          <Download className="w-4 h-4" /> Export CSV
        </Button>
      </div>
      <p className="text-ink/50 text-[14px] mb-6">Full history of every URL, SMS, and email scan on your account.</p>

      <div className="flex flex-wrap gap-2 mb-4">
        {["all", "safe", "suspicious", "malicious", "very_malicious"].map((f) => (
          <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f} className={`px-3 py-1.5 rounded-full text-[12.5px] font-medium capitalize border transition-colors ${filter === f ? "bg-ink text-white border-ink" : "border-line text-ink/60 hover:bg-ink/[0.04]"}`}>
            {f === "very_malicious" ? "Very Malicious" : f}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 text-sm text-danger">
          <AlertTriangle className="h-4 w-4" /> {error}
          <button onClick={loadHistory} disabled={loading} className="inline-flex items-center gap-1 underline disabled:opacity-50">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Retry
          </button>
        </div>
      )}

      <Card className="overflow-hidden">
        {loading ? (
          <p className="px-4 py-10 text-center text-ink/45 text-sm">Loading scan history…</p>
        ) : !error ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-line bg-ink/[0.015]">
                  <th className="px-4 py-3 text-[11.5px] font-semibold text-ink/45 tracking-wide">TYPE</th>
                  <th className="px-4 py-3 text-[11.5px] font-semibold text-ink/45 tracking-wide">INPUT</th>
                  <th className="px-4 py-3 text-[11.5px] font-semibold text-ink/45 tracking-wide">VERDICT</th>
                  <th className="px-4 py-3 text-[11.5px] font-semibold text-ink/45 tracking-wide">SCORE</th>
                  <th className="px-4 py-3 text-[11.5px] font-semibold text-ink/45 tracking-wide">WHEN</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3 text-[12.5px] uppercase text-ink/50">{s.scan_type}</td>
                    <td className="px-4 py-3 text-[13px] font-mono text-ink/80 max-w-xs truncate">{s.input_value}</td>
                    <td className="px-4 py-3"><VerdictBadge verdict={s.verdict} /></td>
                    <td className="px-4 py-3 text-[13px] text-ink/70">{Math.round(s.risk_score)}</td>
                    <td className="px-4 py-3 text-[12.5px] text-ink/45">{new Date(s.created_at).toLocaleString()}</td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={5} className="px-4 py-10 text-center text-ink/40 text-[13.5px]">No scans match this filter.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-4 py-8 text-center text-ink/45 text-sm">Scan history is unavailable until the request succeeds.</p>
        )}
      </Card>
    </div>
  );
}
