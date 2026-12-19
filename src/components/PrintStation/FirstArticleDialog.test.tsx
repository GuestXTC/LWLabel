// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useLabelStore } from "../../store/labelStore";
import { firstArticleStrings } from "../../locales/firstArticleStrings";
import { FirstArticleDialog } from "./FirstArticleDialog";

const fa = firstArticleStrings("zh-hans");

beforeEach(() => {
  useLabelStore.setState({
    locale: "zh-hans",
    firstArticleOpen: true,
    firstArticleVerified: null,
    printForm: null,
    runtimeAnswers: null,
    currentPageIndex: 0,
    pages: [
      {
        objects: [{ id: "bc", type: "code128", x: 10, y: 10, props: { content: "«sku»" } } as never],
      },
    ],
    variables: [{ id: "v1", name: "sku", fnNumber: 1, defaultValue: "DEFAULT" }],
    columnMapping: { bindings: { v1: "SKU" }, headerSnapshot: ["SKU"] },
    dataset: { headers: ["SKU"], rows: [["A-001"], ["B-002"]], activeRowIndex: 1 } as never,
  });
});

afterEach(cleanup);

describe("FirstArticleDialog", () => {
  it("rejects a mismatched scan, passes the correct value, and marks the pass stale after data changes", () => {
    render(<FirstArticleDialog />);
    expect(screen.getAllByText("B-002").length).toBeGreaterThan(0);

    const input = screen.getByLabelText(fa.inputLabel);
    fireEvent.change(input, { target: { value: "A-001" } });
    fireEvent.click(screen.getByRole("button", { name: fa.verify }));
    expect(screen.getByRole("alert").textContent).toContain(fa.mismatchTitle);
    expect(useLabelStore.getState().firstArticleVerified).toBeNull();

    fireEvent.change(input, { target: { value: "B-002" } });
    fireEvent.click(screen.getByRole("button", { name: fa.verify }));
    expect(screen.getByRole("status").textContent).toContain("B-002");
    expect(useLabelStore.getState().firstArticleVerified?.value).toBe("B-002");

    // A different active row changes the expected fingerprint, so the old pass is no longer valid.
    act(() => {
      useLabelStore.setState({
        dataset: { headers: ["SKU"], rows: [["A-001"], ["B-002"]], activeRowIndex: 0 } as never,
      });
    });
    expect(screen.getByText(fa.staleHint)).toBeTruthy();
  });
});