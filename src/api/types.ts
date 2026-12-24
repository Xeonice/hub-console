export type SandboxStatus =
  | "provisioning"
  | "waking"
  | "running"
  | "paused"
  | "terminated"
  | "error";

export type SchedulingPolicy = "busy_fork" | "reuse_workspace" | "dedicated";

export type SchedulingDecision =
  | "claimed_fresh"
  | "reused_idle"
  | "woke_paused"
  | "busy_forked"
  | "idempotency_hit";

export type CloudLlmProtocol =
  | "deepseek-anthropic"
  | "anthropic-messages"
  | "openai-completions"
  | "openai-responses";

export interface SessionSummary {
  sessionId: string;
  tenantId: string;
  title: string;
  workspaceMode: string;
  workspaceId: string;
  status: SandboxStatus;
  sandboxId?: string;
  parentSandboxId?: string;
  schedulingPolicy?: SchedulingPolicy;
  groupId: string;
  createdAt: string;
  lastActiveAt: string;
}

export interface CreateSessionRequest {
  workspaceMode: "cloud";
  title?: string;
  template?: string;
  schedulingPolicy?: SchedulingPolicy;
  idempotencyKey?: string;
  workspace: {
    source: "empty" | "existing_volume" | "git";
    workspaceId?: string;
    gitUrl?: string;
    branch?: string;
  };
  profileSync?: {
    useCloudProfile?: boolean;
  };
}

export interface CreateSessionResponse {
  sessionId: string;
  sandboxId: string;
  groupId: string;
  workspaceId: string;
  status: SandboxStatus;
  muxUrl: string;
  httpBaseUrl: string;
  historyEndpoint: string;
  reused: boolean;
  schedulingPolicy: SchedulingPolicy;
  schedulingDecision: SchedulingDecision;
  forkedFromSandboxId?: string;
}

export interface WorkspaceSnapshotSummary {
  workspaceId: string;
  tenantId: string;
  sizeBytes: number;
  updatedAt: string;
}

