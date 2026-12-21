// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { cleanup, act, fireEvent } from "@testing-library/react";
import { importZplText } from "@lwlabel/core/lib/zplImportService";
import { useLabelStore } from "../../store/labelStore";
import { formatTemplate } from "../../lib/formatTemplate";
import { sendPrintZpl, sendZpl } from "../../lib/sendZpl";
import { listLocalPrinters } from "../../lib/localPrint";
import { fallbackTranslations as en } from "../../locales";
import { BASE_STATE, batch, loc, showDialog } from "./OutputDialog.testkit";

vi.mock("../../lib/platform", async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), isDesktopShell: true }));
vi.mock("../../lib/localPrint", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  listLocalPrinters: vi.fn().mockResolvedValue([]),
}));
vi.mock("../../lib/usbPrint", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  listUsbPrinters: vi.fn().mockResolvedValue([]),
}));

afterEach(() => {
  cleanup();
  vi.mocked(listLocalPrinters).mockResolvedValue([]);
});

const text = { id: "t", type: "text", x: 10, y: 10, rotation: 0, props: { content: "A", fontHeight: 30 } } as never;
const LABEL = { widthMm: 50, heightMm: 30, dpmm: 8 };

const quantityField = (r: ReturnType<typeof showDialog>) => r.getByLabelText(en.label.printQuantity) as HTMLInputElement;
const typeQuantity = (field: HTMLInputElement, value: string) =>
  act(() => {
    fireEvent.change(field, { target: { value } });
    fireEvent.blur(field, { target: { value } });
  });

beforeEach(() => {
  act(() => {
    useLabelStore.setState({
      ...BASE_STATE,
      outputChoice: { kind: "print", printWay: null, fileFormat: "pdf", pdfScope: "design" },
      previewProvider: "printer",
      pages: [{ objects: [text] }],
      currentPageIndex: 0,
      variables: [],
      label: LABEL,
      sourceEdit: { status: "off" },
      previewMode: { status: "idle" },
    });
  });
});

describe("the print quantity in the output dialog", () => {
  it("shows the labels each print asks for, 1 where the design sets no ^PQ", () => {
    expect(quantityField(showDialog()).value).toBe("1");

    cleanup();
    act(() => {
      useLabelStore.setState({ label: { ...LABEL, printQuantity: 4 } });
    });
    expect(quantityField(showDialog()).value).toBe("4");
  });

  it("writes the quantity to the design, so the ^PQ the printer receives follows it", () => {
    const r = showDialog();
    typeQuantity(quantityField(r), "25");

    expect(useLabelStore.getState().label.printQuantity).toBe(25);
    expect(sendZpl(useLabelStore.getState())).toContain("^PQ25");
  });

  it("keeps the ^PQ1 the design sets when the field is left unedited", () => {
    act(() => {
      useLabelStore.setState({ label: { ...LABEL, printQuantity: 1 } });
    });
    const field = quantityField(showDialog());
    const undoSteps = useLabelStore.temporal.getState().pastStates.length;
    act(() => {
      fireEvent.focus(field);
      fireEvent.blur(field);
    });

    expect(useLabelStore.getState().label.printQuantity).toBe(1);
    expect(useLabelStore.temporal.getState().pastStates).toHaveLength(undoSteps);
  });

  it("leaves ^PQ out again at 1, the printer's own default", () => {
    act(() => {
      useLabelStore.setState({ label: { ...LABEL, printQuantity: 4 } });
    });
    typeQuantity(quantityField(showDialog()), "1");

    expect(useLabelStore.getState().label.printQuantity).toBeUndefined();
  });

  it("keeps the batch total above it in step with the quantity", () => {
    act(() => {
      useLabelStore.setState({ ...batch([["A1"], ["B2"], ["C3"]]), label: LABEL });
    });
    const r = showDialog();
    typeQuantity(quantityField(r), "2");

    expect(r.container.textContent).toContain(formatTemplate(loc.batchNoticeQtyFmt, { n: "6", rows: "3", q: "2" }));
  });

  it("is offered on the system way too, because the one quantity is shared by every printer", () => {
    act(() => {
      useLabelStore.getState().setOutputChoice({ printWay: "system" });
      useLabelStore.setState({ label: { ...LABEL, printQuantity: 3 } });
    });
    expect(quantityField(showDialog()).value).toBe("3");
  });

  it("is not offered for a setup script, which prints no label", () => {
    expect(showDialog({ source: "setupScript" }).queryByLabelText(en.label.printQuantity)).toBeNull();
  });

  it("is offered while a page recalls a format the printer holds, and overrides the recall's ^PQ", () => {
    act(() => {
      useLabelStore.setState({
        label: { ...LABEL, printQuantity: 4 },
        pages: [{ objects: [text], storedFormatPath: "E:JOB.ZPL", storedFormatDelivery: "printer" }],
      });
    });
    expect(quantityField(showDialog()).value).toBe("4");
    expect(sendPrintZpl(useLabelStore.getState())).toContain("^PQ4^XZ");
  });

  it("is offered while a page replays its imported bytes, and overrides the imported ^PQ", () => {
    const imported = importZplText("^XA^FO10,10^A0N,30,30^FDone^FS^PQ2^XZ", 8);
    act(() => {
      useLabelStore.setState({ label: { ...LABEL, ...imported.labelConfig }, pages: imported.pages, variables: imported.variables });
    });
    const field = quantityField(showDialog());
    expect(field.value).toBe("2");
    typeQuantity(field, "5");
    expect(sendPrintZpl(useLabelStore.getState())).toContain("^PQ5");
  });

  it("stays visible for a send that only stores the format, so the field never disappears", () => {
    act(() => {
      useLabelStore.setState({ pages: [{ objects: [text], storedFormatPath: "E:JOB.ZPL" }] });
    });
    expect(quantityField(showDialog()).value).toBe("1");
  });

  it("stays visible for a send that only asks the printer's host commands", () => {
    act(() => {
      useLabelStore.setState({ pages: [{ objects: [], hostCommands: ["~HS"] }] });
    });
    expect(quantityField(showDialog()).value).toBe("1");
  });

  it("shows the quantity again when the field is left empty", () => {
    const field = quantityField(showDialog());
    typeQuantity(field, "");

    expect(field.value).toBe("1");
  });

  it("locks while the editor is frozen, instead of snapping back", () => {
    act(() => {
      useLabelStore.setState({ previewMode: { status: "active", url: "blob:x" } });
    });
    const r = showDialog();

    expect(quantityField(r).disabled).toBe(true);
    expect(r.container.textContent).toContain(en.printerSettings.frozenHint);
  });

  it("is offered for a TSPL queue even when the page replays imported bytes", async () => {
    vi.mocked(listLocalPrinters).mockResolvedValue([
      { system_name: "50X40", name: "50X40", driver_name: "TSC", port_name: "USB001" },
    ]);
    const imported = importZplText("^XA^FO10,10^A0N,30,30^FDone^FS^PQ2^XZ", 8);
    act(() => {
      useLabelStore.setState({
        label: { ...LABEL, ...imported.labelConfig },
        pages: imported.pages,
        variables: imported.variables,
        printTarget: { ...useLabelStore.getState().printTarget, transport: "local", localPrinter: "50X40" },
      });
    });

    const field = (await showDialog().findByLabelText(en.label.printQuantity)) as HTMLInputElement;
    expect(field.value).toBe("2");
    typeQuantity(field, "5");

    // TSPL 直发把份数写进 PRINT 1,n；这里核对取到的仍是设计里的这一份，而不是另存一个 UI 值。
    expect(useLabelStore.getState().label.printQuantity).toBe(5);
  });
});
