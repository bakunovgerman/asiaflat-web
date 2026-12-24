import { describe, expect, it } from "vitest";

import { formatMonthlyPrice } from "./format";

describe("formatMonthlyPrice", () => {
  it("форматирует цену в рублях с суффиксом месяца", () => {
    const formatted = formatMonthlyPrice(75000);

    expect(formatted).toMatch(/75[\s\u00A0\u202F]000/);
    expect(formatted).toContain("₽");
    expect(formatted.endsWith("/мес")).toBe(true);
  });
});
