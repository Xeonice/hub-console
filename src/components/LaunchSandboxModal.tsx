import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import type {
  CreateSessionRequest,
  SchedulingPolicy,
  WorkspaceSnapshotSummary,
} from "../api/types";

interface Props {
  open: boolean;
  onClose: () => void;
  workspaces: WorkspaceSnapshotSummary[];
  defaultPolicy: SchedulingPolicy;
  initialWorkspaceId?: string;
  onSubmit: (req: CreateSessionRequest, idempotencyKey: string) => Promise<void>;
}

const POLICIES: Array<{ id: SchedulingPolicy; title: string; desc: string }> = [
  { id: "busy_fork", title: "busy_fork", desc: "空载复用，忙时分叉" },
  { id: "dedicated", title: "dedicated", desc: "1:1 强制独占沙箱" },
  { id: "reuse_workspace", title: "reuse", desc: "复用同工作区实例" },
];

export function LaunchSandboxModal({
  open,
  onClose,
  workspaces,
  defaultPolicy,
  initialWorkspaceId,
  onSubmit,
}: Props) {
  const [title, setTitle] = useState("");
  const [policy, setPolicy] = useState<SchedulingPolicy>(defaultPolicy);
  const [source, setSource] = useState<"empty" | "existing_volume" | "git">(
    initialWorkspaceId ? "existing_volume" : "empty",
  );
  const [workspaceId, setWorkspaceId] = useState(initialWorkspaceId || "");
  const [gitUrl, setGitUrl] = useState("");
  const [branch, setBranch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setPolicy(defaultPolicy);
    if (initialWorkspaceId) {
      setSource("existing_volume");
      setWorkspaceId(initialWorkspaceId);
    } else {
      setSource("empty");
      setWorkspaceId("");
    }
    setError("");
  }, [open, defaultPolicy, initialWorkspaceId]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    const idemKey = `console-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      await onSubmit(
        {
          workspaceMode: "cloud",
          title: title.trim() || undefined,
          schedulingPolicy: policy,
          idempotencyKey: idemKey,
          workspace:
            source === "existing_volume"
              ? { source: "existing_volume", workspaceId: workspaceId.trim() || undefined }
              : source === "git"
                ? { source: "git", gitUrl: gitUrl.trim(), branch: branch.trim() || undefined }
                : { source: "empty" },
          profileSync: { useCloudProfile: true },
        },
        idemKey,
      );
      setTitle("");
      setGitUrl("");
      setBranch("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "var(--hc-backdrop)", backdropFilter: "blur(2px)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        className="w-full max-w-[460px] rounded-xl p-5"
        style={{
          background: "var(--hc-surface)",
          border: "1px solid var(--hc-border-strong)",
          boxShadow: "0 24px 56px rgba(0, 0, 0, 0.36)",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold" style={{ color: "var(--hc-text)" }}>
              启动云端沙箱
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--hc-text-3)" }}>
              OpenKruise WarmPool 毫秒级认领，自动携带幂等键
            </p>
          </div>
          <button type="button" className="hc-icon-btn" onClick={onClose} aria-label="关闭">
            <X className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div>
            <div className="mb-1.5 text-xs font-medium" style={{ color: "var(--hc-text-2)" }}>
              调度策略
            </div>
            <div className="grid grid-cols-3 gap-2">
              {POLICIES.map((p) => {
                const selected = policy === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPolicy(p.id)}
                    className="rounded-lg p-2.5 text-left transition"
                    style={{
                      background: selected ? "var(--hc-brand-soft)" : "var(--hc-bg)",
                      border: `1px solid ${selected ? "var(--hc-brand)" : "var(--hc-border)"}`,
                    }}
                  >
                    <div className="hc-mono text-xs font-semibold" style={{ color: "var(--hc-text)" }}>
                      {p.title}
                    </div>
                    <div className="mt-0.5 text-[10.5px]" style={{ color: "var(--hc-text-3)" }}>
                      {p.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs" style={{ color: "var(--hc-text-2)" }}>
                实例名称
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="默认自动命名"
                className="hc-input"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs" style={{ color: "var(--hc-text-2)" }}>
                工作区来源
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as "empty" | "existing_volume" | "git")}
                className="hc-input"
              >
                <option value="empty">空白工作区</option>
                <option value="existing_volume">挂载快照卷</option>
                <option value="git">克隆 Git 仓库</option>
              </select>
            </div>
          </div>

          {source === "existing_volume" && (
            <div>
              <label className="mb-1 block text-xs" style={{ color: "var(--hc-text-2)" }}>
                工作区卷 ID
              </label>
              <input
                list="ws-snapshot-options"
                value={workspaceId}
                onChange={(e) => setWorkspaceId(e.target.value)}
                placeholder="输入或选择已有 ws_xxx"
                className="hc-input hc-mono"
              />
              <datalist id="ws-snapshot-options">
                {workspaces.map((w) => (
                  <option key={w.workspaceId} value={w.workspaceId} />
                ))}
              </datalist>
            </div>
          )}

          {source === "git" && (
            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label className="mb-1 block text-xs" style={{ color: "var(--hc-text-2)" }}>
                  Git 仓库地址
                </label>
                <input
                  value={gitUrl}
                  onChange={(e) => setGitUrl(e.target.value)}
                  placeholder="https://github.com/org/repo.git"
                  required
                  className="hc-input hc-mono"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs" style={{ color: "var(--hc-text-2)" }}>
                  分支
                </label>
                <input
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  placeholder="main"
                  className="hc-input hc-mono"
                />
              </div>
            </div>
          )}

          {error && (
            <div
              className="rounded-lg px-3 py-2 text-xs"
              style={{
                background: "var(--hc-err-soft)",
                border: "1px solid var(--hc-err)",
                color: "var(--hc-err)",
              }}
            >
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="hc-btn" disabled={submitting}>
              取消
            </button>
            <button type="submit" disabled={submitting} className="hc-btn hc-btn-primary">
              <Plus className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span>{submitting ? "调度中..." : "确认启动"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
