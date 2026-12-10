import type {
  CloudLlmProtocol,
  CreateSessionRequest,
  CreateSessionResponse,
  EventLogEntry,
  OpsOverviewResponse,
} from "./types";

const LS_HUB_URL = "hub_console_hub_url";
const LS_TOKEN = "hub_console_auth_token";

export interface ConnectionConfig {
  hubUrl: string;
  token: string;
}

export function defaultHubUrl(): string {
  const envUrl = import.meta.env.VITE_HUB_URL as string | undefined;
  if (envUrl && envUrl.trim()) return envUrl.trim().replace(/\/+$/, "");
  if (typeof window !== "undefined") {
    const { protocol, hostname, port } = window.location;
    // When served on :3200 (dev/standalone), talk directly to Rust Hub on :3100 on the same host
    if (port === "3200" || port === "5173") {
      return `${protocol}//${hostname}:3100`;
    }
    // Behind unified Nginx reverse proxy (same origin)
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
  ): Promise<T> {
    const headers = new Headers(init.headers);
    if (this.cfg.token) {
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
    const json = text ? JSON.parse(text) : {};
    if (!res.ok) {
      const msg = (json as { message?: string; error?: string }).message || (json as { error?: string }).error || `HTTP ${res.status}`;
      throw new Error(msg);
    }
    return json as T;
  }

  getOverview(): Promise<OpsOverviewResponse> {
    return this.request<OpsOverviewResponse>("/api/ops/overview");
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

  upsertProvider(
    id: string,
    payload: {
      displayName: string;
      protocol: CloudLlmProtocol;
      upstreamBaseUrl: string;
      apiKey?: string;
      models: Array<{ id: string; name?: string }>;
      defaultModelId: string;
      isDefault: boolean;
      enabled: boolean;
    },
  ): Promise<{ sandboxSync?: { synced: number; failed: number } }> {
    return this.request(`/api/llm/providers/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  deleteProvider(id: string): Promise<{ deleted: boolean }> {
    return this.request(`/api/llm/providers/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  }

  testProvider(
    id: string,
    override?: { upstreamBaseUrl?: string; apiKey?: string; protocol?: CloudLlmProtocol; modelId?: string },
  ): Promise<{ ok: boolean; status: number; latencyMs: number; message: string }> {
    return this.request(`/api/llm/providers/${encodeURIComponent(id)}/test`, {
      method: "POST",
      body: JSON.stringify(override ?? {}),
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
