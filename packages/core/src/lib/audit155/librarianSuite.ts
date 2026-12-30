/** 模板库版本、审批与文档级权限：#402–#420 共 15 项，纯 TS 可单测实现。 */
import { pbkdf2 } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { encryptTextWithPassword, decryptTextWithPassword, DOC_CRYPTO_MIN_PASSWORD_LENGTH } from "./docCrypto";
import { sha256Hex, saltedPasswordHash, randomSaltHex } from "./sha256";

// ---------------- #402 审批状态徽标、横幅与打印强制水印 ----------------
export type ApprovalStatus = "draft" | "pendingReview" | "approved" | "rejected" | "deprecated";
export interface ApprovalRecord { status: ApprovalStatus; submittedBy?: string; approvedBy?: string; approvedAtIso?: string; comment?: string }

export function transitionApproval(record: ApprovalRecord, action: "submit" | "approve" | "reject" | "deprecate", actorRole: string, actorName: string, comment?: string): { ok: boolean; record: ApprovalRecord; error?: string } {
  const now = new Date().toISOString();
  if (action === "submit") {
    if (record.status !== "draft" && record.status !== "rejected") return { ok: false, record, error: "仅草稿或被驳回模板可提交审批" };
    return { ok: true, record: { ...record, status: "pendingReview", submittedBy: actorName, comment } };
  }
  if (action === "approve") {
    if (!["approver", "admin", "librarianAdmin"].includes(actorRole)) return { ok: false, record, error: "仅审批员/管理员有权批准模板" };
    if (record.status !== "pendingReview" && record.status !== "draft") return { ok: false, record, error: "仅待审或草稿状态可直接批准" };
    return { ok: true, record: { ...record, status: "approved", approvedBy: actorName, approvedAtIso: now, comment } };
  }
  if (action === "reject") {
    if (!["approver", "admin", "librarianAdmin"].includes(actorRole)) return { ok: false, record, error: "仅审批员/管理员有权驳回模板" };
    if (record.status !== "pendingReview") return { ok: false, record, error: "仅待审批模板可驳回" };
    return { ok: true, record: { ...record, status: "rejected", comment: comment ?? "未填写驳回原因" } };
  }
  if (!["admin", "librarianAdmin"].includes(actorRole)) return { ok: false, record, error: "仅模板库管理员可停用模板" };
  if (record.status !== "approved") return { ok: false, record, error: "仅已批准模板可停用；草稿或待审模板无需停用" };
  return { ok: true, record: { ...record, status: "deprecated", comment } };
}

export function resolveApprovalPrintPolicy(record: ApprovalRecord, allowUnapprovedPrint: boolean): { allowed: boolean; bannerText: string; bannerColor: string; watermarkText?: string; zplWatermark?: string } {
  if (record.status === "approved") return { allowed: true, bannerText: `✅ 已批准（审批人 ${record.approvedBy ?? "-"}）`, bannerColor: "#10b981" };
  if (record.status === "pendingReview") {
    return { allowed: allowUnapprovedPrint, bannerText: "🟡 待审批：未经批准，禁止正式批量投产", bannerColor: "#f59e0b", watermarkText: allowUnapprovedPrint ? "PENDING APPROVAL · 待审批" : undefined, zplWatermark: allowUnapprovedPrint ? "^FO10,10^A0N,32,32^FD待审批 PENDING APPROVAL^FS" : undefined };
  }
  const label = record.status === "rejected" ? "已驳回（禁止使用）" : record.status === "deprecated" ? "已停用/废止版本" : "草稿（未审批）";
  const wm = record.status === "rejected" ? "REJECTED" : record.status === "deprecated" ? "OBSOLETE" : "DRAFT 草稿";
  return { allowed: allowUnapprovedPrint && record.status === "draft", bannerText: `🔴 ${label} — 正式模板库需审批后使用`, bannerColor: "#ef4444", watermarkText: wm, zplWatermark: `^FO10,10^A0N,36,36^FD${wm}^FS` };
}

