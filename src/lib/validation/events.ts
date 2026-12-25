import { z } from "zod";

import { isValidDateString } from "@/lib/dates";
import { PROPERTY_TYPES } from "@/lib/locations";
import { searchFiltersSchema, SORT_VALUES } from "@/lib/search-params";
import { TELEGRAM_CONTACT_RE } from "@/lib/validation/lead";

export const EVENT_TYPES = [
  "search",
  "ai_search",
  "listing_open",
  "contact_manager",
  "request_submitted",
  "ui_click",
] as const;

export const SEARCH_MODES = ["manual", "ai", "deeplink"] as const;
export const AI_OUTCOMES = ["applied", "partial", "failed"] as const;
export const AI_APPLIED_FIELDS = [
  "subdistrict_ids",
  "property_types",
  "bedroom_counts",
  "price_min",
  "price_max",
  "check_in",
  "check_out",
  "fallback",
] as const;
export const AI_NOTICE_CODES = [
  "budget_non_rub",
  "price_min_gt_max",
  "dates_unrecognized",
  "dates_only_check_in",
  "dates_only_check_out",
  "dates_past",
  "dates_order",
  "excluded_all_areas",
  "no_conditions",
] as const;
export const AI_ERROR_CODES = [
  "invalid_request",
  "rate_limited",
  "ai_invalid_response",
  "ai_unavailable",
  "forbidden",
  "network",
] as const;
export const UI_ELEMENTS = [
  "listing_card",
  "listing_back",
  "messenger_telegram",
  "messenger_max",
  "filter_open",
  "filter_apply",
  "filter_reset",
  "chip_remove",
  "sort_change",
  "pagination",
  "carousel_next",
  "carousel_prev",
  "header_logo",
  "header_catalog",
] as const;

export type AiAppliedField = (typeof AI_APPLIED_FIELDS)[number];
export type AiNoticeCode = (typeof AI_NOTICE_CODES)[number];
export type AiErrorCode = (typeof AI_ERROR_CODES)[number];
export type UIElement = (typeof UI_ELEMENTS)[number];

export const HEX32_RE = /^[a-f0-9]{32}$/;

const pagePathSchema = z
  .string()
  .max(512)
  .refine(
    (value) => value.startsWith("/") && !/[?#]/.test(value),
    "page_path without query",
  );

const eventDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isValidDateString);

const areaSlugSchema = z.string().regex(/^[a-z0-9-]{1,64}$/);
const unique = <T>(values: T[]) => new Set(values).size === values.length;

const aiRecognizedSchema = z
  .object({
    property_types: z
      .array(z.enum(PROPERTY_TYPES as unknown as [string, ...string[]]))
      .max(20)
      .refine(unique)
      .optional(),
    bedrooms: z
      .array(z.number().int().min(0).max(20))
      .max(20)
      .refine(unique)
      .optional(),
    areas_primary: z.array(areaSlugSchema).max(20).refine(unique).optional(),
    areas_fallback: z
      .array(z.literal("patong"))
      .max(20)
      .refine(unique)
      .optional(),
    excluded_areas: z.array(areaSlugSchema).max(20).refine(unique).optional(),
    price_min: z.number().int().min(1).max(1_000_000_000_000).optional(),
    price_max: z.number().int().min(1).max(1_000_000_000_000).optional(),
    currency: z
      .string()
      .regex(/^[A-Z]{3,8}$/)
      .optional(),
    check_in: eventDateSchema.optional(),
    check_out: eventDateSchema.optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if ((value.check_in === undefined) !== (value.check_out === undefined)) {
      ctx.addIssue({
        code: "custom",
        path: ["check_in"],
        message: "check_in и check_out задаются только парой",
      });
    } else if (
      value.check_in !== undefined &&
      value.check_out !== undefined &&
      value.check_out <= value.check_in
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["check_out"],
        message: "check_out должен быть позже check_in",
      });
    }
    if (
      value.price_min !== undefined &&
      value.price_max !== undefined &&
      value.price_min > value.price_max
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["price_min"],
        message: "price_min не может быть больше price_max",
      });
    }
  });

const aiNoticeCodesSchema = z
  .array(z.enum(AI_NOTICE_CODES))
  .max(10)
  .refine(unique);
