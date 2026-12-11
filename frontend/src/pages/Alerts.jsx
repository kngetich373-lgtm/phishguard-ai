import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, Radio, Check } from "lucide-react";
import { fetchAlerts, markAlertRead } from "../api/client";
import { Card, VerdictBadge } from "../components/ui";

export default function Alerts() {
  const [alerts, setAlerts] = useState([]);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const wsRef = useRef(null);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetchAlerts();
      setAlerts(Array.isArray(response.data) ? response.data : []);
    } catch {
      setError("Alerts could not be loaded. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAlerts();
    const protocol = window.location.protocol === "https:" ? "wss" : "ws";
    const token = localStorage.getItem("pg_token");
    const host = import.meta.env.DEV ? `${window.location.hostname}:8000` : window.location.host;
    const wsUrl = `${protocol}://${host}/api/alerts/ws?token=${encodeURIComponent(token || "")}`;
    let ws;
    try {
      ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      ws.onopen = () => setConnected(true);
      ws.onclose = () => setConnected(false);
      ws.onerror = () => setConnected(false);
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === "alert") {
            setAlerts((previous) => [
              { id: data.id || `live-${data.created_at}-${data.title}`, title: data.title, message: data.message, severity: data.severity, created_at: data.created_at, read: false },
              ...previous,
            ]);
          }
        } catch {
          // Ignore malformed socket messages; the persisted alert list remains authoritative.
        }
      };
    } catch {
      setConnected(false);
    }
    return () => {
      if (ws) ws.close();
      wsRef.current = null;
    };
  }, [loadAlerts]);

  const handleMarkRead = async (alert) => {
    if (alert.read || !alert.id || String(alert.id).startsWith("live-")) return;
    setUpdatingId(alert.id);
    try {
      const response = await markAlertRead(alert.id);
      setAlerts((previous) => previous.map((item) => item.id === alert.id ? response.data : item));
    } catch {
      setError("Could not mark this alert as read. Please try again.");
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-8 py-12">
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2.5">
          <Bell className="w-6 h-6 text-brand" />
          <h1 className="font-display text-2xl font-semibold">Real-Time Alerts</h1>
        </div>
        <div className={`flex items-center gap-1.5 text-[12px] font-medium ${connected ? "text-signal" : "text-ink/35"}`}>
          <Radio className="w-3.5 h-3.5" />{connected ? "Live" : "Live connection unavailable"}
        </div>
      </div>
      <p className="text-ink/50 text-[14px] mb-8">Suspicious and malicious scans across your account appear here instantly.</p>

      {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      {loading ? (
        <Card className="p-10 text-center"><p className="text-ink/50 text-sm">Loading alerts…</p></Card>
      ) : alerts.length === 0 ? (
        <Card className="p-10 text-center"><p className="text-ink/50 text-[14px]">No alerts yet. Run a scan from URL Scanner, SMS Analyzer, or Email Scanner to see it here.</p></Card>
      ) : (
        <div className="space-y-3">
          {alerts.map((alert) => (
            <Card key={alert.id} className="p-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <VerdictBadge verdict={alert.severity} />
                  <span className="text-[11.5px] text-ink/40">{alert.created_at ? new Date(alert.created_at).toLocaleString() : "Just now"}</span>
                  {!alert.read && <span className="text-[11px] font-medium text-forest">Unread</span>}
                </div>
                <p className="text-[13.5px] font-medium text-ink">{alert.title}</p>
                <p className="text-[13px] text-ink/55 mt-0.5">{alert.message}</p>
              </div>
              {!alert.read && alert.id && !String(alert.id).startsWith("live-") && (
                <button type="button" onClick={() => handleMarkRead(alert)} disabled={updatingId === alert.id}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink/70 hover:bg-surface disabled:opacity-50"
                  aria-label="Mark alert as read">
                  <Check className="h-3.5 w-3.5" />{updatingId === alert.id ? "Saving…" : "Mark read"}
                </button>
              )}
            </Card>
          ))}
        </div>
      )}
      {!loading && <button type="button" onClick={loadAlerts} className="mt-5 text-sm font-medium text-forest hover:underline">Refresh alerts</button>}
    </div>
  );
}
