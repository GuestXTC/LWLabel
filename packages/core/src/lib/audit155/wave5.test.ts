import { describe, expect, it } from "vitest";
import {
  createAutomationSession, invokeComAutomation, runPrintFormatScript, parseBtxmlScript, runNamedSubroutine, pushTcpChunk,
  parseRawEmailMessage, encodeTextToBase64Utf8, evaluateEmailTrigger, planFtpFilePull, buildSafePollSql, validateIntegrationGraph,
  buildMessageBusBridgeConfig, extractMessageBusPayload, evalIntegrationCondition, resolveIfElseBranch, runForEachItems,
  applyXsltStyleTransform, runStringTransformOps, startIntegrationRun, recordIntegrationStep, finishIntegrationRun, resubmitIntegrationRun,
  handleWebPortalPrintRequest, derivePrinterHealth, summarizePrinterFleet, buildRemotePrinterActionCommand, filterQueueLargeJobs,
  type PortalTemplateInfo, type IntegrationGraph, type FleetPrinterTelemetry,
} from "./automationTriggers";
import {
  transitionApproval, resolveApprovalPrintPolicy, resolveCanvasEditPolicy, guardCanvasMutation, encryptLwDocumentWithPasswords,
  openEncryptedLwDocument, verifyLwModifyPermission, resolvePermissionSeparation, maskSqlForRole, buildLibrarySearchIndex,
  searchLibraryFullText, computeSiteReplicationPlan, resolveOfflineSitePolicy, extractTemplateDependencies, findResourceDependents,
  upsertSharedResource, resolveTemplateSharedResources, auditFontEmbeddingLicense, createColdArchive, verifyAndRestoreArchive,
  createTemplatePackage, importTemplatePackage, resolveInheritedDocument, recordLocalOverride, enforceLocalCachePolicy,
  runLibraryMaintenancePlan, buildDocumentVersionVariables, renderVersionTraceString,
  type ApprovalRecord, type SharedResourceLibrary, type TemplatePackage,
} from "./librarianSuite";

