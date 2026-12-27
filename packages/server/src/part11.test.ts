import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import { designFile } from "@lwlabel/headless/testing";
import { createApp } from "./app.js";
import { openDb, type Db } from "./db.js";
import {
  buildPart11Evidence,
  renderPart11EvidenceMarkdown,
  verifyPart11Evidence,
  VALIDATION_PROTOCOL_TEMPLATE,
  type Part11Evidence,
} from "./part11.js";
import { GHS_SAMPLE_DATA } from "@lwlabel/headless";

const ADMIN = "admin-token";
let db: Db;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  db = openDb(":memory:");
  app = createApp({
    token: ADMIN,
    version: "0.0.96-test",
    printers: new Map(),
    db,
    roleTokens: { designer: "designer-token", reviewer: "reviewer-token" },
    signPassword: "sign-secret",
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
    // Markdown / binary responses are inspected through text.
  }
  return { status: res.status, json, text, headers: res.headers };
}

describe("Part 11 evidence bundle", () => {
  it("collects audited records, signatures, retention and a verifiable checksum", async () => {
    const created = await call("POST", "/templates", ADMIN, { name: "合规证据模板", designFile });
    expect(created.status).toBe(200);
    const templateId = created.json.id as string;
    const signed = await call("POST", "/signatures", "reviewer-token", {
      meaning: "approved",
      reason: "核对标签内容无误",
      targetType: "template",
      targetId: templateId,
      confirmation: "reviewer-token",
    });
    expect(signed.status).toBe(200);

    const evidence = buildPart11Evidence(db, { version: "0.0.96-test", now: new Date("2026-12-27T08:00:00.000Z") });
    expect(evidence.schemaVersion).toBe(1);
    expect(evidence.system).toMatchObject({ product: "LWLabel", version: "0.0.96-test" });
    expect(evidence.generatedAt).toBe("2026-12-27T08:00:00.000Z");
    expect(evidence.counts.templates).toBe(1);
    expect(evidence.counts.templateVersions).toBe(1);
    expect(evidence.counts.signatures).toBe(1);
    expect(evidence.auditChain.ok).toBe(true);
    expect(evidence.templates[0]).toMatchObject({ id: templateId, currentVersion: 1 });
    expect(evidence.templates[0]?.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(evidence.signatures.latest).toHaveLength(1);
    expect(evidence.signatures.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(evidence.retention.auditDays).toBeGreaterThan(0);
    expect(evidence.controls.some((c) => c.section === "§11.10(b)" && c.status === "implemented")).toBe(true);
    expect(evidence.limitations.length).toBeGreaterThan(0);
    expect(verifyPart11Evidence(evidence)).toMatchObject({ ok: true });

    const tampered: Part11Evidence = { ...evidence, generatedAt: "2026-12-27T08:00:01.000Z" };
    const checked = verifyPart11Evidence(tampered);
    expect(checked.ok).toBe(false);
    expect(checked.actual).not.toBe(checked.expected);
  });

  it("renders a human-readable Markdown evidence pack", () => {
    const evidence = buildPart11Evidence(db, { version: "0.0.96-test" });
    const markdown = renderPart11EvidenceMarkdown(evidence);
    expect(markdown).toContain("# LWLabel 21 CFR Part 11 合规证据包");
    expect(markdown).toContain(evidence.integrity.checksum);
    expect(markdown).toContain("## 2. 审计链校验");
    expect(markdown).toContain("§11.10(e)");
    expect(markdown).toContain("validation-protocol-template.md");
    expect(markdown).toContain("not certified");
  });

  it("keeps the shipped validation protocol document in sync with the API constant", () => {
    const docPath = resolve(dirname(fileURLToPath(import.meta.url)), "../../../docs/compliance/validation-protocol-template.md");
    const doc = readFileSync(docPath, "utf8").replace(/\r\n/g, "\n").trim();
    expect(doc).toBe(VALIDATION_PROTOCOL_TEMPLATE.replace(/\r\n/g, "\n").trim());
    for (const section of ["IQ 安装确认", "OQ 运行确认", "PQ 性能确认", "偏差与变更记录", "结论与批准"]) {
      expect(doc).toContain(section);
    }
  });
});

describe("compliance API: evidence, validation template and GHS", () => {
  it("exports JSON and Markdown evidence, auditing each export", async () => {
    const json = await call("GET", "/compliance/part11/evidence", ADMIN);
    expect(json.status).toBe(200);
    expect(json.json.schemaVersion).toBe(1);
    expect(json.json.system).toMatchObject({ version: "0.0.96-test" });
    expect(json.json).toHaveProperty("integrity.checksum");
    expect(verifyPart11Evidence(json.json as unknown as Part11Evidence).ok).toBe(true);

    const audit = db.prepare("SELECT action FROM audit_log WHERE action = 'compliance.part11.export'").all() as { action: string }[];
    expect(audit).toHaveLength(1);

    const md = await call("GET", "/compliance/part11/evidence?format=markdown", ADMIN);
    expect(md.status).toBe(200);
    expect(md.headers.get("content-type")).toContain("text/markdown");
    expect(md.headers.get("x-lwlabel-evidence-sha256")).toMatch(/^[0-9a-f]{64}$/);
    expect(md.text).toContain("# LWLabel 21 CFR Part 11 合规证据包");

    expect((await call("GET", "/compliance/part11/evidence?format=html", ADMIN)).status).toBe(400);
    expect((await call("GET", "/compliance/part11/evidence", "designer-token")).status).toBe(403);
  });

  it("serves the validation protocol template in JSON and Markdown", async () => {
    const json = await call("GET", "/compliance/validation-template", "reviewer-token");
    expect(json.status).toBe(200);
    expect(json.json.id).toBe("lwlabel-part11-validation-v1");
    expect(json.json.stages).toEqual(["IQ", "OQ", "PQ"]);
    expect(json.json.markdown).toBe(VALIDATION_PROTOCOL_TEMPLATE);

    const md = await call("GET", "/compliance/validation-template?format=markdown", ADMIN);
    expect(md.status).toBe(200);
    expect(md.headers.get("content-type")).toContain("text/markdown");
    expect(md.text).toContain("IQ 安装确认");
    expect((await call("GET", "/compliance/validation-template?format=pdf", ADMIN)).status).toBe(400);
    expect((await call("GET", "/compliance/validation-template", "designer-token")).status).toBe(403);
  });

  it("lists the GHS pictogram pack and validates label data", async () => {
    const list = await call("GET", "/compliance/ghs/pictograms", ADMIN);
    expect(list.status).toBe(200);
    const pictograms = list.json.pictograms as { code: string; file: string }[];
    expect(pictograms).toHaveLength(9);
    expect(pictograms.map((p) => p.code)).toEqual(["GHS01", "GHS02", "GHS03", "GHS04", "GHS05", "GHS06", "GHS07", "GHS08", "GHS09"]);
    expect(pictograms[0]?.file).toBe("ghs/GHS01.svg");

    const valid = await call("POST", "/compliance/ghs/validate", ADMIN, GHS_SAMPLE_DATA);
    expect(valid.status).toBe(200);
    expect(valid.json.valid).toBe(true);
    expect(valid.json.normalized).toMatchObject({ signalWord: "danger", pictograms: ["GHS02", "GHS07"] });

    const invalid = await call("POST", "/compliance/ghs/validate", ADMIN, {
      signalWord: "危险",
      hCodes: "NOPE",
      pictograms: "GHS99",
    });
    expect(invalid.status).toBe(200);
    expect(invalid.json.valid).toBe(false);

    expect((await call("POST", "/compliance/ghs/validate", ADMIN, [])).status).toBe(400);
    expect((await call("GET", "/compliance/ghs/pictograms", "designer-token")).status).toBe(403);
  });
});