import { z } from "zod";

import { searchFiltersSchema, SORT_VALUES } from "@/lib/search-params";
import { TELEGRAM_CONTACT_RE } from "@/lib/validation/lead";

export const EVENT_TYPES = [
  "search",
  "ai_search",
  "listing_open",
  "contact_manager",
  "request_submitted",
] as const;

export const SEARCH_MODES = ["manual", "ai", "deeplink"] as const;
export const AI_OUTCOMES = ["applied", "partial", "failed"] as const;

export const HEX32_RE = /^[a-f0-9]{32}$/;

const pagePathSchema = z
  .string()
  .max(512)
  .refine(
    (value) => value.startsWith("/") && !/[?#]/.test(value),
    "page_path without query",
  );

export const eventInnerSchema = z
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
  })
  .strict();

export const eventSubmissionSchema = z
  .object({
    event: eventInnerSchema,
  })
  .strict();

export type EventInner = z.infer<typeof eventInnerSchema>;
export type EventSubmission = z.infer<typeof eventSubmissionSchema>;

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
