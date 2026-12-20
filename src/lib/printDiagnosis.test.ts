import { describe, expect, it } from "vitest";
import { diagnosePrintFailure } from "./printDiagnosis";

describe("diagnosePrintFailure", () => {
  it.each([
    ["ECONNREFUSED 192.168.1.9:9100", "refused"],
    ["connect ETIMEDOUT 192.168.1.9:9100", "unreachable"],
    ["spooler offline", "spooler"],
    ["paper out", "paper"],
    ["USB access denied", "usb"],
    ["HTTP 403 read-only token cannot modify data", "auth"],
    ["413 body exceeds 16 MiB", "payload"],
    ["409 an approved template is locked", "template"],
    ["printer busy, job queued", "busy"],
  ] as const)("maps %s to %s", (text, kind) => {
    expect(diagnosePrintFailure(text)).toBe(kind);
  });

  it("combines result and detail, and falls back to unknown", () => {
    expect(diagnosePrintFailure("failed", "缺纸")).toBe("paper");
    expect(diagnosePrintFailure("something odd")).toBe("unknown");
    expect(diagnosePrintFailure(undefined, null, "")).toBe("unknown");
  });
});