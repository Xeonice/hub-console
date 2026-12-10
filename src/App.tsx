import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  Bell,
  Box,
  Cpu,
  Database,
  LayoutDashboard,
  Moon,
  Plus,
  RefreshCw,
  Sun,
} from "lucide-react";
import {
  HubApiClient,
  loadConnectionConfig,
  saveConnectionConfig,
  type ConnectionConfig,
} from "./api/client";
import type {
  CreateSessionRequest,
  OpsOverviewResponse,
  SessionSummary,
  TelemetryLayer,
} from "./api/types";
import { AlertDrawer } from "./components/AlertDrawer";
import { HistoryDrawer } from "./components/HistoryDrawer";
import { LaunchSandboxModal } from "./components/LaunchSandboxModal";
import { ModelsPage } from "./pages/ModelsPage";
import { OverviewPage } from "./pages/OverviewPage";
import { SandboxesPage } from "./pages/SandboxesPage";
import { StorageAccessPage } from "./pages/StorageAccessPage";
import { TelemetryPage } from "./pages/TelemetryPage";

type TabKey = "overview" | "sandboxes" | "telemetry" | "models" | "storage";
type ThemeMode = "dark" | "light";

const LS_THEME = "hub_console_theme";

function loadInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  const saved = window.localStorage.getItem(LS_THEME);
  return saved === "light" ? "light" : "dark";
}

