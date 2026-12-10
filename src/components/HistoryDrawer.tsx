import { useEffect, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import type { HubApiClient } from "../api/client";
import type { EventLogEntry } from "../api/types";

interface Props {
  sessionId: string | null;
  sessionTitle?: string;
  api: HubApiClient;
  onClose: () => void;
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
}

export function HistoryDrawer({ sessionId, sessionTitle, api, onClose }: Props) {
  const [events, setEvents] = useState<EventLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [error, setError] = useState("");

  const load = async () => {
    if (!sessionId) return;
    setLoading(true);
    setError("");
    const t0 = performance.now();
    try {
      const res = await api.getSessionEvents(sessionId);
      setEvents(res.events || []);
      setLatencyMs(Math.round(performance.now() - t0));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (sessionId) {
      void load();
    }
  }, [sessionId]);

  if (!sessionId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      style={{ background: "var(--hc-backdrop)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex h-full w-full max-w-[380px] flex-col"
        style={{
          background: "var(--hc-surface)",
          borderLeft: "1px solid var(--hc-border-strong)",
        }}
      >
        <div
          className="flex items-start justify-between gap-3 px-5 py-4"
          style={{ borderBottom: "1px solid var(--hc-border)" }}
        >
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold" style={{ color: "var(--hc-text)" }}>
              冷历史 · {sessionTitle || sessionId}
            </h3>
            <p className="hc-mono mt-0.5 text-[11px]" style={{ color: "var(--hc-text-3)" }}>
              {sessionId} · Postgres 直读{latencyMs !== null ? ` (${latencyMs}ms)` : ""}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void load()}
              className="hc-icon-btn"
              aria-label="刷新"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                strokeWidth={1.7}
              />
            </button>
            <button type="button" onClick={onClose} className="hc-icon-btn" aria-label="关闭">
              <X className="h-3.5 w-3.5" strokeWidth={1.7} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {error && (
            <div
              className="rounded-lg px-3 py-2 text-xs"
              style={{
                background: "var(--hc-err-soft)",
                border: "1px solid var(--hc-err)",
                color: "var(--hc-err)",
              }}
            >
              {error}
            </div>
          )}

          {!loading && events.length === 0 && !error && (
            <div className="py-16 text-center text-xs" style={{ color: "var(--hc-text-3)" }}>
              暂无已上报的离线事件记录
            </div>
          )}

          <div className="divide-y" style={{ borderColor: "var(--hc-border)" }}>
            {events.map((ev) => (
              <div
                key={ev.seq}
                className="py-3 first:pt-0"
                style={{ borderColor: "var(--hc-border)" }}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="hc-mono text-[11px]" style={{ color: "var(--hc-text-3)" }}>
                      {fmtTime(ev.createdAt)}
                    </span>
                    <span className="hc-mono font-medium" style={{ color: "var(--hc-text)" }}>
                      {ev.type}
                    </span>
                  </div>
                  <span className="hc-mono text-[11px]" style={{ color: "var(--hc-text-3)" }}>
                    #{ev.seq}
                  </span>
                </div>
                <pre
                  className="hc-mono mt-2 overflow-x-auto rounded-md p-2.5 text-[11px]"
                  style={{
                    background: "var(--hc-code-bg)",
                    border: "1px solid var(--hc-border)",
                    color: "var(--hc-code-fg)",
                  }}
                >
                  {JSON.stringify(ev.payload, null, 2)}
                </pre>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
