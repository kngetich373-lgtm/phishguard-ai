import { useState } from "react";
import { Link } from "react-router-dom";
import { Mail, Loader2, ShieldCheck, AlertCircle } from "lucide-react";
import { requestPasswordReset } from "../api/client";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(err.response?.data?.detail || "We couldn't process that request. Please try again.");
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
        <h1 className="text-center font-display text-2xl font-semibold text-white">Reset your password</h1>
        <p className="mt-2 text-center text-sm text-white/55">Enter your account email and we'll send a reset link if the account exists.</p>
        {sent ? (
          <p role="status" className="mt-6 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
            If an account exists for that address, a password reset email has been sent. Check your inbox.
          </p>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block text-sm text-white/75">
              Email address
              <span className="relative mt-1 block">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
                <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-3 pl-10 pr-3 text-sm text-white outline-none focus:border-emerald-400/60" />
              </span>
            </label>
            {error && <p role="alert" className="flex items-center gap-2 text-sm text-red-300"><AlertCircle className="h-4 w-4" />{error}</p>}
            <button disabled={loading} className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-black disabled:opacity-50">
              {loading ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : "Send reset link"}
            </button>
          </form>
        )}
        <p className="mt-6 text-center text-sm text-white/45"><Link to="/login" className="text-emerald-400 hover:text-emerald-300">Back to sign in</Link></p>
      </div>
    </div>
  );
}
