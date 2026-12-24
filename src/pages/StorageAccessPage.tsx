import { useState } from "react";
import { Activity, Check, Copy, FileCode2, HardDrive, LogIn, Play, Save, ShieldCheck } from "lucide-react";
import { buildControlPlaneLoginUrl } from "../api/auth";
import type { ConnectionConfig, HubApiClient } from "../api/client";
import type { OpsOverviewResponse, TelemetryLayer } from "../api/types";
import { ProfileModal } from "../components/ProfileModal";

interface Props {
  overview: OpsOverviewResponse;
  config: ConnectionConfig;
  api: HubApiClient;
  authMode?: "standalone" | "dual" | "jwks";
  principalId?: string;
  controlPlanePublicUrl?: string | null;
  onLaunchFromWorkspace: (workspaceId: string) => void;
  onNavigateTelemetry: (layer: TelemetryLayer) => void;
  onSaveConfig: (next: ConnectionConfig) => void;
  onToast: (msg: string, isError?: boolean) => void;
}

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function fmtGiB(bytes: number): string {
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GiB`;
}

export function StorageAccessPage({
  overview,
  config,
  api,
  authMode = "dual",
  principalId,
  controlPlanePublicUrl,
  onLaunchFromWorkspace,
  onNavigateTelemetry,
  onSaveConfig,
  onToast,
}: Props) {
  const [hubUrl, setHubUrl] = useState(config.hubUrl);
  const [token, setToken] = useState(config.token);
  const [copied, setCopied] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const { workspaces, config: hubCfg, observability } = overview;
  const volumes = observability?.volumes || [];
  const slo = observability?.slo;
  const totalBytes = workspaces.reduce((acc, w) => acc + (w.sizeBytes || 0), 0);
  const origin = typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:3200";

  // Simplified one-line install command: Nginx sub_filter dynamically injects accessed host
  const installCmd = `curl -fsSL ${origin}/plugin/install.sh | bash`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(installCmd);
      setCopied(true);
      onToast("已复制一键安装命令");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast("复制失败，请手动选中复制", true);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Card: PVC Disk, Inode & Snapshot SLO Health */}
      <div className="hc-card flex flex-col gap-3.5 px-[18px] py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4" strokeWidth={1.7} style={{ color: "var(--hc-text-3)" }} />
              <h2 className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--hc-text)" }}>
                集群持久化卷与快照 SLO 健康
              </h2>
            </div>
            <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--hc-text-3)" }}>
              实时采集 Kubelet PVC 磁盘 / Inode 水位 · 快照 P95{" "}
              <span className="hc-mono">
                {slo?.snapshotP95Ms != null ? `${slo.snapshotP95Ms} ms` : "—"}
              </span>{" "}
              · 累计快照错误{" "}
              <span className="hc-mono">{slo?.snapshotErrorsTotal ?? 0}</span> 次
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTelemetry("l2")}
            className="hc-btn hc-btn-sm"
          >
            <Activity className="h-3.5 w-3.5" strokeWidth={1.7} />
            <span>查看 L2 磁盘趋势</span>
          </button>
        </div>

        {volumes.length === 0 ? (
          <div
            className="rounded-lg border border-dashed py-6 text-center text-xs"
            style={{ borderColor: "var(--hc-border)", color: "var(--hc-text-3)" }}
          >
            暂未采集到 PVC 持久化卷用量（Prometheus 聚合待就绪）
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {volumes.map((v) => {
              const diskPct = Math.min(100, Math.round(v.usedRatio * 100));
              const inodePct = Math.min(100, Math.round(v.inodesRatio * 100));
              const barColor =
                diskPct >= 85 ? "var(--hc-err)" : diskPct >= 70 ? "var(--hc-warn)" : "var(--hc-bar-fill)";
              return (
                <div
                  key={v.pvc}
                  className="rounded-lg p-3"
                  style={{ background: "var(--hc-bg)", border: "1px solid var(--hc-border)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="hc-mono truncate text-[12px] font-medium" style={{ color: "var(--hc-text)" }}>
                      {v.pvc}
                    </span>
                    <span className="hc-mono shrink-0 text-[11px] font-semibold" style={{ color: "var(--hc-text)" }}>
                      {diskPct}%
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ background: "var(--hc-bar-track)" }}>
                    <div className="h-full rounded-full" style={{ width: `${diskPct}%`, background: barColor }} />
                  </div>
                  <div
                    className="hc-mono mt-1.5 flex items-center justify-between text-[10.5px]"
                    style={{ color: "var(--hc-text-3)" }}
                  >
                    <span>
                      {fmtGiB(v.usedBytes)} / {fmtGiB(v.capacityBytes)}
                    </span>
                    <span>Inode {inodePct}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Persisted S3 / OSS Snapshots */}
      <div className="hc-card flex flex-col gap-3 px-[18px] py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--hc-text)" }}>
              工作区持久化快照
            </h2>
            <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--hc-text-3)" }}>
              对象存储：{hubCfg.workspaceStorageMode === "s3" ? "S3 / RustFS / OSS" : "内存模式"}
              {hubCfg.workspaceS3Bucket ? (
                <>
                  {" "}
                  (<span className="hc-mono">{hubCfg.workspaceS3Bucket}</span> · 已归档{" "}
                  <span className="hc-mono">{fmtBytes(totalBytes)}</span>)
                </>
              ) : null}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-[11.5px]" style={{ color: "var(--hc-text)" }}>
              <span
                className={`hc-sdot ${
                  hubCfg.workspaceStorageMode === "s3" ? "hc-sdot-ok" : "hc-sdot-warn"
                }`}
              />
              <span>{hubCfg.workspaceStorageMode === "s3" ? "S3 已连接" : "内存模式"}</span>
            </span>
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="hc-btn hc-btn-sm"
            >
              <FileCode2 className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span>编辑云端配置</span>
            </button>
          </div>
        </div>

        {workspaces.length === 0 ? (
          <div
            className="rounded-lg border border-dashed py-10 text-center text-xs"
            style={{ borderColor: "var(--hc-border-strong)", color: "var(--hc-text-3)" }}
          >
            尚无已归档的工作区快照；在运行中的沙箱点击「快照」或空闲休眠后将自动持久化至此
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: "var(--hc-border)" }}>
            {workspaces.map((w) => (
              <div
                key={w.workspaceId}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0.5 last:pb-0.5"
                style={{ borderColor: "var(--hc-border)" }}
              >
                <div className="min-w-0">
                  <div className="hc-mono text-[12.5px] font-semibold" style={{ color: "var(--hc-text)" }}>
                    {w.workspaceId}
                  </div>
                  <div
                    className="mt-0.5 flex items-center gap-2 text-[11.5px]"
                    style={{ color: "var(--hc-text-3)" }}
                  >
                    <span className="hc-mono">{fmtBytes(w.sizeBytes)}</span>
                    <span>·</span>
                    <span>更新于 {new Date(w.updatedAt).toLocaleString()}</span>
                  </div>
                </div>

                <div className="hc-act-group">
                  <button
                    type="button"
                    onClick={() => onLaunchFromWorkspace(w.workspaceId)}
                    className="hc-act-btn primary-act"
                  >
                    <Play className="h-3.5 w-3.5" strokeWidth={1.7} />
                    <span>从此卷启动</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom 2-column: DSH Plugin & Hub Connection */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="hc-card flex flex-col gap-3 px-[18px] py-4">
          <div>
            <h2 className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--hc-text)" }}>
              DSH 客户端插件
            </h2>
            <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--hc-text-3)" }}>
              在本地电脑终端执行即可安装或幂等升级（自动绑定当前控制面与网关地址）
            </p>
          </div>

          <div
            className="hc-mono flex items-center justify-between gap-2 overflow-x-auto rounded-lg px-3 py-2 text-[11.5px]"
            style={{
              background: "var(--hc-code-bg)",
              border: "1px solid var(--hc-border)",
              color: "var(--hc-code-fg)",
            }}
          >
            <code className="whitespace-nowrap">{installCmd}</code>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="hc-icon-btn shrink-0"
              title="复制命令"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5" strokeWidth={1.8} style={{ color: "var(--hc-ok)" }} />
              ) : (
                <Copy className="h-3.5 w-3.5" strokeWidth={1.7} />
              )}
            </button>
          </div>

          <div className="divide-y text-xs" style={{ borderColor: "var(--hc-border)" }}>
            <div className="flex items-center justify-between py-2" style={{ borderColor: "var(--hc-border)" }}>
              <span style={{ color: "var(--hc-text-2)" }}>网络隔离策略</span>
              <span className="inline-flex items-center gap-1.5" style={{ color: "var(--hc-text)" }}>
                <span className="hc-sdot hc-sdot-ok" />
                <span>{hubCfg.trafficPolicyEnforced !== false ? "禁止东西向直连" : "未启用"}</span>
              </span>
            </div>
            <div className="flex items-center justify-between py-2 last:pb-0" style={{ borderColor: "var(--hc-border)" }}>
              <span style={{ color: "var(--hc-text-2)" }}>默认调度策略</span>
              <span className="hc-mono" style={{ color: "var(--hc-text)" }}>
                {hubCfg.defaultSchedulingPolicy}
              </span>
            </div>
          </div>
        </div>

        <div className="hc-card flex flex-col gap-3 px-[18px] py-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--hc-text)" }}>
                {authMode === "jwks" ? "统一身份会话" : "Hub 连接凭据"}
              </h2>
              <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--hc-text-3)" }}>
                {authMode === "jwks"
                  ? "已由 control-plane Ed25519 JWKS 统一接管认证，本地不存储静态访问令牌"
                  : "当前处于兼容调试模式（支持切换 control-plane SSO 或本地 token:tenantId）"}
              </p>
            </div>
            <ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={1.7} style={{ color: "var(--hc-ok)" }} />
          </div>

          {authMode === "jwks" ? (
            <div className="divide-y text-xs" style={{ borderColor: "var(--hc-border)" }}>
              <div className="flex items-center justify-between py-2" style={{ borderColor: "var(--hc-border)" }}>
                <span style={{ color: "var(--hc-text-2)" }}>鉴权模式</span>
                <span className="hc-mono" style={{ color: "var(--hc-text)" }}>jwks (Ed25519)</span>
              </div>
              <div className="flex items-center justify-between py-2" style={{ borderColor: "var(--hc-border)" }}>
                <span style={{ color: "var(--hc-text-2)" }}>当前主体 / 租户</span>
                <span className="hc-mono" style={{ color: "var(--hc-text)" }}>
                  {principalId || "—"} @ {overview.tenantId}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 last:pb-0" style={{ borderColor: "var(--hc-border)" }}>
                <span style={{ color: "var(--hc-text-2)" }}>Zero-Secret 沙箱</span>
                <span className="hc-mono" style={{ color: "var(--hc-text)" }}>
                  {overview.config.zeroSecretSandbox ? "enabled" : "phase1-bundle"}
                </span>
              </div>
              {controlPlanePublicUrl && (
                <div className="flex justify-end pt-3">
                  <a
                    href={buildControlPlaneLoginUrl(controlPlanePublicUrl)}
                    className="hc-btn hc-btn-sm no-underline"
                  >
                    <LogIn className="h-3.5 w-3.5" strokeWidth={1.7} />
                    <span>切换账号 / 重新登录</span>
                  </a>
                </div>
              )}
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSaveConfig({ hubUrl: hubUrl.trim().replace(/\/+$/, ""), token: token.trim() });
              }}
              className="flex flex-col gap-3"
            >
              <div>
                <label className="mb-1 block text-[11.5px]" style={{ color: "var(--hc-text-2)" }}>
                  控制面地址（留空使用同源代理）
                </label>
                <input
                  value={hubUrl}
                  onChange={(e) => setHubUrl(e.target.value)}
                  placeholder="http://127.0.0.1:3100"
                  className="hc-input hc-mono"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11.5px]" style={{ color: "var(--hc-text-2)" }}>
                  访问令牌（{authMode} 模式）
                </label>
                <input
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  type="password"
                  className="hc-input hc-mono"
                />
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <span className="hc-mono text-[11px]" style={{ color: "var(--hc-text-3)" }}>
                  {principalId ? `主体：${principalId}` : `模式：${authMode}`}
                </span>
                <button type="submit" className="hc-btn hc-btn-primary hc-btn-sm">
                  <Save className="h-3.5 w-3.5" strokeWidth={1.7} />
                  <span>保存配置</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <ProfileModal
        open={profileOpen}
        api={api}
        onClose={() => setProfileOpen(false)}
        onToast={onToast}
      />
    </div>
  );
}
