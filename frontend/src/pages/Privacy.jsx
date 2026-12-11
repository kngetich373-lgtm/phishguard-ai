import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download, ShieldCheck, Trash2, UserRoundX } from "lucide-react";
import {
  deleteAccount,
  deletePersonalScans,
  exportPersonalData,
} from "../api/client";
import { useAuth } from "../context/AuthContext";

function errorMessage(error) {
  return error?.response?.data?.detail || "The request could not be completed. Please try again.";
}

export default function Privacy() {
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleExport = async () => {
    setBusy("export"); setError(""); setNotice("");
    try {
      const response = await exportPersonalData();
      const blob = new Blob([JSON.stringify(response.data, null, 2)], {
        type: "application/json",
      });
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "phishguard-personal-data.json";
      anchor.click();
      window.URL.revokeObjectURL(url);
      setNotice("Your personal data export has been prepared.");
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(""); }
  };

  const handleDeleteScans = async () => {
    if (!window.confirm("Permanently delete your personal scan history and associated alerts? This cannot be undone.")) return;
    setBusy("scans"); setError(""); setNotice("");
    try {
      const response = await deletePersonalScans();
      setNotice(response.data.message);
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(""); }
  };

  const handleDeleteAccount = async (event) => {
    event.preventDefault();
    if (!window.confirm("Permanently delete your PhishGuard account and its personal data? This cannot be undone.")) return;
    setBusy("account"); setError(""); setNotice("");
    try {
      const response = await deleteAccount({
        password,
        ...(mfaCode ? { mfa_code: mfaCode } : {}),
      });
      setNotice(response.data.message);
      await logout();
      navigate("/login", { replace: true });
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(""); }
  };

  return (
    <div className="min-h-full bg-black text-white">
      <div className="max-w-3xl mx-auto px-5 sm:px-8 py-10">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 ring-1 ring-emerald-500/30 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold">Privacy & data</h1>
            <p className="text-sm text-white/45">Manage the personal information associated with {user?.email || "your account"}.</p>
          </div>
        </div>

        {notice && <div role="status" className="mt-6 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{notice}</div>}
        {error && <div role="alert" className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</div>}

        <section className="mt-8 rounded-xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
          <h2 className="font-semibold text-lg">Export your data</h2>
          <p className="text-sm text-white/55 mt-2 leading-6">
            Download a JSON copy of your profile, personal scan history, and alerts. Team members' records are not included.
          </p>
          <button onClick={handleExport} disabled={!!busy} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-black hover:bg-emerald-400 disabled:opacity-50">
            <Download className="w-4 h-4" /> {busy === "export" ? "Preparing export…" : "Download my data"}
          </button>
        </section>

        <section className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
          <h2 className="font-semibold text-lg">Delete scan history</h2>
          <p className="text-sm text-white/55 mt-2 leading-6">
            Permanently remove scans created by your account and alerts associated with those scans. This does not delete your account or scans created by other team members.
          </p>
          <button onClick={handleDeleteScans} disabled={!!busy} className="mt-5 inline-flex items-center gap-2 rounded-lg border border-amber-500/40 px-4 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-500/10 disabled:opacity-50">
            <Trash2 className="w-4 h-4" /> {busy === "scans" ? "Deleting…" : "Delete my scan history"}
          </button>
        </section>

        <section className="mt-5 rounded-xl border border-red-500/25 bg-red-500/[0.04] p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <UserRoundX className="w-5 h-5 text-red-300" />
            <h2 className="font-semibold text-lg text-red-100">Delete account</h2>
          </div>
          <p className="text-sm text-white/55 mt-2 leading-6">
            Permanently delete your account, personal scans, alerts, API keys, and authentication sessions. If you own a team with other members, transfer ownership first. This action cannot be undone.
          </p>
          <form onSubmit={handleDeleteAccount} className="mt-5 space-y-3 max-w-md">
            <label className="block text-sm text-white/70">
              Confirm your password
              <input type="password" required minLength={1} maxLength={256} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1.5 w-full rounded-lg border border-white/15 bg-black px-3 py-2.5 text-white outline-none focus:border-red-400" />
            </label>
            <label className="block text-sm text-white/70">
              Authenticator code (only if MFA is enabled)
              <input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={mfaCode} onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, "").slice(0, 6))} className="mt-1.5 w-full rounded-lg border border-white/15 bg-black px-3 py-2.5 font-mono tracking-widest text-white outline-none focus:border-red-400" />
            </label>
            <button type="submit" disabled={!!busy || !password} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50">
              <UserRoundX className="w-4 h-4" /> {busy === "account" ? "Deleting account…" : "Permanently delete account"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
