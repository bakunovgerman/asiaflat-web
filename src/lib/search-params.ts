import { z } from "zod";

import { isValidDateString } from "@/lib/dates";
import {
  AREA_SLUGS,
  PROPERTY_TYPES,
  resolveAreaSlug,
  type AreaSlug,
  type PropertyType,
} from "@/lib/locations";

export const AREA_SLUG_SET = new Set<string>(AREA_SLUGS);
export const PROPERTY_TYPE_SET = new Set<string>(PROPERTY_TYPES);

export const SORT_VALUES = ["price_asc", "price_desc"] as const;
export type SortOrder = (typeof SORT_VALUES)[number];

export const FALLBACK_VALUES = ["patong"] as const;
export type FallbackArea = (typeof FALLBACK_VALUES)[number];

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export interface CatalogFilters {
  /** Выбранные районы (слаги справочника), порядок сохраняется. */
  areas: AreaSlug[];
  propertyTypes: PropertyType[];
  bedrooms: number[];
  priceMin?: number;
  priceMax?: number;
  checkIn?: string;
  checkOut?: string;
  fallback?: FallbackArea;
  sort: SortOrder;
  page: number;
  pageSize: number;
}

/** Нормализованные фильтры в формате backend SearchFilters. */
export interface SearchFiltersPayload {
  subdistrict_ids?: number[];
  property_types?: PropertyType[];
  price_min?: number;
  price_max?: number;
  bedroom_counts?: number[];
  sort?: SortOrder;
}

export const searchFiltersSchema = z
  .object({
    subdistrict_ids: z.array(z.number().int().positive()).max(100).optional(),
    property_types: z
      .array(z.enum(PROPERTY_TYPES as unknown as [string, ...string[]]))
      .max(100)
      .optional(),
    price_min: z.number().int().nonnegative().optional(),
    price_max: z.number().int().nonnegative().optional(),
    bedroom_counts: z.array(z.number().int().nonnegative()).max(100).optional(),
    sort: z.enum(SORT_VALUES).optional(),
  })
  .strict();

/** Zod-схема активных фильтров для URL (область/типы/спальни/цены/даты). */
export const aiCurrentFiltersSchema = z
  .object({
    areas: z.array(z.enum(AREA_SLUGS)).max(20).default([]),
    propertyTypes: z.array(z.enum(PROPERTY_TYPES)).max(20).default([]),
    bedrooms: z.array(z.number().int().min(0).max(20)).max(20).default([]),
    priceMin: z.number().int().positive().optional(),
    priceMax: z.number().int().positive().optional(),
    checkIn: z.string().refine(isValidDateString).optional(),
    checkOut: z.string().refine(isValidDateString).optional(),
    fallback: z.enum(FALLBACK_VALUES).optional(),
    sort: z.enum(SORT_VALUES).default("price_asc"),
    page: z.number().int().min(1).default(1),
    pageSize: z
      .number()
      .int()
      .min(1)
      .max(MAX_PAGE_SIZE)
      .default(DEFAULT_PAGE_SIZE),
  })
  .strict();

export type RawSearchParams = Record<string, string | string[] | undefined>;

