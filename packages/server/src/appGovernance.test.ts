import { beforeEach, describe, expect, it } from "vitest";
import { designFile } from "@lwlabel/headless/testing";
import { createApp } from "./app.js";
import { openDb, type Db } from "./db.js";

const ADMIN = "admin-token";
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
  });
});

async function call(method: string, path: string, token: string, body?: unknown, extra?: Record<string, string>) {
  const res = await app.request(`/api/v1${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(extra ?? {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

describe("governance app API", () => {
  it("mints, uses, rotates and revokes scoped API tokens", async () => {
    const made = await call("POST", "/api-tokens", ADMIN, { name: "designer-ci", role: "designer", scopes: ["template:write"] });
    expect(made.status).toBe(200);
    const token = made.json.token as string;
    const record = made.json.record as { id: string; permissions: string[] };
    expect(record.permissions).toEqual(["template:write"]);
    expect(JSON.stringify((await call("GET", "/api-tokens", ADMIN)).json)).not.toContain(token);

    const created = await call("POST", "/templates", token, { name: "API 模板", designFile });
    expect(created.status).toBe(200);
    const read = await call("GET", "/templates", token);
    expect(read.status).toBe(403);

    const rotated = await call("POST", `/api-tokens/${record.id}/rotate`, ADMIN, {});
    expect(rotated.status).toBe(200);
    expect((await call("POST", "/templates", token, { name: "失效", designFile })).status).toBe(401);

    const fresh = rotated.json.token as string;
    expect((await call("POST", "/templates", fresh, { name: "新 token", designFile })).status).toBe(200);
    expect((await call("DELETE", `/api-tokens/${record.id}`, ADMIN)).status).toBe(200);
    expect((await call("POST", "/templates", fresh, { name: "吊销后", designFile })).status).toBe(401);
  });

  it("enforces role permissions with 403", async () => {
    const id = (await call("POST", "/templates", ADMIN, { name: "权限模板", designFile })).json.id as string;
    expect((await call("POST", `/templates/${id}/versions`, "designer-token", { designFile })).status).toBe(200);
    expect((await call("POST", `/templates/${id}/review`, "designer-token", { action: "submit" })).status).toBe(200);
    expect((await call("POST", `/templates/${id}/review`, "designer-token", { action: "approve" })).status).toBe(403);
    expect((await call("DELETE", `/templates/${id}`, "designer-token")).status).toBe(200);
  });

  it("requires a second reviewer for non-admin approval and publish", async () => {
    const id = (await call("POST", "/templates", ADMIN, { name: "双人复核", designFile })).json.id as string;
    expect((await call("POST", `/templates/${id}/review`, "designer-token", { action: "submit" })).status).toBe(200);
    const approved = await call("POST", `/templates/${id}/review`, "reviewer-token", { action: "approve", note: "ok" });
    expect(approved.status).toBe(200);
    // The same reviewer who approved cannot also publish: a second reviewer must sign off.
    const selfPublish = await call("POST", `/templates/${id}/publish`, "reviewer-token");
    expect(selfPublish.status).toBe(409);

    await call("PATCH", `/templates/${id}`, ADMIN, { status: "draft" });
    expect((await call("POST", `/templates/${id}/review`, "designer-token", { action: "submit" })).status).toBe(200);
    const minted = await call("POST", "/api-tokens", ADMIN, { name: "第二审核员", role: "reviewer" });
    expect(minted.status).toBe(200);
    const secondReviewer = minted.json.token as string;
    expect((await call("POST", `/templates/${id}/review`, secondReviewer, { action: "approve" })).status).toBe(200);
    expect((await call("GET", `/templates/${id}/reviews`, "designer-token")).status).toBe(200);
    expect((await call("GET", `/templates/${id}/reviews`, "designer-token")).json.reviews).toHaveLength(4);
    expect((await call("POST", `/templates/${id}/publish`, "reviewer-token")).status).toBe(200);
  });

  it("applies ACL filtering and blocks unauthorized files", async () => {
    const id = (await call("POST", "/templates", ADMIN, { name: "华东模板", folder: "/销售/华东", designFile })).json.id as string;
    await call("POST", "/governance/acl", ADMIN, {
      resourceType: "folder",
      resourceId: "/销售",
      principal: "role:reviewer",
      permission: "read",
    });
    expect((await call("GET", "/templates", "designer-token")).json.templates).toHaveLength(0);
    expect((await call("GET", `/templates/${id}`, "designer-token")).status).toBe(403);
    expect((await call("GET", "/templates", "reviewer-token")).json.templates).toHaveLength(1);
    expect((await call("POST", `/templates/${id}/versions`, "designer-token", { designFile })).status).toBe(403);
    expect((await call("GET", "/governance/acl", "designer-token")).status).toBe(403);
  });

  it("locks a template during checkout and blocks edits by others", async () => {
    const id = (await call("POST", "/templates", ADMIN, { name: "签出模板", designFile })).json.id as string;
    const checkedOut = await call("POST", `/templates/${id}/checkout`, "designer-token", { note: "改条码" });
    expect(checkedOut.status).toBe(200);
    expect(checkedOut.json.holder).toBe("designer");
    expect((await call("GET", `/templates/${id}/lock`, "designer-token")).json.lock).toMatchObject({ holder: "designer" });
    const blocked = await call("POST", `/templates/${id}/review`, "designer-token", { action: "submit" });
    expect(blocked.status).toBe(200);
    const adminEdit = await call("POST", `/templates/${id}/versions`, ADMIN, { designFile });
    expect(adminEdit.status).toBe(409);
    expect((await call("POST", `/templates/${id}/checkin`, "designer-token", {})).json.released).toBe(true);
    expect((await call("GET", `/templates/${id}/lock`, ADMIN)).json.lock).toBeNull();
  });

  it("promotes dev → qa → prod and reports governance notifications", async () => {
    const id = (await call("POST", "/templates", ADMIN, { name: "晋级模板", designFile })).json.id as string;
    expect((await call("POST", `/templates/${id}/promote`, "designer-token", { environment: "qa", version: 1 })).status).toBe(200);
    expect((await call("POST", `/templates/${id}/promote`, "designer-token", { environment: "prod", version: 1 })).status).toBe(403);
    expect((await call("POST", `/templates/${id}/promote`, ADMIN, { environment: "prod", version: 1 })).status).toBe(409);
    await call("POST", `/templates/${id}/review`, ADMIN, { action: "submit" });
    await call("POST", `/templates/${id}/review`, ADMIN, { action: "approve" });
    const prod = await call("POST", `/templates/${id}/promote`, ADMIN, { environment: "prod", version: 1 });
    expect(prod.status).toBe(200);
    expect((await call("GET", `/templates/${id}/environments`, ADMIN)).json.environments).toHaveLength(2);
    const feed = await call("GET", `/governance/notifications?templateId=${id}`, "designer-token");
    expect(feed.status).toBe(200);
    expect((feed.json.notifications as unknown[]).length).toBeGreaterThan(0);
    const roles = await call("GET", "/governance/roles", ADMIN);
    expect(roles.status).toBe(200);
    expect(roles.json.permissions).toContain("governance:manage");
  });

  it("rate limits repeated invalid bearer attempts", () => {
    const limited = createApp({ token: ADMIN, version: "test", printers: new Map(), db, roleTokens: { designer: "designer-token" } });
    return (async () => {
      let last = 0;
      for (let i = 0; i < 105; i++) {
        const res = await limited.request("/api/v1/templates", { headers: { authorization: "Bearer wrong" } });
        last = res.status;
      }
      expect(last).toBe(429);
    })();
  });
});