// ---------------- #405 禁止未授权修改对象（打印员仅可改数据表单） ----------------
export type CanvasPolicyRole = "designer" | "approver" | "printOperator" | "viewer";
export interface CanvasEditPolicy { role: CanvasPolicyRole; allowAddDeleteObjects: boolean; allowMoveResize: boolean; allowStyleEdit: boolean; allowDataValueEdit: boolean; openDataEntryFormFirst: boolean; lockedMessage?: string }
export function resolveCanvasEditPolicy(role: CanvasPolicyRole): CanvasEditPolicy {
  if (role === "designer" || role === "approver") return { role, allowAddDeleteObjects: true, allowMoveResize: true, allowStyleEdit: true, allowDataValueEdit: true, openDataEntryFormFirst: false };
  if (role === "printOperator") return { role, allowAddDeleteObjects: false, allowMoveResize: false, allowStyleEdit: false, allowDataValueEdit: true, openDataEntryFormFirst: true, lockedMessage: "当前账号为打印操作员权限：对象几何与样式已锁定，请通过数据录入表单修改变量后打印。" };
  return { role, allowAddDeleteObjects: false, allowMoveResize: false, allowStyleEdit: false, allowDataValueEdit: false, openDataEntryFormFirst: true, lockedMessage: "当前账号为只读查看权限：画布与数据均不可修改。" };
}

export function guardCanvasMutation(policy: CanvasEditPolicy, op: "move" | "resize" | "style" | "delete" | "add" | "editValue" | "editLock"): { allowed: boolean; reason?: string } {
  if (op === "editLock") return { allowed: policy.role === "designer" || policy.role === "approver", reason: policy.lockedMessage };
  if (op === "move" || op === "resize") return { allowed: policy.allowMoveResize, reason: policy.allowMoveResize ? undefined : policy.lockedMessage };
  if (op === "style") return { allowed: policy.allowStyleEdit, reason: policy.allowStyleEdit ? undefined : policy.lockedMessage };
  if (op === "delete" || op === "add") return { allowed: policy.allowAddDeleteObjects, reason: policy.allowAddDeleteObjects ? undefined : policy.lockedMessage };
  return { allowed: policy.allowDataValueEdit, reason: policy.allowDataValueEdit ? undefined : policy.lockedMessage };
}

// ---------------- #406 文档级密码加密（打开密码 + 修改密码，AES） ----------------
export interface EncryptedLwEnvelope { format: "lw-aes-gcm"; version: 2; cipherBlob: string; modifySalt: string; modifyHash: string; hint: string }

const MODIFY_KDF_PREFIX = "LWKDF1";
const MODIFY_KDF_ITERATIONS = 210_000;
const MIN_MODIFY_KDF_ITERATIONS = 10_000;
const MAX_MODIFY_KDF_ITERATIONS = 2_000_000;

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function deriveModifyVerifier(password: string, saltHex: string, iterations: number): string {
  const salt = hexToBytes(saltHex);
  if (!salt) throw new Error("修改密码盐值无效");
  const bytes = pbkdf2(sha256, new TextEncoder().encode(password), salt, { c: iterations, dkLen: 32 });
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function equalHexConstantTime(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function encryptLwDocumentWithPasswords(plainLwJson: string, openPassword: string, modifyPassword?: string): EncryptedLwEnvelope {
  if (openPassword.length < DOC_CRYPTO_MIN_PASSWORD_LENGTH) throw new Error(`打开密码长度至少 ${DOC_CRYPTO_MIN_PASSWORD_LENGTH} 位`);
  const mp = modifyPassword ?? "";
  const hasModifyPassword = mp.length > 0;
  if (hasModifyPassword && mp.length < DOC_CRYPTO_MIN_PASSWORD_LENGTH) {
    throw new Error(`修改密码长度至少 ${DOC_CRYPTO_MIN_PASSWORD_LENGTH} 位`);
  }
  const modifySalt = hasModifyPassword ? randomSaltHex(16) : "";
  const modifyVerifier = hasModifyPassword
    ? deriveModifyVerifier(mp, modifySalt, MODIFY_KDF_ITERATIONS)
    : "";
  return {
    format: "lw-aes-gcm",
    version: 2,
    cipherBlob: encryptTextWithPassword(plainLwJson, openPassword),
    modifySalt,
    modifyHash: modifyVerifier ? [MODIFY_KDF_PREFIX, String(MODIFY_KDF_ITERATIONS), modifySalt, modifyVerifier].join("$") : "",
    hint: "本文件已使用 LWLabel 文档级 AES-256-GCM 加密保护",
  };
}

export function openEncryptedLwDocument(envelope: EncryptedLwEnvelope, openPassword: string): { ok: boolean; content?: string; canModify?: boolean; reason?: string } {
  const dec = decryptTextWithPassword(envelope.cipherBlob, openPassword);
  if (!dec.ok || dec.text === undefined) return { ok: false, reason: "打开密码错误或密文已损坏" };
  const canModify = !envelope.modifyHash; // 无修改密码则打开即可改
  return { ok: true, content: dec.text, canModify, reason: canModify ? "已解密并解锁修改权限" : "已按只读模式解密；保存/覆盖修改需输入修改密码" };
}

export function verifyLwModifyPermission(envelope: EncryptedLwEnvelope, modifyPassword: string): boolean {
  if (!envelope.modifyHash) return true;
  const parts = envelope.modifyHash.split("$");
  if (parts[0] === MODIFY_KDF_PREFIX) {
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]);
    if (!Number.isInteger(iterations) || iterations < MIN_MODIFY_KDF_ITERATIONS || iterations > MAX_MODIFY_KDF_ITERATIONS) return false;
    const saltHex = parts[2] ?? "";
    if (!hexToBytes(saltHex) || !/^[0-9a-f]{64}$/i.test(parts[3] ?? "")) return false;
    try {
      const candidate = deriveModifyVerifier(modifyPassword, saltHex, iterations);
      return equalHexConstantTime(candidate, (parts[3] ?? "").toLowerCase());
    } catch {
      return false;
    }
  }
  // 兼容 v1.1.3 及更早版本生成的单轮加盐哈希。
  return equalHexConstantTime(saltedPasswordHash(modifyPassword, envelope.modifySalt), envelope.modifyHash.toLowerCase());
}

