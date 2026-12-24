import "server-only";

import createClient from "openapi-fetch";

import { serverEnv } from "@/lib/env";

import type { paths } from "./schema";

/**
 * Типизированный серверный клиент fazwaz-api.
 *
 * Браузер никогда не обращается к fazwaz-api напрямую: только через
 * Server Components и BFF Route Handlers. `photos[].path` из ответов
 * нельзя отдавать клиенту — наружу отдаём только `/media/{unit_id}/{idx}`.
 */
export const api = createClient<paths>({
  baseUrl: serverEnv.FAZWAZ_API_URL,
  cache: "no-store",
});
