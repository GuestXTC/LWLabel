export interface LwlabelClientOptions {
  baseUrl: string;
  token: string;
  tenant?: string;
  fetchImpl?: typeof fetch;
  headers?: Record<string, string>;
}

export class LwlabelApiError extends Error {
  status: number;
  body: unknown;
  constructor(message: string, status: number, body: unknown);
}

export class LwlabelClient {
  constructor(options: LwlabelClientOptions);
  health(): Promise<{ ok: true; version: string }>;
  schema(): Promise<Record<string, unknown>>;
  validateZpl(zpl: string, opts?: Record<string, unknown>): Promise<Record<string, unknown>>;
  exportZpl(designFile: unknown, opts?: Record<string, unknown>): Promise<{ ok: boolean; zpl?: string; errors?: string[] }>;
  preflight(designFile: unknown, opts?: Record<string, unknown>): Promise<Record<string, unknown>>;
  importZpl(zpl: string, opts?: Record<string, unknown>): Promise<Record<string, unknown>>;
  listPrinters(): Promise<Record<string, unknown>>;
  sendToPrinter(printerId: string, zpl: string, opts?: Record<string, unknown>): Promise<Record<string, unknown>>;
  queryPrinter(printerId: string, zpl: string, opts?: Record<string, unknown>): Promise<unknown>;
  listJobs(query?: Record<string, string | number | undefined>): Promise<Record<string, unknown>>;
  printStats(): Promise<Record<string, unknown>>;
  listTemplates(query?: Record<string, string | number | undefined>): Promise<Record<string, unknown>>;
  getTemplate(id: string): Promise<Record<string, unknown>>;
  createTemplate(input: Record<string, unknown>): Promise<Record<string, unknown>>;
  addTemplateVersion(id: string, input: Record<string, unknown>): Promise<Record<string, unknown>>;
  publishTemplate(id: string, input?: Record<string, unknown>): Promise<Record<string, unknown>>;
  erpAdapters(): Promise<{ adapters: { vendor: string; label: string; contentTypes: string[]; sample: string }[] }>;
  parseErp(vendor: string, payload: string, contentType?: string): Promise<{ vendor: string; documents: number; tasks: Record<string, unknown>[]; warnings: string[] }>;
  importErp(input: { vendor: string; payload: string; contentType?: string; templateId: string; printerId?: string; copies?: number; limit?: number }): Promise<Record<string, unknown>>;
  deviceProtocols(): Promise<{ protocols: { id: string; transport: string; sample: unknown }[]; accepted: string[] }>;
  listDeviceRules(query?: Record<string, string | number | undefined>): Promise<{ rules: Record<string, unknown>[] }>;
  createDeviceRule(input: Record<string, unknown>): Promise<{ rule: Record<string, unknown> }>;
  updateDeviceRule(id: string, patch: Record<string, unknown>): Promise<{ rule: Record<string, unknown> }>;
  deleteDeviceRule(id: string): Promise<{ removed: boolean }>;
  ingestDeviceEvent(input: { deviceId: string; protocol: string; payload?: unknown; value?: number; fields?: Record<string, unknown>; stable?: boolean }): Promise<{ eventId: number; decision: string; matchedRules: number; jobs: Record<string, unknown>[]; errors: string[] }>;
  listDeviceEvents(query?: Record<string, string | number | undefined>): Promise<{ events: Record<string, unknown>[] }>;
  clusterStatus(): Promise<Record<string, unknown>>;
  heartbeatNode(input: { id: string; name?: string; baseUrl?: string; role?: string; version?: string; ttlMs?: number; metadata?: Record<string, unknown> }): Promise<{ node: Record<string, unknown> }>;
  enqueueClusterJob(input: { printerId: string; payload: string; channel?: string; copies?: number; templateId?: string; templateVersion?: number; operator?: string; maxAttempts?: number }): Promise<{ job: Record<string, unknown> }>;
  listClusterJobs(query?: Record<string, string | number | undefined>): Promise<{ jobs: Record<string, unknown>[] }>;
  claimClusterJob(nodeId: string, leaseMs?: number): Promise<{ job: Record<string, unknown> | null }>;
  completeClusterJob(id: string, nodeId: string, ok: boolean, extra?: Record<string, unknown>): Promise<{ job: Record<string, unknown> }>;
  failoverNode(nodeId: string): Promise<{ offline: boolean; requeued: number; dead: number }>;
  reapCluster(): Promise<{ nodesOffline: number; requeued: number; dead: number }>;
  acquireLease(name: string, owner: string, ttlMs: number): Promise<{ acquired: boolean; expiresAt: string | null; owner: string | null }>;
  createBackup(): Promise<{ file: Record<string, unknown> }>;
  exportBackup(): Promise<Record<string, unknown>>;
  listBackups(): Promise<{ files: Record<string, unknown>[] }>;
  getBackup(filename: string): Promise<Record<string, unknown>>;
  restoreBackup(bundleOrFilename: string | Record<string, unknown>): Promise<Record<string, unknown>>;
  part11Evidence(format?: "json"): Promise<Record<string, unknown>>;
  part11Evidence(format: "markdown"): Promise<string>;
  validationTemplate(format?: "json"): Promise<Record<string, unknown>>;
  validationTemplate(format: "markdown"): Promise<string>;
  ghsPictograms(): Promise<{ pictograms: Record<string, unknown>[] }>;
  validateGhs(data: Record<string, unknown>): Promise<{
    valid: boolean;
    issues: { code: string; severity: "error" | "warning" | "info"; field: string; message: string }[];
    normalized: Record<string, unknown>;
    summary: string;
  }>;
  dashboard(): Promise<Record<string, unknown>>;
  metrics(): Promise<Record<string, unknown>>;
  prometheusMetrics(): Promise<string>;
  listAlertRules(query?: Record<string, string | number | undefined>): Promise<{ rules: Record<string, unknown>[] }>;
  createAlertRule(input: Record<string, unknown>): Promise<{ rule: Record<string, unknown> }>;
  updateAlertRule(id: string, patch: Record<string, unknown>): Promise<{ rule: Record<string, unknown> }>;
  deleteAlertRule(id: string): Promise<{ removed: boolean }>;
  listAlertEvents(query?: Record<string, string | number | undefined>): Promise<{ events: Record<string, unknown>[] }>;
  ackAlert(id: number): Promise<{ event: Record<string, unknown> }>;
  evaluateAlerts(): Promise<{ evaluated: number; fired: Record<string, unknown>[]; webhooks: Record<string, unknown>[] }>;
  exportLogs(query?: Record<string, string | number | undefined>): Promise<unknown>;
}

export function createClient(options: LwlabelClientOptions): LwlabelClient;
export function deviceEvent(client: LwlabelClient, deviceId: string, protocol: string, payload: unknown, extra?: Record<string, unknown>): ReturnType<LwlabelClient["ingestDeviceEvent"]>;