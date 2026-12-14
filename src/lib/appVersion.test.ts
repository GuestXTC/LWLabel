import { describe, expect, it } from "vitest";
import { formatVersionLabel } from "./appVersion";

describe("formatVersionLabel", () => {
  it("appends the patch digit for 0.0.N builds", () => {
    expect(formatVersionLabel("0.0.1")).toBe("0.01");
    expect(formatVersionLabel("0.0.2")).toBe("0.02");
    expect(formatVersionLabel("0.0.12")).toBe("0.12");
  });

  it("keeps every other version unchanged", () => {
    expect(formatVersionLabel("0.1.0")).toBe("0.1.0");
    expect(formatVersionLabel("1.2.3")).toBe("1.2.3");
  });
});