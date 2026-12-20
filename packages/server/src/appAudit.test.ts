import { beforeEach, describe, expect, it } from "vitest";
import { designFile } from "@lwlabel/headless/testing";
import { createApp } from "./app.js";
import { openDb } from "./db.js";

const ADMIN = "admin-token";
const VIEWER = "viewer-token";
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  app = createApp({
    token: ADMIN,
    readonlyToken: VIEWER,
    version: "test",
    printers: new Map(),
    db: openDb(":memory:"),
  });
});

async function call(method: string, path: string, token: string, body?: unknown) {
  const res = await app.request(`/api/v1${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

describe("token roles", () => {
  it("lets the read-only token browse templates but not create them", async () => {
    const created = await call("POST", "/templates", ADMIN, { name: "箱贴 A", designFile });
    expect(created.status).toBe(200);

    const listed = await call("GET", "/templates", VIEWER);
    expect(listed.status).toBe(200);
    expect((listed.json.templates as { name: string }[]).map((t) => t.name)).toEqual(["箱贴 A"]);

    const refused = await call("POST", "/templates", VIEWER, { name: "越权", designFile });
    expect(refused.status).toBe(403);
    expect(JSON.stringify(refused.json)).toMatch(/read-only/);
    expect((await call("GET", "/templates", VIEWER)).json.templates as unknown[]).toHaveLength(1);
  });

  it("refuses print and import writes with the read-only token", async () => {
    const send = await call("POST", "/printers/p1/send", VIEWER, { zpl: "^XA^XZ" });
    expect(send.status).toBe(403);
    const imported = await call("POST", "/print-jobs/import", VIEWER, { rows: [] });
    expect(imported.status).toBe(403);
  });

  it("keeps the read-only token unable to read the audit log", async () => {
    const refused = await call("GET", "/audit", VIEWER);
    expect(refused.status).toBe(403);
    expect(JSON.stringify(refused.json)).toMatch(/admin token/);
  });

  it("rejects a read-only token that equals the admin token", () => {
    expect(() =>
      createApp({ token: ADMIN, readonlyToken: ADMIN, version: "test", printers: new Map(), db: openDb(":memory:") }),
    ).toThrow(/must differ/);
  });
});

describe("audit log", () => {
  it("records template mutations with role and author, newest first and filterable", async () => {
    const created = await call("POST", "/templates", ADMIN, { name: "箱贴 A", designFile });
    const id = created.json.id as string;
    await call("POST", `/templates/${id}/versions`, ADMIN, { designFile, note: "加高", author: "alice" });
    await call("POST", `/templates/${id}/publish`, ADMIN);

    const all = await call("GET", "/audit", ADMIN);
    expect(all.status).toBe(200);
    expect(all.json.total).toBe(3);
    const entries = all.json.entries as { action: string; targetId: string; actor: string; role: string; detail: string }[];
    expect(entries.map((e) => e.action)).toEqual(["template.publish", "template.version", "template.create"]);
    expect(entries[1]).toMatchObject({ targetId: id, actor: "alice", role: "admin" });
    expect(entries[1]!.detail).toMatch(/v2: 加高/);

    const filtered = await call("GET", `/audit?action=template.version&targetId=${id}&limit=1`, ADMIN);
    expect(filtered.json.total).toBe(1);
    expect((filtered.json.entries as { action: string }[])[0]?.action).toBe("template.version");
  });

  it("records print imports and does not log failed writes", async () => {
    const imported = await call("POST", "/print-jobs/import", ADMIN, {
      rows: [
        {
          ts: 1797162456610,
          transport: "local",
          target: "HP",
          bytes: 10,
          result: "sent",
          attempts: 1,
          durationMs: 2,
        },
      ],
    });
    expect(imported.status).toBe(200);
    await call("POST", "/templates", VIEWER, { name: "refused", designFile });

    const log = await call("GET", "/audit", ADMIN);
    expect(log.json.total).toBe(1);
    expect((log.json.entries as { action: string; detail: string }[])[0]).toMatchObject({
      action: "print.import",
      detail: "imported 1, skipped 0",
    });
  });
});