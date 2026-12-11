export function Card({ children, className = "" }) {
  return <div className={`min-w-0 rounded-2xl border border-line bg-white shadow-card transition-shadow duration-200 ${className}`}>{children}</div>;
}

const VERDICT_MAP = {
  safe: "bg-[#EDF6F0] text-[#246A4B] ring-1 ring-[#CFE4D5]",
  suspicious: "bg-[#FFF5E6] text-[#8A5A16] ring-1 ring-[#F0D9AE]",
  malicious: "bg-[#FFF0EE] text-[#A33D34] ring-1 ring-[#F0CBC6]",
  very_malicious: "bg-[#F6EBEF] text-[#71394B] ring-1 ring-[#E6C9D2]",
  "very malicious": "bg-[#F6EBEF] text-[#71394B] ring-1 ring-[#E6C9D2]",
};
export function VerdictBadge({ verdict }) {
  const normalized=String(verdict||"").trim().toLowerCase().replace(/[ -]+/g,"_");
  const label=normalized==="very_malicious"?"Very Malicious":normalized?normalized.charAt(0).toUpperCase()+normalized.slice(1):"Unknown";
  return <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide ${VERDICT_MAP[normalized]||"bg-slate-100 text-slate-700 ring-1 ring-slate-200"}`}><span className="h-1.5 w-1.5 rounded-full bg-current"/>{label}</span>;
}
export function Stat({ label, value, accent }) {
  return <Card className="p-4 sm:p-5"><p className="text-[12px] font-semibold tracking-wide text-ink/50">{label}</p><p className={`mt-1.5 break-words font-display text-2xl font-bold sm:text-3xl ${accent||"text-ink"}`}>{value}</p></Card>;
}
export function Button({ children, variant="primary", className="", ...props }) {
  const base="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[13.5px] font-bold transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange disabled:cursor-not-allowed disabled:opacity-50";
  const variants={primary:"bg-forest text-white shadow-sm hover:-translate-y-0.5 hover:bg-forest-deep hover:shadow-md active:translate-y-0",secondary:"border border-line bg-white text-ink hover:border-orange/40 hover:bg-orange-soft",ghost:"text-ink/60 hover:bg-ink/[0.04] hover:text-ink"};
  return <button className={`${base} ${variants[variant]||variants.primary} ${className}`} {...props}>{children}</button>;
}
