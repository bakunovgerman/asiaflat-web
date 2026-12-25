import { Bath, BedDouble, MapPin, Ruler } from "lucide-react";

import { TrackedLink } from "@/components/analytics/tracked-link";
import { PhotoCarousel } from "@/components/catalog/photo-carousel";
import { Badge } from "@/components/ui/badge";
import type { ListingCard } from "@/lib/catalog/types";
import { formatArea, formatMonthlyPrice } from "@/lib/format";
import { formatBedroomsLabel } from "@/lib/locations";

interface ListingCardViewProps {
  listing: ListingCard;
  href: string;
}

export function ListingCardView({ listing, href }: ListingCardViewProps) {
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-foreground/15 hover:shadow-md">
      <TrackedLink
        href={href}
        element="listing_card"
        unitId={listing.unitId}
        className="flex h-full flex-col focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        aria-label={`${listing.title}, ${formatMonthlyPrice(listing.price)}`}
      >
        <div className="relative">
          <PhotoCarousel
            unitId={listing.unitId}
            photos={listing.photos}
            alt={listing.title}
            sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, (max-width: 1279px) 33vw, 25vw"
            showArrows={false}
          />
          <Badge className="absolute top-3 left-3 h-6 rounded-full bg-card/95 px-2.5 text-xs font-semibold text-foreground shadow-sm backdrop-blur-sm hover:bg-card/95">
            {listing.propertyTypeLabel}
          </Badge>
        </div>

        <div className="flex flex-1 flex-col gap-1.5 p-4">
          <p className="text-xl font-bold tracking-tight text-foreground">
            {formatMonthlyPrice(listing.price)}
          </p>
          <h2 className="line-clamp-2 text-[0.9375rem] leading-snug font-semibold text-foreground">
            {listing.title}
          </h2>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />
            <span className="line-clamp-1">
              {listing.district}
              {listing.subdistrict && listing.subdistrict !== listing.district
                ? `, ${listing.subdistrict}`
                : ""}
            </span>
          </p>
          <ul className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-3 text-[0.8125rem] text-muted-foreground">
            <li className="flex items-center gap-1.5">
              <BedDouble className="size-4" aria-hidden="true" />
              {formatBedroomsLabel(listing.bedrooms)}
            </li>
            <li className="flex items-center gap-1.5">
              <Bath className="size-4" aria-hidden="true" />
              {listing.bathrooms}
            </li>
            <li className="flex items-center gap-1.5">
              <Ruler className="size-4" aria-hidden="true" />
              {formatArea(listing.floorArea)}
            </li>
          </ul>
        </div>
      </TrackedLink>
    </article>
  );
}
