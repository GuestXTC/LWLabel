import { describe, expect, it } from "vitest";
import { sha256Hex } from "./sha256";
import { encryptTextWithPassword, decryptTextWithPassword, isEncryptedBlob } from "./docCrypto";
import {
  parseFixedWidthText, renameFieldsWithAliases, fieldDisplayNames, applyMismatchPolicy,
  bindMultipleTextFiles, planPostPrintFileAction, buildDbConnectionString, parseA1Cell, sliceNamedRange,
  joinTables, evaluateQueryGroup, groupToSqlWhere, diffAndRemapFields, createEmbeddedSnapshot, parseEmbeddedSnapshot,
  queryXmlByXPath, withRecordIndexFields, parsePrinterClockCounterData,
} from "./dataSources";
import {
  resolvePrinterRfidCapability, planHfBlockWrites, planMultiBankRfidTransaction, planPermalockTransaction,
  parseTidFromPrinterResponse, mergeTidIntoRecords, createInitialRfidFailureState, reduceRfidFailureFlow,
  buildVoidLabelZpl, evaluateNonRfidSkipPolicy, type RfidFailureFlowConfig,
} from "./rfidPipeline";
import {
  appendAuditTrailEntry, verifyAuditTrailChain, auditEntriesToRows, buildSerialTrackingIndex, checkSerialReprintAlerts,
  createApprovalChain, signApprovalStep, validatePasswordAgainstPolicy, makePasswordHistoryEntry, DEFAULT_PASSWORD_POLICY,
  reduceAccountLock, runSqlAuditQuery, type PrintAuditTrailEntry,
} from "./complianceAudit";

