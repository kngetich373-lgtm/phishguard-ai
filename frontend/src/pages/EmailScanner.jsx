import { useState } from "react";
import {
  AlertTriangle, ArrowRight, CheckCircle2, CircleAlert, ClipboardCheck,
  Info, Loader2, LockKeyhole, Mail, RotateCcw, ShieldCheck, Sparkles, X,
} from "lucide-react";
import { scanEmail } from "../api/client";
import { Card, Button, VerdictBadge } from "../components/ui";
import RiskGauge from "../components/RiskGauge";
import RecommendedResponse from "../components/RecommendedResponse";

const MAX_BODY_LENGTH = 20_000;
const EXAMPLES = [
  {
    label: "Account verification request",
    description: "Unexpected request to confirm account details",
    sender: "security@example.invalid",
    subject: "Action required: verify your account",
    body: "We detected an unusual sign-in attempt. Your account may be restricted unless you verify your details immediately. Use the link below to continue: https://account-review.example.invalid/verify\n\nIf you did not request this, contact support through the official website.",
  },
  {
    label: "Invoice attachment notice",
    description: "Unexpected invoice or payment document",
    sender: "billing@example.invalid",
    subject: "Outstanding invoice - payment today",
    body: "Please review the attached invoice and arrange payment today to avoid a service interruption. If you have questions, reply to this email.",
  },
  {
    label: "Routine team update",
    description: "A neutral example for testing the form",
    sender: "updates@example.invalid",
    subject: "Weekly project update",
    body: "Hello team, the weekly project update is now available in the usual shared workspace. Please review it during your next check-in and let me know if anything needs clarification.",
  },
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
  return "We couldn't analyse this email. Check the supplied fields and try again.";
}

function ScanError({ message, onDismiss }) {
  return (
    <div className="mt-5 flex items-start gap-3 rounded-xl border border-danger/20 bg-danger-soft/40 p-4" role="alert">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-ink">Analysis could not be completed</p>
        <p className="mt-1 text-xs leading-5 text-ink/65">{message}</p>
      </div>
      <button type="button" onClick={onDismiss} aria-label="Dismiss error" className="rounded-md p-1 text-ink/40 transition hover:bg-white hover:text-ink"><X className="h-4 w-4" /></button>
    </div>
  );
}

function EmptyState() {
  return (
    <Card className="mt-5 border-dashed bg-white/65 p-6 sm:p-8">
      <div className="mx-auto flex max-w-md flex-col items-center text-center">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-sage-soft text-forest"><ShieldCheck className="h-6 w-6" /></span>
        <h2 className="mt-4 font-display text-base font-semibold text-ink">Review an email before you act</h2>
        <p className="mt-2 text-xs leading-6 text-ink/55">Include the sender, subject and full message body when available. PhishGuard checks the content for potential phishing indicators and explains the returned risk assessment.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2 text-[10px] font-medium text-ink/45">
          <span className="rounded-full border border-line bg-white px-2.5 py-1">Manual email review</span>
          <span className="rounded-full border border-line bg-white px-2.5 py-1">Explainable results</span>
          <span className="rounded-full border border-line bg-white px-2.5 py-1">Action guidance</span>
        </div>
      </div>
    </Card>
  );
}

