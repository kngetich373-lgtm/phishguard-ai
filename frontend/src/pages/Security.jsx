import { useState } from "react";
import { Copy, KeyRound, ShieldCheck, Download } from "lucide-react";
import { disableMfa, enableMfa, setupMfa } from "../api/client";
import { useAuth } from "../context/AuthContext";

function message(error) {
  return error?.response?.data?.detail || "The request could not be completed.";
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
    } catch (err) { setError(message(err)); }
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
    } catch (err) { setError(message(err)); }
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
    } catch (err) { setError(message(err)); }
    finally { setBusy(false); }
  };

  const copyCodes = async () => {
    await navigator.clipboard.writeText(recoveryCodes.join("\n"));
    setNotice("Recovery codes copied. Store them somewhere secure.");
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
    <div className="min-h-full bg-black text-white">
      <div className="max-w-3xl mx-auto px-5 sm:px-8 py-10">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 ring-1 ring-emerald-500/30 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold">Account security</h1>
            <p className="text-sm text-white/45">Protect your PhishGuard account with multi-factor authentication.</p>
          </div>
        </div>

        {notice && <div role="status" className="mt-6 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{notice}</div>}
        {error && <div role="alert" className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</div>}

        <section className="mt-8 rounded-xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-lg">Authenticator app</h2>
              <p className="text-sm text-white/50 mt-1">Use an authenticator app that supports time-based one-time passwords (TOTP).</p>
            </div>
            <span className={`text-xs rounded-full px-3 py-1 ${enabled ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-white/50"}`}>
              {enabled ? "Enabled" : "Disabled"}
            </span>
          </div>

          {!enabled && !setup && (
            <button onClick={beginSetup} disabled={busy} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-50">
              <KeyRound className="w-4 h-4" /> {busy ? "Preparing…" : "Set up MFA"}
            </button>
          )}

          {setup && !enabled && (
            <form onSubmit={activate} className="mt-5 space-y-4">
              <div className="rounded-lg border border-white/10 bg-black p-4">
                <p className="text-xs uppercase tracking-wide text-white/40">Manual setup key</p>
                <p className="mt-2 break-all font-mono text-sm text-emerald-300">{setup.secret}</p>
                <p className="mt-3 text-xs text-white/45">Add this key to your authenticator app, then enter the current six-digit code below. Keep the key private.</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-black p-4">
                <p className="text-xs uppercase tracking-wide text-white/40">Authenticator setup URI</p>
                <p className="mt-2 break-all text-xs text-white/55">{setup.otpauth_uri}</p>
              </div>
              <label className="block text-sm text-white/70">
                Six-digit authenticator code
                <input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} className="mt-1.5 w-full max-w-xs rounded-lg border border-white/15 bg-black px-3 py-2.5 font-mono tracking-widest text-white outline-none focus:border-emerald-400" />
              </label>
              <button type="submit" disabled={busy || code.length !== 6} className="rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-50">{busy ? "Verifying…" : "Verify and enable MFA"}</button>
            </form>
          )}

          {enabled && (
            <form onSubmit={deactivate} className="mt-5 space-y-3">
              <p className="text-sm text-white/55">MFA is active. Disabling it requires a fresh authenticator code and invalidates existing sessions.</p>
              <label className="block text-sm text-white/70">
                Six-digit authenticator code
                <input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} className="mt-1.5 w-full max-w-xs rounded-lg border border-white/15 bg-black px-3 py-2.5 font-mono tracking-widest text-white outline-none focus:border-emerald-400" />
              </label>
              <button type="submit" disabled={busy || code.length !== 6} className="rounded-lg border border-red-500/40 px-4 py-2.5 text-sm font-semibold text-red-200 hover:bg-red-500/10 disabled:opacity-50">{busy ? "Verifying…" : "Disable MFA"}</button>
            </form>
          )}
        </section>

        {recoveryCodes.length > 0 && (
          <section className="mt-5 rounded-xl border border-amber-400/30 bg-amber-400/[0.04] p-5 sm:p-6">
            <h2 className="font-semibold text-lg text-amber-100">Save your recovery codes now</h2>
            <p className="mt-2 text-sm text-white/60">Each code can be used once instead of an authenticator code. They are shown only this time; PhishGuard stores only their hashes.</p>
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-2">
              {recoveryCodes.map((item) => <code key={item} className="rounded-md border border-white/10 bg-black px-2 py-2 text-center font-mono text-sm text-amber-200">{item}</code>)}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button onClick={copyCodes} className="inline-flex items-center gap-2 rounded-lg bg-amber-300 px-3 py-2 text-sm font-semibold text-black"><Copy className="w-4 h-4" /> Copy codes</button>
              <button onClick={downloadCodes} className="inline-flex items-center gap-2 rounded-lg border border-amber-300/40 px-3 py-2 text-sm font-semibold text-amber-100"><Download className="w-4 h-4" /> Download codes</button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
