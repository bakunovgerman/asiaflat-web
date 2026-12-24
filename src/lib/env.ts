import "server-only";

import { z } from "zod";

const serverEnvSchema = z.object({
  FAZWAZ_API_URL: z.url().default("http://127.0.0.1:8080"),
  NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000"),
  FAZWAZ_MANAGER_IDS: z.string().default(""),
  DEEPSEEK_API_KEY: z.string().optional(),
  DEEPSEEK_MODEL: z.string().min(1).default("deepseek-flash"),
  DEEPSEEK_BASE_URL: z.url().default("https://api.deepseek.com/v1"),
});

/**
 * Серверное окружение. Импортировать только из Server Components,
 * Route Handlers и server-only модулей.
 */
export const serverEnv = serverEnvSchema.parse({
  FAZWAZ_API_URL: process.env.FAZWAZ_API_URL || undefined,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || undefined,
  FAZWAZ_MANAGER_IDS: process.env.FAZWAZ_MANAGER_IDS ?? "",
  DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY || undefined,
  DEEPSEEK_MODEL: process.env.DEEPSEEK_MODEL || undefined,
  DEEPSEEK_BASE_URL: process.env.DEEPSEEK_BASE_URL || undefined,
});

/** ID менеджеров из серверного окружения (никогда из тела запроса). */
export function getManagerIds(): number[] {
  const ids = serverEnv.FAZWAZ_MANAGER_IDS.split(/[,\s]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => Number(part));

  if (
    ids.length === 0 ||
    ids.some((id) => !Number.isSafeInteger(id) || id <= 0)
  ) {
    return ids.filter((id) => Number.isSafeInteger(id) && id > 0);
  }

  return [...new Set(ids)];
}

export function getSiteUrl(): string {
  return serverEnv.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
}

export function getDeepSeekConfig() {
  return {
    apiKey: serverEnv.DEEPSEEK_API_KEY,
    model: serverEnv.DEEPSEEK_MODEL,
    baseUrl: serverEnv.DEEPSEEK_BASE_URL.replace(/\/+$/, ""),
  };
}
