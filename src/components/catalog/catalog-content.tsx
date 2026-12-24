import { io } from "next/cache";
import { SearchX } from "lucide-react";

import { CatalogHero } from "@/components/catalog/catalog-hero";
import { CatalogShell } from "@/components/catalog/catalog-shell";
import { ListingCardView } from "@/components/catalog/listing-card";
import { Pagination } from "@/components/catalog/pagination";
import { ScrollMemory } from "@/components/catalog/scroll-memory";
import { CatalogErrorView } from "@/components/catalog/catalog-skeleton";
import { EMPTY_CATALOG_TEXT, EMPTY_CATALOG_TITLE } from "@/content/labels";
import { formatCatalogLoadError, loadCatalogPage } from "@/lib/catalog/load";
import type { ListingCard } from "@/lib/catalog/types";
import { phuketToday } from "@/lib/dates";
import { resolveAreaSlug } from "@/lib/locations";
import {
  filtersToSearchParams,
  parseCatalogSearchParams,
  type CatalogFilters,
  type RawSearchParams,
} from "@/lib/search-params";

function ListingResults({
  listings,
  total,
  filters,
}: {
  listings: ListingCard[];
  total: number;
  filters: CatalogFilters;
}) {
  const query = filtersToSearchParams(filters).toString();

  if (listings.length === 0) {
    return (
      <div
        role="status"
        className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-card px-6 py-14 text-center"
      >
        <span className="flex size-12 items-center justify-center rounded-full bg-accent text-foreground">
          <SearchX className="size-5" aria-hidden="true" />
        </span>
        <h2 className="text-lg font-bold tracking-tight">
          {EMPTY_CATALOG_TITLE}
        </h2>
        <p className="max-w-md text-sm text-muted-foreground">
          {EMPTY_CATALOG_TEXT}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {listings.map((listing) => (
          <ListingCardView
            key={listing.unitId}
            listing={listing}
            href={`/catalog/${listing.unitId}${query ? `?${query}` : ""}`}
          />
        ))}
      </div>
      <Pagination filters={filters} total={total} />
    </div>
  );
}

export async function CatalogContent({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const raw = await searchParams;
  await io();
  const parsed = parseCatalogSearchParams(raw, {
    today: phuketToday(),
    resolveArea: resolveAreaSlug,
  });

  let data;
  try {
    data = await loadCatalogPage(parsed.filters);
  } catch (error) {
    return <CatalogErrorView message={formatCatalogLoadError(error)} />;
  }

  const initialMode = parsed.hasFilterParams ? "deeplink" : "manual";

  return (
    <div>
      <CatalogHero />

      <CatalogShell
        filters={parsed.filters}
        filtersView={data.filtersView}
        resultCount={data.total}
        isFallback={data.isFallback}
        fallbackMessage={data.fallbackMessage}
        dateNotice={parsed.dateNotice}
        initialSearchMode={initialMode}
      >
        <ListingResults
          listings={data.listings}
          total={data.total}
          filters={parsed.filters}
        />
      </CatalogShell>
      <ScrollMemory />
    </div>
  );
}
