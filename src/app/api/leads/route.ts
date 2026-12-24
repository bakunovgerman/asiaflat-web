import { NextResponse } from "next/server";

import { UpstreamError, upstreamPostJson } from "@/lib/api/upstream";
import { getManagerIds } from "@/lib/env";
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
  isEmptyFiltersPayload,
  leadSubmissionSchema,
  validateLeadDates,
} from "@/lib/validation/lead";
import { requestReceiptSchema } from "@/lib/validation/events";

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "Запрос отклонён.");
  }

  const ip = clientIpFromHeaders(request.headers);
  const limit = rateLimit(`leads:${ip}`, 30, 60_000);
  if (!limit.ok) {
    return jsonError(
      429,
      "rate_limited",
      "Слишком много попыток. Попробуйте позже.",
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
      return jsonError(error.status, error.code, "Проверьте данные формы.");
    }
    return jsonError(400, "invalid_body", "Проверьте данные формы.");
  }

  const parsed = leadSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "validation_error",
          message: "Проверьте имя, телефон и Telegram.",
        },
      },
      { status: 400, headers: NO_STORE },
    );
  }

  const data = parsed.data;
  // Honeypot: скрытое поле должно остаться пустым.
  if (data.website && data.website.trim() !== "") {
    return jsonError(400, "invalid_request", "Не удалось отправить заявку.");
  }

  const datesCheck = validateLeadDates(data.check_in, data.check_out);
  if (!datesCheck.ok) {
    return jsonError(
      datesCheck.status ?? 400,
      datesCheck.code ?? "invalid_dates",
      datesCheck.error ?? "Проверьте даты.",
    );
  }

  const managerIds = getManagerIds();
  if (managerIds.length === 0) {
    return jsonError(
      503,
      "service_unavailable",
      "Сервис заявок временно недоступен. Попробуйте позже.",
    );
  }

  const payload: Record<string, unknown> = {
    name: data.name,
    phone: data.phone,
    unit_id: data.unit_id,
    submission_key: data.submission_key,
    manager_ids: managerIds,
  };
  if (data.telegram_contact) {
    payload.telegram_contact = data.telegram_contact;
  }
  if (data.check_in && data.check_out) {
    payload.check_in = data.check_in;
    payload.check_out = data.check_out;
  }
  if (!isEmptyFiltersPayload(data.filters)) {
    payload.filters = data.filters;
  }

  try {
    const result = await upstreamPostJson<unknown>(
      "/api/v1/web/requests",
      payload,
      12_000,
    );
    const receipt = requestReceiptSchema.safeParse(result.data);
    if (!receipt.success) {
      return jsonError(
        503,
        "service_unavailable",
        "Сервис заявок временно недоступен. Попробуйте позже.",
      );
    }
    return NextResponse.json(
      {
        ok: true,
        receipt: receipt.data,
        next_submission_key: hex32(),
      },
      { status: 200, headers: NO_STORE },
    );
  } catch (error) {
    if (error instanceof UpstreamError) {
      if (error.code === "submission_conflict") {
        return jsonError(
          409,
          "submission_conflict",
          "Заявка с этими данными уже отправлялась. Обновите страницу и попробуйте снова.",
        );
      }
      if (error.code === "listing_not_found") {
        return jsonError(
          404,
          "listing_not_found",
          "Объявление больше недоступно.",
        );
      }
      if (error.code === "past_check_in") {
        return jsonError(
          400,
          "past_check_in",
          "Дата заезда уже прошла — укажите будущие даты.",
        );
      }
      if (error.code === "invalid_body" || error.status === 400) {
        return jsonError(400, "invalid_body", "Проверьте данные заявки.");
      }
      return jsonError(
        503,
        "service_unavailable",
        "Сервис временно недоступен. Попробуйте отправить заявку ещё раз чуть позже.",
      );
    }
    return jsonError(
      503,
      "service_unavailable",
      "Сервис временно недоступен. Попробуйте отправить заявку ещё раз чуть позже.",
    );
  }
}
