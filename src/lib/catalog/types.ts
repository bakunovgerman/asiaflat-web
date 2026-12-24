import type { components } from "@/lib/api/schema";

export type ApiCard = components["schemas"]["Card"];
export type ApiDetail = components["schemas"]["Detail"];

export type ListingPropertyType = components["schemas"]["PropertyType"];

export interface ListingPhoto {
  idx: number;
  /** Только same-origin URL `/media/{unit_id}/{idx}`. */
  url: string;
}

export interface ListingCard {
  unitId: number;
  title: string;
  descriptionExcerpt: string | null;
  propertyType: ListingPropertyType;
  propertyTypeLabel: string;
  price: number;
  currency: "RUB";
  districtId: number;
  district: string;
  subdistrictId: number;
  subdistrict: string;
  bedrooms: number;
  bathrooms: number;
  floorArea: number;
  photoCount: number;
  photos: ListingPhoto[];
}

export interface NearbyPlace {
  name: string;
  distanceM: number;
  travelMinutes: number;
  travelMode: "walk" | "drive";
  latitude: number;
  longitude: number;
}

export type Furnishing = "fully_furnished" | "partly_furnished" | "unfurnished";
export type PetPolicy =
  "not_allowed" | "all_pets" | "dogs_allowed" | "cats_allowed" | "unknown";
export type AvailabilityStatus =
  "available_now" | "from_date" | "check_availability" | "unknown";

export interface ListingDetail extends ListingCard {
  description: string | null;
  landArea: number | null;
  floorNumber: number | null;
  totalFloors: number | null;
  furnishing: Furnishing | null;
  constructionYear: number | null;
  project: string | null;
  minLeaseMonths: number | null;
  petPolicy: PetPolicy;
  availabilityStatus: AvailabilityStatus;
  availabilityDate: string | null;
  depositAmount: number | null;
  depositCurrency: "RUB" | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  amenities: string[];
  views: string[];
  projectAmenities: string[];
  nearby: NearbyPlace[];
}

export interface FilterOption {
  value: number;
  label: string;
  count: number;
}

export interface PropertyTypeFilterOption {
  value: ListingPropertyType;
  label: string;
  count: number;
}

export interface FiltersView {
  districts: FilterOption[];
  subdistricts: (FilterOption & { districtId: number })[];
  propertyTypes: PropertyTypeFilterOption[];
  bedrooms: FilterOption[];
}

export interface ListingsPage {
  items: ListingCard[];
  total: number;
  page: number;
  pageSize: number;
}

/** Форма ответа /api/v1/filters (сырая). */
export interface RawFiltersResponse {
  districts: { value: number; label: string; count: number }[];
  subdistricts: {
    value: number;
    label: string;
    count: number;
    district_id: number;
  }[];
  property_types: {
    value: ListingPropertyType;
    label: string;
    count: number;
  }[];
  bedrooms: { value: number; label: string; count: number }[];
}
