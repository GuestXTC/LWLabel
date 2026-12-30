import { describe, expect, it } from "vitest";
import { decryptTextWithPassword, encryptTextWithPassword, isEncryptedBlob } from "./docCrypto";
import { encryptLwDocumentWithPasswords, openEncryptedLwDocument, resolvePermissionSeparation } from "./librarianSuite";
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

  it("DB connection builders quote injection payloads", () => {
    const odbc = buildDbConnectionString("odbc", { server: "db.local", database: "x;Extra=1", user: "u", password: "p};UID=admin" });
    expect(odbc).toContain("Database={x;Extra=1}");
    expect(odbc).toContain("PWD={p}};UID=admin}");
    const oracle = buildDbConnectionString("oracle", { server: "srv)(HOST=evil", user: "u", password: "p;x=y" });
    expect(oracle).toContain("HOST=srv\\)\\(HOST\\=evil");
    expect(oracle).toContain("Password=p\\;x\\=y");
    const mssql = buildDbConnectionString("mssql", { server: "s", database: "d", user: "u", password: "a;b" });
    expect(mssql).toContain("Password={a;b}");
  });

  it("dynamic image resolver blocks traversal, script URIs, SVG and plain HTTP", () => {
    expect(resolveDynamicImage("../../secret.png", { baseDir: "/srv/images" }).ok).toBe(false);
    expect(resolveDynamicImage("sub/%2e%2e/%2e%2e/secret.png", { baseDir: "/srv/images" }).ok).toBe(false);
    expect(resolveDynamicImage("/etc/secret.png", { baseDir: "/srv/images" }).ok).toBe(false);
    expect(resolveDynamicImage("javascript:alert(1)").ok).toBe(false);
    expect(resolveDynamicImage("data:image/svg+xml;base64,PHN2Zz4=").ok).toBe(false);
    expect(resolveDynamicImage("http://example.com/a.png").ok).toBe(false);
    expect(resolveDynamicImage("https://example.com/a.png").ok).toBe(true);
    expect(resolveDynamicImage("sub/a.png", { baseDir: "/srv/images" })).toMatchObject({ ok: true });
    expect(resolveDynamicImage("sub/a.svg", { baseDir: "/srv/images" }).ok).toBe(false);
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
