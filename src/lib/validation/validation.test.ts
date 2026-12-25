import { describe, expect, it } from "vitest";

import {
  buildFirstTouchAttribution,
  parseAttributionCookie,
  serializeAttribution,
} from "@/lib/cookies";
import {
  isValidPhone,
  leadFormSchema,
  leadSubmissionSchema,
  normalizePhone,
  TELEGRAM_CONTACT_ERROR,
  validateLeadDates,
} from "@/lib/validation/lead";
import {
  eventSubmissionSchema,
  webRequestPayloadSchema,
} from "@/lib/validation/events";

describe("phone normalization", () => {
  it("убирает пробелы, скобки и дефисы, сохраняет ведущий +", () => {
    expect(normalizePhone("+7 (999) 000-00-00")).toBe("+79990000000");
    expect(normalizePhone("8 999 000 00 00")).toBe("89990000000");
    expect(normalizePhone(" +44 7911 123456 ")).toBe("+447911123456");
    expect(isValidPhone("+7 (999) 000-00-00")).toBe(true);
    expect(isValidPhone("123")).toBe(false);
    expect(isValidPhone("+7 999 abc 00")).toBe(false);
    expect(isValidPhone("+123456789012345678901")).toBe(false);
  });
});

describe("lead validation", () => {
  const valid = {
    name: "Иван",
    phone: "+7 (999) 000-00-00",
    unit_id: 123,
    submission_key: "a".repeat(32),
  };

  it("принимает и нормализует валидную заявку", () => {
    const parsed = leadSubmissionSchema.safeParse(valid);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.phone).toBe("+79990000000");
    }
  });

  it("не принимает manager_ids и другие лишние поля из тела", () => {
    expect(
      leadSubmissionSchema.safeParse({ ...valid, manager_ids: [1] }).success,
    ).toBe(false);
    expect(
      leadSubmissionSchema.safeParse({ ...valid, submission_key: "xyz" })
        .success,
    ).toBe(false);
    expect(
      leadSubmissionSchema.safeParse({ ...valid, phone: "123" }).success,
    ).toBe(false);
  });

  it("принимает валидный telegram_contact и нормализует пустое значение", () => {
    const accepted = [
      "@ivan_phuket",
      "ivan_phuket",
      "abcde",
      "@abcde",
      "t.me/ivan_phuket",
      "https://t.me/ivan_phuket",
      "http://telegram.me/joinchat/abc",
      "https://t.me/+AbCdEf",
      "  @ivan_phuket  ",
    ];
    for (const value of accepted) {
      const parsed = leadSubmissionSchema.safeParse({
        ...valid,
        telegram_contact: value,
      });
      expect(parsed.success, value).toBe(true);
      if (parsed.success) {
        expect(parsed.data.telegram_contact).toBe(value.trim());
      }
    }

    for (const empty of ["", "   "]) {
      const parsed = leadSubmissionSchema.safeParse({
        ...valid,
        telegram_contact: empty,
      });
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.telegram_contact).toBeUndefined();
      }
    }

    const absent = leadSubmissionSchema.safeParse(valid);
    expect(absent.success).toBe(true);
    if (absent.success) {
      expect(absent.data.telegram_contact).toBeUndefined();
    }

    const formEmpty = leadFormSchema.safeParse({
      name: "Иван",
      phone: "+7 (999) 000-00-00",
      telegram_contact: "  ",
    });
    expect(formEmpty.success).toBe(true);
    if (formEmpty.success) {
      expect(formEmpty.data.telegram_contact).toBeUndefined();
    }
  });

  it("отклоняет невалидный telegram_contact с понятной ошибкой", () => {
    const rejected = [
      "@iv",
      "abcd",
      "ivan petrov",
      "произвольный текст",
      "https://example.com/ivan",
      `@${"a".repeat(33)}`,
      `https://t.me/${"a".repeat(300)}`,
    ];
    for (const value of rejected) {
      const parsed = leadSubmissionSchema.safeParse({
        ...valid,
        telegram_contact: value,
      });
      expect(parsed.success, value).toBe(false);
    }

    const tooLong = leadSubmissionSchema.safeParse({
      ...valid,
      telegram_contact: `@${"a".repeat(256)}`,
    });
    expect(tooLong.success).toBe(false);
    if (!tooLong.success) {
      expect(tooLong.error.issues[0]?.message).toBe("Слишком длинный Telegram");
    }

    const invalid = leadSubmissionSchema.safeParse({
      ...valid,
      telegram_contact: "ivan petrov",
    });
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(invalid.error.issues[0]?.message).toBe(TELEGRAM_CONTACT_ERROR);
    }
  });

  it("проверяет даты заявки", () => {
    expect(validateLeadDates("2027-01-05", "2027-02-04", "2026-12-24")).toEqual(
      { ok: true },
    );
    expect(validateLeadDates(undefined, undefined)).toEqual({ ok: true });
    expect(
      validateLeadDates("2026-12-20", "2027-02-04", "2026-12-24"),
    ).toMatchObject({ ok: false, code: "past_check_in" });
    expect(
      validateLeadDates("2027-01-05", "2027-01-05", "2026-12-24"),
    ).toMatchObject({ ok: false, code: "invalid_dates" });
    expect(
      validateLeadDates("2027-01-05", undefined, "2026-12-24"),
    ).toMatchObject({ ok: false, code: "invalid_dates" });
  });

  it("payload к backend соответствует контракту", () => {
    const parsed = webRequestPayloadSchema.safeParse({
      name: "Иван",
      phone: "+79990000000",
      unit_id: 123,
      submission_key: "a".repeat(32),
      manager_ids: [111, 222],
      check_in: "2027-01-05",
      check_out: "2027-02-04",
      filters: { subdistrict_ids: [5], sort: "price_asc" },
      telegram_contact: "@ivan_phuket",
    });
    expect(parsed.success).toBe(true);
    expect(
      webRequestPayloadSchema.safeParse({
        name: "Иван",
        phone: "+79990000000",
        unit_id: 123,
        submission_key: "a".repeat(32),
        manager_ids: [111, 222],
        telegram_contact: "ivan petrov",
      }).success,
    ).toBe(false);
  });
});

