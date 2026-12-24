import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ExternalLink, RefreshCw } from "lucide-react";
import type { HubApiClient } from "../api/client";
import type {
  McpToolMetric,
  ModelMetric,
  ObservabilitySummary,
  PodResourceMetric,
  SloSummary,
  TelemetryLayer,
  TelemetryRange,
  TelemetryResponse,
  VolumeMetric,
} from "../api/types";
import { LineAreaChart } from "../components/charts/LineAreaChart";
import { StackedBarChart } from "../components/charts/StackedBarChart";

interface Props {
  api: HubApiClient;
  layer: TelemetryLayer;
  onLayerChange: (layer: TelemetryLayer) => void;
  observability?: ObservabilitySummary | null;
  grafanaUrl?: string;
}

const LAYERS: Array<{ key: TelemetryLayer; label: string; short: string }> = [
  { key: "l1", label: "L1 · 沙箱与 SLO", short: "L1" },
  { key: "l2", label: "L2 · 容器与 K8s", short: "L2" },
  { key: "l3", label: "L3 · GenAI 模型网关", short: "L3" },
];

const RANGES: TelemetryRange[] = ["15m", "1h", "6h", "24h"];

function fmtMiB(bytes: number): string {
  const mib = bytes / (1024 * 1024);
  if (mib >= 1024) return `${(mib / 1024).toFixed(2)} GiB`;
  return `${mib.toFixed(0)} MiB`;
}

