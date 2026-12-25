import { describe, expect, it } from "vitest";

import {
  buildGoogleMapsAddressSearchUrl,
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsSearchUrl,
  buildYandexMapsAddressSearchUrl,
  buildYandexMapsUrl,
  normalizeCoordinates,
} from "./geo";

describe("geo", () => {
  it("принимает валидные координаты и отбрасывает некорректные", () => {
    expect(normalizeCoordinates(7.9123826, 98.3335797)).toEqual({
      latitude: 7.9123826,
      longitude: 98.3335797,
    });
    expect(normalizeCoordinates(91, 98.3)).toBeNull();
    expect(normalizeCoordinates(7.9, 181)).toBeNull();
    expect(normalizeCoordinates(Number.NaN, 98.3)).toBeNull();
    expect(normalizeCoordinates(undefined, undefined)).toBeNull();
  });

  it("строит ссылки на карты по координатам", () => {
    const coords = { latitude: 7.9123826, longitude: 98.3335797 };
    expect(buildGoogleMapsEmbedUrl(coords)).toBe(
      "https://www.google.com/maps?q=7.9123826%2C98.3335797&z=15&hl=ru&output=embed",
    );
    expect(buildGoogleMapsSearchUrl(coords)).toBe(
      "https://www.google.com/maps/search/?api=1&query=7.9123826%2C98.3335797",
    );
    expect(buildYandexMapsUrl(coords)).toBe(
      "https://yandex.ru/maps/?ll=98.3335797%2C7.9123826&pt=98.3335797%2C7.9123826&z=15",
    );
  });

  it("строит ссылки на поиск по адресу", () => {
    const address = "Wiset Rd, Rawai";
    expect(buildGoogleMapsAddressSearchUrl(address)).toContain(
      "query=Wiset%20Rd%2C%20Rawai",
    );
    expect(buildYandexMapsAddressSearchUrl(address)).toContain(
      "text=Wiset%20Rd%2C%20Rawai",
    );
  });
});
