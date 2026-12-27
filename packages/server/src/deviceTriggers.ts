import { randomUUID } from "node:crypto";
import { exportZpl } from "@lwlabel/headless";
import type { Db } from "./db.js";
import { enqueueClusterJob, validTenant, type ClusterJob } from "./cluster.js";

/** Device protocols accepted by the trigger endpoint / bridges. */
export const DEVICE_PROTOCOLS = ["mqtt", "opcua", "plc", "serial-scanner", "scale", "http"] as const;
export type DeviceProtocol = (typeof DEVICE_PROTOCOLS)[number];

export type DeviceCondition =
  | { type: "any" }
  | { type: "regex"; pattern: string; flags?: string; target?: string }
  | { type: "equals"; value: string; target?: string }
  | { type: "threshold"; operator: "gt" | "gte" | "lt" | "lte" | "eq"; value: number; target?: string }
  | { type: "range"; min?: number; max?: number }
  | { type: "stable-scale"; min?: number; max?: number };

export interface DeviceRule {
  id: string;
  tenantId: string;
  name: string;
  deviceId: string;
  protocol: string;
  condition: DeviceCondition;
  templateId: string;
  printerId: string;
  copies: number;
  mapping: Record<string, string>;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DeviceRuleInput {
  tenantId?: string;
  name: string;
  deviceId?: string;
  protocol?: string;
  condition?: DeviceCondition;
  templateId: string;
  printerId: string;
  copies?: number;
  mapping?: Record<string, string>;
  enabled?: boolean;
}

export interface DeviceEventInput {
  tenantId?: string;
  deviceId: string;
  protocol: string;
  payload?: unknown;
  value?: number;
  fields?: Record<string, unknown>;
  stable?: boolean;
}

export interface DeviceEventResult {
  eventId: number;
  decision: "queued" | "partial" | "ignored_no_match" | "error";
  matchedRules: number;
  jobs: ClusterJob[];
  errors: string[];
}

interface RuleRow {
  id: string;
  tenant_id: string;
  name: string;
  device_id: string;
  protocol: string;
  condition_json: string;
  template_id: string;
  printer_id: string;
  copies: number;
  mapping_json: string | null;
  enabled: number;
  created_at: string;
  updated_at: string;
}

const nowIso = () => new Date().toISOString();

const asRule = (r: RuleRow): DeviceRule => ({
  id: r.id,
  tenantId: r.tenant_id,
  name: r.name,
  deviceId: r.device_id,
  protocol: r.protocol,
  condition: JSON.parse(r.condition_json) as DeviceCondition,
  templateId: r.template_id,
  printerId: r.printer_id,
  copies: r.copies,
  mapping: r.mapping_json ? (JSON.parse(r.mapping_json) as Record<string, string>) : {},
  enabled: r.enabled === 1,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export function validateDeviceCondition(condition: unknown): DeviceCondition {
  if (!condition || typeof condition !== "object") throw new Error("condition object is required");
  const c = condition as Record<string, unknown>;
  switch (c.type) {
    case "any":
      return { type: "any" };
    case "regex": {
      if (typeof c.pattern !== "string" || !c.pattern) throw new Error("regex condition needs pattern");
      try {
        new RegExp(c.pattern, typeof c.flags === "string" ? c.flags : "");
      } catch (error) {
        throw new Error(`invalid regex: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
      }
      return {
        type: "regex",
        pattern: c.pattern,
        ...(typeof c.flags === "string" ? { flags: c.flags } : {}),
        ...(typeof c.target === "string" ? { target: c.target } : {}),
      };
    }
    case "equals":
      if (typeof c.value !== "string" && typeof c.value !== "number") throw new Error("equals condition needs value");
      return {
        type: "equals",
        value: String(c.value),
        ...(typeof c.target === "string" ? { target: c.target } : {}),
      };
    case "threshold": {
      if (!["gt", "gte", "lt", "lte", "eq"].includes(String(c.operator))) throw new Error("threshold operator must be gt|gte|lt|lte|eq");
      if (typeof c.value !== "number" || !Number.isFinite(c.value)) throw new Error("threshold value must be a number");
      return {
        type: "threshold",
        operator: c.operator as "gt" | "gte" | "lt" | "lte" | "eq",
        value: c.value,
        ...(typeof c.target === "string" ? { target: c.target } : {}),
      };
    }
    case "range":
    case "stable-scale": {
      if (c.min !== undefined && typeof c.min !== "number") throw new Error("range min must be a number");
      if (c.max !== undefined && typeof c.max !== "number") throw new Error("range max must be a number");
      if (c.min !== undefined && c.max !== undefined && (c.max as number) < (c.min as number)) throw new Error("range max must be >= min");
      return {
        type: c.type,
        ...(typeof c.min === "number" ? { min: c.min } : {}),
        ...(typeof c.max === "number" ? { max: c.max } : {}),
      };
    }
    default:
      throw new Error("condition type must be any|regex|equals|threshold|range|stable-scale");
  }
}

function validateMapping(mapping: unknown): Record<string, string> {
  if (mapping === undefined || mapping === null) return {};
  if (typeof mapping !== "object" || Array.isArray(mapping)) throw new Error("mapping must be an object of target -> source");
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(mapping as Record<string, unknown>)) {
    if (typeof v !== "string") throw new Error(`mapping.${k} must be a string`);
    out[k] = v;
  }
  return out;
}

export function createDeviceRule(db: Db, input: DeviceRuleInput): DeviceRule {
  const tenant = validTenant(input.tenantId);
  if (!input.name?.trim()) throw new Error("rule name is required");
  if (!input.templateId?.trim()) throw new Error("templateId is required");
  if (!input.printerId?.trim()) throw new Error("printerId is required");
  const protocol = input.protocol ?? "*";
  if (protocol !== "*" && !(DEVICE_PROTOCOLS as readonly string[]).includes(protocol)) {
    throw new Error(`protocol must be * or one of ${DEVICE_PROTOCOLS.join(", ")}`);
  }
  const condition = validateDeviceCondition(input.condition ?? { type: "any" });
  const mapping = validateMapping(input.mapping);
  const id = randomUUID();
  const now = nowIso();
  db.prepare(
    `INSERT INTO device_rules (id, tenant_id, name, device_id, protocol, condition_json, template_id, printer_id, copies, mapping_json, enabled, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    tenant,
    input.name.trim(),
    input.deviceId?.trim() || "*",
    protocol,
    JSON.stringify(condition),
    input.templateId.trim(),
    input.printerId.trim(),
    Math.max(1, Math.trunc(input.copies ?? 1)),
    Object.keys(mapping).length ? JSON.stringify(mapping) : null,
    input.enabled === false ? 0 : 1,
    now,
    now,
  );
  const saved = getDeviceRule(db, id);
  if (!saved) throw new Error("failed to load device rule after create");
  return saved;
}

export function getDeviceRule(db: Db, id: string): DeviceRule | null {
  const row = db.prepare("SELECT * FROM device_rules WHERE id = ?").get(id) as RuleRow | undefined;
  return row ? asRule(row) : null;
}

export function listDeviceRules(db: Db, tenantId?: string): DeviceRule[] {
  const rows = (
    tenantId
      ? db.prepare("SELECT * FROM device_rules WHERE tenant_id = ? ORDER BY created_at DESC").all(validTenant(tenantId))
      : db.prepare("SELECT * FROM device_rules ORDER BY created_at DESC").all()
  ) as unknown as RuleRow[];
  return rows.map(asRule);
}

export function updateDeviceRule(db: Db, id: string, patch: Partial<DeviceRuleInput>): DeviceRule | null {
  const current = getDeviceRule(db, id);
  if (!current) return null;
  const condition = patch.condition === undefined ? current.condition : validateDeviceCondition(patch.condition);
  const mapping = patch.mapping === undefined ? current.mapping : validateMapping(patch.mapping);
  const protocol = patch.protocol ?? current.protocol;
  if (protocol !== "*" && !(DEVICE_PROTOCOLS as readonly string[]).includes(protocol)) throw new Error(`protocol must be * or one of ${DEVICE_PROTOCOLS.join(", ")}`);
  db.prepare(
    `UPDATE device_rules SET name = ?, device_id = ?, protocol = ?, condition_json = ?, template_id = ?, printer_id = ?, copies = ?, mapping_json = ?, enabled = ?, updated_at = ? WHERE id = ?`,
  ).run(
    patch.name?.trim() || current.name,
    patch.deviceId?.trim() || current.deviceId,
    protocol,
    JSON.stringify(condition),
    patch.templateId?.trim() || current.templateId,
    patch.printerId?.trim() || current.printerId,
    Math.max(1, Math.trunc(patch.copies ?? current.copies)),
    Object.keys(mapping).length ? JSON.stringify(mapping) : null,
    patch.enabled === undefined ? (current.enabled ? 1 : 0) : patch.enabled ? 1 : 0,
    nowIso(),
    id,
  );
  return getDeviceRule(db, id);
}

export function deleteDeviceRule(db: Db, id: string): boolean {
  return Number(db.prepare("DELETE FROM device_rules WHERE id = ?").run(id).changes) > 0;
}

function flatten(value: unknown, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  if (value === null || value === undefined) return out;
  if (Array.isArray(value)) {
    value.forEach((item, i) => flatten(item, prefix ? `${prefix}.${i}` : String(i), out));
    return out;
  }
  if (typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
    return out;
  }
  if (prefix) out[prefix] = String(value);
  return out;
}

function eventData(input: DeviceEventInput): Record<string, string> {
  const payloadFlat = typeof input.payload === "object" && input.payload !== null ? flatten(input.payload, "payload") : {};
  const payloadText = typeof input.payload === "string" ? input.payload : input.payload === undefined ? "" : JSON.stringify(input.payload);
  const data: Record<string, string> = {
    ...payloadFlat,
    ...flatten(input.fields ?? {}, "fields"),
    device_id: input.deviceId,
    protocol: input.protocol,
    payload: payloadText,
    timestamp: nowIso(),
  };
  if (typeof input.value === "number" && Number.isFinite(input.value)) {
    data.value = String(input.value);
    data.weight = String(input.value);
  }
  if (input.stable !== undefined) data.stable = String(input.stable);
  // Also expose payload object leaves without the payload. prefix for common template fields.
  if (typeof input.payload === "object" && input.payload !== null) {
    for (const [k, v] of Object.entries(flatten(input.payload))) if (!(k in data)) data[k] = v;
  }
  for (const [k, v] of Object.entries(flatten(input.fields ?? {}))) {
    if (!(k in data)) data[k] = v;
  }
  return data;
}

function resolveTarget(target: string | undefined, data: Record<string, string>): string {
  const key = target || "payload";
  if (key in data) return data[key] ?? "";
  const lower = key.toLowerCase();
  for (const [k, v] of Object.entries(data)) if (k.toLowerCase() === lower) return v;
  return "";
}

function numericTarget(condition: { target?: unknown }, data: Record<string, string>, value?: number): number | undefined {
  if (typeof condition.target === "string" && condition.target) {
    const n = Number(resolveTarget(condition.target, data));
    return Number.isFinite(n) ? n : undefined;
  }
  if (typeof value === "number" && Number.isFinite(value)) return value;
  for (const key of ["value", "weight", "fields.value", "fields.weight", "fields.quantity"]) {
    const n = Number(data[key]);
    if (data[key] !== undefined && data[key] !== "" && Number.isFinite(n)) return n;
  }
  return undefined;
}

export function evaluateDeviceCondition(
  condition: DeviceCondition,
  data: Record<string, string>,
  rawValue?: number,
  stable?: boolean,
): boolean {
  switch (condition.type) {
    case "any":
      return true;
    case "regex": {
      const text = resolveTarget(condition.target, data);
      return new RegExp(condition.pattern, condition.flags ?? "").test(text);
    }
    case "equals":
      return resolveTarget(condition.target, data) === condition.value;
    case "threshold": {
      const n = numericTarget("target" in condition ? condition : {}, data, rawValue);
      if (n === undefined) return false;
      switch (condition.operator) {
        case "gt":
          return n > condition.value;
        case "gte":
          return n >= condition.value;
        case "lt":
          return n < condition.value;
        case "lte":
          return n <= condition.value;
        case "eq":
          return n === condition.value;
      }
      return false;
    }
    case "range":
    case "stable-scale": {
      if (condition.type === "stable-scale" && stable === false) return false;
      const n = numericTarget("target" in condition ? condition : {}, data, rawValue);
      if (n === undefined) return false;
      if (condition.min !== undefined && n < condition.min) return false;
      if (condition.max !== undefined && n > condition.max) return false;
      return true;
    }
  }
}

function mappedData(rule: DeviceRule, data: Record<string, string>, deviceId: string): Record<string, string> {
  const out = { ...data };
  for (const [target, source] of Object.entries(rule.mapping)) {
    if (source.startsWith("=")) out[target] = source.slice(1);
    else if (source === "deviceId") out[target] = deviceId;
    else {
      const value = resolveTarget(source, data);
      if (value !== "") out[target] = value;
    }
  }
  return out;
}

function templateDesign(db: Db, templateId: string): { design: unknown; version: number } | null {
  const row = db
    .prepare(
      `SELECT t.current_ver, v.design_json FROM templates t
       LEFT JOIN template_versions v ON v.template_id = t.id AND v.version = t.current_ver
       WHERE t.id = ?`,
    )
    .get(templateId) as { current_ver: number; design_json: string | null } | undefined;
  if (!row || !row.design_json) return null;
  return { design: JSON.parse(row.design_json) as unknown, version: row.current_ver };
}

function bindingHeaders(design: unknown): string[] {
  if (!design || typeof design !== "object") return [];
  const csv = (design as { csvMapping?: { bindings?: Record<string, string> } }).csvMapping;
  if (!csv || typeof csv.bindings !== "object" || csv.bindings === null) return [];
  return [...new Set(Object.values(csv.bindings).filter((v) => typeof v === "string" && v !== ""))];
}

export function renderTemplateWithData(db: Db, templateId: string, data: Record<string, string>): { zpl?: string; error?: string; version?: number } {
  const tpl = templateDesign(db, templateId);
  if (!tpl) return { error: `template ${templateId} has no current version` };
  const rendered = renderRuleZpl(tpl.design, data);
  return rendered.zpl ? { zpl: rendered.zpl, version: tpl.version } : rendered;
}

function renderRuleZpl(design: unknown, data: Record<string, string>): { zpl?: string; error?: string } {
  const headers = bindingHeaders(design);
  const lookup = new Map(Object.entries(data).map(([k, v]) => [k.toLowerCase(), v]));
  if (headers.length > 0) {
    const row = headers.map((h) => lookup.get(h.toLowerCase()) ?? "");
    const result = exportZpl(design, { batch: { headers, rows: [row] } });
    if (result.ok) return { zpl: result.zpl };
    // Try a wider header set in case a variable is bound by index rather than name.
    const wideHeaders = [...new Set([...headers, ...Object.keys(data)])];
    const wideRow = wideHeaders.map((h) => lookup.get(h.toLowerCase()) ?? "");
    const retry = exportZpl(design, { batch: { headers: wideHeaders, rows: [wideRow] } });
    return retry.ok ? { zpl: retry.zpl } : { error: retry.errors.join("; ") || result.errors.join("; ") };
  }
  const result = exportZpl(design, {});
  return result.ok ? { zpl: result.zpl } : { error: result.errors.join("; ") };
}

/**
 * Ingest one device event, evaluate matching rules and queue print jobs on the
 * cluster queue (workers then print them). Always records the event for audit.
 */
export function ingestDeviceEvent(db: Db, input: DeviceEventInput): DeviceEventResult {
  if (!input.deviceId?.trim()) throw new Error("deviceId is required");
  if (!(DEVICE_PROTOCOLS as readonly string[]).includes(input.protocol)) {
    throw new Error(`protocol must be one of ${DEVICE_PROTOCOLS.join(", ")}`);
  }
  const tenant = validTenant(input.tenantId);
  const data = eventData(input);
  const rules = listDeviceRules(db, tenant).filter(
    (r) => r.enabled && (r.deviceId === "*" || r.deviceId === input.deviceId) && (r.protocol === "*" || r.protocol === input.protocol),
  );
  const matched = rules.filter((r) => evaluateDeviceCondition(r.condition, data, input.value, input.stable));
  const jobs: ClusterJob[] = [];
  const errors: string[] = [];
  for (const rule of matched) {
    const tpl = templateDesign(db, rule.templateId);
    if (!tpl) {
      errors.push(`rule ${rule.name}: template ${rule.templateId} has no current version`);
      continue;
    }
    const rendered = renderRuleZpl(tpl.design, mappedData(rule, data, input.deviceId));
    if (!rendered.zpl) {
      errors.push(`rule ${rule.name}: ${rendered.error ?? "export failed"}`);
      continue;
    }
    const job = enqueueClusterJob(db, {
      tenantId: tenant,
      printerId: rule.printerId,
      payload: rendered.zpl,
      channel: "raw",
      copies: rule.copies,
      templateId: rule.templateId,
      templateVersion: tpl.version,
      operator: `device:${input.deviceId}`,
    });
    jobs.push(job);
  }
  let decision: DeviceEventResult["decision"];
  if (matched.length === 0) decision = "ignored_no_match";
  else if (errors.length === 0) decision = "queued";
  else if (jobs.length > 0) decision = "partial";
  else decision = "error";
  const eventInsert = db
    .prepare(
      `INSERT INTO device_events (tenant_id, device_id, protocol, payload, value, decision, matched_rules, job_ids, error, ts)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      tenant,
      input.deviceId.trim(),
      input.protocol,
      typeof input.payload === "string" ? input.payload : input.payload === undefined ? null : JSON.stringify(input.payload),
      typeof input.value === "number" && Number.isFinite(input.value) ? input.value : null,
      decision,
      matched.length,
      jobs.length ? JSON.stringify(jobs.map((j) => j.id)) : null,
      errors.length ? errors.join(" | ") : null,
      nowIso(),
    );
  return { eventId: Number(eventInsert.lastInsertRowid), decision, matchedRules: matched.length, jobs, errors };
}

export interface DeviceEventRecord {
  id: number;
  tenantId: string;
  deviceId: string;
  protocol: string;
  payload: string | null;
  value: number | null;
  decision: string;
  matchedRules: number;
  jobIds: string[];
  error: string | null;
  ts: string;
}

export function listDeviceEvents(db: Db, options: { tenantId?: string; limit?: number } = {}): DeviceEventRecord[] {
  const tenant = options.tenantId ? validTenant(options.tenantId) : undefined;
  const limit = Math.max(1, Math.min(500, Math.trunc(options.limit ?? 100)));
  const rows = (
    tenant
      ? db.prepare("SELECT * FROM device_events WHERE tenant_id = ? ORDER BY id DESC LIMIT ?").all(tenant, limit)
      : db.prepare("SELECT * FROM device_events ORDER BY id DESC LIMIT ?").all(limit)
  ) as unknown as Record<string, unknown>[];
  return rows.map((r) => ({
    id: r.id as number,
    tenantId: r.tenant_id as string,
    deviceId: r.device_id as string,
    protocol: r.protocol as string,
    payload: (r.payload as string) ?? null,
    value: (r.value as number) ?? null,
    decision: r.decision as string,
    matchedRules: r.matched_rules as number,
    jobIds: r.job_ids ? (JSON.parse(r.job_ids as string) as string[]) : [],
    error: (r.error as string) ?? null,
    ts: r.ts as string,
  }));
}