// ---------------- #407 打印权限与编辑权限分离（SQL 可见性隔离） ----------------
export interface SeparationMatrix { roleName: string; canPrint: boolean; canEditTemplate: boolean; canViewSqlConnection: boolean; canExportDatabaseRows: boolean; canApprove: boolean }
export function resolvePermissionSeparation(role: string): SeparationMatrix {
  if (role === "admin" || role === "designer") return { roleName: role, canPrint: true, canEditTemplate: true, canViewSqlConnection: true, canExportDatabaseRows: true, canApprove: role === "admin" };
  if (role === "approver") return { roleName: role, canPrint: true, canEditTemplate: false, canViewSqlConnection: true, canExportDatabaseRows: true, canApprove: true };
  if (role === "printOperator") return { roleName: role, canPrint: true, canEditTemplate: false, canViewSqlConnection: false, canExportDatabaseRows: false, canApprove: false };
  // viewer 以及任何未知角色默认按最小权限处理：只读查看，不允许打印 / 编辑 / 导出。
  return { roleName: role === "viewer" ? "viewer" : (role || "viewer"), canPrint: false, canEditTemplate: false, canViewSqlConnection: false, canExportDatabaseRows: false, canApprove: false };
}

export function maskSqlForRole(sqlText: string, matrix: SeparationMatrix): string {
  return matrix.canViewSqlConnection ? sqlText : "[受权限保护：仅设计员/审批员可查看 SQL 语句与连接串]";
}

// ---------------- #409 跨库模板全文检索（倒排索引 + 字段权重评分） ----------------
export interface LibraryDocSummary { id: string; name: string; author: string; tags: string[]; createdIso: string; plainText: string; barcodes: string[] }
interface SearchPosting { docIndex: number; weight: number }
export interface LibrarySearchIndex { docs: LibraryDocSummary[]; postings: Map<string, SearchPosting[]>; docCount: number }

function tokenizeForSearch(text: string): string[] {
  const lower = text.toLowerCase();
  const words = lower.match(/[a-z0-9_-]+|[\u4e00-\u9fa5]/g) ?? [];
  const out = new Set<string>(words);
  // 中文二字组提升短语相关性
  const cnChars = (lower.match(/[\u4e00-\u9fa5]/g) ?? []).join("");
  for (let i = 0; i < cnChars.length - 1; i++) out.add(cnChars.slice(i, i + 2));
  return [...out];
}

