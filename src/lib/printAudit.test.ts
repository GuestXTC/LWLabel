import { describe, expect, it } from "vitest";
import { printLogToCsv, type PrintLogEntry } from "./printAudit";

const entry = (over: Partial<PrintLogEntry> = {}): PrintLogEntry => ({
  ts: 0,
  transport: "local",
  target: "QR588",
  bytes: 10,
  result: "sent",
  attempts: 1,
  durationMs: 5,
  ...over,
});

describe("printLogToCsv", () => {
  it("carries the device channel next to the transport", () => {
    const [head, row] = printLogToCsv([entry({ channel: "gdi" })]).split("\n");
    expect(head?.split(",")).toEqual([
      "时间",
      "文件名",
      "文件路径",
      "打印个数",
      "传输",
      "通道",
      "目标",
      "字节数",
      "结果",
      "尝试次数",
      "耗时ms",
      "详情",
      "失败件路径",
    ]);
    expect(row?.split(",")[4]).toBe("local");
    expect(row?.split(",")[5]).toBe("gdi");
  });

  it("leaves the channel empty on rows written before v0.11", () => {
    const row = printLogToCsv([entry()]).split("\n")[1];
    expect(row?.split(",")[5]).toBe("");
  });

  it("writes the design name, path and copy count, quoting a path with a comma", () => {
    const row = printLogToCsv([
      entry({ fileName: "箱贴-越阳", filePath: "E:/标签/箱贴,越阳.zpl", copies: 3 }),
    ]).split("\n")[1];
    expect(row).toContain('"E:/标签/箱贴,越阳.zpl",3,');
    expect(row?.split(",")[1]).toBe("箱贴-越阳");
  });

  it("leaves the design columns empty on rows from before v0.12.39", () => {
    const fields = printLogToCsv([entry()]).split("\n")[1]?.split(",");
    expect(fields?.slice(1, 4)).toEqual(["", "", ""]);
  });
});
