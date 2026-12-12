import { useEffect, useRef, useState } from "react";
import { LayoutDashboard, ShieldCheck, ShieldAlert, ShieldX, Activity } from "lucide-react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid } from "recharts";
import { fetchSummary } from "../api/client";

const COLORS = { safe: "#287A58", suspicious: "#B87925", malicious: "#B64A3F", very_malicious: "#71394B" };

function useCountUp(target, duration = 900) {
  const [value, setValue] = useState(0);
  const raf = useRef(null);
  useEffect(() => {
    if (typeof target !== "number") return;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [target, duration]);
  return value;
}

function Card({ children, className = "", delay = 0 }) {
  return (
    <div
      className={`rounded-2xl border border-[#E8E2D8] bg-[#FFFEFB] backdrop-blur-sm shadow-[0_1px_0_rgba(255,255,255,0.02)_inset] animate-[fadeInUp_.6s_ease_both] ${className}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

function Stat({ label, value, accent, icon: Icon, delay }) {
  const n = useCountUp(typeof value === "number" ? value : 0);
  return (
    <Card delay={delay} className="p-5 relative overflow-hidden group hover:border-[#C7653D]/40 transition-colors duration-300">
      <div className="absolute -right-4 -top-4 w-20 h-20 rounded-full bg-orange/5 blur-2xl group-hover:bg-orange/10 transition-all duration-500" />
      <div className="flex items-center justify-between mb-3">
        <p className="text-[11.5px] font-medium tracking-wide uppercase text-[#6F7971]">{label}</p>
        {Icon && <Icon className={`w-4 h-4 ${accent || "text-[#C7653D]"}`} strokeWidth={2} />}
      </div>
      <p className={`font-mono text-[28px] font-semibold tabular-nums ${accent || "text-[#252D29]"}`}>
        {n.toLocaleString()}
      </p>
    </Card>
  );
}

function VerdictBadge({ verdict }) {
  const map = {
    safe: { label: "Safe", cls: "text-[#287A58] bg-[#287A58]/10 border-[#287A58]/25" },
    suspicious: { label: "Suspicious", cls: "text-[#B87925] bg-[#B87925]/10 border-[#B87925]/25" },
    malicious: { label: "Malicious", cls: "text-[#B64A3F] bg-[#B64A3F]/10 border-[#B64A3F]/25" },
    very_malicious: { label: "Very Malicious", cls: "text-[#71394B] bg-[#71394B]/10 border-[#71394B]/25" },
  };
  const normalized = String(verdict || "").trim().toLowerCase().replace(/[ -]+/g, "_");
  const v = map[normalized] || { label: "Unknown", cls: "text-[#6F7971] bg-[#6F7971]/10 border-[#6F7971]/25" };
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${v.cls}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {v.label}
    </span>
  );
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-[#E8E2D8] bg-[#FFFEFB] px-3 py-2 text-[12px] shadow-lg">
      {label && <p className="text-[#6F7971] mb-1">{label}</p>}
      {payload.map((p, i) => (
        <p key={i} className="text-[#252D29] font-mono">
          {p.name}: <span className="font-semibold">{p.value}</span>
        </p>
      ))}
    </div>
  );
};

export default function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadSummary = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetchSummary();
      setSummary(response.data);
    } catch {
      setError("Dashboard data could not be loaded. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadSummary(); }, []);

  if (loading && !summary) {
    return (
      <div className="min-h-screen bg-[#F7F4ED] flex items-center justify-center">
        <div className="flex items-center gap-3 text-[#6F7971] text-[14px]">
          <Activity className="w-4 h-4 animate-pulse text-[#C7653D]" />Loading dashboard…
        </div>
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div className="min-h-screen bg-[#F7F4ED] flex items-center justify-center px-6">
        <div className="max-w-md rounded-xl border border-[#E8E2D8] bg-[#FFFEFB] p-7 text-center">
          <p role="alert" className="text-sm text-[#71394B]">{error}</p>
          <button type="button" onClick={loadSummary} disabled={loading} className="mt-4 rounded-lg bg-[#287A58] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {loading ? "Retrying…" : "Retry"}
          </button>
        </div>
      </div>
    );
  }

  const pieData = [
    { name: "Safe", value: summary.safe_count ?? 0, key: "safe" },
    { name: "Suspicious", value: summary.suspicious_count ?? 0, key: "suspicious" },
    { name: "Malicious", value: summary.malicious_count ?? 0, key: "malicious" },
    { name: "Very Malicious", value: summary.very_malicious_count ?? 0, key: "very_malicious" },
  ];

  const typeData = Object.entries(summary.scans_by_type || {}).map(([type, count]) => ({ type, count }));
  const recentScans = Array.isArray(summary.recent_scans) ? summary.recent_scans : [];

  return (
    <div className="pg-team-dashboard min-h-screen bg-[#F7F4ED] relative">
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.05]"
        style={{
          backgroundImage: "linear-gradient(#C7653D 1px, transparent 1px), linear-gradient(90deg, #C7653D 1px, transparent 1px)",
          backgroundSize: "44px 44px",
        }}
      />
      <div className="pointer-events-none fixed -top-40 left-1/2 -translate-x-1/2 w-[900px] h-[500px] bg-orange/[0.08] blur-[120px] rounded-full" />

      <div className="relative mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-10 lg:px-8 lg:py-12">
        {error && <div role="alert" className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-[#B64A3F]/30 bg-white p-3 text-sm text-[#71394B]"><span>{error} Showing the last successfully loaded data.</span><button type="button" onClick={loadSummary} className="font-semibold underline">Retry</button></div>}
        <div className="flex items-center gap-3 mb-1">
          <div className="relative w-9 h-9 flex items-center justify-center">
            <span className="absolute inset-0 rounded-full border border-orange/30" style={{ animation: "radarPulse 2.4s ease-out infinite" }} />
            <span className="absolute inset-0 rounded-full" style={{ background: "conic-gradient(from 0deg, #C7653D55, transparent 70%)", animation: "spin 3s linear infinite" }} />
            <div className="relative w-8 h-8 rounded-full bg-[#FFFEFB] border border-[#E8E2D8] flex items-center justify-center">
              <LayoutDashboard className="w-4 h-4 text-[#C7653D]" />
            </div>
          </div>
          <h1 className="font-semibold text-2xl text-[#252D29] tracking-tight">Team Dashboard</h1>
        </div>
        <p className="text-[#6F7971] text-[14px] mb-8 ml-12">Monitor phishing threats detected across your organization.</p>

        <div className="mb-8 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
          <Stat label="Total scans" value={summary.total_scans ?? 0} icon={Activity} delay={0} />
          <Stat label="Safe" value={summary.safe_count ?? 0} accent="text-[#287A58]" icon={ShieldCheck} delay={80} />
          <Stat label="Suspicious" value={summary.suspicious_count ?? 0} accent="text-[#B87925]" icon={ShieldAlert} delay={160} />
          <Stat label="Malicious" value={summary.malicious_count ?? 0} accent="text-[#B64A3F]" icon={ShieldX} delay={240} />
          <Stat label="Very malicious" value={summary.very_malicious_count ?? 0} accent="text-[#71394B]" icon={ShieldX} delay={320} />
        </div>

        <div className="mb-8 grid min-w-0 grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
          <Card className="min-w-0 p-4 sm:p-6" delay={320}>
            <p className="text-[13px] font-semibold text-[#6F7971] mb-4 tracking-wide uppercase">Verdict breakdown</p>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={3} stroke="none">
                  {pieData.map((entry) => <Cell key={entry.key} fill={COLORS[entry.key]} />)}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </Card>

          <Card className="min-w-0 p-4 sm:p-6" delay={400}>
            <p className="text-[13px] font-semibold text-[#6F7971] mb-4 tracking-wide uppercase">Scans by channel</p>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={typeData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E2D8" vertical={false} />
                <XAxis dataKey="type" tick={{ fontSize: 12, fill: "#6F7971" }} axisLine={{ stroke: "#E8E2D8" }} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: "#6F7971" }} allowDecimals={false} axisLine={{ stroke: "#E8E2D8" }} tickLine={false} />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: "#C7653D10" }} />
                <Bar dataKey="count" fill="#C7653D" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </div>

        <Card className="min-w-0 p-4 sm:p-6" delay={480}>
          <p className="text-[13px] font-semibold text-[#6F7971] mb-4 tracking-wide uppercase">Recent scans</p>
          <div>
            {recentScans.length === 0 && <p className="text-[13.5px] text-[#6F7971]">No scans yet.</p>}
            {recentScans.map((s, i) => (
              <div
                key={s.id || `${s.scan_type || "scan"}-${s.created_at || i}`}
                className="flex items-center justify-between gap-3 py-2.5 border-b border-[#E8E2D8] last:border-0 hover:bg-[#C7653D]/[0.03] transition-colors duration-200 rounded-lg px-2 -mx-2 animate-[fadeInUp_.5s_ease_both]"
                style={{ animationDelay: `${560 + i * 40}ms` }}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-mono text-[#252D29]/90 truncate">{s.input_value || "Scan record"}</p>
                  <p className="text-[11.5px] text-[#6F7971]">
                    {String(s.scan_type || "scan").toUpperCase()} · {s.created_at ? new Date(s.created_at).toLocaleString() : "Date unavailable"}
                  </p>
                </div>
                <VerdictBadge verdict={s.verdict} />
              </div>
            ))}
          </div>
        </Card>
      </div>

      <style>{`
        @keyframes fadeInUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes radarPulse { 0% { transform: scale(0.9); opacity: 0.8; } 100% { transform: scale(2.2); opacity: 0; } }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
      `}</style>
    </div>
  );
}
