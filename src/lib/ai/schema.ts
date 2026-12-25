import { z } from "zod";

import { isValidDateString } from "@/lib/dates";
import {
  AREA_SLUGS,
  PROPERTY_TYPES,
  resolveAreaSlug,
  type AreaSlug,
  type PropertyType,
} from "@/lib/locations";
import type { AiNoticeCode } from "@/lib/validation/events";

/**
 * JSON Schema для response_format DeepSeek. Поля опциональны: отсутствие поля —
 * «не упоминалось», null/[] — явно снять ограничение.
 */
export const AI_RESPONSE_JSON_SCHEMA = {
  name: "thainest_search_filters",
  strict: false,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      property_types: {
        type: ["array", "null"],
        items: { type: "string", enum: [...PROPERTY_TYPES] },
        description:
          "Property types. Omit if not mentioned; null or [] means any/clear.",
      },
      bedrooms: {
        type: ["array", "null"],
        items: { type: "integer", minimum: 0, maximum: 20 },
        description:
          "Bedroom counts (0 = studio), 0..20. Omit if not mentioned; null or [] means any/clear.",
      },
      areas_primary: {
        type: ["array", "null"],
        items: { type: "string", enum: [...AREA_SLUGS] },
        description:
          "Primary area slugs. Omit if not mentioned; null or [] means any/clear.",
      },
      areas_fallback: {
        type: ["array", "null"],
        items: { type: "string", enum: [...AREA_SLUGS] },
        description:
          'Fallback area slugs ("in worst case", usually ["patong"]). Omit if not mentioned; null or [] means clear.',
      },
      excluded_areas: {
        type: ["array", "null"],
        items: { type: "string", enum: [...AREA_SLUGS] },
        description:
          "Area slugs explicitly excluded by the user (not needed, except, without). Never add them to primary/fallback. Omit if no exclusion.",
      },
      price_min: {
        type: ["integer", "null"],
        minimum: 1,
        description:
          "Min monthly rent in RUB. Omit if not mentioned; null clears.",
      },
      price_max: {
        type: ["integer", "null"],
        minimum: 1,
        description:
          "Max monthly rent in RUB. Omit if not mentioned; null clears.",
      },
      currency: {
        type: ["string", "null"],
        maxLength: 8,
        description:
          "Budget currency ISO code (RUB, USD, EUR, THB...). Omit if no budget; never convert, omit prices for non-RUB.",
      },
      check_in: {
        type: ["string", "null"],
        description:
          "Check-in date YYYY-MM-DD as written (even past/invalid; server rejects). Omit if not mentioned; null clears dates.",
      },
      check_out: {
        type: ["string", "null"],
        description:
          "Check-out date YYYY-MM-DD as written (even past/invalid; server rejects). Omit if not mentioned; null clears dates.",
      },
      unsupported_conditions: {
        type: "array",
        items: { type: "string", maxLength: 200 },
        maxItems: 10,
        description:
          "Conditions not filterable by catalog (pool, sea view...). Never include guests, pets, stay length, bedrooms, non-RUB budget, or exclusions already in excluded_areas.",
      },
    },
  },
} as const;

/** Мягкая схема: лишние поля и мусор отбрасываются при нормализации. */
const rawModelResponseSchema = z
  .object({
    property_types: z.unknown().optional(),
    bedrooms: z.unknown().optional(),
    areas_primary: z.unknown().optional(),
    areas_fallback: z.unknown().optional(),
    excluded_areas: z.unknown().optional(),
    price_min: z.unknown().optional(),
    price_max: z.unknown().optional(),
    currency: z.unknown().optional(),
    check_in: z.unknown().optional(),
    check_out: z.unknown().optional(),
    unsupported_conditions: z.unknown().optional(),
  })
  .passthrough();

export interface NormalizedAiSearch {
  /** undefined — не упоминалось; null — очистить; массив — установить. */
  propertyTypes?: PropertyType[] | null;
  bedrooms?: number[] | null;
  areasPrimary?: AreaSlug[] | null;
  areasFallback?: AreaSlug[] | null;
  excludedAreas?: AreaSlug[] | null;
  priceMin?: number | null;
  priceMax?: number | null;
  currency?: string | null;
  checkIn?: string | null;
  checkOut?: string | null;
  unsupportedConditions: string[];
  notices: string[];
  noticeCodes: AiNoticeCode[];
  /** Было ли хоть одно распознанное поле (включая unsupported_conditions). */
  touched: boolean;
}

/** Нормализованный разбор для аналитики (контракт ai_recognized). */
export interface AiRecognizedPayload {
  property_types?: PropertyType[];
  bedrooms?: number[];
  areas_primary?: AreaSlug[];
  areas_fallback?: "patong"[];
  excluded_areas?: AreaSlug[];
  price_min?: number;
  price_max?: number;
  currency?: string;
  check_in?: string;
  check_out?: string;
}

