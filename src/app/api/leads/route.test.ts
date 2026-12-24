// @vitest-environment node
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

let POST: (request: Request) => Promise<Response>;
const fetchMock = vi.fn();

describe("POST /api/leads", () => {
  beforeAll(async () => {
    process.env.FAZWAZ_API_URL = "http://backend.test";
    process.env.FAZWAZ_MANAGER_IDS = "111, 222";
    process.env.DEEPSEEK_API_KEY = "test-key";
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-24T05:00:00Z"));
    vi.resetModules();
    vi.stubGlobal("fetch", fetchMock);
    const route = await import("./route");
    POST = route.POST;
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  const validBody = {
    name: "Иван",
    phone: "+7 (999) 000-00-00",
    unit_id: 12345,
    submission_key: "a".repeat(32),
    check_in: "2027-01-05",
    check_out: "2027-02-04",
    filters: { subdistrict_ids: [5], sort: "price_asc" },
  };

  function makeRequest(body: unknown, headers: Record<string, string> = {}) {
    return new Request("http://localhost/api/leads", {
      method: "POST",
      headers: {
        origin: "http://localhost",
        "content-type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
    });
  }

  function upstreamError(status: number, code: string) {
    return new Response(
      JSON.stringify({ error: { code, message: "raw upstream secret" } }),
      {
        status,
        headers: { "content-type": "application/json" },
      },
    );
  }

  it("проксирует заявку с manager_ids из env, нормализует телефон и возвращает новый ключ", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: 7,
          listing_title: "Апартаменты",
          monthly_price: 75000,
          address: "Ката",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const response = await POST(makeRequest(validBody));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const json = (await response.json()) as {
      ok: boolean;
      receipt: { id: number };
      next_submission_key: string;
    };
    expect(json.ok).toBe(true);
    expect(json.receipt.id).toBe(7);
    expect(json.next_submission_key).toMatch(/^[a-f0-9]{32}$/);
    expect(json.next_submission_key).not.toBe(validBody.submission_key);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://backend.test/api/v1/web/requests");
    expect(init.method).toBe("POST");
    const sent = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(sent).toMatchObject({
      name: "Иван",
      phone: "+79990000000",
      unit_id: 12345,
      submission_key: "a".repeat(32),
      manager_ids: [111, 222],
      check_in: "2027-01-05",
      check_out: "2027-02-04",
      filters: { subdistrict_ids: [5], sort: "price_asc" },
    });
  });

  it("передаёт telegram_contact в /api/v1/web/requests только при наличии", async () => {
    fetchMock.mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          id: 9,
          listing_title: null,
          monthly_price: null,
          address: null,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const without = await POST(makeRequest(validBody));
    expect(without.status).toBe(200);
    const sentWithout = JSON.parse(
      String((fetchMock.mock.calls[0]![1] as RequestInit).body),
    ) as Record<string, unknown>;
    expect(sentWithout).not.toHaveProperty("telegram_contact");

    const withTelegram = await POST(
      makeRequest({ ...validBody, telegram_contact: "  @ivan_phuket  " }),
    );
    expect(withTelegram.status).toBe(200);
    const sentWith = JSON.parse(
      String((fetchMock.mock.calls[1]![1] as RequestInit).body),
    ) as Record<string, unknown>;
    expect(sentWith.telegram_contact).toBe("@ivan_phuket");
  });

  it("отклоняет невалидный telegram_contact без вызова upstream", async () => {
    for (const bad of ["@iv", "ivan petrov", "https://example.com/ivan"]) {
      const response = await POST(
        makeRequest({ ...validBody, telegram_contact: bad }),
      );
      expect(response.status).toBe(400);
      const json = (await response.json()) as {
        ok: boolean;
        error: { code: string };
      };
      expect(json.ok).toBe(false);
      expect(json.error.code).toBe("validation_error");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("повтор с тем же submission_key сохраняет ключ; ошибка upstream → 503 и повтор возможен", async () => {
    fetchMock
      .mockResolvedValueOnce(upstreamError(503, "database_unavailable"))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 8,
            listing_title: null,
            monthly_price: null,
            address: null,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );

    const first = await POST(makeRequest(validBody));
    expect(first.status).toBe(503);
    const firstBody = await first.text();
    expect(firstBody).not.toContain("raw upstream secret");
    expect(firstBody).toContain("service_unavailable");

    const second = await POST(makeRequest(validBody));
    expect(second.status).toBe(200);

    const sentKeys = fetchMock.mock.calls.map((call) => {
      const init = call[1] as RequestInit;
      return (JSON.parse(String(init.body)) as { submission_key: string })
        .submission_key;
    });
    expect(sentKeys).toEqual([
      validBody.submission_key,
      validBody.submission_key,
    ]);
  });

  it("маппит коды ошибок без сырых сообщений upstream", async () => {
    const cases: Array<[number, string, number, string]> = [
      [409, "submission_conflict", 409, "submission_conflict"],
      [404, "listing_not_found", 404, "listing_not_found"],
      [400, "past_check_in", 400, "past_check_in"],
      [400, "invalid_body", 400, "invalid_body"],
      [503, "database_unavailable", 503, "service_unavailable"],
    ];
    for (const [upStatus, upCode, expectedStatus, expectedCode] of cases) {
      fetchMock.mockReset();
      fetchMock.mockResolvedValueOnce(upstreamError(upStatus, upCode));
      const response = await POST(
        makeRequest({
          ...validBody,
          phone: "+79990000000",
          check_in: undefined,
          check_out: undefined,
        }),
      );
      expect(response.status).toBe(expectedStatus);
      const json = (await response.json()) as {
        ok: boolean;
        error: { code: string; message: string };
      };
      expect(json.ok).toBe(false);
      expect(json.error.code).toBe(expectedCode);
      expect(json.error.message).not.toContain("raw upstream");
    }
  });

  it("отклоняет manager_ids из тела, honeypot, плохой телефон и чужой Origin", async () => {
    const withManagers = await POST(
      makeRequest({ ...validBody, manager_ids: [1] }),
    );
    expect(withManagers.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();

    const honeypot = await POST(
      makeRequest({ ...validBody, website: "http://spam.example" }),
    );
    expect(honeypot.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();

    const badPhone = await POST(makeRequest({ ...validBody, phone: "123" }));
    expect(badPhone.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();

    const otherOrigin = await POST(
      makeRequest(validBody, { origin: "http://evil.test" }),
    );
    expect(otherOrigin.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("не принимает дату заезда в прошлом", async () => {
    const response = await POST(
      makeRequest({
        ...validBody,
        check_in: "2020-01-01",
        check_out: "2020-02-01",
      }),
    );
    expect(response.status).toBe(400);
    const json = (await response.json()) as { error: { code: string } };
    expect(json.error.code).toBe("past_check_in");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
