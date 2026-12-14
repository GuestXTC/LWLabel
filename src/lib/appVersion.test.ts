import { describe, expect, it } from "vitest";
import { formatVersionLabel } from "./appVersion";

describe("formatVersionLabel", () => {
  it("shows the requested 0.01 label for the semver 0.0.1 build", () => {
    expect(formatVersionLabel("0.0.1")).toBe("0.01");
  });

  it("keeps every other version unchanged", () => {
    expect(formatVersionLabel("0.1.0")).toBe("0.1.0");
    expect(formatVersionLabel("1.2.3")).toBe("1.2.3");
  });
});
