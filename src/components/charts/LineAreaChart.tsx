import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { TimeSeriesLine } from "../../api/types";

const SERIES_COLORS = [
  "var(--hc-c1)",
  "var(--hc-c2)",
  "var(--hc-c3)",
  "var(--hc-c4)",
  "var(--hc-c5)",
  "var(--hc-text-2)",
];

export interface LineAreaChartProps {
  title: string;
  subtitle?: string;
  series: TimeSeriesLine[];
  height?: number;
  unit?: string;
  /** Fill translucent area under the first series (or all if single) */
  area?: boolean;
  /** Index of series to render as dashed threshold/reference line */
  dashedIndices?: number[];
  /** Custom value formatter for axis & tooltip */
  formatValue?: (val: number) => string;
  emptyText?: string;
}

function defaultFormat(v: number, unit?: string): string {
  const abs = Math.abs(v);
  let str: string;
  if (abs === 0) str = "0";
  else if (abs >= 1000) str = `${(v / 1000).toFixed(1)}k`;
  else if (abs >= 100) str = v.toFixed(0);
  else if (abs >= 10) str = v.toFixed(1);
  else str = v.toFixed(2).replace(/\.?0+$/, "");
  return unit ? `${str} ${unit}` : str;
}

function formatTickTime(epochSec: number): string {
  const d = new Date(epochSec * 1000);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
}

