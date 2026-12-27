// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { useState } from "react";
import { render, cleanup, fireEvent } from "@testing-library/react";
import type { LabelConfig } from "@lwlabel/core/types/LabelConfig";
import { AcrossFields } from "./AcrossFields";
import { useLabelStore } from "../../store/labelStore";
import { fallbackTranslations as en } from "../../locales";

afterEach(cleanup);

// A 94 mm liner in three with a gap of 2 mm leaves labels of 30 mm.
const liner: LabelConfig = { widthMm: 94, heightMm: 30, dpmm: 8, labelsAcross: { count: 3, gapMm: 2 } };

function mount(initial: LabelConfig = liner) {
  let current = initial;
  function Spy() {
    const [label, setLabel] = useState(initial);
    current = label;
    return <AcrossFields label={label} unit="mm" onUpdate={(patch) => setLabel((l) => ({ ...l, ...patch }))} />;
  }
  const { container } = render(<Spy />);
  const [count, rows, gap, width, rowGap, height, marginTop, marginBottom, marginLeft, marginRight] = [
    ...container.querySelectorAll("input"),
  ];
  return {
    container,
    count,
    rows,
    gap,
    width,
    rowGap,
    height,
    marginTop,
    marginBottom,
    marginLeft,
    marginRight,
    label: () => current,
    gapMm: () => current.labelsAcross?.gapMm,
  };
}

const type = (input: HTMLInputElement | undefined, value: string) => {
  if (!input) throw new Error("no input");
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};

describe("AcrossFields", () => {
  it("shows the column and row counts on a single label", () => {
    const { count, rows, gap } = mount({ ...liner, labelsAcross: undefined });
    expect(count?.value).toBe("1");
    expect(rows?.value).toBe("1");
    expect(gap).toBeUndefined();
  });

  it("stores the gap a typed width needs", () => {
    const { gap, width, gapMm } = mount();
    expect(width?.value).toBe("30");
    type(width, "28");
    expect(gapMm()).toBe(5);
    expect(gap?.value).toBe("5");
  });

  it("keeps the gap when the width is cleared or set to 0", () => {
    const { width, gapMm } = mount();
    type(width, "");
    expect(gapMm()).toBe(2);
    expect(width?.value).toBe("30");
    type(width, "0");
    expect(gapMm()).toBe(2);
  });

  it("closes the gap for a width the liner cannot hold and shows the width that fits", () => {
    const { width, gapMm } = mount();
    type(width, "40");
    expect(gapMm()).toBe(0);
    expect(width?.value).toBe("31.3");
  });

  it("adds rows and derives a label height from the row gap", () => {
    const { rows, rowGap, height, label } = mount();
    type(rows, "2");
    expect(label().labelsAcross?.rows).toBe(2);
    expect(label().labelsAcross?.rowGapMm).toBe(2);
    expect(rowGap?.value).toBe("2");
    expect(height?.value).toBe("14");
    type(height, "10");
    expect(label().labelsAcross?.rowGapMm).toBe(10);
    expect(height?.value).toBe("10");
  });

  it("stores sheet margins without wiping the grid", () => {
    const { marginTop, marginLeft, width, label } = mount();
    type(marginLeft, "5");
    type(marginTop, "4");
    expect(label().labelsAcross).toMatchObject({ count: 3, gapMm: 2, marginLeftMm: 5, marginTopMm: 4 });
    // 94 - 5 left margin leaves 89 mm for three labels and two 2 mm gaps.
    expect(width?.value).toBe("28.3");
  });

  it("changes the data order only when there are rows and columns", () => {
    const { container, rows, label } = mount();
    expect(container.querySelector("select")).toBeNull();
    type(rows, "2");
    const select = container.querySelector("select") as HTMLSelectElement;
    expect(select).toBeTruthy();
    fireEvent.change(select, { target: { value: "column" } });
    expect(label().labelsAcross?.order).toBe("column");
    fireEvent.change(select, { target: { value: "row" } });
    expect(label().labelsAcross?.order).toBeUndefined();
  });

  it("reports a grid that cannot fit the sheet", () => {
    useLabelStore.setState({ locale: "en" });
    const { container, rows } = mount();
    type(rows, "20");
    expect(container.textContent).toContain(en.label.labelsAcrossTooSmall);
  });
});