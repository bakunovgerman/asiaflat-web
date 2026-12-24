import { expect, test } from "@playwright/test";

test("главная страница открывается", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", {
      level: 1,
      name: /Аренда недвижимости на Пхукете/i,
    }),
  ).toBeVisible();
});
