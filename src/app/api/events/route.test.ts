// @vitest-environment node
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

let POST: (request: NextRequest) => Promise<Response>;
const fetchMock = vi.fn();

describe("POST /api/events", () => {
  beforeAll(async () => {
    process.env.FAZWAZ_API_URL = "http://backend.test";
    process.env.FAZWAZ_MANAGER_IDS = "111";
    process.env.DEEPSEEK_API_KEY = "test-key";
    vi.resetModules();
    vi.stubGlobal("fetch", fetchMock);
    const route = await import("./route");
    POST = route.POST;
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  const event = {
    event_id: "c".repeat(32),
    event_type: "search",
    page_path: "/catalog",
    result_count: 12,
    search_mode: "manual",
    filters: { subdistrict_ids: [5], sort: "price_asc" },
  };

  function makeRequest(
    body: unknown,
    options: { cookie?: string; origin?: string } = {},
  ) {
    const headers: Record<string, string> = {
      origin: options.origin ?? "http://localhost",
      "content-type": "application/json",
    };
    if (options.cookie) headers.cookie = options.cookie;
    return new NextRequest("http://localhost/api/events", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
  }

  it("создаёт анонимную cookie thainest_sid и шлёт payload с first-touch атрибуцией", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ event: { id: 1 } }), {
        status: 201,
        headers: { "content-type": "application/json" },
      }),
    );

    const response = await POST(makeRequest({ event }));
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("no-store");

    const setCookies = response.headers.getSetCookie?.() ?? [
      response.headers.get("set-cookie") ?? "",
    ];
    const joined = setCookies.join("\n");
    expect(joined).toContain("thainest_sid=");
    expect(joined).toContain("HttpOnly");
    expect(joined).toMatch(/SameSite=lax/i);
    expect(joined).toContain("thainest_attr=");
    const sid = /thainest_sid=([a-f0-9]{32})/.exec(joined)?.[1];
    expect(sid).toMatch(/^[a-f0-9]{32}$/);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://backend.test/api/v1/web/events");
    const sent = JSON.parse(String(init.body)) as {
      session_key: string;
      session: { landing_path: string };
      event: Record<string, unknown>;
    };
    expect(sent.session_key).toBe(sid);
    expect(sent.session.landing_path).toBe("/catalog");
    expect(sent.event).toEqual(event);
    expect(JSON.stringify(sent)).not.toContain("phone");
    expect(JSON.stringify(sent)).not.toContain("name");
  });

  it("использует существующие cookie сессии и атрибуции", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ event: { id: 2 } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const sid = "b".repeat(32);
    const attr = encodeURIComponent(
      JSON.stringify({
        landing_path: "/landing",
        utm_source: "yandex",
        referrer: "https://ya.ru/",
      }),
    );
    const response = await POST(
      makeRequest(
        {
          event: {
            event_id: "d".repeat(32),
            event_type: "listing_open",
            unit_id: 42,
          },
        },
        { cookie: `thainest_sid=${sid}; thainest_attr=${attr}` },
      ),
    );
    expect(response.status).toBe(200);
    const setCookies = response.headers.getSetCookie?.() ?? [];
    expect(setCookies.join("\n")).not.toContain("thainest_sid=");

    const sent = JSON.parse(
      String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body),
    ) as {
      session_key: string;
      session: Record<string, string>;
      event: Record<string, unknown>;
    };
    expect(sent.session_key).toBe(sid);
    expect(sent.session).toMatchObject({
      landing_path: "/landing",
      utm_source: "yandex",
    });
    expect(sent.event).toMatchObject({
      event_type: "listing_open",
      unit_id: 42,
    });
    expect(sent.event).not.toHaveProperty("filters");
  });

  it("пропускает ui_click и расширенный ai_search в payload backend", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ event: { id: 3 } }), {
        status: 201,
        headers: { "content-type": "application/json" },
      }),
    );
    const response = await POST(
      makeRequest({
        event: {
          event_id: "f".repeat(32),
          event_type: "ui_click",
          ui_element: "messenger_telegram",
          unit_id: 1001,
        },
      }),
    );
    expect(response.status).toBe(201);
    const sent = JSON.parse(
      String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body),
    ) as { event: Record<string, unknown> };
    expect(sent.event).toMatchObject({
      event_type: "ui_click",
      ui_element: "messenger_telegram",
      unit_id: 1001,
    });

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ event: { id: 4 } }), {
        status: 201,
        headers: { "content-type": "application/json" },
      }),
    );
    const aiResponse = await POST(
      makeRequest({
        event: {
          event_id: "1".repeat(32),
          event_type: "ai_search",
          ai_outcome: "partial",
          ai_recognized: { areas_primary: ["kata"], price_max: 80000 },
          ai_applied: ["subdistrict_ids", "price_max"],
          ai_notice_codes: ["dates_past"],
          check_in: "2027-01-05",
          check_out: "2027-02-04",
          page: 1,
          page_size: 20,
        },
      }),
    );
    expect(aiResponse.status).toBe(201);
    const aiSent = JSON.parse(
      String((fetchMock.mock.calls[1] as [string, RequestInit])[1].body),
    ) as { event: Record<string, unknown> };
    expect(aiSent.event).toMatchObject({
      event_type: "ai_search",
      ai_outcome: "partial",
      check_in: "2027-01-05",
      check_out: "2027-02-04",
      page: 1,
      page_size: 20,
      ai_applied: ["subdistrict_ids", "price_max"],
      ai_notice_codes: ["dates_past"],
    });
  });

  it("отклоняет ПДн/лишние поля и чужой Origin без вызова backend", async () => {
    const withPii = await POST(
      makeRequest({ event: { ...event, phone: "+79990000000" } }),
    );
    expect(withPii.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();

    const otherOrigin = await POST(
      makeRequest({ event }, { origin: "http://evil.test" }),
    );
    expect(otherOrigin.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("при ошибке backend возвращает 503 и не ломает клиент", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: { code: "database_unavailable" } }),
        {
          status: 503,
          headers: { "content-type": "application/json" },
        },
      ),
    );
    const response = await POST(makeRequest({ event }));
    expect(response.status).toBe(503);
    const json = (await response.json()) as { error: { code: string } };
    expect(json.error.code).toBe("unavailable");
  });
});
