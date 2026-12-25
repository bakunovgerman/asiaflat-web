"use client";

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { trackUiClick } from "@/lib/analytics/client";
import type { UIElement } from "@/lib/validation/events";

interface TrackedLinkProps extends Omit<
  ComponentProps<typeof Link>,
  "onClick"
> {
  element: UIElement;
  unitId?: number;
  detail?: string;
  children: ReactNode;
}

export function TrackedLink({
  element,
  unitId,
  detail,
  children,
  ...props
}: TrackedLinkProps) {
  return (
    <Link {...props} onClick={() => trackUiClick(element, detail, unitId)}>
      {children}
    </Link>
  );
}
