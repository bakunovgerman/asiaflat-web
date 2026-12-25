import Link from "next/link";
import { io } from "next/cache";
import { hex32 } from "@/lib/http";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin, PawPrint } from "lucide-react";

import { ListingViewTracker } from "@/components/analytics/listing-view-tracker";
import { TrackedLink } from "@/components/analytics/tracked-link";
import { PhotoCarousel } from "@/components/catalog/photo-carousel";
import { LeadForm } from "@/components/detail/lead-form";
import { LocationMap } from "@/components/detail/location-map";
import { Badge } from "@/components/ui/badge";
import {
  AVAILABILITY_LABELS,
  FURNISHING_LABELS,
  PET_POLICY_LABELS,
  TRAVEL_MODE_LABELS,
} from "@/content/labels";
import { getListingDetail } from "@/lib/catalog/data";
import { isListingNotFound } from "@/lib/catalog/load";
import type { ListingDetail } from "@/lib/catalog/types";
import { parseUnitId } from "@/lib/catalog/unit-id";
import { formatDateLong, formatDateRange, phuketToday } from "@/lib/dates";
import {
  formatArea,
  formatDistance,
  formatMonthlyPrice,
  formatNumber,
  formatRub,
} from "@/lib/format";
import { formatBedroomsLabel, resolveAreaSlug } from "@/lib/locations";
import {
  filtersToQueryString,
  parseCatalogSearchParams,
  toSearchFiltersPayload,
  type RawSearchParams,
} from "@/lib/search-params";

const SECTION_CLASS =
  "space-y-3 rounded-2xl border border-border bg-card p-5 sm:p-6";
const TAG_CLASS =
  "rounded-full bg-secondary px-3.5 py-1.5 text-sm text-foreground";

function SpecRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-semibold text-foreground">{children}</dd>
    </div>
  );
}

function SummaryCard({
  listing,
  unitId,
  checkIn,
  checkOut,
  filters,
  submissionKey,
}: {
  listing: ListingDetail;
  unitId: number;
  checkIn?: string;
  checkOut?: string;
  filters?: ReturnType<typeof toSearchFiltersPayload>;
  submissionKey: string;
}) {
  const showDeposit =
    listing.depositAmount !== null &&
    (listing.depositCurrency === "RUB" || listing.depositCurrency === null);
  const availability =
    listing.availabilityStatus === "from_date" && listing.availabilityDate
      ? `Доступно с ${formatDateLong(listing.availabilityDate)}`
      : AVAILABILITY_LABELS[listing.availabilityStatus];

  return (
    <div className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-[0_20px_45px_-32px_rgba(20,58,50,0.35)] sm:p-6">
      <div className="space-y-2">
        <p className="text-[1.75rem] leading-none font-extrabold tracking-tight text-foreground sm:text-3xl">
          {formatMonthlyPrice(listing.price)}
        </p>
        <p className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
          <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            {listing.district}
            {listing.subdistrict && listing.subdistrict !== listing.district
              ? `, ${listing.subdistrict}`
              : ""}
            {listing.address ? ` · ${listing.address}` : ""}
          </span>
        </p>
      </div>

      <dl className="divide-y divide-border/70 border-y border-border/70">
        <SpecRow label="Тип жилья">{listing.propertyTypeLabel}</SpecRow>
        <SpecRow label="Спальни">
          {formatBedroomsLabel(listing.bedrooms)}
        </SpecRow>
        <SpecRow label="Санузлы">{listing.bathrooms}</SpecRow>
        <SpecRow label="Площадь">{formatArea(listing.floorArea)}</SpecRow>
        {listing.landArea !== null ? (
          <SpecRow label="Участок">{formatArea(listing.landArea)}</SpecRow>
        ) : null}
        {listing.floorNumber !== null ? (
          <SpecRow label="Этаж">
            {listing.totalFloors
              ? `${listing.floorNumber} из ${listing.totalFloors}`
              : listing.floorNumber}
          </SpecRow>
        ) : null}
        {listing.furnishing !== null ? (
          <SpecRow label="Меблировка">
            {FURNISHING_LABELS[listing.furnishing]}
          </SpecRow>
        ) : null}
        {listing.project ? (
          <SpecRow label="Проект">{listing.project}</SpecRow>
        ) : null}
        {listing.constructionYear !== null ? (
          <SpecRow label="Год постройки">{listing.constructionYear}</SpecRow>
        ) : null}
        {listing.minLeaseMonths !== null ? (
          <SpecRow label="Минимальный срок">
            {listing.minLeaseMonths} мес.
          </SpecRow>
        ) : null}
        <SpecRow label="Доступность">{availability}</SpecRow>
        {showDeposit ? (
          <SpecRow label="Депозит">{formatRub(listing.depositAmount!)}</SpecRow>
        ) : null}
        {listing.petPolicy !== "unknown" ? (
          <SpecRow label="Питомцы">
            <span className="inline-flex items-center gap-1.5">
              <PawPrint className="size-3.5" aria-hidden="true" />
              {PET_POLICY_LABELS[listing.petPolicy]}
            </span>
          </SpecRow>
        ) : null}
      </dl>

      <LeadForm
        unitId={unitId}
        listingTitle={listing.title}
        monthlyPrice={listing.price}
        submissionKey={submissionKey}
        checkIn={checkIn}
        checkOut={checkOut}
        filters={filters}
      />
      <p className="text-xs leading-relaxed text-muted-foreground">
        Заявка не является бронированием: менеджер уточнит доступность и
        условия.
      </p>
    </div>
  );
}

