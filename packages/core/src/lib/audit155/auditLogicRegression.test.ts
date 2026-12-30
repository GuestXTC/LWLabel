import { describe, expect, it } from "vitest";
import { planDuplexSequence } from "./labelGeometry";
import {
  buildCustomInstallerDeployment,
  buildGpoDeploymentFiles,
  cloneTemplateContent,
  computeLiveJobProgress,
  resolvePreviewData,
} from "./opsAndPreview";
import {
  evalIntegrationCondition,
  planFtpFilePull,
  pushTcpChunk,
} from "./automationTriggers";
import {
  extractTemplateDependencies,
  resolveTemplateSharedResources,
  transitionApproval,
} from "./librarianSuite";
import { computeImagePlacement } from "./graphicsColor";
import { appendAuditTrailEntry, reduceAccountLock, runSqlAuditQuery, verifyAuditTrailChain } from "./complianceAudit";
import {
  planMultiBankRfidTransaction,
  resolvePrinterRfidCapability,
} from "./rfidPipeline";

describe("审计功能逻辑回归：覆盖原 84 项测试遗漏的边界", () => {
  it("关闭双面时每页都是独立正面，不生成背面", () => {
    const pages = [{ objects: [] }, { objects: [] }, { objects: [] }];
    const seq = planDuplexSequence(pages, { duplex: { enabled: false, flipOn: "long-edge" } });
    expect(seq.map((s) => `${s.sheetIndex}:${s.side}:${s.pageIndex}`)).toEqual([
      "0:front:0", "1:front:1", "2:front:2",
    ]);
  });

  it("预览页码越界时数据与返回页码保持一致，完成状态固定为 100%", () => {
    const objects = [{ id: "o", content: "placeholder", field: "sku" }];
    const rows = [{ sku: "A" }, { sku: "B" }, { sku: "C" }];
    const r = resolvePreviewData(objects, rows, 99, "live");
    expect(r.rowIndex).toBe(2);
    expect(r.resolved[0]?.displayText).toBe("C");
    expect(computeLiveJobProgress({ id: "j", printerName: "P", currentPage: 0, totalPages: 20, status: "completed", startedAtMs: 0, elapsedMs: 1000 }).percent).toBe(100);
  });

  it("NSIS 部署使用 /S，并且只有安装进程成功后才写入已部署标记", () => {
    const custom = buildCustomInstallerDeployment({ companyName: "C", appDisplayName: "A", defaultPrinterName: "P", bundledDriverModel: "M", silentInstall: true, preloadTemplates: false, createDesktopShortcut: true });
    expect(custom.silentCommandLine).toContain("/S");
    expect(custom.silentCommandLine).not.toContain("VERYSILENT");
    expect(custom.powershellDeployScript).not.toContain("VERYSILENT");
    const gpo = buildGpoDeploymentFiles({ uncSharePath: "\\\\corp\\soft", versionTag: "1.1.0", useMachineStartupScript: true, installToAllUsers: true });
    expect(gpo.startupPs1).toContain("/S");
    expect(gpo.startupPs1).not.toContain("VERYSILENT");
    expect(gpo.startupPs1).toContain("ExitCode");
    expect(gpo.startupPs1.indexOf("ExitCode")).toBeLessThan(gpo.startupPs1.indexOf("New-Item"));
  });

  it("模板同时含数据源与子字符串时两类依赖都提取", () => {
    const deps = extractTemplateDependencies(JSON.stringify({ dataSourceName: "db", value: "{{OrderNo}}" }));
    expect(deps.namedSubStrings).toEqual(["OrderNo"]);
    expect(deps.globalDataSources).toEqual(["db"]);
  });

  it("共享资源中的引号、反斜杠和换行不会破坏模板 JSON", () => {
    const content = '第一行"quoted"\\path\n第二行';
    const r = resolveTemplateSharedResources({ text: "{{shared:r1}}" }, {
      r1: { id: "r1", kind: "dataset", name: "R1", version: 1, updatedIso: "2026-01-01T00:00:00Z", content },
    });
    expect(r.resolvedJson).not.toContain("missing-shared");
    const parsed = JSON.parse(r.resolvedJson) as { text: string };
    expect(parsed.text).toBe(content);
  });

  it("TCP 中文报文按 UTF-8 字节计数并支持长度前缀拆包", () => {
    const initial = { pendingText: "", totalBytesIn: 0, rejectedOversize: 0 };
    const newline = pushTcpChunk(initial, "中\n", { mode: "newline", maxFrameBytes: 64 });
    expect(newline.frames).toEqual(["中"]);
    expect(newline.state.totalBytesIn).toBe(4);
    const tooSmall = pushTcpChunk(initial, "中文\n", { mode: "newline", maxFrameBytes: 5 });
    expect(tooSmall.frames).toEqual([]);
    expect(tooSmall.state.rejectedOversize).toBe(1);
    const first = pushTcpChunk(initial, "<LEN>6</LEN>中", { mode: "lengthPrefix", maxFrameBytes: 64 });
    expect(first.frames).toEqual([]);
    const second = pushTcpChunk(first.state, "文", { mode: "lengthPrefix", maxFrameBytes: 64 });
    expect(second.frames).toEqual(["中文"]);
    expect(second.state.pendingText).toBe("");
    const splitHeader = pushTcpChunk(initial, "<LE", { mode: "lengthPrefix", maxFrameBytes: 64 });
    expect(splitHeader.state.pendingText).toBe("<LE");
    const completedHeader = pushTcpChunk(splitHeader.state, "N>6</LEN>中文", { mode: "lengthPrefix", maxFrameBytes: 64 });
    expect(completedHeader.frames).toEqual(["中文"]);
  });

  it("FTP 同名同大小但修改时间变化的文件必须重新下载", () => {
    const file = { name: "a.csv", sizeBytes: 10, mtimeIso: "2026-01-02", isDirectory: false };
    const unchanged = planFtpFilePull([file], ["a.csv@10@2026-01-02"], "\\.csv$", 10);
    expect(unchanged.toDownload).toEqual([]);
    const changed = planFtpFilePull([file], ["a.csv@10@2026-01-01"], "\\.csv$", 10);
    expect(changed.toDownload.map((f) => f.name)).toEqual(["a.csv"]);
  });

  it("集成条件不把空字符串当成数字 0", () => {
    expect(evalIntegrationCondition("value == 0", { value: "" }).value).toBe(false);
    expect(evalIntegrationCondition('value == ""', { value: "" }).value).toBe(true);
    expect(evalIntegrationCondition("value == 0", { value: 0 }).value).toBe(true);
  });

  it("1:1 图片保持物理尺寸，不在大图时被静默缩小", () => {
    const r = computeImagePlacement(400, 200, 50, 50, 100, "actual1to1");
    expect(r.renderWmm).toBeCloseTo(101.6, 5);
    expect(r.renderHmm).toBeCloseTo(50.8, 5);
    expect(r.scalePct).toBe(100);
  });

  it("账户锁定到期后重新计算失败次数，不会一次错误立即再次锁定", () => {
    const policy = { maxFailedAttempts: 3, lockDurationMinutes: 15 };
    const locked = { failedCount: 3, lockedUntilMs: 60_000, totalFailuresRecorded: 3 };
    const r = reduceAccountLock(locked, { type: "loginFail" }, policy, 61_000);
    expect(r.locked).toBe(false);
    expect(r.state.failedCount).toBe(1);
    expect(r.state.lockedUntilMs).toBe(0);
  });

  it("审计 SQL 的 LIMIT 0 返回零行", () => {
    const r = runSqlAuditQuery([{ a: "1" }, { a: "2" }], "SELECT * FROM audit LIMIT 0");
    expect(r.ok).toBe(true);
    expect(r.rows).toEqual([]);
  });

  it("普通 ZT411 不误判为 RFID，RESERVED 读取不使用 TID 区代码", () => {
    expect(resolvePrinterRfidCapability("Zebra ZT411").supportsRfid).toBe(false);
    expect(resolvePrinterRfidCapability("Zebra ZT411R").supportsRfid).toBe(true);
    const plan = planMultiBankRfidTransaction([{ bank: "RESERVED", action: "read", startWord: 0, wordCount: 2 }]);
    expect(plan.zplSummary.join("\n")).toContain("^RFR,H,R,0,2W");
  });

  it("克隆模板时递归更新组内对象 ID 与对象引用", () => {
    const source = JSON.stringify({
      name: "T",
      objects: [
        { id: "g", type: "group", children: [{ id: "a", type: "text", props: { content: "A" } }] },
        { id: "b", type: "text", linkedObjectId: "a", props: { content: "B" } },
      ],
    });
    const result = cloneTemplateContent(source, "T-copy");
    expect(result.ok).toBe(true);
    expect(result.newObjectIds).toBe(3);
    const parsed = JSON.parse(result.json) as { objects: { id: string; linkedObjectId?: string; children?: { id: string }[] }[] };
    const group = parsed.objects[0];
    const linked = parsed.objects[1];
    const childId = group?.children?.[0]?.id;
    expect(childId).toBeDefined();
    expect(childId).not.toBe("a");
    expect(linked?.linkedObjectId).toBe(childId);
  });

  it("模板停用必须授权且仅允许已批准状态，驳回只作用于待审模板", () => {
    expect(transitionApproval({ status: "approved" }, "deprecate", "designer", "D").ok).toBe(false);
    expect(transitionApproval({ status: "draft" }, "deprecate", "admin", "A").ok).toBe(false);
    expect(transitionApproval({ status: "approved" }, "reject", "approver", "A").ok).toBe(false);
    expect(transitionApproval({ status: "approved" }, "deprecate", "librarianAdmin", "A").record.status).toBe("deprecated");
    expect(transitionApproval({ status: "pendingReview" }, "reject", "approver", "A", "需修改").record.status).toBe("rejected");
  });

  it("审计日志保留尾部时仍可验证连续链，并能发现内容篡改", () => {
    const input = { userAccount: "u", clientMachine: "m", clientIp: "127.0.0.1", documentName: "d", documentVersion: "1", printerName: "p", copies: 1, durationMs: 1, result: "success" as const };
    const e1 = appendAuditTrailEntry([], { ...input, timestampIso: "2026-01-01T00:00:00Z" });
    const e2 = appendAuditTrailEntry([e1], { ...input, timestampIso: "2026-01-01T00:00:01Z" });
    const e3 = appendAuditTrailEntry([e1, e2], { ...input, timestampIso: "2026-01-01T00:00:02Z" });
    expect(verifyAuditTrailChain([e1, e2, e3]).ok).toBe(true);
    expect(verifyAuditTrailChain([e2, e3]).ok).toBe(true);
    expect(verifyAuditTrailChain([{ ...e2, copies: 99 }, e3]).ok).toBe(false);
  });
});
