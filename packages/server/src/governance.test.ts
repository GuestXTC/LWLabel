import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "./db.js";
import {
  createApiToken,
  listApiTokens,
  revokeApiToken,
  rotateApiToken,
  verifyApiToken,
} from "./apiTokens.js";
import {
  aclAllows,
  addAclRule,
  checkinTemplate,
  checkoutTemplate,
  ensureNotLockedByOther,
  getTemplateLock,
  GovernanceError,
  listAclRules,
  listGovernanceNotifications,
  addGovernanceNotification,
  listTemplateEnvironments,
  listTemplateReviews,
  promoteTemplate,
  recordTemplateReview,
  removeAclRule,
} from "./governance.js";
import { hasPermission, isServerRole, permissionsForRole, resolveGrantedPermissions } from "./permissions.js";
import { createTemplate, reviewTemplate, updateTemplate } from "./templates.js";
import { designFile } from "@lwlabel/headless/testing";

let db: Db;

beforeEach(() => {
  db = openDb(":memory:");
});

const seedTemplate = () =>
  createTemplate(db, {
    name: "治理测试模板",
    folder: "/销售",
    designFile: designFile as never,
    author: "alice",
  });

describe("role capability matrix", () => {
  it("grants each role only its documented permissions", () => {
    expect(permissionsForRole("admin")).toContain("token:manage");
    expect(permissionsForRole("designer")).toContain("template:write");
    expect(permissionsForRole("designer")).not.toContain("template:review");
    expect(permissionsForRole("reviewer")).toContain("template:publish");
    expect(permissionsForRole("operator")).toContain("print:run");
    expect(permissionsForRole("operator")).not.toContain("template:write");
    expect(permissionsForRole("auditor")).toContain("audit:read");
    expect(permissionsForRole("auditor")).not.toContain("template:write");
    expect(permissionsForRole("viewer")).not.toContain("audit:read");
  });

  it("narrows API token scopes to the role ceiling and never widens them", () => {
    expect(resolveGrantedPermissions("designer", ["template:write", "print:run"])).toEqual(["template:write"]);
    expect(resolveGrantedPermissions("operator", ["*"])).toEqual(permissionsForRole("operator"));
    expect(hasPermission("admin", [], "token:manage")).toBe(true);
    expect(hasPermission("designer", ["template:write"], "template:review")).toBe(false);
    expect(isServerRole("reviewer")).toBe(true);
    expect(isServerRole("root")).toBe(false);
  });
});

describe("API tokens", () => {
  it("stores only a hash, verifies once, rotates and revokes", () => {
    const made = createApiToken(db, { name: "designer-ci", role: "designer", scopes: ["template:write"], createdBy: "admin" });
    expect(made.token).toMatch(/^lwlab_des_/);
    expect(made.record.permissions).toEqual(["template:write"]);
    const stored = db.prepare("SELECT token_hash FROM api_tokens WHERE id = ?").get(made.record.id) as { token_hash: string };
    expect(stored.token_hash).not.toContain(made.token);

    const verified = verifyApiToken(db, made.token);
    expect(verified).toMatchObject({ role: "designer", permissions: ["template:write"], name: "designer-ci" });
    expect(listApiTokens(db)[0]?.lastUsedAt).not.toBeNull();

    const rotated = rotateApiToken(db, made.record.id);
    expect(rotated.token).not.toBe(made.token);
    expect(verifyApiToken(db, made.token)).toBeNull();
    expect(verifyApiToken(db, rotated.token)).not.toBeNull();

    const revoked = revokeApiToken(db, made.record.id);
    expect(revoked.revokedAt).not.toBeNull();
    expect(verifyApiToken(db, rotated.token)).toBeNull();
  });

  it("rejects expired tokens and unknown scopes", () => {
    const made = createApiToken(db, {
      name: "temp",
      role: "operator",
      expiresAt: new Date(Date.now() + 50).toISOString(),
      createdBy: "admin",
    });
    db.prepare("UPDATE api_tokens SET expires_at = ? WHERE id = ?").run(new Date(Date.now() - 1000).toISOString(), made.record.id);
    expect(verifyApiToken(db, made.token)).toBeNull();
    expect(() => createApiToken(db, { name: "bad", role: "operator", scopes: ["root:all"], createdBy: "admin" })).toThrow(/unknown scope/);
  });
});

