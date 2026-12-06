import { Routes, Route } from "react-router-dom";
import Sidebar from "./components/Sidebar";
import ProtectedRoute from "./components/ProtectedRoute";

import Landing from "./pages/Landing";
import Login from "./pages/Login";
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

function AppShell({ children }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="flex-1 min-w-0">{children}</main>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/accept-team-invite" element={<AcceptTeamInvite />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      <Route path="/" element={<AppShell><Landing /></AppShell>} />
      <Route path="/scan/url" element={<AppShell><UrlScanner /></AppShell>} />
      <Route path="/scan/sms" element={<AppShell><SmsAnalyzer /></AppShell>} />
      <Route path="/scan/email" element={<AppShell><EmailScanner /></AppShell>} />
      <Route path="/alerts" element={<AppShell><Alerts /></AppShell>} />

      <Route path="/dashboard" element={<AppShell><ProtectedRoute><Dashboard /></ProtectedRoute></AppShell>} />
      <Route path="/reports" element={<AppShell><ProtectedRoute><Reports /></ProtectedRoute></AppShell>} />
      <Route path="/team" element={<AppShell><ProtectedRoute><Team /></ProtectedRoute></AppShell>} />
      <Route path="/api-access" element={<AppShell><ProtectedRoute><ApiAccess /></ProtectedRoute></AppShell>} />
      <Route path="/privacy" element={<AppShell><ProtectedRoute><Privacy /></ProtectedRoute></AppShell>} />
      <Route path="/security" element={<AppShell><ProtectedRoute><Security /></ProtectedRoute></AppShell>} />
    </Routes>
  );
}
