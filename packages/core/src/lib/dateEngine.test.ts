import { describe, expect, it } from "vitest";
import {
  addDate,
  dateWholeDiff,
  dayOfYear,
  formatDateValue,
  isoWeek,
  parseDateValue,
  toCanonical,
  weekdayNumber,
} from "./dateEngine";

describe("parseDateValue", () => {
  it("parses explicit patterns and rejects overflow/non-matching values", () => {
    expect(parseDateValue("20260105", "yyyyMMdd")?.getDate()).toBe(5);
    expect(parseDateValue("2026-02-05", "yyyy.MM.dd")).toBeNull();
    expect(parseDateValue("20260230", "yyyyMMdd")).toBeNull();
  });

  it("parses loose canonical, slash, compact and US conventions", () => {
    expect(parseDateValue("2026-01-05 10:20:30")?.getHours()).toBe(10);
    expect(parseDateValue("2026/1/5")?.getMonth()).toBe(0);
    expect(parseDateValue("20260105")?.getFullYear()).toBe(2026);
    expect(parseDateValue("01/05/2026")?.getMonth()).toBe(0);
    expect(parseDateValue("nope")).toBeNull();
  });
});

describe("addDate", () => {
  it("clamps month arithmetic on short months and handles leap years", () => {
    expect(formatDateValue(addDate(new Date(2026, 0, 31), 1, "month"), "yyyy-MM-dd")).toBe("2026-02-28");
    expect(formatDateValue(addDate(new Date(2024, 0, 31), 1, "month"), "yyyy-MM-dd")).toBe("2024-02-29");
    expect(formatDateValue(addDate(new Date(2026, 11, 31), 1, "day"), "yyyy-MM-dd")).toBe("2027-01-01");
  });
});

describe("dateWholeDiff", () => {
  it("counts calendar days and months, negative when reversed", () => {
    expect(dateWholeDiff(new Date(2026, 0, 5), new Date(2026, 0, 8), "day")).toBe(3);
    expect(dateWholeDiff(new Date(2026, 0, 8), new Date(2026, 0, 5), "day")).toBe(-3);
    expect(dateWholeDiff(new Date(2026, 0, 5), new Date(2026, 3, 5), "month")).toBe(3);
  });
});

describe("calendar parts", () => {
  it("computes day of year, ISO week and weekday", () => {
    const d = new Date(2026, 0, 5);
    expect(dayOfYear(d)).toBe(5);
    expect(weekdayNumber(d)).toBe(1);
    expect(isoWeek(d)).toBe(2);
    // ISO week 1 of 2026 starts on Monday Dec 29 2025.
    expect(isoWeek(new Date(2025, 11, 29))).toBe(1);
  });

  it("round-trips through the canonical transport", () => {
    expect(toCanonical(new Date(2026, 0, 5, 1, 2, 3))).toBe("2026-01-05 01:02:03");
  });
});

describe("Chinese date formats and month letter codes", () => {
  it("formats Chinese literal dates with and without zero padding", () => {
    expect(formatDateValue(new Date(2026, 0, 5), "yyyy年MM月dd日")).toBe("2026年01月05日");
    expect(formatDateValue(new Date(2026, 0, 5), "yyyy年M月d日")).toBe("2026年1月5日");
    expect(formatDateValue(new Date(2026, 11, 31), "yyyy年M月d日")).toBe("2026年12月31日");
  });

  it("formats uppercase Chinese numerals for year, month and day", () => {
    expect(formatDateValue(new Date(2026, 0, 5), "YYYY年LL月DD日")).toBe("贰零贰陆年壹月伍日");
    expect(formatDateValue(new Date(2026, 9, 10), "YYYY年LL月DD日")).toBe("贰零贰陆年拾月拾日");
    expect(formatDateValue(new Date(2026, 11, 31), "YYYY年LL月DD日")).toBe("贰零贰陆年拾贰月叁拾壹日");
    expect(formatDateValue(new Date(2026, 10, 21), "YY年LL月DD日")).toBe("贰陆年拾壹月贰拾壹日");
  });

  it("formats A-L and I/O-skipped month letter codes", () => {
    expect(formatDateValue(new Date(2026, 0, 1), "ML")).toBe("A");
    expect(formatDateValue(new Date(2026, 8, 1), "ML")).toBe("I");
    expect(formatDateValue(new Date(2026, 11, 1), "ML")).toBe("L");
    expect(formatDateValue(new Date(2026, 8, 1), "MX")).toBe("J");
    expect(formatDateValue(new Date(2026, 11, 1), "MX")).toBe("M");
  });
});

describe("Julian day and 12-hour clock formats", () => {
  it("formats YYDDD and YYYYDDD Julian dates", () => {
    expect(formatDateValue(new Date(2026, 0, 5), "J")).toBe("26005");
    expect(formatDateValue(new Date(2026, 0, 5), "JJ")).toBe("2026005");
    expect(formatDateValue(new Date(2024, 11, 31), "JJ")).toBe("2024366");
  });

  it("formats midnight/noon in 12-hour notation with meridiem", () => {
    expect(formatDateValue(new Date(2026, 5, 1, 0, 5), "hh:mm A")).toBe("12:05 AM");
    expect(formatDateValue(new Date(2026, 5, 1, 12, 5), "hh:mm A")).toBe("12:05 PM");
    expect(formatDateValue(new Date(2026, 5, 1, 15, 9), "h:mm a")).toBe("3:09 pm");
    expect(formatDateValue(new Date(2026, 5, 1, 23, 0), "HH:mm")).toBe("23:00");
    expect(formatDateValue(new Date(2026, 5, 1, 15, 9), "hh:mm AM/PM")).toBe("03:09 PM");
    expect(formatDateValue(new Date(2026, 5, 1, 15, 9), "h:mm am/pm")).toBe("3:09 pm");
  });
});

describe("English month and weekday mask tokens (#295)", () => {
  it("formats MMMM / MMM / dddd / ddd", () => {
    const date = new Date(2026, 11, 29, 13, 5, 9); // Tuesday, 29 Dec 2026
    expect(formatDateValue(date, "MMMM dddd")).toBe("December Tuesday");
    expect(formatDateValue(date, "MMM ddd")).toBe("Dec Tue");
    expect(formatDateValue(date, "yyyy-MM-dd (ddd)")).toBe("2026-12-29 (Tue)");
  });
});
