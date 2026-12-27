// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import type { LabelObject, Page } from "@lwlabel/core/types/Group";
import { SerialCounterDialog } from "./SerialCounterDialog";
import { useLabelStore } from "../../store/labelStore";
import { serialCounterStrings } from "../../locales/serialCounterStrings";

const serialObject = (id: string, name: string, seed: string) =>
  ({
    id,
    type: "text",
    x: 0,
    y: 0,
    rotation: 0,
    name,
    props: {
      content: seed,
      serial: {
        increment: 1,
        zplMode: "SN",
        schedule: { enabled: true, copiesMode: "perSerial", resume: true },
      },
    },
  }) as unknown as LabelObject;

afterEach(cleanup);
const noop = () => undefined;

beforeEach(() => {
  useLabelStore.setState({
    locale: "zh-hans",
    pages: [
      { objects: [serialObject("sn1", "SN Field", "SN0001")] },
      { objects: [serialObject("sn2", "LOT SN", "LOT-010")] },
    ] as Page[],
    label: { widthMm: 100, heightMm: 60, dpmm: 8, serialCounters: { sn1: 5 } },
  });
});

describe("SerialCounterDialog", () => {
  it("lists serial fields across pages with next values and resets one counter", () => {
    const t = serialCounterStrings("zh-hans");
    const { getByText, getByLabelText, getByRole } = render(<SerialCounterDialog onClose={noop} />);
    expect(getByText("SN Field")).toBeTruthy();
    expect(getByText("LOT SN")).toBeTruthy();
    expect(getByText("SN0006")).toBeTruthy();
    expect(getByText("LOT-010")).toBeTruthy();
    fireEvent.click(getByRole("button", { name: `${t.reset} SN Field` }));
    expect(useLabelStore.getState().label.serialCounters).toBeUndefined();
    expect(getByLabelText(`${t.current} SN Field`)).toBeTruthy();
  });

  it("applies a manual baseline and resets all counters after confirmation", () => {
    const t = serialCounterStrings("zh-hans");
    const { getByLabelText, getByText, getAllByRole } = render(
      <SerialCounterDialog onClose={noop} />,
    );
    const input = getByLabelText(`${t.current} SN Field`);
    fireEvent.change(input, { target: { value: "10" } });
    fireEvent.click(getAllByRole("button", { name: t.set })[0]!);
    expect(useLabelStore.getState().label.serialCounters).toEqual({ sn1: 10 });
    expect(getByText("SN0011")).toBeTruthy();

    fireEvent.click(getAllByRole("button", { name: t.resetAll })[0]!);
    const buttons = getAllByRole("button", { name: t.resetAll });
    fireEvent.click(buttons[buttons.length - 1]!);
    expect(useLabelStore.getState().label.serialCounters).toBeUndefined();
  });

  it("rejects a non-integer baseline", () => {
    const t = serialCounterStrings("zh-hans");
    const { getByLabelText, getByText, getAllByRole } = render(
      <SerialCounterDialog onClose={noop} />,
    );
    fireEvent.change(getByLabelText(`${t.current} SN Field`), { target: { value: "1.5" } });
    fireEvent.click(getAllByRole("button", { name: t.set })[0]!);
    expect(getByText(t.invalidValue)).toBeTruthy();
    expect(useLabelStore.getState().label.serialCounters).toEqual({ sn1: 5 });
  });
});