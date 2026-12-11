import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  ShieldCheck, Link2, MessageSquareWarning, Mail, Bell, LayoutDashboard,
  FileBarChart, Users, KeyRound, LogOut, Menu, X, ChevronRight,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const NAV = [
  { section: "Protect", items: [
    { to: "/scan/url", label: "URL scanner", icon: Link2 },
    { to: "/scan/sms", label: "SMS analyzer", icon: MessageSquareWarning },
    { to: "/scan/email", label: "Email scanner", icon: Mail },
    { to: "/alerts", label: "Security alerts", icon: Bell },
  ]},
  { section: "Workspace", items: [
    { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
    { to: "/reports", label: "Reports", icon: FileBarChart },
    { to: "/team", label: "Team", icon: Users },
    { to: "/api-access", label: "API & integrations", icon: KeyRound },
    { to: "/privacy", label: "Privacy & data", icon: ShieldCheck },
  ]},
];

function Brand() {
  return <div className="flex items-center gap-3">
    <span className="grid h-10 w-10 place-items-center rounded-[14px] bg-[#D97757] text-white shadow-[0_6px_16px_rgba(185,94,61,.22)]"><ShieldCheck className="h-5 w-5" strokeWidth={2.2}/></span>
    <span><span className="block font-display text-[15px] font-bold tracking-tight text-[#30231D]">PhishGuard AI</span><span className="block text-[10px] font-semibold uppercase tracking-[.16em] text-[#A78A7C]">Threat protection</span></span>
  </div>;
}

export default function Sidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const account = user ? <div className="flex min-w-0 items-center gap-3 rounded-xl bg-[#FFF7F1] p-3">
    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#F4D9CB] text-xs font-bold text-[#9D4E31]">{(user.full_name || user.email || "U").slice(0,1).toUpperCase()}</div>
    <div className="min-w-0 flex-1"><p className="truncate text-[12px] font-bold text-[#30231D]">{user.full_name || user.email}</p><p className="truncate text-[10px] text-[#927F75]">{user.email}</p></div>
    <button type="button" onClick={() => { logout(); navigate("/"); close(); }} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[#927F75] transition hover:bg-white hover:text-red-600" title="Log out" aria-label="Log out"><LogOut className="h-4 w-4"/></button>
  </div> : <button type="button" onClick={() => { navigate("/login"); close(); }} className="pg-button w-full">Sign in <ChevronRight className="h-4 w-4"/></button>;
  const navigation = <nav className="flex-1 space-y-7 overflow-y-auto px-4 py-6" aria-label="Main navigation">
    {NAV.map(group => <div key={group.section}>
      <p className="mb-2.5 px-3 text-[10px] font-extrabold uppercase tracking-[.17em] text-[#B19B90]">{group.section}</p>
      <div className="space-y-1">{group.items.map(({to,label,icon:Icon}) => <NavLink key={to} to={to} onClick={close} className={({isActive}) => `group flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D97757] ${isActive ? "bg-[#FFF0E8] text-[#A94F2D] shadow-[inset_3px_0_0_#D97757]" : "text-[#78665E] hover:bg-[#FFF8F3] hover:text-[#30231D]"}`}>
        <Icon className="h-[17px] w-[17px] shrink-0" strokeWidth={2}/>{label}<ChevronRight className="ml-auto h-3.5 w-3.5 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-60"/>
      </NavLink>)}</div>
    </div>)}
  </nav>;
  return <>
    <header className="sticky top-0 z-40 flex h-[68px] items-center justify-between border-b border-[#EEDFD6] bg-[#FFFEFC]/95 px-4 backdrop-blur-xl md:hidden">
      <Brand/><button type="button" onClick={() => setOpen(true)} className="grid h-11 w-11 place-items-center rounded-xl text-[#78665E] transition hover:bg-[#FFF0E8] hover:text-[#A94F2D]" aria-label="Open navigation" aria-expanded={open} aria-controls="mobile-navigation"><Menu className="h-5 w-5"/></button>
    </header>
    <aside className="sticky top-0 hidden h-screen w-[258px] shrink-0 flex-col border-r border-[#EEDFD6] bg-[#FFFEFC] md:flex">
      <div className="border-b border-[#F1E6DF] px-6 py-5"><Brand/></div>
      {navigation}
      <div className="border-t border-[#F1E6DF] p-4">{account}</div>
    </aside>
    {open && <div className="fixed inset-0 z-50 md:hidden" role="presentation">
      <button type="button" className="absolute inset-0 bg-[#30231D]/40 backdrop-blur-[2px]" onClick={close} aria-label="Close navigation overlay"/>
      <aside id="mobile-navigation" className="absolute inset-y-0 left-0 flex w-[min(86vw,330px)] flex-col border-r border-[#EEDFD6] bg-[#FFFEFC] shadow-2xl animate-[pg-rise_.22s_ease-out_both]" aria-label="Mobile navigation">
        <div className="flex items-center justify-between border-b border-[#F1E6DF] px-5 py-4"><Brand/><button type="button" onClick={close} className="grid h-10 w-10 place-items-center rounded-xl text-[#78665E] hover:bg-[#FFF0E8]" aria-label="Close navigation"><X className="h-5 w-5"/></button></div>
        {navigation}<div className="border-t border-[#F1E6DF] p-4">{account}</div>
      </aside>
    </div>}
  </>;
}