export function buildLibrarySearchIndex(docs: readonly LibraryDocSummary[]): LibrarySearchIndex {
  const postings = new Map<string, SearchPosting[]>();
  docs.forEach((doc, idx) => {
    const addTokens = (text: string, weight: number) => {
      for (const t of tokenizeForSearch(text)) {
        const arr = postings.get(t) ?? [];
        const existing = arr.find((p) => p.docIndex === idx);
        if (existing) existing.weight += weight; else arr.push({ docIndex: idx, weight });
        postings.set(t, arr);
      }
    };
    addTokens(doc.name, 10);
    addTokens(doc.author, 4);
    addTokens(doc.tags.join(" "), 6);
    addTokens(doc.barcodes.join(" "), 5);
    addTokens(doc.plainText, 2);
  });
  return { docs: [...docs], postings, docCount: docs.length };
}

export function searchLibraryFullText(index: LibrarySearchIndex, query: string, maxResults = 50): { doc: LibraryDocSummary; score: number; snippet: string }[] {
  const terms = tokenizeForSearch(query);
  if (terms.length === 0) return [];
  const scores = new Map<number, number>();
  for (const term of terms) {
    const hits = index.postings.get(term) ?? [];
    for (const h of hits) scores.set(h.docIndex, (scores.get(h.docIndex) ?? 0) + h.weight);
  }
  const q = query.trim().toLowerCase();
  const results: { doc: LibraryDocSummary; score: number; snippet: string }[] = [];
  for (const [idx, score] of scores) {
    const doc = index.docs[idx];
    if (!doc) continue;
    const exactBonus = doc.name.toLowerCase().includes(q) ? 50 : 0;
    const pos = doc.plainText.toLowerCase().indexOf(q.length >= 2 ? q : terms[0] ?? "");
    const snippet = pos >= 0 ? doc.plainText.slice(Math.max(0, pos - 20), pos + 60) : doc.plainText.slice(0, 60);
    results.push({ doc, score: score + exactBonus, snippet });
  }
  return results.sort((a, b) => b.score - a.score).slice(0, maxResults);
}

// ---------------- #410 远程站点库复制（Master ↔ Remote 清单哈希同步与断网策略） ----------------
export interface SiteFileManifestEntry { relPath: string; sha256: string; sizeBytes: number }
export interface ReplicationPlanItem { relPath: string; action: "pushToRemote" | "deleteOnRemote" | "keepIdentical" | "conflictKeepMaster" }
export function computeSiteReplicationPlan(masterFiles: readonly SiteFileManifestEntry[], remoteFiles: readonly SiteFileManifestEntry[]): { items: ReplicationPlanItem[]; uploads: number; deletes: number; identical: number } {
  const rMap = new Map(remoteFiles.map((r) => [r.relPath, r]));
  const mPaths = new Set(masterFiles.map((m) => m.relPath));
  const items: ReplicationPlanItem[] = [];
  let uploads = 0, deletes = 0, identical = 0;
  for (const m of masterFiles) {
    const r = rMap.get(m.relPath);
    if (!r) { items.push({ relPath: m.relPath, action: "pushToRemote" }); uploads++; }
    else if (r.sha256 !== m.sha256) { items.push({ relPath: m.relPath, action: "conflictKeepMaster" }); uploads++; }
    else { items.push({ relPath: m.relPath, action: "keepIdentical" }); identical++; }
  }
  for (const r of remoteFiles) if (!mPaths.has(r.relPath)) { items.push({ relPath: r.relPath, action: "deleteOnRemote" }); deletes++; }
  return { items, uploads, deletes, identical };
}

export function resolveOfflineSitePolicy(linkOnline: boolean, offlineDays: number, maxOfflineDays: number): { allowProductionPrint: boolean; useLocalMirror: boolean; banner: string } {
  if (linkOnline) return { allowProductionPrint: true, useLocalMirror: false, banner: "广域网正常：已连接总部主库同步最新已审批模板" };
  if (offlineDays <= maxOfflineDays) return { allowProductionPrint: true, useLocalMirror: true, banner: `与总部断网中（已离线 ${offlineDays} 天）：自动切换分厂本地已同步正式版继续生产` };
  return { allowProductionPrint: true, useLocalMirror: true, banner: `离线已达 ${offlineDays} 天（超过 ${maxOfflineDays} 天预警线）：允许本地正式版应急打印，请尽快恢复专线同步` };
}

