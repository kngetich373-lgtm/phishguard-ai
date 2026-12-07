import { useState } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, Link2, ShieldCheck } from "lucide-react";
import { scanUrl } from "../api/client";
import { Button, Card, VerdictBadge } from "../components/ui";
import RiskGauge from "../components/RiskGauge";
import UrlScannerInput from "../components/url-scanner/UrlScannerInput";
import UrlScanSkeleton from "../components/url-scanner/UrlScanSkeleton";
import RiskIndicatorBreakdown from "../components/url-scanner/RiskIndicatorBreakdown";
import TechnicalDetails from "../components/url-scanner/TechnicalDetails";

function getScanError(error) {
  const detail = error?.response?.data?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail)) return detail.map((item) => item.msg).filter(Boolean).join("; ");
  if (error?.code === "ECONNABORTED") return "The scan timed out. Try again when the scanning service is available.";
  if (!error?.response) return "Unable to reach the scanning service. Check your connection and try again.";
  if (error.response.status >= 500) return "The scanning service encountered an error. Please try again shortly.";
  return "We couldn't scan this URL. Check the address and try again.";
}

function IdleState() {
  return (
    <Card className="mt-5 border-dashed bg-white/70 p-6 sm:p-8">
      <div className="mx-auto flex max-w-md flex-col items-center text-center">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-sage-soft text-forest">
          <ShieldCheck className="h-6 w-6" />
        </span>
        <h2 className="mt-4 font-display text-base font-semibold text-ink">Check before you click</h2>
        <p className="mt-2 text-xs leading-6 text-ink/55">Submit a URL to inspect its structure and available threat signals. PhishGuard AI will show the verdict, the evidence behind it and the technical scan metadata.</p>
        <div className="mt-4 flex items-center gap-2 text-[10px] font-medium text-ink/40">
          <span className="h-1.5 w-1.5 rounded-full bg-signal" /> No link is opened in your browser by this form
          <ArrowRight className="h-3 w-3" />
        </div>
      </div>
    </Card>
  );
}

function ScanError({ message, onRetry }) {
  return (
    <Card className="mt-5 border-danger/25 bg-danger-soft/30 p-5" role="alert">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-danger">
          <AlertCircle className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-ink">Scan couldn't be completed</h2>
          <p className="mt-1 text-xs leading-5 text-ink/65">{message}</p>
          <Button type="button" variant="secondary" onClick={onRetry} className="mt-3 min-h-9 px-3 py-1.5 text-xs">Try again</Button>
        </div>
      </div>
    </Card>
  );
}

function ScanResultView({ result }) {
  const score = Number(result.risk_score ?? 0);
  const verdictLabel = String(result.verdict || "unknown").replace(/[_-]+/g, " ");
  const factors = Array.isArray(result.risk_factors) ? result.risk_factors : [];
  const rawTotal = Number(result.raw_risk_points ?? factors.reduce((sum, factor) => sum + Math.max(0, Number(factor.points || 0)), 0));

  return (
    <section aria-live="polite" className="mt-5">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-[#FFFEFB] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-signal" />
            <span className="text-xs font-semibold text-ink">Scan complete</span>
          </div>
          <span className="text-[10px] text-ink/45">{result.scan_duration_ms != null ? `Completed in ${result.scan_duration_ms} ms` : "Analysis returned"}</span>
        </div>
        <div className="grid gap-5 p-5 sm:p-6 md:grid-cols-[190px_minmax(0,1fr)] md:gap-7">
          <div className="flex flex-col items-center justify-center rounded-2xl bg-surface/70 p-4">
            <RiskGauge score={score} verdict={result.verdict} />
            <div className="mt-3 flex items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-ink/45">Risk score</span>
              <span className="font-mono text-sm font-bold tabular-nums text-ink">{score.toFixed(0)}<span className="text-[10px] font-medium text-ink/40">/100</span></span>
            </div>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-ink/40">Security verdict</p>
              <VerdictBadge verdict={result.verdict} />
              {result.confidence && <span className="rounded-full border border-line bg-white px-2.5 py-1 text-[10px] font-medium text-ink/55">{result.confidence} confidence</span>}
            </div>
            <h2 className="mt-2 font-display text-xl font-semibold capitalize text-ink">{verdictLabel}</h2>
            <p className="mt-2 break-all rounded-lg bg-surface px-3 py-2 font-mono text-[11px] leading-5 text-ink/65">{result.normalized_url || result.input_value}</p>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <div className="rounded-xl border border-line p-3">
                <p className="text-[9px] font-bold uppercase tracking-wider text-ink/40">Raw risk points</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink">{rawTotal.toFixed(1)}</p>
              </div>
              <div className="rounded-xl border border-line p-3">
                <p className="text-[9px] font-bold uppercase tracking-wider text-ink/40">Score cap</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink">{result.score_cap ?? 100}</p>
              </div>
              <div className="col-span-2 rounded-xl border border-line p-3 sm:col-span-1">
                <p className="text-[9px] font-bold uppercase tracking-wider text-ink/40">Signals</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink">{factors.length}</p>
              </div>
            </div>
            {result.degraded && (
              <div className="mt-3 rounded-xl border border-caution/25 bg-caution-soft/50 p-3 text-[11px] leading-5 text-ink/65">
                <strong className="text-ink">Partial scan:</strong> some live signals were unavailable ({result.unavailable_signals?.join(", ") || "see technical details"}). Interpret this verdict with that limitation in mind.
              </div>
            )}
          </div>
        </div>
      </Card>

      <RiskIndicatorBreakdown result={result} />
      <TechnicalDetails result={result} />
      <p className="mt-3 px-1 text-[10px] leading-5 text-ink/40">A Safe verdict means no risk indicators were identified by the available checks. It is not a guarantee that a website is harmless.</p>
    </section>
  );
}

export default function UrlScanner() {
  const [url, setUrl] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event?.preventDefault();
    const submittedUrl = url.trim();
    if (!submittedUrl || loading) return;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const response = await scanUrl(submittedUrl);
      setResult(response.data);
    } catch (scanError) {
      setError(getScanError(scanError));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
      <div className="mb-6 flex items-start gap-3">
        <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-forest text-white shadow-sm">
          <Link2 className="h-5 w-5" />
        </span>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-orange">Threat inspection</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">URL Scanner</h1>
          <p className="mt-1 max-w-2xl text-[13px] leading-6 text-ink/55">Inspect a link for phishing indicators, suspicious infrastructure and impersonation signals before you visit it.</p>
        </div>
      </div>

      <UrlScannerInput value={url} onChange={(value) => { setUrl(value); if (error) setError(""); }} onSubmit={handleSubmit} loading={loading} />

      {loading ? <UrlScanSkeleton /> : error ? <ScanError message={error} onRetry={handleSubmit} /> : result ? <ScanResultView result={result} /> : <IdleState />}
    </main>
  );
}
