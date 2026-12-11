import { useEffect, useMemo, useState } from "react";
import { FileBarChart, Download, Search, Filter } from "lucide-react";
import { fetchHistory } from "../api/client";
import { Card, Button, VerdictBadge } from "../components/ui";

export default function Reports() {
  const [history,setHistory]=useState([]);
  const [filter,setFilter]=useState("all");
  const [query,setQuery]=useState("");
  const [error,setError]=useState("");
  useEffect(()=>{fetchHistory().then(res=>setHistory(Array.isArray(res.data)?res.data:[])).catch(()=>setError("Scan history could not be loaded. Please refresh and try again."));},[]);
  const filtered=useMemo(()=>history.filter(h=>(filter==="all"||String(h.verdict||"").toLowerCase().replace(/[ -]+/g,"_")===filter)&&`${h.scan_type||""} ${h.input_value||""}`.toLowerCase().includes(query.toLowerCase().trim())),[history,filter,query]);
  const exportCsv=()=>{
    const rows=[["Type","Input","Verdict","Risk score","Timestamp"]];
    filtered.forEach(s=>rows.push([s.scan_type||"",String(s.input_value||"").replace(/\n/g," "),s.verdict||"",s.risk_score??"",s.created_at||""]));
    const csv=rows.map(row=>row.map(cell=>`"${String(cell).replace(/"/g,'""')}"`).join(",")).join("\n");
    const blob=new Blob([csv],{type:"text/csv;charset=utf-8;"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="phishguard-report.csv";a.click();URL.revokeObjectURL(url);
  };
  const filters=["all","safe","suspicious","malicious","very_malicious"];
  return <main className="pg-page"><div className="pg-container max-w-6xl">
    <div className="mb-7 flex flex-wrap items-start justify-between gap-4"><div className="flex items-start gap-3"><span className="pg-icon-tile mt-1"><FileBarChart className="h-5 w-5"/></span><div><p className="pg-eyebrow">Workspace insights</p><h1 className="pg-title mt-1">Scan reports</h1><p className="pg-subtitle mt-2">Review your scan history and export the filtered results for your records.</p></div></div><Button variant="secondary" onClick={exportCsv} disabled={!filtered.length}><Download className="h-4 w-4"/> Export CSV</Button></div>
    <div className="pg-panel mb-4 flex flex-col gap-3 p-3 sm:flex-row sm:items-center"><label className="relative min-w-0 flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A3938B]"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search scan type or input…" className="pg-input pl-9 text-sm"/></label><label className="flex items-center gap-2 text-xs font-semibold text-[#78665E]"><Filter className="h-4 w-4"/><select value={filter} onChange={e=>setFilter(e.target.value)} className="pg-input min-w-40 text-sm">{filters.map(f=><option key={f} value={f}>{f==="all"?"All verdicts":f==="very_malicious"?"Very Malicious":f.charAt(0).toUpperCase()+f.slice(1)}</option>)}</select></label></div>
    {error&&<p role="alert" className="mb-4 rounded-xl bg-[#FFF4F2] p-3 text-xs text-[#A33D34]">{error}</p>}
    <Card className="pg-panel overflow-hidden"><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left"><thead><tr className="border-b border-[#F1E6DF] bg-[#FFFAF7]">{["TYPE","INPUT","VERDICT","SCORE","WHEN"].map(label=><th key={label} className="px-4 py-3 text-[10px] font-extrabold tracking-[.13em] text-[#A3938B]">{label}</th>)}</tr></thead><tbody>{filtered.map(s=><tr key={s.id} className="border-b border-[#F1E6DF] last:border-0 transition hover:bg-[#FFFAF7]"><td className="px-4 py-3 text-[11px] font-bold uppercase text-[#927F75]">{s.scan_type||"—"}</td><td className="max-w-sm truncate px-4 py-3 font-mono text-xs text-[#5E4A41]">{s.input_value||"—"}</td><td className="px-4 py-3"><VerdictBadge verdict={s.verdict}/></td><td className="px-4 py-3 font-mono text-xs font-bold tabular-nums text-[#5E4A41]">{Number.isFinite(Number(s.risk_score))?Math.round(Number(s.risk_score)):"—"}</td><td className="px-4 py-3 text-[11px] text-[#927F75]">{s.created_at?new Date(s.created_at).toLocaleString():"—"}</td></tr>)}{filtered.length===0&&<tr><td colSpan={5} className="px-4 py-12 text-center text-xs text-[#927F75]">{history.length?"No scans match these filters.":"No scan history is available yet."}</td></tr>}</tbody></table></div></Card>
  </div></main>;
}
