import type { AiSearchOutcome } from "@/lib/ai/schema";
import type { SearchFiltersPayload } from "@/lib/search-params";
import type { EventInner, UIElement } from "@/lib/validation/events";

export type TrackableEvent = Omit<EventInner, "event_id" | "page_path"> & {
  page_path?: string;
};

export function createEventId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function buildEventRequest(
  input: TrackableEvent,
  eventId: string = createEventId(),
  pagePath?: string,
): { event: EventInner } {
  const event: EventInner = {
    event_id: eventId,
    event_type: input.event_type,
    page_path:
      input.page_path ??
      pagePath ??
      (typeof window !== "undefined" ? window.location.pathname : "/"),
  };
  if (input.unit_id !== undefined) event.unit_id = input.unit_id;
  if (input.request_id !== undefined) event.request_id = input.request_id;
  if (input.result_count !== undefined) event.result_count = input.result_count;
  if (input.search_mode !== undefined) event.search_mode = input.search_mode;
  if (input.ai_outcome !== undefined) event.ai_outcome = input.ai_outcome;
  if (input.filters !== undefined) event.filters = input.filters;
  if (input.check_in !== undefined) event.check_in = input.check_in;
  if (input.check_out !== undefined) event.check_out = input.check_out;
  if (input.fallback !== undefined) event.fallback = input.fallback;
  if (input.page !== undefined) event.page = input.page;
  if (input.page_size !== undefined) event.page_size = input.page_size;
  if (input.ai_recognized !== undefined) {
    event.ai_recognized = input.ai_recognized;
  }
  if (input.ai_applied !== undefined) event.ai_applied = input.ai_applied;
  if (input.ai_unsupported_conditions !== undefined) {
    event.ai_unsupported_conditions = input.ai_unsupported_conditions;
  }
  if (input.ai_notice_codes !== undefined) {
    event.ai_notice_codes = input.ai_notice_codes;
  }
  if (input.ai_error_code !== undefined) {
    event.ai_error_code = input.ai_error_code;
  }
  if (input.ui_element !== undefined) event.ui_element = input.ui_element;
  if (input.ui_detail !== undefined) event.ui_detail = input.ui_detail;
  return { event };
}

/**
 * Отправляет событие в same-origin BFF. Никогда не бросает и не ломает UI;
 * event_id стабилен между ретраями.
 */
export async function trackEvent(input: TrackableEvent): Promise<void> {
  if (typeof window === "undefined") return;
  const eventId = createEventId();
  const body = JSON.stringify(buildEventRequest(input, eventId));

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        credentials: "same-origin",
        keepalive: true,
      });
      if (response.status < 500) return;
    } catch {
      // network error — попробуем ещё раз с тем же event_id
    }
    if (attempt === 0) await sleep(600);
  }
}

export function track(input: TrackableEvent): void {
  void trackEvent(input).catch(() => undefined);
}

export function trackUiClick(
  element: UIElement,
  detail?: string,
  unitId?: number,
): void {
  const trimmed = detail?.trim().slice(0, 64);
  track({
    event_type: "ui_click",
    ui_element: element,
    ...(trimmed ? { ui_detail: trimmed } : {}),
    ...(unitId !== undefined ? { unit_id: unitId } : {}),
  });
}

export function filtersForEvent(
  payload: SearchFiltersPayload | undefined,
): SearchFiltersPayload | undefined {
  if (!payload) return undefined;
  return payload;
}

export function outcomeForEvent(outcome: AiSearchOutcome): AiSearchOutcome {
  return outcome;
}
