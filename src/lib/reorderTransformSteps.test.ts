import { describe, expect, it } from "vitest";
import { moveTransformStep } from "./reorderTransformSteps";

describe("moveTransformStep", () => {
  it("moves an item forward and backward", () => {
    expect(moveTransformStep(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveTransformStep(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
  });

  it("returns a copy on no-op or invalid indexes", () => {
    const steps = ["a", "b"];
    const same = moveTransformStep(steps, 0, 0);
    expect(same).toEqual(steps);
    expect(same).not.toBe(steps);
    expect(moveTransformStep(steps, -1, 0)).toEqual(steps);
    expect(moveTransformStep(steps, 0, 5)).toEqual(steps);
  });
});