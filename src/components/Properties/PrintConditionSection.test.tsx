// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";
import { PrintConditionSection } from "./PrintConditionSection";
import { useLabelStore } from "../../store/labelStore";
import { printConditionStrings } from "../../locales/printConditionStrings";
import type { Variable } from "@lwlabel/core/types/Variable";
import type { LabelObject } from "@lwlabel/core/types/Group";

afterEach(cleanup);

const variables: Variable[] = [{ id: "v1", name: "grade", fnNumber: 1, defaultValue: "A" }];

const obj = { id: "o1", type: "text", x: 0, y: 0, rotation: 0, props: { content: "x" } } as LabelObject;

beforeEach(() => {
  useLabelStore.setState({
    variables,
    locale: "zh-hans",
    pages: [{ objects: [obj] }],
  });
});

describe("PrintConditionSection", () => {
  const t = printConditionStrings("zh-hans");
  const openCard = (screen: ReturnType<typeof render>) => {
    const header = screen.getByRole("button", { name: t.title });
    if (header.getAttribute("aria-expanded") === "false") fireEvent.click(header);
  };

  it("adds a condition and then removes it through the card", () => {
    const screen = render(<PrintConditionSection objectId="o1" />);
    openCard(screen);
    const { getByRole, queryByRole } = screen;
    fireEvent.click(getByRole("button", { name: t.enable }));
    const stored = useLabelStore.getState().pages[0]?.objects[0] as LabelObject;
    expect(stored.printCondition).toBeTruthy();

    // Re-render reads the now-present condition; clear it.
    const clear = getByRole("button", { name: t.clear });
    fireEvent.click(clear);
    const after = useLabelStore.getState().pages[0]?.objects[0] as LabelObject;
    expect(after.printCondition).toBeUndefined();
    expect(queryByRole("button", { name: t.clear })).toBeNull();
  });

  it("patches the operator and comparison value", () => {
    const screen = render(<PrintConditionSection objectId="o1" />);
    openCard(screen);
    const { getByRole, getAllByRole } = screen;
    fireEvent.click(getByRole("button", { name: t.enable }));

    const selects = getAllByRole("combobox");
    // [0] match all/any, [1] variable, [2] operator.
    fireEvent.change(selects[2]!, { target: { value: "equals" } });
    const valueInput = getByRole("textbox");
    fireEvent.change(valueInput, { target: { value: "B" } });

    const stored = useLabelStore.getState().pages[0]?.objects[0] as LabelObject;
    expect(stored.printCondition?.rules[0]?.op).toBe("equals");
    expect(stored.printCondition?.rules[0]?.value).toBe("B");
  });

  it("adds a second rule", () => {
    const screen = render(<PrintConditionSection objectId="o1" />);
    openCard(screen);
    const { getByRole } = screen;
    fireEvent.click(getByRole("button", { name: t.enable }));
    fireEvent.click(getByRole("button", { name: t.addRule }));
    const stored = useLabelStore.getState().pages[0]?.objects[0] as LabelObject;
    expect(stored.printCondition?.rules).toHaveLength(2);
  });
});
