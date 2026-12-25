import { NextResponse } from "next/server";

import { searchWithDeepSeek, DeepSeekError } from "@/lib/ai/deepseek";
import { mergeAiSearch } from "@/lib/ai/merge";
import { aiSearchRequestSchema, parseAiCurrentFilters } from "@/lib/ai/request";
import { buildAiRecognized, type AiSearchOutcome } from "@/lib/ai/schema";
import { phuketToday } from "@/lib/dates";
import {
  clientIpFromHeaders,
  isSameOriginRequest,
  jsonError,
  readJsonBody,
  HttpError,
} from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "Запрос отклонён.");
  }

  const ip = clientIpFromHeaders(request.headers);
  const limit = rateLimit(`ai:${ip}`, 20, 60_000);
  if (!limit.ok) {
    return jsonError(
      429,
      "rate_limited",
      "Слишком много запросов. Попробуйте позже.",
      {
        retry_after: limit.retryAfterSeconds,
      },
    );
  }

  let body: unknown;
  try {
    body = await readJsonBody(request);
  } catch (error) {
    if (error instanceof HttpError) {
      return jsonError(error.status, error.code, "Некорректный запрос.");
    }
    return jsonError(400, "invalid_body", "Некорректный запрос.");
  }

  const parsed = aiSearchRequestSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    if (issue?.path[0] === "phrase" && issue.code === "too_small") {
      return jsonError(400, "invalid_request", "Опишите, какое жильё ищете.");
    }
    if (issue?.path[0] === "phrase" && issue.code === "too_big") {
      return jsonError(
        400,
        "invalid_request",
        "Опишите запрос короче и попробуйте ещё раз.",
      );
    }
    return jsonError(400, "invalid_request", "Некорректный запрос.");
  }

  const currentFilters = parseAiCurrentFilters(parsed.data.currentFilters);

  try {
    const normalized = await searchWithDeepSeek(
      parsed.data.phrase,
      phuketToday(),
    );

    if (!normalized.touched) {
      return NextResponse.json({
        ok: true,
        outcome: "failed" satisfies AiSearchOutcome,
        filters: currentFilters,
        notices: [
          "Не удалось выделить конкретные условия. Попробуйте описать иначе или используйте фильтры.",
        ],
        ai_notice_codes: ["no_conditions"],
        ai_applied: [],
        unsupported_conditions: [],
      });
    }

    const merged = mergeAiSearch(currentFilters, normalized);
    let outcome: AiSearchOutcome;
    if (!merged.applied) {
      outcome = "partial";
    } else if (
      normalized.unsupportedConditions.length === 0 &&
      merged.notices.length === 0
    ) {
      outcome = "applied";
    } else {
      outcome = "partial";
    }
    const recognized = buildAiRecognized(normalized);

    return NextResponse.json({
      ok: true,
      outcome,
      filters: merged.filters,
      notices: merged.notices,
      ai_notice_codes: merged.noticeCodes,
      ai_applied: merged.appliedFields,
      ...(recognized ? { ai_recognized: recognized } : {}),
      unsupported_conditions: normalized.unsupportedConditions,
    });
  } catch (error) {
    if (error instanceof DeepSeekError) {
      const status = error.code === "invalid_response" ? 502 : 503;
      return jsonError(
        status,
        error.code === "invalid_response"
          ? "ai_invalid_response"
          : "ai_unavailable",
        "ИИ-поиск сейчас недоступен. Текущая выдача сохранена — используйте фильтры.",
      );
    }
    return jsonError(
      503,
      "ai_unavailable",
      "ИИ-поиск сейчас недоступен. Текущая выдача сохранена — используйте фильтры.",
    );
  }
}
