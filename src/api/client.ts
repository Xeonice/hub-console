import type {
  ConsoleConfigResponse,
  CreateSessionRequest,
  CreateSessionResponse,
  EventLogEntry,
  OpsOverviewResponse,
  SessionSummary,
  TelemetryLayer,
  TelemetryRange,
  TelemetryResponse,
  WorkspaceSnapshotSummary,
} from "./types";

const LS_HUB_URL = "hub_console_hub_url";
const LS_TOKEN = "hub_console_auth_token";

export interface ConnectionConfig {
  hubUrl: string;
  token: string;
}

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly requiredPerm?: string,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export function defaultHubUrl(): string {
  const envUrl = import.meta.env.VITE_HUB_URL as string | undefined;
  if (envUrl && envUrl.trim()) return envUrl.trim().replace(/\/+$/, "");
  if (typeof window !== "undefined") {
    const { protocol, hostname, port } = window.location;
    if (port === "3200" || port === "5173") {
      return `${protocol}//${hostname}:3100`;
    }
    return "";
  }
  return "http://127.0.0.1:3100";
}

export function loadConnectionConfig(): ConnectionConfig {
  const hubUrl = (localStorage.getItem(LS_HUB_URL) ?? defaultHubUrl()).replace(/\/+$/, "");
  const token = localStorage.getItem(LS_TOKEN) || (import.meta.env.VITE_DEFAULT_TOKEN as string) || "dev-user-token";
  return { hubUrl, token };
}

export function saveConnectionConfig(cfg: ConnectionConfig): void {
  localStorage.setItem(LS_HUB_URL, cfg.hubUrl.trim().replace(/\/+$/, ""));
  localStorage.setItem(LS_TOKEN, cfg.token.trim());
}

export class HubApiClient {
  constructor(private readonly cfg: ConnectionConfig) {}

  private url(path: string): string {
    return this.cfg.hubUrl ? `${this.cfg.hubUrl}${path}` : path;
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    skipAuth = false,
  ): Promise<T> {
    const headers = new Headers(init.headers);
    if (!skipAuth && this.cfg.token) {
      headers.set("Authorization", `Bearer ${this.cfg.token}`);
    }
    if (init.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    const res = await fetch(this.url(path), {
      ...init,
      headers,
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    if (text) {
      try {
        json = JSON.parse(text) as Record<string, unknown>;
      } catch {
        json = {};
      }
    }
    if (!res.ok) {
      const requiredPerm =
        typeof json.required_perm === "string" ? json.required_perm : undefined;
      const baseMsg =
        (typeof json.message === "string" && json.message) ||
        (typeof json.error === "string" && json.error) ||
        `HTTP ${res.status}`;
      const fullMsg = requiredPerm ? `${baseMsg} (需要权限: ${requiredPerm})` : baseMsg;
      throw new ApiRequestError(fullMsg, res.status, requiredPerm);
    }
    return json as T;
  }

  getConsoleConfig(): Promise<ConsoleConfigResponse> {
    return this.request<ConsoleConfigResponse>("/api/console/config", {}, true);
  }

  getOverview(): Promise<OpsOverviewResponse> {
    return this.request<OpsOverviewResponse>("/api/ops/overview");
  }

  listSessions(): Promise<{ sessions: SessionSummary[] }> {
    return this.request<{ sessions: SessionSummary[] }>("/api/sessions");
  }

  listWorkspaces(): Promise<{ workspaces: WorkspaceSnapshotSummary[] }> {
    return this.request<{ workspaces: WorkspaceSnapshotSummary[] }>("/api/workspaces");
  }

  getTelemetry(layer: TelemetryLayer, range: TelemetryRange): Promise<TelemetryResponse> {
    return this.request<TelemetryResponse>(
      `/api/ops/telemetry?layer=${encodeURIComponent(layer)}&range=${encodeURIComponent(range)}`,
    );
  }

  createSession(
    payload: CreateSessionRequest,
    idempotencyKey?: string,
  ): Promise<CreateSessionResponse> {
    return this.request<CreateSessionResponse>("/api/sessions", {
      method: "POST",
      headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
      body: JSON.stringify(payload),
    });
  }

  pauseSession(sessionId: string): Promise<{ status: string }> {
    return this.request(`/api/sessions/${encodeURIComponent(sessionId)}/pause`, {
      method: "POST",
    });
  }

  resumeSession(sessionId: string): Promise<{ status: string }> {
    return this.request(`/api/sessions/${encodeURIComponent(sessionId)}/resume`, {
      method: "POST",
    });
  }

  deleteSession(sessionId: string): Promise<{ status: string }> {
    return this.request(`/api/sessions/${encodeURIComponent(sessionId)}`, {
      method: "DELETE",
    });
  }

  triggerSnapshot(sessionId: string): Promise<{ ok: boolean; workspaceId: string }> {
    return this.request(`/api/sessions/${encodeURIComponent(sessionId)}/snapshot`, {
      method: "POST",
    });
  }

  getSessionEvents(sessionId: string, afterSeq = 0): Promise<{ sessionId: string; events: EventLogEntry[]; lastSeq: number }> {
    return this.request(`/api/sessions/${encodeURIComponent(sessionId)}/events?afterSeq=${afterSeq}`);
  }

  getProfile(): Promise<{ cordisYml: string; plugins: string[] }> {
    return this.request("/api/profile");
  }

  saveProfile(cordisYml: string): Promise<{ saved: boolean; strippedKeys: string[]; plugins: string[] }> {
    return this.request("/api/profile", {
      method: "PUT",
      body: JSON.stringify({ cordisYml, plugins: [] }),
    });
  }

  syncSandboxes(): Promise<{ synced: number; failed: number; gatewayModels?: number }> {
    return this.request("/api/llm/sync-sandboxes", { method: "POST" });
  }

  buildDirectDshUrl(sessionId: string): string {
    const base = this.cfg.hubUrl || window.location.origin;
    return `${base}/sessions/${encodeURIComponent(sessionId)}/?token=${encodeURIComponent(this.cfg.token)}`;
  }
}
