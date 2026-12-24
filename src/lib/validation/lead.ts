import { z } from "zod";

import { isValidDateString, phuketToday } from "@/lib/dates";
import { searchFiltersSchema } from "@/lib/search-params";

export const PHONE_RE = /^\+?[0-9]{5,20}$/;

/** Убирает пробелы, скобки и дефисы; сохраняет возможный ведущий «+». */
export function normalizePhone(input: string): string {
  const trimmed = input.trim();
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/[\s()\-]/g, "").replace(/^\+/, "");
  return `${hasPlus ? "+" : ""}${digits}`;
}

export function isValidPhone(input: string): boolean {
  return PHONE_RE.test(normalizePhone(input));
}

export const TELEGRAM_CONTACT_RE =
  /^(?:@?[A-Za-z0-9_]{5,32}|(?:https?:\/\/)?(?:t\.me|telegram\.me)\/[A-Za-z0-9_+\-/]+)$/i;
export const TELEGRAM_CONTACT_MAX_LENGTH = 256;
export const TELEGRAM_CONTACT_ERROR =
  "Укажите Telegram в формате @username или ссылку t.me/...";

export const telegramContactSchema = z
  .string()
  .trim()
  .max(TELEGRAM_CONTACT_MAX_LENGTH, "Слишком длинный Telegram")
  .transform((value) => (value === "" ? undefined : value))
  .refine(
    (value) => value === undefined || TELEGRAM_CONTACT_RE.test(value),
    TELEGRAM_CONTACT_ERROR,
  );

export const phoneSchema = z
  .string()
  .max(64, "Слишком длинный номер")
  .transform((value) => normalizePhone(value))
  .refine(
    (value) => PHONE_RE.test(value),
    "Укажите телефон в формате +7 999 000-00-00",
  );

export const leadFormSchema = z.object({
  name: z.string().trim().min(1, "Укажите имя").max(256, "Имя слишком длинное"),
  phone: phoneSchema,
  telegram_contact: telegramContactSchema.optional(),
  website: z.string().max(256).optional(),
});

export type LeadFormValues = z.input<typeof leadFormSchema>;
export type LeadFormParsed = z.output<typeof leadFormSchema>;

const optionalDate = z
  .string()
  .refine(isValidDateString, "Некорректная дата")
  .optional();

/** Схема тела BFF POST /api/leads (strict: manager_ids из тела запрещены). */
export const leadSubmissionSchema = z
  .object({
    name: z.string().trim().min(1).max(256),
    phone: phoneSchema,
    telegram_contact: telegramContactSchema.optional(),
    unit_id: z.number().int().positive(),
    submission_key: z.string().regex(/^[a-f0-9]{32}$/),
    check_in: optionalDate,
    check_out: optionalDate,
    filters: searchFiltersSchema.optional(),
    website: z.string().max(256).optional(),
  })
  .strict();

export type LeadSubmission = z.infer<typeof leadSubmissionSchema>;

export interface LeadValidationResult {
  ok: boolean;
  error?: string;
  status?: number;
  code?: string;
}

/** Проверяет пару дат в заявке (обе или ни одной, выезд позже, не в прошлом). */
export function validateLeadDates(
  checkIn: string | undefined,
  checkOut: string | undefined,
  today: string = phuketToday(),
): LeadValidationResult {
  if (!checkIn && !checkOut) return { ok: true };
  if (!checkIn || !checkOut) {
    return {
      ok: false,
      status: 400,
      code: "invalid_dates",
      error: "Укажите обе даты: заезд и выезд.",
    };
  }
  if (!isValidDateString(checkIn) || !isValidDateString(checkOut)) {
    return {
      ok: false,
      status: 400,
      code: "invalid_dates",
      error: "Проверьте формат дат.",
    };
  }
  if (checkIn < today) {
    return {
      ok: false,
      status: 400,
      code: "past_check_in",
      error: "Дата заезда уже прошла — укажите будущие даты.",
    };
  }
  if (checkOut <= checkIn) {
    return {
      ok: false,
      status: 400,
      code: "invalid_dates",
      error: "Дата выезда должна быть позже даты заезда.",
    };
  }
  return { ok: true };
}

export function isEmptyFiltersPayload(
  filters: z.infer<typeof searchFiltersSchema> | undefined,
): boolean {
  if (!filters) return true;
  return Object.values(filters).every(
    (value) =>
      value === undefined || (Array.isArray(value) && value.length === 0),
  );
}
