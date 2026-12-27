import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { designFile } from "@lwlabel/headless/testing";
import { createApp } from "./app.js";
import { openDb, type Db } from "./db.js";
import { recordAudit, verifyAuditChain, pruneAuditBefore } from "./audit.js";
import { startJob } from "./printJobs.js";
import { buildComplianceCsv, buildCompliancePdf, listSignatures } from "./compliance.js";

const ADMIN = "admin-token";
const SIGN_PASSWORD = "sign-secret";
let db: Db;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  db = openDb(":memory:");
  app = createApp({
    token: ADMIN,
    version: "test",
    printers: new Map(),
    db,
    roleTokens: { designer: "designer-token", reviewer: "reviewer-token" },
    signPassword: SIGN_PASSWORD,
  });
});

async function call(method: string, path: string, token: string, body?: unknown) {
  const res = await app.request(`/api/v1${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    // non-JSON downloads are inspected as text by the caller
  }
  return { status: res.status, json, text, headers: res.headers };
}

const createTemplate = async (name = "合规模板") =>
  (await call("POST", "/templates", ADMIN, { name, designFile })).json.id as string;

describe("hash-chained audit log", () => {
  it("chains every new audit entry and verifies the chain", async () => {
    const id = await createTemplate();
    recordAudit(db, { role: "admin", actor: "alice", action: "test.a", targetType: "template", targetId: id });
    recordAudit(db, { role: "admin", actor: "bob", action: "test.b", targetType: "template", targetId: id });
    const before = verifyAuditChain(db);
    expect(before.ok).toBe(true);
    expect(before.chained).toBe(before.total);
    expect(before.lastHash).toMatch(/^[0-9a-f]{64}$/);

    const verify = await call("GET", "/compliance/audit/verify", "reviewer-token");
    expect(verify.status).toBe(200);
    expect(verify.json.ok).toBe(true);
    expect((await call("GET", "/compliance/audit/verify", "designer-token")).status).toBe(403);
  });

  it("blocks updates and detects tampering in the chain", () => {
    recordAudit(db, { role: "admin", action: "test.one", targetType: "x" });
    recordAudit(db, { role: "admin", action: "test.two", targetType: "x" });
    expect(() => db.prepare("UPDATE audit_log SET detail = 'tampered' WHERE id = 1").run()).toThrow(/append-only/);
    db.exec("DROP TRIGGER audit_log_no_update");
    db.prepare("UPDATE audit_log SET detail = 'tampered' WHERE id = 1").run();
    const checked = verifyAuditChain(db);
    expect(checked.ok).toBe(false);
    expect(checked.brokenAt).toBe(1);
  });

  it("anchors the surviving chain after retention pruning", () => {
    db.prepare("INSERT INTO audit_log (ts, role, actor, action, target_type, target_id, detail) VALUES (?, 'admin', 'admin', 'legacy', 'x', NULL, NULL)").run(
      "2020-01-01T00:00:00.000Z",
    );
    recordAudit(db, { role: "admin", actor: "alice", action: "new.one", targetType: "x" });
    recordAudit(db, { role: "admin", actor: "alice", action: "new.two", targetType: "x" });
    expect(pruneAuditBefore(db, "2021-01-01T00:00:00.000Z")).toBe(1);
    const checked = verifyAuditChain(db);
    expect(checked.ok).toBe(true);
    expect(checked.anchor).toBe("0".repeat(64));
    expect(checked.chained).toBe(2);
  });
});

describe("electronic signatures", () => {
  it("requires a second confirmation and hashes the signed template version", async () => {
    const id = await createTemplate();
    const bad = await call("POST", "/signatures", "reviewer-token", {
      meaning: "approved",
      reason: "尺寸与条码核对无误",
      targetType: "template",
      targetId: id,
      confirmation: "wrong",
    });
    expect(bad.status).toBe(403);

    const good = await call("POST", "/signatures", "reviewer-token", {
      meaning: "approved",
      reason: "尺寸与条码核对无误",
      targetType: "template",
      targetId: id,
      confirmation: "reviewer-token",
    });
    expect(good.status).toBe(200);
    expect(good.json.actor).toBe("reviewer");
    expect(good.json.signatureHash).toMatch(/^[0-9a-f]{64}$/);
    const version = db.prepare("SELECT sha256 FROM template_versions WHERE template_id = ? AND version = 1").get(id) as { sha256: string };
    expect(good.json.targetHash).toBe(version.sha256);

    const viaPassword = await call("POST", "/signatures", ADMIN, {
      meaning: "acknowledged",
      reason: "reviewed evidence pack",
      targetType: "template",
      targetId: id,
      confirmation: SIGN_PASSWORD,
    });
    expect(viaPassword.status).toBe(200);
    const all = listSignatures(db);
    expect(all).toHaveLength(2);
    expect(all[1]?.targetHash).toBe(all[0]?.targetHash);

    const designer = await call("POST", "/signatures", "designer-token", {
      meaning: "approved",
      reason: "no permission",
      targetType: "template",
      targetId: id,
      confirmation: "designer-token",
    });
    expect(designer.status).toBe(403);
    expect((await call("GET", "/signatures?targetType=template&targetId=" + id, "reviewer-token")).status).toBe(200);
    expect((await call("GET", "/signatures", "designer-token")).status).toBe(403);
  });

  it("rejects missing reasons or unknown meanings", async () => {
    const id = await createTemplate();
    const noReason = await call("POST", "/signatures", ADMIN, {
      meaning: "approved",
      reason: "x",
      targetType: "template",
      targetId: id,
      confirmation: ADMIN,
    });
    expect(noReason.status).toBe(400);
    const badMeaning = await call("POST", "/signatures", ADMIN, {
      meaning: "forged",
      reason: "valid reason",
      targetType: "template",
      targetId: id,
      confirmation: ADMIN,
    });
    expect(badMeaning.status).toBe(400);
  });
});

describe("print evidence and retention", () => {
  it("stores a payload hash on every print job and exposes it in the API", async () => {
    const job = startJob(db, { printerId: "p1", payload: "^XA^XZ", operator: "alice", templateId: "t1", templateVersion: 2 });
    expect(job.payloadHash).toBe(createHash("sha256").update("^XA^XZ").digest("hex"));
    const listed = await call("GET", "/print-jobs?templateId=t1", ADMIN);
    expect(listed.status).toBe(200);
    const jobs = listed.json.jobs as { payloadHash: string; templateVersion: number; operator: string }[];
    expect(jobs[0]).toMatchObject({ payloadHash: job.payloadHash, templateVersion: 2, operator: "alice" });
  });

  it("updates retention settings and prunes old evidence while keeping the audit chain valid", async () => {
    const retention = await call("GET", "/compliance/retention", "reviewer-token");
    expect(retention.status).toBe(200);
    expect(retention.json.settings).toMatchObject({ auditDays: 2555, printDays: 730, signatureDays: 2555 });

    const invalid = await call("PUT", "/compliance/retention", ADMIN, { auditDays: 10, printDays: 10, signatureDays: 10 });
    expect(invalid.status).toBe(400);
    db.prepare("INSERT INTO audit_log (ts, role, actor, action, target_type, target_id, detail) VALUES (?, 'admin', 'admin', 'legacy', 'x', NULL, NULL)").run(
      "2020-01-01T00:00:00.000Z",
    );
    const updated = await call("PUT", "/compliance/retention", ADMIN, { auditDays: 365, printDays: 30, signatureDays: 365 });
    expect(updated.status).toBe(200);
    expect(updated.json.settings).toMatchObject({ auditDays: 365, printDays: 30, signatureDays: 365 });

    const oldJob = startJob(db, { printerId: "p1", payload: "old" });
    db.prepare("UPDATE print_jobs SET created_at = ? WHERE id = ?").run("2020-01-01T00:00:00.000Z", oldJob.id);
    await call("POST", "/signatures", ADMIN, {
      meaning: "released",
      reason: "old signature",
      targetType: "print_job",
      targetId: oldJob.id,
      confirmation: ADMIN,
    });
    db.prepare("UPDATE electronic_signatures SET ts = ?").run("2020-01-01T00:00:00.000Z");

    const dry = await call("POST", "/compliance/retention/apply", ADMIN, { dryRun: true });
    expect(dry.status).toBe(200);
    expect(dry.json.deleted).toBeNull();
    expect(dry.json.preview).toMatchObject({ auditRows: 1, printJobs: 1, signatures: 1 });

    const applied = await call("POST", "/compliance/retention/apply", ADMIN, {});
    expect(applied.status).toBe(200);
    expect(applied.json.deleted).toMatchObject({ auditRows: 1, printJobs: 1, signatures: 1 });
    const chain = await call("GET", "/compliance/audit/verify", ADMIN);
    expect(chain.json, JSON.stringify(chain.json)).toMatchObject({ ok: true });
  });
});

describe("compliance reports", () => {
  it("exports CSV and PDF evidence and filters by template, printer and time", async () => {
    const id = await createTemplate();
    const job = startJob(db, { printerId: "zebra-1", payload: "^XA^XZ", operator: "alice", templateId: id, templateVersion: 1 });
    await call("POST", "/signatures", ADMIN, {
      meaning: "released",
      reason: "ready for production",
      targetType: "template",
      targetId: id,
      confirmation: ADMIN,
    });

    const csv = await call("GET", `/compliance/report?type=print&format=csv&templateId=${id}&printer=zebra-1`, "reviewer-token");
    expect(csv.status).toBe(200);
    expect(csv.headers.get("content-type")).toContain("text/csv");
    expect(csv.text).toContain("payloadHash");
    expect(csv.text).toContain(job.id);
    expect(csv.text).not.toContain("another-printer");

    const emptyFiltered = await call("GET", "/compliance/report?type=print&format=csv&printer=none", ADMIN);
    expect(emptyFiltered.text.split("\r\n").filter((line) => line && !line.startsWith("#")).length).toBe(1);

    const pdf = await call("GET", `/compliance/report?type=audit&format=pdf&templateId=${id}`, ADMIN);
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get("content-type")).toContain("application/pdf");
    expect(pdf.text.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf.text).toContain("LWLabel compliance evidence report");
    expect(pdf.text).toContain("%%EOF");

    const signatures = await call("GET", `/compliance/report?type=signatures&format=csv&templateId=${id}`, "reviewer-token");
    expect(signatures.text).toContain("ready for production");

    expect((await call("GET", "/compliance/report?type=bogus&format=csv", ADMIN)).status).toBe(400);
    expect((await call("GET", "/compliance/report?type=audit&format=xml", ADMIN)).status).toBe(400);
    expect((await call("GET", "/compliance/report?type=audit&format=csv", "designer-token")).status).toBe(403);
  });

  it("builds reports directly from the database", () => {
    const csv = buildComplianceCsv(db, "audit");
    expect(csv.content.startsWith("\uFEFF# LWLabel compliance evidence report")).toBe(true);
    const pdf = buildCompliancePdf(db, "print");
    expect(new TextDecoder().decode(pdf.slice(0, 8))).toBe("%PDF-1.4");
  });
});