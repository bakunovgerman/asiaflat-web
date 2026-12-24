export const MAX_JSON_BYTES = 16 * 1024;

export class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message?: string) {
    super(message ?? code);
    this.status = status;
    this.code = code;
  }
}

export function jsonError(
  status: number,
  code: string,
  message: string,
  extra?: Record<string, unknown>,
): Response {
  return Response.json(
    { ok: false, error: { code, message }, ...extra },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export function clientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const real = headers.get("x-real-ip")?.trim();
  return real || "local";
}

/**
 * Проверка same-origin для POST из браузера. Разрешает отсутствие Origin
 * только при Sec-Fetch-Site: same-origin (или вне браузера — тесты/сервер).
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  let requestHost = "";
  try {
    requestHost = new URL(request.url).host;
  } catch {
    return false;
  }
  const hostHeader = request.headers.get("host") || requestHost;

  if (origin) {
    try {
      const originUrl = new URL(origin);
      return originUrl.host === hostHeader || originUrl.host === requestHost;
    } catch {
      return false;
    }
  }
  if (fetchSite) {
    return fetchSite === "same-origin" || fetchSite === "none";
  }
  return true;
}

export async function readJsonBody(request: Request): Promise<unknown> {
  const contentLength = request.headers.get("content-length");
  if (contentLength) {
    const len = Number(contentLength);
    if (Number.isFinite(len) && len > MAX_JSON_BYTES) {
      throw new HttpError(413, "payload_too_large");
    }
  }
  let text: string;
  try {
    text = await request.text();
  } catch {
    throw new HttpError(400, "invalid_body");
  }
  if (new TextEncoder().encode(text).byteLength > MAX_JSON_BYTES) {
    throw new HttpError(413, "payload_too_large");
  }
  if (!text.trim()) {
    throw new HttpError(400, "invalid_body");
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "invalid_body");
  }
}

export function hex32(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function isIntegerString(
  value: string,
  options?: { min?: number; max?: number },
): boolean {
  if (!/^\d{1,18}$/.test(value)) return false;
  const num = Number(value);
  if (!Number.isSafeInteger(num)) return false;
  if (options?.min !== undefined && num < options.min) return false;
  if (options?.max !== undefined && num > options.max) return false;
  return true;
}
