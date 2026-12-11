const VERDICT_STYLES = {
  safe: { color: "#1E6F5C", label: "Safe" },
  suspicious: { color: "#B7791F", label: "Suspicious" },
  malicious: { color: "#B42318", label: "Malicious" },
  very_malicious: { color: "#6E1018", label: "Very Malicious" },
};

export default function RiskGauge({ score, verdict }) {
  const style = VERDICT_STYLES[verdict] || { color: "#6B7280", label: "Unknown" };
  const radius = 70;
  const circumference = Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex flex-col items-center" role="img" aria-label={"Risk level: " + style.label + "; score " + Math.round(clamped) + " out of 100"}>
      <svg width="180" height="104" viewBox="0 0 180 104" aria-hidden="true">
        <path d="M 20 94 A 70 70 0 0 1 160 94" fill="none" stroke="#E6E8EC" strokeWidth="14" strokeLinecap="round" />
        <path d="M 20 94 A 70 70 0 0 1 160 94" fill="none" stroke={style.color} strokeWidth="14" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset} style={{ transition: "stroke-dashoffset 0.8s ease, stroke 0.3s ease" }} />
        <text x="90" y="80" textAnchor="middle" fontSize="10" fill="#0B1220" fillOpacity="0.45" letterSpacing="0.5">RISK LEVEL</text>
      </svg>
      <span className="mt-1 rounded-full px-3 py-1 text-[12px] font-semibold tracking-wide" style={{ color: style.color, backgroundColor: style.color + "1A" }}>
        {style.label.toUpperCase()}
      </span>
    </div>
  );
}
