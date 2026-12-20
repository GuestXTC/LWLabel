import { describe, expect, it } from "vitest";
import type { ImportReport } from "@lwlabel/core/lib/importReport";
import { compareMigration } from "./migrationCompare";

const report = (findings: { kind: string; command: string }[]): ImportReport =>
  ({ findings: findings.map((f) => ({ ...f, pageIndex: 0 })) }) as unknown as ImportReport;

describe("compareMigration", () => {
  it("keeps counts and de-duplicated commands per impact bucket", () => {
    const summary = compareMigration(
      report([
        { kind: "partial", command: "^GF" },
        { kind: "partial", command: "^GF" },
        { kind: "lossyEdit", command: "^XA" },
        { kind: "unknown", command: "^XX" },
        { kind: "replayRisk", command: "^JUS" },
        { kind: "deviceAction", command: "^JH" },
      ]),
      7,
    );
    expect(summary).toEqual({
      objectCount: 7,
      convertedFindings: 3,
      manualFindings: 3,
      convertedCommands: ["^GF", "^XA"],
      manualCommands: ["^XX", "^JUS", "^JH"],
    });
  });

  it("returns empty buckets for a clean import", () => {
    expect(compareMigration(report([]), 2)).toMatchObject({
      objectCount: 2,
      convertedFindings: 0,
      manualFindings: 0,
      convertedCommands: [],
      manualCommands: [],
    });
  });
});