// ---------------- #412 模板依赖关系追踪（全局数据源 / 字体 / 图片） ----------------
export interface TemplateDependencySet { fonts: string[]; imageRefs: string[]; globalDataSources: string[]; namedSubStrings: string[]; baseTemplate?: string }
export function extractTemplateDependencies(docJson: string, declaredFontNames: readonly string[] = []): TemplateDependencySet {
  const fonts = new Set<string>();
  const imageRefs = new Set<string>();
  const dataSources = new Set<string>();
  const subStrings = new Set<string>();
  for (const f of declaredFontNames) if (f.trim()) fonts.add(f.trim());
  try {
    const obj = JSON.parse(docJson) as unknown;
    const visit = (v: unknown, parentKey: string) => {
      if (typeof v === "string") {
        const s = v.trim();
        if (/^data:image\//.test(s) && parentKey === "dataUrl") return;
        if (/\.(png|jpe?g|bmp|tiff?|svg|emf|wmf)(\?|$)/i.test(s) || /\\.*\\/.test(s)) imageRefs.add(s.slice(0, 180));
        if (/fontFamily|fontName/i.test(parentKey) && s) fonts.add(s);
      } else if (Array.isArray(v)) for (const x of v) visit(x, parentKey);
      else if (v && typeof v === "object") {
        const rec = v as Record<string, unknown>;
        for (const [k, val] of Object.entries(rec)) {
          if (/dataSourceName|namedConnection|databaseName/i.test(k) && typeof val === "string" && val) dataSources.add(val);
          if (/subString|namedVar|field/i.test(k) && typeof val === "string" && val) subStrings.add(val);
          visit(val, k);
        }
      }
    };
    visit(obj, "");
  } catch { /* 非 JSON 文本时用正则兜底 */ }
  for (const m of docJson.matchAll(/\{\{\s*([A-Za-z_]\w*)\s*\}\}/g)) subStrings.add(m[1] ?? "");
  return { fonts: [...fonts], imageRefs: [...imageRefs], globalDataSources: [...dataSources], namedSubStrings: [...subStrings] };
}

export function findResourceDependents(docs: readonly { name: string; deps: TemplateDependencySet }[], kind: keyof TemplateDependencySet, value: string): string[] {
  return docs.filter((d) => {
    const field = d.deps[kind];
    return Array.isArray(field) && field.includes(value);
  }).map((d) => d.name);
}

// ---------------- #413 中央共享资源库（Image/Data 一处更新全局生效） ----------------
export interface SharedResourceEntry { id: string; kind: "image" | "dataset" | "palette"; name: string; version: number; content: string; updatedIso: string }
export type SharedResourceLibrary = Record<string, SharedResourceEntry>;

export function upsertSharedResource(lib: SharedResourceLibrary, entry: Omit<SharedResourceEntry, "version" | "updatedIso">): { library: SharedResourceLibrary; version: number } {
  const prev = lib[entry.id];
  const version = (prev?.version ?? 0) + 1;
  const nextEntry: SharedResourceEntry = { ...entry, version, updatedIso: new Date().toISOString() };
  return { library: { ...lib, [entry.id]: nextEntry }, version };
}

export function resolveTemplateSharedResources<T>(templateSnapshot: T, lib: SharedResourceLibrary): { resolvedJson: string; usedResources: { id: string; name: string; version: number }[] } {
  const raw = JSON.stringify(templateSnapshot);
  const used: { id: string; name: string; version: number }[] = [];
  const replaced = raw.replace(/\{\{\s*shared:([A-Za-z0-9_-]+)\s*\}\}/g, (_, id: string) => {
    const r = lib[id];
    if (!r) return `{{missing-shared:${id}}}`;
    used.push({ id, name: r.name, version: r.version });
    // 占位符位于 JSON 字符串内部，只插入“已转义的字符串内容”，避免引号、反斜杠或换行破坏 JSON。
    return JSON.stringify(r.content).slice(1, -1);
  });
  return { resolvedJson: replaced, usedResources: used };
}

// ---------------- #414 嵌入式全局字体与授权检查 ----------------
export const FONT_EMBEDDING_FLAGS = ["installable", "editable", "previewAndPrint", "noEmbedding", "restricted"] as const;
export interface FontLicenseAudit { family: string; embeddingFlag: (typeof FONT_EMBEDDING_FLAGS)[number]; isOpenSource: boolean; embedAllowed: boolean; safeFallback: string; note: string }
export function auditFontEmbeddingLicense(family: string, rawFlag: string, commercialLicenseOwned: boolean): FontLicenseAudit {
  const flag = (FONT_EMBEDDING_FLAGS.includes(rawFlag as FontLicenseAudit["embeddingFlag"]) ? rawFlag : "installable") as FontLicenseAudit["embeddingFlag"];
  const openSource = /Noto|思源|Source Han|WenQuanYi|文泉驿|LXGW|霞鹜|OpenSans|Roboto|Inter/i.test(family);
  if ((flag === "noEmbedding" || flag === "restricted") && commercialLicenseOwned) {
    return { family, embeddingFlag: flag, isOpenSource: openSource, embedAllowed: true, safeFallback: family, note: "已确认持有覆盖嵌入分发的商业授权，按授权范围嵌入" };
  }
  if (flag === "noEmbedding") return { family, embeddingFlag: flag, isOpenSource: openSource, embedAllowed: false, safeFallback: "Noto Sans SC", note: "字体声明禁止嵌入 (fsType=0x0002 Restricted / noEmbedding)，导出时自动回退到免费可商用 Noto Sans SC" };
  if (flag === "restricted") return { family, embeddingFlag: flag, isOpenSource: false, embedAllowed: false, safeFallback: "Noto Sans SC", note: "商业受限字体且未确认购买嵌入授权，已拦截嵌入" };
  return { family, embeddingFlag: flag, isOpenSource: openSource, embedAllowed: true, safeFallback: family, note: openSource ? "开源免费可商用字体（OFL 等），允许嵌入分发" : flag === "previewAndPrint" ? "预览与打印级嵌入许可" : "允许可编辑嵌入" };
}

// ---------------- #415 文档归档与冷备份（只读快照、多年原样找回、SHA-256 防篡改） ----------------
export interface ColdArchiveSnapshot { archiveId: string; label: string; createdIso: string; retentionUntilIso: string; sha256: string; byteLength: number; readOnly: true; legalHold: boolean; content: string }
export function createColdArchive(content: string, label: string, retentionYears: number, legalHold = false): ColdArchiveSnapshot {
  const now = new Date();
  const end = new Date(now.getTime());
  end.setFullYear(end.getFullYear() + Math.max(1, retentionYears));
  const bytes = new TextEncoder().encode(content);
  const contentDigest = sha256Hex(`${label}\0${content}`).slice(0, 12);
  return { archiveId: `ARC-${now.toISOString().slice(0, 10)}-${contentDigest}-${randomSaltHex(6)}`, label, createdIso: now.toISOString(), retentionUntilIso: end.toISOString(), sha256: sha256Hex(content), byteLength: bytes.length, readOnly: true, legalHold, content };
}

export function verifyAndRestoreArchive(snap: ColdArchiveSnapshot, requestedEdit: boolean): { ok: boolean; restoredContent?: string; readOnly: boolean; message: string } {
  if (sha256Hex(snap.content) !== snap.sha256) return { ok: false, readOnly: true, message: "归档快照哈希校验失败：文件可能被篡改，拒绝恢复" };
  if (requestedEdit && snap.readOnly) return { ok: false, readOnly: true, message: "冷备份归档为只读法定快照，不可直接修改；请另存为新文档后编辑" };
  return { ok: true, restoredContent: snap.content, readOnly: true, message: `归档《${snap.label}》原样找回成功（保留期至 ${snap.retentionUntilIso.slice(0, 10)}）` };
}

// ---------------- #416 模板导出/导入包（连同图片/连接说明/命名数据源打包 + 防目录穿越） ----------------
export interface TemplatePackFile { path: string; contentBase64: string; sha256Hex: string; sizeBytes: number }
export interface TemplatePackage { format: "lw-pack"; version: 1; name: string; exportedIso: string; files: TemplatePackFile[]; notes: string }

/** Return a safe, portable relative path, or null for traversal/absolute/UNC input. */
export function normalizeTemplatePackPath(rawPath: string): string | null {
  if (!rawPath || rawPath.includes("\0") || rawPath.startsWith("/") || rawPath.startsWith("\\") || /^[a-zA-Z]:/.test(rawPath)) return null;
  const clean = rawPath.replace(/\\/g, "/");
  const segments = clean.split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) return null;
  return segments.join("/");
}

