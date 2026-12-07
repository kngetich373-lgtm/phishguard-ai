import { useState } from "react";
import { ChevronDown, ChevronUp, Code2, Copy, Check } from "lucide-react";
import { Card } from "../ui";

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

function Detail({ label, value }) {
  if (value === undefined || value === null || value === "") return null;
  return (
    <div className="grid gap-1 border-b border-line/70 py-2 last:border-0 sm:grid-cols-[170px_1fr] sm:gap-3">
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-ink/45">{label}</dt>
      <dd className="break-all font-mono text-[11px] leading-5 text-ink/75">{typeof value === "object" ? JSON.stringify(value) : String(value)}</dd>
    </div>
  );
}

export default function TechnicalDetails({ result }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const phishingProbability = result.ml_probability == null ? null : Number(result.ml_probability);
  const heuristicPoints = (result.risk_factors || []).filter((factor) => factor.source !== "ml_model").reduce((sum, factor) => sum + Math.max(0, Number(factor.points || 0)), 0);
  const mlPoints = (result.risk_factors || []).filter((factor) => factor.source === "ml_model").reduce((sum, factor) => sum + Math.max(0, Number(factor.points || 0)), 0);
  const unavailable = (result.unavailable_signals || []).map((key) => FRIENDLY_SIGNALS[key] || key);
  const details = [
    ["Scan ID", result.id],
    ["Submitted URL", result.input_value],
    ["Normalised URL", result.normalized_url],
    ["Final verdict", result.verdict],
    ["Final risk score", result.risk_score + " / 100"],
    ["Raw pre-cap points", result.raw_risk_points],
    ["Triggered scoring signals", result.triggered_signal_count],
    ["Score cap", result.score_cap],
    ["Confidence category", result.confidence],
    ["Confidence coverage", result.confidence_score == null ? null : Math.round(result.confidence_score * 100) + "%"],
    ["Confidence definition", result.confidence_definition],
    ["Operating mode", result.operating_mode],
    ["Network status", result.network_status],
    ["Scan duration", result.scan_duration_ms == null ? null : result.scan_duration_ms + " ms"],
    ["ML prediction", result.ml_prediction],
    ["ML phishing probability", phishingProbability == null ? null : (phishingProbability * 100).toFixed(1) + "%"],
    ["ML legitimate probability", phishingProbability == null ? null : ((1 - phishingProbability) * 100).toFixed(1) + "%"],
    ["ML probability interpretation", result.ml_probability_interpretation],
    ["ML model", result.ml_model],
    ["ML model version", result.ml_model_version],
    ["Unavailable checks", (result.unavailable_signals || []).join(", ")],
    ["Degraded scan", result.degraded == null ? null : String(result.degraded)],
    ["Created at", result.created_at],
  ];

  const copyDetails = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(result, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Card className="mt-4 overflow-hidden">
      <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-surface/50 sm:px-6">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-ochre-soft text-ochre"><Code2 className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">Technical details</span>
          <span className="mt-0.5 block text-[11px] text-ink/50">Model probability, confidence coverage, unavailable checks and raw metadata</span>
        </span>
        {open ? <ChevronUp className="h-4 w-4 text-ink/45" /> : <ChevronDown className="h-4 w-4 text-ink/45" />}
      </button>
      {open && (
        <div className="border-t border-line px-5 py-3 sm:px-6">
          {phishingProbability !== null && (
            <div className="mb-3 rounded-xl border border-line bg-surface/60 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink/45">ML vs. heuristic reconciliation</p>
              <p className="mt-1 text-xs leading-5 text-ink/70">
                The model estimates {(phishingProbability * 100).toFixed(1)}% phishing probability and {((1 - phishingProbability) * 100).toFixed(1)}% legitimate probability. Its weighted contribution is {mlPoints.toFixed(1)} points; non-ML heuristic and reputation signals contribute {heuristicPoints.toFixed(1)} points.
              </p>
              {result.ml_prediction === "legitimate" && result.verdict !== "safe" && (
                <p className="mt-2 text-xs leading-5 text-ink/70">
                  The model leans legitimate, but the final verdict is {String(result.verdict).replaceAll("_", " ")} because independently observed heuristic/reputation evidence contributes more risk points. The model probability is not the final score and does not cancel those indicators.
                </p>
              )}
            </div>
          )}
          {result.degraded && (
            <div className="mb-3 rounded-xl border border-caution/25 bg-caution-soft/40 p-3">
              <p className="text-xs font-semibold text-ink">Degraded scan — some checks did not return usable data</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px] leading-5 text-ink/65">
                {unavailable.map((item) => <li key={item}>{item}</li>)}
              </ul>
              <p className="mt-2 text-[11px] leading-5 text-ink/60">Unavailable checks are treated as unknown, not as proof of safety. Retry on a stable network; missing checks reduce evidence coverage and confidence.</p>
            </div>
          )}
          <div className="mb-2 flex justify-end">
            <button type="button" onClick={copyDetails} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-[10px] font-semibold text-forest hover:bg-sage-soft">
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied JSON" : "Copy raw JSON"}
            </button>
          </div>
          <dl>{details.map(([label, value]) => <Detail key={label} label={label} value={value} />)}</dl>
        </div>
      )}
    </Card>
  );
}
