import { Routes, Route, Navigate } from "react-router-dom";
import Sidebar from "./components/Sidebar";
import ProtectedRoute from "./components/ProtectedRoute";

import Landing from "./pages/Landing";
import Login from "./pages/Login";
import AuthCallback from "./pages/AuthCallback";
import Register from "./pages/Register";
import UrlScanner from "./pages/UrlScanner";
import SmsAnalyzer from "./pages/SmsAnalyzer";
import EmailScanner from "./pages/EmailScanner";
import Alerts from "./pages/Alerts";
import Dashboard from "./pages/Dashboard";
import Reports from "./pages/Reports";
import Team from "./pages/Team";
import AcceptTeamInvite from "./pages/AcceptTeamInvite";
import VerifyEmail from "./pages/VerifyEmail";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import ApiAccess from "./pages/ApiAccess";
import Privacy from "./pages/Privacy";
import Security from "./pages/Security";
import Pricing from "./pages/Pricing";
import BillingReturn from "./pages/BillingReturn";

function AppShell({ children }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="pg-main min-w-0 flex-1">{children}</main>
    </div>
  );
}

function ProtectedPage({ children }) {
  return <AppShell><ProtectedRoute>{children}</ProtectedRoute></AppShell>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/pricing" element={<AppShell><Pricing /></AppShell>} />
      <Route path="/billing/return" element={<BillingReturn />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/register" element={<Register />} />
      <Route path="/accept-team-invite" element={<AcceptTeamInvite />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      <Route path="/" element={<AppShell><Landing /></AppShell>} />
      <Route path="/scan/url" element={<AppShell><UrlScanner /></AppShell>} />
      <Route path="/scan/sms" element={<AppShell><SmsAnalyzer /></AppShell>} />
      <Route path="/scan/email" element={<AppShell><EmailScanner /></AppShell>} />
      <Route path="/alerts" element={<ProtectedPage><Alerts /></ProtectedPage>} />
      <Route path="/dashboard" element={<ProtectedPage><Dashboard /></ProtectedPage>} />
      <Route path="/reports" element={<ProtectedPage><Reports /></ProtectedPage>} />
      <Route path="/team" element={<ProtectedPage><Team /></ProtectedPage>} />
      <Route path="/api-access" element={<ProtectedPage><ApiAccess /></ProtectedPage>} />
      <Route path="/privacy" element={<ProtectedPage><Privacy /></ProtectedPage>} />
      <Route path="/security" element={<ProtectedPage><Security /></ProtectedPage>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
