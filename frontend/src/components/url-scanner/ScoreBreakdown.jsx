import { Card } from "../ui";

export default function ScoreBreakdown({ result }) {
  const ledger = result.score_breakdown || {};
  const factors = Array.isArray(ledger.factors) ? ledger.factors : (result.risk_factors || []);
  const raw = Number(ledger.raw_points ?? result.raw_risk_points ?? factors.reduce((sum, item) => sum + Math.max(0, Number(item.points || 0)), 0));
  const cap = Number(ledger.score_cap ?? result.score_cap ?? 100);
  const finalScore = Number(ledger.final_score ?? result.risk_score ?? 0);
  const triggered = Number(ledger.triggered_signal_count ?? result.triggered_signal_count ?? factors.filter((item) => Number(item.points) > 0).length);
  const adjustment = Number(ledger.degraded_adjustment_points || 0);

  return (
    <Card className="mt-4 overflow-hidden">
      <div className="border-b border-line px-5 py-4 sm:px-6">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-orange">Point contribution ledger</p>
        <h2 className="mt-1 font-display text-lg font-semibold text-ink">How {finalScore.toFixed(0)} / 100 is reached</h2>
        <p className="mt-1 text-xs leading-5 text-ink/55">Every row is returned by the scoring API. Positive values add risk points; zero-point rows explain evidence without changing the score.</p>
      </div>
      <div className="p-4 sm:p-5">
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-surface p-3">
            <p className="text-[9px] font-bold uppercase tracking-wider text-ink/45">Raw points</p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">{raw.toFixed(1)}</p>
          </div>
          <div className="rounded-xl bg-surface p-3">
            <p className="text-[9px] font-bold uppercase tracking-wider text-ink/45">Score cap</p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-ink">{cap.toFixed(0)}</p>
          </div>
          <div className="rounded-xl bg-forest/5 p-3">
            <p className="text-[9px] font-bold uppercase tracking-wider text-forest/65">Final score</p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-forest">{finalScore.toFixed(0)}<span className="text-xs"> / 100</span></p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap justify-between gap-2 text-[10px] text-ink/50">
          <span>{triggered} triggered scoring {triggered === 1 ? "signal" : "signals"}</span>
          <span>{Math.max(0, factors.length - triggered)} explanatory / non-scoring</span>
        </div>
        <div className="mt-4 divide-y divide-line rounded-xl border border-line">
          {factors.map((factor, index) => {
            const points = Number(factor.points || 0);
            const source = factor.source === "ml_model" ? "ML score contribution" : factor.source === "reputation" ? "Threat intelligence" : "Heuristic rule";
            return (
              <div key={`${factor.source || "signal"}-${index}`} className="flex items-start gap-3 px-3 py-3 sm:px-4">
                <span className={`mt-0.5 rounded-md px-2 py-1 text-[9px] font-bold uppercase tracking-wide ${points > 0 ? "bg-caution-soft text-caution" : "bg-surface text-ink/45"}`}>
                  {points > 0 ? `+${points.toFixed(1)} pts` : "0 pts"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-ink">{factor.title || factor.name || factor.reason || `Signal ${index + 1}`}</p>
                  <p className="mt-0.5 text-[9px] font-medium uppercase tracking-wider text-ink/40">{source}{points === 0 ? " · explanatory / non-scoring" : ""}</p>
                  <p className="mt-1 break-words text-[11px] leading-5 text-ink/60">{factor.evidence || factor.reason}</p>
                </div>
                {points > 0 && <span className="shrink-0 font-mono text-[10px] text-ink/40">{Number(factor.weight_percent || 0).toFixed(1)}%</span>}
              </div>
            );
          })}
          {result.degraded && (
            <div className="flex items-start gap-3 bg-caution-soft/25 px-3 py-3 sm:px-4">
              <span className="rounded-md bg-white px-2 py-1 text-[9px] font-bold text-ink/55">{adjustment >= 0 ? "+" : ""}{adjustment.toFixed(1)} pts</span>
              <div>
                <p className="text-[11px] font-semibold text-ink">Degraded-scan adjustment</p>
                <p className="mt-1 text-[11px] leading-5 text-ink/60">{ledger.degraded_adjustment_explanation || "No points are added for missing checks. Missing data lowers evidence coverage and is reflected in confidence instead."}</p>
              </div>
            </div>
          )}
        </div>
        <p className="mt-3 text-[10px] leading-5 text-ink/45">Raw points are summed before the 0–{cap.toFixed(0)} cap. The final score is clamped to that range; the verdict is calculated from the final score.</p>
      </div>
    </Card>
  );
}
