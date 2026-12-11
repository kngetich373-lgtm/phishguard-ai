import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ShieldCheck, AlertCircle, Loader2 } from "lucide-react";
import { confirmEmailVerification } from "../api/client";

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [token] = useState(() => params.get("token") || "");
  const hasTokenParam = params.has("token");
  const attempted = useRef(false);
  const [state, setState] = useState("loading");
  const [message, setMessage] = useState("Verifying your email address…");

  useEffect(() => {
    if (hasTokenParam) navigate("/verify-email", { replace: true });
    if (attempted.current) return;
    attempted.current = true;
    if (!token) {
      setState("error");
      setMessage("This verification link is missing its token.");
      return;
    }
    confirmEmailVerification(token)
      .then(() => {
        setState("success");
        setMessage("Your email address is verified. You can now sign in.");
      })
      .catch((error) => {
        setState("error");
        setMessage(error.response?.data?.detail || "This verification link is invalid or has expired.");
      });
  }, [token, hasTokenParam, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-black px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-emerald-500/20 bg-white/[0.03] p-8 text-center shadow-[0_0_60px_-15px_rgba(16,185,129,0.25)]">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-xl bg-emerald-500/10">
          {state === "loading" ? (
            <Loader2 className="h-7 w-7 animate-spin text-emerald-400" />
          ) : state === "success" ? (
            <ShieldCheck className="h-7 w-7 text-emerald-400" />
          ) : (
            <AlertCircle className="h-7 w-7 text-red-400" />
          )}
        </div>
        <h1 className="font-display text-2xl font-semibold text-white">Email verification</h1>
        <p role="status" className={`mt-3 text-sm leading-relaxed ${state === "error" ? "text-red-300" : "text-white/65"}`}>
          {message}
        </p>
        {state !== "loading" && (
          <Link to="/login" className="mt-7 inline-flex rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-emerald-400">
            Go to sign in
          </Link>
        )}
      </div>
    </div>
  );
}
