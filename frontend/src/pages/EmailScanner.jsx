import { useState } from "react";
import { Mail, Loader2, AlertTriangle, Info, ShieldCheck, RotateCcw } from "lucide-react";
import { scanEmail } from "../api/client";
import { Card, Button, VerdictBadge } from "../components/ui";
import RiskGauge from "../components/RiskGauge";

export default function EmailScanner() {
  const [form, setForm] = useState({ sender: "", subject: "", body: "" });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const update = key => e => setForm(current=>({...current,[key]:e.target.value}));

  const handleSubmit = async e => {
    e.preventDefault();
    if (!form.body.trim() || loading) return;
    setLoading(true); setError(""); setResult(null);
    try { const res=await scanEmail(form.subject,form.body,form.sender.trim()||undefined); setResult(res.data); }
    catch(err) { setError(err.response?.data?.detail || "We couldn't scan this email. Check your connection and try again."); }
    finally { setLoading(false); }
  };
  const reasons = Array.isArray(result?.reasons) ? result.reasons : [];
  return <main className="pg-page"><div className="pg-container">
    <div className="mb-7 flex flex-wrap items-start justify-between gap-4"><div className="flex items-start gap-3"><span className="pg-icon-tile mt-1"><Mail className="h-5 w-5"/></span><div><p className="pg-eyebrow">Inbox protection</p><h1 className="pg-title mt-1">Email scanner</h1><p className="pg-subtitle mt-2">Inspect an email's sender, subject and content for phishing signals, impersonation and suspicious requests.</p></div></div><span className="inline-flex items-center gap-2 rounded-full border border-[#DCE9DF] bg-[#F0F7F1] px-3 py-2 text-[11px] font-semibold text-[#287A58]"><ShieldCheck className="h-3.5 w-3.5"/> Private scan</span></div>
    <div className="mb-5 flex items-start gap-3 rounded-xl border border-[#F0D9C9] bg-[#FFF4EC] p-4"><Info className="mt-0.5 h-4 w-4 shrink-0 text-[#B85E3D]"/><p className="text-xs leading-5 text-[#815D4E]"><strong className="text-[#75432F]">Manual email analysis.</strong> Gmail inbox connection and automatic mailbox synchronization are not available here yet. Paste the email details below to analyze it.</p></div>
    <Card className="pg-panel pg-reveal p-5 sm:p-7"><div className="mb-5"><h2 className="font-display text-lg font-bold text-[#30231D]">Email details</h2><p className="mt-1 text-xs text-[#927F75]">Copy the message from your email client. Avoid downloading unexpected attachments.</p></div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block"><span className="mb-2 block text-xs font-bold text-[#5E4A41]">Sender address <span className="font-normal text-[#A3938B]">(optional)</span></span><input type="email" value={form.sender} onChange={update("sender")} placeholder="security@example.com" className="pg-input font-mono text-sm"/></label>
        <label className="block"><span className="mb-2 block text-xs font-bold text-[#5E4A41]">Subject line <span className="font-normal text-[#A3938B]">(optional)</span></span><input value={form.subject} onChange={update("subject")} placeholder="Your account requires attention" className="pg-input text-sm"/></label>
        <label className="block"><span className="mb-2 flex items-center justify-between text-xs font-bold text-[#5E4A41]"><span>Email body</span><span className="font-normal tabular-nums text-[#A3938B]">{form.body.length.toLocaleString()} characters</span></span><textarea value={form.body} onChange={update("body")} rows={9} maxLength={20000} placeholder="Paste the complete email body here…" className="pg-input min-h-[220px] resize-y text-sm leading-6"/></label>
        {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-[#F2D4D0] bg-[#FFF4F2] p-3 text-sm text-[#A33D34]"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0"/>{error}</div>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between"><button type="button" onClick={()=>{setForm({sender:"",subject:"",body:""});setResult(null);setError("");}} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold text-[#927F75] transition hover:bg-[#FFF4EE] hover:text-[#A94F2D]"><RotateCcw className="h-3.5 w-3.5"/> Clear form</button><Button type="submit" disabled={loading || !form.body.trim()} className="w-full sm:w-auto sm:min-w-40">{loading?<><Loader2 className="h-4 w-4 animate-spin"/> Scanning email…</>:"Analyze email"}</Button></div>
      </form>
    </Card>
    {result && <section className="pg-panel pg-reveal mt-6 p-5 sm:p-7" aria-live="polite"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1E6DF] pb-4"><div><p className="pg-eyebrow">Analysis complete</p><h2 className="mt-1 font-display text-lg font-bold text-[#30231D]">Email risk assessment</h2></div><VerdictBadge verdict={result.verdict}/></div><div className="flex flex-col items-center gap-6 pt-6 md:flex-row md:items-start"><RiskGauge score={result.risk_score} verdict={result.verdict}/><div className="min-w-0 flex-1"><div className="mb-4 flex items-baseline gap-2"><span className="font-display text-3xl font-bold tabular-nums text-[#30231D]">{Number(result.risk_score||0).toFixed(0)}</span><span className="text-xs text-[#927F75]">risk score / 100</span></div><h3 className="text-xs font-extrabold uppercase tracking-[.12em] text-[#78665E]">Why this result?</h3>{reasons.length?<ul className="mt-3 space-y-2">{reasons.map((reason,i)=><li key={i} className="flex gap-2 text-sm leading-6 text-[#5E4A41]"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D97757]"/>{reason}</li>)}</ul>:<p className="mt-2 text-sm text-[#78665E]">No additional explanation was returned by the analysis service.</p>}</div></div></section>}
  </div></main>;
}
