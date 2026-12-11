import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, Radio, Search, ShieldAlert, Filter, WifiOff } from "lucide-react";
import { fetchAlerts } from "../api/client";
import { Card, VerdictBadge } from "../components/ui";

const severityLabel = value => String(value || "").trim().toLowerCase().replace(/[ -]+/g,"_");
export default function Alerts() {
  const [alerts,setAlerts]=useState([]);
  const [connected,setConnected]=useState(false);
  const [query,setQuery]=useState("");
  const [filter,setFilter]=useState("all");
  const [loadError,setLoadError]=useState("");
  const wsRef=useRef(null);

  useEffect(()=>{
    let active=true;
    fetchAlerts().then(res=>{if(active)setAlerts(Array.isArray(res.data)?res.data:res.data?.items||[]);}).catch(()=>{if(active)setLoadError("Alert history could not be loaded. Live notifications may still arrive.");});
    const protocol=window.location.protocol==="https:"?"wss":"ws";
    const token=localStorage.getItem("pg_token");
    const host=import.meta.env.DEV?`${window.location.hostname}:8000`:window.location.host;
    const wsUrl=`${protocol}://${host}/api/alerts/ws?token=${encodeURIComponent(token||"")}`;
    try{
      const ws=new WebSocket(wsUrl);wsRef.current=ws;
      ws.onopen=()=>setConnected(true);ws.onclose=()=>setConnected(false);ws.onerror=()=>setConnected(false);
      ws.onmessage=event=>{try{const data=JSON.parse(event.data);if(data.type==="alert")setAlerts(prev=>[{id:data.id||`${data.created_at||Date.now()}-${data.title||"alert"}`,title:data.title||"Security alert",message:data.message||"",severity:data.severity||"suspicious",created_at:data.created_at||new Date().toISOString(),read:false},...prev]);}catch{/* Ignore malformed socket payloads. */}};
    }catch{setConnected(false);}
    return()=>{active=false;wsRef.current?.close();};
  },[]);

  const visible=useMemo(()=>alerts.filter(alert=>{
    const matchesSeverity=filter==="all"||severityLabel(alert.severity)===filter;
    const haystack=`${alert.title||""} ${alert.message||""}`.toLowerCase();
    return matchesSeverity&&haystack.includes(query.toLowerCase().trim());
  }),[alerts,filter,query]);
  const counts=useMemo(()=>({all:alerts.length,malicious:alerts.filter(a=>["malicious","very_malicious"].includes(severityLabel(a.severity))).length,suspicious:alerts.filter(a=>severityLabel(a.severity)==="suspicious").length}),[alerts]);

  return <main className="pg-page"><div className="pg-container max-w-5xl">
    <div className="mb-7 flex flex-wrap items-start justify-between gap-4"><div className="flex items-start gap-3"><span className="pg-icon-tile mt-1"><Bell className="h-5 w-5"/></span><div><p className="pg-eyebrow">Threat activity</p><h1 className="pg-title mt-1">Security alerts</h1><p className="pg-subtitle mt-2">A live feed of suspicious and malicious activity detected across your account.</p></div></div><span className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-[11px] font-bold ${connected?"border-[#DCE9DF] bg-[#F0F7F1] text-[#287A58]":"border-[#EEDFD6] bg-white text-[#927F75]"}`}>{connected?<Radio className="h-3.5 w-3.5"/>:<WifiOff className="h-3.5 w-3.5"/>}{connected?"Live connection":"Live connection offline"}</span></div>
    <div className="mb-5 grid grid-cols-3 gap-3"><div className="pg-panel p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-[#A3938B]">All alerts</p><p className="mt-1 font-display text-2xl font-bold text-[#30231D]">{counts.all}</p></div><div className="pg-panel p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-[#A3938B]">High risk</p><p className="mt-1 font-display text-2xl font-bold text-[#A33D34]">{counts.malicious}</p></div><div className="pg-panel p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-[#A3938B]">Suspicious</p><p className="mt-1 font-display text-2xl font-bold text-[#A86C1D]">{counts.suspicious}</p></div></div>
    <div className="pg-panel mb-4 flex flex-col gap-3 p-3 sm:flex-row sm:items-center"><label className="relative min-w-0 flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A3938B]"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search alert title or message…" className="pg-input pl-9 text-sm"/></label><label className="flex items-center gap-2 text-xs font-semibold text-[#78665E]"><Filter className="h-4 w-4"/><select value={filter} onChange={e=>setFilter(e.target.value)} className="pg-input min-w-36 text-sm"><option value="all">All severities</option><option value="suspicious">Suspicious</option><option value="malicious">Malicious</option><option value="very_malicious">Very Malicious</option><option value="safe">Safe</option></select></label></div>
    {loadError&&<p role="status" className="mb-4 rounded-lg bg-[#FFF4EC] px-4 py-3 text-xs text-[#815D4E]">{loadError}</p>}
    {visible.length===0?<Card className="pg-panel p-10 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#FFF0E8] text-[#B85E3D]"><ShieldAlert className="h-5 w-5"/></span><h2 className="mt-4 font-display text-base font-bold text-[#30231D]">{alerts.length?"No matching alerts":"You're all caught up"}</h2><p className="mx-auto mt-2 max-w-md text-xs leading-5 text-[#927F75]">{alerts.length?"Try changing the search term or severity filter.":"Run a URL, SMS or email scan. Suspicious activity will appear here when available."}</p></Card>:<div className="space-y-3">{visible.map((alert,index)=><article key={alert.id||`${alert.created_at||index}-${index}`} className="pg-panel pg-hover pg-reveal flex min-w-0 items-start gap-3 p-4 sm:gap-4"><span className="mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#FFF2EA] text-[#B85E3D]"><Bell className="h-4 w-4"/></span><div className="min-w-0 flex-1"><div className="mb-1 flex flex-wrap items-center gap-2"><VerdictBadge verdict={alert.severity}/><time className="text-[10px] text-[#A3938B]">{alert.created_at?new Date(alert.created_at).toLocaleString():"Recent"}</time></div><h3 className="truncate text-sm font-bold text-[#30231D]">{alert.title||"Security alert"}</h3><p className="mt-1 break-words text-xs leading-5 text-[#78665E]">{alert.message}</p></div></article>)}</div>}
  </div></main>;
}
