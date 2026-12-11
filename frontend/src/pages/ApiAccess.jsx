import { useCallback, useEffect, useState } from "react";
import { KeyRound, Plus, Copy, Check, Trash2 } from "lucide-react";
import { fetchApiKeys, createApiKey, revokeApiKey } from "../api/client";

const SNIPPET = `curl -X POST https://your-domain.com/api/scan/url \\\
  -H "Content-Type: application/json" \\\
  -H "X-API-Key: pg_live_your_key" \\\
  -d '{"url": "https://example.com/reset-password"}'`;

export default function ApiAccess() {
  const [keys, setKeys] = useState([]);
  const [newKey, setNewKey] = useState(null);
  const [creating, setCreating] = useState(false);
  const [revokingId, setRevokingId] = useState(null);
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetchApiKeys();
      setKeys(Array.isArray(response.data) ? response.data : []);
    } catch {
      setError("API keys could not be loaded. Please retry.");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async () => {
    setCreating(true);
    setError("");
    try {
      const response = await createApiKey("Default key");
      setKeys((current) => [response.data, ...current]);
      setNewKey(response.data);
    } catch {
      setError("The API key could not be created. Check your permissions and try again.");
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (value, id) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      setError("Clipboard access was blocked. Select and copy the key manually.");
    }
  };

  const handleRevoke = async (key) => {
    if (!window.confirm(`Revoke API key "${key.label}"? Applications using it will stop authenticating.`)) return;
    setRevokingId(key.id);
    setError("");
    try {
      await revokeApiKey(key.id);
      setKeys((current) => current.map((item) => item.id === key.id ? { ...item, active: false } : item));
      if (newKey?.id === key.id) setNewKey(null);
    } catch {
      setError("This API key could not be revoked. Please try again.");
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div className="min-h-full bg-black relative">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-96" style={{ background: "radial-gradient(ellipse 50% 100% at 50% 0%, rgba(16,185,129,0.08), transparent 70%)" }} />
      <div className="relative max-w-3xl mx-auto px-8 py-12">
        <div className="flex items-center gap-2.5 mb-1">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 ring-1 ring-emerald-500/30 flex items-center justify-center"><KeyRound className="w-4.5 h-4.5 text-emerald-400" /></div>
          <h1 className="font-display text-2xl font-semibold text-white">API Access</h1>
        </div>
        <p className="text-white/40 text-[14px] mb-8 ml-[42px]">Integrate URL, SMS, and email phishing detection directly into your product.</p>
        {error && <div role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</div>}

        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <p className="text-[13px] font-semibold text-white/60">Your API keys</p>
            <button type="button" onClick={handleCreate} disabled={creating}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 text-black text-[13px] font-semibold px-3.5 py-2 hover:bg-emerald-400 transition-colors disabled:opacity-50">
              <Plus className="w-4 h-4" />{creating ? "Creating…" : "New key"}
            </button>
          </div>
          {newKey && (
            <div className="mb-4 rounded-lg border border-amber-400/30 bg-amber-400/10 p-4">
              <p className="text-sm font-semibold text-amber-200">Copy this key now — it will not be shown again.</p>
              <p className="my-2 break-all font-mono text-sm text-white">{newKey.key}</p>
              <button type="button" onClick={() => handleCopy(newKey.key, `new-${newKey.id}`)} className="inline-flex items-center gap-1.5 rounded-md bg-amber-300 px-3 py-1.5 text-xs font-semibold text-black">
                {copiedId === `new-${newKey.id}` ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}Copy new key
              </button>
            </div>
          )}
          {keys.length === 0 ? <p className="text-[13.5px] text-white/30">No API keys yet. Create one to start integrating.</p> : (
            <div className="space-y-2">
              {keys.map((key) => (
                <div key={key.id} className="flex items-center justify-between gap-3 border border-white/10 bg-white/[0.02] rounded-lg px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-white/80">{key.label} {!key.active && <span className="text-red-300">(revoked)</span>}</p>
                    <p className="text-[12.5px] font-mono text-white/40 truncate">{newKey?.id === key.id ? "Full key displayed above" : key.key}</p>
                  </div>
                  {key.active && <button type="button" onClick={() => handleRevoke(key)} disabled={revokingId === key.id}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md p-2 text-white/40 hover:text-red-300 disabled:opacity-50" aria-label={`Revoke ${key.label}`}>
                    <Trash2 className="h-4 w-4" />{revokingId === key.id ? "Revoking…" : "Revoke"}
                  </button>}
                </div>
              ))}
            </div>
          )}
          <button type="button" onClick={load} className="mt-4 text-xs text-emerald-300 hover:underline">Refresh keys</button>
        </div>

        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6">
          <p className="text-[13px] font-semibold text-white/60 mb-3">Quick start</p>
          <pre className="bg-black border border-white/10 text-emerald-300/90 rounded-lg p-4 text-[12.5px] font-mono overflow-x-auto leading-relaxed">{SNIPPET}</pre>
          <p className="text-[12.5px] text-white/35 mt-3">Endpoints: <code className="font-mono text-white/60 bg-white/5 px-1.5 py-0.5 rounded">POST /api/scan/url</code>, <code className="font-mono text-white/60 bg-white/5 px-1.5 py-0.5 rounded">POST /api/scan/sms</code>, <code className="font-mono text-white/60 bg-white/5 px-1.5 py-0.5 rounded">POST /api/scan/email</code>. Full interactive docs are available at <code className="font-mono text-white/60 bg-white/5 px-1.5 py-0.5 rounded">/docs</code> on your backend deployment.</p>
        </div>
      </div>
    </div>
  );
}
