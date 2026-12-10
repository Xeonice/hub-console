import { useState } from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, Radio, ShieldAlert, X } from "lucide-react";
import type { ObservabilitySummary } from "../api/types";

interface Props {
  open: boolean;
  observability: ObservabilitySummary | null | undefined;
  prometheusUrl?: string;
  onClose: () => void;
}

export function AlertDrawer({ open, observability, prometheusUrl, onClose }: Props) {
  const [section, setSection] = useState<"alerts" | "targets">("alerts");

  if (!open) return null;

  const alerts = observability?.alerts;
  const targets = observability?.targets;
  const available = observability?.available ?? false;

  const groupedAlerts = ["L1", "L2", "L3"].map((layer) => ({
    layer,
    label:
      layer === "L1"
        ? "L1 · 沙箱生命周期与暖池"
        : layer === "L2"
          ? "L2 · 容器资源与 K8s 健康"
          : "L3 · 控制面与 GenAI 网关",
    items: (alerts?.items || []).filter((a) => a.layer === layer),
  }));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      style={{ background: "var(--hc-backdrop)" }}
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-[460px] flex-col shadow-2xl"
        style={{
          background: "var(--hc-surface)",
          borderLeft: "1px solid var(--hc-border)",
          color: "var(--hc-text)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div
          className="flex items-center justify-between gap-3 px-5 py-4"
          style={{ borderBottom: "1px solid var(--hc-border)" }}
        >
          <div className="min-w-0">
            <h2 className="text-[14px] font-semibold tracking-tight">告警规则与采集目标</h2>
            <p className="mt-0.5 text-[11.5px]" style={{ color: "var(--hc-text-3)" }}>
              实时聚合 Prometheus 规则评估与 Scrape 探针状态
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {prometheusUrl && (
              <a
                href={`${prometheusUrl.replace(/\/+$/, "")}/alerts`}
                target="_blank"
                rel="noreferrer"
                className="hc-btn hc-btn-sm no-underline"
              >
                <ExternalLink className="h-3 w-3" strokeWidth={1.8} />
                <span>Prometheus</span>
              </a>
            )}
            <button type="button" onClick={onClose} className="hc-icon-btn" aria-label="关闭抽屉">
              <X className="h-4 w-4" strokeWidth={1.7} />
            </button>
          </div>
        </div>

        {/* Status Summary Strip */}
        <div
          className="grid grid-cols-3 gap-2 px-5 py-3"
          style={{ borderBottom: "1px solid var(--hc-border)", background: "var(--hc-surface-2)" }}
        >
          <div className="rounded-lg px-2.5 py-2" style={{ background: "var(--hc-surface)", border: "1px solid var(--hc-border)" }}>
            <div className="text-[10.5px]" style={{ color: "var(--hc-text-3)" }}>Firing 告警</div>
            <div
              className="hc-mono mt-0.5 text-[16px] font-semibold"
              style={{ color: (alerts?.firing ?? 0) > 0 ? "var(--hc-err)" : "var(--hc-ok)" }}
            >
              {alerts?.firing ?? 0}
            </div>
          </div>
          <div className="rounded-lg px-2.5 py-2" style={{ background: "var(--hc-surface)", border: "1px solid var(--hc-border)" }}>
            <div className="text-[10.5px]" style={{ color: "var(--hc-text-3)" }}>规则总数</div>
            <div className="hc-mono mt-0.5 text-[16px] font-semibold" style={{ color: "var(--hc-text)" }}>
              {alerts?.total ?? 0}
            </div>
          </div>
          <div className="rounded-lg px-2.5 py-2" style={{ background: "var(--hc-surface)", border: "1px solid var(--hc-border)" }}>
            <div className="text-[10.5px]" style={{ color: "var(--hc-text-3)" }}>采集探针 UP</div>
            <div className="hc-mono mt-0.5 text-[16px] font-semibold" style={{ color: "var(--hc-text)" }}>
              {targets?.up ?? 0}
              <span className="text-xs font-normal" style={{ color: "var(--hc-text-3)" }}>
                /{targets?.total ?? 0}
              </span>
            </div>
          </div>
        </div>

        {/* Segmented Switcher */}
        <div className="px-5 pt-3">
          <div className="hc-seg grid w-full grid-cols-2">
            <button
              type="button"
              onClick={() => setSection("alerts")}
              className={`hc-seg-btn ${section === "alerts" ? "active" : ""}`}
            >
              <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span>告警规则 ({alerts?.total ?? 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setSection("targets")}
              className={`hc-seg-btn ${section === "targets" ? "active" : ""}`}
            >
              <Radio className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span>采集目标 ({targets?.up ?? 0}/{targets?.total ?? 0})</span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {!available ? (
            <div
              className="rounded-lg border border-dashed px-4 py-10 text-center text-xs"
              style={{ borderColor: "var(--hc-border-strong)", color: "var(--hc-text-3)" }}
            >
              <AlertTriangle className="mx-auto mb-2 h-5 w-5" style={{ color: "var(--hc-warn)" }} />
              <div>Prometheus 内部聚合暂不可用</div>
              {observability?.error && (
                <div className="hc-mono mt-1 text-[11px]">{observability.error}</div>
              )}
            </div>
          ) : section === "alerts" ? (
            <div className="space-y-4">
              {groupedAlerts.map((group) => (
                <div key={group.layer} className="space-y-1.5">
                  <div className="text-[11px] font-semibold" style={{ color: "var(--hc-text-3)" }}>
                    {group.label} ({group.items.length})
                  </div>
                  <div
                    className="divide-y rounded-lg"
                    style={{ border: "1px solid var(--hc-border)", background: "var(--hc-bg)" }}
                  >
                    {group.items.length === 0 ? (
                      <div className="px-3 py-3 text-xs" style={{ color: "var(--hc-text-3)" }}>
                        无规则
                      </div>
                    ) : (
                      group.items.map((rule) => {
                        const isFiring = rule.state === "firing";
                        const isPending = rule.state === "pending";
                        return (
                          <div
                            key={`${rule.group}-${rule.name}`}
                            className="flex flex-col gap-1 px-3 py-2.5"
                            style={{ borderColor: "var(--hc-border)" }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <span
                                  className={`hc-sdot ${
                                    isFiring
                                      ? "hc-sdot-err"
                                      : isPending
                                        ? "hc-sdot-warn"
                                        : "hc-sdot-ok"
                                  }`}
                                />
                                <span
                                  className="hc-mono truncate text-[12px] font-medium"
                                  style={{ color: "var(--hc-text)" }}
                                >
                                  {rule.name}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <span className="hc-tag hc-mono">{rule.severity}</span>
                                <span
                                  className="hc-mono text-[10.5px] font-medium"
                                  style={{
                                    color: isFiring
                                      ? "var(--hc-err)"
                                      : isPending
                                        ? "var(--hc-warn)"
                                        : "var(--hc-text-3)",
                                  }}
                                >
                                  {isFiring ? "FIRING" : isPending ? "PENDING" : "OK"}
                                </span>
                              </div>
                            </div>
                            {rule.summary && (
                              <div className="pl-3.5 text-[11px]" style={{ color: "var(--hc-text-3)" }}>
                                {rule.summary}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div
              className="divide-y rounded-lg"
              style={{ border: "1px solid var(--hc-border)", background: "var(--hc-bg)" }}
            >
              {(targets?.items || []).map((t) => {
                const up = t.health === "up";
                return (
                  <div
                    key={`${t.job}-${t.instance}`}
                    className="flex items-center justify-between gap-3 px-3 py-2.5"
                    style={{ borderColor: "var(--hc-border)" }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {up ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--hc-ok)" }} />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--hc-err)" }} />
                        )}
                        <span className="hc-mono truncate text-[12px] font-medium" style={{ color: "var(--hc-text)" }}>
                          {t.job}
                        </span>
                        <span className="hc-tag">{t.layer}</span>
                      </div>
                      <div className="hc-mono mt-0.5 truncate pl-5 text-[10.5px]" style={{ color: "var(--hc-text-3)" }}>
                        {t.instance}
                      </div>
                      {t.lastError && (
                        <div className="mt-1 pl-5 text-[10.5px]" style={{ color: "var(--hc-err)" }}>
                          {t.lastError}
                        </div>
                      )}
                    </div>
                    <div className="hc-mono shrink-0 text-right text-[11px]" style={{ color: "var(--hc-text-2)" }}>
                      {t.lastScrapeDurationMs.toFixed(1)} ms
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
