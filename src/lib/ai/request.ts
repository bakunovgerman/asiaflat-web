import { z } from "zod";

import {
  normalizeCatalogFilters,
  type CatalogFilters,
} from "@/lib/search-params";

export const AI_PHRASE_MAX_LENGTH = 1000;

export const aiSearchRequestSchema = z
  .object({
    phrase: z.string().trim().min(1).max(AI_PHRASE_MAX_LENGTH),
    currentFilters: z.unknown().optional(),
  })
  .strict();

export function parseAiCurrentFilters(raw: unknown): CatalogFilters {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const toStringArray = (value: unknown): string[] =>
    Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string")
      : [];
  const toNumberArray = (value: unknown): number[] =>
    Array.isArray(value)
      ? value.filter(
          (item): item is number =>
            typeof item === "number" && Number.isInteger(item),
        )
      : [];
  const toPositiveInt = (value: unknown): number | undefined =>
    typeof value === "number" && Number.isInteger(value) && value > 0
      ? value
      : undefined;

  return normalizeCatalogFilters({
    areas: toStringArray(obj.areas) as CatalogFilters["areas"],
    propertyTypes: toStringArray(
      obj.propertyTypes,
    ) as CatalogFilters["propertyTypes"],
    bedrooms: toNumberArray(obj.bedrooms),
    priceMin: toPositiveInt(obj.priceMin),
    priceMax: toPositiveInt(obj.priceMax),
    checkIn: typeof obj.checkIn === "string" ? obj.checkIn : undefined,
    checkOut: typeof obj.checkOut === "string" ? obj.checkOut : undefined,
    fallback: obj.fallback === "patong" ? "patong" : undefined,
    sort: obj.sort === "price_desc" ? "price_desc" : "price_asc",
    page: typeof obj.page === "number" ? obj.page : 1,
    pageSize: typeof obj.pageSize === "number" ? obj.pageSize : 20,
  });
}
