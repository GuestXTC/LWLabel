import { describe, expect, it } from "vitest";
import { decryptTextWithPassword, encryptTextWithPassword, isEncryptedBlob } from "./docCrypto";
import { encryptLwDocumentWithPasswords, openEncryptedLwDocument, resolvePermissionSeparation, verifyLwModifyPermission } from "./librarianSuite";
import { saltedPasswordHash } from "./sha256";
import { buildDbConnectionString } from "./dataSources";
import { resolveDynamicImage, searchSpotColors } from "./graphicsColor";
import { runSqlAuditQuery } from "./complianceAudit";
import { gs1Mod10CheckDigit, ssccToEpcUri } from "../aggregation";
import { applyReprintSerialToZpl, composePrintCenterZpl } from "./batchAndJobs";
import { compactZplDetailed, printheadAlignmentInfo } from "./residentAndCompact";
import { runNamedSubroutine } from "./automationTriggers";
import { customCharsetSeedParts, formatLetterCarrySerial } from "../customBaseSerial";
import { resolveTextOverflow } from "../textOverflow";

describe("audit bug fixes regression", () => {
  it("docCrypto uses real AES-256-GCM with random salt/nonce and rejects tamper", () => {
    const a = encryptTextWithPassword("secret-label", "Passw0rd!long");
    const b = encryptTextWithPassword("secret-label", "Passw0rd!long");
    expect(a.startsWith("LWGCM1$210000$")).toBe(true);
    expect(isEncryptedBlob(a)).toBe(true);
    expect(a).not.toBe(b);
    expect(decryptTextWithPassword(a, "Passw0rd!long")).toMatchObject({ ok: true, text: "secret-label" });
    expect(decryptTextWithPassword(a, "WrongPass!long").ok).toBe(false);
    const parts = a.split("$");
    const cipher = parts[4] ?? "";
    const flipped = cipher.slice(0, -1) + (cipher.endsWith("0") ? "1" : "0");
    expect(decryptTextWithPassword([...parts.slice(0, 4), flipped].join("$"), "Passw0rd!long").ok).toBe(false);
    expect(() => encryptTextWithPassword("x", "short")).toThrow();
  });

  it("encrypted library envelope opens only with the right password and viewer has minimal permissions", () => {
    const env = encryptLwDocumentWithPasswords("{\"pages\":[]}", "OpenPass!234");
    expect(env.format).toBe("lw-aes-gcm");
    expect(env.cipherBlob.startsWith("LWGCM1$")).toBe(true);
    expect(openEncryptedLwDocument(env, "OpenPass!234")).toMatchObject({ ok: true, content: "{\"pages\":[]}" });
    expect(openEncryptedLwDocument(env, "BadPass!234").ok).toBe(false);
    expect(resolvePermissionSeparation("viewer").canPrint).toBe(false);
    expect(resolvePermissionSeparation("unknown-role").canEditTemplate).toBe(false);
  });

  it("DB connection builders quote values with driver-specific rules", () => {
    const odbc = buildDbConnectionString("odbc", { server: "db.local", database: "x;Extra=1", user: "u", password: "p};UID=admin" });
    expect(odbc).toContain("Database={x;Extra=1}");
    expect(odbc).toContain("PWD={p}};UID=admin}");
    expect(odbc).not.toContain("Password=");

    // Oracle：HOST 用 TNS 转义，账号密码用 ADO 引号规则而非反斜杠改写密码内容。
    const oracle = buildDbConnectionString("oracle", { server: "srv)(HOST=evil", user: "u", password: "p;x=y" });
    expect(oracle).toContain("HOST=srv\\)\\(HOST\\=evil");
    expect(oracle).toContain('Password="p;x=y"');
    expect(oracle).not.toContain("p\\;x");

    const mssql = buildDbConnectionString("mssql", { server: "s", database: "d", user: "u", password: 'a;b"c' });
    expect(mssql).toContain('Password="a;b""c"');
    expect(mssql).not.toContain("Password={");
    expect(mssql).toContain("TrustServerCertificate=True;");

    const mysql = buildDbConnectionString("mysql", { server: "db", database: "erp", user: "u", password: "p';DROP TABLE x;--" });
    expect(mysql).toContain('Pwd="p\';DROP TABLE x;--"');
    expect(mysql).not.toContain("{");
    const oledb = buildDbConnectionString("oledb", { server: "s", database: "a;b", password: "x}y" });
    expect(oledb).toContain('Initial Catalog="a;b";');
    expect(oledb).toContain('Password="x}y";');
    const access = buildDbConnectionString("access", { filePath: "C:\\Data\\a;b.accdb", password: "p\"q" });
    expect(access).toContain('Data Source="C:\\Data\\a;b.accdb";');
    expect(access).toContain('Jet OLEDB:Database Password="p""q";');
    expect(() => buildDbConnectionString("mysql", { port: 70000 })).toThrow();
  });

  it("dynamic image resolver blocks traversal, file URIs, protocol-relative URLs and URL prefix escapes", () => {
    expect(resolveDynamicImage("../../secret.png", { baseDir: "/srv/images" }).ok).toBe(false);
    expect(resolveDynamicImage("sub/%2e%2e/%2e%2e/secret.png", { baseDir: "/srv/images" }).ok).toBe(false);
    expect(resolveDynamicImage("/etc/secret.png", { baseDir: "/srv/images" }).ok).toBe(false);
    expect(resolveDynamicImage("javascript:alert(1)").ok).toBe(false);
    expect(resolveDynamicImage("data:image/svg+xml;base64,PHN2Zz4=").ok).toBe(false);
    expect(resolveDynamicImage("http://example.com/a.png").ok).toBe(false);
    expect(resolveDynamicImage("https://example.com/a.png").ok).toBe(true);
    expect(resolveDynamicImage("sub/a.png", { baseDir: "/srv/images" })).toMatchObject({ ok: true });
    expect(resolveDynamicImage("sub/a.svg", { baseDir: "/srv/images" }).ok).toBe(false);

    expect(resolveDynamicImage("a.png", { urlPrefix: "https://cdn.example.com/img" })).toEqual({
      url: "https://cdn.example.com/img/a.png",
      ok: true,
    });
    expect(resolveDynamicImage("a.png", { baseDir: "https://cdn.example.com/img/" })).toEqual({
      url: "https://cdn.example.com/img/a.png",
      ok: true,
    });
    expect(resolveDynamicImage("//evil.example/a.png").ok).toBe(false);
    expect(resolveDynamicImage("%2F%2Fevil.example%2Fa.png").ok).toBe(false);
    expect(resolveDynamicImage("file:///etc/passwd.png").ok).toBe(false);
    expect(resolveDynamicImage("file%3A%2F%2F%2Fetc%2Fpasswd.png").ok).toBe(false);
    expect(resolveDynamicImage("file.png", { urlPrefix: "file:///tmp/" }).ok).toBe(false);
    expect(resolveDynamicImage("../outside.png", { urlPrefix: "https://cdn.example.com/img" }).ok).toBe(false);
    expect(resolveDynamicImage("https://user:pw@example.com/a.png").ok).toBe(false);

    const unc = resolveDynamicImage("\\\\nas\\share\\a.png");
    expect(unc.ok).toBe(true);
    expect(unc.url.startsWith("\\\\nas\\share\\")).toBe(true);
  });

  it("librarian modify password enforces minimum length and PBKDF2 verifier (with legacy verify fallback)", () => {
    expect(() => encryptLwDocumentWithPasswords("{\"a\":1}", "OpenPass!234", "short")).toThrow(/修改密码长度/);
    const env = encryptLwDocumentWithPasswords("{\"a\":1}", "OpenPass!234", "ModPass!234");
    expect(env.modifyHash.startsWith("LWKDF1$210000$")).toBe(true);
    expect(env.modifyHash).not.toContain("ModPass!234");
    expect(openEncryptedLwDocument(env, "OpenPass!234")).toMatchObject({ ok: true, canModify: false });
    expect(verifyLwModifyPermission(env, "ModPass!234")).toBe(true);
    expect(verifyLwModifyPermission(env, "WrongMod!234")).toBe(false);
    const legacySalt = "00112233445566778899aabbccddeeff";
    expect(verifyLwModifyPermission({ ...env, modifySalt: legacySalt, modifyHash: saltedPasswordHash("OldPass!234", legacySalt) }, "OldPass!234")).toBe(true);
    expect(verifyLwModifyPermission({ ...env, modifySalt: legacySalt, modifyHash: saltedPasswordHash("OldPass!234", legacySalt) }, "bad")).toBe(false);
  });

  it("SQL audit query allows keyword literals and tight operators while rejecting stacked statements", () => {
    const rows = [
      { result: "failed", copies: 4, user: "a", note: "delete me" },
      { result: "done", copies: 2, user: "b", note: "ok" },
    ] as never;
    const q = runSqlAuditQuery(rows, "SELECT * FROM audit WHERE result='failed'");
    expect(q.ok).toBe(true);
    expect(q.rows).toHaveLength(1);
    expect(runSqlAuditQuery(rows, "SELECT * FROM audit WHERE note='delete me'").rows).toHaveLength(1);
    expect(runSqlAuditQuery(rows, "SELECT * FROM audit WHERE result!='done'").rows).toHaveLength(1);
    expect(runSqlAuditQuery(rows, "SELECT * FROM audit; DROP TABLE audit").ok).toBe(false);
    expect(runSqlAuditQuery(rows, "SELECT * FROM audit -- comment").ok).toBe(false);
  });

  it("SSCC EPC URI preserves extension digit, leading zeros and company prefix", () => {
    const base17 = "00614141234123456";
    const check = gs1Mod10CheckDigit(base17);
    expect(check).toBeTruthy();
    const sscc = base17 + check;
    expect(ssccToEpcUri(sscc)).toBe("urn:epc:id:sscc:0614141.0234123456");
    expect(() => ssccToEpcUri("123")).toThrow();
  });

  it("print center emits one ^PQ per block and visible watermark overlay", () => {
    const zpl = "WA^XA\n^FO10,10^FDhi^FS\n^PQ2\n^XZ";
    const composed = composePrintCenterZpl([{ id: "j1", name: "j", enabled: true, copies: 3, zpl }]);
    expect(composed).toContain("^PQ3\n^XZ");
    expect(composed).not.toContain("^PQ2");
    const wm = applyReprintSerialToZpl("^XA\n^FO10,10^FDhi^FS\n^XZ", { mode: "watermark", watermarkText: "REPRINT#1" });
    expect(wm).toContain("^FO12,12^A0N,28,28^FDREPRINT#1^FS");
    expect(wm).not.toContain("^FX");
  });

  it("printhead drift sign is positive for 203dpi heads running 8 dots/mm", () => {
    const info = printheadAlignmentInfo(8, 203);
    expect(info.driftMmPer100Mm).toBeGreaterThan(0.09);
    expect(info.driftMmPer100Mm).toBeLessThan(0.11);
  });

  it("compact ZPL keeps SGD lines on their own physical lines", () => {
    const src = "! DFOn\n^XA\n^FO10,10^A0N,30,30^FDHello World^FS\n^XZ";
    const out = compactZplDetailed(src).output;
    expect(out).toContain("! DFOn\n^XA");
    expect(out).toContain("^FDHello World^FS");
  });

  it("compact ZPL honors inlineFormat while preserving field spaces and command boundaries", () => {
    const src = "^XA\n^FO10,10^FDLine1\nLine2  End^FS\n^FO10,40^FDNext^FS\n^XZ";
    const inline = compactZplDetailed(src, { inlineFormat: true }).output;
    expect(inline).toContain("Line1Line2  End");
    expect(inline).not.toContain("Line1\nLine2");
    const formatted = compactZplDetailed(src, { inlineFormat: false }).output;
    expect(formatted).toContain("Line1\nLine2  End");
    expect(formatted).toContain("^FS\n^FO10,40^FDNext^FS");
  });

  it("named subroutines propagate new and modified variables back to the caller", () => {
    const reg = { routines: { child: ["Set localNew = {{x}}0", "Set a = 2"], main: ["Set a = 1", "Call child with x=5", "Return {{a}}-{{localNew}}-{{x}}"] } };
    const r = runNamedSubroutine(reg, "main", {}, {});
    expect(r.ok).toBe(true);
    expect(r.returned).toBe("2-50-5");
  });

  it("letter-carry serial only treats letter+digits as a prefix-carry seed", () => {
    expect(customCharsetSeedParts("Z9999", "0123456789")).toMatchObject({ prefix: "Z", run: "9999" });
    expect(customCharsetSeedParts("1A01", "0123456789A")?.prefix).toBe("");
    expect(formatLetterCarrySerial("A009", 1)).toBe("A010");
  });

  it("ellipsis wrap reports changed when only line wrapping changes", () => {
    const r = resolveTextOverflow({ content: "ABCDEF", blockWidth: 20, maxLines: 5, fontHeight: 10, fontWidth: 10, strategy: "ellipsis" });
    expect(r.changed).toBe(true);
    expect(r.content).toContain("\n");
  });

  it("spot color palette is generic and still searchable", () => {
    expect(searchSpotColors("186").length).toBeGreaterThan(0);
  });
});
