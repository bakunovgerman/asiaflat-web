import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { serverEnv } from "@/lib/env";
import {
  buildFiltersQuery,
  buildListingsQuery,
  type CatalogFilters,
} from "@/lib/search-params";

import { mapFilters, mapListingDetail, mapListingCard } from "./map";
import type {
  ApiCard,
  ApiDetail,
  FiltersView,
  ListingCard,
  ListingDetail,
  RawFiltersResponse,
} from "./types";

export class CatalogUpstreamError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string) {
    super(code);
    this.name = "CatalogUpstreamError";
    this.status = status;
    this.code = code;
  }
}

async function upstreamGetJson<T>(path: string): Promise<T> {
  const url = `${serverEnv.FAZWAZ_API_URL}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new CatalogUpstreamError(503, "upstream_unavailable");
  }
  if (!response.ok) {
    let code = "upstream_error";
    try {
      const body = (await response.json()) as { error?: { code?: string } };
      if (typeof body?.error?.code === "string") code = body.error.code;
    } catch {
      // ignore malformed error body
    }
    throw new CatalogUpstreamError(response.status, code);
  }
  try {
    return (await response.json()) as T;
  } catch {
    throw new CatalogUpstreamError(502, "invalid_upstream_response");
  }
}

const CATALOG_CACHE_LIFE = {
  stale: 300,
  revalidate: 600,
  expire: 3600,
} as const;

export interface RawListingsResponse {
  items: ApiCard[];
  total: number;
  page: number;
  page_size: number;
}

export async function getCatalogListings(
  filters: CatalogFilters,
  includeFallbackPatong: boolean,
): Promise<{
  items: ListingCard[];
  total: number;
  page: number;
  pageSize: number;
}> {
  "use cache";
  cacheTag("catalog");
  cacheLife(CATALOG_CACHE_LIFE);

  const query = buildListingsQuery(filters, {
    includeFallbackPatong,
  }).toString();
  const data = await upstreamGetJson<RawListingsResponse>(
    `/api/v1/listings?${query}`,
  );
  if (!data || !Array.isArray(data.items)) {
    throw new CatalogUpstreamError(502, "invalid_upstream_response");
  }
  return {
    items: data.items.map(mapListingCard),
    total: typeof data.total === "number" ? data.total : data.items.length,
    page: typeof data.page === "number" ? data.page : filters.page,
    pageSize:
      typeof data.page_size === "number" ? data.page_size : filters.pageSize,
  };
}

export async function getCatalogFilters(
  filters: CatalogFilters,
  includeFallbackPatong: boolean,
): Promise<FiltersView> {
  "use cache";
  cacheTag("catalog");
  cacheLife(CATALOG_CACHE_LIFE);

  const query = buildFiltersQuery(filters);
  if (includeFallbackPatong) {
    const ids = query.getAll("subdistrict_id");
    if (!ids.includes("3")) query.append("subdistrict_id", "3");
  }
  const qs = query.toString();
  const path = qs ? `/api/v1/filters?${qs}` : "/api/v1/filters";
  const data = await upstreamGetJson<RawFiltersResponse>(path);
  return mapFilters(data);
}

export async function getListingDetail(unitId: number): Promise<ListingDetail> {
  "use cache";
  cacheTag("catalog");
  cacheLife(CATALOG_CACHE_LIFE);

  const data = await upstreamGetJson<ApiDetail>(`/api/v1/listings/${unitId}`);
  return mapListingDetail(data);
}