function toArray(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function parsePositiveInt(value: string): number | null {
  if (!/^\d{1,12}$/.test(value.trim())) return null;
  const parsed = Number(value.trim());
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

export function normalizePrice(value: unknown): number | undefined {
  if (typeof value === "string" && value.trim() !== "") {
    if (!/^\d{1,12}$/.test(value.trim())) return undefined;
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
  }
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value > 0 ? value : undefined;
  }
  return undefined;
}

export interface ParsedCatalogSearch {
  filters: CatalogFilters;
  notices: string[];
  /** В URL были (и остались) параметры-фильтры — признак deep link. */
  hasFilterParams: boolean;
  /** Ошибка/пояснение по датам, если их отбросили. */
  dateNotice?: string;
}

export function createEmptyFilters(): CatalogFilters {
  return {
    areas: [],
    propertyTypes: [],
    bedrooms: [],
    priceMin: undefined,
    priceMax: undefined,
    checkIn: undefined,
    checkOut: undefined,
    fallback: undefined,
    sort: "price_asc",
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
  };
}

/**
 * Единый серверный/клиентский нормализатор URL-параметров каталога.
 * Имена параметров совпадают с согласованным контрактом:
 * area, property_type, bedrooms, price_min, price_max, sort, page,
 * page_size, check_in, check_out, fallback.
 */
export function parseCatalogSearchParams(
  params: RawSearchParams,
  options: {
    today?: string;
    resolveArea?: (value: string) => AreaSlug | null;
  } = {},
): ParsedCatalogSearch {
  const resolveArea = options.resolveArea ?? defaultResolveArea;
  const notices: string[] = [];

  const areas: AreaSlug[] = [];
  for (const raw of toArray(params.area)) {
    const slug = resolveArea(raw);
    if (slug && !areas.includes(slug)) areas.push(slug);
  }

  const propertyTypes: PropertyType[] = [];
  for (const raw of toArray(params.property_type)) {
    if (PROPERTY_TYPE_SET.has(raw)) {
      const value = raw as PropertyType;
      if (!propertyTypes.includes(value)) propertyTypes.push(value);
    }
  }

  const bedrooms: number[] = [];
  for (const raw of toArray(params.bedrooms)) {
    const parsed = parsePositiveInt(raw);
    if (parsed !== null && parsed <= 20 && !bedrooms.includes(parsed)) {
      bedrooms.push(parsed);
    }
  }

  let priceMin = normalizePrice(toArray(params.price_min)[0]);
  const priceMax = normalizePrice(toArray(params.price_max)[0]);
  if (priceMin !== undefined && priceMax !== undefined && priceMin > priceMax) {
    priceMin = undefined;
  }

  const sortRaw = toArray(params.sort)[0];
  const sort: SortOrder =
    sortRaw === "price_desc" || sortRaw === "price_asc" ? sortRaw : "price_asc";

  const pageRaw = toArray(params.page)[0];
  const parsedPage = pageRaw !== undefined ? parsePositiveInt(pageRaw) : null;
  const page =
    parsedPage && parsedPage >= 1 ? Math.min(parsedPage, 1_000_000) : 1;

  const pageSizeRaw = toArray(params.page_size)[0];
  const parsedPageSize =
    pageSizeRaw !== undefined ? parsePositiveInt(pageSizeRaw) : null;
  const pageSize =
    parsedPageSize && parsedPageSize >= 1
      ? Math.min(parsedPageSize, MAX_PAGE_SIZE)
      : DEFAULT_PAGE_SIZE;

  let checkIn = toArray(params.check_in)[0]?.trim() || undefined;
  let checkOut = toArray(params.check_out)[0]?.trim() || undefined;
  let dateNotice: string | undefined;
  if (checkIn && !isValidDateString(checkIn)) checkIn = undefined;
  if (checkOut && !isValidDateString(checkOut)) checkOut = undefined;

  if (checkIn && checkOut) {
    const today = options.today;
    if (today && checkIn < today) {
      dateNotice = "Даты в прошлом не применены.";
      notices.push(dateNotice);
      checkIn = undefined;
      checkOut = undefined;
    } else if (checkOut <= checkIn) {
      dateNotice = "Даты не применены: выезд должен быть позже заезда.";
      notices.push(dateNotice);
      checkIn = undefined;
      checkOut = undefined;
    }
  } else if (checkIn || checkOut) {
    checkIn = undefined;
    checkOut = undefined;
  }

  const fallbackRaw = toArray(params.fallback)[0];
  const fallback: FallbackArea | undefined =
    fallbackRaw === "patong" ? "patong" : undefined;

  const hasFilterParams =
    toArray(params.area).length > 0 ||
    toArray(params.property_type).length > 0 ||
    toArray(params.bedrooms).length > 0 ||
    toArray(params.price_min).length > 0 ||
    toArray(params.price_max).length > 0 ||
    toArray(params.check_in).length > 0 ||
    toArray(params.check_out).length > 0 ||
    toArray(params.fallback).length > 0;

  return {
    filters: {
      areas,
      propertyTypes,
      bedrooms,
      priceMin,
      priceMax,
      checkIn,
      checkOut,
      fallback,
      sort,
      page,
      pageSize,
    },
    notices,
    dateNotice,
    hasFilterParams,
  };
}

function defaultResolveArea(value: string): AreaSlug | null {
  return resolveAreaSlug(value);
}

/** Нормализует фильтры из клиентского состояния (для AI merge и тестов). */
export function normalizeCatalogFilters(
  filters: CatalogFilters,
): CatalogFilters {
  const areas: AreaSlug[] = [];
  for (const area of filters.areas) {
    if (AREA_SLUGS.includes(area) && !areas.includes(area)) areas.push(area);
  }
  const propertyTypes: PropertyType[] = [];
  for (const type of filters.propertyTypes) {
    if (PROPERTY_TYPES.includes(type) && !propertyTypes.includes(type)) {
      propertyTypes.push(type);
    }
  }
  const bedrooms = [...new Set(filters.bedrooms)]
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 20)
    .sort((a, b) => a - b);
  let priceMin = normalizePrice(filters.priceMin);
  const priceMax = normalizePrice(filters.priceMax);
  if (priceMin !== undefined && priceMax !== undefined && priceMin > priceMax) {
    priceMin = undefined;
  }
  const checkIn =
    filters.checkIn && isValidDateString(filters.checkIn)
      ? filters.checkIn
      : undefined;
  const checkOut =
    filters.checkOut && isValidDateString(filters.checkOut)
      ? filters.checkOut
      : undefined;
  const validRange =
    checkIn && checkOut && checkOut > checkIn
      ? { checkIn, checkOut }
      : { checkIn: undefined, checkOut: undefined };
  const fallback =
    filters.fallback &&
    (FALLBACK_VALUES as readonly string[]).includes(filters.fallback)
      ? filters.fallback
      : undefined;
  return {
    areas,
    propertyTypes,
    bedrooms,
    priceMin,
    priceMax,
    checkIn: validRange.checkIn,
    checkOut: validRange.checkOut,
    fallback,
    sort: filters.sort === "price_desc" ? "price_desc" : "price_asc",
    page:
      Number.isInteger(filters.page) && filters.page >= 1
        ? Math.min(filters.page, 1_000_000)
        : 1,
    pageSize:
      Number.isInteger(filters.pageSize) && filters.pageSize >= 1
        ? Math.min(filters.pageSize, MAX_PAGE_SIZE)
        : DEFAULT_PAGE_SIZE,
  };
}

