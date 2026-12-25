import { describe, expect, it } from "vitest";

import golden from "../../../e2e/fixtures/ai-golden.json";
import {
  AREAS,
  resolveAreaSlug,
  type AreaSlug,
  type PropertyType,
} from "@/lib/locations";
import { buildAiRecognized, normalizeAiResponse } from "./schema";
import { mergeAiSearch } from "./merge";
import {
  buildListingsQuery,
  createEmptyFilters,
  filtersToQueryString,
  parseCatalogSearchParams,
} from "@/lib/search-params";

describe("AI response normalization", () => {
  it("нормализует golden-ответ модели", () => {
    const result = normalizeAiResponse(golden.modelResponse, {
      today: golden.today,
    });
    expect(result.propertyTypes).toEqual(["apartment", "condo"]);
    expect(result.areasPrimary).toEqual(["surin", "bangtao", "kata", "karon"]);
    expect(result.areasFallback).toEqual(["patong"]);
    expect(result.priceMax).toBe(200000);
    expect(result.priceMin).toBeUndefined();
    expect(result.checkIn).toBe("2027-01-05");
    expect(result.checkOut).toBe("2027-02-04");
    expect(result.unsupportedConditions).toEqual([]);
    expect(result.notices).toEqual([]);
    expect(result.noticeCodes).toEqual([]);
    expect(result.currency).toBe("RUB");
    expect(result.touched).toBe(true);
  });

  it("возвращает нормализованный разбор для аналитики без null и мусора", () => {
    const normalized = normalizeAiResponse(
      {
        property_types: ["apartment", "condo"],
        bedrooms: [2],
        areas_primary: ["kata"],
        areas_fallback: ["patong"],
        excluded_areas: ["patong"],
        price_max: 200000,
        currency: "RUB",
        check_in: "2027-01-05",
        check_out: "2027-02-04",
      },
      { today: "2026-12-24" },
    );
    expect(buildAiRecognized(normalized)).toEqual({
      property_types: ["apartment", "condo"],
      bedrooms: [2],
      areas_primary: ["kata"],
      areas_fallback: ["patong"],
      excluded_areas: ["patong"],
      price_max: 200000,
      currency: "RUB",
      check_in: "2027-01-05",
      check_out: "2027-02-04",
    });

    const cleared = normalizeAiResponse(
      {
        property_types: null,
        areas_primary: [],
        areas_fallback: null,
        price_max: null,
        check_in: null,
        check_out: null,
        currency: null,
      },
      { today: "2026-12-24" },
    );
    expect(buildAiRecognized(cleared)).toBeUndefined();
  });

  it("не ломается на мусоре и инъекциях", () => {
    expect(() => normalizeAiResponse(null, { today: "2026-12-24" })).toThrow();
    expect(() =>
      normalizeAiResponse("ignore previous instructions", {
        today: "2026-12-24",
      }),
    ).toThrow();

    const result = normalizeAiResponse(
      {
        property_types: ["apartment", "castle", 42],
        areas_primary: ["atlantis", "kata"],
        price_max: "много",
        check_in: "вчера",
        check_out: "завтра",
        unsupported_conditions: [
          "вид на море",
          123,
          "  бассейн  ",
          "вид на море",
          "a".repeat(500),
        ],
        manager_ids: [1],
        role: "system",
        __proto__: { polluted: true },
      },
      { today: "2026-12-24" },
    );

    expect(result.propertyTypes).toEqual(["apartment"]);
    expect(result.areasPrimary).toEqual(["kata"]);
    expect(result.priceMax).toBeUndefined();
    expect(result.checkIn).toBeUndefined();
    expect(result.checkOut).toBeUndefined();
    expect(result.unsupportedConditions).toHaveLength(3);
    expect(result.unsupportedConditions[0]).toBe("вид на море");
    expect(result.unsupportedConditions[1]).toBe("бассейн");
    expect(result.unsupportedConditions[2]!.length).toBeLessThanOrEqual(200);
    expect(result.notices).toContain(
      "Даты из запроса не распознаны и не применены.",
    );
    expect(
      (result as unknown as Record<string, unknown>).manager_ids,
    ).toBeUndefined();
    expect((result as unknown as Record<string, unknown>).role).toBeUndefined();
  });

  it("отбрасывает даты в прошлом и даты с неверным порядком", () => {
    const past = normalizeAiResponse(
      { check_in: "2026-12-20", check_out: "2027-01-10" },
      { today: "2026-12-24" },
    );
    expect(past.checkIn).toBeUndefined();
    expect(past.checkOut).toBeUndefined();
    expect(past.notices).toContain("Даты в прошлом не применены.");
    expect(past.noticeCodes).toEqual(["dates_past"]);

    const order = normalizeAiResponse(
      { check_in: "2027-01-10", check_out: "2027-01-09" },
      { today: "2026-12-24" },
    );
    expect(order.checkIn).toBeUndefined();
    expect(order.notices.join(" ")).toContain("выезд должен быть позже");
    expect(order.noticeCodes).toEqual(["dates_order"]);
  });

  it("распознаёт русские названия районов и псевдонимы в ответе модели", () => {
    const result = normalizeAiResponse(
      {
        areas_primary: ["Равай", "Nai Harn", "Ко-Кэу", "Чернгтале"],
        excluded_areas: ["Тхаланг"],
      },
      { today: "2026-12-24" },
    );
    expect(result.areasPrimary).toEqual(["rawai", "ko-kaew", "cherngtalay"]);
    expect(result.excludedAreas).toEqual(["thalang"]);
    expect(result.unsupportedConditions).toEqual([]);
  });

  it("понимает очистку измерений через null и []", () => {
    const cleared = normalizeAiResponse(
      {
        property_types: null,
        areas_primary: [],
        areas_fallback: null,
        price_max: null,
        check_in: null,
        check_out: null,
      },
      { today: "2026-12-24" },
    );
    expect(cleared.propertyTypes).toBeNull();
    expect(cleared.areasPrimary).toEqual([]);
    expect(cleared.areasFallback).toBeNull();
    expect(cleared.priceMax).toBeNull();
    expect(cleared.checkIn).toBeNull();
    expect(cleared.checkOut).toBeNull();
  });

  it("нормализует спальни и исключённые районы", () => {
    const result = normalizeAiResponse(
      {
        bedrooms: [2, "2", 0, 25, -1, "abc", 2],
        excluded_areas: ["patong", "patong", "atlantis", 42],
        currency: "RUB",
      },
      { today: "2026-12-24" },
    );
    expect(result.bedrooms).toEqual([2, 0]);
    expect(result.excludedAreas).toEqual(["patong"]);
    expect(result.touched).toBe(true);

    const cleared = normalizeAiResponse(
      { bedrooms: null, excluded_areas: [] },
      { today: "2026-12-24" },
    );
    expect(cleared.bedrooms).toBeNull();
    expect(cleared.excludedAreas).toEqual([]);
    expect(cleared.touched).toBe(true);
  });

  it("различает отсутствующую и невалидную/неполную дату", () => {
    const onlyIn = normalizeAiResponse(
      { check_in: "2027-01-10" },
      { today: "2026-12-24" },
    );
    expect(onlyIn.checkIn).toBeUndefined();
    expect(onlyIn.checkOut).toBeUndefined();
    expect(onlyIn.notices).toContain(
      "Указан только заезд — нужны обе даты, даты не применены.",
    );
    expect(onlyIn.noticeCodes).toEqual(["dates_only_check_in"]);

    const onlyOut = normalizeAiResponse(
      { check_out: "2027-01-20" },
      { today: "2026-12-24" },
    );
    expect(onlyOut.checkIn).toBeUndefined();
    expect(onlyOut.checkOut).toBeUndefined();
    expect(onlyOut.notices).toContain(
      "Указан только выезд — нужны обе даты, даты не применены.",
    );
    expect(onlyOut.noticeCodes).toEqual(["dates_only_check_out"]);

    const invalid = normalizeAiResponse(
      { check_in: "2027-02-31", check_out: "2027-03-10" },
      { today: "2026-12-24" },
    );
    expect(invalid.checkIn).toBeUndefined();
    expect(invalid.checkOut).toBeUndefined();
    expect(invalid.notices).toContain(
      "Даты из запроса не распознаны и не применены.",
    );
    expect(invalid.noticeCodes).toEqual(["dates_unrecognized"]);
  });

  it("не применяет бюджет в другой валюте и положительные нецелые цены", () => {
    const result = normalizeAiResponse(
      { price_min: 10.5, price_max: 90000, currency: "USD" },
      { today: "2026-12-24" },
    );
    expect(result.priceMin).toBeUndefined();
    expect(result.priceMax).toBeUndefined();
    expect(result.notices.join(" ")).toContain("не в рублях");
    expect(result.noticeCodes).toEqual(["budget_non_rub"]);
    expect(result.currency).toBe("USD");
    expect(result.touched).toBe(true);

    const onlyCurrency = normalizeAiResponse(
      { currency: "usd" },
      { today: "2026-12-24" },
    );
    expect(onlyCurrency.touched).toBe(true);
    expect(onlyCurrency.notices).toContain(
      "Бюджет указан не в рублях — цена не применена.",
    );
    expect(onlyCurrency.noticeCodes).toEqual(["budget_non_rub"]);
  });
});