function EmailResult({ result, onNewScan }) {
  const score = Math.max(0, Math.min(100, Number(result.risk_score) || 0));
  const reasons = Array.isArray(result.reasons) ? result.reasons : [];
  return (
    <section className="mt-6 space-y-4" aria-live="polite">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-[#FFFEFB] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-signal" /><span className="text-xs font-semibold text-ink">Email analysis complete</span></div>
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
            <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.15em] text-ink/40">Email analysed</p>
            <blockquote className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-surface px-3.5 py-3 text-xs leading-5 text-ink/70">{result.input_value || "Email content unavailable"}</blockquote>
            <div className="mt-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-ink/40">Why this verdict?</p>
              {reasons.length ? <ul className="mt-2 space-y-2">{reasons.map((reason, index) => <li key={index} className="flex gap-2 text-xs leading-5 text-ink/70"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-orange" /><span>{reason}</span></li>)}</ul> : <p className="mt-2 text-xs leading-5 text-ink/55">No explanatory indicators were returned by the scanning service.</p>}
            </div>
          </div>
        </div>
        <div className="flex items-start gap-2 border-t border-line bg-surface/45 px-5 py-3 sm:px-6"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink/40" /><p className="text-[10px] leading-5 text-ink/45">A risk score is an automated assessment, not proof that an email or sender is genuine. Verify important requests independently.</p></div>
      </Card>
      <RecommendedResponse verdict={result.verdict} />
    </section>
  );
}

export default function EmailScanner() {
  const [form, setForm] = useState({ sender: "", subject: "", body: "" });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const update = (key) => (event) => {
    const value = event.target.value;
    setForm((current) => ({ ...current, [key]: value }));
    setError("");
    setResult(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.body.trim() || loading) return;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const response = await scanEmail(form.subject.trim(), form.body.trim(), form.sender.trim() || undefined);
      setResult(response.data);
    } catch (scanError) {
      setError(getErrorMessage(scanError));
    } finally {
      setLoading(false);
    }
  };

  const clearForm = () => {
    setForm({ sender: "", subject: "", body: "" });
    setResult(null);
    setError("");
  };

  const loadExample = (example) => {
    setForm({ sender: example.sender, subject: example.subject, body: example.body });
    setResult(null);
    setError("");
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
      <header className="mb-7 flex items-start gap-3">
        <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-forest text-white shadow-sm"><Mail className="h-5 w-5" /></span>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-orange">Email threat protection</p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Email Analyzer</h1>
          <p className="mt-1 max-w-2xl text-[13px] leading-6 text-ink/55">Inspect suspicious emails for impersonation, deceptive requests, malicious links and social-engineering language before you respond.</p>
        </div>
      </header>

      <div className="mb-5 flex items-start gap-3 rounded-xl border border-forest/15 bg-sage-soft/35 px-4 py-3.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-forest" />
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink">Manual email analysis</p>
          <p className="mt-1 text-[11px] leading-5 text-ink/60">Gmail inbox connection is not available yet. You can still analyse an email by pasting its sender, subject and body below. Do not open attachments or links to collect this information.</p>
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(260px,.8fr)]">
        <Card className="overflow-hidden">
          <div className="border-b border-line bg-[#FFFEFB] px-5 py-4 sm:px-6">
            <div className="flex items-center gap-2"><ClipboardCheck className="h-4 w-4 text-forest" /><h2 className="text-sm font-semibold text-ink">Inspect an email</h2></div>
            <p className="mt-1 text-[11px] leading-5 text-ink/45">Copy the original text where possible. The message body is required; sender and subject are optional.</p>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
            <div>
              <label htmlFor="email-sender" className="mb-2 block text-xs font-semibold text-ink">Sender address <span className="font-normal text-ink/35">(optional)</span></label>
              <input id="email-sender" type="text" autoComplete="off" maxLength={320} value={form.sender} onChange={update("sender")} placeholder="e.g. security@example.com" className="w-full rounded-xl border border-line bg-white px-4 py-3 text-[13px] text-ink outline-none transition placeholder:text-ink/30 focus:border-forest/50 focus:ring-4 focus:ring-forest/10" />
            </div>
            <div>
              <label htmlFor="email-subject" className="mb-2 block text-xs font-semibold text-ink">Subject line <span className="font-normal text-ink/35">(optional)</span></label>
              <input id="email-subject" type="text" maxLength={998} value={form.subject} onChange={update("subject")} placeholder="Paste the original email subject" className="w-full rounded-xl border border-line bg-white px-4 py-3 text-[13px] text-ink outline-none transition placeholder:text-ink/30 focus:border-forest/50 focus:ring-4 focus:ring-forest/10" />
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <label htmlFor="email-body" className="text-xs font-semibold text-ink">Email body <span className="text-orange">*</span></label>
                <span className="font-mono text-[10px] tabular-nums text-ink/35">{form.body.length.toLocaleString()} / {MAX_BODY_LENGTH.toLocaleString()}</span>
              </div>
              <textarea id="email-body" value={form.body} onChange={(event) => { setForm((current) => ({ ...current, body: event.target.value.slice(0, MAX_BODY_LENGTH) })); setError(""); setResult(null); }} rows={9} maxLength={MAX_BODY_LENGTH} required aria-describedby="email-body-help" placeholder="Paste the complete email body here… Keep URLs and wording exactly as received." className="min-h-52 w-full resize-y rounded-xl border border-line bg-white px-4 py-3 text-[13px] leading-6 text-ink outline-none transition placeholder:text-ink/30 focus:border-forest/50 focus:ring-4 focus:ring-forest/10" />
              <p id="email-body-help" className="mt-1.5 text-[10px] leading-5 text-ink/40">Include visible links and message wording. Do not download or open attachments to inspect them.</p>
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
              <button type="button" onClick={clearForm} disabled={loading || (!form.sender && !form.subject && !form.body && !result)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold text-ink/55 transition hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"><RotateCcw className="h-3.5 w-3.5" /> Clear</button>
              <Button type="submit" disabled={loading || !form.body.trim()} className="w-full px-5 sm:w-auto sm:min-w-44">{loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Analysing email…</> : <>Analyse email <ArrowRight className="h-4 w-4" /></>}</Button>
            </div>
            {loading && <div className="rounded-lg border border-forest/10 bg-sage-soft/50 p-3" role="status" aria-live="polite"><div className="flex items-center gap-2 text-xs font-medium text-forest"><span className="h-2 w-2 animate-pulse rounded-full bg-forest" /> Reviewing email indicators</div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white"><div className="h-full w-1/2 animate-pulse rounded-full bg-forest" /></div><p className="mt-2 text-[10px] text-ink/45">Analysis may take a little while while embedded links are inspected.</p></div>}
          </form>
        </Card>

        <aside className="space-y-4">
          <Card className="p-5 sm:p-6">
            <div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-orange" /><h2 className="text-sm font-semibold text-ink">Try an example</h2></div>
            <p className="mt-1 text-[11px] leading-5 text-ink/45">Load a sample into the form. Nothing is sent for analysis until you submit it.</p>
            <div className="mt-4 space-y-2">
              {EXAMPLES.map((example) => <button key={example.label} type="button" onClick={() => loadExample(example)} disabled={loading} className="pg-interactive group flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-white px-3.5 py-3 text-left transition hover:border-forest/25 hover:bg-surface disabled:opacity-50"><span className="min-w-0"><span className="block text-xs font-semibold text-ink">{example.label}</span><span className="mt-0.5 block text-[10px] text-ink/45">{example.description}</span></span><ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink/30 transition group-hover:translate-x-0.5 group-hover:text-forest" /></button>)}
            </div>
          </Card>
          <Card className="border-forest/10 bg-sage-soft/35 p-5">
            <div className="flex items-start gap-2.5"><LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-forest" /><div><h2 className="text-xs font-semibold text-ink">Protect confidential information</h2><p className="mt-1 text-[11px] leading-5 text-ink/60">Remove passwords, one-time codes, account numbers, personal data and confidential business information that are not needed for analysis.</p></div></div>
          </Card>
          <div className="flex items-start gap-2 px-1"><CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange" /><p className="text-[10px] leading-5 text-ink/45">PhishGuard provides decision support. A low-risk result does not guarantee that an email is legitimate.</p></div>
        </aside>
      </div>

      {error && <ScanError message={error} onDismiss={() => setError("")} />}
      {result ? <EmailResult result={result} onNewScan={clearForm} /> : !loading && <EmptyState />}
    </main>
  );
}