export function filtersToSearchParams(
  filters: CatalogFilters,
): URLSearchParams {
  const params = new URLSearchParams();
  for (const area of filters.areas) params.append("area", area);
  for (const type of filters.propertyTypes)
    params.append("property_type", type);
  for (const bedroom of filters.bedrooms) {
    params.append("bedrooms", String(bedroom));
  }
  if (filters.priceMin !== undefined)
    params.set("price_min", String(filters.priceMin));
  if (filters.priceMax !== undefined)
    params.set("price_max", String(filters.priceMax));
  if (filters.checkIn && filters.checkOut) {
    params.set("check_in", filters.checkIn);
    params.set("check_out", filters.checkOut);
  }
  if (filters.fallback) params.set("fallback", filters.fallback);
  if (filters.sort !== "price_asc") params.set("sort", filters.sort);
  if (filters.page > 1) params.set("page", String(filters.page));
  if (filters.pageSize !== DEFAULT_PAGE_SIZE) {
    params.set("page_size", String(filters.pageSize));
  }
  return params;
}

export function filtersToQueryString(filters: CatalogFilters): string {
  const query = filtersToSearchParams(filters).toString();
  return query ? `?${query}` : "";
}

export function catalogUrl(filters: CatalogFilters): string {
  return `/catalog${filtersToQueryString(filters)}`;
}

/** Значение для nuqs useQueryStates (имена ключей = имена URL-параметров). */
export interface CatalogUrlState {
  area: string[];
  property_type: string[];
  bedrooms: number[];
  price_min: number | null;
  price_max: number | null;
  sort: "price_asc" | "price_desc";
  page: number;
  page_size: number;
  check_in: string | null;
  check_out: string | null;
  fallback: string | null;
}

export function filtersToUrlState(filters: CatalogFilters): CatalogUrlState {
  const normalized = normalizeCatalogFilters(filters);
  return {
    area: normalized.areas,
    property_type: normalized.propertyTypes,
    bedrooms: normalized.bedrooms,
    price_min: normalized.priceMin ?? null,
    price_max: normalized.priceMax ?? null,
    sort: normalized.sort,
    page: normalized.page,
    page_size: normalized.pageSize,
    check_in: normalized.checkIn ?? null,
    check_out: normalized.checkOut ?? null,
    fallback: normalized.fallback ?? null,
  };
}

