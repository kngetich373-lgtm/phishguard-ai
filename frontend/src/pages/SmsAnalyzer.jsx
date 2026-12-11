import { useState } from "react";
import { MessageSquareWarning, Loader2, AlertTriangle, ShieldCheck, ClipboardPaste, RotateCcw } from "lucide-react";
import { scanSms } from "../api/client";
import { Card, Button, VerdictBadge } from "../components/ui";
import RiskGauge from "../components/RiskGauge";

export default function SmsAnalyzer() {
  const [message, setMessage] = useState("");
  const [sender, setSender] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!message.trim() || loading) return;
    setLoading(true); setError(""); setResult(null);
    try {
      const res = await scanSms(message.trim(), sender.trim() || undefined);
      setResult(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || "We couldn't analyze this message. Check your connection and try again.");
    } finally { setLoading(false); }
  };

  const reasons = Array.isArray(result?.reasons) ? result.reasons : [];
  return <main className="pg-page">
    <div className="pg-container">
      <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3"><span className="pg-icon-tile mt-1"><MessageSquareWarning className="h-5 w-5"/></span><div><p className="pg-eyebrow">Message protection</p><h1 className="pg-title mt-1">SMS analyzer</h1><p className="pg-subtitle mt-2">Check suspicious texts for smishing signals before you tap a link, reply, or share personal information.</p></div></div>
        <span className="inline-flex items-center gap-2 rounded-full border border-[#DCE9DF] bg-[#F0F7F1] px-3 py-2 text-[11px] font-semibold text-[#287A58]"><ShieldCheck className="h-3.5 w-3.5"/> Private scan</span>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(260px,.8fr)]">
        <Card className="pg-panel pg-reveal p-5 sm:p-7">
          <div className="mb-5"><h2 className="font-display text-lg font-bold text-[#30231D]">Review a text message</h2><p className="mt-1 text-xs leading-5 text-[#927F75]">Paste the message exactly as received. Do not open any links first.</p></div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block"><span className="mb-2 block text-xs font-bold text-[#5E4A41]">Sender or phone number <span className="font-normal text-[#A3938B]">(optional)</span></span><input value={sender} onChange={e=>setSender(e.target.value)} placeholder="e.g. +254 7XX XXX XXX or sender ID" className="pg-input font-mono text-sm"/></label>
            <label className="block"><span className="mb-2 flex items-center justify-between text-xs font-bold text-[#5E4A41]"><span>Message content</span><span className="font-normal tabular-nums text-[#A3938B]">{message.length.toLocaleString()} characters</span></span><textarea value={message} onChange={e=>setMessage(e.target.value)} rows={8} maxLength={10000} placeholder="Paste the complete SMS here…" className="pg-input min-h-[190px] resize-y text-sm leading-6"/></label>
            {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-[#F2D4D0] bg-[#FFF4F2] p-3 text-sm text-[#A33D34]"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0"/>{error}</div>}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between"><button type="button" onClick={()=>{setMessage("");setSender("");setResult(null);setError("");}} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold text-[#927F75] transition hover:bg-[#FFF4EE] hover:text-[#A94F2D]"><RotateCcw className="h-3.5 w-3.5"/> Clear form</button><Button type="submit" disabled={loading || !message.trim()} className="w-full sm:w-auto sm:min-w-40">{loading?<><Loader2 className="h-4 w-4 animate-spin"/> Analyzing message…</>:"Analyze message"}</Button></div>
          </form>
        </Card>
        <aside className="space-y-4">
          <div className="pg-panel p-5"><div className="flex items-center gap-2"><ClipboardPaste className="h-4 w-4 text-[#B85E3D]"/><h3 className="text-sm font-bold text-[#30231D]">What to include</h3></div><ul className="mt-3 space-y-2 text-xs leading-5 text-[#78665E]"><li>• The full message, including links and phone numbers.</li><li>• Sender ID or number, if visible.</li><li>• Any urgency, payment, account or verification language.</li></ul></div>
          <div className="rounded-xl border border-[#F1DED3] bg-[#FFF2EA] p-5"><p className="text-xs font-bold text-[#8F482F]">Stay safe</p><p className="mt-1.5 text-xs leading-5 text-[#8B6758]">A scan is an aid, not a guarantee. Never share passwords, one-time codes or payment PINs in response to an unexpected message.</p></div>
        </aside>
      </div>
      {result && <section className="pg-panel pg-reveal mt-6 p-5 sm:p-7" aria-live="polite"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1E6DF] pb-4"><div><p className="pg-eyebrow">Analysis complete</p><h2 className="mt-1 font-display text-lg font-bold text-[#30231D]">Message risk assessment</h2></div><VerdictBadge verdict={result.verdict}/></div><div className="flex flex-col items-center gap-6 pt-6 md:flex-row md:items-start"><RiskGauge score={result.risk_score} verdict={result.verdict}/><div className="min-w-0 flex-1"><div className="mb-4 flex items-baseline gap-2"><span className="font-display text-3xl font-bold tabular-nums text-[#30231D]">{Number(result.risk_score||0).toFixed(0)}</span><span className="text-xs text-[#927F75]">risk score / 100</span></div><h3 className="text-xs font-extrabold uppercase tracking-[.12em] text-[#78665E]">Why this result?</h3>{reasons.length?<ul className="mt-3 space-y-2">{reasons.map((reason,i)=><li key={i} className="flex gap-2 text-sm leading-6 text-[#5E4A41]"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D97757]"/>{reason}</li>)}</ul>:<p className="mt-2 text-sm text-[#78665E]">No additional explanation was returned by the analysis service.</p>}<p className="mt-4 break-words rounded-lg bg-[#FFF8F3] p-3 text-xs leading-5 text-[#78665E]">{result.input_value || message}</p></div></div></section>}
    </div>
  </main>;
}
