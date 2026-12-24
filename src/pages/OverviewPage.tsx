import {
  Activity,
  Box,
  Camera,
  ChevronRight,
  Clock,
  ExternalLink,
  GitFork,
  Play,
  Plus,
} from "lucide-react";
import type { HubApiClient } from "../api/client";
import type { OpsOverviewResponse, SessionSummary, TelemetryLayer } from "../api/types";

interface Props {
  overview: OpsOverviewResponse;
  api: HubApiClient;
  busyId: string | null;
  onLaunch: () => void;
  onNavigateSandboxes: () => void;
  onNavigateTelemetry: (layer: TelemetryLayer) => void;
  onSnapshot: (session: SessionSummary) => void;
  onResume: (session: SessionSummary) => void;
  onOpenHistory: (session: SessionSummary) => void;
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "刚刚活跃";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `空闲 ${mins} 分钟`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `空闲 ${hrs} 小时`;
  return `${Math.floor(hrs / 24)} 天前`;
}

function formatClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
}

function fmtMiB(bytes: number): string {
  const mib = bytes / (1024 * 1024);
  if (mib >= 1024) return `${(mib / 1024).toFixed(1)}G`;
  return `${mib.toFixed(0)}M`;
}

function fmtUsd(v: number): string {
  if (v <= 0) return "$0.00";
  if (v < 0.01) return `$${v.toFixed(5)}`;
  return `$${v.toFixed(3)}`;
}

