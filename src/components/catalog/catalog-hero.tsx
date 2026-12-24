import Image from "next/image";

import { Skeleton } from "@/components/ui/skeleton";
import { CATALOG_SUBTITLE, CATALOG_TITLE } from "@/content/labels";

// Слева до 60% ширины hero — сплошной песочный цвет,
// ровно с 60% начинается плавный переход к фото (до 84%).
const HERO_GRADIENT =
  "linear-gradient(90deg, #FAF8F3 0%, #FAF8F3 60%, transparent 84%)";
const EDGE_FADE_GRADIENT =
  "linear-gradient(90deg, #FAF8F3 0%, rgba(250, 248, 243, 0.85) 10%, transparent 28%)";

const HERO_SECTION_CLASS =
  "relative isolate -mx-4 -mt-7 flex min-h-[216px] items-start overflow-hidden sm:-mx-6 sm:-mt-8 sm:min-h-[320px] sm:rounded-r-[16px] md:min-h-[340px] lg:-mx-8";

function HeroBackdrop() {
  return (
    <>
      <div
        aria-hidden="true"
        className="absolute inset-y-0 right-0 aspect-[1672/941]"
      >
        <Image
          src="/images/hero-pool.png"
          alt=""
          fill
          preload
          fetchPriority="high"
          sizes="(min-width: 768px) 604px, (min-width: 640px) 569px, 384px"
          className="object-cover object-[65%_center]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{ background: EDGE_FADE_GRADIENT }}
        />
      </div>
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{ background: HERO_GRADIENT }}
      />
    </>
  );
}

export function CatalogHero() {
  return (
    <section
      aria-labelledby="catalog-hero-title"
      className={HERO_SECTION_CLASS}
    >
      <HeroBackdrop />
      <div className="relative w-full px-4 pt-10 pb-6 sm:px-6 sm:pt-10 lg:px-8 lg:pt-8">
        <h1
          id="catalog-hero-title"
          className="max-w-[18rem] text-[2.25rem] leading-[1.05] font-extrabold tracking-[-0.035em] text-foreground sm:max-w-3xl sm:text-[2.5rem] lg:max-w-4xl lg:text-[2.625rem]"
        >
          {CATALOG_TITLE}
        </h1>
        <p className="mt-2.5 max-w-xl text-base text-muted-foreground sm:mt-2 sm:text-lg">
          {CATALOG_SUBTITLE}
        </p>
      </div>
    </section>
  );
}

export function CatalogHeroSkeleton() {
  return (
    <section aria-hidden="true" className={HERO_SECTION_CLASS}>
      <HeroBackdrop />
      <div className="relative w-full px-4 pt-10 pb-6 sm:px-6 sm:pt-10 lg:px-8 lg:pt-8">
        <Skeleton className="h-[6.75rem] w-full max-w-[18rem] rounded-xl sm:h-14 sm:max-w-xl" />
        <Skeleton className="mt-2.5 h-5 w-64 max-w-full rounded-lg sm:mt-2 sm:h-6 sm:w-80" />
      </div>
    </section>
  );
}