export function createTemplatePackage(name: string, entries: { path: string; textContent: string }[], notes: string): TemplatePackage {
  const files: TemplatePackFile[] = entries.map((e) => {
    const cleanPath = normalizeTemplatePackPath(e.path);
    if (!cleanPath) throw new Error(`拦截不安全的包内路径：${e.path}`);
    const bytes = new TextEncoder().encode(e.textContent);
    return { path: cleanPath, contentBase64: encodeUtf8Base64(bytes), sha256Hex: sha256Hex(e.textContent), sizeBytes: bytes.length };
  });
  return { format: "lw-pack", version: 1, name, exportedIso: new Date().toISOString(), files, notes };
}

function encodeUtf8Base64(bytes: Uint8Array): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0, b = bytes[i + 1] ?? 0, c = bytes[i + 2] ?? 0;
    const n = (a << 16) | (b << 8) | c;
    out += (alphabet[(n >> 18) & 63] ?? "") + (alphabet[(n >> 12) & 63] ?? "") + ((i + 1 < bytes.length) ? (alphabet[(n >> 6) & 63] ?? "") : "=") + ((i + 2 < bytes.length) ? (alphabet[n & 63] ?? "") : "=");
  }
  return out;
}

function decodeB64ToBytes(b64: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = b64.replace(/=+$/, "");
  const out: number[] = [];
  let buf = 0, bits = 0;
  for (const ch of clean) {
    const idx = alphabet.indexOf(ch);
    if (idx < 0) continue;
    buf = (buf << 6) | idx; bits += 6;
    if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 0xff); }
  }
  return new Uint8Array(out);
}

