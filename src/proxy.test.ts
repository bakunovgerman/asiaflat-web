// @vitest-environment node
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";

import { proxy } from "./proxy";
import { buildEventRequest, createEventId } from "@/lib/analytics/client";
import { shouldTrackOnce, resetTrackDedupe } from "@/lib/analytics/dedupe";
import { parseAttributionCookie } from "@/lib/cookies";
import { rateLimit, resetRateLimits } from "@/lib/rate-limit";

describe("proxy cookies and first-touch attribution", () => {
  it("ставит httpOnly cookie sid и first-touch атрибуцию", () => {
    const request = new NextRequest(
      "http://localhost/catalog?utm_source=google&yclid=abc",
      { headers: { referer: "https://ya.ru/" } },
    );
    const response = proxy(request);
    const sid = response.cookies.get("thainest_sid");
    expect(sid?.value).toMatch(/^[a-f0-9]{32}$/);
    expect(sid?.httpOnly).toBe(true);
    expect(sid?.sameSite).toBe("lax");
    expect(sid?.secure).toBe(false);
    const attr = response.cookies.get("thainest_attr");
    expect(attr?.httpOnly).toBe(true);
    const parsed = parseAttributionCookie(attr?.value);
    expect(parsed).toMatchObject({
      landing_path: "/catalog",
      utm_source: "google",
      yclid: "abc",
      referrer: "https://ya.ru/",
    });
  });

  it("не перезаписывает существующие sid и атрибуцию", () => {
    const sid = "a".repeat(32);
    const attr = encodeURIComponent(
      JSON.stringify({ landing_path: "/first", utm_source: "old" }),
    );
    const request = new NextRequest("http://localhost/catalog?utm_source=new", {
      headers: { cookie: `thainest_sid=${sid}; thainest_attr=${attr}` },
    });
    const response = proxy(request);
    expect(response.cookies.get("thainest_sid")).toBeUndefined();
    expect(response.cookies.get("thainest_attr")).toBeUndefined();
  });
});

describe("analytics client helpers", () => {
  it("event_id — 32 hex, payload без ПДн", () => {
    expect(createEventId()).toMatch(/^[a-f0-9]{32}$/);
    const id = createEventId();
    const built = buildEventRequest(
      {
        event_type: "search",
        search_mode: "manual",
        result_count: 5,
        filters: { subdistrict_ids: [5], sort: "price_asc" },
      },
      id,
      "/catalog",
    );
    expect(built.event.event_id).toBe(id);
    expect(built.event.page_path).toBe("/catalog");
    expect(Object.keys(built.event).sort()).toEqual([
      "event_id",
      "event_type",
      "filters",
      "page_path",
      "result_count",
      "search_mode",
    ]);

    const extended = buildEventRequest(
      {
        event_type: "ai_search",
        ai_outcome: "partial",
        filters: { price_max: 80000 },
        check_in: "2027-01-05",
        check_out: "2027-02-04",
        fallback: "patong",
        page: 1,
        page_size: 20,
        ai_recognized: { areas_primary: ["kata"], price_max: 80000 },
        ai_applied: ["subdistrict_ids", "price_max"],
        ai_unsupported_conditions: ["вид на море"],
        ai_notice_codes: ["dates_past"],
      },
      id,
      "/catalog",
    );
    expect(extended.event).toMatchObject({
      event_type: "ai_search",
      ai_outcome: "partial",
      check_in: "2027-01-05",
      check_out: "2027-02-04",
      fallback: "patong",
      page: 1,
      page_size: 20,
      ai_applied: ["subdistrict_ids", "price_max"],
      ai_unsupported_conditions: ["вид на море"],
      ai_notice_codes: ["dates_past"],
    });
    expect(JSON.stringify(extended.event)).not.toContain("phone");

    const click = buildEventRequest(
      {
        event_type: "ui_click",
        ui_element: "messenger_telegram",
        unit_id: 1001,
        ui_detail: "sort=price_desc",
      },
      id,
      "/catalog/1001",
    );
    expect(click.event).toMatchObject({
      event_type: "ui_click",
      ui_element: "messenger_telegram",
      unit_id: 1001,
      ui_detail: "sort=price_desc",
    });
  });

  it("dedupe подавляет повтор в пределах TTL", () => {
    resetTrackDedupe();
    expect(shouldTrackOnce("k", 1000)).toBe(true);
    expect(shouldTrackOnce("k", 1000)).toBe(false);
    expect(shouldTrackOnce("other", 1000)).toBe(true);
  });
});

describe("rate limit", () => {
  it("ограничивает число запросов в окне", () => {
    resetRateLimits();
    for (let i = 0; i < 3; i += 1) {
      expect(rateLimit("ip", 3, 1000, 100).ok).toBe(true);
    }
    const blocked = rateLimit("ip", 3, 1000, 200);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(rateLimit("ip", 3, 1000, 2000).ok).toBe(true);
  });
});
