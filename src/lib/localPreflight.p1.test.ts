import { describe, expect, it } from "vitest";
import type { Page } from "@lwlabel/core/types/Group";
import type { LabelConfig } from "@lwlabel/core/types/LabelConfig";
import type { ColumnMapping, Variable } from "@lwlabel/core/types/Variable";
import { runLocalPreflight, rowValuesFor, type LocalPreflightState } from "./localPreflight";

const LABEL: LabelConfig = { widthMm: 50, heightMm: 30, dpmm: 8 };

const text = (content: string) => ({
  id: "t1",
  type: "text" as const,
  x: 20,
  y: 20,
  rotation: 0,
  width: 120,
  height: 40,
  props: { content, fontHeight: 24, fontWidth: 0, rotation: "N" as const },
});

const variable = (over: Partial<Variable> = {}): Variable => ({
  id: "v1",
  name: "code",
  fnNumber: 1,
  defaultValue: "ab-12",
  ...over,
});

const mapping: ColumnMapping = {
  headerSnapshot: ["code"],
  bindings: { v1: "code" },
};

const base = (over: Partial<LocalPreflightState> = {}): LocalPreflightState => ({
  label: LABEL,
  pages: [{ objects: [text("«code»")] }] as Page[],
  variables: [variable()],
  columnMapping: mapping,
  dataset: { headers: ["code"], rows: [["ab-12"], ["cd-34"]], activeRowIndex: 0 },
  ...over,
});

describe("P1-2 scripts and transforms in preflight/data", () => {
  it("blocks a script syntax error", () => {
    const report = runLocalPreflight(base({
      label: { ...LABEL, scripts: { onRecord: "if (record.code { record.code = 'x' }" } },
    }));
    expect(report.ok).toBe(false);
    const issue = report.errors.find((i) => i.code === "scriptSyntax");
    expect(issue?.message).toContain("onRecord");
    expect(issue?.detail).toMatch(/第 \d+ 行/);
  });

  it("blocks a script runtime error on a printed row", () => {
    const report = runLocalPreflight(base({
      label: { ...LABEL, scripts: { onProcess: "record.code = JSON.parse('{oops')" } },
    }));
    expect(report.ok).toBe(false);
    expect(report.errors.some((i) => i.code === "scriptRuntime")).toBe(true);
  });

  it("allows valid record hooks and applies them to row values", () => {
    const state = base({
      label: { ...LABEL, scripts: { onRecord: "record.code = record.code.toUpperCase()" } },
    });
    const report = runLocalPreflight(state);
    expect(report.errors.filter((i) => i.code.startsWith("script"))).toEqual([]);
    expect(rowValuesFor(state, state.dataset!.rows[0], 0).code).toBe("AB-12");
  });

  it("blocks an invalid transform pipeline", () => {
    const report = runLocalPreflight(base({
      variables: [variable({ transforms: [{ type: "regex", pattern: "(", flags: "", replace: "" }] })],
    }));
    expect(report.ok).toBe(false);
    const issue = report.errors.find((i) => i.code === "transformInvalid");
    expect(issue?.message).toContain("code");
  });

  it("applies transforms to row values consistently", () => {
    const state = base({
      variables: [variable({ transforms: [{ type: "upper" }, { type: "replace", find: "-", replace: "" }] })],
    });
    expect(rowValuesFor(state, state.dataset!.rows[1], 1).code).toBe("CD34");
  });
});