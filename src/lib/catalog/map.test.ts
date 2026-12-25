import { describe, expect, it } from "vitest";

import { mapFilters, mapListingCard, mapListingDetail, mediaUrl } from "./map";
import type { ApiCard, ApiDetail, RawFiltersResponse } from "./types";

const rawCard: ApiCard = {
  unit_id: 12345,
  title: "Апартаменты у моря",
  description_excerpt: "Светлые апартаменты",
  property_type: "condo",
  property_type_label: "Кондо",
  price: 75000,
  currency: "RUB",
  district_id: 1,
  district: "Ката",
  subdistrict_id: 5,
  subdistrict: "Ката",
  bedrooms: 1,
  bathrooms: 1,
  floor_area: 40,
  photo_count: 8,
  photos: [
    { idx: 0, path: "/srv/fazwaz/images/12345/0.webp" },
    { idx: 2, path: "/srv/fazwaz/images/12345/2.webp" },
  ],
};

describe("catalog mapping (no /srv paths leak)", () => {
  it("заменяет photos[].path на /media/{unit_id}/{idx}", () => {
    const mapped = mapListingCard(rawCard);
    expect(mapped.photos).toEqual([
      { idx: 0, url: "/media/12345/0" },
      { idx: 2, url: "/media/12345/2" },
    ]);
    const json = JSON.stringify(mapped);
    expect(json).not.toContain("/srv/");
    expect(json).not.toContain("path");
    expect(mediaUrl(12345, 2)).toBe("/media/12345/2");
  });

  it("сохраняет null-поля детальной карточки, не выдумывая значения", () => {
    const rawDetail: ApiDetail = {
      ...rawCard,
      description: null,
      land_area: null,
      floor_number: null,
      total_floors: null,
      furnishing: null,
      construction_year: null,
      project: null,
      min_lease_months: null,
      pet_policy: "unknown",
      availability_status: "check_availability",
      availability_date: null,
      deposit_amount: null,
      deposit_currency: null,
      address: null,
      latitude: 7.8,
      longitude: 98.3,
      amenities: ["Бассейн"],
      views: [],
      project_amenities: [],
      nearby: [
        {
          name: "Пляж Ката",
          distance_m: 400,
          travel_minutes: 5,
          travel_mode: "walk",
          latitude: 7.8,
          longitude: 98.3,
        },
      ],
    };
    const mapped = mapListingDetail(rawDetail);
    expect(mapped.description).toBeNull();
    expect(mapped.depositAmount).toBeNull();
    expect(mapped.furnishing).toBeNull();
    expect(mapped.amenities).toEqual(["Бассейн"]);
    expect(mapped.nearby[0]).toMatchObject({
      name: "Пляж Ката",
      distanceM: 400,
      travelMode: "walk",
    });
    expect(JSON.stringify(mapped)).not.toContain("/srv/");
  });

  it("отбрасывает адрес-ошибку парсера", () => {
    const rawDetail: ApiDetail = {
      ...rawCard,
      description: null,
      land_area: null,
      floor_number: null,
      total_floors: null,
      furnishing: null,
      construction_year: null,
      project: "Moana House",
      min_lease_months: null,
      pet_policy: "unknown",
      availability_status: "unknown",
      availability_date: null,
      deposit_amount: null,
      deposit_currency: null,
      address: "Error:Can't find project description template!",
      latitude: undefined,
      longitude: undefined,
      amenities: [],
      views: [],
      project_amenities: [],
      nearby: [],
    };
    expect(mapListingDetail(rawDetail).address).toBeNull();
    expect(
      mapListingDetail({ ...rawDetail, address: "  Wiset Rd, Rawai  " })
        .address,
    ).toBe("Wiset Rd, Rawai");
  });

  it("маппит фасеты фильтров", () => {
    const raw: RawFiltersResponse = {
      districts: [{ value: 1, label: "Ката", count: 10 }],
      subdistricts: [{ value: 5, label: "Ката", count: 7, district_id: 1 }],
      property_types: [{ value: "condo", label: "Кондо", count: 4 }],
      bedrooms: [{ value: 0, label: "Студия", count: 2 }],
    };
    const mapped = mapFilters(raw);
    expect(mapped.subdistricts[0]?.districtId).toBe(1);
    expect(mapped.propertyTypes[0]?.value).toBe("condo");
  });
});
