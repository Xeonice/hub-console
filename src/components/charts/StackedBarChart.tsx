import { useState } from "react";
import type { ModelMetric } from "../../api/types";

interface Props {
  title: string;
  subtitle?: string;
  models: ModelMetric[];
  emptyText?: string;
}

function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export function StackedBarChart({
  title,
  subtitle,
  models,
  emptyText = "尚未捕获到模型 Token 消耗记录",
}: Props) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const nonEmpty = models.filter(
    (m) => m.inputTokens + m.cacheReadTokens + m.outputTokens > 0,
  );
  const maxTotal = Math.max(
    1,
    ...nonEmpty.map((m) => m.inputTokens + m.cacheReadTokens + m.outputTokens),
  );

  return (
    <div className="hc-card flex flex-col gap-3 px-[18px] py-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--hc-text)" }}>
            {title}
          </h3>
          {subtitle && (
            <p className="mt-0.5 text-[11px]" style={{ color: "var(--hc-text-3)" }}>
              {subtitle}
            </p>
          )}
        </div>

        <div className="flex items-center gap-3 text-[11px]" style={{ color: "var(--hc-text-2)" }}>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-[2px]" style={{ background: "var(--hc-c1)" }} />
            Input
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-[2px]" style={{ background: "var(--hc-c2)" }} />
            Cache Read
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-[2px]" style={{ background: "var(--hc-c3)" }} />
            Output
          </span>
        </div>
      </div>

      {nonEmpty.length === 0 ? (
        <div
          className="flex h-[176px] items-center justify-center rounded-lg border border-dashed text-xs"
          style={{ borderColor: "var(--hc-border)", color: "var(--hc-text-3)" }}
        >
          {emptyText}
        </div>
      ) : (
        <div className="flex flex-col gap-3 py-1">
          {nonEmpty.slice(0, 6).map((m, idx) => {
            const total = m.inputTokens + m.cacheReadTokens + m.outputTokens;
            const barWidthPct = Math.max(4, (total / maxTotal) * 100);
            const inPct = (m.inputTokens / total) * 100;
            const cachePct = (m.cacheReadTokens / total) * 100;
            const outPct = (m.outputTokens / total) * 100;
            const isHover = hoveredIdx === idx;
            return (
              <div
                key={`${m.provider}-${m.model}`}
                className="relative flex flex-col gap-1.5 rounded-md px-2 py-1.5 transition"
                style={{
                  background: isHover ? "var(--hc-surface-2)" : "transparent",
                }}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="hc-mono truncate font-medium" style={{ color: "var(--hc-text)" }}>
                      {m.model}
                    </span>
                    <span className="hc-tag">{m.provider}</span>
                  </div>
                  <div className="hc-mono flex shrink-0 items-center gap-2.5 text-[11px]" style={{ color: "var(--hc-text-2)" }}>
                    <span>{fmtTokens(total)} tok</span>
                    {m.costUsd > 0 && (
                      <span style={{ color: "var(--hc-text-3)" }}>
                        ${m.costUsd < 0.01 ? m.costUsd.toFixed(5) : m.costUsd.toFixed(3)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Native SVG Stacked Bar */}
                <svg width="100%" height="10" className="block overflow-hidden rounded-[3px]">
                  <rect x="0" y="0" width="100%" height="10" fill="var(--hc-bar-track)" rx="3" />
                  <svg x="0" y="0" width={`${barWidthPct}%`} height="10">
                    <rect
                      x="0%"
                      y="0"
                      width={`${inPct}%`}
                      height="10"
                      fill="var(--hc-c1)"
                    />
                    <rect
                      x={`${inPct}%`}
                      y="0"
                      width={`${cachePct}%`}
                      height="10"
                      fill="var(--hc-c2)"
                    />
                    <rect
                      x={`${inPct + cachePct}%`}
                      y="0"
                      width={`${outPct}%`}
                      height="10"
                      fill="var(--hc-c3)"
                    />
                  </svg>
                </svg>

                <div
                  className="hc-mono flex items-center justify-between text-[10.5px]"
                  style={{ color: "var(--hc-text-3)" }}
                >
                  <span>
                    In {fmtTokens(m.inputTokens)} · Cache {fmtTokens(m.cacheReadTokens)} · Out {fmtTokens(m.outputTokens)}
                  </span>
                  <span>
                    {m.ttftP95Sec !== null ? `TTFT ${m.ttftP95Sec}s` : ""}
                    {m.ttftP95Sec !== null && m.tpotP95Ms !== null ? " · " : ""}
                    {m.tpotP95Ms !== null ? `TPOT ${m.tpotP95Ms}ms` : ""}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
