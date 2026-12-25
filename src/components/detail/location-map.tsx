import { ExternalLink, MapPin } from "lucide-react";

import {
  buildGoogleMapsAddressSearchUrl,
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsSearchUrl,
  buildYandexMapsAddressSearchUrl,
  buildYandexMapsUrl,
  normalizeCoordinates,
} from "@/lib/geo";

const SECTION_CLASS =
  "space-y-3 rounded-2xl border border-border bg-card p-5 sm:p-6";
const MAP_LINK_CLASS =
  "inline-flex items-center gap-1.5 text-sm font-semibold text-foreground underline decoration-primary decoration-2 underline-offset-4";

export function LocationMap({
  latitude,
  longitude,
  address,
}: {
  latitude: number | null;
  longitude: number | null;
  address: string | null;
}) {
  const coords = normalizeCoordinates(latitude, longitude);
  const cleanAddress = address?.trim() || null;
  if (!coords && !cleanAddress) return null;

  const embedUrl = coords ? buildGoogleMapsEmbedUrl(coords) : null;
  const googleUrl = coords
    ? buildGoogleMapsSearchUrl(coords)
    : buildGoogleMapsAddressSearchUrl(cleanAddress!);
  const yandexUrl = coords
    ? buildYandexMapsUrl(coords)
    : buildYandexMapsAddressSearchUrl(cleanAddress!);
  const mapTitle = cleanAddress ?? "Расположение объявления";

  return (
    <section aria-labelledby="detail-location-title" className={SECTION_CLASS}>
      <h2
        id="detail-location-title"
        className="text-xl font-bold tracking-tight"
      >
        Расположение
      </h2>
      {cleanAddress ? (
        <p className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
          <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{cleanAddress}</span>
        </p>
      ) : null}
      {embedUrl ? (
        <div className="overflow-hidden rounded-xl border border-border bg-secondary">
          <iframe
            title={`Карта: ${mapTitle}`}
            src={embedUrl}
            className="block h-64 w-full border-0 sm:h-80"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        </div>
      ) : null}
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        <a
          href={googleUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={MAP_LINK_CLASS}
        >
          Google Карты
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
        <a
          href={yandexUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={MAP_LINK_CLASS}
        >
          Яндекс Карты
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