describe("Wave 5 automation & integration (#365–#394)", () => {
  it("#365 COM Automation whitelist & Format/NamedSubStrings dispatch", () => {
    let s = createAutomationSession();
    s = invokeComAutomation(s, "Formats.Open", ["a.lw", false]).session;
    s = invokeComAutomation(s, "Format.NamedSubStrings", ["PO", "001"]).session;
    s = invokeComAutomation(s, "Format.Printer", ["ZT411"]).session;
    s = invokeComAutomation(s, "Format.PrintQuantity", [20]).session;
    s = invokeComAutomation(s, "Format.Print", []).session;
    expect(s.printedLog[0]).toMatchObject({ printer: "ZT411", copies: 20, variableSnapshot: { PO: "001" } });
    expect(invokeComAutomation(s, "System.Reboot", []).ok).toBe(false);
  });

  it("#366-#367 script named substring and printer/copies control", () => {
    const r = runPrintFormatScript('Format.NamedSubStrings("Lot").Value = "L88"; Format.Printer = "QR-588"; Format.PrintQuantity = 33;');
    expect(r.ok).toBe(true);
    expect(r.ctx.namedSubStrings.Lot).toBe("L88");
    expect(r.ctx.copies).toBe(33);
    expect(r.ctx.printerName).toBe("QR-588");
  });

  it("#369-#372 BTXML parse, named params, printer, qty and SQL safety", () => {
    const xml = '<XMLScript><Command Name="Print"><Format RefName="f.lw"/><Printer Name="P1"/><Quantity>40</Quantity><SubString Name="A" Value="1"/></Command></XMLScript>';
    const r = parseBtxmlScript(xml);
    expect(r.ok).toBe(true);
    expect(r.jobs[0]).toMatchObject({ formatRef: "f.lw", quantity: 40, printerName: "P1", namedSubStrings: { A: "1" } });
    expect(parseBtxmlScript(xml.replace('</Command>', '<Database><SQLStatement>DELETE FROM t</SQLStatement></Database></Command>')).ok).toBe(false);
    expect(parseBtxmlScript("not xml at all").ok).toBe(false);
  });

  it("#374 named subroutines variable scope and recursion guard", () => {
    const reg = { routines: { greet: ["Set out = Hi-$arg_name", "Return $arg_name"] } };
    const r = runNamedSubroutine(reg, "greet", { name: "Tom" }, { keep: "1" });
    expect(r.ok).toBe(true);
    expect(r.variables.keep).toBe("1");
    expect(r.returned).toBe("Tom");
  });

  it("#377 TCP partial packet reassembly, delimiter and length-prefix", () => {
    const opts = { mode: "newline" as const, maxFrameBytes: 64 };
    const r1 = pushTcpChunk({ pendingText: "", totalBytesIn: 0, rejectedOversize: 0 }, "AA\nBB", opts);
    expect(r1.frames).toEqual(["AA"]);
    expect(pushTcpChunk(r1.state, "B\n", opts).frames).toEqual(["BBB"]);
  });

  it("#379 Email MIME base64 CSV attachment decode & trigger filter", () => {
    const b64 = encodeTextToBase64Utf8("code,qty\nX1,5");
    const raw = `From: a@ok.com\r\nSubject: 标签任务\r\nContent-Type: multipart/mixed; boundary="X"\r\n\r\n--X\r\nContent-Type: text/csv; filename="d.csv"\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64}\r\n--X--\r\n`;
    const msg = parseRawEmailMessage(raw);
    expect(msg.subject).toBe("标签任务");
    const ev = evaluateEmailTrigger(msg, { subjectContains: "标签", senderAllowlist: ["@ok.com"], csvAttachmentOnly: true });
    expect(ev.matched).toBe(true);
    expect(ev.csvTexts[0]).toContain("X1,5");
  });

  it("#380-#381 FTP dedup pull and safe SQL poll builder", () => {
    expect(planFtpFilePull([{ name: "1.csv", sizeBytes: 10, mtimeIso: "t", isDirectory: false }], ["1.csv@10@t"], "\\.csv$", 10).toDownload).toHaveLength(0);
    expect(buildSafePollSql("orders", "state", "id", "O'Reilly", 10).selectSql).toContain("O''Reilly");
    expect(buildSafePollSql("x; DROP", "state", "id", "P", 10).ok).toBe(false);
  });

  it("#383-#384 graph DAG validation and message bus payload modes", () => {
    const g: IntegrationGraph = { nodes: [{ id: "a", kind: "trigger_timer", label: "T", config: {} }, { id: "b", kind: "print", label: "P", config: {} }], edges: [{ from: "a", to: "b" }] };
    expect(validateIntegrationGraph(g).valid).toBe(true);
    expect(buildMessageBusBridgeConfig("ibmmq", "mq.local", 0, "Q1", "text").ok).toBe(true);
    expect(extractMessageBusPayload('{"body":"HELLO"}', "jsonField", "body").payload).toBe("HELLO");
  });

  it("#385-#387 conditions, branching, For Each and transforms", () => {
    expect(evalIntegrationCondition('qty > 100 AND tag contains "A"', { qty: 120, tag: "BA1" }).value).toBe(true);
    expect(resolveIfElseBranch([{ id: "a", condition: "qty > 10" }, { id: "d", isElse: true, condition: "" }], { qty: 2 }).branchId).toBe("d");
    let count = 0;
    runForEachItems('[{"x":1},{"x":2}]', "jsonArray", 10, () => { count++; });
    expect(count).toBe(2);
    expect(applyXsltStyleTransform("<R><Item><K>V</K></Item></R>", "<X k=\"{K}\"/>", "Item").output).toContain('k="V"');
    expect(runStringTransformOps(" ab12cd ", { trim: true, upper: true }).output).toBe("AB12CD");
  });

  it("#389 run logs and resubmit increments attempt and preserves raw payload", () => {
    let r = startIntegrationRun("R1", "ftp", "<raw/>", "2026-01-01T00:00:00Z");
    r = recordIntegrationStep(r, "s1", "print", 10, false, "timeout");
    r = finishIntegrationRun(r, "2026-01-01T00:00:02Z");
    expect(r.status).toBe("failed");
    const rr = resubmitIntegrationRun(r, "2026-01-01T00:10:00Z");
    expect(rr).toMatchObject({ attempt: 2, rawPayload: "<raw/>", status: "running", steps: [] });
  });

  it("#390-#391 Web Portal print ACL & #393-#394 Maestro fleet & remote ops", () => {
    const tpl: PortalTemplateInfo = { id: "t1", name: "T1", department: "生产部", allowedPrinters: ["P1"], fields: [{ name: "f", defaultValue: "d", maxLength: 4 }] };
    const op = { username: "u1", department: "生产部", roles: ["printer"] };
    const st = { templates: [tpl], jobs: [] };
    const res = handleWebPortalPrintRequest(op, st, { templateId: "t1", printer: "P1", copies: 2, values: { f: "123456" } }, () => "J1");
    expect(res.status).toBe(202);
    expect(res.state.jobs[0]?.values.f).toBe("1234");
    expect(handleWebPortalPrintRequest({ ...op, department: "销售部" }, st, { templateId: "t1", printer: "P1", copies: 1, values: {} }, () => "J2").status).toBe(403);
    const p: FleetPrinterTelemetry = { id: "1", name: "A", ipAddress: "10.0.0.1", model: "M", firmwareVersion: "v1", online: true, statusCode: "MEDIA_OUT", ribbonRemainingPct: 50, mediaRemainingPct: 0, printheadTempC: 32, queuedJobs: 0 };
    expect(derivePrinterHealth(p).lampColor).toBe("#ef4444");
    expect(summarizePrinterFleet([p]).error).toBe(1);
    expect(buildRemotePrinterActionCommand("pause", "ZPL", false).commands).toBe("~PP");
    expect(filterQueueLargeJobs([{ id: "j1", name: "big", pages: 9000, owner: "a", status: "spooling" }, { id: "j2", name: "s", pages: 1, owner: "b", status: "ok" }], 1000)).toHaveLength(1);
  });
});

