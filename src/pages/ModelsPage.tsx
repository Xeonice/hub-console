import { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import type { HubApiClient } from "../api/client";
import type {
  AgentGatewayStatus,
  CloudLlmProtocol,
  CloudLlmProviderView,
  TenantUsageSummary,
} from "../api/types";

interface Props {
  agentGateway: AgentGatewayStatus;
  providers: CloudLlmProviderView[];
  usage: TenantUsageSummary | null;
  api: HubApiClient;
  onRefresh: () => Promise<void>;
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

export function ModelsPage({ agentGateway, providers, usage, api, onRefresh, onToast }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [id, setId] = useState("custom-cloud");
  const [displayName, setDisplayName] = useState("Custom Provider");
  const [protocol, setProtocol] = useState<CloudLlmProtocol>("openai-completions");
  const [baseUrl, setBaseUrl] = useState("https://api.openai.com/v1");
  const [apiKey, setApiKey] = useState("");
  const [modelsText, setModelsText] = useState("gpt-5.4");
  const [isDefault, setIsDefault] = useState(false);
  const [busy, setBusy] = useState(false);

  const callableModels = (agentGateway?.models || []).filter((m) => !m.id.includes("*"));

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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const models = modelsText
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((mid) => ({ id: mid }));
      const res = await api.upsertProvider(id.trim(), {
        displayName: displayName.trim() || id.trim(),
        protocol,
        upstreamBaseUrl: baseUrl.trim(),
        apiKey: apiKey.trim() || undefined,
        models,
        defaultModelId: models[0]?.id || "",
        isDefault,
        enabled: true,
      });
      setApiKey("");
      setShowForm(false);
      onToast(`已加密保存至 Hub Vault 并同步 ${res.sandboxSync?.synced ?? 0} 个运行中沙箱`);
      await onRefresh();
    } catch (err) {
      onToast(`保存失败：${err instanceof Error ? err.message : String(err)}`, true);
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async (pid: string) => {
    setBusy(true);
    try {
      const res = await api.testProvider(pid);
      onToast(res.ok ? `${pid}：${res.message}` : `${pid}：${res.message}`, !res.ok);
    } catch (err) {
      onToast(`测试失败：${err instanceof Error ? err.message : String(err)}`, true);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (pid: string) => {
    setBusy(true);
    try {
      await api.deleteProvider(pid);
      onToast(`已删除兜底 Provider ${pid}`);
      await onRefresh();
    } catch (err) {
      onToast(`删除失败：${err instanceof Error ? err.message : String(err)}`, true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Primary: Standalone Agent Gateway */}
      <div className="hc-card flex flex-col gap-3.5 px-[18px] py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--hc-text)" }}>
                独立 Agent Gateway 模型池
              </h2>
              <span className="inline-flex items-center gap-1.5 text-[11.5px]" style={{ color: "var(--hc-text)" }}>
                <span className={`hc-sdot ${agentGateway?.healthy ? "hc-sdot-ok" : "hc-sdot-err"}`} />
                <span>
                  {agentGateway?.healthy ? `在线 · ${callableModels.length} 模型` : "未连通"}
                </span>
              </span>
            </div>
            <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--hc-text-3)" }}>
              代理出口 <span className="hc-mono">{agentGateway?.publicProxyUrl || ":8088"}</span> · 上游密钥由独立网关托管，沙箱零明文密钥
            </p>
          </div>

          <div className="flex items-center gap-2">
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
                <span>管理 Provider</span>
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
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {callableModels.map((m) => {
              const { shortName, vendor } = splitModelVendor(m.id, m.ownedBy);
              return (
                <div
                  key={m.id}
                  title={m.id}
                  className="flex items-center justify-between gap-2 rounded-lg px-3 py-2"
                  style={{
                    background: "var(--hc-bg)",
                    border: "1px solid var(--hc-border)",
                  }}
                >
                  <span className="hc-mono truncate text-[11.5px]" style={{ color: "var(--hc-text)" }}>
                    {shortName}
                  </span>
                  <span className="shrink-0 text-[10.5px]" style={{ color: "var(--hc-text-3)" }}>
                    {vendor}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Secondary: Hub Fallback Vault & Rate Limit */}
      <div className="hc-card flex flex-col gap-3 px-[18px] py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--hc-text)" }}>
              Hub 兜底密钥与限流配额
            </h2>
            <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--hc-text-3)" }}>
              AES-256-GCM 加密托管 · 当前租户限流 {usage?.rateLimitRpm ?? 60} RPM
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="hc-btn hc-btn-sm"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.7} />
            <span>{showForm ? "收起表单" : "新增兜底 Provider"}</span>
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={(e) => void handleSave(e)}
            className="grid grid-cols-1 gap-3 rounded-lg p-3.5 sm:grid-cols-2"
            style={{ background: "var(--hc-bg)", border: "1px solid var(--hc-border)" }}
          >
            <div>
              <label className="mb-1 block text-[11.5px]" style={{ color: "var(--hc-text-2)" }}>
                Provider ID
              </label>
              <input value={id} onChange={(e) => setId(e.target.value)} required className="hc-input hc-mono" />
            </div>
            <div>
              <label className="mb-1 block text-[11.5px]" style={{ color: "var(--hc-text-2)" }}>
                显示名称
              </label>
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="hc-input" />
            </div>
            <div>
              <label className="mb-1 block text-[11.5px]" style={{ color: "var(--hc-text-2)" }}>
                协议类型
              </label>
              <select
                value={protocol}
                onChange={(e) => setProtocol(e.target.value as CloudLlmProtocol)}
                className="hc-input"
              >
                <option value="openai-completions">openai-completions</option>
                <option value="openai-responses">openai-responses</option>
                <option value="deepseek-anthropic">deepseek-anthropic</option>
                <option value="anthropic-messages">anthropic-messages</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11.5px]" style={{ color: "var(--hc-text-2)" }}>
                Upstream Base URL
              </label>
              <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} required className="hc-input hc-mono" />
            </div>
            <div>
              <label className="mb-1 block text-[11.5px]" style={{ color: "var(--hc-text-2)" }}>
                API Key（仅加密存 Hub）
              </label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-..."
                className="hc-input hc-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11.5px]" style={{ color: "var(--hc-text-2)" }}>
                模型列表（逗号分隔）
              </label>
              <input value={modelsText} onChange={(e) => setModelsText(e.target.value)} className="hc-input hc-mono" />
            </div>
            <div className="flex items-center justify-between pt-1 sm:col-span-2">
              <label className="flex items-center gap-2 text-xs" style={{ color: "var(--hc-text-2)" }}>
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                />
                设为兜底默认模型
              </label>
              <button type="submit" disabled={busy} className="hc-btn hc-btn-primary hc-btn-sm">
                {busy ? "保存中..." : "加密保存"}
              </button>
            </div>
          </form>
        )}

        {providers.length > 0 && (
          <div className="divide-y" style={{ borderColor: "var(--hc-border)" }}>
            {providers.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                style={{ borderColor: "var(--hc-border)" }}
              >
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <span>{p.displayName}</span>
                    <span className="hc-tag hc-mono">{p.protocol}</span>
                    {p.isDefault && <span className="hc-tag">默认</span>}
                  </div>
                  <div className="hc-mono mt-0.5 text-[11px]" style={{ color: "var(--hc-text-3)" }}>
                    {p.upstreamBaseUrl} · {p.apiKeyPreview}
                  </div>
                </div>
                <div className="hc-act-group">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleTest(p.id)}
                    className="hc-act-btn primary-act"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.7} />
                    <span>测试连通</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete(p.id)}
                    className="hc-act-btn icon-only danger"
                    data-tip="删除"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.7} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="divide-y text-xs" style={{ borderColor: "var(--hc-border)" }}>
          <div className="flex items-center justify-between py-2 first:pt-0.5" style={{ borderColor: "var(--hc-border)" }}>
            <span style={{ color: "var(--hc-text-2)" }}>租户限流阈值</span>
            <span className="hc-mono" style={{ color: "var(--hc-text)" }}>
              {usage?.rateLimitRpm ?? 60} RPM
            </span>
          </div>
          <div className="flex items-center justify-between py-2 last:pb-0.5" style={{ borderColor: "var(--hc-border)" }}>
            <span style={{ color: "var(--hc-text-2)" }}>累计代理请求</span>
            <span className="hc-mono" style={{ color: "var(--hc-text)" }}>
              {usage?.totalRequests ?? 0} 次
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
