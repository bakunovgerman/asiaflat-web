import { expect, test } from "@playwright/test";

import { BACKEND_URL, getStubLog, resetStub, waitForLog } from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetStub(request);
});

const detailUrl =
  "/catalog/1001?area=kata&price_max=200000&check_in=2027-01-05&check_out=2027-02-04&fallback=patong";

test("карточка: данные, галерея /media, CTA и успешная заявка с новым ключом", async ({
  page,
  request,
}) => {
  await page.goto(detailUrl);

  await expect(
    page.getByRole("heading", {
      level: 1,
      name: /Апартаменты «ThaiNest 1001»/,
    }),
  ).toBeVisible();
  await expect(page.getByText(/75[\s\u00A0\u202F]000/).first()).toBeVisible();
  await expect(page.getByText("Пляж Ката")).toBeVisible();
  await expect(page.getByText("Депозит")).toBeVisible();
  await expect(page.getByText("Бассейн")).toBeVisible();
  await expect(
    page.getByText(/срок и доступность уточнит менеджер/),
  ).toBeVisible();

  const imageSrcs = await page
    .locator("img")
    .evaluateAll((imgs) => imgs.map((img) => img.getAttribute("src") ?? ""));
  expect(
    imageSrcs.some(
      (src) =>
        src.includes("%2Fmedia%2F1001%2F0") || src.includes("/media/1001/0"),
    ),
  ).toBe(true);

  await page.getByRole("button", { name: "Уточнить доступность" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Имя").fill("Иван");
  await dialog.getByLabel("Телефон").fill("+7 (999) 111-22-33");
  await dialog.getByRole("button", { name: "Отправить заявку" }).click();

  await expect(dialog.getByRole("status")).toContainText(
    /Заявка принята, менеджер свяжется/,
  );

  const entries = await waitForLog(request, (log) =>
    log.some((e) => e.path === "/api/v1/web/requests"),
  );
  const requestEntry = entries.find((e) => e.path === "/api/v1/web/requests")!;
  const sent = requestEntry.body as Record<string, unknown>;
  expect(sent.name).toBe("Иван");
  expect(sent.phone).toBe("+79991112233");
  expect(sent.unit_id).toBe(1001);
  expect(sent.submission_key).toMatch(/^[a-f0-9]{32}$/);
  expect(sent.manager_ids).toEqual([111, 222]);
  expect(sent.check_in).toBe("2027-01-05");
  expect(sent.check_out).toBe("2027-02-04");
  expect(sent.filters).toMatchObject({
    subdistrict_ids: [5],
    price_max: 200000,
    sort: "price_asc",
  });
  expect(sent).not.toHaveProperty("website");
  expect(sent).not.toHaveProperty("telegram_contact");

  const firstKey = sent.submission_key as string;

  const events = await waitForLog(request, (log) =>
    log.some(
      (e) =>
        e.path === "/api/v1/web/events" &&
        (e.body as { event?: { event_type?: string } }).event?.event_type ===
          "request_submitted",
    ),
  );
  const eventEntries = events.filter((e) => e.path === "/api/v1/web/events");
  const eventsJson = JSON.stringify(eventEntries.map((e) => e.body));
  expect(eventsJson).toContain("contact_manager");
  expect(eventsJson).toContain("request_submitted");
  expect(eventsJson).toContain('"unit_id":1001');
  expect(eventsJson).toContain('"request_id":1');
  expect(eventsJson).not.toContain("Иван");
  expect(eventsJson).not.toContain("+79991112233");
  expect(eventsJson).not.toContain("7991112233");
  expect(eventsJson).not.toContain("submission_key");

  // Закрываем подтверждение, открываем форму снова — это новая форма с новым ключом.
  await dialog.getByRole("button", { name: "Готово" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Уточнить доступность" }).click();
  const dialog2 = page.getByRole("dialog");
  await expect(dialog2).toBeVisible();
  await expect(dialog2.getByLabel("Имя")).toHaveValue("");
  await dialog2.getByLabel("Имя").fill("Пётр");
  await dialog2.getByLabel("Телефон").fill("+7 999 222-33-44");
  await dialog2.getByRole("button", { name: "Отправить заявку" }).click();
  await expect(dialog2.getByRole("status")).toContainText(/Заявка принята/);

  await expect
    .poll(async () => {
      const log = await getStubLog(request);
      return log.filter((e) => e.path === "/api/v1/web/requests").length;
    })
    .toBe(2);
  const after = await getStubLog(request);
  const requests = after.filter((e) => e.path === "/api/v1/web/requests");
  const secondKey = (requests[1]!.body as { submission_key: string })
    .submission_key;
  expect(secondKey).toMatch(/^[a-f0-9]{32}$/);
  expect(secondKey).not.toBe(firstKey);
});

test("ошибка заявки сохраняет поля и повторяет тот же submission_key; 409 обрабатывается", async ({
  page,
  request,
}) => {
  await page.goto("/catalog/1001");
  await page.getByRole("button", { name: "Уточнить доступность" }).click();
  const dialog = page.getByRole("dialog");
  const nameInput = dialog.getByLabel("Имя");
  const phoneInput = dialog.getByLabel("Телефон");
  await nameInput.fill("Иван");
  await phoneInput.fill("+7 (999) 000-00-00");
  await dialog.getByRole("button", { name: "Отправить заявку" }).click();

  await expect(dialog.getByRole("alert")).toContainText(
    /Сервис временно недоступен/,
  );
  await expect(nameInput).toHaveValue("Иван");
  await expect(phoneInput).toHaveValue("+7 (999) 000-00-00");

  await waitForLog(request, (log) =>
    log.some((e) => e.path === "/api/v1/web/requests"),
  );
  let entries = await getStubLog(request);
  let requests = entries.filter((e) => e.path === "/api/v1/web/requests");
  const key = (requests[0]!.body as { submission_key: string }).submission_key;
  expect(key).toMatch(/^[a-f0-9]{32}$/);

  // Повтор с тем же ключом после ошибки.
  await dialog.getByRole("button", { name: "Отправить заявку" }).click();
  await expect
    .poll(async () => {
      const log = await getStubLog(request);
      return log.filter((e) => e.path === "/api/v1/web/requests").length;
    })
    .toBe(2);
  entries = await getStubLog(request);
  requests = entries.filter((e) => e.path === "/api/v1/web/requests");
  expect((requests[1]!.body as { submission_key: string }).submission_key).toBe(
    key,
  );

  // 409 conflict: поля сохраняются, показывается понятное сообщение.
  await nameInput.fill("Конфликт");
  await phoneInput.fill("+7 999 111-22-33");
  await dialog.getByRole("button", { name: "Отправить заявку" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    /Заявка с этими данными уже отправлялась/,
  );
  await expect(nameInput).toHaveValue("Конфликт");
  await expect(phoneInput).toHaveValue("+7 999 111-22-33");

  // Исправляем имя и успешно отправляем с тем же ключом.
  await nameInput.fill("Иван");
  await dialog.getByRole("button", { name: "Отправить заявку" }).click();
  await expect(dialog.getByRole("status")).toContainText(
    /Заявка принята, менеджер свяжется/,
  );

  entries = await getStubLog(request);
  requests = entries.filter((e) => e.path === "/api/v1/web/requests");
  expect(requests).toHaveLength(4);
  for (const req of requests) {
    expect((req.body as { submission_key: string }).submission_key).toBe(key);
  }
  // Без дат из контекста поля дат не отправляются.
  expect(requests[3]!.body).not.toHaveProperty("check_in");
  expect(requests[3]!.body).not.toHaveProperty("check_out");
});

test("форма отправляет необязательный Telegram и сбрасывает его после успеха", async ({
  page,
  request,
}) => {
  await page.goto("/catalog/1001");
  await page.getByRole("button", { name: "Уточнить доступность" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Имя").fill("Иван");
  await dialog.getByLabel("Телефон").fill("+7 (999) 111-22-33");
  const telegram = dialog.getByLabel("Telegram (необязательно)");
  await expect(telegram).toBeVisible();
  await telegram.fill("  @ivan_phuket  ");
  await dialog.getByRole("button", { name: "Отправить заявку" }).click();

  await expect(dialog.getByRole("status")).toContainText(
    /Заявка принята, менеджер свяжется/,
  );

  const entries = await waitForLog(request, (log) =>
    log.some((e) => e.path === "/api/v1/web/requests"),
  );
  const requestEntry = entries.find((e) => e.path === "/api/v1/web/requests")!;
  const sent = requestEntry.body as Record<string, unknown>;
  expect(sent.telegram_contact).toBe("@ivan_phuket");
  expect(sent).not.toHaveProperty("website");

  const eventEntries = entries.filter((e) => e.path === "/api/v1/web/events");
  const eventsJson = JSON.stringify(eventEntries.map((e) => e.body));
  expect(eventsJson).not.toContain("@ivan_phuket");
  expect(eventsJson).not.toContain("telegram_contact");

  await dialog.getByRole("button", { name: "Готово" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Уточнить доступность" }).click();
  const dialog2 = page.getByRole("dialog");
  await expect(dialog2).toBeVisible();
  await expect(dialog2.getByLabel("Telegram (необязательно)")).toHaveValue("");
});

test("стаб backend валидирует telegram_contact и учитывает его в идемпотентности", async ({
  request,
}) => {
  const base = {
    name: "Иван",
    phone: "+79991112233",
    unit_id: 1001,
    submission_key: "b".repeat(32),
    manager_ids: [111, 222],
  };
  const invalid = await request.post(`${BACKEND_URL}/api/v1/web/requests`, {
    data: { ...base, telegram_contact: "ivan petrov" },
  });
  expect(invalid.status()).toBe(400);
  expect((await invalid.json()).error.code).toBe("invalid_body");

  const first = await request.post(`${BACKEND_URL}/api/v1/web/requests`, {
    data: { ...base, telegram_contact: "@ivan_phuket" },
  });
  expect(first.status()).toBe(200);

  const changed = await request.post(`${BACKEND_URL}/api/v1/web/requests`, {
    data: { ...base, telegram_contact: "@other_user" },
  });
  expect(changed.status()).toBe(409);
  expect((await changed.json()).error.code).toBe("submission_conflict");
});

test("в форме заявки есть кнопки Telegram и Max, затем «или» и поля", async ({
  page,
}) => {
  await page.goto("/catalog/1001");
  await page.getByRole("button", { name: "Уточнить доступность" }).click();
  const dialog = page.getByRole("dialog");

  const telegram = dialog.getByRole("link", {
    name: "Оставить заявку в Telegram",
  });
  await expect(telegram).toBeVisible();
  const telegramHref = await telegram.getAttribute("href");
  expect(telegramHref).toMatch(/^https:\/\/t\.me\/nztztn\?text=/);
  const telegramText = new URL(telegramHref ?? "").searchParams.get("text");
  expect(telegramText).toContain("Апартаменты «ThaiNest 1001» в районе Ката");
  expect(telegramText).toContain("75");
  expect(telegramText).toContain("₽/мес");
  await expect(telegram).toHaveAttribute("target", "_blank");
  await expect(telegram).toHaveAttribute("rel", "noopener noreferrer");
  await expect(telegram).toHaveCSS("background-color", "rgb(0, 136, 204)");

  const max = dialog.getByRole("button", { name: "Оставить заявку в Max" });
  await expect(max).toBeVisible();
  await expect(max).toHaveCSS("background-image", /linear-gradient/);
  await max.click();
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\/catalog\/1001$/);

  await expect(dialog.getByText("или", { exact: true })).toBeVisible();
  await expect(dialog.getByLabel("Имя")).toBeVisible();
  await expect(dialog.getByLabel("Телефон")).toBeVisible();
});

test("404 карточки → страница not found", async ({ page }) => {
  await page.goto("/catalog/999999");
  await expect(
    page.getByRole("heading", { level: 1, name: "Страница не найдена" }),
  ).toBeVisible();
});

test("возврат из карточки в список сохраняет фильтры и прокрутку (back/forward)", async ({
  page,
}) => {
  const catalogUrl =
    "/catalog?area=kata&price_max=200000&check_in=2027-01-05&check_out=2027-02-04";
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(catalogUrl);
  await expect(page.getByRole("link", { name: /ThaiNest 1001/ })).toBeVisible();

  const links = page.locator('a[href^="/catalog/10"]');
  await expect(links.first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(300);
  const savedScroll = await page.evaluate(() => window.scrollY);

  await links.nth(3).click();
  await expect(page).toHaveURL(/\/catalog\/10\d+/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/area=kata/);
  await expect(
    page.getByRole("button", { name: "Убрать фильтр: Ката" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /срок и доступность уточнит менеджер/ }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.scrollY), { timeout: 5_000 })
    .toBeGreaterThan(savedScroll * 0.5);

  await page.goForward();
  await expect(page).toHaveURL(/\/catalog\/10\d+/);
  await page.goBack();
  await expect(page).toHaveURL(/area=kata/);
  await expect
    .poll(() => page.evaluate(() => window.scrollY), { timeout: 5_000 })
    .toBeGreaterThan(savedScroll * 0.5);
});
