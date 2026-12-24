import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCatalogListings: vi.fn(),
  getCatalogFilters: vi.fn(),
}));

vi.mock("./data", () => ({
  CatalogUpstreamError: class CatalogUpstreamError extends Error {
    status: number;
    code: string;
    constructor(status: number, code: string) {
      super(code);
      this.status = status;
      this.code = code;
    }
  },
  getCatalogListings: mocks.getCatalogListings,
  getCatalogFilters: mocks.getCatalogFilters,
}));

import { decideFallback, FALLBACK_MESSAGE, loadCatalogPage } from "./load";
import { createEmptyFilters, type CatalogFilters } from "@/lib/search-params";

function filtersWith(overrides: Partial<CatalogFilters>): CatalogFilters {
  return { ...createEmptyFilters(), ...overrides };
}

const filtersView = {
  districts: [],
  subdistricts: [],
  propertyTypes: [],
  bedrooms: [],
};

describe("fallback C", () => {
  beforeEach(() => {
    mocks.getCatalogListings.mockReset();
    mocks.getCatalogFilters.mockReset();
    mocks.getCatalogFilters.mockResolvedValue(filtersView);
  });

  it("решение: основная выдача есть → Патонг не запрашивается", () => {
    expect(
      decideFallback({
        primaryTotal: 3,
        fallback: "patong",
        areas: ["kata"],
      }),
    ).toBe("none");
    expect(
      decideFallback({
        primaryTotal: 0,
        fallback: "patong",
        areas: ["kata"],
      }),
    ).toBe("try_fallback");
    expect(
      decideFallback({ primaryTotal: 0, fallback: undefined, areas: ["kata"] }),
    ).toBe("none");
    expect(
      decideFallback({
        primaryTotal: 0,
        fallback: "patong",
        areas: ["patong"],
      }),
    ).toBe("none");
  });

  it("основная выдача непустая → fallback-запрос не выполняется", async () => {
    mocks.getCatalogListings.mockResolvedValueOnce({
      items: [{ unitId: 1 }],
      total: 1,
      page: 1,
      pageSize: 20,
    });
    const data = await loadCatalogPage(
      filtersWith({ areas: ["kata"], fallback: "patong" }),
    );
    expect(data.isFallback).toBe(false);
    expect(data.total).toBe(1);
    expect(data.fallbackMessage).toBeUndefined();
    expect(mocks.getCatalogListings).toHaveBeenCalledTimes(1);
    expect(mocks.getCatalogListings).toHaveBeenCalledWith(
      expect.objectContaining({ areas: ["kata"] }),
      false,
    );
  });

  it("основная выдача пуста + fallback → показываем Патонг с сообщением", async () => {
    mocks.getCatalogListings
      .mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 })
      .mockResolvedValueOnce({
        items: [{ unitId: 99 }],
        total: 2,
        page: 1,
        pageSize: 20,
      });

    const data = await loadCatalogPage(
      filtersWith({ areas: ["kata"], fallback: "patong" }),
    );
    expect(mocks.getCatalogListings).toHaveBeenCalledTimes(2);
    expect(mocks.getCatalogListings.mock.calls[1]?.[1]).toBe(true);
    expect(data.isFallback).toBe(true);
    expect(data.total).toBe(2);
    expect(data.listings.map((item) => item.unitId)).toEqual([99]);
    expect(data.fallbackMessage).toBe(FALLBACK_MESSAGE);
    expect(mocks.getCatalogFilters).toHaveBeenCalledWith(
      expect.anything(),
      true,
    );
  });

  it("основная и fallback пусты → обычное пустое состояние", async () => {
    mocks.getCatalogListings
      .mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 })
      .mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 });
    const data = await loadCatalogPage(
      filtersWith({ areas: ["kata"], fallback: "patong" }),
    );
    expect(data.isFallback).toBe(false);
    expect(data.total).toBe(0);
    expect(data.listings).toEqual([]);
    expect(data.fallbackMessage).toBeUndefined();
  });
});
