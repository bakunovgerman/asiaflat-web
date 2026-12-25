import { expect, test } from "@playwright/test";

import golden from "./fixtures/ai-golden.json";
import { getStubLog, resetStub, waitForLog } from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetStub(request);
});

test("/catalog?area=kata: чип, subdistrict_id=5, DeepSeek не вызывается", async ({
  page,
  request,
}) => {
  await page.goto("/catalog?area=kata");

  await expect(
    page.getByRole("button", { name: "Убрать фильтр: Ката" }),
  ).toBeVisible();
  await expect(page.getByText(/Найдено объявлений/)).toBeVisible();
  await expect(page.getByRole("link", { name: /ThaiNest 1001/ })).toBeVisible();

  const entries = await waitForLog(
    request,
    (log) => log.filter((e) => e.path === "/api/v1/listings").length > 0,
  );
  expect(entries.filter((e) => e.server === "deepseek")).toHaveLength(0);
  const listingRequests = entries.filter((e) => e.path === "/api/v1/listings");
  expect(listingRequests[0]?.queryAll.subdistrict_id).toEqual(["5"]);
  const filterRequests = entries.filter((e) => e.path === "/api/v1/filters");
  expect(filterRequests[0]?.queryAll.subdistrict_id).toEqual(["5"]);
  // Никаких запросов в Патонг для основного deeplink-поиска.
  expect(
    listingRequests.every(
      (e) => !(e.queryAll.subdistrict_id ?? []).includes("3"),
    ),
  ).toBe(true);

  await expect
    .poll(async () =>
      (await getStubLog(request)).some(
        (e) =>
          e.path === "/api/v1/web/events" &&
          (e.body as { event?: { event_type?: string; search_mode?: string } })
            .event?.event_type === "search" &&
          (e.body as { event?: { search_mode?: string } }).event
            ?.search_mode === "deeplink",
      ),
    )
    .toBe(true);
});

test("golden-фраза: URL, чипы, даты, Патонг скрыт, fallback не запрашивается", async ({
  page,
  request,
}) => {
  await page.goto("/catalog");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Аренда недвижимости на Пхукете",
    }),
  ).toBeVisible();

  const input = page.getByLabel("Опишите, какое жильё ищете");
  await input.fill(golden.phrase);
  await page.getByRole("button", { name: "Найти жильё" }).click();

  await expect(page).toHaveURL(/price_max=200000/);
  const url = new URL(page.url());
  expect(url.pathname).toBe("/catalog");
  expect(url.search).toBe(golden.expectedUrl.replace("/catalog", ""));
  expect(url.searchParams.getAll("area")).toEqual([
    "surin",
    "bangtao",
    "kata",
    "karon",
  ]);
  expect(url.searchParams.getAll("property_type")).toEqual([
    "apartment",
    "condo",
  ]);
  expect(url.searchParams.get("price_max")).toBe("200000");
  expect(url.searchParams.get("check_in")).toBe("2027-01-05");
  expect(url.searchParams.get("check_out")).toBe("2027-02-04");
  expect(url.searchParams.get("fallback")).toBe("patong");
  expect(page.url()).not.toContain("Нужны");

  for (const area of ["Сурин", "Банг Тао", "Ката", "Карон"]) {
    await expect(
      page.getByRole("button", { name: `Убрать фильтр: ${area}` }),
    ).toBeVisible();
  }
  await expect(
    page.getByRole("button", { name: /Убрать фильтр: Апартаменты/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Убрать фильтр: Кондо/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Убрать фильтр: до 200/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /срок и доступность уточнит менеджер/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Запасной вариант: Патонг/ }),
  ).toHaveCount(0);

  const bodyText = await page.locator("body").innerText();
  expect(bodyText).not.toContain("Патонг");
  expect(bodyText).not.toMatch(/гост|животн|питомц/i);
  await expect(input).toHaveValue("");
  await expect(
    page.locator('section[aria-label="Поиск жилья"] [role="status"]'),
  ).toHaveCount(0);

  const entries = await waitForLog(request, (log) =>
    log.some(
      (e) =>
        e.path === "/api/v1/web/events" &&
        (e.body as { event?: { event_type?: string } }).event?.event_type ===
          "ai_search",
    ),
  );

  const listings = entries.filter((e) => e.path === "/api/v1/listings");
  expect(listings.length).toBeGreaterThan(0);
  const main = listings[0]!;
  expect(main.queryAll.subdistrict_id).toEqual(["17", "5"]);
  expect(main.queryAll.property_type).toEqual(["apartment", "condo"]);
  expect(main.query.price_max).toBe("200000");
  expect(main.query.page).toBe("1");
  expect(main.query.page_size).toBe("20");
  expect(main.query.sort).toBe("price_asc");
  expect(
    listings.every((e) => !(e.queryAll.subdistrict_id ?? []).includes("3")),
  ).toBe(true);

  const deepseekCalls = entries.filter((e) => e.server === "deepseek");
  expect(deepseekCalls).toHaveLength(1);
  const dsBody = deepseekCalls[0]!.body as {
    model?: string;
    temperature?: number;
    response_format?: { type?: string };
    messages?: { role?: string; content?: string }[];
  };
  expect(dsBody.model).toBe("deepseek-flash");
  expect(dsBody.temperature).toBe(0);
  expect(dsBody.response_format?.type).toBe("json_schema");

  const backendEvents = entries
    .filter((e) => e.path === "/api/v1/web/events")
    .map((e) => e.body);
  const backendJson = JSON.stringify(backendEvents);
  expect(backendJson).not.toContain("Нужны апартаменты");
  expect(backendJson).not.toContain("Нас двое");
  expect(backendJson).not.toContain("/srv/");
  const aiEvent = backendEvents
    .map(
      (body) =>
        (body as { event?: { event_type?: string; ai_outcome?: string } })
          .event,
    )
    .find((event) => event?.event_type === "ai_search");
  expect(aiEvent?.ai_outcome).toBe("applied");

  await expect
    .poll(() => getStubLog(request))
    .toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "/api/v1/web/events",
          body: expect.objectContaining({
            event: expect.objectContaining({
              event_type: "search",
              search_mode: "ai",
            }),
          }),
        }),
      ]),
    );

  await expect
    .poll(async () =>
      (await getStubLog(request))
        .filter(
          (e) =>
            e.path === "/api/v1/web/events" &&
            (e.body as { event?: { event_type?: string; search_mode?: string } })
              .event?.event_type === "search" &&
            (e.body as { event?: { search_mode?: string } }).event
              ?.search_mode === "ai",
        )
        .map(
          (e) =>
            (e.body as { event?: { result_count?: number } }).event
              ?.result_count,
        ),
    )
    .toEqual([4]);
});

