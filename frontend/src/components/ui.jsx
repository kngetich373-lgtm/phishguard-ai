export function Card({ children, className = "" }) {
  return (
    <div className={`min-w-0 rounded-xl border border-line bg-white shadow-card ${className}`}>
      {children}
    </div>
  );
}

const VERDICT_MAP = {
  safe: "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200",
  suspicious: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
  malicious: "bg-red-50 text-red-800 ring-1 ring-red-200",
  very_malicious: "bg-rose-100 text-rose-900 ring-1 ring-rose-300",
  "very malicious": "bg-rose-100 text-rose-900 ring-1 ring-rose-300",
};

export function VerdictBadge({ verdict }) {
  const normalized = String(verdict || "").trim().toLowerCase().replace(/[ -]+/g, "_");
  const label = normalized === "very_malicious" ? "Very Malicious" : normalized.charAt(0).toUpperCase() + normalized.slice(1);
  return (
    <span className={`inline-flex max-w-full items-center rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide ${VERDICT_MAP[normalized] || "bg-slate-100 text-slate-700 ring-1 ring-slate-200"}`}>
      {label || "Unknown"}
    </span>
  );
}

export function Stat({ label, value, accent }) {
  return (
    <Card className="p-4 sm:p-5">
      <p className="text-[12px] font-medium tracking-wide text-ink/50">{label}</p>
      <p className={`mt-1.5 break-words font-display text-2xl font-semibold sm:text-3xl ${accent || "text-ink"}`}>{value}</p>
    </Card>
  );
}

export function Button({ children, variant = "primary", className = "", ...props }) {
  const base = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-[13.5px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-50";
  const variants = {
    primary: "bg-forest text-white shadow-sm hover:bg-forest-deep active:translate-y-px",
    secondary: "border border-line bg-white text-ink hover:bg-surface",
    ghost: "text-ink/60 hover:bg-ink/[0.04] hover:text-ink",
  };
  return (
    <button className={`${base} ${variants[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}