export function urlStateToFilters(state: CatalogUrlState): CatalogFilters {
  return normalizeCatalogFilters({
    areas: state.area as AreaSlug[],
    propertyTypes: state.property_type as PropertyType[],
    bedrooms: state.bedrooms,
    priceMin: state.price_min ?? undefined,
    priceMax: state.price_max ?? undefined,
    checkIn: state.check_in ?? undefined,
    checkOut: state.check_out ?? undefined,
    fallback: (state.fallback as FallbackArea | null) ?? undefined,
    sort: state.sort,
    page: state.page,
    pageSize: state.page_size,
  });
}

/** Преобразует клиентские фильтры в нормализованный SearchFilters для backend. */
export function toSearchFiltersPayload(
  filters: CatalogFilters,
): SearchFiltersPayload {
  const normalized = normalizeCatalogFilters(filters);
  const subdistrictIds = areasToSubdistrictIdsSafe(normalized.areas);
  const payload: SearchFiltersPayload = {};
  if (subdistrictIds.length > 0) payload.subdistrict_ids = subdistrictIds;
  if (normalized.propertyTypes.length > 0) {
    payload.property_types = normalized.propertyTypes;
  }
  if (normalized.priceMin !== undefined)
    payload.price_min = normalized.priceMin;
  if (normalized.priceMax !== undefined)
    payload.price_max = normalized.priceMax;
  if (normalized.bedrooms.length > 0) {
    payload.bedroom_counts = [...normalized.bedrooms].sort((a, b) => a - b);
  }
  payload.sort = normalized.sort;
  return payload;
}

function areasToSubdistrictIdsSafe(areas: AreaSlug[]): number[] {
  const map: Record<AreaSlug, number> = {
    kata: 5,
    karon: 5,
    surin: 17,
    bangtao: 17,
    patong: 3,
  };
  const ids: number[] = [];
  for (const area of areas) {
    const id = map[area];
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

export function hasActiveSearchFilters(filters: CatalogFilters): boolean {
  const normalized = normalizeCatalogFilters(filters);
  return (
    normalized.areas.length > 0 ||
    normalized.propertyTypes.length > 0 ||
    normalized.bedrooms.length > 0 ||
    normalized.priceMin !== undefined ||
    normalized.priceMax !== undefined ||
    (normalized.checkIn !== undefined && normalized.checkOut !== undefined)
  );
}

/** Применяет изменение фильтров и всегда сбрасывает page на 1. */
export function withFilterChange(
  current: CatalogFilters,
  patch: Partial<CatalogFilters>,
): CatalogFilters {
  return normalizeCatalogFilters({ ...current, ...patch, page: 1 });
}

/** Собирает запрос к API каталога: повторяемые параметры и порядок. */
export function buildListingsQuery(
  filters: CatalogFilters,
  options?: { includeFallbackPatong?: boolean },
): URLSearchParams {
  const normalized = normalizeCatalogFilters(filters);
  const query = new URLSearchParams();
  const ids = areasToSubdistrictIdsSafe(normalized.areas);
  if (options?.includeFallbackPatong && !ids.includes(3)) {
    ids.push(3);
  }
  for (const id of ids) query.append("subdistrict_id", String(id));
  for (const type of normalized.propertyTypes) {
    query.append("property_type", type);
  }
  if (normalized.priceMin !== undefined) {
    query.set("price_min", String(normalized.priceMin));
  }
  if (normalized.priceMax !== undefined) {
    query.set("price_max", String(normalized.priceMax));
  }
  for (const bedroom of normalized.bedrooms) {
    query.append("bedrooms", String(bedroom));
  }
  query.set("page", String(normalized.page));
  query.set("page_size", String(normalized.pageSize));
  query.set("sort", normalized.sort);
  return query;
}

export function buildFiltersQuery(filters: CatalogFilters): URLSearchParams {
  const query = buildListingsQuery(filters);
  query.delete("page");
  query.delete("page_size");
  query.delete("sort");
  return query;
}