test("ИИ: спальни переопределяют текущий фильтр", async ({ page }) => {
  await page.goto("/catalog?area=kata&bedrooms=3");
  await expect(
    page.getByRole("button", { name: /Убрать фильтр: 3 спальни/ }),
  ).toBeVisible();

  await page.getByLabel("Опишите, какое жильё ищете").fill("2 спальни на Кате");
  await page.getByRole("button", { name: "Найти жильё" }).click();

  await expect(page).toHaveURL(/bedrooms=2/);
  await expect(page).not.toHaveURL(/bedrooms=3/);
  await expect(
    page.getByRole("button", { name: /Убрать фильтр: 2 спальни/ }),
  ).toBeVisible();
  await expect(page).toHaveURL(/area=kata/);
});

test("ИИ: «Патонг не нужен» снимает fallback", async ({ page }) => {
  await page.goto("/catalog?fallback=patong");
  await page.getByLabel("Опишите, какое жильё ищете").fill("Патонг не нужен");
  await page.getByRole("button", { name: "Найти жильё" }).click();

  await expect(page).toHaveURL(/\/catalog$/);
  await expect(page).not.toHaveURL(/fallback=patong/);
  await expect(page.getByRole("status")).toContainText(
    "Исключить Патонг из общего списка нельзя",
  );
});

test("ИИ: бюджет в долларах показывает notice и применяет остальное", async ({
  page,
}) => {
  await page.goto("/catalog");
  await page
    .getByLabel("Опишите, какое жильё ищете")
    .fill("вилла на Кате до 1500 долларов");
  await page.getByRole("button", { name: "Найти жильё" }).click();

  await expect(page).toHaveURL(/area=kata/);
  await expect(page).not.toHaveURL(/price_max/);
  await expect(page.getByRole("status")).toContainText(
    "Бюджет указан не в рублях — цена не применена.",
  );
});

test("ИИ: «снять всё» очищает спальни и остальные фильтры", async ({
  page,
}) => {
  await page.goto(
    "/catalog?area=kata&property_type=villa&bedrooms=3&price_max=100000&check_in=2027-01-05&check_out=2027-02-04&fallback=patong",
  );
  await page.getByLabel("Опишите, какое жильё ищете").fill("снять всё");
  await page.getByRole("button", { name: "Найти жильё" }).click();

  await expect(page).toHaveURL(/\/catalog$/);
  await expect(
    page.getByRole("button", { name: /Убрать фильтр:/ }),
  ).toHaveCount(0);
});

