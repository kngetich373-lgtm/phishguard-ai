import { useState } from "react";
import { ChevronDown, ChevronUp, CircleHelp } from "lucide-react";
import { Card } from "../ui";

export default function ScoringGuide() {
  const [open, setOpen] = useState(false);
  return (
    <Card className="mt-4 overflow-hidden">
      <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-surface/50 sm:px-6">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-sage-soft text-forest"><CircleHelp className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">How scoring works</span>
          <span className="mt-0.5 block text-[11px] text-ink/50">Understand risk points, verdict thresholds and confidence</span>
        </span>
        {open ? <ChevronUp className="h-4 w-4 text-ink/45" /> : <ChevronDown className="h-4 w-4 text-ink/45" />}
      </button>
      {open && <div className="space-y-3 border-t border-line px-5 py-4 text-xs leading-5 text-ink/65 sm:px-6">
        <p><strong className="text-ink">Risk points:</strong> triggered heuristic, reputation and ML factors contribute their explicit point values. The raw sum is capped at 100 to produce the final risk score.</p>
        <ul className="space-y-1 pl-4">
          <li><strong className="text-signal">Safe:</strong> exactly 0 points.</li>
          <li><strong className="text-caution">Suspicious:</strong> above 0 and below 65.</li>
          <li><strong className="text-danger">Malicious:</strong> 65–84.9.</li>
          <li><strong className="text-danger">Very Malicious:</strong> 85–100.</li>
        </ul>
        <p><strong className="text-ink">ML probability</strong> estimates the probability that the URL is phishing. It is not the same as confidence or the final risk score.</p>
        <p><strong className="text-ink">Confidence</strong> describes live/network feature coverage (how many checks resolved), not the chance that the verdict is correct.</p>
        <p>Missing checks do not automatically add risk points. They reduce available evidence and can lower confidence.</p>
        <p className="font-medium text-ink">Automated results are decision support, not a guarantee. Verify sensitive links through the organisation's official website or a trusted channel.</p>
      </div>}
    </Card>
  );
}
