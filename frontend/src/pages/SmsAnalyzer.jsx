import { useState } from "react";
import {
  AlertTriangle, ArrowRight, CheckCircle2, CircleAlert, ClipboardCheck,
  Info, Loader2, LockKeyhole, MessageSquareWarning, RotateCcw, ShieldCheck,
  Sparkles, X,
} from "lucide-react";
import { scanSms } from "../api/client";
import { Card, Button, VerdictBadge } from "../components/ui";
import RiskGauge from "../components/RiskGauge";
import RecommendedResponse from "../components/RecommendedResponse";

const MAX_MESSAGE_LENGTH = 10_000;
const EXAMPLES = [
  { label: "Urgent account warning", description: "Unexpected account suspension", message: "Your account has been temporarily restricted. Verify your details at https://account-check.example.com to restore access." },
  { label: "Prize notification", description: "Unexpected reward or giveaway", message: "Congratulations! You have been selected for a reward. Claim it today using the link in this message." },
  { label: "Delivery update", description: "Unexpected parcel fee request", message: "Your parcel is on hold. Pay the small redelivery fee using the payment link to receive your package." },
];

function getErrorMessage(error) {
  const detail = error?.response?.data?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail)) {
    const messages = detail.map((item) => item?.msg).filter(Boolean);
    if (messages.length) return messages.join("; ");
  }
  if (!error?.response) return "We couldn't reach the scanning service. Check your connection and try again.";
  if (error.response.status >= 500) return "The scanning service is temporarily unavailable. Please try again shortly.";
  return "We couldn't analyse this message. Check the text and try again.";
}

function EmptyState() {
  return (
    <Card className="mt-5 border-dashed bg-white/65 p-6 sm:p-8">
      <div className="mx-auto flex max-w-md flex-col items-center text-center">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-sage-soft text-forest"><ShieldCheck className="h-6 w-6" /></span>
        <h2 className="mt-4 font-display text-base font-semibold text-ink">Check a message before you respond</h2>
        <p className="mt-2 text-xs leading-6 text-ink/55">Paste the message exactly as received. PhishGuard checks its wording, sender details and embedded links for potential smishing indicators.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2 text-[10px] font-medium text-ink/45">
          <span className="rounded-full border border-line bg-white px-2.5 py-1">No link opening</span>
          <span className="rounded-full border border-line bg-white px-2.5 py-1">Explainable results</span>
          <span className="rounded-full border border-line bg-white px-2.5 py-1">Action guidance</span>
        </div>
      </div>
    </Card>
  );
}

function ScanError({ message, onDismiss }) {
  return (
    <div className="mt-5 flex items-start gap-3 rounded-xl border border-danger/20 bg-danger-soft/40 p-4" role="alert">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
      <div className="min-w-0 flex-1"><p className="text-xs font-semibold text-ink">Analysis could not be completed</p><p className="mt-1 text-xs leading-5 text-ink/65">{message}</p></div>
      <button type="button" onClick={onDismiss} aria-label="Dismiss error" className="rounded-md p-1 text-ink/40 transition hover:bg-white hover:text-ink"><X className="h-4 w-4" /></button>
    </div>
  );
}