export function importTemplatePackage(pack: TemplatePackage): { ok: boolean; files: { path: string; text: string }[]; errors: string[] } {
  const errors: string[] = [];
  const out: { path: string; text: string }[] = [];
  if (pack.format !== "lw-pack") return { ok: false, files: [], errors: ["不是有效的 LWLabel 模板包 (.lw-pack)"] };
  for (const f of pack.files) {
    const cleanPath = normalizeTemplatePackPath(f.path);
    if (!cleanPath) { errors.push(`拦截不安全的包内路径：${f.path}`); continue; }
    const bytes = decodeB64ToBytes(f.contentBase64);
    const text = new TextDecoder().decode(bytes);
    if (bytes.length !== f.sizeBytes || sha256Hex(text) !== f.sha256Hex) { errors.push(`文件 ${f.path} 完整性校验失败`); continue; }
    out.push({ path: cleanPath, text });
  }
  return { ok: errors.length === 0, files: out, errors };
}

// ---------------- #417 主模板继承 Base Template（框架改动同步派生、保留局部覆盖） ----------------
export interface TemplateObjectLite { id: string; type: string; props: Record<string, unknown> }
export interface InheritableDoc { labelWidthMm: number; labelHeightMm: number; sharedBackgroundText?: string; baseObjects: TemplateObjectLite[]; childObjects?: TemplateObjectLite[]; overridesByObjectId?: Record<string, Record<string, unknown>> }

export function resolveInheritedDocument(doc: InheritableDoc): InheritableDoc & { objects: TemplateObjectLite[] } {
  const overrides = doc.overridesByObjectId ?? {};
  const mergedBase = doc.baseObjects.map((baseObj) => {
    const patch = overrides[baseObj.id] ?? {};
    return { ...baseObj, props: { ...baseObj.props, ...patch } };
  });
  return { ...doc, objects: [...mergedBase, ...(doc.childObjects ?? [])] };
}

