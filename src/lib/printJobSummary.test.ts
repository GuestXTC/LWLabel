import { describe, expect, it } from "vitest";
import { buildPrintJobSummary } from "./printJobSummary";

describe("buildPrintJobSummary", () => {
  it("multiplies records by copies into physical labels", () => {
    expect(buildPrintJobSummary({ records: 12, copies: 3, previewText: "A001" })).toEqual({
      records: 12,
      copies: 3,
      startSerial: "A001",
      totalLabels: 36,
    });
  });

  it("prefers the operator start override and clamps invalid counts", () => {
    expect(
      buildPrintJobSummary({ records: 0, copies: -2, startOverride: 500, previewText: "A001" }),
    ).toEqual({ records: 1, copies: 1, startSerial: "500", totalLabels: 1 });
  });
});
