import { NextResponse, type NextRequest } from "next/server";

import { UpstreamError, upstreamPostJson } from "@/lib/api/upstream";
import {
  ATTRIBUTION_COOKIE,
  COOKIE_MAX_AGE_SECONDS,
  SESSION_COOKIE,
  buildFirstTouchAttribution,
  isValidSessionKey,
  parseAttributionCookie,
  safePagePath,
  serializeAttribution,
} from "@/lib/cookies";
import {
  clientIpFromHeaders,
  hex32,
  HttpError,
  isSameOriginRequest,
  jsonError,
  readJsonBody,
} from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import {
  eventSubmissionSchema,
  webEventPayloadSchema,
} from "@/lib/validation/events";

const NO_STORE = { "Cache-Control": "no-store" };

function isSecureRequest(request: NextRequest): boolean {
  const proto = request.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0]?.trim() === "https";
  return request.nextUrl.protocol === "https:";
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "Запрос отклонён.");
  }

  const ip = clientIpFromHeaders(request.headers);
  const limit = rateLimit(`events:${ip}`, 120, 60_000);
  if (!limit.ok) {
    return jsonError(429, "rate_limited", "Слишком много событий.");
  }

  let body: unknown;
  try {
    body = await readJsonBody(request);
  } catch (error) {
    if (error instanceof HttpError) {
      return jsonError(error.status, error.code, "Некорректное событие.");
    }
    return jsonError(400, "invalid_body", "Некорректное событие.");
  }

  const parsed = eventSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "validation_error", "Некорректное событие.");
  }

  let sessionKey = request.cookies.get(SESSION_COOKIE)?.value;
  const isNewSession = !sessionKey || !isValidSessionKey(sessionKey);
  if (isNewSession) {
    sessionKey = hex32();
  }

  const storedAttr = parseAttributionCookie(
    request.cookies.get(ATTRIBUTION_COOKIE)?.value,
  );
  const session =
    storedAttr ??
    buildFirstTouchAttribution(
      parsed.data.event.page_path
        ? safePagePath(parsed.data.event.page_path)
        : "/",
      new URLSearchParams(),
      null,
    );

  const payload = webEventPayloadSchema.safeParse({
    session_key: sessionKey,
    session,
    event: parsed.data.event,
  });
  if (!payload.success) {
    return jsonError(400, "validation_error", "Некорректное событие.");
  }

  try {
    const result = await upstreamPostJson<{ event?: unknown }>(
      "/api/v1/web/events",
      payload.data,
      8_000,
    );
    const response = NextResponse.json(
      { ok: true, event: result.data?.event ?? null },
      {
        status: result.status === 200 ? 200 : 201,
        headers: NO_STORE,
      },
    );
    const secure = isSecureRequest(request);
    if (isNewSession) {
      response.cookies.set(SESSION_COOKIE, sessionKey!, {
        httpOnly: true,
        sameSite: "lax",
        secure,
        path: "/",
        maxAge: COOKIE_MAX_AGE_SECONDS,
      });
    }
    if (!storedAttr) {
      response.cookies.set(ATTRIBUTION_COOKIE, serializeAttribution(session), {
        httpOnly: true,
        sameSite: "lax",
        secure,
        path: "/",
        maxAge: COOKIE_MAX_AGE_SECONDS,
      });
    }
    return response;
  } catch (error) {
    if (error instanceof UpstreamError) {
      return jsonError(503, "unavailable", "Аналитика временно недоступна.");
    }
    return jsonError(503, "unavailable", "Аналитика временно недоступна.");
  }
}
