import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { User, Mail, Lock, Users, Eye, EyeOff, Loader2, AlertCircle, ShieldCheck } from "lucide-react";
import { registerUser } from "../api/client";
import SocialAuthButtons from "../components/SocialAuthButtons";
import AuthLayout from "../components/AuthLayout";
import { useAuth } from "../context/AuthContext";

export default function Register() {
  const [form, setForm] = useState({ full_name: "", email: "", password: "", team_name: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [verificationMessage, setVerificationMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const update = (key) => (event) => { setForm((current) => ({ ...current, [key]: event.target.value })); setError(""); };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setVerificationMessage("");
    setLoading(true);
    try {
      const response = await registerUser(form);
      if (response.data.user?.is_email_verified === false) {
        setVerificationMessage("We sent a verification link to " + form.email + ". Open that link to activate your account before signing in.");
        return;
      }
      login(response.data.access_token, response.data.user, response.data.refresh_token);
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.detail || "Registration failed. Please review your details and try again.");
    } finally {
      setLoading(false);
    }
  };

  const field = "w-full rounded-xl border border-[#E5E0D6] bg-white px-4 py-3 text-sm text-[#252D29] outline-none transition duration-200 placeholder:text-[#A5A49D] hover:border-[#C9CFC5] focus:border-[#557D69] focus:ring-4 focus:ring-[#21483B]/[.09]";
  return (
    <AuthLayout mode="register">
      <div className="mb-6">
        <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF0E9] text-[#21483B]"><ShieldCheck className="h-5 w-5" /></div>
        <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#C7653D]">Get protected</p>
        <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#252D29]">Create your account</h2>
        <p className="mt-2 text-sm leading-6 text-[#777B73]">Set up your security workspace in just a few steps.</p>
      </div>
      <SocialAuthButtons />
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div><label htmlFor="register-name" className="mb-1.5 block text-xs font-semibold text-[#454D46]">Full name</label><div className="relative"><User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#92978F]" /><input id="register-name" type="text" autoComplete="name" required maxLength={120} value={form.full_name} onChange={update("full_name")} placeholder="Your full name" className={field + " pl-10"} /></div></div>
        <div><label htmlFor="register-email" className="mb-1.5 block text-xs font-semibold text-[#454D46]">Email address</label><div className="relative"><Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#92978F]" /><input id="register-email" type="email" autoComplete="email" required value={form.email} onChange={update("email")} placeholder="you@example.com" className={field + " pl-10"} /></div></div>
        <div><label htmlFor="register-password" className="mb-1.5 block text-xs font-semibold text-[#454D46]">Password</label><div className="relative"><Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#92978F]" /><input id="register-password" type={showPassword ? "text" : "password"} autoComplete="new-password" required minLength={12} value={form.password} onChange={update("password")} placeholder="Create a strong password" className={field + " pl-10 pr-11"} /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"} className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#92978F] transition hover:text-[#21483B]">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div><p className="mt-1.5 text-[10px] text-[#92978F]">Use at least 12 characters.</p></div>
        <div><label htmlFor="register-team" className="mb-1.5 block text-xs font-semibold text-[#454D46]">Team name <span className="font-normal text-[#92978F]">(optional)</span></label><div className="relative"><Users className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#92978F]" /><input id="register-team" type="text" maxLength={120} value={form.team_name} onChange={update("team_name")} placeholder="Your organisation or team" className={field + " pl-10"} /></div></div>
        {verificationMessage && <div role="status" className="flex items-start gap-2.5 rounded-xl border border-[#287A58]/20 bg-[#EAF3EC] px-3.5 py-3"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#287A58]" /><p className="text-xs leading-5 text-[#285B43]">{verificationMessage}</p></div>}
        {error && <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-[#B64A3F]/20 bg-[#FBEFEC] px-3.5 py-3"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B64A3F]" /><p className="text-xs leading-5 text-[#923B33]">{error}</p></div>}
        <button type="submit" disabled={loading} className="pg-auth-submit group flex w-full items-center justify-center gap-2 rounded-xl bg-[#21483B] px-4 py-3.5 text-sm font-semibold text-white shadow-[0_9px_22px_rgba(33,72,59,.17)] transition duration-300 hover:-translate-y-0.5 hover:bg-[#17372E] hover:shadow-[0_14px_28px_rgba(33,72,59,.23)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C7653D] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0">{loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating account…</> : <>Create secure account <ShieldCheck className="h-4 w-4 transition-transform group-hover:scale-110" /></>}</button>
      </form>
      <p className="mt-5 text-center text-xs text-[#85877F]">By creating an account, you agree to use PhishGuard responsibly.</p>
    </AuthLayout>
  );
}
