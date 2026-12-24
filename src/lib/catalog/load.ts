import "server-only";

import type { CatalogFilters } from "@/lib/search-params";

import {
  CatalogUpstreamError,
  getCatalogFilters,
  getCatalogListings,
} from "./data";

/** 404 из кэшированной функции может потерять прототип ошибки — проверяем поля. */
export function isListingNotFound(error: unknown): boolean {
  if (error instanceof CatalogUpstreamError) {
    return error.status === 404 || error.code === "listing_not_found";
  }
  if (error && typeof error === "object") {
    const candidate = error as {
      status?: unknown;
      code?: unknown;
      message?: unknown;
    };
    return (
      candidate.status === 404 ||
      candidate.code === "listing_not_found" ||
      candidate.message === "listing_not_found"
    );
  }
  return false;
}
import type { FiltersView, ListingCard } from "./types";

export const FALLBACK_MESSAGE =
  "В выбранных районах ничего не найдено. Показываем Патонг — запасной вариант";

export type FallbackDecision = "none" | "try_fallback";

/** Решение о fallback C: основной запрос непуст → Патонг не запрашиваем. */
export function decideFallback(input: {
  primaryTotal: number;
  fallback?: CatalogFilters["fallback"];
  areas: CatalogFilters["areas"];
}): FallbackDecision {
  if (input.primaryTotal > 0) return "none";
  if (input.fallback !== "patong") return "none";
  if (input.areas.includes("patong")) return "none";
  return "try_fallback";
}

export interface CatalogPageData {
  listings: ListingCard[];
  total: number;
  page: number;
  pageSize: number;
  filtersView: FiltersView;
  isFallback: boolean;
  fallbackMessage?: string;
}

export async function loadCatalogPage(
  filters: CatalogFilters,
): Promise<CatalogPageData> {
  const [primaryListings, primaryFilters] = await Promise.all([
    getCatalogListings(filters, false),
    getCatalogFilters(filters, false),
  ]);

  const decision = decideFallback({
    primaryTotal: primaryListings.total,
    fallback: filters.fallback,
    areas: filters.areas,
  });

  if (decision === "try_fallback") {
    const [fallbackListings, fallbackFilters] = await Promise.all([
      getCatalogListings(filters, true),
      getCatalogFilters(filters, true),
    ]);
    if (fallbackListings.total > 0) {
      return {
        listings: fallbackListings.items,
        total: fallbackListings.total,
        page: fallbackListings.page,
        pageSize: fallbackListings.pageSize,
        filtersView: fallbackFilters,
        isFallback: true,
        fallbackMessage: FALLBACK_MESSAGE,
      };
    }
  }

  return {
    listings: primaryListings.items,
    total: primaryListings.total,
    page: primaryListings.page,
    pageSize: primaryListings.pageSize,
    filtersView: primaryFilters,
    isFallback: false,
  };
}

export function formatCatalogLoadError(error: unknown): string {
  if (error instanceof CatalogUpstreamError) {
    return "Каталог временно недоступен. Попробуйте обновить страницу чуть позже.";
  }
  return "Не удалось загрузить каталог. Попробуйте обновить страницу.";
}
