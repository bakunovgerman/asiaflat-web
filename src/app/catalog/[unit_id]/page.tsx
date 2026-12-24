import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import {
  DetailContent,
  DetailSkeleton,
} from "@/components/detail/detail-content";
import { getListingDetail } from "@/lib/catalog/data";
import { isListingNotFound } from "@/lib/catalog/load";
import { parseUnitId } from "@/lib/catalog/unit-id";
import { formatMonthlyPrice } from "@/lib/format";

export async function generateMetadata({
  params,
}: PageProps<"/catalog/[unit_id]">): Promise<Metadata> {
  const { unit_id } = await params;
  const unitId = parseUnitId(unit_id);
  if (unitId === null) {
    return { title: "Объявление не найдено" };
  }
  try {
    const listing = await getListingDetail(unitId);
    const description =
      listing.descriptionExcerpt ??
      (listing.description ? listing.description.slice(0, 160) : null) ??
      `${listing.propertyTypeLabel} в аренду: ${listing.district}, ${formatMonthlyPrice(listing.price)}`;
    return {
      title: listing.title,
      description,
      alternates: { canonical: `/catalog/${unitId}` },
      openGraph: {
        title: listing.title,
        description,
        type: "website",
      },
    };
  } catch (error) {
    if (isListingNotFound(error)) {
      notFound();
    }
    return { title: "Объявление" };
  }
}

export default function ListingPage({
  params,
  searchParams,
}: PageProps<"/catalog/[unit_id]">) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-20 sm:px-6 sm:pt-6 lg:px-8">
      <Suspense fallback={<DetailSkeleton />}>
        <DetailContent params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