const EVENT_CURRENCY_RE = /^[A-Z]{3,8}$/;

export function buildAiRecognized(
  normalized: NormalizedAiSearch,
): AiRecognizedPayload | undefined {
  const result: AiRecognizedPayload = {};
  if (
    Array.isArray(normalized.propertyTypes) &&
    normalized.propertyTypes.length > 0
  ) {
    result.property_types = [...normalized.propertyTypes];
  }
  if (Array.isArray(normalized.bedrooms) && normalized.bedrooms.length > 0) {
    result.bedrooms = [...normalized.bedrooms];
  }
  if (
    Array.isArray(normalized.areasPrimary) &&
    normalized.areasPrimary.length > 0
  ) {
    result.areas_primary = [...normalized.areasPrimary];
  }
  if (
    Array.isArray(normalized.areasFallback) &&
    normalized.areasFallback.includes("patong")
  ) {
    result.areas_fallback = ["patong"];
  }
  if (
    Array.isArray(normalized.excludedAreas) &&
    normalized.excludedAreas.length > 0
  ) {
    result.excluded_areas = [...normalized.excludedAreas];
  }
  if (typeof normalized.priceMin === "number") {
    result.price_min = normalized.priceMin;
  }
  if (typeof normalized.priceMax === "number") {
    result.price_max = normalized.priceMax;
  }
  if (
    typeof normalized.currency === "string" &&
    EVENT_CURRENCY_RE.test(normalized.currency)
  ) {
    result.currency = normalized.currency;
  }
  if (
    typeof normalized.checkIn === "string" &&
    typeof normalized.checkOut === "string"
  ) {
    result.check_in = normalized.checkIn;
    result.check_out = normalized.checkOut;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function pushNotice(
  notices: string[],
  noticeCodes: AiNoticeCode[],
  code: AiNoticeCode,
  message: string,
): void {
  notices.push(message);
  if (!noticeCodes.includes(code)) noticeCodes.push(code);
}

const DATE_STRING_RE = /^\d{4}-\d{2}-\d{2}$/;

function normalizeStringArray(
  value: unknown,
  allowed: readonly string[],
  transform?: (value: string) => string | null,
): string[] | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (!Array.isArray(value)) return undefined;
  if (value.length === 0) return [];
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const normalized = transform ? transform(item) : item.trim().toLowerCase();
    if (!normalized) continue;
    if (!allowed.includes(normalized)) continue;
    if (!result.includes(normalized)) result.push(normalized);
  }
  if (result.length === 0) return undefined;
  return result;
}

function normalizeAreaArray(value: unknown): AreaSlug[] | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (!Array.isArray(value)) return undefined;
  if (value.length === 0) return [];
  const result: AreaSlug[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const slug = resolveAreaSlug(item);
    if (!slug) continue;
    if (!result.includes(slug)) result.push(slug);
  }
  if (result.length === 0) return undefined;
  return result;
}

function normalizeBedrooms(value: unknown): number[] | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (!Array.isArray(value)) return undefined;
  if (value.length === 0) return [];
  const result: number[] = [];
  for (const item of value) {
    let num: number | null = null;
    if (typeof item === "number") {
      num = item;
    } else if (typeof item === "string" && /^\d{1,2}$/.test(item.trim())) {
      num = Number(item.trim());
    }
    if (num === null || !Number.isInteger(num) || num < 0 || num > 20) {
      continue;
    }
    if (!result.includes(num)) result.push(num);
  }
  if (result.length === 0) return undefined;
  return result;
}

function normalizePrice(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  let num: number;
  if (typeof value === "number") {
    num = value;
  } else if (typeof value === "string" && /^\d{1,12}$/.test(value.trim())) {
    num = Number(value.trim());
  } else {
    return undefined;
  }
  if (!Number.isSafeInteger(num) || num <= 0) return undefined;
  return num;
}

function normalizeConditionStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const cleaned = item
      .replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
      .trim()
      .replace(/\s+/g, " ");
    if (!cleaned) continue;
    const trimmed = Array.from(cleaned).slice(0, 200).join("").trim();
    if (!trimmed) continue;
    if (!result.includes(trimmed)) result.push(trimmed);
    if (result.length >= 10) break;
  }
  return result;
}

export class AiResponseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiResponseError";
  }
}

export interface NormalizeAiOptions {
  /** Сегодняшняя дата Пхукета YYYY-MM-DD для отбрасывания дат в прошлом. */
  today: string;
}

/**
 * Валидирует и нормализует ответ модели. Неизвестные поля/слаги
 * отбрасываются, ПДн/текст фразы не участвуют.
 */
