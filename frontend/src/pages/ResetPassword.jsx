import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Lock, Loader2, ShieldCheck, AlertCircle } from "lucide-react";
import { confirmPasswordReset } from "../api/client";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [token] = useState(() => params.get("token") || "");
  const hasTokenParam = params.has("token");
  useEffect(() => {
    if (hasTokenParam) navigate("/reset-password", { replace: true });
  }, [hasTokenParam, navigate]);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!token) return setError("This reset link is missing its token.");
    if (password !== confirmation) return setError("The passwords do not match.");
    setLoading(true);
    try {
      await confirmPasswordReset(token, password);
      setComplete(true);
    } catch (err) {
      setError(err.response?.data?.detail || "This reset link is invalid or has expired.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-black px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-emerald-500/20 bg-white/[0.03] p-8">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-xl bg-emerald-500/10">
          <ShieldCheck className="h-7 w-7 text-emerald-400" />
        </div>
        <h1 className="text-center font-display text-2xl font-semibold text-white">Choose a new password</h1>
        {complete ? (
          <div className="mt-6 text-center">
            <p role="status" className="text-sm text-emerald-300">Your password has been reset. Sign in using your new password.</p>
            <Link to="/login" className="mt-6 inline-flex rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-black">Go to sign in</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block text-sm text-white/75">
              New password
              <span className="relative mt-1 block">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
                <input required type="password" minLength={12} maxLength={256} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-3 pl-10 pr-3 text-sm text-white outline-none focus:border-emerald-400/60" />
              </span>
            </label>
            <label className="block text-sm text-white/75">
              Confirm new password
              <span className="relative mt-1 block">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
                <input required type="password" minLength={12} maxLength={256} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-3 pl-10 pr-3 text-sm text-white outline-none focus:border-emerald-400/60" />
              </span>
            </label>
            <p className="text-xs text-white/40">Use at least 12 characters.</p>
            {error && <p role="alert" className="flex items-center gap-2 text-sm text-red-300"><AlertCircle className="h-4 w-4" />{error}</p>}
            <button disabled={loading || !token} className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-black disabled:opacity-50">
              {loading ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : "Reset password"}
            </button>
          </form>
        )}
        {!complete && <p className="mt-6 text-center text-sm text-white/45"><Link to="/login" className="text-emerald-400 hover:text-emerald-300">Back to sign in</Link></p>}
      </div>
    </div>
  );
}
