export interface Coordinates {
  latitude: number;
  longitude: number;
}

/** Проверяет координаты и отбрасывает NaN, null и выход за допустимые диапазоны. */
export function normalizeCoordinates(
  latitude: unknown,
  longitude: unknown,
): Coordinates | null {
  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return null;
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return null;
  }
  return { latitude, longitude };
}

export function buildGoogleMapsEmbedUrl(
  { latitude, longitude }: Coordinates,
  zoom = 15,
): string {
  const query = encodeURIComponent(`${latitude},${longitude}`);
  return `https://www.google.com/maps?q=${query}&z=${zoom}&hl=ru&output=embed`;
}

export function buildGoogleMapsSearchUrl({
  latitude,
  longitude,
}: Coordinates): string {
  const query = encodeURIComponent(`${latitude},${longitude}`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function buildYandexMapsUrl({
  latitude,
  longitude,
}: Coordinates): string {
  const point = encodeURIComponent(`${longitude},${latitude}`);
  return `https://yandex.ru/maps/?ll=${point}&pt=${point}&z=15`;
}

export function buildGoogleMapsAddressSearchUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

export function buildYandexMapsAddressSearchUrl(address: string): string {
  return `https://yandex.ru/maps/?text=${encodeURIComponent(address)}`;
}
