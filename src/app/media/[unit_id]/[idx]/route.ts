import { UpstreamError, fetchUpstreamMedia } from "@/lib/api/upstream";
import { isIntegerString } from "@/lib/http";

const NOT_FOUND_HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "text/plain; charset=utf-8",
};

export async function GET(
  _request: Request,
  context: RouteContext<"/media/[unit_id]/[idx]">,
) {
  const { unit_id: unitIdRaw, idx: idxRaw } = await context.params;

  if (
    !isIntegerString(unitIdRaw, { min: 1 }) ||
    !isIntegerString(idxRaw, { min: 0 })
  ) {
    return new Response("Not Found", {
      status: 404,
      headers: NOT_FOUND_HEADERS,
    });
  }

  const unitId = Number(unitIdRaw);
  const idx = Number(idxRaw);

  try {
    const upstream = await fetchUpstreamMedia(unitId, idx);
    const contentType = upstream.headers.get("content-type") || "";
    if (!contentType.toLowerCase().startsWith("image/")) {
      return new Response("Not Found", {
        status: 404,
        headers: NOT_FOUND_HEADERS,
      });
    }
    const headers = new Headers();
    headers.set("Content-Type", contentType);
    headers.set(
      "Cache-Control",
      "public, max-age=86400, stale-while-revalidate=604800",
    );
    headers.set("X-Content-Type-Options", "nosniff");
    const length = upstream.headers.get("content-length");
    if (length) headers.set("Content-Length", length);
    const body = upstream.body;
    if (!body) {
      return new Response("Not Found", {
        status: 404,
        headers: NOT_FOUND_HEADERS,
      });
    }
    return new Response(body, { status: 200, headers });
  } catch (error) {
    if (error instanceof UpstreamError && error.status === 404) {
      return new Response("Not Found", {
        status: 404,
        headers: NOT_FOUND_HEADERS,
      });
    }
    if (error instanceof UpstreamError && error.status === 400) {
      return new Response("Not Found", {
        status: 404,
        headers: NOT_FOUND_HEADERS,
      });
    }
    return new Response("Service Unavailable", {
      status: 503,
      headers: { ...NOT_FOUND_HEADERS, "Cache-Control": "no-store" },
    });
  }
}
