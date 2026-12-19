// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, act } from "@testing-library/react";
import { DatasetBrowserModal } from "./DatasetBrowserModal";
import { useLabelStore } from "../../store/labelStore";

const dataset = {
  headers: ["sku", "qty"],
  rows: [["A1", "1"], ["B2", "2"], ["C3", "3"]],
  source: { kind: "csv" as const, filename: "t.csv", importedAt: "", encoding: "utf-8", delimiter: ",", rowCount: 3 },
  activeRowIndex: 0,
};

function reset() {
  useLabelStore.setState({
    locale: "zh-hans",
    dataset: null,
    datasetRowSelection: null,
    columnMapping: null,
    variables: [],
  });
}

afterEach(() => {
  cleanup();
  reset();
});

describe("DatasetBrowserModal", () => {
  it("filters rows, applies the checked subset, and resets to all rows", () => {
    act(() => {
      useLabelStore.setState({ dataset, locale: "zh-hans" });
    });
    const onClose = vi.fn();
    const r = render(<DatasetBrowserModal onClose={onClose} />);

    // Clear the initial all-rows selection, then narrow to the single match.
    fireEvent.click(r.getAllByRole("checkbox")[0]!);
    fireEvent.change(r.getByPlaceholderText("搜索所有列（空格分隔多个关键词）…"), {
      target: { value: "B2" },
    });
    expect(r.queryByText("A1")).toBeNull();
    expect(r.getByText("B2")).toBeTruthy();

    const checkboxes = r.getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(2);
    fireEvent.click(checkboxes[1]!);
    fireEvent.click(r.getByRole("button", { name: "应用选择（1 行）" }));
    expect(useLabelStore.getState().datasetRowSelection).toEqual([1]);
    expect(onClose).toHaveBeenCalledTimes(1);

    r.rerender(<DatasetBrowserModal onClose={onClose} />);
    fireEvent.click(r.getByRole("button", { name: "恢复全部行" }));
    expect(useLabelStore.getState().datasetRowSelection).toBeNull();
  });
});