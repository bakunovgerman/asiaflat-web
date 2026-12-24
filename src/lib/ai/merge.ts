import { getAreaName } from "@/lib/locations";
import {
  normalizeCatalogFilters,
  type CatalogFilters,
} from "@/lib/search-params";

import type { NormalizedAiSearch } from "./schema";

export interface MergeAiResult {
  filters: CatalogFilters;
  changed: boolean;
  /** Есть ли применённые изменения измерений. */
  applied: boolean;
  notices: string[];
}

/**
 * Детерминированно накладывает нормализованный ответ AI на текущие фильтры:
 * - условие из фразы переопределяет своё измерение;
 * - незатронутые измерения сохраняются;
 * - null/пустое значение очищает измерение;
 * - page сбрасывается на 1.
 */
export function mergeAiSearch(
  current: CatalogFilters,
  ai: NormalizedAiSearch,
): MergeAiResult {
  const base = normalizeCatalogFilters(current);
  const next: CatalogFilters = { ...base };
  const notices = [...ai.notices];
  let applied = false;

  if (ai.propertyTypes !== undefined) {
    next.propertyTypes = ai.propertyTypes === null ? [] : [...ai.propertyTypes];
    applied = true;
  }

  if (ai.bedrooms !== undefined) {
    next.bedrooms = ai.bedrooms === null ? [] : [...ai.bedrooms];
    applied = true;
  }

  if (ai.areasPrimary !== undefined) {
    next.areas = ai.areasPrimary === null ? [] : [...ai.areasPrimary];
    applied = true;
  }

  if (ai.areasFallback !== undefined) {
    if (ai.areasFallback === null) {
      next.fallback = undefined;
    } else if (ai.areasFallback.includes("patong")) {
      next.fallback = "patong";
    } else {
      next.fallback = undefined;
    }
    applied = true;
  }

  if (ai.excludedAreas !== undefined && ai.excludedAreas !== null) {
    const excluded = new Set(ai.excludedAreas);
    if (excluded.size > 0) {
      next.areas = next.areas.filter((area) => !excluded.has(area));
      if (excluded.has("patong")) {
        next.fallback = undefined;
      }
      applied = true;
      if (next.areas.length === 0) {
        const names = ai.excludedAreas.map((area) => getAreaName(area));
        notices.push(
          `Исключить ${names.join(", ")} из общего списка нельзя — будут показаны все районы.`,
        );
      }
    }
  }

  if (ai.priceMin !== undefined) {
    next.priceMin = ai.priceMin === null ? undefined : ai.priceMin;
    applied = true;
  }
  if (ai.priceMax !== undefined) {
    next.priceMax = ai.priceMax === null ? undefined : ai.priceMax;
    applied = true;
  }
  if (
    next.priceMin !== undefined &&
    next.priceMax !== undefined &&
    next.priceMin > next.priceMax
  ) {
    next.priceMin = undefined;
    notices.push(
      "Минимальная цена выше максимальной — оставлен только максимум.",
    );
  }

  if (ai.checkIn === null || ai.checkOut === null) {
    next.checkIn = undefined;
    next.checkOut = undefined;
    applied = true;
  } else if (
    typeof ai.checkIn === "string" &&
    typeof ai.checkOut === "string" &&
    ai.checkOut > ai.checkIn
  ) {
    next.checkIn = ai.checkIn;
    next.checkOut = ai.checkOut;
    applied = true;
  }

  next.page = 1;

  const changed =
    JSON.stringify(base) !== JSON.stringify(normalizeCatalogFilters(next));

  return {
    filters: normalizeCatalogFilters(next),
    changed,
    applied,
    notices: [...new Set(notices)],
  };
}
