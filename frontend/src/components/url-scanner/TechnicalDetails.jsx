import { useState } from "react";
import { ChevronDown, ChevronUp, Code2, Copy, Check } from "lucide-react";
import { Card } from "../ui";

function Detail({ label, value }) {
  if (value === undefined || value === null || value === "") return null;
  return (
    <div className="grid gap-1 border-b border-line/70 py-2 last:border-0 sm:grid-cols-[150px_1fr] sm:gap-3">
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-ink/45">{label}</dt>
      <dd className="break-all font-mono text-[11px] leading-5 text-ink/75">{typeof value === "object" ? JSON.stringify(value) : String(value)}</dd>
    </div>
  );
}

export default function TechnicalDetails({ result }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const details = [
    ["Scan ID", result.id],
    ["Scan type", result.scan_type],
    ["Submitted URL", result.input_value],
    ["Normalised URL", result.normalized_url],
    ["Risk category", result.risk_category],
    ["Raw risk points", result.raw_risk_points],
    ["Score ceiling", result.score_cap],
    ["Confidence", result.confidence],
    ["Confidence score", result.confidence_score == null ? null : `${Math.round(result.confidence_score * 100)}%`],
    ["Operating mode", result.operating_mode],
    ["Network status", result.network_status],
    ["Scan duration", result.scan_duration_ms == null ? null : `${result.scan_duration_ms} ms`],
    ["ML prediction", result.ml_prediction],
    ["ML probability", result.ml_probability == null ? null : `${Math.round(result.ml_probability * 100)}%`],
    ["ML model", result.ml_model],
    ["ML model version", result.ml_model_version],
    ["Unavailable signals", result.unavailable_signals?.join(", ")],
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
          <span className="mt-0.5 block text-[11px] text-ink/50">Raw scan metadata, model information and signal availability</span>
        </span>
        {open ? <ChevronUp className="h-4 w-4 text-ink/45" /> : <ChevronDown className="h-4 w-4 text-ink/45" />}
      </button>
      {open && (
        <div className="border-t border-line px-5 py-3 sm:px-6">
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