function SmsResult({ result, onNewScan }) {
  const score = Math.max(0, Math.min(100, Number(result.risk_score) || 0));
  const reasons = Array.isArray(result.reasons) ? result.reasons : [];
  return (
    <section className="mt-6 space-y-4" aria-live="polite">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-[#FFFEFB] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-signal" /><span className="text-xs font-semibold text-ink">Message analysis complete</span></div>
          <button type="button" onClick={onNewScan} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-forest transition hover:text-forest-deep"><RotateCcw className="h-3.5 w-3.5" /> New analysis</button>
        </div>
        <div className="grid gap-5 p-5 sm:p-6 md:grid-cols-[180px_minmax(0,1fr)] md:gap-7">
          <div className="flex flex-col items-center justify-center rounded-2xl bg-surface/70 p-4">
            <RiskGauge score={score} verdict={result.verdict} />
            <p className="mt-2 font-mono text-lg font-bold tabular-nums text-ink">{score.toFixed(0)}<span className="ml-1 text-[10px] font-medium text-ink/40">/ 100 risk</span></p>
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-ink/40">Security verdict</p>
            <div className="mt-2 flex flex-wrap items-center gap-2"><VerdictBadge verdict={result.verdict} /><span className="text-[10px] text-ink/40">Automated risk assessment</span></div>
            <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.15em] text-ink/40">Message analysed</p>
            <blockquote className="mt-2 max-h-32 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-surface px-3.5 py-3 text-xs leading-5 text-ink/70">{result.input_value || "Message text unavailable"}</blockquote>
            <div className="mt-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-ink/40">Why this verdict?</p>
              {reasons.length ? <ul className="mt-2 space-y-2">{reasons.map((reason, index) => <li key={index} className="flex gap-2 text-xs leading-5 text-ink/70"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-orange" /><span>{reason}</span></li>)}</ul> : <p className="mt-2 text-xs leading-5 text-ink/55">No explanatory indicators were returned by the scanning service.</p>}
            </div>
          </div>
        </div>
        <div className="flex items-start gap-2 border-t border-line bg-surface/45 px-5 py-3 sm:px-6"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink/40" /><p className="text-[10px] leading-5 text-ink/45">A risk score is an automated assessment, not proof that a message is genuine or fraudulent. Verify important requests independently.</p></div>
      </Card>
      <RecommendedResponse verdict={result.verdict} />
    </section>
  );
}

export default function SmsAnalyzer() {
  const [message, setMessage] = useState("");
  const [sender, setSender] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    const text = message.trim();
    if (!text || loading) return;
    setLoading(true); setError(""); setResult(null);
    try {
      const response = await scanSms(text, sender.trim() || undefined);
      setResult(response.data);
    } catch (scanError) {
      setError(getErrorMessage(scanError));
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => { setMessage(""); setSender(""); setResult(null); setError(""); };
  const useExample = (sample) => { setMessage(sample); setResult(null); setError(""); };

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
      <header className="mb-7 flex items-start gap-3">
        <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-forest text-white shadow-sm"><MessageSquareWarning className="h-5 w-5" /></span>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-orange">Smishing protection</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">SMS Analyzer</h1>
          <p className="mt-1 max-w-2xl text-[13px] leading-6 text-ink/55">Inspect suspicious text messages for phishing tactics, deceptive links and social-engineering language before you act.</p>
        </div>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(260px,.8fr)]">
        <Card className="overflow-hidden">
          <div className="border-b border-line bg-[#FFFEFB] px-5 py-4 sm:px-6">
            <div className="flex items-center gap-2"><ClipboardCheck className="h-4 w-4 text-forest" /><h2 className="text-sm font-semibold text-ink">Inspect a text message</h2></div>
            <p className="mt-1 text-[11px] leading-5 text-ink/45">Paste the original message without changing its wording.</p>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <label htmlFor="sms-message" className="text-xs font-semibold text-ink">Message content <span className="text-orange">*</span></label>
                <span className={`font-mono text-[10px] tabular-nums ${message.length > MAX_MESSAGE_LENGTH ? "text-danger" : "text-ink/35"}`}>{message.length.toLocaleString()} / {MAX_MESSAGE_LENGTH.toLocaleString()}</span>
              </div>
              <textarea id="sms-message" value={message} onChange={(event) => { setMessage(event.target.value.slice(0, MAX_MESSAGE_LENGTH)); setError(""); setResult(null); }} rows={7} maxLength={MAX_MESSAGE_LENGTH} required aria-describedby="sms-message-help" placeholder="Paste the complete SMS here… Include any link exactly as it appeared in the message." className="min-h-44 w-full resize-y rounded-xl border border-line bg-white px-4 py-3 text-[13px] leading-6 text-ink outline-none transition placeholder:text-ink/30 focus:border-forest/50 focus:ring-4 focus:ring-forest/10" />
              <p id="sms-message-help" className="mt-1.5 text-[10px] leading-5 text-ink/40">Keep the wording and links intact so the scanner can inspect the available indicators.</p>
            </div>
            <div>
              <label htmlFor="sms-sender" className="mb-2 block text-xs font-semibold text-ink">Sender number or name <span className="font-normal text-ink/35">(optional)</span></label>
              <input id="sms-sender" value={sender} onChange={(event) => setSender(event.target.value)} maxLength={256} placeholder="e.g. +254 7XX XXX XXX or sender ID" className="w-full rounded-xl border border-line bg-white px-4 py-3 text-[13px] text-ink outline-none transition placeholder:text-ink/30 focus:border-forest/50 focus:ring-4 focus:ring-forest/10" />
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
              <button type="button" onClick={handleClear} disabled={loading || (!message && !sender && !result)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold text-ink/55 transition hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"><RotateCcw className="h-3.5 w-3.5" /> Clear</button>
              <Button type="submit" disabled={loading || !message.trim()} className="w-full px-5 sm:w-auto sm:min-w-44">{loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Analysing message…</> : <>Analyse SMS <ArrowRight className="h-4 w-4" /></>}</Button>
            </div>
            {loading && <div className="rounded-lg border border-forest/10 bg-sage-soft/50 p-3" role="status" aria-live="polite"><div className="flex items-center gap-2 text-xs font-medium text-forest"><span className="h-2 w-2 animate-pulse rounded-full bg-forest" /> Reviewing message indicators</div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white"><div className="h-full w-1/2 animate-pulse rounded-full bg-forest" /></div><p className="mt-2 text-[10px] text-ink/45">The scan may take a little while if the message contains links that need inspection.</p></div>}
          </form>
        </Card>

        <aside className="space-y-4">
          <Card className="p-5 sm:p-6">
            <div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-orange" /><h2 className="text-sm font-semibold text-ink">Try an example</h2></div>
            <p className="mt-1 text-[11px] leading-5 text-ink/45">Load a sample into the form. It will not be scanned until you submit it.</p>
            <div className="mt-4 space-y-2">
              {EXAMPLES.map((example) => <button key={example.label} type="button" onClick={() => useExample(example.message)} disabled={loading} className="pg-interactive group flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-white px-3.5 py-3 text-left transition hover:border-forest/25 hover:bg-surface disabled:opacity-50"><span className="min-w-0"><span className="block text-xs font-semibold text-ink">{example.label}</span><span className="mt-0.5 block text-[10px] text-ink/45">{example.description}</span></span><ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink/30 transition group-hover:translate-x-0.5 group-hover:text-forest" /></button>)}
            </div>
          </Card>
          <Card className="border-forest/10 bg-sage-soft/35 p-5">
            <div className="flex items-start gap-2.5"><LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-forest" /><div><h2 className="text-xs font-semibold text-ink">Protect sensitive information</h2><p className="mt-1 text-[11px] leading-5 text-ink/60">Do not paste passwords, PINs, one-time passcodes, full payment details or other secrets. Remove personal information that is not needed for the analysis.</p></div></div>
          </Card>
          <div className="flex items-start gap-2 px-1"><CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange" /><p className="text-[10px] leading-5 text-ink/45">PhishGuard provides decision support. A low-risk result does not guarantee that a sender or message is legitimate.</p></div>
        </aside>
      </div>

      {error && <ScanError message={error} onDismiss={() => setError("")} />}
      {result ? <SmsResult result={result} onNewScan={handleClear} /> : !loading && <EmptyState />}
    </main>
  );
}
