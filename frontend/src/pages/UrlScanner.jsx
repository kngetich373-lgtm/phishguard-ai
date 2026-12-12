import { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, Link2, ShieldCheck, XCircle } from "lucide-react";
import { scanUrl } from "../api/client";
import { Button, Card, VerdictBadge } from "../components/ui";
import RiskGauge from "../components/RiskGauge";
import UrlScannerInput from "../components/url-scanner/UrlScannerInput";
import UrlScanSkeleton from "../components/url-scanner/UrlScanSkeleton";
import RiskIndicatorBreakdown from "../components/url-scanner/RiskIndicatorBreakdown";
import ScoreBreakdown from "../components/url-scanner/ScoreBreakdown";
import ScoringGuide from "../components/url-scanner/ScoringGuide";
import TechnicalDetails from "../components/url-scanner/TechnicalDetails";
import RecommendedResponse from "../components/RecommendedResponse";

const PHASES = [
  { label: "Resolving destination and validating DNS", at: 0 },
  { label: "Inspecting domain, registration and infrastructure", at: 2500 },
  { label: "Evaluating URL heuristics and ML signals", at: 6500 },
  { label: "Reconciling evidence and calculating final score", at: 11000 },
];

const FRIENDLY_SIGNALS = {
  dns_ip_count: "DNS address lookup",
  dns_ttl: "DNS record lifetime",
  dns_nameservers: "DNS name servers",
  dns_mx: "Mail server records",
  dns_spf: "Sender policy record",
  whois_domain_age: "Domain registration age",
  whois_domain_expiration: "Domain expiry information",
  ml_model: "Machine-learning model",
};

function getScanError(error) {
  const detail = error?.response?.data?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail)) return detail.map((item) => item.msg).filter(Boolean).join("; ");
  if (error?.code === "ERR_CANCELED" || error?.name === "CanceledError") return "";
  if (error?.code === "ECONNABORTED") return "The scan timed out. Try again when the scanning service is available.";
  if (!error?.response) return "Unable to reach the scanning service. Check your connection and try again.";
  if (error.response.status >= 500) return "The scanning service encountered an error. Please try again shortly.";
  return "We couldn't scan this URL. Check the address and try again.";
}

function IdleState() {
  return (
    <Card className="mt-5 border-dashed bg-white/70 p-6 sm:p-8">
      <div className="mx-auto flex max-w-md flex-col items-center text-center">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-sage-soft text-forest"><ShieldCheck className="h-6 w-6" /></span>
        <h2 className="mt-4 font-display text-base font-semibold text-ink">Check before you click</h2>
        <p className="mt-2 text-xs leading-6 text-ink/55">Submit a URL to inspect its structure, reputation and available threat signals. Samples only fill the input; they never run automatically.</p>
        <div className="mt-4 flex items-center gap-2 text-[10px] font-medium text-ink/40"><span className="h-1.5 w-1.5 rounded-full bg-signal" /> The scanner analyses the URL without opening it in your browser <ArrowRight className="h-3 w-3" /></div>
      </div>
    </Card>
  );
}

function ScanError({ message, onRetry }) {
  return (
    <Card className="mt-5 border-danger/25 bg-danger-soft/30 p-5" role="alert">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-danger"><AlertCircle className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-ink">Scan couldn't be completed</h2>
          <p className="mt-1 text-xs leading-5 text-ink/65">{message}</p>
          <Button type="button" variant="secondary" onClick={onRetry} className="mt-3 min-h-9 px-3 py-1.5 text-xs">Retry scan</Button>
        </div>
      </div>
    </Card>
  );
}

