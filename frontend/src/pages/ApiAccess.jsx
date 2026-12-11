import { useEffect, useState } from "react";
import { KeyRound, Plus, Copy, Check, ShieldCheck, AlertTriangle } from "lucide-react";
import { fetchApiKeys, createApiKey } from "../api/client";

const SNIPPET = `curl -X POST https://your-domain.com/api/scan/url \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: pg_live_your_key" \\
  -d '{"url": "https://example.com/reset-password"}'`;

export default function ApiAccess() {
  const [keys,setKeys]=useState([]);
  const [creating,setCreating]=useState(false);
  const [copiedId,setCopiedId]=useState(null);
  const [error,setError]=useState("");
  const load=()=>fetchApiKeys().then(res=>setKeys(Array.isArray(res.data)?res.data:[])).catch(()=>setError("API keys could not be loaded. Please refresh and try again."));
  useEffect(()=>{load();},[]);
  const handleCreate=async()=>{
    setCreating(true);setError("");
    try{const response=await createApiKey("Default key");setKeys(current=>[response.data,...current]);}
    catch(err){setError(err.response?.data?.detail||"Could not create an API key.");}
    finally{setCreating(false);}
  };
  const handleCopy=async key=>{
    try{await navigator.clipboard.writeText(key.key);setCopiedId(key.id);window.setTimeout(()=>setCopiedId(null),1500);}
    catch{setError("Clipboard access was blocked. Select and copy the key manually.");}
  };
  return <main className="pg-page"><div className="pg-container max-w-4xl">
    <div className="mb-7 flex items-start gap-3"><span className="pg-icon-tile mt-1"><KeyRound className="h-5 w-5"/></span><div><p className="pg-eyebrow">Developer tools</p><h1 className="pg-title mt-1">API access</h1><p className="pg-subtitle mt-2">Create and manage keys for integrating PhishGuard scanning into your applications.</p></div></div>
    <section className="pg-panel pg-reveal p-5 sm:p-7"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-display text-lg font-bold text-[#30231D]">Your API keys</h2><p className="mt-1 text-xs text-[#927F75]">Treat each key like a password. Do not commit it to source control.</p></div><button type="button" onClick={handleCreate} disabled={creating} className="pg-button"><Plus className="h-4 w-4"/>{creating?"Creating…":"Create API key"}</button></div>
      {error&&<p role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-[#F0CBC6] bg-[#FFF4F2] p-3 text-xs text-[#A33D34]"><AlertTriangle className="h-4 w-4 shrink-0"/>{error}</p>}
      {keys.length===0?<div className="rounded-xl border border-dashed border-[#EEDFD6] bg-[#FFFAF7] px-4 py-9 text-center"><ShieldCheck className="mx-auto h-6 w-6 text-[#C98A70]"/><p className="mt-2 text-sm font-semibold text-[#5E4A41]">No API keys yet</p><p className="mt-1 text-xs text-[#927F75]">Create a key when you're ready to connect an application.</p></div>:<div className="space-y-2">{keys.map(k=><div key={k.id} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-[#F0E4DC] bg-white p-3 sm:p-4"><div className="min-w-0"><p className="text-xs font-bold text-[#30231D]">{k.label||"API key"}</p><p className="mt-1 truncate font-mono text-[11px] text-[#927F75]">{k.key}</p></div><button type="button" onClick={()=>handleCopy(k)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[#927F75] transition hover:bg-[#FFF0E8] hover:text-[#A94F2D]" aria-label={copiedId===k.id?"Key copied":"Copy API key"}>{copiedId===k.id?<Check className="h-4 w-4 text-[#287A58]"/>:<Copy className="h-4 w-4"/>}</button></div>)}</div>}
    </section>
    <section className="pg-panel mt-5 p-5 sm:p-7"><div className="mb-4"><p className="pg-eyebrow">Get started</p><h2 className="mt-1 font-display text-lg font-bold text-[#30231D]">Example request</h2><p className="mt-1 text-xs text-[#927F75]">Replace the host and placeholder key with your deployment details.</p></div><pre className="overflow-x-auto rounded-xl border border-[#E9D8CE] bg-[#33251F] p-4 text-[11px] leading-6 text-[#FFE5D8] sm:text-xs">{SNIPPET}</pre><p className="mt-3 text-xs leading-6 text-[#78665E]">Available scan endpoints: <code className="rounded bg-[#FFF3EC] px-1.5 py-0.5 font-mono text-[#8F482F]">POST /api/scan/url</code>, <code className="rounded bg-[#FFF3EC] px-1.5 py-0.5 font-mono text-[#8F482F]">POST /api/scan/sms</code> and <code className="rounded bg-[#FFF3EC] px-1.5 py-0.5 font-mono text-[#8F482F]">POST /api/scan/email</code>. Interactive API documentation is available at <code className="rounded bg-[#FFF3EC] px-1.5 py-0.5 font-mono text-[#8F482F]">/docs</code> on your backend deployment.</p></section>
  </div></main>;
}
