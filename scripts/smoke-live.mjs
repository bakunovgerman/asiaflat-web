#!/usr/bin/env node
/**
 * Опциональный живой smoke против запущенного Next.js с реальными
 * fazwaz-api и DeepSeek. Не запускается в CI.
 *
 *   SITE_URL=http://127.0.0.1:3000 npm run smoke:live
 *
 * SMOKE_SKIP_AI=1 — только проверить каталог/карточку без вызова модели.
 */
import { readFileSync } from "node:fs";

const siteUrl = (process.env.SITE_URL ?? "http://127.0.0.1:3000").replace(
  /\/+$/,
  "",
);
const origin = new URL(siteUrl).origin;
const skipAi = process.env.SMOKE_SKIP_AI === "1";
const golden = JSON.parse(
  readFileSync(
    new URL("../e2e/fixtures/ai-golden.json", import.meta.url),
    "utf8",
  ),
);

function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exitCode = 1;
}

async function checkPage(path, expectations) {
  const response = await fetch(`${siteUrl}${path}`, {
    headers: { Accept: "text/html" },
  });
  const html = await response.text();
  if (response.status !== 200) {
    return fail(`${path} → HTTP ${response.status}`);
  }
  for (const marker of expectations) {
    if (!html.includes(marker)) {
      return fail(`${path}: не найден маркер «${marker}»`);
    }
  }
  if (html.includes("/srv/") || html.includes("fazwaz/images")) {
    return fail(`${path}: утёк абсолютный путь фото`);
  }
  console.log(`OK ${path}`);
}

await checkPage("/catalog", ["AsiaFlat", "Найти жильё"]);
await checkPage("/catalog?area=kata", ["AsiaFlat", "Ката"]);

// Первая карточка из выдачи каталога (реальные данные).
try {
  const html = await (await fetch(`${siteUrl}/catalog`)).text();
  const match = html.match(/\/catalog\/(\d+)/);
  if (!match) {
    fail("в каталоге не найдено ни одной карточки");
  } else {
    await checkPage(`/catalog/${match[1]}`, ["Уточнить доступность"]);
  }
} catch (error) {
  fail(`карточка: ${error instanceof Error ? error.message : String(error)}`);
}

if (!skipAi) {
  try {
    const response = await fetch(`${siteUrl}/api/ai/search`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
      },
      body: JSON.stringify({
        phrase: golden.phrase,
        currentFilters: {
          areas: [],
          propertyTypes: [],
          bedrooms: [],
          sort: "price_asc",
          page: 1,
          pageSize: 20,
        },
      }),
    });
    const json = await response.json();
    if (!response.ok || !json.ok) {
      fail(
        `/api/ai/search → HTTP ${response.status} ${json?.error?.code ?? ""}`,
      );
    } else {
      const f = json.filters ?? {};
      const okAreas = Array.isArray(f.areas) && f.areas.length >= 2;
      const okPrice = f.priceMax === 200000;
      if (!okAreas || !okPrice) {
        fail(
          `/api/ai/search: неожиданный результат (areas=${JSON.stringify(f.areas)}, priceMax=${f.priceMax})`,
        );
      } else {
        console.log(
          `OK /api/ai/search outcome=${json.outcome} areas=${f.areas.join(",")} priceMax=${f.priceMax}`,
        );
      }
    }
  } catch (error) {
    fail(
      `/api/ai/search: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

if (!process.exitCode) {
  console.log("SMOKE OK");
}