export function applyBaseTemplateToDerived(base: { labelWidthMm: number; labelHeightMm: number; baseObjects: TemplateObjectLite[]; sharedBackgroundText?: string }, derivedList: readonly InheritableDoc[]): InheritableDoc[] {
  return derivedList.map((d) => ({ ...d, labelWidthMm: base.labelWidthMm, labelHeightMm: base.labelHeightMm, sharedBackgroundText: base.sharedBackgroundText ?? d.sharedBackgroundText, baseObjects: base.baseObjects.map((b) => ({ ...b, props: { ...b.props } })) }));
}

export function recordLocalOverride(currentOverrides: Record<string, Record<string, unknown>>, objectId: string, propKey: string, newValue: unknown): Record<string, Record<string, unknown>> {
  const next = { ...currentOverrides, [objectId]: { ...(currentOverrides[objectId] ?? {}), [propKey]: newValue } };
  return next;
}

// ---------------- #418 客户端本地缓存策略（容量与天数上限 + 离线钉住保护） ----------------
export interface LocalCacheEntry { path: string; sizeBytes: number; lastAccessedMs: number; pinnedOffline?: boolean }
export function enforceLocalCachePolicy(entries: readonly LocalCacheEntry[], maxSizeMb: number, maxAgeDays: number, nowMs: number): { kept: LocalCacheEntry[]; evictedPaths: string[]; remainingSizeMb: number } {
  const maxBytes = Math.max(1, maxSizeMb) * 1024 * 1024;
  const maxAgeMs = Math.max(1, maxAgeDays) * 24 * 3600 * 1000;
  const evicted: string[] = [];
  const nonExpired: LocalCacheEntry[] = [];
  for (const e of entries) {
    if (!e.pinnedOffline && nowMs - e.lastAccessedMs > maxAgeMs) evicted.push(e.path);
    else nonExpired.push(e);
  }
  let total = nonExpired.reduce((s, e) => s + e.sizeBytes, 0);
  const unpinnedSorted = [...nonExpired].filter((e) => !e.pinnedOffline).sort((a, b) => a.lastAccessedMs - b.lastAccessedMs);
  for (const e of unpinnedSorted) {
    if (total <= maxBytes) break;
    total -= e.sizeBytes;
    evicted.push(e.path);
    const idx = nonExpired.indexOf(e);
    if (idx >= 0) nonExpired.splice(idx, 1);
  }
  return { kept: nonExpired, evictedPaths: evicted, remainingSizeMb: Math.round((total / (1024 * 1024)) * 100) / 100 };
}

// ---------------- #419 库维护与压缩工具（清过期草稿/压日志/重建索引大小统计） ----------------
export function runLibraryMaintenancePlan(files: readonly { path: string; sizeBytes: number; ageDays: number; kind: "draft" | "log" | "template" | "archive" }[], options: { purgeDraftOlderDays: number; purgeLogOlderDays: number }): { removedPaths: string[]; reclaimedBytes: number; compactedLogsBytesEstimate: number; keptCount: number } {
  const removed: string[] = [];
  let reclaimed = 0, compactEstimate = 0, kept = 0;
  for (const f of files) {
    const isDraftOld = f.kind === "draft" && f.ageDays > options.purgeDraftOlderDays;
    const isLogOld = f.kind === "log" && f.ageDays > options.purgeLogOlderDays;
    if (isDraftOld || isLogOld) { removed.push(f.path); reclaimed += f.sizeBytes; }
    else { kept++; if (f.kind === "log") compactEstimate += Math.round(f.sizeBytes * 0.82); }
  }
  return { removedPaths: removed, reclaimedBytes: reclaimed, compactedLogsBytesEstimate: compactEstimate, keptCount: kept };
}

// ---------------- #420 文档版本标签随打印输出 ----------------
export function buildDocumentVersionVariables(meta: { revision: number; versionLabel?: string; approvedBy?: string; modifiedIso: string; docName: string }): Record<string, string> {
  const revStr = meta.versionLabel?.trim() || `V1.${meta.revision}`;
  return {
    Rev: revStr,
    DocRev: `Rev. ${revStr}`,
    VersionTag: `${meta.docName} ${revStr}`,
    ApprovalUser: meta.approvedBy || "未审批",
    DocModifiedDate: meta.modifiedIso.slice(0, 10),
  };
}

export function renderVersionTraceString(templateText: string, vars: Record<string, string>): string {
  return templateText.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? "");
}