const aiAppliedFieldsSchema = z
  .array(z.enum(AI_APPLIED_FIELDS))
  .max(10)
  .refine(unique);

const eventInnerObjectSchema = z
  .object({
    event_id: z.string().regex(HEX32_RE),
    event_type: z.enum(EVENT_TYPES),
    page_path: pagePathSchema.optional(),
    unit_id: z.number().int().positive().optional(),
    request_id: z.number().int().positive().optional(),
    result_count: z.number().int().min(0).optional(),
    search_mode: z.enum(SEARCH_MODES).optional(),
    ai_outcome: z.enum(AI_OUTCOMES).optional(),
    filters: searchFiltersSchema.optional(),
    check_in: eventDateSchema.optional(),
    check_out: eventDateSchema.optional(),
    fallback: z.literal("patong").optional(),
    page: z.number().int().min(1).max(1_000_000).optional(),
    page_size: z.number().int().min(1).max(100).optional(),
    ai_recognized: aiRecognizedSchema.optional(),
    ai_applied: aiAppliedFieldsSchema.optional(),
    ai_unsupported_conditions: z
      .array(
        z
          .string()
          .min(1)
          .max(200)
          .refine(
            (value) =>
              value === value.trim() &&
              !/[\u0000-\u001f\u007f-\u009f]/.test(value),
          ),
      )
      .max(10)
      .refine(unique)
      .optional(),
    ai_notice_codes: aiNoticeCodesSchema.optional(),
    ai_error_code: z.enum(AI_ERROR_CODES).optional(),
    ui_element: z.enum(UI_ELEMENTS).optional(),
    ui_detail: z
      .string()
      .regex(/^[A-Za-z0-9_.:=,-]{1,64}$/)
      .optional(),
  })
  .strict();

function hasCatalogState(
  event: z.infer<typeof eventInnerObjectSchema>,
): boolean {
  return (
    event.check_in !== undefined ||
    event.check_out !== undefined ||
    event.fallback !== undefined ||
    event.page !== undefined ||
    event.page_size !== undefined
  );
}

function hasAiFields(event: z.infer<typeof eventInnerObjectSchema>): boolean {
  return (
    event.ai_recognized !== undefined ||
    event.ai_applied !== undefined ||
    event.ai_unsupported_conditions !== undefined ||
    event.ai_notice_codes !== undefined ||
    event.ai_error_code !== undefined
  );
}

function hasUiFields(event: z.infer<typeof eventInnerObjectSchema>): boolean {
  return event.ui_element !== undefined || event.ui_detail !== undefined;
}

function validateEventDates(
  event: z.infer<typeof eventInnerObjectSchema>,
  ctx: z.RefinementCtx,
): void {
  if ((event.check_in === undefined) !== (event.check_out === undefined)) {
    ctx.addIssue({
      code: "custom",
      path: ["check_in"],
      message: "Укажите обе даты check_in и check_out",
    });
    return;
  }
  if (
    event.check_in !== undefined &&
    event.check_out !== undefined &&
    event.check_out <= event.check_in
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["check_out"],
      message: "check_out должен быть позже check_in",
    });
  }
}

