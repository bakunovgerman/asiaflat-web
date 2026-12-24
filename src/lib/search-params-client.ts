"use client";

import {
  parseAsInteger,
  parseAsNativeArrayOf,
  parseAsString,
  parseAsStringLiteral,
} from "nuqs";

export const catalogParsers = {
  area: parseAsNativeArrayOf(parseAsString),
  property_type: parseAsNativeArrayOf(parseAsString),
  bedrooms: parseAsNativeArrayOf(parseAsInteger),
  price_min: parseAsInteger,
  price_max: parseAsInteger,
  sort: parseAsStringLiteral(["price_asc", "price_desc"] as const).withDefault(
    "price_asc",
  ),
  page: parseAsInteger.withDefault(1),
  page_size: parseAsInteger.withDefault(20),
  check_in: parseAsString,
  check_out: parseAsString,
  fallback: parseAsString,
};
