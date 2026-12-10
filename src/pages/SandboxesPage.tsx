import { useState } from "react";
import {
  Camera,
  Clock,
  ExternalLink,
  GitFork,
  Pause,
  Play,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type { HubApiClient } from "../api/client";
import type { PodResourceMetric, SessionSummary } from "../api/types";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { StatusBadge } from "../components/StatusBadge";

interface Props {
  sessions: SessionSummary[];
  podResourcesBySession: Record<string, PodResourceMetric>;
  api: HubApiClient;
  busyId: string | null;
  onLaunch: () => void;
  onSnapshot: (session: SessionSummary) => void;
  onPause: (session: SessionSummary) => void;
  onResume: (session: SessionSummary) => void;
  onDelete: (session: SessionSummary) => Promise<void>;
  onOpenHistory: (session: SessionSummary) => void;
}

function formatAgo(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "刚刚";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} 分钟前`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} 小时前`;
  return new Date(iso).toLocaleDateString();
}

function fmtMiB(bytes: number): string {
  const mib = bytes / (1024 * 1024);
  if (mib >= 1024) return `${(mib / 1024).toFixed(2)} GiB`;
  return `${mib.toFixed(0)} MiB`;
}

export function SandboxesPage({
  sessions,
  podResourcesBySession,
  api,
  busyId,
  onLaunch,
  onSnapshot,
  onPause,
  onResume,
  onDelete,
  onOpenHistory,
}: Props) {
  const [filter, setFilter] = useState<"all" | "running" | "paused" | "terminated">("all");
  const [query, setQuery] = useState("");
  const [pendingDelete, setPendingDelete] = useState<SessionSummary | null>(null);

  const runningCount = sessions.filter((s) => s.status === "running").length;
  const pausedCount = sessions.filter((s) => s.status === "paused").length;
  const terminatedCount = sessions.filter((s) => s.status === "terminated").length;

  const q = query.trim().toLowerCase();
  const visible = sessions.filter((s) => {
    const okStatus =
      filter === "all" ||
      (filter === "running" && (s.status === "running" || s.status === "waking" || s.status === "provisioning")) ||
      (filter === "paused" && s.status === "paused") ||
      (filter === "terminated" && (s.status === "terminated" || s.status === "error"));
    if (!okStatus) return false;
    if (!q) return true;
    return (
      s.title.toLowerCase().includes(q) ||
      s.sessionId.toLowerCase().includes(q) ||
      s.workspaceId.toLowerCase().includes(q)
    );
  });

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    await onDelete(target);
    setPendingDelete(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="hc-seg">
          {(
            [
              ["all", `全部 (${sessions.length})`],
              ["running", `运行中 (${runningCount})`],
              ["paused", `休眠中 (${pausedCount})`],
              ["terminated", `已销毁 (${terminatedCount})`],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`hc-seg-btn ${filter === k ? "active" : ""}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-56">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            strokeWidth={1.7}
            style={{ color: "var(--hc-text-3)" }}
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索名称或 Session..."
            className="hc-input"
            style={{ paddingLeft: "30px", height: "30px" }}
          />
        </div>
      </div>

      <div className="hc-card overflow-hidden">
        {visible.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <p className="text-xs" style={{ color: "var(--hc-text-3)" }}>
              暂无符合条件的沙箱实例
            </p>
            {sessions.length === 0 && (
              <button type="button" className="hc-btn hc-btn-primary hc-btn-sm mt-3" onClick={onLaunch}>
                <Plus className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>启动沙箱</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="hc-table">
              <thead>
                <tr>
                  <th>实例</th>
                  <th>状态</th>
                  <th>实时资源</th>
                  <th>调度策略</th>
                  <th>最近活跃</th>
                  <th style={{ textAlign: "right" }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((s, idx) => {
                  const acting = busyId === s.sessionId;
                  const isRunning = s.status === "running";
                  const isPaused = s.status === "paused";
                  const isTerminated = s.status === "terminated";
                  const res = podResourcesBySession[s.sessionId];
                  const memPct =
                    res && res.memoryRatio != null
                      ? Math.min(100, Math.round(res.memoryRatio * 100))
                      : null;
                  const memBarColor =
                    memPct != null && memPct >= 88
                      ? "var(--hc-err)"
                      : memPct != null && memPct >= 72
                        ? "var(--hc-warn)"
                        : "var(--hc-bar-fill)";

                  return (
                    <tr key={s.sessionId} className={idx === 0 ? "hc-flip-tip" : ""}>
                      <td>
                        <div className="flex items-center gap-2">
                          <span
                            className="font-semibold"
                            style={{
                              color: isTerminated ? "var(--hc-text-2)" : "var(--hc-text)",
                              fontWeight: isTerminated ? 500 : 600,
                            }}
                          >
                            {s.title}
                          </span>
                          {s.parentSandboxId && (
                            <span className="hc-tag" title={`Forked from ${s.parentSandboxId}`}>
                              <GitFork className="h-3 w-3" strokeWidth={1.8} />
                              <span>分叉</span>
                            </span>
                          )}
                        </div>
                        <div className="hc-mono mt-0.5 text-[11px]" style={{ color: "var(--hc-text-3)" }}>
                          {s.sessionId}
                          {res?.pod ? ` · ${res.pod}` : ""}
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={s.status} />
                      </td>
                      <td>
                        {isRunning && res ? (
                          <div className="flex min-w-[140px] flex-col gap-1">
                            <div className="hc-mono flex items-center gap-1.5 text-[11.5px]" style={{ color: "var(--hc-text)" }}>
                              <span>{res.cpuMillicores.toFixed(0)}m</span>
                              <span style={{ color: "var(--hc-text-3)" }}>·</span>
                              <span>{fmtMiB(res.memoryBytes)}</span>
                              {res.restarts > 0 && (
                                <span
                                  className="hc-tag hc-mono"
                                  style={{ color: "var(--hc-warn)", borderColor: "var(--hc-warn)" }}
                                >
                                  重启 {res.restarts}
                                </span>
                              )}
                            </div>
                            {memPct !== null && (
                              <div className="flex items-center gap-2">
                                <div
                                  className="h-1 w-24 overflow-hidden rounded-full"
                                  style={{ background: "var(--hc-bar-track)" }}
                                >
                                  <div
                                    className="h-full rounded-full"
                                    style={{ width: `${memPct}%`, background: memBarColor }}
                                  />
                                </div>
                                <span className="hc-mono text-[10.5px]" style={{ color: "var(--hc-text-3)" }}>
                                  {memPct}%
                                </span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="hc-mono text-[11.5px]" style={{ color: "var(--hc-text-3)" }}>
                            {isRunning ? "采集同步中" : "已释放"}
                          </span>
                        )}
                      </td>
                      <td>
                        <span className="hc-tag hc-mono">{s.schedulingPolicy || "busy_fork"}</span>
                      </td>
                      <td style={{ color: isTerminated ? "var(--hc-text-3)" : "var(--hc-text-2)" }}>
                        {formatAgo(s.lastActiveAt)}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <div className="hc-act-group">
                          {isRunning && (
                            <>
                              <a
                                href={api.buildDirectDshUrl(s.sessionId)}
                                target="_blank"
                                rel="noreferrer"
                                className="hc-act-btn primary-act"
                              >
                                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.7} />
                                <span>进入 DSH</span>
                              </a>
                              <button
                                type="button"
                                disabled={acting}
                                className="hc-act-btn icon-only"
                                data-tip="触发快照"
                                onClick={() => onSnapshot(s)}
                              >
                                <Camera className="h-3.5 w-3.5" strokeWidth={1.7} />
                              </button>
                              <button
                                type="button"
                                disabled={acting}
                                className="hc-act-btn icon-only"
                                data-tip="休眠释放"
                                onClick={() => onPause(s)}
                              >
                                <Pause className="h-3.5 w-3.5" strokeWidth={1.7} />
                              </button>
                            </>
                          )}
                          {isPaused && (
                            <button
                              type="button"
                              disabled={acting}
                              className="hc-act-btn primary-act"
                              onClick={() => onResume(s)}
                            >
                              <Play className="h-3.5 w-3.5" strokeWidth={1.7} />
                              <span>唤醒</span>
                            </button>
                          )}
                          {isTerminated ? (
                            <button
                              type="button"
                              className="hc-act-btn"
                              onClick={() => onOpenHistory(s)}
                            >
                              <Clock className="h-3.5 w-3.5" strokeWidth={1.7} />
                              <span>查看历史</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="hc-act-btn icon-only"
                              data-tip="冷历史"
                              onClick={() => onOpenHistory(s)}
                            >
                              <Clock className="h-3.5 w-3.5" strokeWidth={1.7} />
                            </button>
                          )}
                          {!isTerminated && (
                            <button
                              type="button"
                              disabled={acting}
                              className="hc-act-btn icon-only danger"
                              data-tip="销毁"
                              onClick={() => setPendingDelete(s)}
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.7} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="确认销毁该云端沙箱？"
        description={
          pendingDelete
            ? `销毁「${pendingDelete.title}」(${pendingDelete.sessionId}) 将立即释放对应 Pod。如需保留未保存代码，请先触发一次 S3 快照。`
            : ""
        }
        confirmLabel="确认销毁"
        busy={Boolean(pendingDelete && busyId === pendingDelete.sessionId)}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
