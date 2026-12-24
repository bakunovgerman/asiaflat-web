"use client";

import { useEffect } from "react";

import { shouldTrackOnce } from "@/lib/analytics/dedupe";
import { track } from "@/lib/analytics/client";

export function ListingViewTracker({ unitId }: { unitId: number }) {
  useEffect(() => {
    if (!shouldTrackOnce(`listing_open:${unitId}`, 2000)) return;
    track({ event_type: "listing_open", unit_id: unitId });
  }, [unitId]);

  return null;
}
