// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { cleanup, act, fireEvent } from "@testing-library/react";
import { useLabelStore } from "../../store/labelStore";
import { defaultOutputChoice } from "../../lib/outputChoice";
import { fallbackTranslations as en } from "../../locales";
import { BASE_STATE, everything, loc, printButton, showDialog } from "./OutputDialog.testkit";

// A browser tab, where the system dialog is the only way to a printer without a Zebra channel.
vi.mock("../../lib/platform", async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), isDesktopShell: false }));

afterEach(cleanup);

const webFacts = { ...everything, canBatchExport: false, batchRowCount: 0 };

beforeEach(() => {
  act(() => {
    useLabelStore.setState({ ...BASE_STATE, outputChoice: defaultOutputChoice(false), previewProvider: "none" });
  });
});

describe("OutputDialog in the browser", () => {
  it("opens on System Print without asking for the Zebra Browser Print agent", () => {
    const r = showDialog({ facts: webFacts });

    // The ways strip belongs to the print kind, and system print is the one marked on it.
    expect(r.getByRole("button", { name: loc.tabSystem }).getAttribute("aria-current")).toBe("page");
    expect(r.queryByText(loc.tabBrowserPrint)).toBeNull();
    expect(r.queryByText(loc.agentNotFound)).toBeNull();
    expect(r.queryByText(en.app.exportPdf)).toBeNull();
    expect(r.queryByDisplayValue("172.17.17.175")).toBeNull();
    expect(printButton(r.container)).toBeTruthy();
  });

  it("sends a stored Browser Print target to System Print", () => {
    act(() => {
      useLabelStore.setState({
        ...BASE_STATE,
        printTarget: { ...BASE_STATE.printTarget, transport: "browserprint" },
        outputChoice: { ...defaultOutputChoice(false), printWay: null },
      });
    });
    const r = showDialog({ facts: webFacts });

    expect(r.getByRole("button", { name: loc.tabSystem }).getAttribute("aria-current")).toBe("page");
    expect(r.getByRole("button", { name: loc.tabSystem }).textContent).toBe(en.zebraPrint.tabSystem);
  });

  it("keeps System Print on a blank label", () => {
    const r = showDialog({ facts: { ...webFacts, hasObjects: false } });

    expect(r.getByRole("button", { name: loc.tabSystem }).getAttribute("aria-current")).toBe("page");
    expect(r.queryByText(loc.kindFile)).toBeNull();
  });

  it("lists the printer renderer but locks it, like the settings do", () => {
    const r = showDialog({ facts: webFacts });
    act(() => {
      fireEvent.click(r.getByRole("button", { name: loc.rendererHeading }));
    });
    expect(r.getByRole("option", { name: en.printerSettings.preview.providerPrinter }).getAttribute("aria-disabled")).toBe("true");
    expect(r.getByRole("option", { name: en.printerSettings.preview.providerNone }).getAttribute("aria-disabled")).toBeNull();
  });

  it("names the renderer that draws when the stored one cannot", () => {
    act(() => {
      useLabelStore.setState({ previewProvider: "printer" });
    });
    const r = showDialog({ facts: webFacts });
    // The stored printer choice is out of reach off the desktop, so the built-in renderer draws.
    expect(r.getByText(`Currently active: ${en.printerSettings.preview.providerNone}`)).toBeTruthy();
  });

  it("runs the print path the rendered label takes", async () => {
    const r = showDialog({ facts: webFacts });

    await act(async () => {
      fireEvent.click(printButton(r.container));
    });

    expect(r.props.onPrintImage).toHaveBeenCalled();
    expect(r.props.onClose).toHaveBeenCalled();
  });
});
