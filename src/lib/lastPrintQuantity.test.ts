import { afterEach, describe, expect, it } from "vitest";
import { parseDesignFile, serializeDesign } from "@lwlabel/core/lib/designFile";
import { useLabelStore } from "../store/labelStore";
import { printCopiesOf, withLastPrintedQuantity } from "./printCopies";
import { notePrintSuccess, noteRawPrintSuccess } from "./printSuccess";

const base = { widthMm: 100, heightMm: 70, dpmm: 8 };

afterEach(() => {
  useLabelStore.setState({ label: base });
});

describe("last print quantity remembered on the label", () => {
  it("defaults to 1 when the label has never printed", () => {
    useLabelStore.getState().newDesign();
    expect(printCopiesOf(useLabelStore.getState().label)).toBe(1);
    expect(useLabelStore.getState().label.lastPrintQuantity).toBeUndefined();
  });

  it("records the copies of a successful print and clears ^PQ when one was sent", () => {
    useLabelStore.setState({ label: { ...base, printQuantity: 9 } });
    useLabelStore.getState().commitLastPrintQuantity(6);
    expect(useLabelStore.getState().label.lastPrintQuantity).toBe(6);
    expect(useLabelStore.getState().label.printQuantity).toBe(6);

    useLabelStore.getState().commitLastPrintQuantity(1);
    expect(useLabelStore.getState().label.lastPrintQuantity).toBe(1);
    expect(useLabelStore.getState().label.printQuantity).toBeUndefined();
    expect(printCopiesOf(useLabelStore.getState().label)).toBe(1);
  });

  it("stores the actual printed copies through the print-success hook, and skips reprints", () => {
    useLabelStore.setState({ label: { ...base, printQuantity: 3 } });
    notePrintSuccess({ payload: "", printer: "test", channel: "server", copies: 7 });
    expect(useLabelStore.getState().label.lastPrintQuantity).toBe(7);
    expect(useLabelStore.getState().label.printQuantity).toBe(7);

    notePrintSuccess({ payload: "", printer: "test", channel: "server", copies: 2, skipLastPrintQuantity: true });
    expect(useLabelStore.getState().label.lastPrintQuantity).toBe(7);
  });

  it("round-trips through the design file and reopens at the last printed quantity", () => {
    const saved = serializeDesign({ ...base, printQuantity: 9, lastPrintQuantity: 6 }, []);
    const parsed = parseDesignFile(saved);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.label.lastPrintQuantity).toBe(6);

    expect(useLabelStore.getState().loadDesignText(saved)).toBe(true);
    expect(printCopiesOf(useLabelStore.getState().label)).toBe(6);
    expect(useLabelStore.getState().label.printQuantity).toBe(6);
  });

  it("defaults labels without a print record to 1, and prefers the last-print record when present", () => {
    expect(printCopiesOf(withLastPrintedQuantity({ ...base, printQuantity: 4 }))).toBe(1);
    expect(withLastPrintedQuantity({ ...base, printQuantity: 9, lastPrintQuantity: 5 }).printQuantity).toBe(5);
    expect(withLastPrintedQuantity({ ...base, lastPrintQuantity: 1 }).printQuantity).toBeUndefined();
  });

  it("records quantity for raw jobs without a source snapshot and keeps reprints out of quantity history", () => {
    useLabelStore.setState({ label: { ...base, printQuantity: 1 } });
    noteRawPrintSuccess({ title: "raw", printer: "test", payload: "raw-bytes" });
    expect(useLabelStore.getState().label.lastPrintQuantity).toBe(1);
    useLabelStore.setState({ label: { ...useLabelStore.getState().label, printQuantity: 4 } });
    noteRawPrintSuccess({ title: "raw4", printer: "test", payload: "raw-bytes", source: { copies: 4 } });
    expect(useLabelStore.getState().label.lastPrintQuantity).toBe(4);
    noteRawPrintSuccess({ title: "reprint", printer: "test", payload: "raw-bytes", reprintOf: "old", source: { copies: 99 } });
    expect(useLabelStore.getState().label.lastPrintQuantity).toBe(4);
  });
});