import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Download, Trash2, ShieldCheck, ShieldAlert, LoaderCircle, CheckCircle2,
} from "lucide-react";
import {
  deletePersonalAccount,
  deletePersonalScanHistory,
  exportPersonalData,
  fetchMyTeam,
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { Button, Card } from "../components/ui";

function errorMessage(error, fallback) {
  return error?.response?.data?.detail || error?.message || fallback;
}

export default function Privacy() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [team, setTeam] = useState(null);
  const [teamLoading, setTeamLoading] = useState(Boolean(user?.team_id));
  const [teamLoadError, setTeamLoadError] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deletingScans, setDeletingScans] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [successorId, setSuccessorId] = useState("");

  useEffect(() => {
    if (!user?.team_id) {
      setTeamLoading(false);
      return;
    }
    fetchMyTeam()
      .then((response) => setTeam(response.data))
      .catch(() => { setTeam(null); setTeamLoadError(true); })
      .finally(() => setTeamLoading(false));
  }, [user?.team_id]);

  const members = useMemo(
    () => (team?.members || []).filter((member) => member.id !== user?.id),
    [team, user?.id],
  );
  const isTeamOwner = user?.team_id && (
    user.team_role === "owner" || (!user.team_role && user.is_admin)
  );
  const needsTransfer = Boolean(isTeamOwner && members.length > 0);

  const handleExport = async () => {
    setError("");
    setSuccess("");
    setExporting(true);
    try {
      const response = await exportPersonalData();
      const blob = new Blob([response.data], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "phishguard-personal-data.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setSuccess("Your personal data export has been prepared.");
    } catch (requestError) {
      setError(errorMessage(requestError, "Could not export your data."));
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteScans = async () => {
    if (!window.confirm("Permanently delete your scan history and its associated alerts? This cannot be undone.")) return;
    setError("");
    setSuccess("");
    setDeletingScans(true);
    try {
      const response = await deletePersonalScanHistory();
      setSuccess(response.data.message || "Your scan history was deleted.");
    } catch (requestError) {
      setError(errorMessage(requestError, "Could not delete your scan history."));
    } finally {
      setDeletingScans(false);
    }
  };

  const handleDeleteAccount = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (confirmText !== "DELETE") {
      setError('Type DELETE exactly to confirm permanent account deletion.');
      return;
    }
    if (needsTransfer && !successorId) {
      setError("Choose a team member to receive team ownership before continuing.");
      return;
    }
    const warning = needsTransfer
      ? "Your account will be deleted and team ownership transferred to the selected member. Continue?"
      : isTeamOwner && members.length === 0
        ? "Your account, sole-member team, and team-scoped scan history will be permanently deleted. Continue?"
        : "Your account and personal records will be permanently deleted. Continue?";
    if (!window.confirm(warning)) return;

    setDeletingAccount(true);
    try {
      await deletePersonalAccount({
        password,
        ...(mfaCode.trim() ? { mfa_code: mfaCode.trim() } : {}),
        ...(successorId ? { transfer_team_to_user_id: successorId } : {}),
      });
      await logout();
      navigate("/", { replace: true });
    } catch (requestError) {
      setError(errorMessage(requestError, "Account deletion failed. Verify your password and MFA code."));
      setDeletingAccount(false);
    }
  };

  return (
    <div className="min-h-full bg-surface">
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-12">
        <div className="mb-8 flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-800">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold text-ink">Privacy & data</h1>
            <p className="mt-1 text-sm text-ink/55">
              Export your information, clear scan history, or permanently close your account.
            </p>
          </div>
        </div>

        {success && (
          <div role="status" className="mb-5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {success}
          </div>
        )}
        {error && (
          <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <div className="space-y-5">
          <Card className="p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-xl">
                <h2 className="text-base font-semibold text-ink">Download your data</h2>
                <p className="mt-1 text-sm leading-6 text-ink/55">
                  Get a JSON copy of your profile, personal scan history, related alerts, and API-key metadata.
                  Secret API-key values are never included.
                </p>
              </div>
              <Button onClick={handleExport} disabled={exporting} className="shrink-0">
                {exporting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                {exporting ? "Preparing…" : "Export my data"}
              </Button>
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-xl">
                <h2 className="text-base font-semibold text-ink">Delete scan history</h2>
                <p className="mt-1 text-sm leading-6 text-ink/55">
                  Permanently remove scans owned by your account and alerts associated with those scans.
                  This does not delete your account or API keys.
                </p>
              </div>
              <Button variant="secondary" onClick={handleDeleteScans} disabled={deletingScans} className="shrink-0">
                {deletingScans ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                {deletingScans ? "Deleting…" : "Delete scan history"}
              </Button>
            </div>
          </Card>

          <Card className="overflow-hidden border-red-200">
            <div className="border-b border-red-100 bg-red-50/70 p-5 sm:p-6">
              <div className="flex items-center gap-2 text-red-800">
                <ShieldAlert className="h-5 w-5" />
                <h2 className="text-base font-semibold">Permanently delete account</h2>
              </div>
              <p className="mt-2 text-sm leading-6 text-red-800/80">
                This permanently removes your login, API keys, personal scans, alerts, sessions, and recovery tokens.
                This action cannot be undone.
              </p>
            </div>
            <form onSubmit={handleDeleteAccount} className="space-y-4 p-5 sm:p-6">
              {isTeamOwner && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  {teamLoading ? (
                    "Checking your team membership…"
                  ) : teamLoadError ? (
                    "We could not verify your team roster. Refresh this page before deleting your owner account."
                  ) : members.length > 0 ? (
                    <>
                      You own a team. Transfer ownership to an existing member before deleting your account.
                      <label className="mt-3 block text-xs font-semibold" htmlFor="privacy-successor">New team owner</label>
                      <select
                        id="privacy-successor"
                        value={successorId}
                        onChange={(event) => setSuccessorId(event.target.value)}
                        required
                        className="mt-1 min-h-11 w-full rounded-lg border border-amber-300 bg-white px-3 text-sm text-ink"
                      >
                        <option value="">Select a team member</option>
                        {members.map((member) => (
                          <option key={member.id} value={member.id}>
                            {member.full_name || member.email} — {member.email}
                          </option>
                        ))}
                      </select>
                    </>
                  ) : (
                    "You are the only team member. Deleting your account will also remove this team and its team-scoped scan history."
                  )}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-ink">
                  Current password
                  <input
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-line bg-white px-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                  />
                </label>
                <label className="block text-sm font-medium text-ink">
                  MFA code <span className="font-normal text-ink/45">(if enabled)</span>
                  <input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    pattern="[0-9]{6}"
                    value={mfaCode}
                    onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="6-digit authenticator code"
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-line bg-white px-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                  />
                </label>
              </div>

              <label className="block text-sm font-medium text-ink">
                Type DELETE to confirm
                <input
                  value={confirmText}
                  onChange={(event) => setConfirmText(event.target.value)}
                  autoComplete="off"
                  spellCheck="false"
                  className="mt-1.5 min-h-11 w-full rounded-lg border border-line bg-white px-3 text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
                />
              </label>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={deletingAccount || teamLoading || (isTeamOwner && teamLoadError) || (needsTransfer && !successorId)}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-red-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {deletingAccount && <LoaderCircle className="h-4 w-4 animate-spin" />}
                  {deletingAccount ? "Deleting account…" : "Delete account permanently"}
                </button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div></main>
  );
}