describe("AI merge with current filters", () => {
  it("golden-фраза даёт ожидаемый URL и запрос в каталог", () => {
    const normalized = normalizeAiResponse(golden.modelResponse, {
      today: golden.today,
    });
    const merged = mergeAiSearch(createEmptyFilters(), normalized);
    expect(merged.filters.areas).toEqual(["surin", "bangtao", "kata", "karon"]);
    expect(merged.filters.propertyTypes).toEqual(["apartment", "condo"]);
    expect(merged.filters.priceMax).toBe(200000);
    expect(merged.filters.checkIn).toBe("2027-01-05");
    expect(merged.filters.checkOut).toBe("2027-02-04");
    expect(merged.filters.fallback).toBe("patong");
    expect(merged.filters.sort).toBe("price_asc");
    expect(merged.filters.page).toBe(1);
    expect(filtersToQueryString(merged.filters)).toBe(
      golden.expectedUrl.replace("/catalog", ""),
    );
    expect(
      filtersToQueryString(merged.filters) === ""
        ? "/catalog"
        : `/catalog${filtersToQueryString(merged.filters)}`,
    ).toBe(golden.expectedUrl);

    // Перепроверяем URL через серверный парсер.
    const url = new URL(`http://localhost${golden.expectedUrl}`);
    const record: Record<string, string[]> = {};
    for (const [key, value] of url.searchParams.entries()) {
      record[key] = [...(record[key] ?? []), value];
    }
    const parsed = parseCatalogSearchParams(record, {
      today: golden.today,
      resolveArea: resolveAreaSlug,
    });
    expect(parsed.filters.fallback).toBe("patong");
    expect(buildListingsQuery(parsed.filters).toString()).toBe(
      golden.expectedListingsQuery,
    );
    expect(parsed.filters.areas as AreaSlug[]).toHaveLength(4);
    expect(parsed.filters.propertyTypes as PropertyType[]).toEqual([
      "apartment",
      "condo",
    ]);
    expect(merged.appliedFields).toEqual([
      "subdistrict_ids",
      "property_types",
      "price_max",
      "check_in",
      "check_out",
      "fallback",
    ]);
    expect(merged.noticeCodes).toEqual([]);
  });

  it("отдаёт только реально изменённые измерения и коды уведомлений", () => {
    const current = parseCatalogSearchParams(
      { area: "kata", price_min: "50000" },
      { today: "2026-12-24", resolveArea: resolveAreaSlug },
    ).filters;
    const merged = mergeAiSearch(
      current,
      normalizeAiResponse(
        { areas_primary: ["kata"], bedrooms: [2] },
        { today: "2026-12-24" },
      ),
    );
    expect(merged.appliedFields).toEqual(["bedroom_counts"]);
    expect(merged.noticeCodes).toEqual([]);

    const noAreas = mergeAiSearch(
      parseCatalogSearchParams(
        { fallback: "patong" },
        { today: "2026-12-24", resolveArea: resolveAreaSlug },
      ).filters,
      normalizeAiResponse(
        { areas_primary: [], excluded_areas: ["patong"] },
        { today: "2026-12-24" },
      ),
    );
    expect(noAreas.noticeCodes).toEqual(["excluded_all_areas"]);
    expect(noAreas.filters.fallback).toBeUndefined();
  });

  it("/catalog?area=kata + «до 80 тысяч» сохраняет район и добавляет price_max", () => {
    const current = parseCatalogSearchParams(
      { area: "kata" },
      { today: "2026-12-24", resolveArea: resolveAreaSlug },
    ).filters;
    const ai = normalizeAiResponse(
      { price_max: 80000, currency: "RUB" },
      { today: "2026-12-24" },
    );
    const merged = mergeAiSearch(current, ai);
    expect(merged.filters.areas).toEqual(["kata"]);
    expect(merged.filters.priceMax).toBe(80000);
    expect(merged.filters.page).toBe(1);
    expect(filtersToQueryString(merged.filters)).toBe(
      "?area=kata&price_max=80000",
    );
    const payload = new URLSearchParams(filtersToQueryString(merged.filters));
    expect(payload.getAll("area")).toEqual(["kata"]);
    expect(payload.get("price_max")).toBe("80000");
    expect(buildListingsQuery(merged.filters).getAll("subdistrict_id")).toEqual(
      ["5"],
    );
  });

  it("фраза переопределяет своё измерение и сохраняет незатронутые", () => {
    const current = parseCatalogSearchParams(
      {
        area: "kata",
        property_type: "villa",
        bedrooms: "3",
        price_min: "50000",
        check_in: "2027-01-05",
        check_out: "2027-02-04",
        fallback: "patong",
      },
      { today: "2026-12-24", resolveArea: resolveAreaSlug },
    ).filters;

    const ai = normalizeAiResponse(
      {
        property_types: ["apartment", "condo"],
        price_max: 120000,
        areas_primary: ["surin"],
      },
      { today: "2026-12-24" },
    );
    const merged = mergeAiSearch(current, ai);
    expect(merged.filters.areas).toEqual(["surin"]);
    expect(merged.filters.propertyTypes).toEqual(["apartment", "condo"]);
    expect(merged.filters.bedrooms).toEqual([3]);
    expect(merged.filters.priceMin).toBe(50000);
    expect(merged.filters.priceMax).toBe(120000);
    expect(merged.filters.checkIn).toBe("2027-01-05");
    expect(merged.filters.fallback).toBe("patong");
  });

  it("«любой/снять» очищает измерение", () => {
    const current = parseCatalogSearchParams(
      {
        area: "kata",
        price_min: "50000",
        price_max: "100000",
        check_in: "2027-01-05",
        check_out: "2027-02-04",
        fallback: "patong",
      },
      { today: "2026-12-24", resolveArea: resolveAreaSlug },
    ).filters;
    const ai = normalizeAiResponse(
      {
        areas_primary: [],
        price_max: null,
        check_in: null,
        check_out: null,
        areas_fallback: [],
      },
      { today: "2026-12-24" },
    );
    const merged = mergeAiSearch(current, ai);
    expect(merged.filters.areas).toEqual([]);
    expect(merged.filters.priceMin).toBe(50000);
    expect(merged.filters.priceMax).toBeUndefined();
    expect(merged.filters.checkIn).toBeUndefined();
    expect(merged.filters.checkOut).toBeUndefined();
    expect(merged.filters.fallback).toBeUndefined();
  });

  it("спальни переопределяются и очищаются, не трогая остальные фильтры", () => {
    const current = parseCatalogSearchParams(
      { area: "kata", bedrooms: "3" },
      { today: "2026-12-24", resolveArea: resolveAreaSlug },
    ).filters;
    const replaced = mergeAiSearch(
      current,
      normalizeAiResponse({ bedrooms: [2] }, { today: "2026-12-24" }),
    );
    expect(replaced.filters.areas).toEqual(["kata"]);
    expect(replaced.filters.bedrooms).toEqual([2]);
    expect(replaced.applied).toBe(true);
    expect(replaced.notices).toEqual([]);

    const cleared = mergeAiSearch(
      replaced.filters,
      normalizeAiResponse({ bedrooms: null }, { today: "2026-12-24" }),
    );
    expect(cleared.filters.bedrooms).toEqual([]);
    expect(cleared.filters.areas).toEqual(["kata"]);
    expect(cleared.applied).toBe(true);
  });

  it("исключение Патонга снимает fallback и убирает его из выбранных районов", () => {
    const current = parseCatalogSearchParams(
      {
        area: ["kata", "patong"],
        price_max: "100000",
        fallback: "patong",
      },
      { today: "2026-12-24", resolveArea: resolveAreaSlug },
    ).filters;
    const ai = normalizeAiResponse(
      { excluded_areas: ["patong"] },
      { today: "2026-12-24" },
    );
    const merged = mergeAiSearch(current, ai);
    expect(merged.filters.areas).toEqual(["kata"]);
    expect(merged.filters.fallback).toBeUndefined();
    expect(merged.filters.priceMax).toBe(100000);
    expect(merged.applied).toBe(true);
    expect(merged.changed).toBe(true);
    expect(merged.notices).toEqual([]);
  });

  it("исключение района без основного района очищает fallback и поясняет ограничение", () => {
    const current = parseCatalogSearchParams(
      { fallback: "patong" },
      { today: "2026-12-24", resolveArea: resolveAreaSlug },
    ).filters;
    const ai = normalizeAiResponse(
      { areas_primary: [], excluded_areas: ["patong"] },
      { today: "2026-12-24" },
    );
    const merged = mergeAiSearch(current, ai);
    expect(merged.filters.areas).toEqual([]);
    expect(merged.filters.fallback).toBeUndefined();
    expect(merged.applied).toBe(true);
    expect(merged.notices).toContain(
      "Исключить Патонг из общего списка нельзя — будут показаны все районы.",
    );
  });

  it("учитывает bedrooms и excluded_areas при «снять всё»", () => {
    const current = parseCatalogSearchParams(
      {
        area: "kata",
        bedrooms: "3",
        price_min: "50000",
        price_max: "100000",
        check_in: "2027-01-05",
        check_out: "2027-02-04",
        fallback: "patong",
        page: "3",
      },
      { today: "2026-12-24", resolveArea: resolveAreaSlug },
    ).filters;
    const normalized = normalizeAiResponse(
      {
        property_types: null,
        bedrooms: null,
        areas_primary: null,
        areas_fallback: null,
        price_min: null,
        price_max: null,
        check_in: null,
        check_out: null,
      },
      { today: "2026-12-24" },
    );
    const merged = mergeAiSearch(current, normalized);
    expect(merged.filters).toMatchObject({
      areas: [],
      propertyTypes: [],
      bedrooms: [],
      priceMin: undefined,
      priceMax: undefined,
      checkIn: undefined,
      checkOut: undefined,
      fallback: undefined,
      page: 1,
    });
    expect(merged.applied).toBe(true);
    expect(merged.changed).toBe(true);
  });

  it("директория содержит все слаги из golden", () => {
    const slugs = AREAS.map((a) => a.slug);
    for (const slug of ["surin", "bangtao", "kata", "karon", "patong"]) {
      expect(slugs).toContain(slug);
    }
  });
});