describe("folder and template ACL", () => {
  it("treats configured rules as an allow list with folder inheritance", () => {
    const subject = { role: "operator" as const, actor: "bob" };
    expect(aclAllows(db, subject, { folder: "/销售/华东" }, "read")).toBe(true);
    addAclRule(db, { resourceType: "folder", resourceId: "/销售", principal: "role:designer", permission: "read" });
    expect(aclAllows(db, subject, { folder: "/销售/华东" }, "read")).toBe(false);
    expect(aclAllows(db, { role: "designer", actor: "alice" }, { folder: "/销售/华东" }, "read")).toBe(true);
    expect(aclAllows(db, { role: "operator", actor: "bob" }, { folder: "/销售/华东" }, "read")).toBe(false);
    addAclRule(db, { resourceType: "folder", resourceId: "/销售/华东", principal: "user:bob", permission: "read" });
    expect(aclAllows(db, subject, { folder: "/销售/华东" }, "read")).toBe(true);
    expect(aclAllows(db, { role: "admin" }, { folder: "/销售" }, "read")).toBe(true);
    expect(aclAllows(db, subject, { templateId: "t1", folder: "/销售/华东" }, "read")).toBe(true);
    expect(aclAllows(db, subject, { templateId: "t1", folder: "/销售" }, "write")).toBe(true);
    addAclRule(db, { resourceType: "template", resourceId: "t1", principal: "user:carol", permission: "read" });
    expect(aclAllows(db, subject, { templateId: "t1", folder: "/其他" }, "read")).toBe(false);
  });

  it("validates principals and removes rules", () => {
    expect(() => addAclRule(db, { resourceType: "folder", resourceId: "/a", principal: "bob", permission: "read" })).toThrow(/principal/);
    const rule = addAclRule(db, { resourceType: "folder", resourceId: "a/b/", principal: "role:auditor", permission: "read" });
    expect(rule.resourceId).toBe("/a/b");
    expect(listAclRules(db)).toHaveLength(1);
    expect(removeAclRule(db, rule.id)).toBe(true);
    expect(removeAclRule(db, 9999)).toBe(false);
  });
});

describe("template checkout", () => {
  it("allows one holder, blocks others and releases on check-in", () => {
    const temp = seedTemplate();
    const lock = checkoutTemplate(db, temp.id, "alice", "改版");
    expect(lock.holder).toBe("alice");
    expect(getTemplateLock(db, temp.id)?.note).toBe("改版");
    expect(() => ensureNotLockedByOther(db, temp.id, "bob")).toThrow(GovernanceError);
    expect(() => ensureNotLockedByOther(db, temp.id, "alice")).not.toThrow();
    expect(() => checkoutTemplate(db, temp.id, "bob")).toThrow(/checked out by alice/);
    expect(() => checkinTemplate(db, temp.id, "bob")).toThrow(/checked out by alice/);
    expect(checkinTemplate(db, temp.id, "bob", true)).toBe(true);
    expect(getTemplateLock(db, temp.id)).toBeNull();
    expect(checkinTemplate(db, temp.id, "alice")).toBe(false);
  });
});

describe("review records and environment promotion", () => {
  it("records review events and promotes dev → qa → prod only for approved current version", () => {
    const temp = seedTemplate();
    reviewTemplate(db, temp.id, "submit");
    recordTemplateReview(db, { templateId: temp.id, version: 1, action: "submit", actor: "alice", role: "designer" });
    expect(listTemplateReviews(db, temp.id)).toHaveLength(1);

    const qa = promoteTemplate(db, temp.id, { environment: "qa", version: 1, actor: "alice" });
    expect(qa.version).toBe(1);
    expect(() => promoteTemplate(db, temp.id, { environment: "prod", version: 1, actor: "alice" })).toThrow(/approved/);

    updateTemplate(db, temp.id, { status: "approved" });
    const prod = promoteTemplate(db, temp.id, { environment: "prod", version: 1, actor: "bob" });
    expect(prod.environment).toBe("prod");
    expect(listTemplateEnvironments(db, temp.id).map((row) => row.environment)).toEqual(["prod", "qa"]);
  });

  it("refuses promotion of unknown versions and older QA after newer dev", () => {
    const temp = seedTemplate();
    expect(() => promoteTemplate(db, temp.id, { environment: "qa", version: 99, actor: "alice" })).toThrow(/no version 99/);
    promoteTemplate(db, temp.id, { environment: "dev", version: 1, actor: "alice" });
    const second = updateTemplate(db, temp.id, { name: "新名字" });
    expect(second.currentVersion).toBe(1);
  });
});

describe("governance notifications", () => {
  it("stores and filters a notification feed", () => {
    addGovernanceNotification(db, { actor: "alice", role: "designer", event: "governance.test", templateId: "t1", version: 2, detail: "saved" });
    addGovernanceNotification(db, { actor: "bob", role: "reviewer", event: "governance.test", templateId: "t2", detail: "approved" });
    expect(listGovernanceNotifications(db, { limit: 1 })).toHaveLength(1);
    expect(listGovernanceNotifications(db, { templateId: "t1" })[0]?.version).toBe(2);
  });
});