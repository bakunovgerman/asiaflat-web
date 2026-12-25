import type {
  AvailabilityStatus,
  Furnishing,
  PetPolicy,
} from "@/lib/catalog/types";

export const FURNISHING_LABELS: Record<Furnishing, string> = {
  fully_furnished: "С полной мебелью",
  partly_furnished: "Частично меблировано",
  unfurnished: "Без мебели",
};

export const PET_POLICY_LABELS: Record<PetPolicy, string> = {
  not_allowed: "Нельзя с животными",
  all_pets: "Можно с любыми питомцами",
  dogs_allowed: "Можно с собаками",
  cats_allowed: "Можно с кошками",
  unknown: "Условия по питомцам уточняются",
};

export const AVAILABILITY_LABELS: Record<AvailabilityStatus, string> = {
  available_now: "Доступно сейчас",
  from_date: "Доступно с указанной даты",
  check_availability: "Доступность уточнит менеджер",
  unknown: "Доступность уточнит менеджер",
};

export const TRAVEL_MODE_LABELS: Record<"walk" | "drive", string> = {
  walk: "пешком",
  drive: "на машине",
};

export const CATALOG_TITLE = "Аренда недвижимости на Пхукете";
export const CATALOG_SUBTITLE = "Квартиры, дома и виллы в аренду";
export const SEARCH_RESULTS_TITLE = "Аренда жилья на Пхукете";
export const SEARCH_PLACEHOLDER =
  "Например, студия на Равае до 35 000 ₽/мес, с бассейном";
export const AI_SEARCH_TITLE = "ИИ-поиск жилья";
export const AI_SEARCH_DESCRIPTION = "Опишите, что ищете, в свободной форме.";
export const SEARCH_BUTTON_LABEL = "Найти жильё";
export const DATES_HINT = "срок и доступность уточнит менеджер";
export const FALLBACK_CHIP_LABEL = "Запасной вариант: Патонг";
export const LEAD_CTA_LABEL = "Уточнить доступность";
export const LEAD_TELEGRAM_LABEL = "Оставить заявку в Telegram";
export const LEAD_MAX_LABEL = "Оставить заявку в Max";
export const LEAD_MESSENGERS_OR_LABEL = "или";
export const MANAGER_TELEGRAM_URL = "https://t.me/nztztn";

export const EMPTY_CATALOG_TITLE = "Ничего не найдено";
export const EMPTY_CATALOG_TEXT =
  "Попробуйте изменить фильтры или увеличить бюджет.";
