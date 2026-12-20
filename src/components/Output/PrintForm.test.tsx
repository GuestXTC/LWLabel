// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { render, cleanup, fireEvent, act } from "@testing-library/react";
import type { LabelObject } from "@lwlabel/core/types/Group";
import type { Variable } from "@lwlabel/core/types/Variable";
import { PrintForm } from "./PrintForm";
import { PRINT_FORM_ID } from "./printFormSubmit";
import { useLabelStore } from "../../store/labelStore";

const LOT: Variable = { id: "v1", name: "LOT", fnNumber: 1, defaultValue: "L-1", prompt: "Lot number" };
const SILENT: Variable = { id: "v2", name: "SKU", fnNumber: 2, defaultValue: "S-1" };
const text = (id: string, content: string) =>
  ({ id, type: "text", x: 10, y: 10, rotation: 0, props: { content, fontHeight: 30, fontWidth: 0, rotation: "N" } }) as unknown as LabelObject;

afterEach(cleanup);

beforeEach(() => {
  act(() => {
    useLabelStore.setState({
      label: useLabelStore.getInitialState().label,
      pages: [{ objects: [text("t", "«LOT» «SKU»")] }],
      currentPageIndex: 0,
      variables: [LOT, SILENT],
      dataset: null,
      columnMapping: null,
      typedValues: {},
    });
  });
});

describe("the print form", () => {
  it("asks only for the variable carrying a prompt", () => {
    const r = render(<PrintForm route={{ kind: "file", format: "png", scope: "design" }} />);
    expect(r.getByText("Lot number")).toBeTruthy();
    expect(r.queryByText("SKU")).toBeNull();
  });

  it("starts from the value that would print and writes what the user types", () => {
    const r = render(<PrintForm route={{ kind: "file", format: "png", scope: "design" }} />);
    const input = r.getByDisplayValue("L-1");
    fireEvent.change(input, { target: { value: "L-2" } });
    fireEvent.blur(input);
    expect(Object.values(useLabelStore.getState().typedValues)).toEqual([{ value: "L-2", over: "L-1" }]);
  });

  it("belongs to the id the send buttons submit", () => {
    const r = render(<PrintForm route={{ kind: "file", format: "png", scope: "design" }} />);
    expect(r.container.querySelector("form")?.id).toBe(PRINT_FORM_ID);
  });

  it("renders nothing when no variable is asked", () => {
    act(() => {
      useLabelStore.setState({ variables: [SILENT] });
    });
    const r = render(<PrintForm route={{ kind: "file", format: "png", scope: "design" }} />);
    expect(r.container.innerHTML).toBe("");
  });
});
