import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff, Loader2, AlertCircle, ShieldCheck } from "lucide-react";
import { loginUser } from "../api/client";
import SocialAuthButtons from "../components/SocialAuthButtons";
import AuthLayout from "../components/AuthLayout";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await loginUser(email, password, mfaCode);
      login(response.data.access_token, response.data.user, response.data.refresh_token);
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.detail || "Login failed. Check your credentials and try again.");
    } finally {
      setLoading(false);
    }
  };

  const field = "w-full rounded-xl border border-[#E5E0D6] bg-white px-4 py-3 text-sm text-[#252D29] outline-none transition duration-200 placeholder:text-[#A5A49D] hover:border-[#C9CFC5] focus:border-[#557D69] focus:ring-4 focus:ring-[#21483B]/[.09]";
  return (
    <AuthLayout mode="login">
      <div className="mb-7">
        <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF0E9] text-[#21483B]"><ShieldCheck className="h-5 w-5" /></div>
        <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#C7653D]">Welcome back</p>
        <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#252D29]">Sign in to your workspace</h2>
        <p className="mt-2 text-sm leading-6 text-[#777B73]">Continue protecting your digital environment with PhishGuard AI.</p>
      </div>
      <SocialAuthButtons />
      <form onSubmit={handleSubmit} className="space-y-4">
        <div><label htmlFor="login-email" className="mb-1.5 block text-xs font-semibold text-[#454D46]">Email address</label><div className="relative"><Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#92978F]" /><input id="login-email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className={field + " pl-10"} /></div></div>
        <div><div className="mb-1.5 flex items-center justify-between"><label htmlFor="login-password" className="block text-xs font-semibold text-[#454D46]">Password</label><Link to="/forgot-password" className="text-[11px] font-semibold text-[#557D69] transition hover:text-[#21483B]">Forgot password?</Link></div><div className="relative"><Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#92978F]" /><input id="login-password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" className={field + " pl-10 pr-11"} /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"} className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#92978F] transition hover:text-[#21483B] focus-visible:outline-[#C7653D]">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></div>
        <div><label htmlFor="mfa-code" className="mb-1.5 block text-xs font-semibold text-[#454D46]">Authenticator or recovery code <span className="font-normal text-[#92978F]">(if enabled)</span></label><input id="mfa-code" type="text" inputMode="text" autoComplete="one-time-code" maxLength={16} value={mfaCode} onChange={(event) => setMfaCode(event.target.value.replace(/[^a-fA-F0-9]/g, "").slice(0, 16).toUpperCase())} placeholder="6-digit or recovery code" className={field + " font-mono tracking-wider"} /></div>
        {error && <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-[#B64A3F]/20 bg-[#FBEFEC] px-3.5 py-3"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B64A3F]" /><p className="text-xs leading-5 text-[#923B33]">{error}</p></div>}
        <button type="submit" disabled={loading} className="pg-auth-submit group flex w-full items-center justify-center gap-2 rounded-xl bg-[#21483B] px-4 py-3.5 text-sm font-semibold text-white shadow-[0_9px_22px_rgba(33,72,59,.17)] transition duration-300 hover:-translate-y-0.5 hover:bg-[#17372E] hover:shadow-[0_14px_28px_rgba(33,72,59,.23)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C7653D] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0">{loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Verifying credentials…</> : <>Sign in securely <ShieldCheck className="h-4 w-4 transition-transform group-hover:scale-110" /></>}</button>
      </form>
      <p className="mt-6 text-center text-xs text-[#85877F]">New to PhishGuard? <Link to="/register" className="font-semibold text-[#557D69] transition hover:text-[#21483B]">Create an account</Link></p>
    </AuthLayout>
  );
}
