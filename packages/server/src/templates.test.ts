import { beforeEach, describe, expect, it } from "vitest";
import type { DesignFileJson } from "@lwlabel/headless";
import { designFile, demoLabel } from "@lwlabel/headless/testing";
import { openDb, type Db } from "./db.js";
import {
  addVersion,
  archiveTemplate,
  createTemplate,
  diffVersions,
  getTemplate,
  getTemplateWithCurrent,
  getVersion,
  listTemplates,
  listVariants,
  listVersions,
  publishTemplate,
  reviewTemplate,
  rollback,
  TemplateError,
  updateTemplate,
} from "./templates.js";

let db: Db;

beforeEach(() => {
  db = openDb(":memory:");
});

const sheet = designFile as unknown as DesignFileJson;

const seed = () => createTemplate(db, { name: "箱贴 A", folder: "/箱贴", designFile: sheet });

describe("createTemplate", () => {
  it("stores the label size and the resolution from the design", () => {
    const template = seed();
    expect(template).toMatchObject({
      name: "箱贴 A",
      folder: "/箱贴",
      widthMm: 100,
      heightMm: 50,
      dpi: 203,
      status: "draft",
      currentVersion: 1,
    });
  });

  it("writes version 1 with a digest of the stored JSON", () => {
    const template = seed();
    const versions = listVersions(db, template.id);
    expect(versions).toHaveLength(1);
    expect(versions[0]).toMatchObject({ templateId: template.id, version: 1, note: null, author: null });
    expect(versions[0]?.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("reads a 300 dpi label from its dpmm", () => {
    const dense = { ...demoLabel, label: { widthMm: 60, heightMm: 40, dpmm: 12 } } as unknown as DesignFileJson;
    const template = createTemplate(db, { name: "高精", designFile: dense });
    expect(template.dpi).toBe(305);
  });
});

describe("listTemplates", () => {
  it("leaves archived templates off the shelf", () => {
    const kept = seed();
    const gone = createTemplate(db, { name: "旧版", designFile: sheet });
    archiveTemplate(db, gone.id);
    expect(listTemplates(db).map((t) => t.id)).toEqual([kept.id]);
    expect(listTemplates(db, { status: "archived" }).map((t) => t.id)).toEqual([gone.id]);
  });

  it("filters by folder and by name fragment", () => {
    const box = seed();
    const shelf = createTemplate(db, { name: "货架签", folder: "/货架", designFile: sheet });
    expect(listTemplates(db, { folder: "/货架" }).map((t) => t.id)).toEqual([shelf.id]);
    expect(listTemplates(db, { q: "箱" }).map((t) => t.id)).toEqual([box.id]);
  });

  it("treats % and _ in the query as text", () => {
    seed();
    createTemplate(db, { name: "100% 纯棉", designFile: sheet });
    expect(listTemplates(db, { q: "100% 纯棉" }).map((t) => t.name)).toEqual(["100% 纯棉"]);
  });
});

describe("versions", () => {
  it("appends the next version and moves the head", () => {
    const template = seed();
    const edited = { ...sheet, label: { ...sheet.label, heightMm: 70 } } as DesignFileJson;
    const version = addVersion(db, template.id, { designFile: edited, note: "加高", author: "hiliu" });
    expect(version).toMatchObject({ version: 2, note: "加高", author: "hiliu" });
    expect(getTemplate(db, template.id).currentVersion).toBe(2);
    expect(getTemplateWithCurrent(db, template.id).current.designFile.label.heightMm).toBe(70);
  });

  it("keeps every version readable and numbered down the list", () => {
    const template = seed();
    addVersion(db, template.id, { designFile: sheet });
    addVersion(db, template.id, { designFile: sheet });
    expect(listVersions(db, template.id).map((v) => v.version)).toEqual([3, 2, 1]);
    expect(getVersion(db, template.id, 1).designFile.label.widthMm).toBe(100);
  });

  it("rolls back by copying the old body verbatim into a new head", () => {
    const template = seed();
    const edited = { ...sheet, label: { ...sheet.label, widthMm: 80 } } as DesignFileJson;
    addVersion(db, template.id, { designFile: edited });
    const first = listVersions(db, template.id).find((v) => v.version === 1);

    const rolled = rollback(db, template.id, 1);
    expect(rolled.version).toBe(3);
    expect(rolled.note).toBe("rollback of v1");
    expect(getTemplate(db, template.id).currentVersion).toBe(3);
    // Same body bytes, so the same digest.
    expect(rolled.sha256).toBe(first?.sha256);
    expect(getTemplateWithCurrent(db, template.id).template.widthMm).toBe(100);
  });

  it("refuses new versions once archived", () => {
    const template = seed();
    archiveTemplate(db, template.id);
    expect(() => addVersion(db, template.id, { designFile: sheet })).toThrow(TemplateError);
    expect(() => rollback(db, template.id, 1)).toThrow(/archived/);
  });

  it("answers not_found for an unknown template or version", () => {
    const template = seed();
    expect(() => getVersion(db, template.id, 9)).toThrow(/no version 9/);
    expect(() => getTemplate(db, "missing")).toThrow(/no template with id missing/);
  });
});

describe("template metadata", () => {
  it("renames and moves a template", () => {
    const template = seed();
    const moved = updateTemplate(db, template.id, { name: "箱贴 B", folder: "/外箱" });
    expect(moved).toMatchObject({ name: "箱贴 B", folder: "/外箱" });
  });

  it("publishes a draft once and refuses an archived template", () => {
    const template = seed();
    expect(publishTemplate(db, template.id).status).toBe("approved");
    expect(publishTemplate(db, template.id).status).toBe("approved");
    const gone = archiveTemplate(db, template.id);
    expect(gone.status).toBe("archived");
    expect(() => publishTemplate(db, template.id)).toThrow(/archived/);
  });

  it("locks approved templates until they are switched back to draft", () => {
    const template = seed();
    publishTemplate(db, template.id);
    expect(() => addVersion(db, template.id, { designFile: sheet })).toThrow(/locked/);
    expect(() => rollback(db, template.id, 1)).toThrow(/locked/);
    expect(() => addVersion(db, template.id, { designFile: sheet })).toThrow(TemplateError);
    updateTemplate(db, template.id, { status: "draft" });
    expect(addVersion(db, template.id, { designFile: sheet }).version).toBe(2);
  });

  it("runs the review workflow and keeps in-review templates locked", () => {
    const template = seed();
    expect(reviewTemplate(db, template.id, "submit").status).toBe("in_review");
    expect(() => addVersion(db, template.id, { designFile: sheet })).toThrow(/locked/);
    expect(reviewTemplate(db, template.id, "reject").status).toBe("draft");
    expect(reviewTemplate(db, template.id, "submit").status).toBe("in_review");
    expect(reviewTemplate(db, template.id, "approve").status).toBe("approved");
    expect(() => reviewTemplate(db, template.id, "submit")).toThrow(/only a draft/);
  });

  it("keeps size variants in one family and lists them together", () => {
    const master = seed();
    const small = createTemplate(db, {
      name: "箱贴 A 小号",
      designFile: sheet,
      variantGroup: master.id,
      variantLabel: "60×40",
    });
    expect(small.variantGroup).toBe(master.id);
    expect(small.variantLabel).toBe("60×40");
    expect(listVariants(db, master.id).map((t) => t.id).sort()).toEqual([master.id, small.id].sort());
    expect(listVariants(db, small.id).map((t) => t.id).sort()).toEqual([master.id, small.id].sort());
  });
});

describe("diffVersions", () => {
  it("reports identical copies as identical", () => {
    const template = seed();
    const diff = diffVersions(db, template.id, 1, 1);
    expect(diff.identical).toBe(true);
    expect(diff.changed).toEqual([]);
  });

  it("reports label, object and variable changes between versions", () => {
    const template = seed();
    const base = structuredClone(sheet) as unknown as {
      label: Record<string, unknown>;
      pages: { objects: { id?: string; type?: string; props?: Record<string, unknown> }[] }[];
      variables?: { id?: string; name?: string; defaultValue?: unknown }[];
    };
    const firstObj = base.pages[0]?.objects[0];
    const firstId = firstObj?.id ?? "obj-1";
    if (firstObj) firstObj.id = firstId;
    const edited = structuredClone(base);
    edited.label.heightMm = 70;
    const target = edited.pages[0]?.objects[0];
    if (target) {
      target.props = { ...(target.props ?? {}), content: "改过了" };
    }
    edited.pages[0]?.objects.push({ id: "new-object", type: "text", props: { content: "新增" } });
    edited.variables = [{ id: "v1", name: "lot", defaultValue: "A1" }];
    const v2 = structuredClone(base);
    v2.variables = [];
    addVersion(db, template.id, { designFile: v2 as unknown as DesignFileJson });
    addVersion(db, template.id, { designFile: edited as unknown as DesignFileJson });

    const diff = diffVersions(db, template.id, 2, 3);
    expect(diff.identical).toBe(false);
    expect(diff.labelChanges).toEqual([{ path: "heightMm", from: 50, to: 70 }]);
    expect(diff.variables.added).toContain("lot");
    expect(diff.added).toEqual([{ id: "new-object", type: "text" }]);
    if (target) {
      expect(diff.changed.some((c) => c.id === firstId && c.fields.some((f) => f.path === "props"))).toBe(true);
    }
  });
});