describe("analytics validation & cookies", () => {
  it("allowlist события: лишние поля (ПДн) отклоняются", () => {
    expect(
      eventSubmissionSchema.safeParse({
        event: {
          event_id: "a".repeat(32),
          event_type: "search",
          page_path: "/catalog",
          result_count: 10,
          search_mode: "manual",
          filters: { subdistrict_ids: [5], sort: "price_asc" },
        },
      }).success,
    ).toBe(true);
    expect(
      eventSubmissionSchema.safeParse({
        event: {
          event_id: "a".repeat(32),
          event_type: "search",
          name: "Иван",
          phone: "+79990000000",
        },
      }).success,
    ).toBe(false);
    expect(
      eventSubmissionSchema.safeParse({
        event: {
          event_id: "short",
          event_type: "search",
        },
      }).success,
    ).toBe(false);
    expect(
      eventSubmissionSchema.safeParse({
        event: {
          event_id: "a".repeat(32),
          event_type: "evil_event",
        },
      }).success,
    ).toBe(false);
  });

  it("валидирует новые поля веб-аналитики (ИИ-разбор, состояние каталога, ui_click)", () => {
    const baseSearch = {
      event_id: "a".repeat(32),
      event_type: "search",
      search_mode: "manual",
      filters: { subdistrict_ids: [5], sort: "price_asc" },
      check_in: "2027-01-05",
      check_out: "2027-02-04",
      fallback: "patong",
      page: 2,
      page_size: 20,
    };
    expect(eventSubmissionSchema.safeParse({ event: baseSearch }).success).toBe(
      true,
    );
    expect(
      eventSubmissionSchema.safeParse({
        event: { ...baseSearch, check_out: "2027-01-04" },
      }).success,
    ).toBe(false);
    expect(
      eventSubmissionSchema.safeParse({
        event: { ...baseSearch, ai_applied: ["price_max"] },
      }).success,
    ).toBe(false);

    const aiEvent = {
      event_id: "b".repeat(32),
      event_type: "ai_search",
      ai_outcome: "partial",
      filters: { price_max: 200000 },
      check_in: "2027-01-05",
      check_out: "2027-02-04",
      fallback: "patong",
      page: 1,
      page_size: 20,
      ai_recognized: {
        property_types: ["apartment", "condo"],
        bedrooms: [1],
        areas_primary: ["kata"],
        areas_fallback: ["patong"],
        excluded_areas: ["patong"],
        price_max: 200000,
        currency: "RUB",
        check_in: "2027-01-05",
        check_out: "2027-02-04",
      },
      ai_applied: ["subdistrict_ids", "price_max"],
      ai_unsupported_conditions: ["вид на море"],
      ai_notice_codes: ["dates_past"],
    };
    expect(eventSubmissionSchema.safeParse({ event: aiEvent }).success).toBe(
      true,
    );
    expect(
      eventSubmissionSchema.safeParse({
        event: { ...aiEvent, ai_error_code: "network" },
      }).success,
    ).toBe(false);
    expect(
      eventSubmissionSchema.safeParse({
        event: { ...aiEvent, ai_outcome: "failed", ai_applied: ["price_max"] },
      }).success,
    ).toBe(false);
    expect(
      eventSubmissionSchema.safeParse({
        event: { ...aiEvent, ai_outcome: "failed", ai_applied: [] },
      }).success,
    ).toBe(true);
    expect(
      eventSubmissionSchema.safeParse({
        event: { ...aiEvent, ai_recognized: { unknown: true } },
      }).success,
    ).toBe(false);
    expect(
      eventSubmissionSchema.safeParse({
        event: { ...aiEvent, ui_element: "listing_card" },
      }).success,
    ).toBe(false);

    expect(
      eventSubmissionSchema.safeParse({
        event: {
          event_id: "c".repeat(32),
          event_type: "ui_click",
          ui_element: "messenger_telegram",
          unit_id: 1001,
          ui_detail: "sort=price_desc",
        },
      }).success,
    ).toBe(true);
    expect(
      eventSubmissionSchema.safeParse({
        event: {
          event_id: "c".repeat(32),
          event_type: "ui_click",
          ui_detail: "sort=price_desc",
        },
      }).success,
    ).toBe(false);
    expect(
      eventSubmissionSchema.safeParse({
        event: {
          event_id: "c".repeat(32),
          event_type: "ui_click",
          ui_element: "listing_card",
          filters: { price_max: 1 },
        },
      }).success,
    ).toBe(false);
    expect(
      eventSubmissionSchema.safeParse({
        event: {
          event_id: "c".repeat(32),
          event_type: "ui_click",
          ui_element: "listing_card",
          ui_detail: "плохой detail",
        },
      }).success,
    ).toBe(false);
    expect(
      eventSubmissionSchema.safeParse({
        event: {
          event_id: "d".repeat(32),
          event_type: "listing_open",
          unit_id: 1,
          page: 1,
        },
      }).success,
    ).toBe(false);
    expect(
      eventSubmissionSchema.safeParse({
        event: {
          event_id: "e".repeat(32),
          event_type: "request_submitted",
          request_id: 1,
          ai_notice_codes: ["dates_past"],
        },
      }).success,
    ).toBe(false);
  });

  it("first-touch атрибуция сохраняется и читается из cookie", () => {
    const attr = buildFirstTouchAttribution(
      "/catalog",
      new URLSearchParams({ utm_source: "google", yclid: "y123" }),
      "https://example.com/",
    );
    expect(attr).toEqual({
      landing_path: "/catalog",
      referrer: "https://example.com/",
      utm_source: "google",
      yclid: "y123",
    });
    const serialized = serializeAttribution(attr);
    expect(parseAttributionCookie(serialized)).toEqual(attr);
    expect(parseAttributionCookie("not-json")).toBeNull();
    expect(
      parseAttributionCookie(serializeAttribution({ landing_path: "/x" })),
    ).toEqual({ landing_path: "/x" });
  });
});
