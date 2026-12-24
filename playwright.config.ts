import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 3100);
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${port}`;
const backendPort = Number(process.env.E2E_BACKEND_PORT ?? 4010);
const deepseekPort = Number(process.env.E2E_DEEPSEEK_PORT ?? 4011);

const envEntries = Object.fromEntries(
  Object.entries(process.env).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  ),
);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : [
        {
          command: "node e2e/stubs/server.mjs",
          url: `http://127.0.0.1:${backendPort}/health`,
          reuseExistingServer: false,
          timeout: 30_000,
          env: {
            ...envEntries,
            E2E_BACKEND_PORT: String(backendPort),
            E2E_DEEPSEEK_PORT: String(deepseekPort),
          },
        },
        {
          command: `npm run dev -- -p ${port}`,
          url: baseURL,
          reuseExistingServer: false,
          timeout: 120_000,
          env: {
            ...envEntries,
            NEXT_TELEMETRY_DISABLED: "1",
            FAZWAZ_API_URL: `http://127.0.0.1:${backendPort}`,
            FAZWAZ_MANAGER_IDS: "111,222",
            DEEPSEEK_API_KEY: "e2e-stub-key",
            DEEPSEEK_MODEL: "deepseek-flash",
            DEEPSEEK_BASE_URL: `http://127.0.0.1:${deepseekPort}/v1`,
            NEXT_PUBLIC_SITE_URL: baseURL,
          },
        },
      ],
});
