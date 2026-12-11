import { useEffect, useState } from "react";
import { Github } from "lucide-react";
import client from "../api/client";

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="h-4 w-4">
      <path fill="#FFC107" d="M43.6 24.5c0-1.4-.1-2.7-.4-4H24v7.6h11a9.4 9.4 0 0 1-4.1 6.2v5h6.6c3.9-3.6 6.1-8.8 6.1-14.8Z"/>
      <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.6-5c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.8v5.2A20 20 0 0 0 24 44Z"/>
      <path fill="#4A90E2" d="M12.6 27.8a12 12 0 0 1 0-7.6V15H5.8a20 20 0 0 0 0 18l6.8-5.2Z"/>
      <path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.8A19.4 19.4 0 0 0 24 4 20 20 0 0 0 5.8 15l6.8 5.2C14.2 15.6 18.7 12 24 12Z"/>
    </svg>
  );
}

export default function SocialAuthButtons() {
  const [providers, setProviders] = useState(null);

  useEffect(() => {
    client.get("/auth/oauth/providers")
      .then((response) => setProviders(response.data))
      .catch(() => setProviders({ google: false, github: false }));
  }, []);

  if (!providers || (!providers.google && !providers.github)) return null;

  const start = (provider) => {
    window.location.assign(`${client.defaults.baseURL}/auth/oauth/${provider}`);
  };
  const buttonClass = "w-full flex items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] py-3 text-[13px] font-medium text-white/85 transition-colors hover:border-emerald-400/40 hover:bg-white/[0.08] focus:outline-none focus:ring-2 focus:ring-emerald-400/40";

  return (
    <>
    <div className="space-y-3">
      {providers.google && (
        <button type="button" onClick={() => start("google")} className={buttonClass}>
          <GoogleMark />
          Continue with Google
        </button>
      )}
      {providers.github && (
        <button type="button" onClick={() => start("github")} className={buttonClass}>
          <Github className="h-4 w-4" />
          Continue with GitHub
        </button>
      )}
    </div>
    <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-wider text-white/30"><span className="h-px flex-1 bg-white/10" />or continue with email<span className="h-px flex-1 bg-white/10" /></div>
    </>
  );
}
