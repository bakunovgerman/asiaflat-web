import { expect, test } from "@playwright/test";

import { resetStub } from "./helpers";

const VIEWPORTS = [
  { width: 375, height: 812, name: "mobile" },
  { width: 768, height: 1024, name: "tablet" },
  { width: 1440, height: 900, name: "desktop" },
];

for (const viewport of VIEWPORTS) {
  test(`адаптив без горизонтального скролла: ${viewport.name} ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await page.goto("/catalog");
    await expect(
      page.getByRole("link", { name: /ThaiNest 1001/ }),
    ).toBeVisible();

    const noOverflow = async () => {
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
    };

    await noOverflow();

    if (viewport.width <= 375) {
      for (const name of ["Найти жильё", "Район", "Бюджет", "Все фильтры"]) {
        const box = await page
          .getByRole("button", { name, exact: true })
          .boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
    }

    await page.getByRole("button", { name: "Все фильтры" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await noOverflow();
    await dialog.getByRole("button", { name: "Закрыть" }).click();
    await expect(dialog).toHaveCount(0);

    await page.getByRole("link", { name: /ThaiNest 1001/ }).click();
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: /Апартаменты «ThaiNest 1001»/,
      }),
    ).toBeVisible();
    await noOverflow();

    if (viewport.width <= 375) {
      const cta = page.getByRole("button", { name: "Уточнить доступность" });
      const box = await cta.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    await page.getByRole("button", { name: "Уточнить доступность" }).click();
    const leadDialog = page.getByRole("dialog");
    await expect(leadDialog).toBeVisible();
    await noOverflow();
  });
}

test("клиенту не утекают /srv-пути и photos[].path; все запросы same-origin", async ({
  page,
  request,
}) => {
  await resetStub(request);
  const collected: string[] = [];
  const origins = new Set<string>();
  const baseOrigin = new URL(
    process.env.PLAYWRIGHT_BASE_URL ??
      `http://127.0.0.1:${process.env.PORT ?? 3100}`,
  ).origin;

  page.on("request", (req) => {
    const url = req.url();
    if (url.startsWith("http")) {
      origins.add(new URL(url).origin);
    }
  });
  page.on("response", async (response) => {
    const contentType = response.headers()["content-type"] ?? "";
    if (
      contentType.includes("text/html") ||
      contentType.includes("text/x-component") ||
      contentType.includes("application/json") ||
      contentType.includes("javascript")
    ) {
      try {
        collected.push(await response.text());
      } catch {
        // ответ мог быть перенаправлен/отменён
      }
    }
  });

  await page.goto("/catalog");
  await expect(page.getByRole("link", { name: /ThaiNest 1001/ })).toBeVisible();
  await page.goto("/catalog/1001");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: /Апартаменты «ThaiNest 1001»/,
    }),
  ).toBeVisible();

  const html = await page.content();
  const all = [html, ...collected].join("\n");
  expect(all).not.toContain("/srv/");
  expect(all).not.toContain("fazwaz/images");
  expect(all).not.toMatch(/"photos":\s*\[\s*\{\s*"idx":\s*\d+,\s*"path"/);
  expect(origins.size).toBe(1);
  expect([...origins][0]).toBe(baseOrigin);

  // Same-origin media route проксирует изображение и валидирует параметры.
  const media = await page.request.get("/media/1001/0");
  expect(media.status()).toBe(200);
  expect(media.headers()["content-type"]).toContain("image/");
  expect(media.headers()["cache-control"]).toContain("max-age");
  const badMedia = await page.request.get("/media/1001/abc");
  expect(badMedia.status()).toBe(404);
});
