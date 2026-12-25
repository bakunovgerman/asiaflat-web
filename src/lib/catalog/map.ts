import { normalizeCoordinates } from "@/lib/geo";

import type {
  ApiCard,
  ApiDetail,
  FiltersView,
  ListingCard,
  ListingDetail,
  NearbyPlace,
  RawFiltersResponse,
} from "./types";

/** Публичный URL фото. `unit_id` — единственный ключ ссылок. */
export function mediaUrl(unitId: number, idx: number): string {
  return `/media/${unitId}/${idx}`;
}

function mapPhotos(
  unitId: number,
  photos: ApiCard["photos"] | undefined,
): ListingCard["photos"] {
  if (!Array.isArray(photos)) return [];
  const seen = new Set<number>();
  const result: ListingCard["photos"] = [];
  for (const photo of photos) {
    if (
      !photo ||
      typeof photo.idx !== "number" ||
      !Number.isInteger(photo.idx) ||
      photo.idx < 0
    ) {
      continue;
    }
    if (seen.has(photo.idx)) continue;
    seen.add(photo.idx);
    // photo.path намеренно не читаем и не переносим в view-модель.
    result.push({ idx: photo.idx, url: mediaUrl(unitId, photo.idx) });
  }
  return result;
}

/** Удаляет абсолютные пути фото и приводит карточку к безопасной view-модели. */
export function mapListingCard(raw: ApiCard): ListingCard {
  return {
    unitId: raw.unit_id,
    title: raw.title,
    descriptionExcerpt: raw.description_excerpt ?? null,
    propertyType: raw.property_type,
    propertyTypeLabel: raw.property_type_label,
    price: raw.price,
    currency: raw.currency,
    districtId: raw.district_id,
    district: raw.district,
    subdistrictId: raw.subdistrict_id,
    subdistrict: raw.subdistrict,
    bedrooms: raw.bedrooms,
    bathrooms: raw.bathrooms,
    floorArea: raw.floor_area,
    photoCount: raw.photo_count,
    photos: mapPhotos(raw.unit_id, raw.photos),
  };
}

function cleanAddress(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (
    /^error\b/i.test(trimmed) ||
    /can't find project description template/i.test(trimmed)
  ) {
    return null;
  }
  return trimmed;
}

function mapNearby(raw: ApiDetail["nearby"]): NearbyPlace[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item.name === "string")
    .map((item) => ({
      name: item.name,
      distanceM: item.distance_m,
      travelMinutes: item.travel_minutes,
      travelMode: item.travel_mode === "drive" ? "drive" : "walk",
      latitude: item.latitude,
      longitude: item.longitude,
    }));
}

export function mapListingDetail(raw: ApiDetail): ListingDetail {
  const card = mapListingCard(raw);
  const coords = normalizeCoordinates(raw.latitude, raw.longitude);
  const furnishing =
    raw.furnishing === "fully_furnished" ||
    raw.furnishing === "partly_furnished" ||
    raw.furnishing === "unfurnished"
      ? raw.furnishing
      : null;
  return {
    ...card,
    description: raw.description ?? null,
    landArea: raw.land_area ?? null,
    floorNumber: raw.floor_number ?? null,
    totalFloors: raw.total_floors ?? null,
    furnishing,
    constructionYear: raw.construction_year ?? null,
    project: raw.project ?? null,
    minLeaseMonths: raw.min_lease_months ?? null,
    petPolicy: raw.pet_policy ?? "unknown",
    availabilityStatus: raw.availability_status ?? "unknown",
    availabilityDate: raw.availability_date ?? null,
    depositAmount: raw.deposit_amount ?? null,
    depositCurrency: raw.deposit_currency ?? null,
    address: cleanAddress(raw.address),
    latitude: coords?.latitude ?? null,
    longitude: coords?.longitude ?? null,
    amenities: Array.isArray(raw.amenities) ? [...raw.amenities] : [],
    views: Array.isArray(raw.views) ? [...raw.views] : [],
    projectAmenities: Array.isArray(raw.project_amenities)
      ? [...raw.project_amenities]
      : [],
    nearby: mapNearby(raw.nearby),
  };
}

export function mapFilters(raw: RawFiltersResponse): FiltersView {
  return {
    districts: (raw.districts ?? []).map((item) => ({
      value: item.value,
      label: item.label,
      count: item.count,
    })),
    subdistricts: (raw.subdistricts ?? []).map((item) => ({
      value: item.value,
      label: item.label,
      count: item.count,
      districtId: item.district_id,
    })),
    propertyTypes: (raw.property_types ?? []).map((item) => ({
      value: item.value,
      label: item.label,
      count: item.count,
    })),
    bedrooms: (raw.bedrooms ?? []).map((item) => ({
      value: item.value,
      label: item.label,
      count: item.count,
    })),
  };
}
