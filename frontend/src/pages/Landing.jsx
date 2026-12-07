import { Link } from "react-router-dom";
import {
  ShieldCheck, Link2, MessageSquareWarning, Bell, LayoutDashboard,
  Puzzle, FileBarChart, BookOpen, LifeBuoy, FileText, ArrowRight,
  CheckCircle2, ScanSearch, Globe2, LockKeyhole,
} from "lucide-react";

const COLUMNS = [
  {
    title: "DETECTION TOOLS",
    items: [
      { icon: Link2, name: "URL Scanner", desc: "Inspect suspicious links and identify phishing indicators.", to: "/scan/url" },
      { icon: MessageSquareWarning, name: "SMS Analyzer", desc: "Review suspicious messages before you respond or click.", to: "/scan/sms" },
      { icon: Bell, name: "Real-Time Alerts", desc: "Keep important security events visible.", to: "/alerts" },
    ],
  },
  {
    title: "FOR BUSINESS",
    items: [
      { icon: LayoutDashboard, name: "Team Dashboard", desc: "Monitor scan activity across your workspace.", to: "/dashboard" },
      { icon: Puzzle, name: "API Access", desc: "Connect phishing analysis to your applications.", to: "/api-access" },
      { icon: FileBarChart, name: "Reporting Suite", desc: "Review scan history and export useful reports.", to: "/reports" },
    ],
  },
  {
    title: "RESOURCES",
    items: [
      { icon: BookOpen, name: "Email Scanner", desc: "Analyze suspicious email content and embedded links.", to: "/scan/email" },
      { icon: FileText, name: "Security Guides", desc: "Learn practical ways to recognize social engineering.", to: "/scan/url" },
      { icon: LifeBuoy, name: "Support", desc: "Find help using the PhishGuard tools.", to: "/scan/url" },
    ],
  },
];

const FEATURES = [
  { icon: ScanSearch, title: "Multi-channel scanning", text: "Analyze URLs, SMS messages and email content in one workspace." },
  { icon: Globe2, title: "Global threat awareness", text: "Designed for users and teams across regions and devices." },
  { icon: LockKeyhole, title: "Security-minded by design", text: "Layered protections, privacy controls and explainable results." },
];

export default function Landing() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-12 pt-7 sm:px-6 sm:pt-10 lg:px-10 lg:pt-14">
      <section className="relative isolate overflow-hidden rounded-[28px] border border-[#E8E2D8] bg-gradient-to-br from-[#F8F3E9] via-[#FFFEFB] to-[#F4E4DA] shadow-soft">
        <div className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-[#C7653D]/15 blur-3xl" />
        <div className="relative grid items-center gap-2 px-5 py-8 sm:px-8 sm:py-10 lg:grid-cols-[1.05fr_.95fr] lg:px-12 lg:py-12">
          <div className="max-w-2xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#E8D2C5] bg-white/80 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-forest">
              <span className="h-2 w-2 rounded-full bg-orange" />
              Intelligent phishing protection
            </div>
            <div className="mb-5 flex items-center gap-2.5">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-forest text-white shadow-md">
                <ShieldCheck className="h-6 w-6" strokeWidth={2.2} />
              </span>
              <span className="font-display text-lg font-bold tracking-tight text-ink">PhishGuard AI</span>
            </div>
            <h1 className="max-w-xl font-display text-4xl font-bold leading-[1.08] tracking-tight text-[#10291d] sm:text-5xl lg:text-[3.65rem]">
              Spot the threat.
              <span className="block text-orange">Stop the click.</span>
            </h1>
            <p className="mt-5 max-w-xl text-sm leading-7 text-ink/65 sm:text-base">
              Analyze suspicious links, text messages and emails with layered security checks and clear, explainable risk results.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link to="/scan/url" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white shadow-md shadow-emerald-900/10 transition hover:-translate-y-0.5 hover:bg-forest-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
                Scan a URL <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/register" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#E8D2C5] bg-white px-5 py-3 text-sm font-semibold text-forest-deep transition hover:bg-orange-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
                Create an account
              </Link>
            </div>
            <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-ink/55">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-orange" /> URL analysis</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-orange" /> SMS protection</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-orange" /> Email analysis</span>
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-[580px]">
            <div className="relative isolate overflow-hidden rounded-[26px] border border-white/70 bg-forest shadow-[0_24px_70px_rgba(23,55,46,0.22)]">
              <img
                src="https://images.unsplash.com/photo-1636202493079-22e07050b2ac?auto=format&fit=crop&fm=jpg&q=82&w=1400"
                alt="A team collaborating at computers in a modern professional workspace"
                className="h-[300px] w-full object-cover sm:h-[390px] lg:h-[450px]"
                width="1400"
                height="1050"
                fetchPriority="high"
                decoding="async"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#17372E]/85 via-[#17372E]/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5 text-white sm:p-7">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#F1B18F]">Security is a team effort</p>
                <p className="mt-2 max-w-sm font-display text-xl font-semibold leading-snug sm:text-2xl">Clarity when every click matters.</p>
                <p className="mt-2 text-xs text-white/75">Practical protection for links, messages and email.</p>
              </div>
              <div className="absolute right-4 top-4 flex items-center gap-2 rounded-full border border-white/30 bg-[#17372E]/75 px-3 py-2 text-[10px] font-semibold text-white backdrop-blur-md">
                <span className="h-2 w-2 rounded-full bg-[#A7D7B5]" /> Always-on awareness
              </div>
            </div>
            <div className="absolute -bottom-4 -left-3 -z-10 h-28 w-28 rounded-full bg-orange/25 blur-2xl" />
          </div>
        </div>
      </section>

      <section className="py-12 sm:py-14">
        <div className="mb-7 max-w-2xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-orange">One security workspace</p>
          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">Protection across the messages you use every day.</h2>
          <p className="mt-3 text-sm leading-6 text-ink/60">Start with a quick scan, then use your workspace to review activity and manage security workflows.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <article key={title} className="rounded-2xl border border-line bg-white p-5 shadow-card transition hover:-translate-y-1 hover:shadow-soft sm:p-6">
              <span className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-emerald-50 text-forest"><Icon className="h-5 w-5" /></span>
              <h3 className="font-display text-base font-bold text-ink">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-ink/60">{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="grid gap-8 border-t border-line pt-10 lg:grid-cols-3 lg:gap-10">
        {COLUMNS.map((col) => (
          <div key={col.title}>
            <p className="mb-5 text-[10px] font-bold tracking-[0.16em] text-ink/40">{col.title}</p>
            <div className="space-y-5">
              {col.items.map(({ icon: Icon, name, desc, to }) => (
                <Link key={name} to={to} className="group flex min-h-12 items-start gap-3 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-50 text-forest transition group-hover:bg-orange-soft"><Icon className="h-[17px] w-[17px]" strokeWidth={1.9} /></span>
                  <span className="min-w-0"><span className="block text-sm font-semibold text-ink transition group-hover:text-forest">{name}</span><span className="mt-1 block text-xs leading-5 text-ink/55">{desc}</span></span>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </section>

      <footer className="mt-12 flex flex-col gap-2 border-t border-line pt-5 text-xs text-ink/45 sm:flex-row sm:items-center sm:justify-between">
        <span>© {new Date().getFullYear()} PhishGuard AI</span>
        <span>Security insights should be clear, responsible and actionable.</span>
      </footer>
    </div>
  );
}