function fmtGiB(bytes: number): string {
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GiB`;
}

function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function fmtUsd(v: number): string {
  if (v <= 0) return "$0.00";
  if (v < 0.01) return `$${v.toFixed(5)}`;
  return `$${v.toFixed(3)}`;
}

export function TelemetryPage({
  api,
  layer,
  onLayerChange,
  observability,
  grafanaUrl,
}: Props) {
  const [range, setRange] = useState<TelemetryRange>("1h");
  const [data, setData] = useState<TelemetryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchErr, setFetchErr] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const resp = await api.getTelemetry(layer, range);
      setData(resp);
      setFetchErr("");
    } catch (err) {
      setFetchErr(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [api, layer, range]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const series = data?.series || {};
  const summary = (data?.summary || {}) as Record<string, unknown>;
  const slo = (summary.slo as SloSummary | undefined) ?? observability?.slo;
  const pods = (summary.pods as PodResourceMetric[] | undefined) ?? observability?.pods ?? [];
  const volumes = (summary.volumes as VolumeMetric[] | undefined) ?? observability?.volumes ?? [];
  const models = (summary.models as ModelMetric[] | undefined) ?? observability?.modelMetrics ?? [];
  const mcpTools = (summary.mcpTools as McpToolMetric[] | undefined) ?? [];
  const k8sHealth = (summary.k8sHealth as {
    oomKilled?: number;
    crashLoop?: number;
    pending?: number;
    abnormalContainers?: number;
    totalRestarts?: number;
  } | undefined);
  const totals = (summary.totals as {
    inputTokens?: number;
    cacheReadTokens?: number;
    outputTokens?: number;
    costUsd?: number;
    ttftP95Sec?: number | null;
    tpotP95Ms?: number | null;
  } | undefined);

  const unavailable = Boolean(fetchErr || (data && !data.available));
  const totalTokens =
    (totals?.inputTokens ?? slo?.totalInputTokens ?? 0) +
    (totals?.cacheReadTokens ?? slo?.totalCacheReadTokens ?? 0) +
    (totals?.outputTokens ?? slo?.totalOutputTokens ?? 0);

  return (
    <div className="space-y-4">
      {/* Top Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="hc-seg">
          {LAYERS.map((l) => (
            <button
              key={l.key}
              type="button"
              onClick={() => onLayerChange(l.key)}
              className={`hc-seg-btn ${layer === l.key ? "active" : ""}`}
            >
              {l.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="hc-seg">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`hc-seg-btn hc-mono ${range === r ? "active" : ""}`}
                style={{ padding: "0 9px" }}
              >
                {r}
              </button>
            ))}
          </div>

          <button type="button" onClick={() => void load()} className="hc-btn hc-btn-sm">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} strokeWidth={1.7} />
            <span>刷新</span>
          </button>

          {grafanaUrl && (
            <a
              href={grafanaUrl}
              target="_blank"
              rel="noreferrer"
              className="hc-btn hc-btn-sm no-underline"
            >
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span>Grafana 排障</span>
            </a>
          )}
        </div>
      </div>

      {/* Graceful Degradation Notice */}
      {unavailable && (
        <div
          className="flex items-center gap-2.5 rounded-lg px-4 py-2.5 text-xs"
          style={{
            background: "var(--hc-warn-soft)",
            border: "1px solid var(--hc-warn)",
            color: "var(--hc-warn)",
          }}
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Prometheus 聚合查询暂不可用（{fetchErr || data?.error || "连接超时"}），基础管理控制面仍正常运行。
          </span>
        </div>
      )}

      {/* Layer-specific Compact Metric Strip (4 tiles) */}
      {layer === "l1" && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricTile
            label="OpenKruise Claim P95"
            value={slo?.claimP95Ms != null ? `${slo.claimP95Ms} ms` : "—"}
            sub={slo?.claimP50Ms != null ? `P50 ${slo.claimP50Ms} ms` : "暖池认领耗时"}
          />
          <MetricTile
            label="Hub HTTP 5xx 率"
            value={slo?.http5xxRate != null ? `${(slo.http5xxRate * 100).toFixed(2)}%` : "0.00%"}
            sub={slo?.httpReqRate != null ? `请求速率 ${slo.httpReqRate.toFixed(2)} req/s` : "控制面错误率"}
            tone={(slo?.http5xxRate ?? 0) > 0.01 ? "err" : "ok"}
          />
          <MetricTile
            label="活跃 WS 多路隧道"
            value={String(slo?.wsActive ?? 0)}
            sub="实时 Mux WebSocket"
          />
          <MetricTile
            label="沙箱异常容器"
            value={String(slo?.abnormalContainers ?? 0)}
            sub={`快照错误 ${slo?.snapshotErrorsTotal ?? 0} 次`}
            tone={(slo?.abnormalContainers ?? 0) > 0 ? "err" : "ok"}
          />
        </div>
      )}

      {layer === "l2" && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricTile
            label="OOMKilled 容器"
            value={String(k8sHealth?.oomKilled ?? slo?.oomKilledPods ?? 0)}
            sub="内存超限终止事件"
            tone={(k8sHealth?.oomKilled ?? slo?.oomKilledPods ?? 0) > 0 ? "err" : "ok"}
          />
          <MetricTile
            label="CrashLoopBackOff"
            value={String(k8sHealth?.crashLoop ?? slo?.crashLoopPods ?? 0)}
            sub="持续崩溃等待重启"
            tone={(k8sHealth?.crashLoop ?? slo?.crashLoopPods ?? 0) > 0 ? "err" : "ok"}
          />
          <MetricTile
            label="Pending Pods"
            value={String(k8sHealth?.pending ?? slo?.pendingPods ?? 0)}
            sub="调度阻塞中"
            tone={(k8sHealth?.pending ?? slo?.pendingPods ?? 0) > 0 ? "warn" : "ok"}
          />
          <MetricTile
            label="容器累计重启"
            value={String(k8sHealth?.totalRestarts ?? pods.reduce((a, p) => a + p.restarts, 0))}
            sub={`监控 Pod 数 ${pods.length}`}
          />
        </div>
      )}

      {layer === "l3" && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricTile
            label="模型首字延迟 TTFT P95"
            value={
              (totals?.ttftP95Sec ?? slo?.ttftP95Sec) != null
                ? `${(totals?.ttftP95Sec ?? slo?.ttftP95Sec)!.toFixed(2)} s`
                : "—"
            }
            sub="独立 Bifrost Gateway 实测"
          />
          <MetricTile
            label="生成速度 TPOT P95"
            value={
              (totals?.tpotP95Ms ?? slo?.tpotP95Ms) != null
                ? `${(totals?.tpotP95Ms ?? slo?.tpotP95Ms)!.toFixed(1)} ms`
                : "—"
            }
            sub="每 Output Token 耗时"
          />
          <MetricTile
            label="累计 Token 消耗"
            value={fmtTokens(totalTokens)}
            sub={`In ${fmtTokens(totals?.inputTokens ?? slo?.totalInputTokens ?? 0)} · Out ${fmtTokens(totals?.outputTokens ?? slo?.totalOutputTokens ?? 0)}`}
          />
          <MetricTile
            label="累计模型成本 (USD)"
            value={fmtUsd(totals?.costUsd ?? slo?.totalCostUsd ?? 0)}
            sub={`活跃并发 ${slo?.gatewayActiveRequests ?? 0} · 异常 ${slo?.gatewayShedRequests ?? 0}`}
          />
        </div>
      )}

      {/* Layer 1 Charts */}
      {layer === "l1" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <LineAreaChart
            title="WarmPool 暖池可用副本 vs 目标 & 运行中沙箱"
            subtitle="OpenKruise SandboxSet 容量水位与活跃实例"
            series={series.warmpool || []}
            dashedIndices={[1]}
            formatValue={(v) => `${Math.round(v)}`}
          />
          <LineAreaChart
            title="Rust Hub 请求速率 & 活跃 WS 隧道"
            subtitle="控制面 HTTP RED 流量与多路复用连接"
            series={series.traffic || []}
          />
          <LineAreaChart
            title="OpenKruise Claim & Hub HTTP 延迟 P95"
            subtitle="单位：毫秒 (ms)"
            series={series.latency || []}
            unit="ms"
          />
          <LineAreaChart
            title="Rust Hub 常驻内存 (RSS) & 异常容器"
            subtitle="控制面内存基线与沙箱运行时健康"
            series={series.hubHealth || []}
            unit="MiB"
          />
        </div>
      )}

      {/* Layer 2 Charts & Tables */}
      {layer === "l2" && (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <LineAreaChart
              title="Top 6 Pod 工作集内存趋势"
              subtitle="Kubelet /metrics/resource · 单位 MiB"
              series={series.podMemory || []}
              unit="MiB"
              area={false}
            />
            <LineAreaChart
              title="Top 6 Pod CPU 消耗趋势"
              subtitle="Kubelet /metrics/resource · 单位 mCores"
              series={series.podCpu || []}
              unit="m"
              area={false}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* PVC Volumes Card */}
            <div className="hc-card flex flex-col gap-3 px-[18px] py-4 lg:col-span-5">
              <div>
                <h3 className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--hc-text)" }}>
                  PVC 持久化卷磁盘 & Inode 水位
                </h3>
                <p className="mt-0.5 text-[11px]" style={{ color: "var(--hc-text-3)" }}>
                  MinIO / PostgreSQL / Prometheus 存储卷实时用量
                </p>
              </div>
              {volumes.length === 0 ? (
                <div className="py-8 text-center text-xs" style={{ color: "var(--hc-text-3)" }}>
                  暂无 PVC 卷指标
                </div>
              ) : (
                <div className="space-y-3">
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
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="hc-mono truncate font-medium" style={{ color: "var(--hc-text)" }}>
                            {v.pvc}
                          </span>
                          <span className="hc-mono shrink-0 text-[11px]" style={{ color: "var(--hc-text-2)" }}>
                            {fmtGiB(v.usedBytes)} / {fmtGiB(v.capacityBytes)} ({diskPct}%)
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ background: "var(--hc-bar-track)" }}>
                          <div className="h-full rounded-full" style={{ width: `${diskPct}%`, background: barColor }} />
                        </div>
                        <div className="hc-mono mt-1.5 flex items-center justify-between text-[10.5px]" style={{ color: "var(--hc-text-3)" }}>
                          <span>ns: {v.namespace}</span>
                          <span>
                            Inode {inodePct}% ({v.inodesUsed.toLocaleString()} / {v.inodesTotal.toLocaleString()})
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Per-Pod Resource Table */}
            <div className="hc-card overflow-hidden lg:col-span-7">
              <div className="px-[18px] py-3.5" style={{ borderBottom: "1px solid var(--hc-border)" }}>
                <h3 className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--hc-text)" }}>
                  Pod 实时资源与重启明细
                </h3>
                <p className="mt-0.5 text-[11px]" style={{ color: "var(--hc-text-3)" }}>
                  覆盖 default 与 sandbox-system 命名空间（按内存降序）
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="hc-table">
                  <thead>
                    <tr>
                      <th>Pod / 会话</th>
                      <th>CPU</th>
                      <th>内存 / Limit</th>
                      <th style={{ textAlign: "right" }}>重启</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pods.slice(0, 10).map((p) => {
                      const memPct = p.memoryRatio != null ? Math.min(100, Math.round(p.memoryRatio * 100)) : null;
                      return (
                        <tr key={p.pod}>
                          <td>
                            <div className="hc-mono text-[12px] font-medium" style={{ color: "var(--hc-text)" }}>
                              {p.pod}
                            </div>
                            <div className="hc-mono text-[10.5px]" style={{ color: "var(--hc-text-3)" }}>
                              {p.sessionId ? `session: ${p.sessionId}` : p.namespace}
                            </div>
                          </td>
                          <td className="hc-mono text-xs" style={{ color: "var(--hc-text-2)" }}>
                            {p.cpuMillicores.toFixed(1)}m
                          </td>
                          <td>
                            <div className="hc-mono text-xs" style={{ color: "var(--hc-text)" }}>
                              {fmtMiB(p.memoryBytes)}
                              {p.memoryLimitBytes ? (
                                <span style={{ color: "var(--hc-text-3)" }}> / {fmtMiB(p.memoryLimitBytes)}</span>
                              ) : null}
                            </div>
                            {memPct !== null && (
                              <div className="mt-1 h-1 w-24 overflow-hidden rounded-full" style={{ background: "var(--hc-bar-track)" }}>
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${memPct}%`,
                                    background:
                                      memPct >= 85
                                        ? "var(--hc-err)"
                                        : memPct >= 70
                                          ? "var(--hc-warn)"
                                          : "var(--hc-bar-fill)",
                                  }}
                                />
                              </div>
                            )}
                          </td>
                          <td
                            className="hc-mono text-xs"
                            style={{
                              textAlign: "right",
                              color: p.restarts > 0 ? "var(--hc-warn)" : "var(--hc-text-3)",
                            }}
                          >
                            {p.restarts}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Layer 3 Charts & Breakdown Table */}
      {layer === "l3" && (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <StackedBarChart
              title="Token 消耗结构（按模型拆解）"
              subtitle="Input / Prompt Cache Read / Output 累计分布"
              models={models}
            />
            <LineAreaChart
              title="Bifrost Gateway 请求吞吐、错误与并发"
              subtitle="独立代理 :8088 请求/错误速率 (rpm) 与活跃并发"
              series={series.gatewayTraffic || []}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <LineAreaChart
              title="模型首字延迟 TTFT P95 趋势"
              subtitle="单位：秒 (s)"
              series={series.ttftP95 || []}
              unit="s"
            />
            <LineAreaChart
              title="模型生成速度 TPOT P95 趋势"
              subtitle="单位：毫秒 / Token (ms)"
              series={series.tpotP95 || []}
              unit="ms"
            />
          </div>

          <div className="hc-card overflow-hidden">
            <div className="px-[18px] py-3.5" style={{ borderBottom: "1px solid var(--hc-border)" }}>
              <h3 className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--hc-text)" }}>
                模型级性能与成本明细
              </h3>
              <p className="mt-0.5 text-[11px]" style={{ color: "var(--hc-text-3)" }}>
                数据来自独立 Bifrost Gateway `:15020/metrics` 实时聚合
              </p>
            </div>
            {models.length === 0 ? (
              <div className="py-10 text-center text-xs" style={{ color: "var(--hc-text-3)" }}>
                尚无模型调用指标记录
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="hc-table">
                  <thead>
                    <tr>
                      <th>模型</th>
                      <th>供应商</th>
                      <th>Input</th>
                      <th>Cache Read</th>
                      <th>Output</th>
                      <th>TTFT P95</th>
                      <th>TPOT P95</th>
                      <th style={{ textAlign: "right" }}>累计成本</th>
                    </tr>
                  </thead>
                  <tbody>
                    {models.map((m) => (
                      <tr key={`${m.provider}-${m.model}`}>
                        <td className="hc-mono font-medium" style={{ color: "var(--hc-text)" }}>
                          {m.model}
                        </td>
                        <td>
                          <span className="hc-tag">{m.provider}</span>
                        </td>
                        <td className="hc-mono">{fmtTokens(m.inputTokens)}</td>
                        <td className="hc-mono" style={{ color: "var(--hc-ok)" }}>
                          {fmtTokens(m.cacheReadTokens)}
                        </td>
                        <td className="hc-mono">{fmtTokens(m.outputTokens)}</td>
                        <td className="hc-mono">{m.ttftP95Sec != null ? `${m.ttftP95Sec}s` : "—"}</td>
                        <td className="hc-mono">{m.tpotP95Ms != null ? `${m.tpotP95Ms}ms` : "—"}</td>
                        <td className="hc-mono" style={{ textAlign: "right", color: "var(--hc-text)" }}>
                          {fmtUsd(m.costUsd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="hc-card overflow-hidden">
            <div className="px-[18px] py-3.5" style={{ borderBottom: "1px solid var(--hc-border)" }}>
              <h3 className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--hc-text)" }}>
                MCP 工具调用明细（Bifrost MCP Gateway）
              </h3>
              <p className="mt-0.5 text-[11px]" style={{ color: "var(--hc-text-3)" }}>
                按上游 MCP Server 与工具维度统计调用次数、异常与 P95 耗时
              </p>
            </div>
            {mcpTools.length === 0 ? (
              <div className="py-8 text-center text-xs" style={{ color: "var(--hc-text-3)" }}>
                暂无 MCP 工具调用记录（配置集中托管 MCP 并触发调用后自动汇总）
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="hc-table">
                  <thead>
                    <tr>
                      <th>MCP Server</th>
                      <th>工具名称</th>
                      <th>调用次数</th>
                      <th>异常数</th>
                      <th style={{ textAlign: "right" }}>P95 耗时</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mcpTools.map((t) => (
                      <tr key={`${t.mcpClient}-${t.mcpToolName}`}>
                        <td>
                          <span className="hc-tag">{t.mcpClient || "mcp"}</span>
                        </td>
                        <td className="hc-mono font-medium" style={{ color: "var(--hc-text)" }}>
                          {t.mcpToolName || "—"}
                        </td>
                        <td className="hc-mono">{t.calls.toLocaleString()}</td>
                        <td
                          className="hc-mono"
                          style={{ color: t.errors > 0 ? "var(--hc-err)" : "var(--hc-text-3)" }}
                        >
                          {t.errors}
                        </td>
                        <td className="hc-mono" style={{ textAlign: "right", color: "var(--hc-text)" }}>
                          {t.p95Ms != null ? `${t.p95Ms} ms` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function MetricTile({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  tone?: "ok" | "warn" | "err";
}) {
  const valColor =
    tone === "err"
      ? "var(--hc-err)"
      : tone === "warn"
        ? "var(--hc-warn)"
        : "var(--hc-text)";
  return (
    <div className="hc-card flex flex-col gap-1 px-4 py-3.5">
      <div className="text-[11.5px] font-medium" style={{ color: "var(--hc-text-2)" }}>
        {label}
      </div>
      <div className="hc-mono text-[20px] font-semibold leading-tight tracking-tight" style={{ color: valColor }}>
        {value}
      </div>
      <div className="hc-mono truncate text-[11px]" style={{ color: "var(--hc-text-3)" }}>
        {sub}
      </div>
    </div>
  );
}
