import type { SandboxStatus } from "../api/types";

const CONFIG: Record<SandboxStatus, { label: string; dot: string; muted?: boolean }> = {
  running: { label: "运行中", dot: "hc-sdot-ok" },
  paused: { label: "休眠中", dot: "hc-sdot-warn" },
  waking: { label: "唤醒中", dot: "hc-sdot-warn" },
  provisioning: { label: "创建中", dot: "hc-sdot-warn" },
  terminated: { label: "已销毁", dot: "hc-sdot-muted", muted: true },
  error: { label: "异常", dot: "hc-sdot-err" },
};

export function StatusBadge({ status }: { status: SandboxStatus }) {
  const c = CONFIG[status] ?? CONFIG.error;
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs"
      style={{
        color: c.muted ? "var(--hc-text-3)" : "var(--hc-text)",
        fontWeight: c.muted ? 400 : 500,
      }}
    >
      <span className={`hc-sdot ${c.dot}`} />
      <span>{c.label}</span>
    </span>
  );
}
