// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NewLabelWizard } from "./NewLabelWizard";
import { useLabelStore } from "../../store/labelStore";

beforeEach(() => {
  useLabelStore.setState({
    locale: "zh-hans",
    theme: "light",
    label: { widthMm: 100, heightMm: 60, dpmm: 8 },
  });
});

afterEach(cleanup);

function renderWizard() {
  const handlers = { onClose: vi.fn(), onCreate: vi.fn(), onOpenTemplates: vi.fn(), onAi: vi.fn() };
  render(<NewLabelWizard {...handlers} />);
  return handlers;
}

describe("NewLabelWizard", () => {
  it("starts from the current label size and creates with a chosen preset", () => {
    const h = renderWizard();
    expect((screen.getByLabelText("宽度 (mm)") as HTMLInputElement).value).toBe("100");
    expect((screen.getByLabelText("高度 (mm)") as HTMLInputElement).value).toBe("60");

    fireEvent.click(screen.getByRole("button", { name: /小标签/ }));
    fireEvent.click(screen.getByRole("button", { name: "12 dpmm · 300 dpi" }));
    fireEvent.change(screen.getByLabelText("标签名称（可选）"), { target: { value: "  箱唛  " } });
    expect(screen.getByText("50 × 30 mm")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "创建标签" }));
    expect(h.onCreate).toHaveBeenCalledWith({ widthMm: 50, heightMm: 30, dpmm: 12 }, "箱唛");
  });

  it("swaps width and height for a portrait label", () => {
    const h = renderWizard();
    fireEvent.click(screen.getByRole("button", { name: "交换宽高" }));
    expect((screen.getByLabelText("宽度 (mm)") as HTMLInputElement).value).toBe("60");
    expect((screen.getByLabelText("高度 (mm)") as HTMLInputElement).value).toBe("100");
    fireEvent.click(screen.getByRole("button", { name: "创建标签" }));
    expect(h.onCreate).toHaveBeenCalledWith({ widthMm: 60, heightMm: 100, dpmm: 8 }, "");
  });

  it("blocks creation outside the 10–300 mm range", () => {
    const h = renderWizard();
    fireEvent.change(screen.getByLabelText("宽度 (mm)"), { target: { value: "5" } });
    expect(screen.getByRole("alert")).toBeTruthy();
    const create = screen.getByRole("button", { name: "创建标签" }) as HTMLButtonElement;
    expect(create.disabled).toBe(true);
    fireEvent.click(create);
    expect(h.onCreate).not.toHaveBeenCalled();
  });

  it("routes the template shortcut and cancel", () => {
    const h = renderWizard();
    fireEvent.click(screen.getByRole("button", { name: "浏览现成模板" }));
    expect(h.onOpenTemplates).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "AI 生成标签" }));
    expect(h.onAi).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getAllByRole("button", { name: "取消" }).at(-1)!);
    expect(h.onClose).toHaveBeenCalledTimes(1);
  });

  it("follows the English locale", () => {
    useLabelStore.setState({ locale: "en" });
    renderWizard();
    expect(screen.getByText("New label")).toBeTruthy();
    expect(screen.getByText("Label size")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Create label" })).toBeTruthy();
  });
});