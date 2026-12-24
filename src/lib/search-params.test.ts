import { describe, expect, it } from "vitest";

import { resolveAreaSlug } from "@/lib/locations";
import {
  buildFiltersQuery,
  buildListingsQuery,
  createEmptyFilters,
  filtersToSearchParams,
  filtersToUrlState,
  normalizeCatalogFilters,
  parseCatalogSearchParams,
  toSearchFiltersPayload,
  urlStateToFilters,
  withFilterChange,
} from "./search-params";

describe("catalog search params", () => {
  it("/catalog?area=kata — чип и subdistrict_id=5", () => {
    const parsed = parseCatalogSearchParams(
      { area: "kata" },
      { today: "2026-12-24", resolveArea: resolveAreaSlug },
    );
    expect(parsed.filters.areas).toEqual(["kata"]);
    expect(parsed.filters.page).toBe(1);
    expect(parsed.filters.pageSize).toBe(20);
    expect(parsed.hasFilterParams).toBe(true);
    expect(buildListingsQuery(parsed.filters).getAll("subdistrict_id")).toEqual(
      ["5"],
    );
    expect(buildFiltersQuery(parsed.filters).getAll("subdistrict_id")).toEqual([
      "5",
    ]);
    expect(toSearchFiltersPayload(parsed.filters)).toEqual({
      subdistrict_ids: [5],
      sort: "price_asc",
    });
  });

  it("повторяемые параметры и дедупликация дублей подрайонов", () => {
    const parsed = parseCatalogSearchParams(
      {
        area: ["kata", "karon", "kata", "unknown"],
        property_type: ["apartment", "condo", "castle"],
        bedrooms: ["0", "2", "2", "-1"],
        price_min: "50000",
        price_max: "120000",
        sort: "price_desc",
        page: "2",
        page_size: "10",
      },
      { today: "2026-12-24", resolveArea: resolveAreaSlug },
    );
    expect(parsed.filters.areas).toEqual(["kata", "karon"]);
    expect(parsed.filters.propertyTypes).toEqual(["apartment", "condo"]);
    expect(parsed.filters.bedrooms).toEqual([0, 2]);
    expect(parsed.filters.priceMin).toBe(50000);
    expect(parsed.filters.priceMax).toBe(120000);
    expect(parsed.filters.sort).toBe("price_desc");
    expect(parsed.filters.page).toBe(2);
    expect(parsed.filters.pageSize).toBe(10);
    expect(buildListingsQuery(parsed.filters).toString()).toBe(
      "subdistrict_id=5&property_type=apartment&property_type=condo&price_min=50000&price_max=120000&bedrooms=0&bedrooms=2&page=2&page_size=10&sort=price_desc",
    );
  });

  it("сбрасывает page на 1 при любом изменении фильтра", () => {
    const current = parseCatalogSearchParams({ page: "3" }).filters;
    expect(withFilterChange(current, { areas: ["patong"] }).page).toBe(1);
    expect(withFilterChange(current, { sort: "price_desc" }).page).toBe(1);
    expect(withFilterChange(current, { priceMax: 80000 }).page).toBe(1);
  });

  it("нормализует цены, размер страницы и границы", () => {
    const parsed = parseCatalogSearchParams({
      price_min: "200000",
      price_max: "80000",
      page: "0",
      page_size: "500",
      sort: "weird",
    });
    expect(parsed.filters.priceMin).toBeUndefined();
    expect(parsed.filters.priceMax).toBe(80000);
    expect(parsed.filters.page).toBe(1);
    expect(parsed.filters.pageSize).toBe(100);
    expect(parsed.filters.sort).toBe("price_asc");
  });

  it("мягко обрабатывает даты: прошлые/перевёрнутые отбрасываются с сообщением", () => {
    const past = parseCatalogSearchParams(
      { check_in: "2026-12-20", check_out: "2027-01-10", area: "kata" },
      { today: "2026-12-24", resolveArea: resolveAreaSlug },
    );
    expect(past.filters.checkIn).toBeUndefined();
    expect(past.filters.checkOut).toBeUndefined();
    expect(past.filters.areas).toEqual(["kata"]);
    expect(past.dateNotice).toContain("прошлом");

    const future = parseCatalogSearchParams(
      { check_in: "2027-01-05", check_out: "2027-02-04" },
      { today: "2026-12-24", resolveArea: resolveAreaSlug },
    );
    expect(future.filters.checkIn).toBe("2027-01-05");
    expect(future.filters.checkOut).toBe("2027-02-04");
    expect(future.dateNotice).toBeUndefined();

    const single = parseCatalogSearchParams({ check_in: "2027-01-05" });
    expect(single.filters.checkIn).toBeUndefined();
  });

  it("сериализация URL и обратное преобразование nuqs-состояния", () => {
    const filters = normalizeCatalogFilters({
      ...createEmptyFilters(),
      areas: ["surin", "bangtao", "kata", "karon"],
      propertyTypes: ["apartment", "condo"],
      priceMax: 200000,
      checkIn: "2027-01-05",
      checkOut: "2027-02-04",
      fallback: "patong",
    });
    const params = filtersToSearchParams(filters);
    expect(params.toString()).toBe(
      "area=surin&area=bangtao&area=kata&area=karon&property_type=apartment&property_type=condo&price_max=200000&check_in=2027-01-05&check_out=2027-02-04&fallback=patong",
    );
    const state = filtersToUrlState(filters);
    expect(state.page).toBe(1);
    expect(state.sort).toBe("price_asc");
    expect(urlStateToFilters(state)).toEqual(filters);
  });

  it("пустой fallback не появляется из ручных фильтров", () => {
    const parsed = parseCatalogSearchParams({ fallback: "other" });
    expect(parsed.filters.fallback).toBeUndefined();
    const parsedPatong = parseCatalogSearchParams({ fallback: "patong" });
    expect(parsedPatong.filters.fallback).toBe("patong");
  });

  it("формирует SearchFiltersPayload только с непустыми полями", () => {
    const filters = normalizeCatalogFilters({
      ...createEmptyFilters(),
      bedrooms: [3, 1],
      propertyTypes: ["villa"],
      priceMin: 50000,
      sort: "price_desc",
    });
    expect(toSearchFiltersPayload(filters)).toEqual({
      property_types: ["villa"],
      price_min: 50000,
      bedroom_counts: [1, 3],
      sort: "price_desc",
    });
  });
});
