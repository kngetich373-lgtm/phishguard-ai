import { useMemo, useRef } from "react";
import { ClipboardPaste, Link2, RotateCcw, ScanSearch, ShieldCheck, X } from "lucide-react";
import { Button, Card } from "../ui";

const SAMPLE_URLS = [
  { label: "Known-safe example", url: "https://www.google.com" },
  { label: "Lookalike pattern", url: "https://paypal.com.security-check.example.org/login" },
  { label: "Long redirect-style URL", url: "https://example.com/account/verify?next=%2Flogin%2Fsecure" },
];

function inspectInput(value) {
  const trimmed = value.trim();
  if (!trimmed) return { kind: "empty", message: "Paste a URL or choose a sample to get started." };
  if (/\s/.test(trimmed)) return { kind: "warning", message: "This contains whitespace. Check that you copied the complete URL." };
  try {
    const parsed = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (!["http:", "https:"].includes(parsed.protocol)) return { kind: "warning", message: "Only HTTP and HTTPS links can be scanned." };
    if (parsed.username || parsed.password) return { kind: "warning", message: "This URL contains embedded credentials. Do not open it; the scanner will validate it." };
    return { kind: "valid", hostname: parsed.hostname, message: `Destination host detected: ${parsed.hostname}` };
  } catch {
    return { kind: "warning", message: "The URL format looks incomplete. Check the address before scanning." };
  }
}

export default function UrlScannerInput({ value, onChange, onSubmit, loading }) {
  const inputRef = useRef(null);
  const hint = useMemo(() => inspectInput(value), [value]);

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) onChange(text.trim());
      inputRef.current?.focus();
    } catch {
      inputRef.current?.focus();
    }
  };

  return (
    <Card className="overflow-hidden">
      <form onSubmit={onSubmit} className="p-4 sm:p-5">
        <label htmlFor="url-scan-input" className="mb-2 block text-xs font-semibold uppercase tracking-[0.12em] text-ink/55">
          URL to inspect
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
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
              className="min-w-0 flex-1 bg-transparent py-3 font-mono text-[13px] text-ink outline-none placeholder:font-sans placeholder:text-ink/35"
            />
            {value && (
              <button type="button" onClick={() => { onChange(""); inputRef.current?.focus(); }} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink/45 hover:bg-surface hover:text-ink" aria-label="Clear URL">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={paste} className="flex-1 sm:flex-none">
              <ClipboardPaste className="h-4 w-4" /> Paste
            </Button>
            <Button type="submit" disabled={loading || !value.trim()} className="flex-1 sm:min-w-32">
              {loading ? <><RotateCcw className="h-4 w-4 animate-spin" /> Scanning</> : <><ScanSearch className="h-4 w-4" /> Scan URL</>}
            </Button>
          </div>
        </div>

        <div id="url-scan-hint" className={`mt-3 flex items-start gap-2 text-[11px] leading-5 ${hint.kind === "warning" ? "text-caution" : "text-ink/50"}`} aria-live="polite">
          {hint.kind === "valid" ? <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-signal" /> : <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-current" />}
          <span>{hint.message} {hint.kind === "valid" ? "This format check does not determine whether the site is safe." : ""}</span>
        </div>

        <div className="mt-4 border-t border-line pt-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink/40">Try a sample</p>
            <button type="button" onClick={() => onChange("")} className="text-[10px] font-semibold text-ink/45 hover:text-forest">Clear input</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_URLS.map((sample) => (
              <button key={sample.label} type="button" onClick={() => { onChange(sample.url); inputRef.current?.focus(); }} className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-[10px] font-medium text-ink/65 transition hover:border-forest/30 hover:bg-sage-soft hover:text-forest">
                {sample.label}
              </button>
            ))}
          </div>
        </div>
      </form>
    </Card>
  );
}