function formatRss(bytes?: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => loadInitialTheme());
  const [conn, setConn] = useState<ConnectionConfig>(() => loadConnectionConfig());
  const api = useMemo(() => new HubApiClient(conn), [conn]);

  const [tab, setTab] = useState<TabKey>("overview");
  const [telemetryLayer, setTelemetryLayer] = useState<TelemetryLayer>("l1");
  const [overview, setOverview] = useState<OpsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [launchOpen, setLaunchOpen] = useState(false);
  const [launchWorkspaceId, setLaunchWorkspaceId] = useState<string | undefined>(undefined);
  const [historySession, setHistorySession] = useState<SessionSummary | null>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    window.localStorage.setItem(LS_THEME, theme);
  }, [theme]);

  const showToast = useCallback((text: string, isError = false) => {
    setToast({ text, isError });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getOverview();
      setOverview(data);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 12_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const runSessionAction = useCallback(
    async (session: SessionSummary, label: string, fn: () => Promise<unknown>) => {
      setBusyId(session.sessionId);
      try {
        await fn();
        showToast(`${label}成功`);
        await refresh();
      } catch (err) {
        showToast(`${label}失败：${err instanceof Error ? err.message : String(err)}`, true);
      } finally {
        setBusyId(null);
      }
    },
    [refresh, showToast],
  );

  const handleLaunchSubmit = async (req: CreateSessionRequest, idemKey: string) => {
    const res = await api.createSession(req, idemKey);
    const decisionText: Record<string, string> = {
      claimed_fresh: "已从暖池认领新沙箱",
      reused_idle: "已复用空闲工作区沙箱",
      woke_paused: "已唤醒休眠沙箱",
      busy_forked: `原沙箱忙碌，已自动分叉新实例 (${res.sandboxId})`,
      idempotency_hit: "幂等命中已有沙箱",
    };
    showToast(`${decisionText[res.schedulingDecision] || res.schedulingDecision} · ${res.sessionId}`);
    await refresh();
  };

  const navigateToTelemetry = useCallback((layer: TelemetryLayer) => {
    setTelemetryLayer(layer);
    setTab("telemetry");
  }, []);

  const activeCount = overview
    ? overview.sessions.filter((s) => s.status !== "terminated").length
    : undefined;
  const callableModelCount = overview
    ? (overview.agentGateway?.models || []).filter((m) => !m.id.includes("*")).length
    : undefined;
  const snapshotCount = overview ? overview.workspaces.length : undefined;

  const obs = overview?.observability;
  const alertsFiring = obs?.alerts?.firing ?? 0;
  const targetsUp = obs?.targets?.up ?? 0;
  const targetsTotal = obs?.targets?.total ?? 0;

  const navItems: Array<{
    key: TabKey;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number | string;
  }> = [
    { key: "overview", label: "总览", icon: LayoutDashboard },
    { key: "sandboxes", label: "沙箱实例", icon: Box, count: activeCount },
    {
      key: "telemetry",
      label: "可观测性",
      icon: Activity,
      count: obs?.available ? `${targetsUp}/${targetsTotal}` : undefined,
    },
    { key: "models", label: "模型网关", icon: Cpu, count: callableModelCount },
    { key: "storage", label: "存储与接入", icon: Database, count: snapshotCount },
  ];

  const rssLabel = formatRss(overview?.processRssBytes);
  const extLinks = [
    { label: "Grafana 监控", href: overview?.config.grafanaUrl },
    { label: "Headlamp K8s", href: overview?.config.headlampUrl },
    { label: "Gateway 后台", href: overview?.config.agentGatewayUiUrl },
  ].filter((x): x is { label: string; href: string } => Boolean(x.href));

  return (
    <div className="flex min-h-screen" style={{ background: "var(--hc-bg)", color: "var(--hc-text)" }}>
      {/* Left Sidebar Rail */}
      <aside
        className="hidden w-[216px] shrink-0 flex-col px-3 py-4 md:flex"
        style={{
          background: "var(--hc-surface)",
          borderRight: "1px solid var(--hc-border)",
        }}
      >
        <div className="flex items-center gap-2.5 px-1.5">
          <div
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
            style={{ background: "var(--hc-logo-bg)", color: "var(--hc-logo-fg)" }}
            aria-hidden="true"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 2.5 3.5 7.2v9.6L12 21.5l8.5-4.7V7.2L12 2.5Z" />
              <path d="M12 12 20.5 7.2" />
              <path d="M12 12v9.5" />
              <path d="M12 12 3.5 7.2" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold tracking-tight leading-tight">
              Hub Console
            </div>
            <div className="hc-mono mt-0.5 text-[10.5px]" style={{ color: "var(--hc-text-3)" }}>
              {overview ? `${overview.runtime} · v${overview.version}` : "rust-axum"}
            </div>
          </div>
        </div>

        <nav className="mt-5 flex flex-col gap-0.5" aria-label="主导航">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[12.5px] transition"
                style={{
                  background: active ? "var(--hc-nav-active-bg)" : "transparent",
                  color: active ? "var(--hc-nav-active-fg)" : "var(--hc-text-2)",
                  fontWeight: active ? 600 : 500,
                }}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className="h-[15px] w-[15px]"
                    strokeWidth={1.65}
                    style={{ color: active ? "var(--hc-text)" : "var(--hc-text-3)" }}
                  />
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span className="hc-mono text-[11px]" style={{ color: "var(--hc-text-3)" }}>
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto flex flex-col gap-3 pt-4">
          {extLinks.length > 0 && (
            <div className="pt-3" style={{ borderTop: "1px solid var(--hc-border)" }}>
              <div className="px-2.5 pb-1 text-[10.5px] font-medium" style={{ color: "var(--hc-text-3)" }}>
                运维工具
              </div>
              <div className="flex flex-col gap-0.5">
                {extLinks.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs no-underline transition hover:opacity-100"
                    style={{ color: "var(--hc-text-2)" }}
                  >
                    <span>{link.label}</span>
                    <ArrowUpRight className="h-3 w-3" strokeWidth={1.8} style={{ color: "var(--hc-text-3)" }} />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Theme Switcher (Graphite Dark / Crisp Light) */}
          <div className="hc-seg grid w-full grid-cols-2">
            <button
              type="button"
              onClick={() => setTheme("dark")}
              className={`hc-seg-btn ${theme === "dark" ? "active" : ""}`}
            >
              <Moon className="h-3 w-3" strokeWidth={1.8} />
              <span>深色</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme("light")}
              className={`hc-seg-btn ${theme === "light" ? "active" : ""}`}
            >
              <Sun className="h-3 w-3" strokeWidth={1.8} />
              <span>浅色</span>
            </button>
          </div>

          <div
            className="flex items-center justify-between rounded-lg px-2.5 py-2 text-[11.5px]"
            style={{
              background: "var(--hc-surface-2)",
              border: "1px solid var(--hc-border)",
            }}
          >
            <span className="hc-mono truncate" style={{ color: "var(--hc-text-2)" }}>
              {overview?.tenantId || "tenant-dev"}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px]">
              <span className={`hc-sdot ${error ? "hc-sdot-err" : "hc-sdot-ok"}`} />
              <span>{error ? "断连" : "在线"}</span>
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 px-6 py-3.5"
          style={{
            background: "var(--hc-surface)",
            borderBottom: "1px solid var(--hc-border)",
          }}
        >
          <div className="flex items-center gap-3">
            <h1 className="text-[15px] font-semibold tracking-tight">
              {navItems.find((n) => n.key === tab)?.label}
            </h1>
            {/* Mobile quick tab bar */}
            <div className="flex items-center gap-1 md:hidden">
              {navItems.map((n) => (
                <button
                  key={n.key}
                  type="button"
                  onClick={() => setTab(n.key)}
                  className="hc-btn hc-btn-ghost"
                  style={
                    tab === n.key
                      ? { background: "var(--hc-nav-active-bg)", color: "var(--hc-text)", fontWeight: 600 }
                      : undefined
                  }
                >
                  {n.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Clickable Alert & Scrape Health Pill */}
            <button
              type="button"
              onClick={() => setAlertsOpen(true)}
              className="inline-flex h-[30px] items-center gap-1.5 rounded-[7px] px-2.5 text-[11.5px] transition"
              style={{
                background: alertsFiring > 0 ? "var(--hc-err-soft)" : "var(--hc-surface-2)",
                border: `1px solid ${alertsFiring > 0 ? "var(--hc-err)" : "var(--hc-border)"}`,
                color: alertsFiring > 0 ? "var(--hc-err)" : "var(--hc-text-2)",
                cursor: "pointer",
              }}
              title="查看 16 条告警规则与采集目标健康"
            >
              <Bell className="h-3 w-3" strokeWidth={1.8} />
              <span className="hc-mono">
                {obs?.available
                  ? alertsFiring > 0
                    ? `${alertsFiring} 告警`
                    : `0 告警 · ${targetsUp}/${targetsTotal}`
                  : "告警待连"}
              </span>
            </button>

            <div
              className="hidden h-[30px] items-center gap-1.5 rounded-[7px] px-2.5 text-[11.5px] sm:inline-flex"
              style={{
                background: "var(--hc-surface-2)",
                border: "1px solid var(--hc-border)",
                color: "var(--hc-text-2)",
              }}
            >
              <span className={`hc-sdot ${error ? "hc-sdot-err" : "hc-sdot-ok"}`} />
              <span className="hc-mono">
                Rust Hub{rssLabel ? ` · ${rssLabel}` : overview ? ` · v${overview.version}` : ""}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              className="hc-btn md:hidden"
              aria-label="切换深浅色主题"
            >
              {theme === "dark" ? (
                <Sun className="h-3.5 w-3.5" strokeWidth={1.7} />
              ) : (
                <Moon className="h-3.5 w-3.5" strokeWidth={1.7} />
              )}
            </button>

            <button type="button" onClick={() => void refresh()} className="hc-btn">
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                strokeWidth={1.7}
              />
              <span>刷新</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setLaunchWorkspaceId(undefined);
                setLaunchOpen(true);
              }}
              className="hc-btn hc-btn-primary"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span>启动沙箱</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-5">
          {error && (
            <div
              className="mb-4 flex items-center justify-between gap-3 rounded-lg px-4 py-2.5 text-xs"
              style={{
                background: "var(--hc-err-soft)",
                border: "1px solid var(--hc-err)",
                color: "var(--hc-err)",
              }}
            >
              <span>
                无法连接 Rust Hub ({conn.hubUrl || "same-origin"})：{error}
              </span>
              <button
                type="button"
                className="hc-btn hc-btn-sm"
                onClick={() => setTab("storage")}
              >
                检查连接配置
              </button>
            </div>
          )}

          {overview ? (
            <>
              {tab === "overview" && (
                <OverviewPage
                  overview={overview}
                  api={api}
                  busyId={busyId}
                  onLaunch={() => {
                    setLaunchWorkspaceId(undefined);
                    setLaunchOpen(true);
                  }}
                  onNavigateSandboxes={() => setTab("sandboxes")}
                  onNavigateTelemetry={navigateToTelemetry}
                  onSnapshot={(s) =>
                    void runSessionAction(s, "触发快照", () => api.triggerSnapshot(s.sessionId))
                  }
                  onResume={(s) =>
                    void runSessionAction(s, "唤醒沙箱", () => api.resumeSession(s.sessionId))
                  }
                  onOpenHistory={(s) => setHistorySession(s)}
                />
              )}

              {tab === "sandboxes" && (
                <SandboxesPage
                  sessions={overview.sessions}
                  podResourcesBySession={overview.observability?.podResourcesBySession || {}}
                  api={api}
                  busyId={busyId}
                  onLaunch={() => {
                    setLaunchWorkspaceId(undefined);
                    setLaunchOpen(true);
                  }}
                  onSnapshot={(s) =>
                    void runSessionAction(s, "触发快照", () => api.triggerSnapshot(s.sessionId))
                  }
                  onPause={(s) =>
                    void runSessionAction(s, "休眠沙箱", () => api.pauseSession(s.sessionId))
                  }
                  onResume={(s) =>
                    void runSessionAction(s, "唤醒沙箱", () => api.resumeSession(s.sessionId))
                  }
                  onDelete={(s) =>
                    runSessionAction(s, "销毁沙箱", () => api.deleteSession(s.sessionId))
                  }
                  onOpenHistory={(s) => setHistorySession(s)}
                />
              )}

              {tab === "telemetry" && (
                <TelemetryPage
                  api={api}
                  layer={telemetryLayer}
                  onLayerChange={setTelemetryLayer}
                  observability={overview.observability}
                  grafanaUrl={overview.config.grafanaUrl}
                />
              )}

              {tab === "models" && (
                <ModelsPage
                  agentGateway={overview.agentGateway}
                  usage={overview.usage}
                  observability={overview.observability}
                  api={api}
                  onRefresh={refresh}
                  onNavigateTelemetry={navigateToTelemetry}
                  onToast={showToast}
                />
              )}

              {tab === "storage" && (
                <StorageAccessPage
                  overview={overview}
                  config={conn}
                  api={api}
                  onLaunchFromWorkspace={(wsId) => {
                    setLaunchWorkspaceId(wsId);
                    setLaunchOpen(true);
                  }}
                  onNavigateTelemetry={navigateToTelemetry}
                  onSaveConfig={(next) => {
                    saveConnectionConfig(next);
                    setConn(next);
                    showToast("连接凭据已更新");
                  }}
                  onToast={showToast}
                />
              )}
            </>
          ) : (
            <div className="py-20 text-center text-xs" style={{ color: "var(--hc-text-3)" }}>
              正在连接 Rust Hub 控制面...
            </div>
          )}
        </main>
      </div>

      <LaunchSandboxModal
        open={launchOpen}
        onClose={() => setLaunchOpen(false)}
        workspaces={overview?.workspaces || []}
        defaultPolicy={overview?.config.defaultSchedulingPolicy || "busy_fork"}
        initialWorkspaceId={launchWorkspaceId}
        onSubmit={handleLaunchSubmit}
      />

      <HistoryDrawer
        sessionId={historySession?.sessionId || null}
        sessionTitle={historySession?.title}
        api={api}
        onClose={() => setHistorySession(null)}
      />

      <AlertDrawer
        open={alertsOpen}
        observability={overview?.observability}
        prometheusUrl={overview?.config.prometheusUrl}
        onClose={() => setAlertsOpen(false)}
      />

      {toast && (
        <div
          className="fixed right-5 bottom-5 z-50 rounded-lg px-3.5 py-2 text-xs font-medium shadow-xl"
          style={
            toast.isError
              ? {
                  background: "var(--hc-err)",
                  color: "#ffffff",
                }
              : {
                  background: "var(--hc-text)",
                  color: "var(--hc-bg)",
                }
          }
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
