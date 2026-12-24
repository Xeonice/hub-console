import { useState } from "react";
import { Activity, ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";
import type { HubApiClient } from "../api/client";
import type {
  AgentGatewayStatus,
  ModelMetric,
  ObservabilitySummary,
  TelemetryLayer,
  TenantUsageSummary,
} from "../api/types";

interface Props {
  agentGateway: AgentGatewayStatus;
  usage: TenantUsageSummary | null;
  observability?: ObservabilitySummary | null;
  api: HubApiClient;
  onRefresh: () => Promise<void>;
  onNavigateTelemetry: (layer: TelemetryLayer) => void;
  onToast: (msg: string, isError?: boolean) => void;
}

function splitModelVendor(id: string, ownedBy?: string): { shortName: string; vendor: string } {
  const slash = id.indexOf("/");
  if (slash > 0) {
    return {
      shortName: id.slice(slash + 1),
      vendor: ownedBy || id.slice(0, slash),
    };
  }
  return { shortName: id, vendor: ownedBy || "gateway" };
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

function matchModelMetric(modelId: string, metrics: ModelMetric[]): ModelMetric | undefined {
  const exact = metrics.find((m) => m.model === modelId);
  if (exact) return exact;
  const slash = modelId.indexOf("/");
  const short = slash > 0 ? modelId.slice(slash + 1) : modelId;
  return metrics.find((m) => m.model === short || m.model.endsWith(`/${short}`));
}

export function ModelsPage({
  agentGateway,
  usage,
  observability,
  api,
  onRefresh,
  onNavigateTelemetry,
  onToast,
}: Props) {
  const [busy, setBusy] = useState(false);

  const callableModels = (agentGateway?.models || []).filter((m) => !m.id.includes("*"));
  const slo = observability?.slo;
  const modelMetrics = observability?.modelMetrics || [];

  const totalInput = slo?.totalInputTokens ?? 0;
  const totalCache = slo?.totalCacheReadTokens ?? 0;
  const totalOutput = slo?.totalOutputTokens ?? 0;
  const totalTokens = totalInput + totalCache + totalOutput;
  const cacheHitPct =
    totalInput + totalCache > 0
      ? `${Math.round((totalCache / (totalInput + totalCache)) * 100)}%`
      : "0%";

  const handleSync = async () => {
    setBusy(true);
    try {
      const res = await api.syncSandboxes();
      onToast(`已同步 ${res.gatewayModels ?? callableModels.length} 个模型到 ${res.synced} 个运行中沙箱`);
      await onRefresh();
    } catch (err) {
      onToast(`同步失败：${err instanceof Error ? err.message : String(err)}`, true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Compact L3 GenAI Live Telemetry Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="hc-card flex flex-col gap-1 px-4 py-3.5">
          <div className="text-[11.5px] font-medium" style={{ color: "var(--hc-text-2)" }}>
            首字延迟 TTFT P95
          </div>
          <div className="hc-mono text-[20px] font-semibold leading-tight tracking-tight">
            {slo?.ttftP95Sec != null ? `${slo.ttftP95Sec.toFixed(2)} s` : "—"}
          </div>
          <div className="hc-mono text-[11px]" style={{ color: "var(--hc-text-3)" }}>
            独立 Bifrost Gateway 实测
          </div>
        </div>

        <div className="hc-card flex flex-col gap-1 px-4 py-3.5">
          <div className="text-[11.5px] font-medium" style={{ color: "var(--hc-text-2)" }}>
            生成速度 TPOT P95
          </div>
          <div className="hc-mono text-[20px] font-semibold leading-tight tracking-tight">
            {slo?.tpotP95Ms != null ? `${slo.tpotP95Ms.toFixed(1)} ms` : "—"}
          </div>
          <div className="hc-mono text-[11px]" style={{ color: "var(--hc-text-3)" }}>
            每 Output Token 耗时
          </div>
        </div>

        <div className="hc-card flex flex-col gap-1 px-4 py-3.5">
          <div className="text-[11.5px] font-medium" style={{ color: "var(--hc-text-2)" }}>
            累计 Token 消耗
          </div>
          <div className="hc-mono text-[20px] font-semibold leading-tight tracking-tight">
            {fmtTokens(totalTokens)}
          </div>
          <div className="hc-mono text-[11px]" style={{ color: "var(--hc-text-3)" }}>
            缓存命中率 {cacheHitPct}
          </div>
        </div>

        <div className="hc-card flex flex-col gap-1 px-4 py-3.5">
          <div className="text-[11.5px] font-medium" style={{ color: "var(--hc-text-2)" }}>
            累计模型成本 (USD)
          </div>
          <div className="hc-mono text-[20px] font-semibold leading-tight tracking-tight">
            {fmtUsd(slo?.totalCostUsd ?? 0)}
          </div>
          <div className="hc-mono text-[11px]" style={{ color: "var(--hc-text-3)" }}>
            活跃并发 {slo?.gatewayActiveRequests ?? 0} · 异常 {slo?.gatewayShedRequests ?? 0}
          </div>
        </div>
      </div>

      {/* Primary: Standalone Agent Gateway Model Pool */}
      <div className="hc-card flex flex-col gap-3.5 px-[18px] py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--hc-text)" }}>
                独立 Bifrost 模型与 MCP 网关
              </h2>
              <span className="inline-flex items-center gap-1.5 text-[11.5px]" style={{ color: "var(--hc-text)" }}>
                <span className={`hc-sdot ${agentGateway?.healthy ? "hc-sdot-ok" : "hc-sdot-err"}`} />
                <span>
                  {agentGateway?.healthy ? `在线 · ${callableModels.length} 模型` : "未连通"}
                </span>
              </span>
            </div>
            <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--hc-text-3)" }}>
              代理出口 <span className="hc-mono">{agentGateway?.publicProxyUrl || ":8088"}</span> · 所有上游 API Key、MCP Server 与 OAuth2 均由独立 Bifrost Gateway 统一托管，Hub 与沙箱均不保存明文密钥
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigateTelemetry("l3")}
              className="hc-btn hc-btn-sm"
            >
              <Activity className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span>L3 趋势图表</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSync()}
              className="hc-btn hc-btn-sm"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} strokeWidth={1.7} />
              <span>同步到沙箱</span>
            </button>
            {agentGateway?.uiPublicUrl && (
              <a
                href={agentGateway.uiPublicUrl}
                target="_blank"
                rel="noreferrer"
                className="hc-btn hc-btn-primary hc-btn-sm no-underline"
              >
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>Bifrost 控制台</span>
              </a>
            )}
          </div>
        </div>

        {callableModels.length === 0 ? (
          <div
            className="rounded-lg border border-dashed py-8 text-center text-xs"
            style={{ borderColor: "var(--hc-border-strong)", color: "var(--hc-text-3)" }}
          >
            {agentGateway?.error || "尚未检测到可调用的网关模型"}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {callableModels.map((m) => {
              const { shortName, vendor } = splitModelVendor(m.id, m.ownedBy);
              const stat = matchModelMetric(m.id, modelMetrics);
              const tok = stat
                ? stat.inputTokens + stat.cacheReadTokens + stat.outputTokens
                : 0;
              return (
                <div
                  key={m.id}
                  title={m.id}
                  className="flex flex-col gap-1.5 rounded-lg px-3.5 py-2.5"
                  style={{
                    background: "var(--hc-bg)",
                    border: "1px solid var(--hc-border)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="hc-mono truncate text-[12px] font-medium" style={{ color: "var(--hc-text)" }}>
                      {shortName}
                    </span>
                    <span className="hc-tag shrink-0">{vendor}</span>
                  </div>
                  <div
                    className="hc-mono flex items-center justify-between text-[10.5px]"
                    style={{ color: "var(--hc-text-3)" }}
                  >
                    <span>
                      {stat?.ttftP95Sec != null ? `TTFT ${stat.ttftP95Sec}s` : "TTFT —"}
                      {stat?.tpotP95Ms != null ? ` · ${stat.tpotP95Ms}ms/t` : ""}
                    </span>
                    <span>
                      {tok > 0 ? `${fmtTokens(tok)} tok` : "待调用"}
                      {stat && stat.costUsd > 0 ? ` · ${fmtUsd(stat.costUsd)}` : ""}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom 2-column: Model Breakdown Table + Zero-Trust Governance */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="hc-card overflow-hidden lg:col-span-7">
          <div className="px-[18px] py-3.5" style={{ borderBottom: "1px solid var(--hc-border)" }}>
            <h2 className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--hc-text)" }}>
              模型级性能与成本拆解
            </h2>
            <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--hc-text-3)" }}>
              按模型汇总 Input / Cache Read / Output Token、TTFT 与美元费用
            </p>
          </div>
          {modelMetrics.length === 0 ? (
            <div className="py-10 text-center text-xs" style={{ color: "var(--hc-text-3)" }}>
              尚无模型级指标采样；发起一次云端对话后将实时统计
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="hc-table">
                <thead>
                  <tr>
                    <th>模型</th>
                    <th>Input / Cache</th>
                    <th>Output</th>
                    <th>TTFT P95</th>
                    <th style={{ textAlign: "right" }}>成本</th>
                  </tr>
                </thead>
                <tbody>
                  {modelMetrics.map((m) => (
                    <tr key={`${m.provider}-${m.model}`}>
                      <td>
                        <div className="hc-mono text-[12px] font-medium" style={{ color: "var(--hc-text)" }}>
                          {m.model}
                        </div>
                        <div className="text-[10.5px]" style={{ color: "var(--hc-text-3)" }}>
                          {m.provider}
                        </div>
                      </td>
                      <td className="hc-mono text-xs">
                        <span>{fmtTokens(m.inputTokens)}</span>
                        {m.cacheReadTokens > 0 && (
                          <span style={{ color: "var(--hc-ok)" }}> / {fmtTokens(m.cacheReadTokens)}</span>
                        )}
                      </td>
                      <td className="hc-mono text-xs">{fmtTokens(m.outputTokens)}</td>
                      <td className="hc-mono text-xs">
                        {m.ttftP95Sec != null ? `${m.ttftP95Sec}s` : "—"}
                      </td>
                      <td className="hc-mono text-xs" style={{ textAlign: "right", color: "var(--hc-text)" }}>
                        {fmtUsd(m.costUsd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Zero-Trust Gateway Governance */}
        <div className="hc-card flex flex-col gap-3 px-[18px] py-4 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--hc-text)" }}>
                零信任网关治理
              </h2>
              <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--hc-text-3)" }}>
                统一模型出口、协议端点与限流保护策略
              </p>
            </div>
            <ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={1.7} style={{ color: "var(--hc-ok)" }} />
          </div>

          <div className="divide-y text-xs" style={{ borderColor: "var(--hc-border)" }}>
            <div className="flex items-center justify-between gap-2 py-2.5 first:pt-0.5" style={{ borderColor: "var(--hc-border)" }}>
              <span style={{ color: "var(--hc-text-2)" }}>密钥托管架构</span>
              <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: "var(--hc-text)" }}>
                <span className="hc-sdot hc-sdot-ok" />
                <span>纯网关零密钥</span>
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5" style={{ borderColor: "var(--hc-border)" }}>
              <span style={{ color: "var(--hc-text-2)" }}>OpenAI 兼容入口</span>
              <span className="hc-mono truncate text-[11px]" style={{ color: "var(--hc-text)" }}>
                {agentGateway?.endpoints?.openaiBaseUrl || "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5" style={{ borderColor: "var(--hc-border)" }}>
              <span style={{ color: "var(--hc-text-2)" }}>Anthropic 兼容入口</span>
              <span className="hc-mono truncate text-[11px]" style={{ color: "var(--hc-text)" }}>
                {agentGateway?.endpoints?.anthropicBaseUrl || "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5" style={{ borderColor: "var(--hc-border)" }}>
              <span style={{ color: "var(--hc-text-2)" }}>集中 MCP OAuth2 入口</span>
              <span className="hc-mono truncate text-[11px]" style={{ color: "var(--hc-text)" }}>
                {agentGateway?.endpoints?.mcpUrl || "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5" style={{ borderColor: "var(--hc-border)" }}>
              <span style={{ color: "var(--hc-text-2)" }}>租户限流阈值</span>
              <span className="hc-mono" style={{ color: "var(--hc-text)" }}>
                {usage?.rateLimitRpm ?? 60} RPM
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 py-2.5 last:pb-0.5" style={{ borderColor: "var(--hc-border)" }}>
              <span style={{ color: "var(--hc-text-2)" }}>网关活跃 / 异常请求</span>
              <span className="hc-mono" style={{ color: "var(--hc-text)" }}>
                {slo?.gatewayActiveRequests ?? 0} / {slo?.gatewayShedRequests ?? 0}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
