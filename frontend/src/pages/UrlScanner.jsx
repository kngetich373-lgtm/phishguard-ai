import { useState } from "react";
import { Link2, Loader2, AlertTriangle } from "lucide-react";
import { scanUrl } from "../api/client";
import { Card, Button, VerdictBadge } from "../components/ui";
import RiskGauge from "../components/RiskGauge";

export default function UrlScanner() {
  const [url, setUrl] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!url.trim()) return;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await scanUrl(url.trim());
      setResult(res.data);
    } catch (err) {
      setError("Couldn't scan that URL. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-8 py-12">
      <div className="flex items-center gap-2.5 mb-1">
        <Link2 className="w-6 h-6 text-brand" />
        <h1 className="font-display text-2xl font-semibold">URL Scanner</h1>
      </div>
      <p className="text-ink/50 text-[14px] mb-8">Paste any link to check it for phishing indicators before you click.</p>

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="flex gap-3">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com/reset-password"
            className="flex-1 border border-line rounded-md px-3.5 py-2.5 text-[14px] font-mono focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
          />
          <Button type="submit" disabled={loading}>
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Scan URL"}
          </Button>
        </form>
      </Card>

      {error && (
        <div className="mt-6 flex items-center gap-2 text-danger text-[13.5px]">
          <AlertTriangle className="w-4 h-4" /> {error}
        </div>
      )}

      {result && (
        <>
        <Card className="mt-6 p-8">
          <div className="flex flex-col md:flex-row gap-8 items-center md:items-start">
            <RiskGauge score={result.risk_score} verdict={result.verdict} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <VerdictBadge verdict={result.verdict} />
              </div>
              <p className="font-mono text-[13px] text-ink/70 break-all mb-4">{result.input_value}</p>
              {(result.degraded || result.confidence) && (
                <div className="mb-4 rounded-md border border-line bg-ink/[0.02] p-3 text-[12.5px] text-ink/70">
                  <p><strong>Confidence:</strong> {result.confidence || "low"}{result.confidence_score != null ? ` (${Math.round(result.confidence_score * 100)}%)` : ""}</p>
                  {result.confidence_interpretation && <p className="mt-1">{result.confidence_interpretation}</p>}
                  {result.operating_mode && <p className="mt-1"><strong>Scan mode:</strong> {result.operating_mode}</p>}
                  {result.ml_prediction && <p className="mt-1"><strong>ML prediction:</strong> {result.ml_prediction} ({result.ml_probability != null ? `${Math.round(result.ml_probability * 100)}%` : "probability unavailable"})</p>}
                  {result.ml_model && <p className="mt-1"><strong>Model:</strong> {result.ml_model} {result.ml_model_version ? `v${result.ml_model_version}` : ""}</p>}
                  {result.degraded && (
                    <p className="mt-1 text-caution"><strong>Degraded scan:</strong> unavailable signals include {result.unavailable_signals?.join(", ") || "live network intelligence"}.</p>
                  )}
                </div>
              )}
              <p className="text-[12.5px] font-semibold text-ink/45 tracking-wide mb-2">WHY THIS VERDICT</p>
              <ul className="space-y-1.5">
                {result.reasons.map((r, i) => (
                  <li key={i} className="text-[13.5px] text-ink/75 flex gap-2">
                    <span className="text-ink/30">—</span> {r}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>

        <Card className="mt-4 overflow-hidden">
          <div className="border-b border-line px-5 py-4 sm:px-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-orange">Risk telemetry</p>
                <h2 className="mt-1 font-display text-lg font-semibold text-ink">How this score was built</h2>
                <p className="mt-1 text-xs leading-5 text-ink/55">Every listed contribution comes from a detection factor returned by the scoring engine.</p>
              </div>
              <span className="rounded-xl bg-forest px-3 py-2 text-right text-white">
                <span className="block font-mono text-xl font-bold tabular-nums">{Number(result.risk_score).toFixed(0)}</span>
                <span className="block text-[9px] font-semibold uppercase tracking-wider text-white/70">Final score</span>
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <div className="rounded-xl bg-surface p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink/45">Raw contributions</p>
                <p className="mt-1 font-mono text-lg font-semibold text-ink tabular-nums">{Number(result.raw_risk_points ?? result.risk_score).toFixed(1)}</p>
              </div>
              <div className="rounded-xl bg-surface p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink/45">Score ceiling</p>
                <p className="mt-1 font-mono text-lg font-semibold text-ink tabular-nums">{result.score_cap ?? 100}</p>
              </div>
              <div className="col-span-2 rounded-xl bg-surface p-3 sm:col-span-1">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink/45">Scoring formula</p>
                <p className="mt-1 text-xs font-semibold text-ink">min(sum of positive factors, 100)</p>
              </div>
            </div>
          </div>

          <div className="space-y-3 p-5 sm:p-6">
            {Array.isArray(result.risk_factors) && result.risk_factors.length > 0 ? (
              result.risk_factors.map((factor, index) => {
                const isModel = factor.source === "ml_model";
                const contribution = Number(factor.points || 0);
                const share = Number(factor.weight_percent || 0);
                return (
                  <article key={index} className="rounded-xl border border-line bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`rounded-lg px-2 py-1 text-[9px] font-bold uppercase tracking-wider ${isModel ? "bg-plum-soft text-plum" : "bg-sage-soft text-forest"}`}>
                          {isModel ? "ML model" : "Detection rule"}
                        </span>
                        <span className="text-[10px] text-ink/45">Evidence {index + 1}</span>
                      </div>
                      <div className="text-right">
                        <span className="font-mono text-lg font-bold tabular-nums text-ink">+{contribution.toFixed(1)}</span>
                        <span className="ml-2 text-[10px] text-ink/45">{share.toFixed(1)}% of raw points</span>
                      </div>
                    </div>
                    <p className="mt-3 text-[9px] font-bold uppercase tracking-wider text-ink/40">Observed evidence</p>
                    <p className="mt-1 text-[13px] leading-6 text-ink/75">{factor.evidence || factor.reason}</p>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface">
                      <div className={`h-full rounded-full ${isModel ? "bg-plum" : "bg-orange"}`} style={{ width: `${Math.min(100, Math.max(0, share))}%` }} />
                    </div>
                  </article>
                );
              })
            ) : (
              <div className="rounded-xl border border-dashed border-line bg-surface/60 p-5 text-center">
                <p className="text-sm font-semibold text-forest">No positive risk factors detected</p>
                <p className="mt-1 text-xs text-ink/55">The score is zero because no supported scoring rule contributed risk points. Informational checks may still be available in the scan metadata.</p>
              </div>
            )}
            <div className="rounded-xl bg-orange-soft/60 p-3 text-[11px] leading-5 text-ink/65">
              <strong className="text-ink">How to read this:</strong> contribution points are added before the 100-point cap. Percentages show each factor's share of the uncapped total, not its probability of being malicious. ML probability is a model estimate, not a verified fact or a separate risk score.
            </div>
          </div>
        </Card>
        </>
      )}
    </div>
  );
}
