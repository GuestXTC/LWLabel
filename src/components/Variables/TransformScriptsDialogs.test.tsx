// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TransformDialog } from "./TransformDialog";
import { ScriptsDialog } from "./ScriptsDialog";
import { variableDetailStrings } from "../../locales/variableDetailStrings";
import type { TransformStep } from "@lwlabel/core/types/Transform";

afterEach(cleanup);

const en = variableDetailStrings("en");

describe("TransformDialog", () => {
  it("live-previews each step and saves the pipeline", () => {
    const onSave = vi.fn();
    render(
      <TransformDialog
        variableName="sku"
        initialSteps={[{ type: "trim" }]}
        initialSample="  ab-12  "
        onSave={onSave}
        onClose={() => undefined}
      />,
    );
    expect(screen.getByTestId("transform-final-result").textContent).toBe("ab-12");

    fireEvent.change(screen.getByLabelText(en.addTransform), { target: { value: "upper" } });
    fireEvent.click(screen.getByRole("button", { name: en.addTransform }));
    expect(screen.getByTestId("transform-final-result").textContent).toBe("AB-12");

    fireEvent.change(screen.getByLabelText(en.transformsSample), { target: { value: "  x  " } });
    expect(screen.getByTestId("transform-final-result").textContent).toBe("X");

    fireEvent.click(screen.getByRole("button", { name: en.save }));
    expect(onSave).toHaveBeenCalledWith([
      { type: "trim" },
      { type: "upper" },
    ] satisfies TransformStep[]);
  });

  it("blocks saving when a regex step is invalid", () => {
    const onSave = vi.fn();
    render(
      <TransformDialog
        variableName="sku"
        initialSteps={[{ type: "regex", pattern: "(", flags: "", replace: "" }]}
        initialSample="abc"
        onSave={onSave}
        onClose={() => undefined}
      />,
    );
    expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
    const save = screen.getByRole("button", { name: en.save }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.click(save);
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("ScriptsDialog", () => {
  it("runs the active hook against the sample record and shows the result", () => {
    render(
      <ScriptsDialog
        initialScripts={{ onRecord: "record.code = record.code.toUpperCase()" }}
        sampleRecord={{ code: "ab" }}
        sampleVariables={{ sku: "ab" }}
        onSave={() => undefined}
        onClose={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: en.scriptRun }));
    expect(screen.getByText(en.scriptRecordAfter)).toBeTruthy();
    const pre = screen.getByText(/"code": "AB"/, { exact: false });
    expect(pre).toBeTruthy();
  });

  it("reports a syntax error with line number and saves only non-empty hooks", () => {
    const onSave = vi.fn();
    render(
      <ScriptsDialog
        initialScripts={{ onProcess: "if (record.code {" }}
        sampleRecord={{ code: "ab" }}
        sampleVariables={{}}
        onSave={onSave}
        onClose={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: en.scriptOnProcess }));
    expect(screen.getByRole("alert").textContent).toMatch(/Line \d+/);
    fireEvent.click(screen.getByRole("button", { name: en.save }));
    expect(onSave).toHaveBeenCalledWith({ onProcess: "if (record.code {" });
  });
});