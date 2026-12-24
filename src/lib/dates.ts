const PHUKET_OFFSET_MS = 7 * 60 * 60 * 1000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Текущая дата в таймзоне Пхукета (UTC+7) в формате YYYY-MM-DD. */
export function phuketToday(now: Date = new Date()): string {
  return new Date(now.getTime() + PHUKET_OFFSET_MS).toISOString().slice(0, 10);
}

export function isValidDateString(value: string): boolean {
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function compareDateStrings(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function isPastDate(date: string, today: string): boolean {
  return date < today;
}

export interface DateRangeValidation {
  valid: boolean;
  reason?: "past" | "order" | "invalid";
}

/** Проверяет пару дат заезд/выезд относительно сегодняшней даты Пхукета. */
export function validateStayDates(
  checkIn: string,
  checkOut: string,
  today: string = phuketToday(),
): DateRangeValidation {
  if (!isValidDateString(checkIn) || !isValidDateString(checkOut)) {
    return { valid: false, reason: "invalid" };
  }
  if (isPastDate(checkIn, today)) {
    return { valid: false, reason: "past" };
  }
  if (compareDateStrings(checkOut, checkIn) <= 0) {
    return { valid: false, reason: "order" };
  }
  return { valid: true };
}

const dateFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const shortDateFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

function parseUtcDate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function formatDateLong(value: string): string {
  if (!isValidDateString(value)) return value;
  return dateFormatter.format(parseUtcDate(value));
}

export function formatDateShort(value: string): string {
  if (!isValidDateString(value)) return value;
  return shortDateFormatter.format(parseUtcDate(value)).replace(".", "");
}

/** «5 янв — 4 фев 2027» (без лишнего года, если даты в одном году). */
export function formatDateRange(checkIn: string, checkOut: string): string {
  if (!isValidDateString(checkIn) || !isValidDateString(checkOut)) {
    return `${checkIn} — ${checkOut}`;
  }
  const sameYear = checkIn.slice(0, 4) === checkOut.slice(0, 4);
  const from = sameYear ? formatDateShort(checkIn) : formatDateShort(checkIn);
  const to = sameYear ? formatDateShort(checkOut) : formatDateShort(checkOut);
  const year = checkOut.slice(0, 4);
  return `${from} — ${to} ${year}`;
}
