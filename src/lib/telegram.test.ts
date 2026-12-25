import { describe, expect, it } from "vitest";

import { buildManagerTelegramUrl } from "./telegram";

describe("buildManagerTelegramUrl", () => {
  it("без текста возвращает базовую ссылку на чат менеджера", () => {
    expect(buildManagerTelegramUrl("")).toBe("https://t.me/nztztn");
    expect(buildManagerTelegramUrl("   ")).toBe("https://t.me/nztztn");
  });

  it("добавляет предзаполненный текст в query-параметр text", () => {
    const message =
      "Здравствуйте! Интересует «Студия в Moana House», 29 600 ₽/мес.";
    const url = buildManagerTelegramUrl(`  ${message}  `);

    expect(url).toBe(`https://t.me/nztztn?text=${encodeURIComponent(message)}`);
    expect(new URL(url).searchParams.get("text")).toBe(message);
  });
});
