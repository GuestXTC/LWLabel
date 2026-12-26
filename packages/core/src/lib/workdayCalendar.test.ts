import { describe, expect, it } from "vitest";
import { isWorkday, localDateKey, parseHolidayList, rollToWorkday } from "./workdayCalendar";
import { evaluateFormula } from "./formula";

describe("workday calendar", () => {
  it("parses holiday lists with mixed separators", () => {
    expect([...parseHolidayList("2026-10-01, 2026-10-02；2026-10-03\nbad-date")]).toEqual([
      "2026-10-01",
      "2026-10-02",
      "2026-10-03",
    ]);
    expect(parseHolidayList(undefined).size).toBe(0);
  });

  it("treats weekends and listed holidays as non-working days", () => {
    const saturday = new Date(2026, 0, 3, 12);
    const sunday = new Date(2026, 0, 4, 12);
    const monday = new Date(2026, 0, 5, 12);
    expect(isWorkday(saturday)).toBe(false);
    expect(isWorkday(sunday)).toBe(false);
    expect(isWorkday(monday)).toBe(true);
    expect(isWorkday(new Date(2026, 9, 1, 12), { holidays: ["2026-10-01"] })).toBe(false);
  });

  it("rolls forward over a weekend and consecutive holidays", () => {
    const fridayHoliday = new Date(2026, 9, 2, 12); // Friday 2026-10-02
    const holidays = new Set(["2026-10-01", "2026-10-02", "2026-10-05"]);
    const rolled = rollToWorkday(fridayHoliday, { holidays });
    expect(localDateKey(rolled)).toBe("2026-10-06");
    // Already a workday -> unchanged copy.
    const wednesday = new Date(2026, 9, 7, 12);
    expect(localDateKey(rollToWorkday(wednesday, { holidays }))).toBe("2026-10-07");
  });

  it("rolls backward when requested", () => {
    const monday = new Date(2026, 0, 5, 12);
    const rolled = rollToWorkday(monday, { holidays: ["2026-01-05"], direction: "back" });
    expect(localDateKey(rolled)).toBe("2026-01-02");
  });

  it("exposes workday and isWorkday formula functions", () => {
    const ctx = { now: new Date(2026, 0, 1), lookup: () => undefined };
    expect(evaluateFormula('workday("2026-10-03", "2026-10-01,2026-10-02", "forward", "yyyy-MM-dd")', ctx)).toEqual({
      ok: true,
      value: "2026-10-05",
    });
    expect(evaluateFormula('isWorkday("2026-10-03")', ctx)).toEqual({ ok: true, value: "" });
    expect(evaluateFormula('isWorkday("2026-10-05")', ctx)).toEqual({ ok: true, value: "1" });
    expect(evaluateFormula('workday("2026-10-04", "", "back")', ctx)).toEqual({ ok: true, value: "2026-10-02" });
  });
});