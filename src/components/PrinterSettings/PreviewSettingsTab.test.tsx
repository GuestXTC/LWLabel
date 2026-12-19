// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { render, cleanup, fireEvent, act } from "@testing-library/react";
import { PreviewSettingsTab } from "./PreviewSettingsTab";
import { useLabelStore } from "../../store/labelStore";
import { fallbackTranslations as en } from "../../locales";

afterEach(cleanup);

beforeEach(() => {
  act(() => {
    useLabelStore.setState({ previewProvider: "none" });
  });
});

const loc = en.printerSettings.preview;

describe("PreviewSettingsTab", () => {
  it("offers only the printer and the built-in renderer, with no Labelary option", () => {
    const r = render(<PreviewSettingsTab />);
    expect((r.getByLabelText(loc.providerNone) as HTMLInputElement).checked).toBe(true);
    expect(r.getByLabelText(loc.providerPrinter)).toBeTruthy();
    expect(r.container.textContent).not.toContain("Labelary");
  });

  it("locks the printer renderer outside the desktop and keeps the built-in one selectable", () => {
    const r = render(<PreviewSettingsTab />);
    const printer = r.getByLabelText(loc.providerPrinter) as HTMLInputElement;
    expect(printer.disabled).toBe(true);
    expect(r.getByText(loc.providerPrinterDesktopOnly)).toBeTruthy();
    act(() => {
      fireEvent.click(r.getByLabelText(loc.providerNone));
    });
    expect(useLabelStore.getState().previewProvider).toBe("none");
  });
});