export async function DetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ unit_id: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { unit_id } = await params;
  const unitId = parseUnitId(unit_id);
  if (unitId === null) notFound();

  await io();
  const parsed = parseCatalogSearchParams(await searchParams, {
    today: phuketToday(),
    resolveArea: resolveAreaSlug,
  });

  let listing: ListingDetail;
  try {
    listing = await getListingDetail(unitId);
  } catch (error) {
    if (isListingNotFound(error)) {
      notFound();
    }
    return (
      <div
        role="alert"
        className="rounded-2xl border border-border bg-card p-6 sm:p-8"
      >
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
          Объявление временно недоступно
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Не удалось загрузить карточку. Попробуйте вернуться в каталог и
          открыть её позже.
        </p>
        <Link
          href={`/catalog${filtersToQueryString(parsed.filters)}`}
          className="mt-5 inline-flex text-sm font-semibold text-foreground underline decoration-primary decoration-2 underline-offset-4"
        >
          Вернуться в каталог
        </Link>
      </div>
    );
  }

  const backHref = `/catalog${filtersToQueryString(parsed.filters)}`;
  const checkIn = parsed.filters.checkIn;
  const checkOut = parsed.filters.checkOut;
  const hasFilters =
    parsed.filters.areas.length > 0 ||
    parsed.filters.propertyTypes.length > 0 ||
    parsed.filters.bedrooms.length > 0 ||
    parsed.filters.priceMin !== undefined ||
    parsed.filters.priceMax !== undefined;
  const filtersPayload = hasFilters
    ? toSearchFiltersPayload(parsed.filters)
    : undefined;
  const submissionKey = hex32();

  return (
    <article className="space-y-5">
      <ListingViewTracker unitId={listing.unitId} />

      <div>
        <TrackedLink
          href={backHref}
          element="listing_back"
          unitId={listing.unitId}
          className="-ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-sm font-medium text-muted-foreground transition hover:text-foreground md:min-h-9"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />К каталогу
        </TrackedLink>
      </div>

      <header className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="secondary"
            className="h-6 rounded-full bg-accent px-3 text-xs font-semibold text-foreground"
          >
            {listing.propertyTypeLabel}
          </Badge>
          {parsed.filters.areas.length > 0 ? (
            <Badge
              variant="outline"
              className="h-6 rounded-full bg-card px-3 text-xs text-muted-foreground"
            >
              Поиск с фильтрами сохранён
            </Badge>
          ) : null}
        </div>
        <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-[-0.025em] text-foreground sm:text-4xl">
          {listing.title}
        </h1>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground sm:text-[0.9375rem]">
          <MapPin className="size-4 shrink-0" aria-hidden="true" />
          {listing.district}
          {listing.subdistrict && listing.subdistrict !== listing.district
            ? `, ${listing.subdistrict}`
            : ""}
        </p>
        {checkIn && checkOut ? (
          <p className="inline-flex rounded-full border border-border bg-card px-3.5 py-1.5 text-xs text-muted-foreground">
            {formatDateRange(checkIn, checkOut)} · срок и доступность уточнит
            менеджер
          </p>
        ) : null}
        {parsed.notices.length > 0 ? (
          <p
            role="status"
            className="rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm"
          >
            {parsed.notices.join(" ")}
          </p>
        ) : null}
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="order-1 min-w-0 lg:col-start-1 lg:row-start-1">
          <PhotoCarousel
            unitId={listing.unitId}
            photos={listing.photos}
            alt={listing.title}
            sizes="(max-width: 1023px) 100vw, 60vw"
            aspectClassName="aspect-[4/3] sm:aspect-[16/10]"
            frameClassName="rounded-2xl border border-border"
            showThumbnails
            priority
          />
        </div>

        <aside className="order-2 min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="lg:sticky lg:top-20">
            <SummaryCard
              listing={listing}
              unitId={listing.unitId}
              checkIn={checkIn}
              checkOut={checkOut}
              filters={filtersPayload}
              submissionKey={submissionKey}
            />
          </div>
        </aside>

        <div className="order-3 min-w-0 space-y-5 lg:col-start-1 lg:row-start-2">
          {listing.description ? (
            <section
              aria-labelledby="detail-description-title"
              className={SECTION_CLASS}
            >
              <h2
                id="detail-description-title"
                className="text-xl font-bold tracking-tight"
              >
                Описание
              </h2>
              <p className="text-[0.9375rem] leading-relaxed whitespace-pre-line text-foreground/90">
                {listing.description}
              </p>
            </section>
          ) : null}

          {listing.amenities.length > 0 ? (
            <section
              aria-labelledby="detail-amenities-title"
              className={SECTION_CLASS}
            >
              <h2
                id="detail-amenities-title"
                className="text-xl font-bold tracking-tight"
              >
                Удобства
              </h2>
              <ul className="flex flex-wrap gap-2">
                {listing.amenities.map((item) => (
                  <li key={item} className={TAG_CLASS}>
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {listing.views.length > 0 ? (
            <section
              aria-labelledby="detail-views-title"
              className={SECTION_CLASS}
            >
              <h2
                id="detail-views-title"
                className="text-xl font-bold tracking-tight"
              >
                Виды
              </h2>
              <ul className="flex flex-wrap gap-2">
                {listing.views.map((item) => (
                  <li key={item} className={TAG_CLASS}>
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {listing.projectAmenities.length > 0 ? (
            <section
              aria-labelledby="detail-project-amenities-title"
              className={SECTION_CLASS}
            >
              <h2
                id="detail-project-amenities-title"
                className="text-xl font-bold tracking-tight"
              >
                Инфраструктура проекта
              </h2>
              <ul className="flex flex-wrap gap-2">
                {listing.projectAmenities.map((item) => (
                  <li key={item} className={TAG_CLASS}>
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <LocationMap
            latitude={listing.latitude}
            longitude={listing.longitude}
            address={listing.address}
          />

          {listing.nearby.length > 0 ? (
            <section
              aria-labelledby="detail-nearby-title"
              className={SECTION_CLASS}
            >
              <h2
                id="detail-nearby-title"
                className="text-xl font-bold tracking-tight"
              >
                Рядом
              </h2>
              <ul className="space-y-2.5 text-sm">
                {listing.nearby.map((place, index) => (
                  <li
                    key={`${place.name}-${index}`}
                    className="grid grid-cols-1 gap-x-6 gap-y-0.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
                  >
                    <span className="font-medium text-foreground">
                      {place.name}
                    </span>
                    <span className="text-muted-foreground sm:text-right">
                      {formatDistance(place.distanceM)} ·{" "}
                      {formatNumber(place.travelMinutes)} мин.{" "}
                      {TRAVEL_MODE_LABELS[place.travelMode]}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function DetailSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <div className="h-11 w-32 animate-pulse rounded-lg bg-secondary md:h-9" />
      <div className="space-y-2.5">
        <div className="h-6 w-20 animate-pulse rounded-full bg-secondary" />
        <div className="h-10 w-2/3 animate-pulse rounded-lg bg-secondary" />
        <div className="h-5 w-48 animate-pulse rounded-lg bg-secondary" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="aspect-[4/3] animate-pulse rounded-2xl bg-secondary sm:aspect-[16/10]" />
        <div className="h-96 animate-pulse rounded-2xl bg-secondary" />
      </div>
      <span className="sr-only">Загружаем объявление…</span>
    </div>
  );
}
