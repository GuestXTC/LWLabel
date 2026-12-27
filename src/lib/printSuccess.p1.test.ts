import { afterEach, describe, expect, it, vi } from "vitest";
import { useLabelStore } from "../store/labelStore";
import { notePrintSuccess } from "./printSuccess";

afterEach(() => {
  vi.restoreAllMocks();
  useLabelStore.setState({ label: { widthMm: 100, heightMm: 60, dpmm: 8 } });
});

describe("onPostPrint hook", () => {
  it("runs after a successful send and reports failures without throwing", () => {
    useLabelStore.setState({
      label: {
        widthMm: 100,
        heightMm: 60,
        dpmm: 8,
        scripts: { onPostPrint: "record.code = JSON.parse('{oops')" },
      },
      dataset: null,
      variables: [{ id: "v1", name: "code", fnNumber: 1, defaultValue: "A1" }],
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(() =>
      notePrintSuccess({ payload: "", printer: "test", channel: "server" }),
    ).not.toThrow();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("[onPostPrint] row 1"));
  });

  it("does nothing when no onPostPrint script is configured", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    notePrintSuccess({ payload: "", printer: "test", channel: "server" });
    expect(warn).not.toHaveBeenCalled();
  });
});