describe("Wave 3 (#216-#240, #173-#188, #422-#437)", () => {
  it("SHA-256 matches FIPS vectors and document encryption round-trips with MAC tamper detection (#240)", () => {
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    const enc = encryptTextWithPassword("DB;Pwd!123", "master-pw");
    expect(isEncryptedBlob(enc)).toBe(true);
    expect(decryptTextWithPassword(enc, "master-pw")).toEqual({ ok: true, text: "DB;Pwd!123" });
    expect(decryptTextWithPassword(enc, "wrong-pw").ok).toBe(false);
  });

  it("#217 fixed width text parsing", () => {
    const rows = parseFixedWidthText("SKU001 100\nSKU002 200\n", [{ name: "sku", start: 1, length: 6 }, { name: "qty", start: 7, length: 4 }]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({ sku: "SKU001", qty: "100" });
  });

  it("#220 field rename aliases update keys and display names", () => {
    const rows = renameFieldsWithAliases([{ SKU: "A1", Qty: "5" }], { SKU: "料号" });
    expect(rows[0]).toEqual({ 料号: "A1", Qty: "5" });
    expect(fieldDisplayNames(["SKU", "Qty"], { SKU: "料号" })).toEqual(["料号", "Qty"]);
  });

  it("#221 mismatch policy supports pad/truncate/skip/keepExtra", () => {
    const r = applyMismatchPolicy([{ a: "1", extra: "9" }], ["a", "b"], "padEmpty");
    expect(r.rows[0]).toEqual({ a: "1", b: "" });
    expect(applyMismatchPolicy([{ a: "1" }], ["a", "b"], "skipRow").droppedCount).toBe(1);
    expect(applyMismatchPolicy([{ a: "1", x: "y" }], ["a"], "keepExtra").rows[0]).toEqual({ a: "1", x: "y" });
  });

  it("#222 multi text file binding supports main+lookup+append", () => {
    const res = bindMultipleTextFiles([
      { id: "m", name: "main.txt", role: "main", rows: [{ sku: "A", n: "1" }, { sku: "B", n: "2" }] },
      { id: "l", name: "price.csv", role: "lookup", keyField: "sku", rows: [{ sku: "B", price: "99" }] },
      { id: "a", name: "extra.csv", role: "append", rows: [{ sku: "C", n: "3" }] },
    ]);
    expect(res).toHaveLength(3);
    expect(res[1]?.price).toBe("99");
    expect(res[2]?.__sourceFile).toBe("extra.csv");
  });

  it("#223 post-print file action move/delete/keep safety", () => {
    expect(planPostPrintFileAction("C:\\in\\a.txt", "move", "C:\\arch").mode).toBe("move");
    expect(planPostPrintFileAction("C:\\in\\a.txt", "move", "").mode).toBe("keep");
    expect(planPostPrintFileAction("C:\\in\\a.txt", "delete").safetyNote).toContain("删除");
  });

  it("#224 ODBC/OLEDB/Oracle/Access connection string escaping", () => {
    const ora = buildDbConnectionString("oracle", { server: "db1", oracleService: "ORCL", user: "scott", password: "tiger" });
    expect(ora).toContain("SERVICE_NAME=ORCL");
    const acc = buildDbConnectionString("access", { filePath: "C:\\db.mdb", password: "p1" });
    expect(acc).toContain("ACE.OLEDB");
    const odbc = buildDbConnectionString("odbc", { server: "s1", database: "d1", user: "u", password: "a;b" });
    expect(odbc).toContain("Driver={ODBC Driver 17 for SQL Server}");
  });

  it("#225 Excel named range slicing", () => {
    expect(parseA1Cell("$B$2")).toEqual({ row: 1, col: 1 });
    const rows = sliceNamedRange([["id", "sku", "qty"], ["1", "X", "5"], ["2", "Y", "6"]], "Sheet1!$B$1:$C$3");
    expect(rows).toEqual([{ sku: "X", qty: "5" }, { sku: "Y", qty: "6" }]);
  });

  it("#226 multi-table Join (inner/left/full/cross) prefixes conflicting columns", () => {
    const left = [{ id: "1", v: "L1" }, { id: "2", v: "L2" }];
    const right = [{ id: "2", v: "R2", p: "10" }, { id: "3", v: "R3", p: "20" }];
    const inner = joinTables(left, right, ["id"], ["id"], { type: "inner", rightPrefix: "R_" });
    expect(inner).toHaveLength(1);
    expect(inner[0]).toMatchObject({ id: "2", v: "L2", R_v: "R2", p: "10" } as Record<string, string>);
    expect(joinTables(left, right, ["id"], ["id"], { type: "full" })).toHaveLength(3);
    expect(joinTables([{ a: "1" }], [{ b: "2" }], ["a"], ["b"], { type: "cross" })).toHaveLength(1);
  });

  it("#227 query builder supports >, Between, IN and OR with SQL rendering", () => {
    const group = {
      join: "OR" as const,
      conditions: [
        { field: "qty", op: ">=" as const, value: 100 },
        { join: "AND" as const, conditions: [{ field: "qty", op: "between" as const, value: 10, value2: 20 }, { field: "city", op: "in" as const, list: ["苏州", "上海"] }] },
      ],
    };
    expect(evaluateQueryGroup({ qty: "120", city: "北京" }, group)).toBe(true);
    expect(evaluateQueryGroup({ qty: "15", city: "苏州" }, group)).toBe(true);
    expect(evaluateQueryGroup({ qty: "15", city: "深圳" }, group)).toBe(false);
    expect(groupToSqlWhere(group)).toContain("BETWEEN");
    expect(groupToSqlWhere(group)).toContain("IN");
  });

  it("#229 field diff and fuzzy remap suggestions", () => {
    const d = diffAndRemapFields(["OrderNo", "ItemCode", "OldOnly"], ["OrderNo", "ItemCode2", "NewOnly"], { obj1: "ItemCode", obj2: "OldOnly" });
    expect(d.added).toContain("ItemCode2");
    expect(d.removed).toContain("ItemCode");
    expect(d.remapped.obj1).toBe("ItemCode2");
  });

  it("#230 query subset snapshot embedded into document", () => {
    const r = createEmbeddedSnapshot([{ a: "1" }, { a: "2" }, { a: "3" }], { maxRows: 2, selectedIndices: [2, 0] });
    expect(r.rowCount).toBe(2);
    expect(r.truncated).toBe(false);
    const parsed = parseEmbeddedSnapshot(r.json);
    expect(parsed?.rows[0]?.a).toBe("3");
    expect(parseEmbeddedSnapshot("{\"bad\":1}")).toBeNull();
  });

  it("#235 XML XPath query extracts nodes and attribute predicates", () => {
    const xml = "<Root><Item code='A'><Name>Alpha</Name></Item><Item code='B'><Name>Beta</Name></Item></Root>";
    expect(queryXmlByXPath(xml, "//Item[@code='B']/Name").nodesText).toEqual(["Beta"]);
    expect(queryXmlByXPath(xml, "//Item").rows).toHaveLength(2);
  });

  it("#237 built-in total N and index i fields and #216 printer clock parse", () => {
    const r = withRecordIndexFields([{ sku: "a" }, { sku: "b" }], { totalName: "N", indexName: "i" });
    expect(r[0]).toMatchObject({ N: "2", i: "1" });
    expect(r[1]?.i).toBe("2");
    const rows = parsePrinterClockCounterData("2026-12-30 14:00:00\nodometer: 123456\n");
    expect(rows[0]?.counterField).toBeUndefined();
    expect(rows[0]?.["打印头计数器"]).toBe("123456");
  });

  it("#173 HF block validation and #174 RFID tab detection", () => {
    const hf = planHfBlockWrites("iso15693", [{ blockIndex: 2, hexData: "A1B2C3D4" }, { blockIndex: 1, hexData: "01020304" }]);
    expect(hf.ok).toBe(true);
    expect(hf.normalized[0]?.blockIndex).toBe(1);
    expect(planHfBlockWrites("iso15693", [{ blockIndex: 0, hexData: "123" }]).ok).toBe(false);
    const cap = resolvePrinterRfidCapability("ZT411R");
    expect(cap.supportsRfid).toBe(true);
    expect(resolvePrinterRfidCapability("QR-588").supportsRfid).toBe(false);
  });

  it("#175 multi-bank transaction order and ASCII word padding", () => {
    const plan = planMultiBankRfidTransaction([
      { bank: "USER", action: "write", dataHexOrAscii: "hello", format: "ascii" },
      { bank: "EPC", action: "write", dataHexOrAscii: "300833B2DDD9014000000001" },
      { bank: "TID", action: "write", dataHexOrAscii: "E280" },
    ]);
    expect(plan.ok).toBe(true);
    expect(plan.steps[0]).toContain("USER");
    expect(plan.warnings.join(" ")).toContain("TID");
  });

  it("#179 permalock refuses without explicit irreversible confirmation and keyword", () => {
    expect(planPermalockTransaction({ enabled: true, targetBanks: ["EPC"], irreversibleConfirmed: false }).allowed).toBe(false);
    expect(planPermalockTransaction({ enabled: true, targetBanks: ["EPC"], irreversibleConfirmed: true, doubleCheckTypedKeyword: "wrong" }).allowed).toBe(false);
    const ok = planPermalockTransaction({ enabled: true, targetBanks: ["EPC"], irreversibleConfirmed: true, doubleCheckTypedKeyword: "PERMALOCK" });
    expect(ok.allowed).toBe(true);
    expect(ok.irreversible).toBe(true);
  });

  it("#182 TID parse & backfill with duplicate detection and #188 non-RFID skip", () => {
    const tids = parseTidFromPrinterResponse("E28011700000012345678901\nTID: E28011700000012345678901\nE28011700000012345678999");
    expect(tids).toHaveLength(2);
    const m = mergeTidIntoRecords([{ sn: "S1" }, { sn: "S2" }], ["E280AA", "E280AA"], { mode: "field" });
    expect(m.duplicateTids).toEqual(["E280AA"]);
    expect(m.rows[0]?.TID).toBe("E280AA");
    const pol = evaluateNonRfidSkipPolicy(resolvePrinterRfidCapability("HP LaserJet"), { skipOnNonRfid: true, promptWhenUnsupported: false });
    expect(pol.executeRfidWrite).toBe(false);
    expect(pol.showConfirmPrompt).toBe(false);
  });

  it("#185 VOID failure state machine and VOID label ZPL", () => {
    const cfg: RfidFailureFlowConfig = { maxRetryPerLabel: 1, voidLabelText: "VOID", autoPrintVoid: true, operatorConfirmRequired: true };
    let s = reduceRfidFailureFlow(createInitialRfidFailureState(), { type: "startBatch", totalLabels: 1 }, cfg);
    s = reduceRfidFailureFlow(s, { type: "writeFail", recordIndex: 0, reason: "编码失败" }, cfg);
    expect(s.phase).toBe("voidingBadTag");
    s = reduceRfidFailureFlow(s, { type: "voidPrinted" }, cfg);
    expect(s.phase).toBe("retryingOnNewLabel");
    s = reduceRfidFailureFlow(s, { type: "retryLabelResult", ok: true }, cfg);
    expect(s.phase).toBe("completed");
    expect(s.goodWrittenCount).toBe(1);
    expect(buildVoidLabelZpl(100, 60, 8, "VOID", "坏标")).toContain("VOID");
  });

  it("#422 tamper-evident print audit trail hash chain", () => {
    const chain: PrintAuditTrailEntry[] = [];
    const e1 = appendAuditTrailEntry(chain, { userAccount: "u1", clientMachine: "PC1", clientIp: "10.0.0.1", documentName: "A.lw", documentVersion: "1", printerName: "QR", copies: 10, durationMs: 300, result: "success" });
    chain.push(e1);
    const e2 = appendAuditTrailEntry(chain, { userAccount: "u1", clientMachine: "PC1", clientIp: "10.0.0.1", documentName: "A.lw", documentVersion: "1", printerName: "QR", copies: 5, durationMs: 100, result: "failed", errorReason: "缺纸" });
    chain.push(e2);
    expect(verifyAuditTrailChain(chain).ok).toBe(true);
    const tampered = [chain[0] ? { ...chain[0], copies: 999 } : e1, e2];
    expect(verifyAuditTrailChain(tampered).ok).toBe(false);
  });

  it("#424 serial number duplicate tracking and red-alert report", () => {
    const idx = buildSerialTrackingIndex([
      { serial: "SN001", printedAt: "2026-12-01T00:00:00Z", userAccount: "u1", documentName: "A", printerName: "P" },
    ]);
    const r = checkSerialReprintAlerts(["SN001", "SN002", "SN002"], idx);
    expect(r.duplicateAlerts).toHaveLength(2);
    expect(r.safeCount).toBe(1);
  });

  it("#428 multi-signer approval chain forbids self-second-sign and honors order", () => {
    let c = createApprovalChain("高风险重印", "payload", ["操作员", "质量复核"]);
    expect(signApprovalStep(c, 2, "bob", "approve", "skip order").ok).toBe(false);
    c = signApprovalStep(c, 1, "alice", "approve", "ok").chain;
    expect(signApprovalStep(c, 2, "ALICE", "approve", "same user").ok).toBe(false);
    const done = signApprovalStep(c, 2, "bob", "approve", "confirmed");
    expect(done.ok && done.chain.status).toBe("approved");
  });

  it("#432 password policy (complexity/history/expiry) and #433 account lockout", () => {
    const old = makePasswordHistoryEntry("Passw0rd!1", 1000);
    const v = validatePasswordAgainstPolicy("Passw0rd!1", DEFAULT_PASSWORD_POLICY, [old], 2000);
    expect(v.ok).toBe(false);
    expect(v.violations.join("")).toContain("旧密码");
    const weak = validatePasswordAgainstPolicy("abc", DEFAULT_PASSWORD_POLICY, [], 0);
    expect(weak.ok).toBe(false);
    const lockPol = { maxFailedAttempts: 2, lockDurationMinutes: 10 };
    let st = { failedCount: 0, lockedUntilMs: 0, totalFailuresRecorded: 0 };
    st = reduceAccountLock(st, { type: "loginFail" }, lockPol, 1000).state;
    const r2 = reduceAccountLock(st, { type: "loginFail" }, lockPol, 1000);
    expect(r2.locked).toBe(true);
    expect(reduceAccountLock(r2.state, { type: "loginSuccess" }, lockPol, 2000).locked).toBe(true);
    expect(reduceAccountLock(r2.state, { type: "unlock" }, lockPol, 2000).locked).toBe(false);
  });

  it("#437 custom read-only SQL audit report engine (WHERE/IN/BETWEEN/GROUP BY/ORDER/LIMIT)", () => {
    let chain: PrintAuditTrailEntry[] = [];
    for (let i = 0; i < 5; i++) {
      chain = [...chain, appendAuditTrailEntry(chain, { userAccount: i % 2 === 0 ? "a" : "b", clientMachine: "PC", clientIp: "1", documentName: "D", documentVersion: "1", printerName: "P", copies: i + 1, durationMs: 10, result: i >= 3 ? "failed" : "success" })];
    }
    const rows = auditEntriesToRows(chain);
    const q1 = runSqlAuditQuery(rows, "SELECT user, document, copies FROM audit WHERE result = 'failed' AND copies BETWEEN 4 AND 5 ORDER BY copies DESC LIMIT 1");
    expect(q1.ok).toBe(true);
    expect(q1.rows).toHaveLength(1);
    expect(q1.rows[0]?.copies).toBe(5);
    const q2 = runSqlAuditQuery(rows, "SELECT user, COUNT(*) AS count FROM audit GROUP BY user");
    expect(q2.rows).toHaveLength(2);
    expect(runSqlAuditQuery(rows, "DROP TABLE audit").ok).toBe(false);
  });
});
