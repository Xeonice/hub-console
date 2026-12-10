import { useEffect, useState } from "react";
import { Save, X } from "lucide-react";
import type { HubApiClient } from "../api/client";

interface Props {
  open: boolean;
  api: HubApiClient;
  onClose: () => void;
  onToast: (msg: string, isError?: boolean) => void;
}

export function ProfileModal({ open, api, onClose, onToast }: Props) {
  const [cordisYml, setCordisYml] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    void api
      .getProfile()
      .then((p) => setCordisYml(p.cordisYml || "{}\n"))
      .catch(() => setCordisYml("{}\n"))
      .finally(() => setLoading(false));
  }, [open, api]);

  if (!open) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await api.saveProfile(cordisYml);
      const stripped = res.strippedKeys.length;
      onToast(
        stripped > 0
          ? `已脱敏保存云端配置（自动剥离 ${stripped} 个敏感字段）`
          : "云端配置已保存，新沙箱启动时自动挂载",
      );
      onClose();
    } catch (err) {
      onToast(`保存失败：${err instanceof Error ? err.message : String(err)}`, true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "var(--hc-backdrop)", backdropFilter: "blur(2px)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        className="w-full max-w-xl rounded-xl p-5"
        style={{
          background: "var(--hc-surface)",
          border: "1px solid var(--hc-border-strong)",
          boxShadow: "0 24px 56px rgba(0, 0, 0, 0.38)",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: "var(--hc-text)" }}>
              云端脱敏配置（cordis.yml）
            </h3>
            <p className="mt-1 text-xs" style={{ color: "var(--hc-text-3)" }}>
              Rust Hub 入库前会自动剥离 apiKey / token / secret / password 字段，保障零明文密钥落盘。
            </p>
          </div>
          <button type="button" className="hc-icon-btn" onClick={onClose} aria-label="关闭">
            <X className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>
        </div>

        <div className="mt-4">
          {loading ? (
            <div className="py-12 text-center text-xs" style={{ color: "var(--hc-text-3)" }}>
              正在读取云端配置...
            </div>
          ) : (
            <textarea
              value={cordisYml}
              onChange={(e) => setCordisYml(e.target.value)}
              rows={13}
              spellCheck={false}
              className="hc-textarea"
            />
          )}
        </div>

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="hc-btn" onClick={onClose} disabled={saving}>
            取消
          </button>
          <button
            type="button"
            className="hc-btn hc-btn-primary"
            onClick={() => void handleSave()}
            disabled={saving || loading}
          >
            <Save className="h-3.5 w-3.5" strokeWidth={1.7} />
            <span>{saving ? "保存中..." : "脱敏保存"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
