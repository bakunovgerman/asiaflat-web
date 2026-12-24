export const SESSION_COOKIE = "thainest_sid";
export const ATTRIBUTION_COOKIE = "thainest_attr";
export const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "yclid",
] as const;

export interface StoredAttribution {
  landing_path: string;
  referrer?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  yclid?: string;
}

const HEX32_RE = /^[a-f0-9]{32}$/;

export function isValidSessionKey(value: string): boolean {
  return HEX32_RE.test(value);
}

export function safePagePath(value: string): string {
  try {
    const parsed = new URL(value, "http://localhost");
    const path = parsed.pathname.slice(0, 512) || "/";
    return path;
  } catch {
    return "/";
  }
}

export function parseAttributionCookie(
  raw: string | undefined,
): StoredAttribution | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return null;
    const obj = parsed as Record<string, unknown>;
    const landing =
      typeof obj.landing_path === "string"
        ? safePagePath(obj.landing_path)
        : "/";
    const result: StoredAttribution = { landing_path: landing };
    if (typeof obj.referrer === "string" && obj.referrer.trim()) {
      result.referrer = obj.referrer.slice(0, 1024);
    }
    for (const key of UTM_KEYS) {
      if (typeof obj[key] === "string" && obj[key]) {
        result[key] = (obj[key] as string).slice(0, 256);
      }
    }
    return result;
  } catch {
    return null;
  }
}

export function serializeAttribution(attribution: StoredAttribution): string {
  return encodeURIComponent(JSON.stringify(attribution));
}

/** Собирает first-touch атрибуцию из первого захода. */
export function buildFirstTouchAttribution(
  pathname: string,
  searchParams: URLSearchParams,
  referrer: string | null,
): StoredAttribution {
  const attribution: StoredAttribution = {
    landing_path: pathname.slice(0, 512) || "/",
  };
  if (referrer) {
    const trimmed = referrer.trim().slice(0, 1024);
    if (trimmed) attribution.referrer = trimmed;
  }
  for (const key of UTM_KEYS) {
    const value = searchParams.get(key)?.trim();
    if (value) attribution[key] = value.slice(0, 256);
  }
  return attribution;
}
