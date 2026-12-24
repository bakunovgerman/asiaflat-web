import { Suspense } from "react";
import type { Metadata } from "next";

import { CatalogContent } from "@/components/catalog/catalog-content";
import { CatalogSkeleton } from "@/components/catalog/catalog-skeleton";

export const metadata: Metadata = {
  title: "Аренда жилья на Пхукете",
  description:
    "Каталог квартир, вилл и домов в аренду на Пхукете: цены в рублях, фото, районы, фильтры по бюджету и спальням.",
  alternates: { canonical: "/catalog" },
};

export default function CatalogPage({ searchParams }: PageProps<"/catalog">) {
  return (
    <main className="mx-auto w-full max-w-7xl px-4 pt-7 pb-20 sm:px-6 sm:pt-8 lg:px-8">
      <Suspense fallback={<CatalogSkeleton />}>
        <CatalogContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
