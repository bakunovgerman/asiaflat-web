import "server-only";

import { serverEnv } from "@/lib/env";

export class UpstreamError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string) {
    super(code);
    this.name = "UpstreamError";
    this.status = status;
    this.code = code;
  }
}

async function readErrorCode(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as {
      error?: { code?: unknown };
    };
    if (typeof body?.error?.code === "string" && body.error.code) {
      return body.error.code;
    }
  } catch {
    // ignore
  }
  return "upstream_error";
}

export async function upstreamPostJson<T>(
  path: string,
  payload: unknown,
  timeoutMs = 10_000,
): Promise<{ status: number; data: T }> {
  let response: Response;
  try {
    response = await fetch(`${serverEnv.FAZWAZ_API_URL}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new UpstreamError(503, "upstream_unavailable");
  }

  if (!response.ok) {
    const code = await readErrorCode(response);
    throw new UpstreamError(response.status, code);
  }

  try {
    const data = (await response.json()) as T;
    return { status: response.status, data };
  } catch {
    throw new UpstreamError(502, "invalid_upstream_response");
  }
}

export async function fetchUpstreamMedia(
  unitId: number,
  idx: number,
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(
      `${serverEnv.FAZWAZ_API_URL}/media/${unitId}/${idx}`,
      {
        headers: { Accept: "image/*,*/*;q=0.8" },
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      },
    );
  } catch {
    throw new UpstreamError(503, "upstream_unavailable");
  }
  if (!response.ok) {
    throw new UpstreamError(response.status, "media_not_found");
  }
  return response;
}
