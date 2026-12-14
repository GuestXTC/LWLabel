// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PreflightDialog } from "./PreflightDialog";
import { useLabelStore } from "../../store/labelStore";
import type { PreflightReport } from "../../lib/preflightApi";

const REPORT: PreflightReport = {
  ok: false,
  errors: [
    { rule: "offLabel", code: "offLabelOutside", level: "error", message: "对象超出标签可打印区域", objectId: "far", pageIndex: 1 },
    { rule: "emptyField", code: "requiredFieldEmpty", level: "error", message: "必填变量「sn」为空" },
  ],
  warnings: [{ rule: "dpiMismatch", code: "resolutionMismatch", level: "warn", message: "模板 203 dpi 与打印机 300 dpi 不匹配" }],
};

beforeEach(() => {
  useLabelStore.setState({ locale: "zh-hans" });
});

afterEach(cleanup);

describe("the pre-press dialog", () => {
  it("lists errors and warnings apart", () => {
    render(<PreflightDialog report={REPORT} onClose={vi.fn()} onJump={vi.fn()} />);
    expect(screen.getByText("错误 — 已阻断打印")).toBeTruthy();
    expect(screen.getByText("警告 — 可以继续打印")).toBeTruthy();
    expect(screen.getByText("对象超出标签可打印区域")).toBeTruthy();
    expect(screen.getByText("模板 203 dpi 与打印机 300 dpi 不匹配")).toBeTruthy();
  });

  it("jumps to the object a row names, with its page", () => {
    const onJump = vi.fn();
    render(<PreflightDialog report={REPORT} onClose={vi.fn()} onJump={onJump} />);
    fireEvent.click(screen.getAllByText("在画布中定位")[0]!);
    expect(onJump).toHaveBeenCalledWith("far", 1);
  });

  it("offers no jump for a finding without an object", () => {
    render(<PreflightDialog report={REPORT} onClose={vi.fn()} onJump={vi.fn()} />);
    // Only the two object-bound rows carry the link; the variable finding does not.
    expect(screen.getAllByText("在画布中定位")).toHaveLength(1);
  });

  it("returns to editing from its button", () => {
    const onClose = vi.fn();
    render(<PreflightDialog report={REPORT} onClose={onClose} onJump={vi.fn()} />);
    fireEvent.click(screen.getByText("返回修改"));
    expect(onClose).toHaveBeenCalled();
  });
});
