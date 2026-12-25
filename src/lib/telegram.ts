import { MANAGER_TELEGRAM_URL } from "@/content/labels";

/**
 * Ссылка на чат с менеджером в Telegram с предзаполненным текстом сообщения.
 * Telegram подставляет `text` в поле ввода, но не отправляет сообщение сам.
 */
export function buildManagerTelegramUrl(message: string): string {
  const text = message.trim();
  if (!text) return MANAGER_TELEGRAM_URL;
  return `${MANAGER_TELEGRAM_URL}?text=${encodeURIComponent(text)}`;
}
