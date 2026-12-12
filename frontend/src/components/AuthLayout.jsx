import { Link } from "react-router-dom";
import { ShieldCheck, Activity, ScanSearch, Fingerprint, ArrowUpRight, LockKeyhole, ShieldAlert } from "lucide-react";

export default function AuthLayout({ mode, children }) {
  const isLogin = mode === "login";
  return (
    <main className="pg-auth relative min-h-screen overflow-hidden px-4 py-8 sm:px-6 lg:px-10">
      <div className="pg-auth-grid pointer-events-none absolute inset-0" />
      <div className="pg-auth-orb pg-auth-orb-one pointer-events-none absolute" />
      <div className="pg-auth-orb pg-auth-orb-two pointer-events-none absolute" />
      <div className="relative mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-6xl items-center">
        <div className="grid w-full overflow-hidden rounded-[30px] border border-[#E6E1D7] bg-[#FFFEFB]/95 shadow-[0_28px_90px_rgba(26,51,41,.14)] backdrop-blur-xl lg:min-h-[720px] lg:grid-cols-[.92fr_1.08fr]">
          <aside className="pg-auth-visual relative hidden flex-col justify-between overflow-hidden bg-[#17372E] p-10 text-white lg:flex xl:p-12">
            <div className="pg-auth-mesh pointer-events-none absolute inset-0 opacity-40" />
            <div className="pg-auth-orbit pg-auth-orbit-a pointer-events-none absolute" />
            <div className="pg-auth-orbit pg-auth-orbit-b pointer-events-none absolute" />
            <div className="relative z-10">
              <Link to="/" className="inline-flex items-center gap-3 rounded-xl focus-visible:outline-white">
                <span className="grid h-11 w-11 place-items-center rounded-2xl border border-white/15 bg-white/10 shadow-lg"><ShieldCheck className="h-6 w-6 text-[#D6E8D8]" /></span>
                <span className="font-display text-lg font-semibold tracking-tight">PhishGuard <span className="text-[#D78A68]">AI</span></span>
              </Link>
              <div className="mt-24 max-w-md">
                <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[.07] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[.18em] text-[#D9E8DC]"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#D78A68]" /> Intelligent threat protection</div>
                <h1 className="font-display text-4xl font-semibold leading-[1.12] tracking-tight xl:text-5xl">Confidence in every <span className="text-[#D78A68]">click.</span></h1>
                <p className="mt-5 max-w-sm text-sm leading-7 text-white/65">Understand suspicious links, messages and emails with clear, explainable security intelligence.</p>
              </div>
              <div className="mt-12 grid max-w-md grid-cols-2 gap-3">
                <div className="pg-auth-feature"><ScanSearch className="h-4 w-4 text-[#D78A68]" /><span>Layered threat analysis</span></div>
                <div className="pg-auth-feature"><Fingerprint className="h-4 w-4 text-[#D78A68]" /><span>Account protection</span></div>
                <div className="pg-auth-feature"><Activity className="h-4 w-4 text-[#D78A68]" /><span>Explainable results</span></div>
                <div className="pg-auth-feature"><LockKeyhole className="h-4 w-4 text-[#D78A68]" /><span>Secure access</span></div>
              </div>
            </div>
            <div className="relative z-10 flex items-center justify-between border-t border-white/15 pt-5 text-[10px] tracking-wide text-white/45"><span>PHISHGUARD AI · SECURITY WORKSPACE</span><span>BUILT FOR A SAFER DIGITAL WORLD</span></div>
            <div className="pg-auth-shield absolute bottom-28 right-12 grid h-36 w-36 place-items-center rounded-[34px] border border-white/10 bg-white/[.06] shadow-2xl backdrop-blur-sm"><ShieldAlert className="h-16 w-16 text-white/70" /></div>
          </aside>

          <section className="relative flex min-w-0 flex-col justify-center px-5 py-8 sm:px-10 sm:py-12 lg:px-14 xl:px-20">
            <div className="mb-8 flex items-center justify-between lg:hidden">
              <Link to="/" className="inline-flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#21483B] text-white"><ShieldCheck className="h-5 w-5" /></span><span className="font-display font-semibold text-[#252D29]">PhishGuard <span className="text-[#C7653D]">AI</span></span></Link>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#557365]"><span className="h-1.5 w-1.5 rounded-full bg-[#287A58]" /> SECURE ACCESS</span>
            </div>
            <div className="mx-auto w-full max-w-md">
              <div className="mb-7 flex rounded-xl border border-[#E8E2D8] bg-[#F7F4ED] p-1">
                <Link to="/login" aria-current={isLogin ? "page" : undefined} className={`pg-auth-tab ${isLogin ? "pg-auth-tab-active" : ""}`}>Sign in</Link>
                <Link to="/register" aria-current={!isLogin ? "page" : undefined} className={`pg-auth-tab ${!isLogin ? "pg-auth-tab-active" : ""}`}>Create account</Link>
              </div>
              <div key={mode} className="pg-auth-form-enter">
                {children}
              </div>
              <div className="mt-8 flex items-center justify-center gap-2 text-[10px] text-[#85877F]"><LockKeyhole className="h-3.5 w-3.5" /> Your connection is protected <span className="mx-1 text-[#D5CEC2]">·</span><Link to="/" className="inline-flex items-center gap-1 font-semibold text-[#557365] transition hover:text-[#21483B]">Back to website <ArrowUpRight className="h-3 w-3" /></Link></div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