export function LineAreaChart({
  title,
  subtitle,
  series,
  height = 176,
  unit,
  area = true,
  dashedIndices = [],
  formatValue,
  emptyText = "当前时间窗暂无样本数据",
}: LineAreaChartProps) {
  const uid = useId().replace(/:/g, "");
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(460);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 80) setWidth(Math.round(w));
    });
    ro.observe(el);
    setWidth(Math.max(240, Math.round(el.getBoundingClientRect().width)));
    return () => ro.disconnect();
  }, []);

  const fmt = (v: number) => (formatValue ? formatValue(v) : defaultFormat(v, unit));

  const parsed = useMemo(() => {
    const valid = series.filter((s) => s.points && s.points.length > 0);
    if (valid.length === 0) {
      return null;
    }

    // Collect union sorted timestamps
    const tsSet = new Set<number>();
    let minVal = Number.POSITIVE_INFINITY;
    let maxVal = Number.NEGATIVE_INFINITY;
    for (const s of valid) {
      for (const [t, v] of s.points) {
        tsSet.add(t);
        if (v < minVal) minVal = v;
        if (v > maxVal) maxVal = v;
      }
    }
    const timestamps = Array.from(tsSet).sort((a, b) => a - b);
    const tMin = timestamps[0];
    const tMax = timestamps[timestamps.length - 1];

    // Always baseline at 0 for operational metrics unless negative values exist
    const yMin = minVal < 0 ? minVal * 1.1 : 0;
    let yMax = maxVal <= 0 ? 1 : maxVal * 1.15;
    if (yMax - yMin < 1e-6) yMax = yMin + 1;

    // Build lookup map per series for hover snapping
    const lookups = valid.map((s) => {
      const m = new Map<number, number>();
      for (const [t, v] of s.points) m.set(t, v);
      return m;
    });

    return { valid, timestamps, tMin, tMax, yMin, yMax, lookups };
  }, [series]);

  const pad = { top: 10, right: 12, bottom: 24, left: 46 };
  const plotW = Math.max(40, width - pad.left - pad.right);
  const plotH = Math.max(40, height - pad.top - pad.bottom);

  const xOf = (t: number) => {
    if (!parsed) return pad.left;
    const span = parsed.tMax - parsed.tMin;
    if (span <= 0) return pad.left + plotW / 2;
    return pad.left + ((t - parsed.tMin) / span) * plotW;
  };

  const yOf = (v: number) => {
    if (!parsed) return pad.top + plotH;
    const span = parsed.yMax - parsed.yMin;
    const ratio = (v - parsed.yMin) / span;
    return pad.top + plotH - Math.max(0, Math.min(1, ratio)) * plotH;
  };

  const yTicks = useMemo(() => {
    if (!parsed) return [];
    const steps = 3;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const val = parsed.yMin + ((parsed.yMax - parsed.yMin) * i) / steps;
      return { val, y: yOf(val) };
    });
  }, [parsed, plotH]);

  const xTicks = useMemo(() => {
    if (!parsed || parsed.timestamps.length === 0) return [];
    const ts = parsed.timestamps;
    if (ts.length === 1) return [{ t: ts[0], x: xOf(ts[0]) }];
    const count = Math.min(4, ts.length);
    const idxs: number[] = [];
    for (let i = 0; i < count; i++) {
      idxs.push(Math.round((i * (ts.length - 1)) / (count - 1)));
    }
    return Array.from(new Set(idxs)).map((idx) => ({
      t: ts[idx],
      x: xOf(ts[idx]),
    }));
  }, [parsed, plotW]);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!parsed || parsed.timestamps.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    let bestIdx = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    parsed.timestamps.forEach((t, i) => {
      const dist = Math.abs(xOf(t) - mx);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    });
    setHoverIdx(bestIdx);
  };

  const hoveredTime =
    parsed && hoverIdx !== null && parsed.timestamps[hoverIdx] !== undefined
      ? parsed.timestamps[hoverIdx]
      : null;

  return (
    <div className="hc-card flex flex-col gap-2.5 px-[18px] py-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[13px] font-semibold tracking-tight" style={{ color: "var(--hc-text)" }}>
            {title}
          </h3>
          {subtitle && (
            <p className="mt-0.5 text-[11px]" style={{ color: "var(--hc-text-3)" }}>
              {subtitle}
            </p>
          )}
        </div>

        {/* Compact legend with latest value */}
        {parsed && (
          <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
            {parsed.valid.map((s, idx) => {
              const color = SERIES_COLORS[idx % SERIES_COLORS.length];
              const lastPt = s.points[s.points.length - 1];
              const isDashed = dashedIndices.includes(idx);
              return (
                <div key={`${s.label}-${idx}`} className="flex items-center gap-1.5 text-[11px]">
                  <span
                    className="inline-block h-[2px] w-2.5 shrink-0"
                    style={{
                      background: isDashed ? "transparent" : color,
                      borderTop: isDashed ? `1.5px dashed ${color}` : undefined,
                    }}
                  />
                  <span className="max-w-[118px] truncate" style={{ color: "var(--hc-text-2)" }} title={s.label}>
                    {s.label}
                  </span>
                  {lastPt && (
                    <span className="hc-mono font-medium" style={{ color: "var(--hc-text)" }}>
                      {fmt(lastPt[1])}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div ref={wrapRef} className="relative w-full" style={{ height }}>
        {!parsed ? (
          <div
            className="flex h-full items-center justify-center rounded-lg border border-dashed text-xs"
            style={{ borderColor: "var(--hc-border)", color: "var(--hc-text-3)" }}
          >
            {emptyText}
          </div>
        ) : (
          <>
            <svg
              width={width}
              height={height}
              className="block select-none overflow-visible"
              onMouseMove={handleMouseMove}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <defs>
                {parsed.valid.map((_, idx) => {
                  const color = SERIES_COLORS[idx % SERIES_COLORS.length];
                  return (
                    <linearGradient
                      key={idx}
                      id={`grad-${uid}-${idx}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={color} stopOpacity="0.18" />
                      <stop offset="100%" stopColor={color} stopOpacity="0.0" />
                    </linearGradient>
                  );
                })}
              </defs>

              {/* Horizontal Gridlines & Y Labels */}
              {yTicks.map((tk, i) => (
                <g key={i}>
                  <line
                    x1={pad.left}
                    y1={tk.y}
                    x2={pad.left + plotW}
                    y2={tk.y}
                    stroke="var(--hc-grid)"
                    strokeWidth="1"
                  />
                  <text
                    x={pad.left - 8}
                    y={tk.y + 3.5}
                    textAnchor="end"
                    fill="var(--hc-text-3)"
                    fontSize="10"
                    className="hc-mono"
                  >
                    {defaultFormat(tk.val)}
                  </text>
                </g>
              ))}

              {/* X Axis Ticks */}
              {xTicks.map((tk, i) => (
                <text
                  key={i}
                  x={tk.x}
                  y={height - 5}
                  textAnchor={i === 0 ? "start" : i === xTicks.length - 1 ? "end" : "middle"}
                  fill="var(--hc-text-3)"
                  fontSize="10"
                  className="hc-mono"
                >
                  {formatTickTime(tk.t)}
                </text>
              ))}

              {/* Series Paths */}
              {parsed.valid.map((s, idx) => {
                const color = SERIES_COLORS[idx % SERIES_COLORS.length];
                const isDashed = dashedIndices.includes(idx);
                const coords = s.points.map(([t, v]) => [xOf(t), yOf(v)] as const);
                if (coords.length === 0) return null;

                const lineD = coords
                  .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
                  .join(" ");

                const showArea = area && !isDashed && idx === 0 && coords.length > 1;
                const areaD = showArea
                  ? `${lineD} L${coords[coords.length - 1][0].toFixed(1)},${(pad.top + plotH).toFixed(1)} L${coords[0][0].toFixed(1)},${(pad.top + plotH).toFixed(1)} Z`
                  : null;

                return (
                  <g key={idx}>
                    {areaD && <path d={areaD} fill={`url(#grad-${uid}-${idx})`} />}
                    {coords.length > 1 ? (
                      <path
                        d={lineD}
                        fill="none"
                        stroke={color}
                        strokeWidth={isDashed ? 1.4 : 1.75}
                        strokeDasharray={isDashed ? "4 3" : undefined}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    ) : (
                      <circle cx={coords[0][0]} cy={coords[0][1]} r="3" fill={color} />
                    )}
                  </g>
                );
              })}

              {/* Interactive Crosshair & Dots */}
              {hoveredTime !== null && (
                <g>
                  <line
                    x1={xOf(hoveredTime)}
                    y1={pad.top}
                    x2={xOf(hoveredTime)}
                    y2={pad.top + plotH}
                    stroke="var(--hc-border-strong)"
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                  {parsed.valid.map((_, idx) => {
                    const v = parsed.lookups[idx].get(hoveredTime);
                    if (v === undefined) return null;
                    const color = SERIES_COLORS[idx % SERIES_COLORS.length];
                    return (
                      <circle
                        key={idx}
                        cx={xOf(hoveredTime)}
                        cy={yOf(v)}
                        r="3.2"
                        fill="var(--hc-surface)"
                        stroke={color}
                        strokeWidth="2"
                      />
                    );
                  })}
                </g>
              )}
            </svg>

            {/* Hover Tooltip */}
            {hoveredTime !== null && (
              <div
                className="pointer-events-none absolute top-1 z-20 rounded-lg px-2.5 py-1.5 text-[11px] shadow-lg"
                style={{
                  left: xOf(hoveredTime) > width * 0.62 ? undefined : Math.min(width - 170, Math.max(pad.left, xOf(hoveredTime) + 10)),
                  right: xOf(hoveredTime) > width * 0.62 ? Math.max(8, width - xOf(hoveredTime) + 10) : undefined,
                  background: "var(--hc-surface-2)",
                  border: "1px solid var(--hc-border-strong)",
                  color: "var(--hc-text)",
                }}
              >
                <div className="hc-mono mb-1 text-[10px]" style={{ color: "var(--hc-text-3)" }}>
                  {formatTickTime(hoveredTime)}
                </div>
                <div className="flex flex-col gap-0.5">
                  {parsed.valid.map((s, idx) => {
                    const v = parsed.lookups[idx].get(hoveredTime);
                    if (v === undefined) return null;
                    return (
                      <div key={idx} className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-1.5">
                          <span
                            className="inline-block h-1.5 w-1.5 rounded-full"
                            style={{ background: SERIES_COLORS[idx % SERIES_COLORS.length] }}
                          />
                          <span className="max-w-[110px] truncate" style={{ color: "var(--hc-text-2)" }}>
                            {s.label}
                          </span>
                        </span>
                        <span className="hc-mono font-medium">{fmt(v)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