export function OverviewPage({
  overview,
  api,
  busyId,
  onLaunch,
  onNavigateSandboxes,
  onNavigateTelemetry,
  onSnapshot,
  onResume,
  onOpenHistory,
}: Props) {
  const {
    metrics,
    agentGateway,
    config,
    sessions,
    warmPool,
    observability,
    recentActivity = [],
  } = overview;

  const slo = observability?.slo;
  const podBySession = observability?.podResourcesBySession || {};

  const runningSessions = sessions.filter((s) => s.status === "running");
  const pausedSessions = sessions.filter((s) => s.status === "paused");
  const activeSessions = sessions.filter((s) => s.status !== "terminated");
  const quotaMax = Math.max(1, config.maxSandboxesPerTenant);
  const quotaPct = Math.min(100, Math.round((runningSessions.length / quotaMax) * 100));

  const callableModels = (agentGateway?.models || []).filter((m) => !m.id.includes("*"));
  const totalDecisions =
    metrics.scheduleReusedTotal +
    metrics.scheduleIdempotencyHitsTotal +
    metrics.scheduleBusyForkedTotal +
    metrics.scheduleDedicatedTotal +
    metrics.claimsTotal;
  const reuseHits = metrics.scheduleReusedTotal + metrics.scheduleIdempotencyHitsTotal;
  const reuseRateLabel =
    totalDecisions > 0 ? `${Math.round((reuseHits / Math.max(1, reuseHits + metrics.claimsTotal)) * 100)}%` : "—";

  const poolReady = warmPool?.ready ?? 0;
  const poolDesired = warmPool?.desired ?? 0;
  const poolLeds = Math.min(6, Math.max(0, poolDesired));

  const claimDisplayMs =
    slo?.claimP95Ms != null
      ? slo.claimP95Ms
      : metrics.claimsTotal > 0
        ? metrics.avgClaimMs
        : null;
  const claimLabel = slo?.claimP95Ms != null ? "暖池认领延迟 P95" : "暖池认领延迟";

  const totalTokens =
    (slo?.totalInputTokens ?? 0) +
    (slo?.totalCacheReadTokens ?? 0) +
    (slo?.totalOutputTokens ?? 0);

  return (
    <div className="space-y-4">
      {/* Strictly 3 Focused Core KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
        {/* Card 1: Sandboxes + WS Tunnels + Abnormal Containers */}
        <div className="hc-card flex flex-col gap-2 px-[18px] py-4">
          <div
            className="flex items-center justify-between text-xs font-medium"
            style={{ color: "var(--hc-text-2)" }}
          >
            <span>运行中沙箱</span>
            <Box className="h-3.5 w-3.5" strokeWidth={1.7} style={{ color: "var(--hc-text-3)" }} />
          </div>
          <div className="hc-mono flex items-baseline gap-1.5 text-[26px] font-semibold leading-tight tracking-tight">
            <span>{runningSessions.length}</span>
            <span className="text-xs font-normal" style={{ color: "var(--hc-text-3)" }}>
              / {quotaMax} 配额
            </span>
          </div>
          <div className="h-[3px] overflow-hidden rounded-full" style={{ background: "var(--hc-bar-track)" }}>
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${quotaPct}%`, background: "var(--hc-bar-fill)" }}
            />
          </div>
          <div
            className="flex items-center justify-between pt-0.5 text-[11.5px]"
            style={{ color: "var(--hc-text-3)" }}
          >
            <span>
              {pausedSessions.length} 休眠 · WS 隧道 {slo?.wsActive ?? 0}
            </span>
            <span
              style={{
                color: (slo?.abnormalContainers ?? 0) > 0 ? "var(--hc-err)" : "var(--hc-text-3)",
              }}
            >
              异常容器 {slo?.abnormalContainers ?? 0}
            </span>
          </div>
        </div>

        {/* Card 2: OpenKruise Claim P95 + WarmPool LEDs */}
        <div
          className="hc-card flex cursor-pointer flex-col gap-2 px-[18px] py-4 transition hover:border-[var(--hc-border-strong)]"
          onClick={() => onNavigateTelemetry("l1")}
          title="点击查看 L1 沙箱与 SLO 趋势"
        >
          <div
            className="flex items-center justify-between text-xs font-medium"
            style={{ color: "var(--hc-text-2)" }}
          >
            <span>{claimLabel}</span>
            {warmPool ? (
              <span
                className="inline-flex items-center gap-1"
                title={`WarmPool ${warmPool.template}: ${poolReady}/${poolDesired} 就绪`}
              >
                {Array.from({ length: poolLeds }).map((_, idx) => (
                  <span
                    key={idx}
                    className="inline-block h-1 w-2.5 rounded-[2px]"
                    style={{
                      background: idx < poolReady ? "var(--hc-ok)" : "var(--hc-border-strong)",
                      opacity: idx < poolReady ? 0.88 : 1,
                    }}
                  />
                ))}
              </span>
            ) : (
              <span className="hc-mono text-[11px]" style={{ color: "var(--hc-text-3)" }}>
                {config.e2bDefaultTemplate || "dsh-base"}
              </span>
            )}
          </div>
          <div className="hc-mono flex items-baseline gap-1.5 text-[26px] font-semibold leading-tight tracking-tight">
            <span>{claimDisplayMs !== null ? claimDisplayMs : "—"}</span>
            {claimDisplayMs !== null && (
              <span className="text-xs font-normal" style={{ color: "var(--hc-text-3)" }}>
                ms
              </span>
            )}
          </div>
          <div className="h-[3px] overflow-hidden rounded-full" style={{ background: "var(--hc-bar-track)" }}>
            <div
              className="h-full rounded-full transition-all"
              style={{
                width:
                  warmPool && poolDesired > 0
                    ? `${Math.min(100, Math.round((poolReady / poolDesired) * 100))}%`
                    : "0%",
                background: "var(--hc-bar-fill)",
                opacity: 0.65,
              }}
            />
          </div>
          <div
            className="flex items-center justify-between pt-0.5 text-[11.5px]"
            style={{ color: "var(--hc-text-3)" }}
          >
            <span>
              {warmPool ? `暖池 ${poolReady}/${poolDesired} 就绪` : `累计认领 ${metrics.claimsTotal} 次`}
            </span>
            <span>
              复用率 {reuseRateLabel} ({config.defaultSchedulingPolicy})
            </span>
          </div>
        </div>

        {/* Card 3: Standalone Bifrost AI & MCP Gateway Models + TTFT P95 + Cost */}
        <div
          className="hc-card flex cursor-pointer flex-col gap-2 px-[18px] py-4 transition hover:border-[var(--hc-border-strong)]"
          onClick={() => onNavigateTelemetry("l3")}
          title="点击查看 L3 Bifrost GenAI & MCP 延迟与成本趋势"
        >
          <div
            className="flex items-center justify-between text-xs font-medium"
            style={{ color: "var(--hc-text-2)" }}
          >
            <span>Bifrost 网关与成本</span>
            <span className="inline-flex items-center gap-1.5 text-[11.5px]" style={{ color: "var(--hc-text)" }}>
              <span className={`hc-sdot ${agentGateway?.healthy ? "hc-sdot-ok" : "hc-sdot-err"}`} />
              <span>{agentGateway?.healthy ? "正常" : "异常"}</span>
            </span>
          </div>
          <div className="hc-mono flex items-baseline gap-1.5 text-[26px] font-semibold leading-tight tracking-tight">
            <span>{callableModels.length}</span>
            <span className="text-xs font-normal" style={{ color: "var(--hc-text-3)" }}>
              个网关模型
            </span>
          </div>
          <div className="h-[3px] overflow-hidden rounded-full" style={{ background: "var(--hc-bar-track)" }}>
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: agentGateway?.healthy ? "100%" : "15%",
                background: agentGateway?.healthy ? "var(--hc-ok)" : "var(--hc-err)",
                opacity: 0.72,
              }}
            />
          </div>
          <div
            className="flex items-center justify-between pt-0.5 text-[11.5px]"
            style={{ color: "var(--hc-text-3)" }}
          >
            <span className="hc-mono">
              TTFT P95 {slo?.ttftP95Sec != null ? `${slo.ttftP95Sec}s` : "—"}
            </span>
            <span className="hc-mono">
              {totalTokens > 0 ? `${(totalTokens / 1000).toFixed(1)}k tok · ` : ""}
              {fmtUsd(slo?.totalCostUsd ?? 0)}
            </span>
          </div>
        </div>
      </div>

      {/* Main 2-column Operational Area */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Active Sandboxes */}
        <div className="hc-card flex flex-col gap-3 px-[18px] py-4 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--hc-text)" }}>
                活跃沙箱
              </h2>
              <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--hc-text-3)" }}>
                运行中与可唤醒的工作区实例（附实时容器资源）
              </p>
            </div>
            <button type="button" className="hc-btn hc-btn-ghost" onClick={onNavigateSandboxes}>
              <span>全部实例</span>
              <ChevronRight className="h-3 w-3" strokeWidth={1.8} />
            </button>
          </div>

          {activeSessions.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center rounded-lg border border-dashed py-10 text-center"
              style={{ borderColor: "var(--hc-border-strong)" }}
            >
              <p className="text-xs" style={{ color: "var(--hc-text-3)" }}>
                当前没有活跃或休眠中的云端沙箱
              </p>
              <button type="button" className="hc-btn hc-btn-primary hc-btn-sm mt-3" onClick={onLaunch}>
                <Plus className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>启动第一个沙箱</span>
              </button>
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: "var(--hc-border)" }}>
              {activeSessions.slice(0, 6).map((s, idx) => {
                const acting = busyId === s.sessionId;
                const isRunning = s.status === "running";
                const isPaused = s.status === "paused";
                const res = podBySession[s.sessionId];
                return (
                  <div
                    key={s.sessionId}
                    className={`flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0.5 last:pb-0.5 ${
                      idx === 0 ? "hc-flip-tip" : ""
                    }`}
                    style={{ borderColor: "var(--hc-border)" }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`hc-sdot ${
                            isRunning ? "hc-sdot-ok" : isPaused ? "hc-sdot-warn" : "hc-sdot-muted"
                          }`}
                        />
                        <span className="truncate text-[13px] font-semibold" style={{ color: "var(--hc-text)" }}>
                          {s.title}
                        </span>
                        {s.parentSandboxId ? (
                          <span className="hc-tag">
                            <GitFork className="h-3 w-3" strokeWidth={1.8} />
                            <span>自动分叉</span>
                          </span>
                        ) : s.schedulingPolicy ? (
                          <span className="hc-tag hc-mono">{s.schedulingPolicy}</span>
                        ) : null}
                      </div>
                      <div
                        className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px]"
                        style={{ color: "var(--hc-text-3)" }}
                      >
                        <span className="hc-mono">{s.sessionId}</span>
                        <span>·</span>
                        <span>{isPaused ? "工作区已归档至 S3" : formatRelativeTime(s.lastActiveAt)}</span>
                        {isRunning && res && (
                          <>
                            <span>·</span>
                            <span className="hc-mono" style={{ color: "var(--hc-text-2)" }}>
                              {res.cpuMillicores.toFixed(0)}m / {fmtMiB(res.memoryBytes)}
                              {res.memoryLimitBytes ? ` (${Math.round((res.memoryRatio ?? 0) * 100)}%)` : ""}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Unified 28px Segmented Action Group */}
                    <div className="hc-act-group shrink-0">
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
                            data-tip="立即快照"
                            onClick={() => onSnapshot(s)}
                          >
                            <Camera className="h-3.5 w-3.5" strokeWidth={1.7} />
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
                      <button
                        type="button"
                        className="hc-act-btn icon-only"
                        data-tip={isPaused ? "冷历史 (不唤醒)" : "冷历史"}
                        onClick={() => onOpenHistory(s)}
                      >
                        <Clock className="h-3.5 w-3.5" strokeWidth={1.7} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Scheduling Activity Feed */}
        <div className="hc-card flex flex-col gap-3 px-[18px] py-4 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--hc-text)" }}>
                最近调度动态
              </h2>
              <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--hc-text-3)" }}>
                双轨调度、快照归档与网关同步记录
              </p>
            </div>
            <button
              type="button"
              className="hc-btn hc-btn-ghost"
              onClick={() => onNavigateTelemetry("l1")}
            >
              <Activity className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span>可观测性</span>
            </button>
          </div>

          {recentActivity.length === 0 ? (
            <div className="py-10 text-center text-xs" style={{ color: "var(--hc-text-3)" }}>
              暂无近期控制面事件，启动沙箱或触发快照后将实时显示于此
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: "var(--hc-border)" }}>
              {recentActivity.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="grid grid-cols-[44px_minmax(0,1fr)_auto] items-baseline gap-2.5 py-2.5 text-xs first:pt-0.5 last:pb-0.5"
                  style={{ borderColor: "var(--hc-border)" }}
                >
                  <span className="hc-mono text-[11px]" style={{ color: "var(--hc-text-3)" }}>
                    {formatClock(item.at)}
                  </span>
                  <span className="truncate" style={{ color: "var(--hc-text)" }} title={item.summary}>
                    {item.summary}
                  </span>
                  <span className="hc-mono text-[11px]" style={{ color: "var(--hc-text-2)" }}>
                    {item.metric || "—"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
