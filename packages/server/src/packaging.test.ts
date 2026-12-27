import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { openDb, type Db } from "./db.js";
import {
  aggregationSummary,
  clearChildren,
  exportAggregationCsv,
  getAggregationTree,
  getParentLink,
  importAggregationRows,
  linkChildren,
  listAggregationLinks,
  listAggregationRoots,
  listChildren,
  PackagingError,
  parseAggregationCsv,
  unlinkChild,
} from "./packaging.js";

const ADMIN = "admin-token";
const DESIGNER = "designer-token";
const OPERATOR = "operator-token";
let db: Db;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  db = openDb(":memory:");
  app = createApp({ token: ADMIN, version: "test", printers: new Map(), db, roleTokens: { designer: DESIGNER, operator: OPERATOR } });
});

async function call(method: string, path: string, token = ADMIN, body?: unknown) {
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
    // CSV responses stay as text
  }
  return { status: res.status, json, text, headers: res.headers };
}

describe("packaging links", () => {
  it("links children, moves re-parented children and stores metadata", () => {
    const first = linkChildren(db, {
      parentCode: "SSCC-1",
      childCodes: ["CASE-1", "CASE-2"],
      parentLevel: "pallet",
      childLevel: "case",
      gtin: "09501101530003",
      lot: "LOT-7",
      expiry: "2027-12-31",
      actor: "alice",
    });
    expect(first.linked).toBe(2);
    expect(first.updated).toBe(0);
    expect(first.children.map((c) => c.childCode)).toEqual(["CASE-1", "CASE-2"]);
    expect(first.children[0]?.createdBy).toBe("alice");
    expect(first.children[0]?.lot).toBe("LOT-7");

    const moved = linkChildren(db, { parentCode: "SSCC-2", childCodes: ["CASE-2"], actor: "bob" });
    expect(moved.linked).toBe(0);
    expect(moved.updated).toBe(1);
    expect(getParentLink(db, "CASE-2")?.parentCode).toBe("SSCC-2");
    expect(getParentLink(db, "CASE-2")?.createdBy).toBe("alice");
    expect(getParentLink(db, "CASE-2")?.lot).toBe("LOT-7");
    expect(listChildren(db, "SSCC-1").map((c) => c.childCode)).toEqual(["CASE-1"]);
  });

  it("rejects empty codes, self links, duplicates and cycles", () => {
    expect(() => linkChildren(db, { parentCode: " ", childCodes: ["A"] })).toThrow(PackagingError);
    expect(() => linkChildren(db, { parentCode: "P", childCodes: [] })).toThrow(/at least one/);
    expect(() => linkChildren(db, { parentCode: "P", childCodes: ["A", "A"] })).toThrow(/duplicates/);
    expect(() => linkChildren(db, { parentCode: "P", childCodes: ["P"] })).toThrow(/itself/);
    linkChildren(db, { parentCode: "P", childCodes: ["C"] });
    linkChildren(db, { parentCode: "C", childCodes: ["G"] });
    expect(() => linkChildren(db, { parentCode: "G", childCodes: ["P"] })).toThrow(/cycle/);
    expect(getParentLink(db, "P")).toBeNull();
  });

  it("unlinks a child or clears all children of a parent", () => {
    linkChildren(db, { parentCode: "P", childCodes: ["A", "B", "C"] });
    expect(unlinkChild(db, "B")).toBe(true);
    expect(unlinkChild(db, "B")).toBe(false);
    expect(listChildren(db, "P").map((c) => c.childCode)).toEqual(["A", "C"]);
    expect(clearChildren(db, "P")).toBe(2);
    expect(listChildren(db, "P")).toEqual([]);
  });

  it("builds trees, summaries, roots and guarded nested output", () => {
    linkChildren(db, { parentCode: "PALLET-1", childCodes: ["CASE-1", "CASE-2"] });
    linkChildren(db, { parentCode: "CASE-1", childCodes: ["ITEM-1", "ITEM-2"] });
    linkChildren(db, { parentCode: "CASE-2", childCodes: ["ITEM-3"] });
    linkChildren(db, { parentCode: "PALLET-2", childCodes: ["CASE-9"] });
    const tree = getAggregationTree(db, "PALLET-1");
    expect(tree.nodes).toBe(6);
    expect(tree.links).toBe(5);
    expect(tree.leaves).toBe(3);
    expect(tree.maxDepth).toBe(2);
    expect(tree.truncated).toBe(false);
    expect(tree.children.map((c) => c.code)).toEqual(["CASE-1", "CASE-2"]);
    expect(tree.children[0]?.children.map((c) => c.code)).toEqual(["ITEM-1", "ITEM-2"]);
    expect(aggregationSummary(db, "PALLET-1")).toMatchObject({ directChildren: 2, totalNodes: 6, leaves: 3, maxDepth: 2 });
    expect(listAggregationRoots(db)).toEqual(["PALLET-1", "PALLET-2"]);
    expect(listAggregationLinks(db, { root: "PALLET-1" })).toHaveLength(5);
    expect(listAggregationLinks(db, { parentCode: "CASE-1" })).toHaveLength(2);
    const limited = getAggregationTree(db, "PALLET-1", 3);
    expect(limited.truncated).toBe(true);
    expect(limited.nodes).toBe(3);
  });

  it("exports CSV with BOM and parses imports", () => {
    linkChildren(db, { parentCode: "P,1", childCodes: ['C"1'], lot: "L1", actor: "alice" });
    const csv = exportAggregationCsv(db, { root: "P,1" });
    expect(csv.rows).toBe(1);
    expect(csv.content.startsWith("\ufeffparent_code,child_code,")).toBe(true);
    expect(csv.content).toContain('"P,1","C""1"');
    const parsed = parseAggregationCsv("parent_code,child_code,parent_level,child_level,gtin,lot,expiry\r\nP1,C1,pallet,case,09501101530003,L9,2028-01-01\r\nP1,C2,,,,\r\n");
    expect(parsed).toEqual([
      { parentCode: "P1", childCode: "C1", parentLevel: "pallet", childLevel: "case", gtin: "09501101530003", lot: "L9", expiry: "2028-01-01" },
      { parentCode: "P1", childCode: "C2" },
    ]);
    const result = importAggregationRows(db, parsed, "importer");
    expect(result).toMatchObject({ ok: true, linked: 2, updated: 0, errors: [] });
    const reimport = importAggregationRows(db, [{ parentCode: "P2", childCode: "C1" }, { parentCode: "", childCode: "X" }], "importer");
    expect(reimport.ok).toBe(false);
    expect(reimport.linked).toBe(0);
    expect(reimport.updated).toBe(1);
    expect(reimport.errors).toHaveLength(1);
    expect(reimport.errors[0]?.index).toBe(1);
  });
});

