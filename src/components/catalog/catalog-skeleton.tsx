import Link from "next/link";

import {
  CatalogHero,
  CatalogHeroSkeleton,
} from "@/components/catalog/catalog-hero";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";

export function CatalogSkeleton() {
  return (
    <div aria-busy="true" aria-label="Загрузка каталога">
      <CatalogHeroSkeleton />
      <div className="relative z-10 -mt-[18px] space-y-4 sm:-mt-36 md:-mt-[180px] lg:-mt-[205px]">
        <Skeleton className="h-[19rem] w-full rounded-3xl sm:h-52 lg:max-w-[70%]" />
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-5 w-48 rounded-lg" />
          <Skeleton className="h-10 w-44 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div
              key={index}
              className="overflow-hidden rounded-2xl border border-border bg-card"
            >
              <Skeleton className="aspect-[4/3] w-full rounded-none" />
              <div className="space-y-2.5 p-4">
                <Skeleton className="h-6 w-32" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only">Загружаем каталог…</span>
    </div>
  );
}

export function CatalogErrorView({ message }: { message: string }) {
  return (
    <div>
      <CatalogHero />
      <div className="relative z-10 -mt-[18px] sm:-mt-36 md:-mt-[180px] lg:-mt-[205px]">
        <div
          role="alert"
          className="space-y-3 rounded-3xl border border-border bg-card p-6 shadow-[0_24px_60px_-30px_rgba(20,58,50,0.35)] sm:p-8"
        >
          <h2 className="text-xl font-bold tracking-tight">
            Каталог временно недоступен
          </h2>
          <p className="text-sm text-muted-foreground">{message}</p>
          <Link
            href="/catalog"
            className={buttonVariants({
              variant: "outline",
              className: "mt-1 min-h-11 rounded-xl px-4",
            })}
          >
            Попробовать снова
          </Link>
        </div>
      </div>
    </div>
  );
}
