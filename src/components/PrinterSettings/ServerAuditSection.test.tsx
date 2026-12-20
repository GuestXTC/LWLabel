// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ServerAuditSection } from "./ServerAuditSection";
import { useLabelStore } from "../../store/labelStore";

const listAuditEntries = vi.fn();
vi.mock("../../lib/auditApi", () => ({
  listAuditEntries: (...args: unknown[]) => listAuditEntries(...args),
}));

afterEach(() => {
  cleanup();
  listAuditEntries.mockReset();
});

const rows = [
  {
    id: 2,
    ts: "2026-12-20T04:00:00.000Z",
    role: "admin" as const,
    actor: "alice",
    action: "print.send",
    targetType: "print_job",
    targetId: "j1",
    detail: "p1 · sent · 1 copies",
  },
  {
    id: 1,
    ts: "2026-12-20T03:00:00.000Z",
    role: "admin" as const,
    actor: "admin",
    action: "template.create",
    targetType: "template",
    targetId: "t1",
    detail: "箱贴 A",
  },
];

describe("ServerAuditSection", () => {
  it("loads the audit log on demand and filters by target type", async () => {
    useLabelStore.setState({ locale: "zh-hans" });
    listAuditEntries.mockResolvedValue({ kind: "ok", value: { entries: rows, total: 5 } });
    render(<ServerAuditSection />);
    expect(listAuditEntries).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "刷新审计" }));
    expect(await screen.findByText("发送打印")).toBeTruthy();
    expect(screen.getByText(/显示 2 \/ 共 5 条/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "模板" }));
    await waitFor(() => expect(listAuditEntries).toHaveBeenLastCalledWith({ limit: 50, targetType: "template" }));
  });

  it("explains a refused audit request instead of leaving the panel blank", async () => {
    useLabelStore.setState({ locale: "zh-hans" });
    listAuditEntries.mockResolvedValue({ kind: "error", message: "only the admin token can read the audit log" });
    render(<ServerAuditSection />);
    fireEvent.click(screen.getByRole("button", { name: "刷新审计" }));
    expect(await screen.findByText(/读取审计失败：only the admin token/)).toBeTruthy();
  });
});