export interface EventLogEntry {
  sessionId: string;
  seq: number;
  type: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface LlmUsageRecord {
  id: string;
  tenantId: string;
  sessionId: string;
  sandboxId: string;
  provider: string;
  path: string;
  statusCode: number;
  durationMs: number;
  createdAt: string;
}

export interface TenantUsageSummary {
  tenantId: string;
  totalRequests: number;
  rateLimitRpm: number;
  byProvider: Record<string, number>;
  recent: LlmUsageRecord[];
}

export interface CloudLlmModelSpec {
  id: string;
  name?: string;
  reasoning?: boolean;
  contextWindow?: number;
  maxTokens?: number;
}

export interface CloudLlmProviderView {
  id: string;
  tenantId: string;
  displayName: string;
  protocol: CloudLlmProtocol;
  upstreamBaseUrl: string;
  hasApiKey: boolean;
  apiKeyPreview: string;
  models: CloudLlmModelSpec[];
  isDefault: boolean;
  defaultModelId: string;
  enabled: boolean;
  updatedAt: string;
}

export interface AgentGatewayModel {
  id: string;
  ownedBy?: string;
}

export interface AgentGatewayStatus {
  enabled: boolean;
  healthy: boolean;
  publicProxyUrl: string;
  internalProxyUrl: string;
  uiPublicUrl: string;
  endpoints: {
    openaiBaseUrl: string;
    anthropicBaseUrl: string;
    mcpUrl: string;
  };
  models: AgentGatewayModel[];
  error?: string;
}

export interface WarmPoolStatus {
  template: string;
  ready: number;
  desired: number;
}

export interface ActivityEntry {
  id: string;
  at: string;
  kind: string;
  summary: string;
  metric?: string;
  sessionId?: string;
}

export interface MetricsSummary {
  claimsTotal: number;
  avgClaimMs: number;
  selfHealsTotal: number;
  idlePausesTotal: number;
  workspaceSnapshotsTotal: number;
  workspaceSnapshotBytesTotal: number;
  llmRateLimitedTotal: number;
  scheduleReusedTotal: number;
  scheduleBusyForkedTotal: number;
  scheduleDedicatedTotal: number;
  scheduleIdempotencyHitsTotal: number;
  sandboxesByStatus: Record<string, number>;
}

export type TelemetryLayer = "l1" | "l2" | "l3";
export type TelemetryRange = "15m" | "1h" | "6h" | "24h";

export interface AlertRuleItem {
  name: string;
  group: string;
  layer: string;
  severity: string;
  state: "firing" | "pending" | "inactive" | string;
  summary: string;
  health: string;
}

export interface AlertsSummary {
  firing: number;
  pending: number;
  total: number;
  items: AlertRuleItem[];
}

export interface ScrapeTargetItem {
  job: string;
  instance: string;
  layer: string;
  health: string;
  lastScrapeDurationMs: number;
  lastError?: string;
}

export interface TargetsSummary {
  up: number;
  total: number;
  items: ScrapeTargetItem[];
}

export interface SloSummary {
  claimP95Ms: number | null;
  claimP50Ms: number | null;
  http5xxRate: number | null;
  httpReqRate: number | null;
  wsActive: number;
  abnormalContainers: number;
  oomKilledPods: number;
  crashLoopPods: number;
  pendingPods: number;
  ttftP95Sec: number | null;
  tpotP95Ms: number | null;
  totalCostUsd: number;
  totalInputTokens: number;
  totalCacheReadTokens: number;
  totalOutputTokens: number;
  gatewayActiveRequests: number;
  gatewayShedRequests: number;
  snapshotP95Ms: number | null;
  snapshotErrorsTotal: number;
}

export interface PodResourceMetric {
  pod: string;
  namespace: string;
  sessionId?: string;
  e2bSandboxId?: string;
  cpuMillicores: number;
  cpuLimitMillicores: number | null;
  memoryBytes: number;
  memoryLimitBytes: number | null;
  memoryRatio: number | null;
  restarts: number;
}

export interface VolumeMetric {
  pvc: string;
  namespace: string;
  usedBytes: number;
  capacityBytes: number;
  usedRatio: number;
  inodesUsed: number;
  inodesTotal: number;
  inodesRatio: number;
}

export interface ModelMetric {
  model: string;
  provider: string;
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  ttftP95Sec: number | null;
  tpotP95Ms: number | null;
  costUsd: number;
}

export interface McpToolMetric {
  mcpClient: string;
  mcpToolName: string;
  calls: number;
  errors: number;
  p95Ms: number | null;
}

export interface ObservabilitySummary {
  available: boolean;
  error?: string;
  alerts: AlertsSummary;
  targets: TargetsSummary;
  slo: SloSummary;
  podResourcesBySession: Record<string, PodResourceMetric>;
  pods: PodResourceMetric[];
  volumes: VolumeMetric[];
  modelMetrics: ModelMetric[];
}

export interface TimeSeriesLine {
  label: string;
  unit: string;
  points: Array<[number, number]>;
}

export interface TelemetryResponse {
  available: boolean;
  layer: TelemetryLayer;
  range: TelemetryRange;
  stepSec: number;
  fetchedAt: string;
  error?: string;
  series: Record<string, TimeSeriesLine[]>;
  summary: Record<string, unknown>;
}

export interface ConsoleConfigResponse {
  hubPublicUrl: string;
  grafanaUrl?: string;
  prometheusUrl?: string;
  headlampUrl?: string;
  agentGatewayUrl?: string;
  agentGatewayUiUrl?: string;
  egressGatewayUrl?: string | null;
  authMode: "standalone" | "dual" | "jwks";
  controlPlanePublicUrl?: string | null;
  zeroSecretSandbox?: boolean;
  defaultSchedulingPolicy: SchedulingPolicy;
  maxSandboxesPerTenant: number;
  idlePauseMinutes: number;
  runtime: string;
  version: string;
}

export interface OpsOverviewResponse {
  fetchedAt: string;
  runtime: string;
  version: string;
  processRssBytes?: number | null;
  tenantId: string;
  principalId?: string;
  authMode?: "standalone" | "dual" | "jwks";
  sessions: SessionSummary[];
  workspaces: WorkspaceSnapshotSummary[];
  usage: TenantUsageSummary | null;
  metrics: MetricsSummary;
  warmPool?: WarmPoolStatus | null;
  observability?: ObservabilitySummary | null;
  recentActivity?: ActivityEntry[];
  agentGateway: AgentGatewayStatus;
  providers: CloudLlmProviderView[];
  config: {
    hubPublicUrl: string;
    grafanaUrl: string;
    prometheusUrl: string;
    headlampUrl: string;
    agentGatewayUrl: string;
    agentGatewayUiUrl: string;
    maxSandboxesPerTenant: number;
    idlePauseMinutes: number;
    defaultSchedulingPolicy: SchedulingPolicy;
    e2bDefaultTemplate?: string;
    workspaceStorageMode: string;
    workspaceS3Bucket?: string;
    storeMode: string;
    trafficPolicyEnforced?: boolean;
    zeroSecretSandbox?: boolean;
  };
}
