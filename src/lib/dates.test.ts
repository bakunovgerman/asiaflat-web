import { describe, expect, it } from "vitest";

import {
  formatDateRange,
  isValidDateString,
  phuketToday,
  validateStayDates,
} from "./dates";

describe("dates (Phuket UTC+7)", () => {
  it("определяет сегодняшнюю дату Пхукета по UTC", () => {
    // 2026-12-24 16:59 UTC = 2026-12-24 23:59 Пхукет
    expect(phuketToday(new Date("2026-12-24T16:59:00Z"))).toBe("2026-12-24");
    // 2026-12-24 17:00 UTC = 2026-12-25 00:00 Пхукет
    expect(phuketToday(new Date("2026-12-24T17:00:00Z"))).toBe("2026-12-25");
  });

  it("валидирует календарные даты", () => {
    expect(isValidDateString("2027-01-05")).toBe(true);
    expect(isValidDateString("2026-02-29")).toBe(false);
    expect(isValidDateString("2027-13-01")).toBe(false);
    expect(isValidDateString("05.01.2027")).toBe(false);
  });

  it("проверяет пару дат относительно сегодня", () => {
    expect(validateStayDates("2027-01-05", "2027-02-04", "2026-12-24")).toEqual(
      { valid: true },
    );
    expect(
      validateStayDates("2026-12-23", "2027-02-04", "2026-12-24").reason,
    ).toBe("past");
    expect(
      validateStayDates("2027-01-05", "2027-01-05", "2026-12-24").reason,
    ).toBe("order");
    expect(validateStayDates("bad", "2027-02-04", "2026-12-24").reason).toBe(
      "invalid",
    );
  });

  it("форматирует диапазон дат по-русски", () => {
    const text = formatDateRange("2027-01-05", "2027-02-04");
    expect(text).toContain("янв");
    expect(text).toContain("фев");
    expect(text).toContain("2027");
  });
});
