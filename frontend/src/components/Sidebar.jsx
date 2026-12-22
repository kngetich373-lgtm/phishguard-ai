import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  ShieldCheck, Link2, MessageSquareWarning, Mail, Bell,
  LayoutDashboard, FileBarChart, Users, KeyRound, CreditCard, LogOut, Menu, X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const NAV = [
  { section: "Detection Tools", items: [
    { to: "/scan/url", label: "URL Scanner", icon: Link2 },
    { to: "/scan/sms", label: "SMS Analyzer", icon: MessageSquareWarning },
    { to: "/scan/email", label: "Email Scanner", icon: Mail },
    { to: "/alerts", label: "Real-Time Alerts", icon: Bell },
  ]},
  { section: "Plans", items: [
    { to: "/pricing", label: "Plans & Billing", icon: CreditCard },
  ]},
  { section: "For Business", items: [
    { to: "/dashboard", label: "Team Dashboard", icon: LayoutDashboard },
    { to: "/team", label: "Team", icon: Users },
    { to: "/api-access", label: "API Access", icon: KeyRound },
    { to: "/reports", label: "Reporting Suite", icon: FileBarChart },
    { to: "/privacy", label: "Privacy & Data", icon: ShieldCheck },
    { to: "/security", label: "Account Security", icon: KeyRound },
  ]},
];

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-forest text-white shadow-sm transition duration-300 hover:rotate-[-6deg] hover:scale-105">
        <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
      </span>
      <span className="font-display text-[16px] font-semibold tracking-tight text-ink">PhishGuard AI</span>
    </div>
  );
}

export default function Sidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  const account = user ? (
    <div className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-surface">
      <div className="min-w-0">
        <p className="truncate text-[13px] font-semibold text-ink">{user.full_name || user.email}</p>
        <p className="truncate text-[11.5px] text-ink/50">{user.email}</p>
      </div>
      <button type="button" onClick={() => { logout(); navigate("/"); close(); }} className="rounded-lg p-2 text-ink/50 transition hover:bg-red-50 hover:text-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange" title="Log out" aria-label="Log out">
        <LogOut className="h-4 w-4" />
      </button>
    </div>
  ) : (
    <button type="button" onClick={() => { navigate("/login"); close(); }} className="w-full rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white transition duration-300 hover:-translate-y-0.5 hover:bg-forest-deep hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange">
      Log in
    </button>
  );

  const navigation = (
    <nav className="flex-1 space-y-7 overflow-y-auto px-4 py-5" aria-label="Main navigation">
      {NAV.map((group) => (
        <div key={group.section}>
          <p className="mb-2 px-2 text-[10px] font-bold uppercase tracking-[0.16em] text-ink/40">{group.section}</p>
          <div className="space-y-1">
            {group.items.map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} onClick={close} className={({ isActive }) => `group flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange ${isActive ? "bg-sage-soft text-forest ring-1 ring-sage/40 shadow-sm" : "text-ink/65 hover:bg-ink/[0.04] hover:text-ink"}`}>
                <Icon className="h-[17px] w-[17px] shrink-0 transition-transform duration-200 group-hover:scale-110" strokeWidth={2} />
                {label}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <>
      <header className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-line bg-[#FFFEFB]/95 px-4 backdrop-blur md:hidden">
        <Brand />
        <button type="button" onClick={() => setOpen(true)} className="grid h-11 w-11 place-items-center rounded-xl text-ink transition hover:rotate-3 hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange" aria-label="Open navigation" aria-expanded={open} aria-controls="mobile-navigation">
          <Menu className="h-5 w-5" />
        </button>
      </header>

      <aside className="pg-sidebar sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-[#FFFEFB] md:flex">
        <div className="border-b border-line px-6 py-5"><Brand /></div>
        {navigation}
        <div className="border-t border-line px-4 py-4">{account}</div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="presentation">
          <button type="button" className="absolute inset-0 bg-[#17372E]/55 backdrop-blur-[2px] animate-[fadeIn_.2s_ease_both]" onClick={close} aria-label="Close navigation overlay" />
          <aside id="mobile-navigation" className="pg-mobile-menu absolute inset-y-0 left-0 flex w-[min(84vw,320px)] flex-col border-r border-line bg-[#FFFEFB] shadow-2xl" aria-label="Mobile navigation">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <Brand />
              <button type="button" onClick={close} className="grid h-10 w-10 place-items-center rounded-xl transition hover:rotate-90 hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange" aria-label="Close navigation">
                <X className="h-5 w-5" />
              </button>
            </div>
            {navigation}
            <div className="border-t border-line px-4 py-4">{account}</div>
          </aside>
        </div>
      )}
    </>
  );
}