test("area=kata + «до 80 тысяч» сохраняет район и добавляет price_max", async ({
  page,
  request,
}) => {
  await page.goto("/catalog?area=kata");
  await page.getByLabel("Опишите, какое жильё ищете").fill("до 80 тысяч");
  await page.getByRole("button", { name: "Найти жильё" }).click();

  await expect(page).toHaveURL(/area=kata/);
  await expect(page).toHaveURL(/price_max=80000/);
  await expect(
    page.getByRole("button", { name: "Убрать фильтр: Ката" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Убрать фильтр: до 80/ }),
  ).toBeVisible();

  const url = new URL(page.url());
  expect(url.searchParams.getAll("area")).toEqual(["kata"]);
  expect(url.searchParams.get("price_max")).toBe("80000");

  const entries = await waitForLog(request, (log) =>
    log.some(
      (e) =>
        e.path === "/api/v1/listings" &&
        e.query.price_max === "80000" &&
        (e.queryAll.subdistrict_id ?? []).join(",") === "5",
    ),
  );
  expect(entries.filter((e) => e.server === "deepseek")).toHaveLength(1);
});

test("ошибка DeepSeek сохраняет выдачу и URL, ручные фильтры работают", async ({
  page,
  request,
}) => {
  await page.goto("/catalog?area=kata");
  const firstCard = page.getByRole("link", { name: /ThaiNest 1001/ });
  await expect(firstCard).toBeVisible();
  const beforeText = await page.locator("#catalog-results").innerText();

  await page.getByLabel("Опишите, какое жильё ищете").fill("ошибка");
  await page.getByRole("button", { name: "Найти жильё" }).click();

  await expect(page.getByRole("status").first()).toContainText(
    /ИИ-поиск сейчас недоступен/,
  );
  await expect(page).toHaveURL(/\/catalog\?area=kata$/);
  expect(await page.locator("#catalog-results").innerText()).toBe(beforeText);

  // Ручной фильтр после ошибки ИИ работает.
  await page.getByRole("button", { name: "Бюджет", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("До").fill("80000");
  await dialog.getByRole("button", { name: "Применить" }).click();
  await expect(page).toHaveURL(/price_max=80000/);
  await expect(page).toHaveURL(/area=kata/);
  await expect(
    page.getByRole("button", { name: /Убрать фильтр: до 80/ }),
  ).toBeVisible();

  await expect
    .poll(async () =>
      (await getStubLog(request)).some(
        (e) =>
          e.path === "/api/v1/web/events" &&
          (e.body as { event?: { event_type?: string; ai_outcome?: string } })
            .event?.event_type === "ai_search" &&
          (e.body as { event?: { ai_outcome?: string } }).event?.ai_outcome ===
            "failed",
      ),
    )
    .toBe(true);
});

test("fallback C: основная пуста → показываем Патонг с сообщением; оба пусты → пусто", async ({
  page,
  request,
}) => {
  await page.goto("/catalog?area=kata&bedrooms=5&fallback=patong");

  await expect(
    page.getByText(
      "В выбранных районах ничего не найдено. Показываем Патонг — запасной вариант",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Запасной вариант: Патонг/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Дом с 5 спальнями в Патонге/ }),
  ).toBeVisible();

  const entries = await waitForLog(request, (log) =>
    log.some(
      (e) =>
        e.path === "/api/v1/listings" &&
        (e.queryAll.subdistrict_id ?? []).includes("3"),
    ),
  );
  const listingRequests = entries.filter((e) => e.path === "/api/v1/listings");
  expect(
    listingRequests.some(
      (e) => !(e.queryAll.subdistrict_id ?? []).includes("3"),
    ),
  ).toBe(true);
  expect(listingRequests[0]?.queryAll.subdistrict_id).toEqual(["5"]);

  // Снятие пассивного чипа убирает fallback из URL → обычное пустое состояние.
  await page.getByRole("button", { name: /Запасной вариант: Патонг/ }).click();
  await expect(page).not.toHaveURL(/fallback=patong/);
  await expect(page.getByText("Ничего не найдено")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Запасной вариант: Патонг/ }),
  ).toHaveCount(0);

  // Оба запроса пусты → обычное пустое состояние без сообщения fallback.
  await resetStub(request);
  await page.goto("/catalog?area=kata&bedrooms=9&fallback=patong");
  await expect(page.getByText("Ничего не найдено")).toBeVisible();
  await expect(
    page.getByText(/Показываем Патонг — запасной вариант/),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Запасной вариант: Патонг/ }),
  ).toHaveCount(0);
});

test("ручные фильтры пишутся в URL и сбрасывают page", async ({ page }) => {
  await page.goto("/catalog?page=2&page_size=5");
  await page.getByRole("button", { name: "Район", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: /^Ката/ }).click();
  await dialog.getByRole("button", { name: "Применить" }).click();
  await expect(page).toHaveURL(/area=kata/);
  await expect(page).not.toHaveURL(/page=2/);
  await expect(
    page.getByRole("button", { name: "Убрать фильтр: Ката" }),
  ).toBeVisible();
});
