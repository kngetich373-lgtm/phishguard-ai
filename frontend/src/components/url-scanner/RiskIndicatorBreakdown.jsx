import { useState } from "react";
import { ChevronDown, ChevronUp, BrainCircuit, Fingerprint, ShieldAlert } from "lucide-react";
import { Card } from "../ui";

export default function RiskIndicatorBreakdown({ result }) {
  const [expanded, setExpanded] = useState({});
  const factors = Array.isArray(result.risk_factors) ? result.risk_factors : [];
  const reasons = Array.isArray(result.reasons) ? result.reasons : [];
  const items = factors.length ? factors : reasons.map((reason) => ({ reason, evidence: reason, points: 0, source: "heuristic" }));
  const triggeredCount = Number(result.triggered_signal_count ?? factors.filter((factor) => Number(factor.points) > 0).length);

  const toggle = (index) => setExpanded((current) => ({ ...current, [index]: !current[index] }));

  return (
    <Card className="mt-4 overflow-hidden">
      <div className="border-b border-line px-5 py-4 sm:px-6">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-orange">Detection evidence</p>
        <h2 className="mt-1 font-display text-lg font-semibold text-ink">Indicators & scoring factors</h2>
        <p className="mt-1 text-xs leading-5 text-ink/55">{triggeredCount} triggered scoring {triggeredCount === 1 ? "signal" : "signals"} · {Math.max(0, items.length - triggeredCount)} explanatory observations. Expand an item to inspect its evidence.</p>
      </div>
      <div className="space-y-2 p-4 sm:p-5">
        {items.length ? items.map((factor, index) => {
          const isModel = factor.source === "ml_model";
          const sourceLabel = isModel ? "ML score contribution" : factor.source === "reputation" ? "Threat intelligence" : "Heuristic rule";
          const points = Number.isFinite(Number(factor.points)) && factor.points !== null ? Number(factor.points) : null;
          const isOpen = Boolean(expanded[index]);
          return (
            <article key={`${factor.source || "indicator"}-${index}`} className="overflow-hidden rounded-xl border border-line bg-white">
              <button type="button" onClick={() => toggle(index)} aria-expanded={isOpen} className="flex w-full items-center gap-3 p-3.5 text-left transition hover:bg-surface/60 sm:p-4">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${isModel ? "bg-plum-soft text-plum" : "bg-sage-soft text-forest"}`}>
                  {isModel ? <BrainCircuit className="h-4 w-4" /> : <Fingerprint className="h-4 w-4" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold text-ink">{factor.title || factor.name || (isModel ? "Machine-learning signal" : `Detection indicator ${index + 1}`)}</span>
                  <span className="mt-0.5 block truncate text-[11px] text-ink/50">{factor.reason || factor.evidence || "Detection signal returned by the scanner"}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-mono text-sm font-bold tabular-nums text-ink">{points > 0 ? "+" : ""}{points.toFixed(1)} pts</span>
                  <span className="block text-[9px] text-ink/40">{points > 0 ? Number(factor.weight_percent || 0).toFixed(1) + "% of raw" : "Explanatory only"}</span>
                </span>
                {isOpen ? <ChevronUp className="h-4 w-4 shrink-0 text-ink/45" /> : <ChevronDown className="h-4 w-4 shrink-0 text-ink/45" />}
              </button>
              {isOpen && (
                <div className="border-t border-line bg-surface/45 px-4 py-3.5 sm:px-5">
                  <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-ink/40">Supporting evidence</p>
                  <p className="mt-1.5 break-words text-xs leading-5 text-ink/75">{factor.evidence || factor.reason || "No additional evidence description was supplied by the API."}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className="rounded-md bg-white px-2 py-1 text-[9px] font-semibold uppercase tracking-wide text-ink/55 ring-1 ring-line">{sourceLabel}</span>
                    {points === 0 && <span className="rounded-md bg-white px-2 py-1 text-[9px] font-semibold text-ink/55 ring-1 ring-line">0 pts · explanatory / non-scoring</span>}
                    {factor.weight_percent != null && <span className="rounded-md bg-white px-2 py-1 text-[9px] font-semibold text-ink/55 ring-1 ring-line">Contribution share: {Number(factor.weight_percent).toFixed(1)}%</span>}
                  </div>
                </div>
              )}
            </article>
          );
        }) : (
          <div className="rounded-xl border border-dashed border-line bg-surface/50 p-5 text-center">
            <ShieldAlert className="mx-auto h-5 w-5 text-signal" />
            <p className="mt-2 text-sm font-semibold text-forest">No positive risk indicators returned</p>
            <p className="mt-1 text-xs text-ink/50">A zero score means no scoring factor contributed points in this scan. It is not a guarantee of safety.</p>
          </div>
        )}
      </div>
    </Card>
  );
}
