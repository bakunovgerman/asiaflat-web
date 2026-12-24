import { NextResponse, type NextRequest } from "next/server";

import {
  ATTRIBUTION_COOKIE,
  COOKIE_MAX_AGE_SECONDS,
  SESSION_COOKIE,
  buildFirstTouchAttribution,
  isValidSessionKey,
  parseAttributionCookie,
  serializeAttribution,
} from "@/lib/cookies";
import { hex32 } from "@/lib/http";

function isSecure(request: NextRequest): boolean {
  const proto = request.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0]?.trim() === "https";
  return request.nextUrl.protocol === "https:";
}

export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const secure = isSecure(request);
  const cookieBase = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  };

  const existingSid = request.cookies.get(SESSION_COOKIE)?.value;
  if (!existingSid || !isValidSessionKey(existingSid)) {
    response.cookies.set(SESSION_COOKIE, hex32(), cookieBase);
  }

  const existingAttr = parseAttributionCookie(
    request.cookies.get(ATTRIBUTION_COOKIE)?.value,
  );
  if (!existingAttr) {
    const attribution = buildFirstTouchAttribution(
      request.nextUrl.pathname,
      request.nextUrl.searchParams,
      request.headers.get("referer"),
    );
    response.cookies.set(
      ATTRIBUTION_COOKIE,
      serializeAttribution(attribution),
      cookieBase,
    );
  }

  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return response;
}

export const config = {
  matcher: [
    "/((?!api|media|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\..*).*)",
  ],
};
