import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { acceptTeamInvite } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { Card, Button } from "../components/ui";

export default function AcceptTeamInvite() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { login } = useAuth();
  const [token] = useState(() => params.get("token") || "");
  const hasTokenParam = params.has("token");
  useEffect(() => {
    if (hasTokenParam) navigate("/accept-team-invite", { replace: true });
  }, [hasTokenParam, navigate]);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!token) {
      setError("This invitation link is missing its token.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const response = await acceptTeamInvite({ token, password });
      login(response.data.access_token, response.data.user, response.data.refresh_token);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err.response?.data?.detail || "This invitation is invalid or has expired.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-canvas px-4 py-10">
      <Card className="w-full max-w-md p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="rounded-xl bg-brand/[0.08] p-3"><ShieldCheck className="h-6 w-6 text-brand" /></div>
          <div>
            <h1 className="font-display text-xl font-semibold">Join your PhishGuard team</h1>
            <p className="text-sm text-ink/50">Create a password to activate your account.</p>
          </div>
        </div>
        {error && <p role="alert" className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm font-medium">
            Password
            <input required minLength={12} maxLength={256} type="password" autoComplete="new-password"
              value={password} onChange={(event) => setPassword(event.target.value)}
              className="mt-1 w-full border border-line rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand/30" />
          </label>
          <label className="block text-sm font-medium">
            Confirm password
            <input required minLength={12} maxLength={256} type="password" autoComplete="new-password"
              value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)}
              className="mt-1 w-full border border-line rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand/30" />
          </label>
          <Button type="submit" disabled={submitting || !token} className="w-full">
            {submitting ? "Activating account…" : "Accept invitation"}
          </Button>
        </form>
        <p className="mt-5 text-xs text-ink/45">Invitation links are single-use and expire automatically.</p>
      </Card>
    </div>
  );
}
