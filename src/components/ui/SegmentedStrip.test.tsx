// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { SegmentedStrip, type Segment } from "./SegmentedStrip";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const segments: Segment<"network" | "system">[] = [
  { key: "network", label: "Network", hint: "Send over TCP", icon: <svg data-testid="network-icon" /> },
  { key: "system", label: "System Print", hint: "Use the OS dialog", icon: <svg data-testid="system-icon" /> },
];

describe("SegmentedStrip", () => {
  it("shows only icons in icon-only mode while keeping each way named for keyboard and screen readers", () => {
    const onPick = vi.fn();
    const r = render(<SegmentedStrip label="Connection" segments={segments} current="network" onPick={onPick} iconOnly />);

    const network = r.getByRole("button", { name: "Network" });
    const system = r.getByRole("button", { name: "System Print" });
    expect(network.getAttribute("aria-current")).toBe("page");
    expect(system.getAttribute("aria-current")).toBeNull();
    expect(r.getByTestId("network-icon")).toBeTruthy();
    expect(system.querySelector(".sr-only")?.textContent).toBe("System Print");

    fireEvent.click(system);
    expect(onPick).toHaveBeenCalledWith("system");
  });

  it("reveals the hidden way name in the tooltip on hover", () => {
    vi.useFakeTimers();
    const r = render(<SegmentedStrip label="Connection" segments={segments} current="network" onPick={vi.fn()} iconOnly />);
    const system = r.getByRole("button", { name: "System Print" });

    act(() => {
      fireEvent.pointerEnter(system.parentElement!);
      vi.advanceTimersByTime(150);
    });

    const tooltip = r.getByRole("tooltip");
    expect(tooltip.textContent).toContain("System Print");
    expect(tooltip.textContent).toContain("Use the OS dialog");
  });
});