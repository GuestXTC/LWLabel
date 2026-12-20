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

const create = async () => {
  const res = await call("POST", "/templates", ADMIN, { name: "箱贴 A", designFile });
  return res.json.id as string;
};

describe("template review workflow", () => {
  it("walks draft → in_review → approved and locks editing while in review", async () => {
    const id = await create();
    const submitted = await call("POST", `/templates/${id}/review`, ADMIN, { action: "submit", actor: "alice" });
    expect(submitted.status).toBe(200);
    expect(submitted.json.status).toBe("in_review");

    const locked = await call("POST", `/templates/${id}/versions`, ADMIN, { designFile });
    expect(locked.status).toBe(409);
    expect(JSON.stringify(locked.json)).toMatch(/locked/);

    const approved = await call("POST", `/templates/${id}/review`, ADMIN, {
      action: "approve",
      actor: "bob",
      note: "尺寸和条码检查通过",
    });
    expect(approved.status).toBe(200);
    expect(approved.json.status).toBe("approved");

    const comments = await call("GET", `/templates/${id}/comments`, VIEWER);
    expect(comments.status).toBe(200);
    const rows = comments.json.comments as { author: string; body: string; version: number; resolved: boolean }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ author: "bob", body: "尺寸和条码检查通过", version: 1, resolved: false });
  });

  it("sends a template back to draft and refuses out-of-order transitions", async () => {
    const id = await create();
    const early = await call("POST", `/templates/${id}/review`, ADMIN, { action: "approve" });
    expect(early.status).toBe(409);

    await call("POST", `/templates/${id}/review`, ADMIN, { action: "submit" });
    const rejected = await call("POST", `/templates/${id}/review`, ADMIN, { action: "reject", note: "标题字号偏小" });
    expect(rejected.status).toBe(200);
    expect(rejected.json.status).toBe("draft");

    const approved = await call("POST", `/templates/${id}/review`, ADMIN, { action: "approve" });
    expect(approved.status).toBe(409);
  });
});

describe("template comments", () => {
  it("adds, resolves and reopens comments, and records audit entries", async () => {
    const id = await create();
    const added = await call("POST", `/templates/${id}/comments`, ADMIN, {
      body: "左下角留白不够",
      author: "alice",
    });
    expect(added.status).toBe(200);
    const comment = added.json as { id: number; resolved: boolean; author: string; version: number };
    expect(comment).toMatchObject({ author: "alice", resolved: false, version: 1 });

    const resolved = await call("PATCH", `/templates/${id}/comments/${comment.id}`, ADMIN, { resolved: true });
    expect(resolved.status).toBe(200);
    expect(resolved.json.resolved).toBe(true);

    const reopened = await call("PATCH", `/templates/${id}/comments/${comment.id}`, ADMIN, { resolved: false });
    expect(reopened.json.resolved).toBe(false);

    const audit = await call("GET", `/audit?targetId=${id}`, ADMIN);
    const actions = (audit.json.entries as { action: string }[]).map((e) => e.action);
    expect(actions).toContain("template.comment");
    expect(actions).toContain("template.comment.resolve");

    const missing = await call("PATCH", `/templates/${id}/comments/999`, ADMIN, { resolved: true });
    expect(missing.status).toBe(404);
  });

  it("lets the read-only token read comments but not write them", async () => {
    const id = await create();
    await call("POST", `/templates/${id}/comments`, ADMIN, { body: "第一版" });
    const read = await call("GET", `/templates/${id}/comments`, VIEWER);
    expect(read.status).toBe(200);
    expect(read.json.comments as unknown[]).toHaveLength(1);

    const write = await call("POST", `/templates/${id}/comments`, VIEWER, { body: "越权" });
    expect(write.status).toBe(403);
    const review = await call("POST", `/templates/${id}/review`, VIEWER, { action: "submit" });
    expect(review.status).toBe(403);
  });
});