describe("Wave 5 Librarian & permissions (#402–#420)", () => {
  it("#402-#405 approval flow, watermarks and operator object lock", () => {
    let a: ApprovalRecord = { status: "draft" };
    a = transitionApproval(a, "submit", "designer", "D").record;
    a = transitionApproval(a, "approve", "approver", "A").record;
    expect(a.status).toBe("approved");
    expect(resolveApprovalPrintPolicy({ status: "draft" }, true).watermarkText).toContain("DRAFT");
    expect(guardCanvasMutation(resolveCanvasEditPolicy("printOperator"), "delete").allowed).toBe(false);
  });

  it("#406 document AES encryption open vs modify password separation", () => {
    const env = encryptLwDocumentWithPasswords('{"secret":1}', "open-pass", "mod-pass");
    const r = openEncryptedLwDocument(env, "open-pass");
    expect(r.ok).toBe(true);
    expect(r.canModify).toBe(false);
    expect(openEncryptedLwDocument(env, "bad").ok).toBe(false);
    expect(verifyLwModifyPermission(env, "mod-pass")).toBe(true);
    expect(verifyLwModifyPermission(env, "bad")).toBe(false);
  });

  it("#407 print vs edit separation & SQL redaction", () => {
    const m = resolvePermissionSeparation("printOperator");
    expect(m.canPrint).toBe(true);
    expect(m.canViewSqlConnection).toBe(false);
    expect(maskSqlForRole("SELECT * FROM t", m)).not.toContain("FROM");
  });

  it("#409 full-text library search & #410 site replication and offline policy", () => {
    const idx = buildLibrarySearchIndex([{ id: "a", name: "UDI医疗标签", author: "张三", tags: ["医疗"], createdIso: "2026-01-01", plainText: "GS1 唯一标识 植入", barcodes: ["001"] }]);
    expect(searchLibraryFullText(idx, "医疗")[0]?.doc.id).toBe("a");
    expect(searchLibraryFullText(idx, "001").length).toBeGreaterThan(0);
    const rep = computeSiteReplicationPlan([{ relPath: "x.lw", sha256: "h1", sizeBytes: 1 }], [{ relPath: "x.lw", sha256: "h2", sizeBytes: 1 }]);
    expect(rep.items[0]?.action).toBe("conflictKeepMaster");
    expect(resolveOfflineSitePolicy(false, 2, 10).useLocalMirror).toBe(true);
  });

  it("#412-#414 dependency tracking, shared resource update and font license", () => {
    const deps = extractTemplateDependencies(JSON.stringify({ fontName: "Noto Sans SC", pic: "logo.png" }));
    expect(findResourceDependents([{ name: "模板A", deps }], "imageRefs", "logo.png")).toEqual(["模板A"]);
    let lib: SharedResourceLibrary = {};
    lib = upsertSharedResource(lib, { id: "l1", kind: "image", name: "Logo", content: "NEW" }).library;
    expect(resolveTemplateSharedResources({ s: "{{shared:l1}}" }, lib).resolvedJson).toContain("NEW");
    expect(auditFontEmbeddingLicense("RestrictedFont", "noEmbedding", false).embedAllowed).toBe(false);
    expect(auditFontEmbeddingLicense("Noto Sans SC", "installable", false).embedAllowed).toBe(true);
  });

  it("#415-#420 archive integrity, package traversal guard, inheritance, cache and Rev tag", () => {
    const snap = createColdArchive("V1", "归档A", 10, true);
    expect(verifyAndRestoreArchive(snap, false).restoredContent).toBe("V1");
    expect(verifyAndRestoreArchive(snap, true).ok).toBe(false);
    const pack: TemplatePackage = createTemplatePackage("P", [{ path: "a/a.lw", textContent: "hi" }], "");
    expect(importTemplatePackage(pack).ok).toBe(true);
    expect(importTemplatePackage({ ...pack, files: pack.files.map((f) => ({ ...f, path: "C:/evil.lw" })) }).ok).toBe(false);
    const inh = resolveInheritedDocument({ labelWidthMm: 100, labelHeightMm: 50, baseObjects: [{ id: "o1", type: "t", props: { a: 1, b: 2 } }], overridesByObjectId: recordLocalOverride({}, "o1", "a", 99) });
    expect(inh.objects[0]?.props).toEqual({ a: 99, b: 2 });
    const cp = enforceLocalCachePolicy([{ path: "1", sizeBytes: 3 * 1024 * 1024, lastAccessedMs: 1 }, { path: "2", sizeBytes: 3 * 1024 * 1024, lastAccessedMs: 2, pinnedOffline: true }], 4, 10, 100);
    expect(cp.evictedPaths).toContain("1");
    expect(runLibraryMaintenancePlan([{ path: "d1", sizeBytes: 50, ageDays: 99, kind: "draft" }], { purgeDraftOlderDays: 5, purgeLogOlderDays: 30 }).removedPaths).toEqual(["d1"]);
    expect(renderVersionTraceString("{{DocRev}}", buildDocumentVersionVariables({ revision: 1, versionLabel: "V3.2", modifiedIso: "2026-12-30T00:00:00Z", docName: "X" }))).toBe("Rev. V3.2");
  });
});