export const eventInnerSchema = eventInnerObjectSchema.superRefine(
  (event, ctx) => {
    const forbid = (
      condition: boolean,
      message: string,
      path: (string | number)[] = [],
    ) => {
      if (condition) ctx.addIssue({ code: "custom", path, message });
    };

    switch (event.event_type) {
      case "search":
        forbid(
          event.search_mode === undefined,
          "Для search нужен search_mode",
          ["search_mode"],
        );
        forbid(
          event.ai_outcome !== undefined ||
            event.unit_id !== undefined ||
            event.request_id !== undefined ||
            hasAiFields(event) ||
            hasUiFields(event),
          "Недопустимые поля события search",
        );
        validateEventDates(event, ctx);
        break;
      case "ai_search":
        forbid(
          event.ai_outcome === undefined,
          "Для ai_search нужен ai_outcome",
          ["ai_outcome"],
        );
        forbid(
          event.search_mode !== undefined ||
            event.unit_id !== undefined ||
            event.request_id !== undefined ||
            event.result_count !== undefined ||
            hasUiFields(event),
          "Недопустимые поля события ai_search",
        );
        validateEventDates(event, ctx);
        forbid(
          event.ai_outcome === "failed" && (event.ai_applied?.length ?? 0) > 0,
          "При ai_outcome=failed поле ai_applied должно быть пустым",
          ["ai_applied"],
        );
        forbid(
          event.ai_error_code !== undefined && event.ai_outcome !== "failed",
          "ai_error_code разрешён только при ai_outcome=failed",
          ["ai_error_code"],
        );
        break;
      case "listing_open":
      case "contact_manager":
        forbid(
          event.unit_id === undefined,
          "Для события карточки нужен unit_id",
          ["unit_id"],
        );
        forbid(
          event.search_mode !== undefined ||
            event.ai_outcome !== undefined ||
            event.request_id !== undefined ||
            event.result_count !== undefined ||
            event.filters !== undefined ||
            hasCatalogState(event) ||
            hasAiFields(event) ||
            hasUiFields(event),
          "Недопустимые поля события карточки",
        );
        break;
      case "request_submitted":
        forbid(
          event.request_id === undefined,
          "Для request_submitted нужен request_id",
          ["request_id"],
        );
        forbid(
          event.search_mode !== undefined ||
            event.ai_outcome !== undefined ||
            event.result_count !== undefined ||
            event.filters !== undefined ||
            hasCatalogState(event) ||
            hasAiFields(event) ||
            hasUiFields(event),
          "Недопустимые поля события заявки",
        );
        break;
      case "ui_click":
        forbid(
          event.ui_element === undefined,
          "Для ui_click нужен ui_element",
          ["ui_element"],
        );
        forbid(
          event.request_id !== undefined ||
            event.result_count !== undefined ||
            event.search_mode !== undefined ||
            event.ai_outcome !== undefined ||
            event.filters !== undefined ||
            hasCatalogState(event) ||
            hasAiFields(event),
          "Недопустимые поля события ui_click",
        );
        break;
    }
  },
);

export const eventSubmissionSchema = z
  .object({
    event: eventInnerSchema,
  })
  .strict();

export type EventInner = z.infer<typeof eventInnerSchema>;
export type EventSubmission = z.infer<typeof eventSubmissionSchema>;
export type AiRecognizedEvent = NonNullable<EventInner["ai_recognized"]>;

export const attributionSchema = z
  .object({
    landing_path: pagePathSchema,
    referrer: z.string().max(1024).optional(),
    utm_source: z.string().max(256).optional(),
    utm_medium: z.string().max(256).optional(),
    utm_campaign: z.string().max(256).optional(),
    utm_term: z.string().max(256).optional(),
    utm_content: z.string().max(256).optional(),
    yclid: z.string().max(256).optional(),
  })
  .strict();

export type SessionAttribution = z.infer<typeof attributionSchema>;

/** Полная нагрузка POST /api/v1/web/events (для backend). */
export const webEventPayloadSchema = z.object({
  session_key: z.string().regex(HEX32_RE),
  session: attributionSchema,
  event: eventInnerSchema,
});

export type WebEventPayload = z.infer<typeof webEventPayloadSchema>;

/** Полная нагрузка POST /api/v1/web/requests (для backend). */
export const webRequestPayloadSchema = z
  .object({
    name: z.string().min(1).max(256),
    phone: z.string().regex(/^\+?[0-9]{5,20}$/),
    unit_id: z.number().int().positive(),
    submission_key: z.string().regex(HEX32_RE),
    manager_ids: z.array(z.number().int().positive()).min(1),
    check_in: z.string().optional(),
    check_out: z.string().optional(),
    filters: searchFiltersSchema.optional(),
    telegram_contact: z.string().max(256).regex(TELEGRAM_CONTACT_RE).optional(),
  })
  .strict();

export const requestReceiptSchema = z
  .object({
    id: z.number().int().positive(),
    listing_title: z.string().nullable(),
    monthly_price: z.number().int().nullable(),
    address: z.string().nullable(),
  })
  .strict();

export type RequestReceipt = z.infer<typeof requestReceiptSchema>;

export function parseSort(
  value: unknown,
): (typeof SORT_VALUES)[number] | undefined {
  return SORT_VALUES.includes(value as (typeof SORT_VALUES)[number])
    ? (value as (typeof SORT_VALUES)[number])
    : undefined;
}
