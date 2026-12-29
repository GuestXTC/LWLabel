// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";
import { PrintFormRuntimeStep } from "./PrintFormRuntimeStep";
import { useLabelStore } from "../../store/labelStore";
import { printFormStrings } from "../../locales/printFormStrings";
import type { Variable } from "@lwlabel/core/types/Variable";
import type { PrintFormDefinition } from "@lwlabel/core/types/PrintForm";

afterEach(cleanup);

const variables: Variable[] = [
  { id: "v1", name: "sku", fnNumber: 1, defaultValue: "AAA" },
  { id: "v2", name: "agree", fnNumber: 2, defaultValue: "" },
];

const printForm: PrintFormDefinition = {
  fields: [
    { id: "f1", variableId: "v1", type: "text", required: true, options: [] },
    { id: "f2", variableId: "v2", type: "checkbox", required: true, options: [] },
  ],
};

beforeEach(() => {
  window.sessionStorage.clear();
  useLabelStore.setState({ variables, runtimeAnswers: null, locale: "zh-hans" });
});

describe("PrintFormRuntimeStep", () => {
  it("blocks continue on a required field and shows the translated error", () => {
    const onConfirmed = vi.fn();
    const t = printFormStrings("zh-hans");
    const singleRequired: PrintFormDefinition = {
      fields: [
        { id: "f1", variableId: "v1", type: "text", required: true, options: [] },
        { id: "f2", variableId: "v2", type: "checkbox", required: false, options: [] },
      ],
    };
    const { getByText, getByRole } = render(
      <PrintFormRuntimeStep printForm={singleRequired} variables={variables} onConfirmed={onConfirmed} />,
    );
    // Clear the seeded default so the required rule fires.
    const textInput = getByRole("textbox");
    fireEvent.change(textInput, { target: { value: "" } });
    fireEvent.click(getByRole("button", { name: t.continue }));
    expect(getByText(t.requiredError)).toBeTruthy();
    expect(onConfirmed).not.toHaveBeenCalled();
  });

  it("commits answers and confirms when the form is valid", () => {
    const onConfirmed = vi.fn();
    const t = printFormStrings("zh-hans");
    const { getByRole } = render(
      <PrintFormRuntimeStep printForm={printForm} variables={variables} onConfirmed={onConfirmed} />,
    );
    fireEvent.click(getByRole("checkbox"));
    fireEvent.click(getByRole("button", { name: t.continue }));
    expect(useLabelStore.getState().runtimeAnswers).toEqual({ f1: "AAA", f2: "1" });
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });

  it("walks a two-step form with per-step validation and back navigation", () => {
    const onConfirmed = vi.fn();
    const t = printFormStrings("zh-hans");
    const stepped: PrintFormDefinition = {
      fields: [
        { id: "f1", variableId: "v1", type: "text", required: true, options: [], step: 1 },
        { id: "f2", variableId: "v2", type: "text", required: true, options: [], step: 2 },
      ],
    };
    const { getByRole, queryByText, getByText } = render(
      <PrintFormRuntimeStep printForm={stepped} variables={variables} onConfirmed={onConfirmed} />,
    );
    expect(getByText(t.stepOf.replace("{current}", "1").replace("{total}", "2"))).toBeTruthy();
    fireEvent.change(getByRole("textbox"), { target: { value: "" } });
    fireEvent.click(getByRole("button", { name: t.next }));
    expect(getByText(t.requiredError)).toBeTruthy();
    expect(queryByText("agree")).toBeNull();
    fireEvent.change(getByRole("textbox"), { target: { value: "SKU-1" } });
    fireEvent.click(getByRole("button", { name: t.next }));
    expect(getByText(t.stepOf.replace("{current}", "2").replace("{total}", "2"))).toBeTruthy();
    fireEvent.click(getByRole("button", { name: t.back }));
    expect(getByText(t.stepOf.replace("{current}", "1").replace("{total}", "2"))).toBeTruthy();
    fireEvent.click(getByRole("button", { name: t.next }));
    fireEvent.change(getByRole("textbox"), { target: { value: "AGREE" } });
    fireEvent.click(getByRole("button", { name: t.continue }));
    expect(useLabelStore.getState().runtimeAnswers).toEqual({ f1: "SKU-1", f2: "AGREE" });
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });

  it("auto-advances from a scanner field to the next step on Enter", () => {
    const onConfirmed = vi.fn();
    const t = printFormStrings("zh-hans");
    const scanned: PrintFormDefinition = {
      fields: [
        { id: "f1", variableId: "v1", type: "scanner", required: true, options: [], step: 1 },
        { id: "f2", variableId: "v2", type: "text", required: true, options: [], step: 2 },
      ],
    };
    const { getByRole, getByText } = render(
      <PrintFormRuntimeStep printForm={scanned} variables={variables} onConfirmed={onConfirmed} />,
    );
    const input = getByRole("textbox");
    fireEvent.change(input, { target: { value: "SCAN-001" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(getByText(t.stepOf.replace("{current}", "2").replace("{total}", "2"))).toBeTruthy();
    const stepTwoInput = getByRole("textbox") as HTMLInputElement;
    expect(stepTwoInput.value).toBe("");
    fireEvent.change(stepTwoInput, { target: { value: "DONE" } });
    fireEvent.click(getByRole("button", { name: t.continue }));
    expect(useLabelStore.getState().runtimeAnswers).toEqual({ f1: "SCAN-001", f2: "DONE" });
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });

  it("renders built-in print controls and applies them on confirm", () => {
    const onConfirmed = vi.fn();
    const t = printFormStrings("zh-hans");
    const s = useLabelStore.getState();
    useLabelStore.setState({
      label: { ...s.label, printQuantity: 2 },
      printTarget: { ...s.printTarget, transport: "network", localPrinter: "" },
      outputChoice: { ...s.outputChoice, printWay: null },
      runtimeStartSerial: null,
    });
    const builtins: PrintFormDefinition = {
      fields: [
        { id: "q1", variableId: "", type: "quantity", required: true, options: [] },
        { id: "s1", variableId: "", type: "startSerial", required: false, options: [] },
        { id: "p1", variableId: "", type: "printer", required: false, options: [] },
      ],
    };
    const { getByLabelText, getByRole } = render(
      <PrintFormRuntimeStep
        printForm={builtins}
        variables={variables}
        printerOptions={[{ value: "local:Zebra A", label: "Local · Zebra A" }]}
        onConfirmed={onConfirmed}
      />,
    );
    expect((getByLabelText(t.typeQuantity) as HTMLInputElement).value).toBe("2");
    fireEvent.change(getByLabelText(t.typeQuantity), { target: { value: "5" } });
    fireEvent.change(getByLabelText(t.typeStartSerial), { target: { value: "120" } });
    fireEvent.change(getByLabelText(t.typePrinter), { target: { value: "local:Zebra A" } });
    fireEvent.click(getByRole("button", { name: t.continue }));
    const state = useLabelStore.getState();
    expect(state.label.printQuantity).toBe(5);
    expect(state.runtimeStartSerial).toBe(120);
    expect(state.printTarget.localPrinter).toBe("Zebra A");
    expect(state.printTarget.transport).toBe("local");
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });

  it("renders a signature pad and enforces the required rule", () => {
    const onConfirmed = vi.fn();
    const t = printFormStrings("zh-hans");
    const signed: PrintFormDefinition = {
      fields: [{ id: "sig", variableId: "v2", type: "signature", required: true, options: [] }],
    };
    const { getByRole, getByText, getByLabelText } = render(
      <PrintFormRuntimeStep printForm={signed} variables={variables} onConfirmed={onConfirmed} />,
    );
    expect(getByLabelText(t.signatureClear)).toBeTruthy();
    expect(getByRole("button", { name: t.continue })).toBeTruthy();
    fireEvent.click(getByRole("button", { name: t.continue }));
    expect(getByText(t.requiredError)).toBeTruthy();
    expect(onConfirmed).not.toHaveBeenCalled();
  });
});
