import { useState } from "react";
import { Copy, KeyRound, ShieldCheck, Download } from "lucide-react";
import { disableMfa, enableMfa, setupMfa } from "../api/client";
import { useAuth } from "../context/AuthContext";

function detail(error) {
  return error?.response?.data?.detail || "The request could not be completed. Please try again.";
}

export default function Security() {
  const { user } = useAuth();
  const [enabled, setEnabled] = useState(Boolean(user?.mfa_enabled));
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const beginSetup = async () => {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await setupMfa();
      setSetup(response.data);
    } catch (err) { setError(detail(err)); }
    finally { setBusy(false); }
  };

  const activate = async (event) => {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await enableMfa(code);
      setEnabled(true);
      setSetup(null);
      setRecoveryCodes(response.data.recovery_codes || []);
      setCode("");
      setNotice(response.data.message);
    } catch (err) { setError(detail(err)); }
    finally { setBusy(false); }
  };

  const deactivate = async (event) => {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await disableMfa(code);
      setEnabled(false);
      setCode("");
      setRecoveryCodes([]);
      setNotice(response.data.message);
    } catch (err) { setError(detail(err)); }
    finally { setBusy(false); }
  };

  const copyCodes = async () => {
    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"));
      setNotice("Recovery codes copied. Store them somewhere secure.");
    } catch {
      setError("Clipboard access is unavailable. Download or select the codes manually.");
    }
  };

  const downloadCodes = () => {
    const blob = new Blob([recoveryCodes.join("\n") + "\n"], { type: "text/plain" });
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "phishguard-mfa-recovery-codes.txt";
    anchor.click();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-full bg-surface">
      <div className="mx-auto max-w-3xl px-5 py-10 sm:px-8">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-forest/10 text-forest"><ShieldCheck className="h-5 w-5" /></div>
          <div>
            <h1 className="font-display text-2xl font-semibold text-ink">Account security</h1>
            <p className="text-sm text-ink/55">Protect your account with multi-factor authentication.</p>
          </div>
        </div>

        {notice && <div role="status" className="mt-6 rounded-lg border border-forest/20 bg-forest/5 px-4 py-3 text-sm text-forest">{notice}</div>}
        {error && <div role="alert" className="mt-6 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}

        <section className="mt-8 rounded-xl border border-line bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-ink">Authenticator app</h2>
              <p className="mt-1 text-sm text-ink/55">Use an app that supports time-based one-time passwords (TOTP).</p>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${enabled ? "bg-forest/10 text-forest" : "bg-ink/5 text-ink/50"}`}>{enabled ? "Enabled" : "Disabled"}</span>
          </div>

          {!enabled && !setup && (
            <button type="button" onClick={beginSetup} disabled={busy} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-forest px-4 py-2.5 text-sm font-semibold text-white hover:bg-forest-deep disabled:opacity-50">
              <KeyRound className="h-4 w-4" />{busy ? "Preparing…" : "Set up MFA"}
            </button>
          )}

          {setup && !enabled && (
            <form onSubmit={activate} className="mt-5 space-y-4">
              <div className="rounded-lg border border-line bg-surface p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink/45">Manual setup key</p>
                <p className="mt-2 break-all font-mono text-sm text-forest">{setup.secret}</p>
                <p className="mt-3 text-xs text-ink/55">Add this private key to your authenticator app, then enter the current six-digit code.</p>
              </div>
              <div className="rounded-lg border border-line p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink/45">Setup URI</p>
                <p className="mt-2 break-all text-xs text-ink/60">{setup.otpauth_uri}</p>
              </div>
              <label className="block text-sm font-medium text-ink" htmlFor="enable-mfa-code">Six-digit authenticator code</label>
              <input id="enable-mfa-code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} className="w-full max-w-xs rounded-lg border border-line bg-white px-3 py-2.5 font-mono tracking-widest text-ink outline-none focus:border-forest" />
              <div><button type="submit" disabled={busy || code.length !== 6} className="rounded-lg bg-forest px-4 py-2.5 text-sm font-semibold text-white hover:bg-forest-deep disabled:opacity-50">{busy ? "Verifying…" : "Verify and enable MFA"}</button></div>
            </form>
          )}

          {enabled && (
            <form onSubmit={deactivate} className="mt-5 space-y-3">
              <p className="text-sm text-ink/55">MFA is active. Disabling it requires a fresh authenticator code and invalidates existing sessions.</p>
              <label className="block text-sm font-medium text-ink" htmlFor="disable-mfa-code">Six-digit authenticator code</label>
              <input id="disable-mfa-code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} className="w-full max-w-xs rounded-lg border border-line bg-white px-3 py-2.5 font-mono tracking-widest text-ink outline-none focus:border-forest" />
              <div><button type="submit" disabled={busy || code.length !== 6} className="rounded-lg border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">{busy ? "Verifying…" : "Disable MFA"}</button></div>
            </form>
          )}
        </section>

        {recoveryCodes.length > 0 && (
          <section className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-5 sm:p-6">
            <h2 className="text-lg font-semibold text-amber-950">Save your recovery codes now</h2>
            <p className="mt-2 text-sm text-amber-900/75">Each code works once instead of an authenticator code. They are shown only this time; PhishGuard stores only their hashes.</p>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {recoveryCodes.map((item) => <code key={item} className="rounded-md border border-amber-200 bg-white px-2 py-2 text-center font-mono text-sm text-amber-950">{item}</code>)}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={copyCodes} className="inline-flex items-center gap-2 rounded-lg bg-amber-300 px-3 py-2 text-sm font-semibold text-amber-950"><Copy className="h-4 w-4" />Copy codes</button>
              <button type="button" onClick={downloadCodes} className="inline-flex items-center gap-2 rounded-lg border border-amber-400 px-3 py-2 text-sm font-semibold text-amber-950"><Download className="h-4 w-4" />Download codes</button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
