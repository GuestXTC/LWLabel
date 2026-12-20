import { beforeEach, describe, expect, it } from "vitest";
import { designFile } from "@lwlabel/headless/testing";
import { createApp } from "./app.js";
import { openDb } from "./db.js";

const TOKEN = "test-token";
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  app = createApp({ token: TOKEN, version: "test", printers: new Map(), db: openDb(":memory:") });
});

const auth = { authorization: `Bearer ${TOKEN}` };

async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = auth) {
  const res = await app.request(`/api/v1${path}`, {
    method,
    headers: body === undefined ? headers : { ...headers, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

const create = (name = "箱贴 A", folder = "/箱贴") => call("POST", "/templates", { name, folder, designFile });

describe("template routes", () => {
  it("creates a template and answers with its head version", async () => {
    const { status, json } = await create();
    expect(status).toBe(200);
    expect(json).toMatchObject({ name: "箱贴 A", folder: "/箱贴", status: "draft", currentVersion: 1, dpi: 203 });
    expect(typeof json.id).toBe("string");
  });

  it("rejects an unknown field instead of ignoring it", async () => {
    const { status, json } = await call("POST", "/templates", { name: "x", designFile, draft: true });
    expect(status).toBe(400);
    expect(JSON.stringify(json)).toMatch(/draft/);
  });

  it("rejects inputs that are not valid label designs", async () => {
    const notLabel = await call("POST", "/templates", { name: "x", designFile: { label: "not a label", pages: [] } });
    expect(notLabel.status).toBe(400);
    const emptyPages = await call("POST", "/templates", { name: "x", designFile: { ...designFile, pages: [] } });
    expect(emptyPages.status).toBe(400);
    const zeroWidth = await call("POST", "/templates", {
      name: "x",
      designFile: { ...designFile, label: { ...designFile.label, widthMm: 0 } },
    });
    expect(zeroWidth.status).toBe(400);

    const created = await create();
    const badVersion = await call("POST", `/templates/${created.json.id as string}/versions`, {
      designFile: { ...designFile, label: { ...designFile.label, dpmm: 0 } },
    });
    expect(badVersion.status).toBe(400);
  });

  it("stores only canonical design data and strips crafted payload fields", async () => {
    const crafted = {
      ...designFile,
      payload: "MZ pretend executable",
      pages: [
        {
          ...designFile.pages[0],
          hidden: "<script>alert(1)</script>",
          objects: [
            {
              id: "t1",
              type: "text",
              x: 10,
              y: 10,
              rotation: 0,
              extra: "drop me",
              props: { content: "HELLO", _gfaCache: "^GFA,999,999,1,FF", evil: "MZ payload" },
            },
          ],
        },
      ],
    };
    const created = await call("POST", "/templates", { name: "clean", designFile: crafted });
    expect(created.status).toBe(200);
    const id = created.json.id as string;
    const detail = await call("GET", `/templates/${id}`);
    expect(JSON.stringify(detail.json)).not.toContain("pretend");
    expect(JSON.stringify(detail.json)).not.toContain("script");
    expect(JSON.stringify(detail.json)).not.toContain("_gfaCache");
    expect(JSON.stringify(detail.json)).not.toContain("evil");
    expect(JSON.stringify(detail.json)).toContain("HELLO");

    const added = await call("POST", `/templates/${id}/versions`, { designFile: crafted });
    expect(added.status).toBe(200);
    const version = await call("GET", `/templates/${id}/versions/2`);
    expect(JSON.stringify(version.json)).not.toContain("MZ payload");
    expect(JSON.stringify(version.json)).toContain("HELLO");
  });

  it("refuses unknown object types in cloud templates", async () => {
    const unknown = {
      ...designFile,
      pages: [{ objects: [{ id: "x1", type: "virus", x: 0, y: 0, rotation: 0, props: {} }] }],
    };
    expect((await call("POST", "/templates", { name: "x", designFile: unknown })).status).toBe(400);
  });

  it("lists newest first and hides archived templates", async () => {
    const a = await create("A");
    await create("B");
    await call("DELETE", `/templates/${a.json.id as string}`);
    const { json } = await call("GET", "/templates");
    expect((json.templates as { name: string }[]).map((t) => t.name)).toEqual(["B"]);
  });

  it("searches by name and filters by folder", async () => {
    await create("箱贴 A", "/箱贴");
    await create("货架签", "/货架");
    expect(((await call("GET", "/templates?q=%E7%AE%B1")).json.templates as { name: string }[]).map((t) => t.name)).toEqual([
      "箱贴 A",
    ]);
    expect(((await call("GET", "/templates?folder=%2F%E8%B4%A7%E6%9E%B6")).json.templates as unknown[]).length).toBe(1);
  });

  it("returns the current body on detail", async () => {
    const { json } = await create();
    const detail = await call("GET", `/templates/${json.id as string}`);
    expect(detail.status).toBe(200);
    const current = detail.json.current as { version: number; designFile: { label: { widthMm: number } } };
    expect(current.version).toBe(1);
    expect(current.designFile.label.widthMm).toBe(100);
  });

  it("renames and moves with PATCH", async () => {
    const { json } = await create();
    const patched = await call("PATCH", `/templates/${json.id as string}`, { name: "箱贴 B", folder: "/外箱" });
    expect(patched.json).toMatchObject({ name: "箱贴 B", folder: "/外箱" });
  });

  it("appends a version and reads any version back", async () => {
    const { json } = await create();
    const id = json.id as string;
    const taller = { ...designFile, label: { ...designFile.label, heightMm: 70 } };
    const added = await call("POST", `/templates/${id}/versions`, { designFile: taller, note: "加高" });
    expect(added.json).toMatchObject({ version: 2, note: "加高" });

    const first = await call("GET", `/templates/${id}/versions/1`);
    expect((first.json.designFile as { label: { heightMm: number } }).label.heightMm).toBe(50);
    const list = await call("GET", `/templates/${id}/versions`);
    expect((list.json.versions as { version: number }[]).map((v) => v.version)).toEqual([2, 1]);
  });

  it("rolls back to an old body as a new head", async () => {
    const { json } = await create();
    const id = json.id as string;
    await call("POST", `/templates/${id}/versions`, {
      designFile: { ...designFile, label: { ...designFile.label, widthMm: 80 } },
    });
    const rolled = await call("POST", `/templates/${id}/rollback/1`);
    expect(rolled.json).toMatchObject({ version: 3, note: "rollback of v1" });
    const detail = await call("GET", `/templates/${id}`);
    expect((detail.json.template as { widthMm: number }).widthMm).toBe(100);
  });

  it("publishes a draft", async () => {
    const { json } = await create();
    const published = await call("POST", `/templates/${json.id as string}/publish`);
    expect(published.json.status).toBe("approved");
  });

  it("answers 404 for an unknown id and 409 for a version on an archived template", async () => {
    expect((await call("GET", "/templates/missing")).status).toBe(404);
    const { json } = await create();
    const id = json.id as string;
    await call("DELETE", `/templates/${id}`);
    const refused = await call("POST", `/templates/${id}/versions`, { designFile });
    expect(refused.status).toBe(409);
  });

  it("keeps the token gate in front of every template route", async () => {
    expect((await call("GET", "/templates", undefined, {})).status).toBe(401);
    expect((await call("POST", "/templates", { name: "x", designFile }, {})).status).toBe(401);
  });

  it("locks an approved template against new versions and rollback until unlocked", async () => {
    const { json } = await create();
    const id = json.id as string;
    await call("POST", `/templates/${id}/publish`);
    expect((await call("POST", `/templates/${id}/versions`, { designFile })).status).toBe(409);
    expect((await call("POST", `/templates/${id}/rollback/1`)).status).toBe(409);
    await call("PATCH", `/templates/${id}`, { status: "draft" });
    expect((await call("POST", `/templates/${id}/versions`, { designFile })).status).toBe(200);
  });

  it("diffs two versions over HTTP", async () => {
    const { json } = await create();
    const id = json.id as string;
    const taller = { ...designFile, label: { ...designFile.label, heightMm: 70 } };
    await call("POST", `/templates/${id}/versions`, { designFile: taller });
    const { status, json: body } = await call("GET", `/templates/${id}/diff?from=1&to=2`);
    expect(status).toBe(200);
    const diff = body.diff as { identical: boolean; labelChanges: { path: string; from: unknown; to: unknown }[] };
    expect(diff.identical).toBe(false);
    expect(diff.labelChanges).toEqual([{ path: "heightMm", from: 50, to: 70 }]);
  });

  it("creates and lists size variants", async () => {
    const master = await create("母版");
    const masterId = master.json.id as string;
    const variant = await call("POST", "/templates", {
      name: "母版 小号",
      designFile,
      variantGroup: masterId,
      variantLabel: "60×40",
    });
    expect(variant.json).toMatchObject({ variantGroup: masterId, variantLabel: "60×40" });
    const list = await call("GET", `/templates/${variant.json.id as string}/variants`);
    expect(list.status).toBe(200);
    expect(list.json.group).toBe(masterId);
    expect((list.json.variants as { id: string }[]).map((v) => v.id).sort()).toEqual([masterId, variant.json.id as string].sort());
  });
});