export function normalizeAiResponse(
  raw: unknown,
  options: NormalizeAiOptions,
): NormalizedAiSearch {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new AiResponseError("AI response is not an object");
  }
  const parsed = rawModelResponseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AiResponseError("AI response failed schema");
  }
  const data = parsed.data as Record<string, unknown>;
  const notices: string[] = [];
  const noticeCodes: AiNoticeCode[] = [];

  const propertyTypes = normalizeStringArray(
    data.property_types,
    PROPERTY_TYPES,
  ) as PropertyType[] | null | undefined;

  const bedrooms = normalizeBedrooms(data.bedrooms);

  const areasPrimary = normalizeAreaArray(data.areas_primary);

  let areasFallback = normalizeAreaArray(data.areas_fallback);
  if (Array.isArray(areasFallback)) {
    const patongOnly = areasFallback.filter((slug) => slug === "patong");
    areasFallback = patongOnly.length > 0 ? patongOnly : [];
  }

  const excludedAreas = normalizeAreaArray(data.excluded_areas);

  const currency =
    typeof data.currency === "string"
      ? data.currency.trim().toUpperCase()
      : data.currency === null
        ? null
        : undefined;
  const hasNonRubCurrency =
    typeof currency === "string" && currency.length > 0 && currency !== "RUB";

  let priceMin = normalizePrice(data.price_min);
  let priceMax = normalizePrice(data.price_max);
  if (hasNonRubCurrency) {
    priceMin = undefined;
    priceMax = undefined;
    pushNotice(
      notices,
      noticeCodes,
      "budget_non_rub",
      "Бюджет указан не в рублях — цена не применена.",
    );
  }
  if (
    typeof priceMin === "number" &&
    typeof priceMax === "number" &&
    priceMin > priceMax
  ) {
    priceMin = undefined;
    pushNotice(
      notices,
      noticeCodes,
      "price_min_gt_max",
      "Минимальная цена выше максимальной — применён только максимум.",
    );
  }

  let checkIn: string | null | undefined;
  let checkOut: string | null | undefined;
  const datesProvided =
    data.check_in !== undefined || data.check_out !== undefined;
  if (datesProvided) {
    const rawIn = data.check_in;
    const rawOut = data.check_out;
    const isClear =
      rawIn === null ||
      rawOut === null ||
      (rawIn === undefined && rawOut === null) ||
      (rawIn === null && rawOut === undefined);
    if (isClear) {
      checkIn = null;
      checkOut = null;
    } else {
      const inStr = typeof rawIn === "string" ? rawIn.trim() : "";
      const outStr = typeof rawOut === "string" ? rawOut.trim() : "";
      if (!inStr && !outStr) {
        pushNotice(
          notices,
          noticeCodes,
          "dates_unrecognized",
          "Даты из запроса не распознаны и не применены.",
        );
        checkIn = undefined;
        checkOut = undefined;
      } else if (!outStr) {
        pushNotice(
          notices,
          noticeCodes,
          "dates_only_check_in",
          "Указан только заезд — нужны обе даты, даты не применены.",
        );
        checkIn = undefined;
        checkOut = undefined;
      } else if (!inStr) {
        pushNotice(
          notices,
          noticeCodes,
          "dates_only_check_out",
          "Указан только выезд — нужны обе даты, даты не применены.",
        );
        checkIn = undefined;
        checkOut = undefined;
      } else if (
        !DATE_STRING_RE.test(inStr) ||
        !DATE_STRING_RE.test(outStr) ||
        !isValidDateString(inStr) ||
        !isValidDateString(outStr)
      ) {
        pushNotice(
          notices,
          noticeCodes,
          "dates_unrecognized",
          "Даты из запроса не распознаны и не применены.",
        );
        checkIn = undefined;
        checkOut = undefined;
      } else if (inStr < options.today) {
        pushNotice(
          notices,
          noticeCodes,
          "dates_past",
          "Даты в прошлом не применены.",
        );
        checkIn = undefined;
        checkOut = undefined;
      } else if (outStr <= inStr) {
        pushNotice(
          notices,
          noticeCodes,
          "dates_order",
          "Даты не применены: выезд должен быть позже заезда.",
        );
        checkIn = undefined;
        checkOut = undefined;
      } else {
        checkIn = inStr;
        checkOut = outStr;
      }
    }
  }

  const unsupportedConditions = normalizeConditionStrings(
    data.unsupported_conditions,
  );

  const touched =
    propertyTypes !== undefined ||
    bedrooms !== undefined ||
    areasPrimary !== undefined ||
    areasFallback !== undefined ||
    excludedAreas !== undefined ||
    priceMin !== undefined ||
    priceMax !== undefined ||
    checkIn !== undefined ||
    checkOut !== undefined ||
    unsupportedConditions.length > 0 ||
    hasNonRubCurrency;

  return {
    propertyTypes,
    bedrooms,
    areasPrimary,
    areasFallback,
    excludedAreas,
    priceMin,
    priceMax,
    currency,
    checkIn,
    checkOut,
    unsupportedConditions,
    notices,
    noticeCodes,
    touched,
  };
}

/** Итоговый JSON-ответ BFF AI-поиска (в тестах и клиенте). */
export type AiSearchOutcome = "applied" | "partial" | "failed";
