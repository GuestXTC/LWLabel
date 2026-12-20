// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PrintAuditDialog } from "./PrintAuditDialog";
import type { PrintLogEntry } from "../../lib/printAudit";

const rows: PrintLogEntry[] = [
  {
    ts: 1797162456610,
    transport: "local-raw",
    target: "QR-588 LABEL",
    bytes: 56561,
    result: "sent",
    attempts: 1,
    durationMs: 96,
    channel: "raw",
    fileName: "箱贴-越阳",
    filePath: "E:/标签/箱贴-越阳.zpl",
    copies: 2,
  },
  {
    // A row written before v0.12.39: no design fields at all.
    ts: 1796056128676,
    transport: "local",
    target: "HP Smart Tank 510",
    bytes: 32358,
    result: "error",
    attempts: 1,
    durationMs: 70,
    detail: "spooler offline",
  },
];

vi.mock("../../lib/printAudit", () => ({
  readPrintLog: async () => rows,
  clearPrintLog: vi.fn(),
  exportPrintLog: vi.fn(),
  readFailedPayload: vi.fn(),
}));

vi.mock("../../lib/zebraPrint", () => ({ sendViaNetwork: vi.fn() }));

afterEach(cleanup);

describe("PrintAuditDialog rows", () => {
  it("shows the file name, its path and the copy count", async () => {
    render(<PrintAuditDialog onClose={() => undefined} />);
    expect(await screen.findByText("箱贴-越阳")).toBeTruthy();
    expect(screen.getByText("E:/标签/箱贴-越阳.zpl")).toBeTruthy();
    expect(screen.getByText(/×2/)).toBeTruthy();
  });

  it("falls back to placeholders on rows without design fields", async () => {
    render(<PrintAuditDialog onClose={() => undefined} />);
    await screen.findByText("箱贴-越阳");
    expect(screen.getAllByText(/Unsaved design|未保存设计|未儲存設計/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Not saved to disk|未保存到文件|未儲存到檔案/).length).toBeGreaterThan(0);
    // Only the saved row has a copy chip; the legacy row must not invent one.
    expect(screen.getAllByText(/×\d/)).toHaveLength(1);
    expect(screen.getByText("spooler offline")).toBeTruthy();
    expect(screen.getByText(/System print queue is unavailable/)).toBeTruthy();
  });
});
