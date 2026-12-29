import { describe, expect, it } from "vitest";
import {
  formatAlphanumericSerial,
  parseAlphanumericSerialSeed,
  planAlphanumericSerial,
} from "./alphanumericSerial";

describe("alphanumeric serial", () => {
  it("parses letter and digit runs with literal affixes", () => {
    expect(parseAlphanumericSerialSeed("LOT-A001-B")).toMatchObject({
      prefix: "LOT-",
      letters: "A",
      digits: "001",
      suffix: "-B",
    });
    expect(parseAlphanumericSerialSeed("001")).toBeNull();
    expect(parseAlphanumericSerialSeed("A001")).not.toBeNull();
  });

  it("carries from digits into letters and restarts at 001", () => {
    expect(formatAlphanumericSerial("A001", 0)).toBe("A001");
    expect(formatAlphanumericSerial("A001", 1)).toBe("A002");
    expect(formatAlphanumericSerial("A001", 999)).toBe("B001");
    expect(formatAlphanumericSerial("A999", 1)).toBe("B001");
    expect(formatAlphanumericSerial("A999", 2)).toBe("B002");
    expect(formatAlphanumericSerial("Z999", 1)).toBe("A001");
  });

  it("supports custom digit and letter charsets", () => {
    expect(formatAlphanumericSerial("A001", 3, { digitCharset: "01234" })).toBe("A004");
    expect(formatAlphanumericSerial("A001", 4, { digitCharset: "01234" })).toBe("A010");
    expect(formatAlphanumericSerial("A1", 4, { digitCharset: "01234" })).toBe("B1");
    expect(formatAlphanumericSerial("A01", 1, { letterCharset: "ABCDEFGHJKLMNPQRSTUVWXYZ" })).toBe("A02");
  });

  it("plans perSerial and perCopy outputs with resume step", () => {
    const perSerial = planAlphanumericSerial("A001", { count: 2, copies: 2 });
    expect(perSerial?.serials).toEqual(["A001", "A002"]);
    expect(perSerial?.lastStep).toBe(1);
    expect(perSerial?.nextStep).toBe(2);

    const resumed = planAlphanumericSerial("A001", { count: 2, copies: 1, copiesMode: "perCopy", startStep: 999 });
    expect(resumed?.serials).toEqual(["B001", "B002"]);
    expect(resumed?.lastStep).toBe(1000);
  });

  it("resets by printed label count", () => {
    const plan = planAlphanumericSerial("A001", {
      count: 3,
      copies: 1,
      copiesMode: "perCopy",
      startStep: 5,
      resetAfter: 2,
    });
    expect(plan?.serials).toEqual(["A006", "A007", "A001"]);
  });
});
