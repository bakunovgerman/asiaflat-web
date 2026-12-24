// @vitest-environment node
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

let GET: (
  request: Request,
  context: { params: Promise<{ unit_id: string; idx: string }> },
) => Promise<Response>;
const fetchMock = vi.fn();

describe("GET /media/[unit_id]/[idx]", () => {
  beforeAll(async () => {
    process.env.FAZWAZ_API_URL = "http://backend.test";
    process.env.FAZWAZ_MANAGER_IDS = "111";
    process.env.DEEPSEEK_API_KEY = "test-key";
    vi.resetModules();
    vi.stubGlobal("fetch", fetchMock);
    const route = await import("./route");
    GET = route.GET as typeof GET;
  });

  afterEach(() => {
    fetchMock.mockReset();
  });

  function call(unitId: string, idx: string) {
    return GET(new Request(`http://localhost/media/${unitId}/${idx}`), {
      params: Promise.resolve({ unit_id: unitId, idx }),
    });
  }

  it("проксирует бинарник с кэш-заголовками", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { "content-type": "image/webp" },
      }),
    );
    const response = await call("12345", "0");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("cache-control")).toContain("max-age=86400");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3]),
    );
    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toBe("http://backend.test/media/12345/0");
  });

  it("валидирует числовые параметры и не ходит в backend", async () => {
    expect((await call("abc", "0")).status).toBe(404);
    expect((await call("0", "0")).status).toBe(404);
    expect((await call("123", "-1")).status).toBe(404);
    expect((await call("123", "x")).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("обрабатывает 404 и не-изображения", async () => {
    fetchMock.mockResolvedValueOnce(new Response("not found", { status: 404 }));
    expect((await call("999", "0")).status).toBe(404);

    fetchMock.mockResolvedValueOnce(
      new Response("<html>bad</html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      }),
    );
    expect((await call("123", "1")).status).toBe(404);
  });
});
