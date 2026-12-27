/**
 * LWLabel SDK 1.0 (package 0.0.94) — zero-dependency client for the HTTP API.
 * Works in Node 18+, Electron/Tauri webviews and modern browsers.
 */

export class LwlabelApiError extends Error {
  constructor(message, status, body) {
    super(message);
    this.name = "LwlabelApiError";
    this.status = status;
    this.body = body;
  }
}

export class LwlabelClient {
  /**
   * @param {{ baseUrl: string, token: string, tenant?: string, fetchImpl?: typeof fetch, headers?: Record<string,string> }} options
   */
  constructor(options) {
    if (!options || !options.baseUrl) throw new Error("baseUrl is required");
    if (!options.token) throw new Error("token is required");
    let base = options.baseUrl.replace(/\/+$/, "");
    if (!/\/api\/v1$/.test(base)) base += "/api/v1";
    this.baseUrl = base;
    this.token = options.token;
    this.tenant = options.tenant;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.headers = options.headers ?? {};
    if (typeof this.fetchImpl !== "function") throw new Error("fetch is unavailable; pass fetchImpl");
  }

  /** @private */
  async request(path, { method = "GET", body, query, raw = false } = {}) {
    const url = new URL(this.baseUrl + path);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
      }
    }
    const headers = {
      Authorization: `Bearer ${this.token}`,
      ...(this.tenant ? { "X-LWLabel-Tenant": this.tenant } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...this.headers,
    };
    const res = await this.fetchImpl(url, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (raw) {
      if (!res.ok) throw new LwlabelApiError(`HTTP ${res.status}`, res.status, await res.text().catch(() => null));
      return res;
    }
    const contentType = res.headers.get("content-type") ?? "";
    const parsed = contentType.includes("json") ? await res.json().catch(() => null) : await res.text();
    if (!res.ok) {
      const detail = parsed && typeof parsed === "object" && Array.isArray(parsed.errors) ? parsed.errors.join("; ") : typeof parsed === "string" ? parsed : `HTTP ${res.status}`;
      throw new LwlabelApiError(detail, res.status, parsed);
    }
    return parsed;
  }

  // Core design/print
  health() { return this.request("/health"); }
  schema() { return this.request("/schema"); }
  validateZpl(zpl, opts = {}) { return this.request("/validate-zpl", { method: "POST", body: { zpl, ...opts } }); }
  exportZpl(designFile, opts = {}) { return this.request("/export", { method: "POST", body: { designFile, ...opts } }); }
  preflight(designFile, opts = {}) { return this.request("/preflight", { method: "POST", body: { designFile, ...opts } }); }
  importZpl(zpl, opts = {}) { return this.request("/import", { method: "POST", body: { zpl, ...opts } }); }
  listPrinters() { return this.request("/printers"); }
  sendToPrinter(printerId, zpl, opts = {}) { return this.request(`/printers/${encodeURIComponent(printerId)}/send`, { method: "POST", body: { zpl, ...opts } }); }
  queryPrinter(printerId, zpl, opts = {}) { return this.request(`/printers/${encodeURIComponent(printerId)}/query`, { method: "POST", body: { zpl, ...opts } }); }
  listJobs(query) { return this.request("/print-jobs", { query }); }
  printStats() { return this.request("/print-jobs/stats"); }

  // Templates & versions
  listTemplates(query) { return this.request("/templates", { query }); }
  getTemplate(id) { return this.request(`/templates/${encodeURIComponent(id)}`); }
  createTemplate(input) { return this.request("/templates", { method: "POST", body: input }); }
  addTemplateVersion(id, input) { return this.request(`/templates/${encodeURIComponent(id)}/versions`, { method: "POST", body: input }); }
  publishTemplate(id, input = {}) { return this.request(`/templates/${encodeURIComponent(id)}/publish`, { method: "POST", body: input }); }

  // P4-3 ERP inbound adapters
  erpAdapters() { return this.request("/integrations/erp/adapters"); }
  parseErp(vendor, payload, contentType) { return this.request("/integrations/erp/parse", { method: "POST", body: { vendor, payload, ...(contentType ? { contentType } : {}) } }); }
  importErp(input) { return this.request("/integrations/erp/import", { method: "POST", body: input }); }

  // P4-3 Device triggers
  deviceProtocols() { return this.request("/integrations/devices/protocols"); }
  listDeviceRules(query) { return this.request("/integrations/devices/rules", { query }); }
  createDeviceRule(input) { return this.request("/integrations/devices/rules", { method: "POST", body: input }); }
  updateDeviceRule(id, patch) { return this.request(`/integrations/devices/rules/${encodeURIComponent(id)}`, { method: "PATCH", body: patch }); }
  deleteDeviceRule(id) { return this.request(`/integrations/devices/rules/${encodeURIComponent(id)}`, { method: "DELETE" }); }
  ingestDeviceEvent(input) { return this.request("/integrations/devices/events", { method: "POST", body: input }); }
  listDeviceEvents(query) { return this.request("/integrations/devices/events", { query }); }

  // P4-2 Cluster / HA
  clusterStatus() { return this.request("/cluster/status"); }
  heartbeatNode(input) { return this.request("/cluster/nodes/heartbeat", { method: "POST", body: input }); }
  enqueueClusterJob(input) { return this.request("/cluster/queue", { method: "POST", body: input }); }
  listClusterJobs(query) { return this.request("/cluster/queue", { query }); }
  claimClusterJob(nodeId, leaseMs) { return this.request("/cluster/queue/claim", { method: "POST", body: { nodeId, ...(leaseMs ? { leaseMs } : {}) } }); }
  completeClusterJob(id, nodeId, ok, extra = {}) { return this.request(`/cluster/queue/${encodeURIComponent(id)}/complete`, { method: "POST", body: { nodeId, ok, ...extra } }); }
  failoverNode(nodeId) { return this.request("/cluster/failover", { method: "POST", body: { nodeId } }); }
  reapCluster() { return this.request("/cluster/reap", { method: "POST" }); }
  acquireLease(name, owner, ttlMs) { return this.request("/cluster/leases/acquire", { method: "POST", body: { name, owner, ttlMs } }); }

  // P4-2 Backup
  createBackup() { return this.request("/backup", { method: "POST" }); }
  exportBackup() { return this.request("/backup/export"); }
  listBackups() { return this.request("/backup/files"); }
  getBackup(filename) { return this.request(`/backup/files/${encodeURIComponent(filename)}`); }
  restoreBackup(bundleOrFilename) {
    const body = typeof bundleOrFilename === "string" ? { filename: bundleOrFilename } : bundleOrFilename;
    return this.request("/backup/restore", { method: "POST", body });
  }

  // P4-5 Compliance evidence / validation / GHS
  part11Evidence(format = "json") { return this.request("/compliance/part11/evidence", { ...(format === "json" ? {} : { query: { format } }) }); }
  validationTemplate(format = "json") { return this.request("/compliance/validation-template", { ...(format === "json" ? {} : { query: { format } }) }); }
  ghsPictograms() { return this.request("/compliance/ghs/pictograms"); }
  validateGhs(data) { return this.request("/compliance/ghs/validate", { method: "POST", body: data }); }

  // P4-2 Monitoring / alerts / logs
  dashboard() { return this.request("/cluster/dashboard"); }
  metrics() { return this.request("/cluster/metrics"); }
  prometheusMetrics() { return this.request("/cluster/metrics/prometheus"); }
  listAlertRules(query) { return this.request("/cluster/alerts/rules", { query }); }
  createAlertRule(input) { return this.request("/cluster/alerts/rules", { method: "POST", body: input }); }
  updateAlertRule(id, patch) { return this.request(`/cluster/alerts/rules/${encodeURIComponent(id)}`, { method: "PATCH", body: patch }); }
  deleteAlertRule(id) { return this.request(`/cluster/alerts/rules/${encodeURIComponent(id)}`, { method: "DELETE" }); }
  listAlertEvents(query) { return this.request("/cluster/alerts/events", { query }); }
  ackAlert(id) { return this.request("/cluster/alerts/ack", { method: "POST", body: { id } }); }
  evaluateAlerts() { return this.request("/cluster/alerts/evaluate", { method: "POST", body: {} }); }
  exportLogs(query) { return this.request("/cluster/logs/export", { query }); }
}

export function createClient(options) {
  return new LwlabelClient(options);
}

/** Convenience helper for MES/PLC gateways: build + post one device event. */
export function deviceEvent(client, deviceId, protocol, payload, extra = {}) {
  return client.ingestDeviceEvent({ deviceId, protocol, payload, ...extra });
}