import { MapPin } from "lucide-react";

import { TrackedLink } from "@/components/analytics/tracked-link";
import { BrandMark } from "@/components/brand/logo";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <TrackedLink
          href="/catalog"
          element="header_logo"
          className="inline-flex min-h-11 items-center gap-2.5 rounded-lg text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/20"
        >
          <BrandMark className="h-8 w-auto" />
          <span className="text-xl font-extrabold tracking-[-0.03em] sm:text-2xl">
            AsiaFlat
          </span>
        </TrackedLink>

        <nav
          aria-label="Основная навигация"
          className="flex items-center gap-4 sm:gap-8"
        >
          <TrackedLink
            href="/catalog"
            element="header_catalog"
            className="hidden min-h-11 items-center text-sm font-semibold text-foreground/80 underline-offset-4 transition hover:text-foreground hover:underline sm:inline-flex"
          >
            Каталог жилья
          </TrackedLink>
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground sm:text-sm">
            <MapPin
              className="size-4 shrink-0 text-foreground/70"
              aria-hidden="true"
            />
            Пхукет<span className="hidden sm:inline"> · цены в ₽/мес</span>
          </span>
        </nav>
      </div>
    </header>
  );
}