describe("aggregation HTTP API", () => {
  it("requires authentication and print:run for writes", async () => {
    expect((await call("GET", "/aggregation/roots", "wrong")).status).toBe(401);
    const denied = await call("POST", "/aggregation/link", DESIGNER, { parentCode: "P", childCodes: ["C"] });
    expect(denied.status).toBe(403);
    expect((await call("GET", "/aggregation/roots", OPERATOR)).status).toBe(200);
  });

  it("links, reads trees, exports CSV, imports CSV and audits mutations", async () => {
    const link = await call("POST", "/aggregation/link", ADMIN, {
      parentCode: "PALLET-1",
      childCodes: ["CASE-1", "CASE-2"],
      parentLevel: "pallet",
      childLevel: "case",
    });
    expect(link.status).toBe(200);
    expect(link.json).toMatchObject({ parentCode: "PALLET-1", linked: 2, updated: 0 });
    expect((await call("POST", "/aggregation/link", ADMIN, { parentCode: "P", childCodes: ["P"] })).status).toBe(409);
    expect((await call("POST", "/aggregation/link", ADMIN, { parentCode: "P", childCodes: [] })).status).toBe(400);

    const tree = await call("GET", "/aggregation/tree?root=PALLET-1", OPERATOR);
    expect(tree.status).toBe(200);
    expect((tree.json.tree as { nodes: number }).nodes).toBe(3);
    expect((await call("GET", "/aggregation/tree", ADMIN)).status).toBe(400);
    expect((await call("GET", "/aggregation/roots", ADMIN)).json.roots).toEqual(["PALLET-1"]);
    expect(((await call("GET", "/aggregation/links?root=PALLET-1", ADMIN)).json.links as unknown[]).length).toBe(2);
    expect((await call("GET", "/aggregation/summary?root=PALLET-1", ADMIN)).json).toMatchObject({ totalNodes: 3, leaves: 2 });

    const csv = await call("GET", "/aggregation/export?root=PALLET-1", OPERATOR);
    expect(csv.status).toBe(200);
    expect(csv.headers.get("content-type")).toContain("text/csv");
    expect(csv.headers.get("x-row-count")).toBe("2");
    expect(csv.text).toContain("PALLET-1,CASE-1");
    expect((await call("GET", "/aggregation/export?format=pdf", ADMIN)).status).toBe(400);

    const imported = await call("POST", "/aggregation/import", ADMIN, { csv: "parent_code,child_code\r\nCASE-1,ITEM-1\r\n" });
    expect(imported.status).toBe(200);
    expect(imported.json).toMatchObject({ ok: true, linked: 1, updated: 0 });
    expect(getParentLink(db, "ITEM-1")?.parentCode).toBe("CASE-1");
    expect((await call("POST", "/aggregation/import", ADMIN, { rows: [] })).status).toBe(400);
    expect((await call("POST", "/aggregation/import", ADMIN, {})).status).toBe(400);

    const unlink = await call("POST", "/aggregation/unlink", ADMIN, { childCode: "CASE-2" });
    expect(unlink.json).toEqual({ unlinked: true, childCode: "CASE-2" });
    const clear = await call("POST", "/aggregation/clear", ADMIN, { parentCode: "PALLET-1" });
    expect(clear.json).toEqual({ removed: 1, parentCode: "PALLET-1" });

    const audit = await call("GET", "/audit?limit=50", ADMIN);
    expect(audit.status).toBe(200);
    const actions = (audit.json.entries as { action: string }[]).map((e) => e.action);
    expect(actions).toEqual(
      expect.arrayContaining(["aggregation.link", "aggregation.import", "aggregation.unlink", "aggregation.clear"]),
    );
    const verified = await call("GET", "/compliance/audit/verify", ADMIN);
    expect(verified.json.ok).toBe(true);
  });
});