import { X } from "lucide-react";

interface Props {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "确认销毁",
  busy = false,
  onCancel,
  onConfirm,
}: Props) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "var(--hc-backdrop)", backdropFilter: "blur(2px)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        className="w-full max-w-sm rounded-xl p-5"
        style={{
          background: "var(--hc-surface)",
          border: "1px solid var(--hc-border-strong)",
          boxShadow: "0 24px 56px rgba(0, 0, 0, 0.36)",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: "var(--hc-text)" }}>
              {title}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed" style={{ color: "var(--hc-text-2)" }}>
              {description}
            </p>
          </div>
          <button
            type="button"
            className="hc-icon-btn"
            onClick={onCancel}
            disabled={busy}
            aria-label="关闭"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="hc-btn" onClick={onCancel} disabled={busy}>
            取消
          </button>
          <button
            type="button"
            className="hc-btn hc-btn-danger"
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "处理中..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
