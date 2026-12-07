import { useMemo, useRef } from "react";
import { ArrowRight, Link2, ScanSearch, ShieldCheck, X } from "lucide-react";
import { inspectUrlInput } from "../../utils/urlInput";
import { Button, Card } from "../ui";

const SAMPLE_URLS = [
  { label: "Known-safe example", url: "https://www.google.com" },
  { label: "Lookalike pattern", url: "https://paypal.com.security-check.example.org/login" },
  { label: "Long redirect-style URL", url: "https://example.com/account/verify?next=%2Flogin%2Fsecure" },
];

export default function UrlScannerInput({ value, onChange, onSubmit, loading, onClear }) {
  const inputRef = useRef(null);
  const hint = useMemo(() => inspectUrlInput(value), [value]);
  const canSubmit = Boolean(value.trim()) && !loading && hint.kind !== "warning";

  return (
    <Card className="overflow-hidden">
      <form onSubmit={onSubmit} className="p-4 sm:p-5">
        <label htmlFor="url-scan-input" className="mb-2 block text-xs font-semibold uppercase tracking-[0.12em] text-ink/55">
          URL to inspect
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-[#FFFEFB] px-3 transition focus-within:border-forest focus-within:ring-4 focus-within:ring-forest/10">
            <Link2 className="h-4 w-4 shrink-0 text-forest/65" />
            <input
              ref={inputRef}
              id="url-scan-input"
              type="text"
              inputMode="url"
              autoComplete="url"
              spellCheck="false"
              value={value}
              onChange={(event) => onChange(event.target.value)}
              placeholder="https://example.com/login"
              aria-describedby="url-scan-hint"
              aria-invalid={hint.kind === "warning"}
              disabled={loading}
              className="min-w-0 flex-1 bg-transparent py-3 font-mono text-[13px] text-ink outline-none placeholder:font-sans placeholder:text-ink/35"
            />
            {value && !loading && (
              <button type="button" onClick={() => { onClear(); inputRef.current?.focus(); }} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink/45 hover:bg-surface hover:text-ink" aria-label="Clear URL input">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <Button type="submit" disabled={!canSubmit} className="min-h-12 w-full sm:w-auto sm:min-w-36">
            {loading ? <><span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Scanning…</> : <><ScanSearch className="h-4 w-4" /> Scan URL</>}
          </Button>
        </div>

        <div id="url-scan-hint" className={`mt-3 flex items-start gap-2 text-[11px] leading-5 ${hint.kind === "warning" ? "text-caution" : "text-ink/50"}`} aria-live="polite">
          {hint.kind === "valid" ? <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-signal" /> : <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current" />}
          <span>{hint.message} {hint.kind === "valid" ? "Links without a scheme are submitted using HTTPS. This format check does not determine whether the site is safe." : ""}</span>
        </div>

        <div className="mt-4 border-t border-line pt-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink/40">Try a sample</p>
            <button type="button" disabled={loading} onClick={() => { onClear(); inputRef.current?.focus(); }} className="text-[10px] font-semibold text-ink/45 hover:text-forest disabled:opacity-40">Clear input</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_URLS.map((sample) => (
              <button key={sample.label} type="button" disabled={loading} onClick={() => { onChange(sample.url); inputRef.current?.focus(); }} className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-[10px] font-medium text-ink/65 transition hover:border-forest/30 hover:bg-sage-soft hover:text-forest disabled:opacity-40">
                {sample.label}
              </button>
            ))}
          </div>
          <p className="mt-2 flex items-center gap-1 text-[10px] text-ink/40"><ArrowRight className="h-3 w-3" /> Samples populate the input only; select Scan URL to inspect the link.</p>
        </div>
      </form>
    </Card>
  );
}
