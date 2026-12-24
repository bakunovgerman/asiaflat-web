import { expect, type APIRequestContext } from "@playwright/test";

export interface StubLogEntry {
  server: "backend" | "deepseek";
  method: string;
  path: string;
  query: Record<string, string>;
  queryAll: Record<string, string[]>;
  body: unknown;
}

export const BACKEND_URL =
  process.env.E2E_BACKEND_URL ??
  `http://127.0.0.1:${process.env.E2E_BACKEND_PORT ?? 4010}`;

export async function resetStub(request: APIRequestContext): Promise<void> {
  const response = await request.post(`${BACKEND_URL}/__reset`);
  expect(response.ok()).toBeTruthy();
}

export async function getStubLog(
  request: APIRequestContext,
): Promise<StubLogEntry[]> {
  const response = await request.get(`${BACKEND_URL}/__log`);
  expect(response.ok()).toBeTruthy();
  const json = (await response.json()) as { requests: StubLogEntry[] };
  return json.requests;
}

export async function waitForLog(
  request: APIRequestContext,
  predicate: (entries: StubLogEntry[]) => boolean,
  timeout = 10_000,
): Promise<StubLogEntry[]> {
  await expect
    .poll(async () => predicate(await getStubLog(request)), { timeout })
    .toBe(true);
  return getStubLog(request);
}