function ScanProgress({ elapsed, phase, onCancel }) {
  return (
    <Card className="mt-5 p-5 sm:p-7" aria-label="Scanning URL" role="status" aria-live="polite">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sage-soft text-forest"><span className="h-4 w-4 animate-spin rounded-full border-2 border-forest/20 border-t-forest" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-ink">Inspecting URL</h2>
          <p className="mt-1 text-xs text-ink/55">{phase.label}</p>
          <p className="mt-1 font-mono text-[11px] tabular-nums text-ink/45">Elapsed: {(elapsed / 1000).toFixed(1)}s</p>
        </div>
        <Button type="button" variant="secondary" onClick={onCancel} className="min-h-9 shrink-0 px-3 py-1.5 text-xs"><XCircle className="h-3.5 w-3.5" /> Cancel</Button>
      </div>
      <ol className="mt-5 grid gap-2 sm:grid-cols-2">
        {PHASES.map((item, index) => {
          const active = item === phase;
          const complete = elapsed > (PHASES[index + 1]?.at ?? Number.POSITIVE_INFINITY);
          return <li key={item.label} className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-[10px] ${active ? "border-forest/30 bg-sage-soft text-forest" : complete ? "border-signal/20 bg-signal/5 text-signal" : "border-line text-ink/40"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${active ? "animate-pulse bg-forest" : complete ? "bg-signal" : "bg-line"}`} />
            {item.label}
          </li>;
        })}
      </ol>
      <p className="mt-3 text-[9px] leading-4 text-ink/40">Progress phases are estimates; the API does not stream individual backend events. Cancel stops this browser request, but already-started server-side lookups may finish.</p>
    </Card>
  );
}

function ScanResultView({ result, onRescan }) {
  const score = Number(result.risk_score ?? 0);
  const verdictLabel = String(result.verdict || "unknown").replace(/[_-]+/g, " ");
  const confidence = result.confidence ? result.confidence.charAt(0).toUpperCase() + result.confidence.slice(1) : null;
  const coverage = result.confidence_score == null ? null : Math.round(Number(result.confidence_score) * 100);
  const unavailable = (result.unavailable_signals || []).map((key) => FRIENDLY_SIGNALS[key] || key);
  const ledger = result.score_breakdown || {};

  return (
    <section aria-live="polite" className="mt-5">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-[#FFFEFB] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-signal" /><span className="text-xs font-semibold text-ink">Scan complete</span></div>
          <div className="flex items-center gap-3">
            <span className="text-[10px] text-ink/45">{result.scan_duration_ms != null ? `Completed in ${result.scan_duration_ms} ms` : "Analysis returned"}</span>
            <button type="button" onClick={onRescan} className="text-[10px] font-semibold text-forest hover:underline">Re-scan</button>
          </div>
        </div>
        <div className="grid gap-5 p-5 sm:p-6 md:grid-cols-[180px_minmax(0,1fr)] md:gap-7">
          <div className="flex flex-col items-center justify-center rounded-2xl bg-surface/70 p-4"><RiskGauge score={score} verdict={result.verdict} /></div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-ink/40">Security verdict</p>
              <VerdictBadge verdict={result.verdict} />
              {confidence && <span title={result.confidence_definition || "Confidence measures live feature coverage, not probability of correctness."} className="rounded-full border border-line bg-white px-2.5 py-1 text-[10px] font-medium text-ink/55">{confidence}{coverage !== null ? ` · ${coverage}% coverage` : " confidence"}</span>}
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="font-display text-xl font-semibold capitalize text-ink">{verdictLabel}</h2>
              <p className="font-mono text-xl font-bold tabular-nums text-ink">{score.toFixed(0)} <span className="text-xs font-medium text-ink/40">/ 100 risk</span></p>
            </div>
            <p className="mt-2 break-all rounded-lg bg-surface px-3 py-2 font-mono text-[11px] leading-5 text-ink/65">{result.normalized_url || result.input_value}</p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <div className="rounded-xl border border-line p-3"><p className="text-[9px] font-bold uppercase tracking-wider text-ink/40">Raw risk points</p><p className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink">{Number(ledger.raw_points ?? result.raw_risk_points ?? 0).toFixed(1)}</p></div>
              <div className="rounded-xl border border-line p-3"><p className="text-[9px] font-bold uppercase tracking-wider text-ink/40">Score cap</p><p className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink">{Number(ledger.score_cap ?? result.score_cap ?? 100).toFixed(0)}</p></div>
              <div className="col-span-2 rounded-xl border border-line p-3 sm:col-span-1"><p className="text-[9px] font-bold uppercase tracking-wider text-ink/40">Scoring signals</p><p className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink">{Number(ledger.triggered_signal_count ?? result.triggered_signal_count ?? 0)}</p></div>
            </div>
            {result.degraded && (
              <div className="mt-3 rounded-xl border border-caution/25 bg-caution-soft/50 p-3 text-[11px] leading-5 text-ink/65">
                <strong className="text-ink">Degraded scan:</strong> {unavailable.length ? unavailable.join(", ") : "Some live checks were unavailable."} Missing checks are unknown, not safe. Retry on a stable network to improve evidence coverage.
              </div>
            )}
          </div>
        </div>
      </Card>
      <ScoreBreakdown result={result} />
      <RiskIndicatorBreakdown result={result} />
      <TechnicalDetails result={result} />
      <RecommendedResponse verdict={result.verdict} />
      <ScoringGuide />
      <p className="mt-3 px-1 text-[10px] leading-5 text-ink/40">A Safe verdict means no risk indicators were identified by the available checks. Automated verdicts are decision support, not a guarantee.</p>
    </section>
  );
}

export default function UrlScanner() {
  const [url, setUrl] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [phase, setPhase] = useState(PHASES[0]);
  const controllerRef = useRef(null);
  const startedAtRef = useRef(0);

  useEffect(() => {
    if (!loading) return undefined;
    const timer = window.setInterval(() => {
      const nextElapsed = Date.now() - startedAtRef.current;
      setElapsed(nextElapsed);
      const currentPhase = [...PHASES].reverse().find((item) => nextElapsed >= item.at) || PHASES[0];
      setPhase(currentPhase);
    }, 200);
    return () => window.clearInterval(timer);
  }, [loading]);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const handleClear = () => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setUrl("");
    setResult(null);
    setError("");
    setLoading(false);
    setElapsed(0);
  };

  const handleCancel = () => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setLoading(false);
    setResult(null);
    setError("");
    setElapsed(0);
  };

  const handleSubmit = async (event) => {
    event?.preventDefault();
    const raw = url.trim();
    if (!raw || loading) return;
    const submittedUrl = /^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : "https://" + raw;
    setUrl(submittedUrl);
    const controller = new AbortController();
    controllerRef.current = controller;
    startedAtRef.current = Date.now();
    setElapsed(0);
    setPhase(PHASES[0]);
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const response = await scanUrl(submittedUrl, { signal: controller.signal });
      if (!controller.signal.aborted) setResult(response.data);
    } catch (scanError) {
      if (!controller.signal.aborted) setError(getScanError(scanError));
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
      <div className="mb-6 flex items-start gap-3">
        <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-forest text-white shadow-sm"><Link2 className="h-5 w-5" /></span>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-orange">Threat inspection</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">URL Scanner</h1>
          <p className="mt-1 max-w-2xl text-[13px] leading-6 text-ink/55">Inspect a link for phishing indicators, suspicious infrastructure and impersonation signals before you visit it.</p>
        </div>
      </div>
      <UrlScannerInput value={url} onChange={(value) => { setUrl(value); if (error) setError(""); }} onClear={handleClear} onSubmit={handleSubmit} loading={loading} />
      {loading ? <ScanProgress elapsed={elapsed} phase={phase} onCancel={handleCancel} /> : error ? <ScanError message={error} onRetry={handleSubmit} /> : result ? <ScanResultView result={result} onRescan={handleSubmit} /> : <IdleState />}
    </main>
  );
}
