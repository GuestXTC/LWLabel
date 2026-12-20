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
});
