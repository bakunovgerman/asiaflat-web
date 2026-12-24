const rubFormatter = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("ru-RU", {
  maximumFractionDigits: 1,
});

/** Форматирует месячную цену объявления: `75 000 ₽/мес`. */
export function formatMonthlyPrice(price: number): string {
  return `${rubFormatter.format(price)}/мес`;
}

export function formatRub(amount: number): string {
  return rubFormatter.format(amount);
}

export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

export function formatArea(value: number): string {
  return `${numberFormatter.format(value)} м²`;
}

export function formatDistance(meters: number): string {
  if (meters >= 1000) {
    return `${numberFormatter.format(meters / 1000)} км`;
  }
  return `${meters} м`;
}

export function formatBathrooms(value: number): string {
  return `${Number.isInteger(value) ? value : value.toFixed(1)} санузл${
    value === 1
      ? ""
      : value >= 2 && value < 5 && !Number.isInteger(value)
        ? "а"
        : "ов"
  }`;
}
