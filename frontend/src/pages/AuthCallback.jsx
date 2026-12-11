import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, ShieldCheck } from "lucide-react";
import { fetchMe } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function AuthCallback() {
  const [error, setError] = useState("");
  const { login } = useAuth();
  const navigate = useNavigate();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = fragment.get("access_token");
    const refreshToken = fragment.get("refresh_token");
    window.history.replaceState({}, document.title, window.location.pathname);

    if (!accessToken || !refreshToken) {
      setError("Sign-in could not be completed. Please try again.");
      return;
    }

    localStorage.setItem("pg_token", accessToken);
    localStorage.setItem("pg_refresh_token", refreshToken);
    fetchMe()
      .then((response) => {
        login(accessToken, response.data, refreshToken);
        navigate("/dashboard", { replace: true });
      })
      .catch(() => {
        localStorage.removeItem("pg_token");
        localStorage.removeItem("pg_refresh_token");
        setError("We could not verify your new session. Please sign in again.");
      });
  }, [login, navigate]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-black px-4">
      <div className="w-full max-w-sm rounded-2xl border border-emerald-500/20 bg-white/[0.03] p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/10">
          {error ? <ShieldCheck className="h-6 w-6 text-red-400" /> : <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />}
        </div>
        <h1 className="text-xl font-semibold text-white">{error ? "Sign-in unsuccessful" : "Securing your account"}</h1>
        <p role={error ? "alert" : "status"} className="mt-2 text-sm text-white/55">{error || "Completing your secure sign-in…"}</p>
        {error && <button onClick={() => navigate("/login", { replace: true })} className="mt-6 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-black">Back to login</button>}
      </div>
    </main>
  );
}
