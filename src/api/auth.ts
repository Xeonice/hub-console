const LS_TOKEN = "hub_console_auth_token";

export interface DecodedTokenInfo {
  isCpAccess: boolean;
  principalId?: string;
  tenantId?: string;
  hasOpsRead: boolean;
  hasLlmManage: boolean;
  hasSessionRead: boolean;
  expired: boolean;
}

function decodeBase64Url(input: string): string | null {
  try {
    const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
    const padLen = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + "=".repeat(padLen);
    return atob(padded);
  } catch {
    return null;
  }
}

/**
 * Consumes `?cp_token=...` or `#cp_token=...` / `#token=...` from the URL
 * after a control-plane SSO redirect, persists it to localStorage, and clears the URL.
 */
export function consumeSsoCallbackToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const url = new URL(window.location.href);
    let token = url.searchParams.get("cp_token");
    if (token) {
      url.searchParams.delete("cp_token");
    } else if (url.hash && url.hash.length > 1) {
      const hashParams = new URLSearchParams(url.hash.slice(1));
      token = hashParams.get("cp_token") || hashParams.get("token");
      if (token) {
        hashParams.delete("cp_token");
        hashParams.delete("token");
        const nextHash = hashParams.toString();
        url.hash = nextHash ? `#${nextHash}` : "";
      }
    }
    if (token && token.trim()) {
      const clean = token.trim();
      window.localStorage.setItem(LS_TOKEN, clean);
      window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
      return clean;
    }
  } catch {
    // ignore malformed URL
  }
  return null;
}

/**
 * Decodes JWT payload purely for UI menu visibility (backend enforces all RBAC authoritatively).
 */
export function decodeJwtPerms(rawToken: string): DecodedTokenInfo {
  const token = rawToken.trim().replace(/^Bearer\s+/i, "");
  if (!token) {
    return {
      isCpAccess: false,
      hasOpsRead: false,
      hasLlmManage: false,
      hasSessionRead: false,
      expired: true,
    };
  }
  const parts = token.split(".");
  if (parts.length !== 3) {
    // Legacy dev token (only accepted in dual/standalone modes on backend)
    return {
      isCpAccess: false,
      hasOpsRead: true,
      hasLlmManage: true,
      hasSessionRead: true,
      expired: false,
    };
  }
  const jsonText = decodeBase64Url(parts[1]);
  if (!jsonText) {
    return {
      isCpAccess: false,
      hasOpsRead: false,
      hasLlmManage: false,
      hasSessionRead: false,
      expired: true,
    };
  }
  try {
    const payload = JSON.parse(jsonText) as {
      typ?: string;
      sub?: string;
      actor_id?: string;
      tenant_id?: string | null;
      is_platform_admin?: boolean;
      tenant_perms?: string[];
      project_perms?: Record<string, string[]>;
      exp?: number;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    const expired = typeof payload.exp === "number" ? payload.exp <= nowSec : false;
    const isCpAccess = payload.typ === "cp.access";
    if (!isCpAccess) {
      return {
        isCpAccess: false,
        principalId: payload.sub || payload.actor_id,
        tenantId: payload.tenant_id ?? undefined,
        hasOpsRead: true,
        hasLlmManage: true,
        hasSessionRead: true,
        expired,
      };
    }
    const tenantPerms = Array.isArray(payload.tenant_perms) ? payload.tenant_perms : [];
    const projPermsAll = payload.project_perms
      ? Object.values(payload.project_perms).flat()
      : [];
    const hasWildcard = payload.is_platform_admin === true || tenantPerms.includes("*");
    return {
      isCpAccess: true,
      principalId: payload.sub || payload.actor_id,
      tenantId: payload.tenant_id ?? undefined,
      hasOpsRead: hasWildcard || tenantPerms.includes("agent.ops:read"),
      hasLlmManage: hasWildcard || tenantPerms.includes("agent.llm_config:manage"),
      hasSessionRead:
        hasWildcard ||
        tenantPerms.includes("agent.session:read") ||
        projPermsAll.includes("agent.session:read") ||
        projPermsAll.includes("*"),
      expired,
    };
  } catch {
    return {
      isCpAccess: false,
      hasOpsRead: false,
      hasLlmManage: false,
      hasSessionRead: false,
      expired: true,
    };
  }
}

export function clearStoredToken(): void {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(LS_TOKEN);
  }
}

export function buildControlPlaneLoginUrl(controlPlanePublicUrl: string): string {
  const base = controlPlanePublicUrl.replace(/\/+$/, "");
  const returnTo = typeof window !== "undefined" ? window.location.href : "";
  return `${base}/login?redirect=${encodeURIComponent(returnTo)}`;
}
