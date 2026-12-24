export const PROPERTY_TYPES = [
  "apartment",
  "condo",
  "villa",
  "house",
  "townhouse",
  "penthouse",
] as const;

export type PropertyType = (typeof PROPERTY_TYPES)[number];

export interface AreaDirectoryEntry {
  /** Слаг в URL (`area=kata`). */
  slug: AreaSlug;
  /** Человеческое название для чипов и списков. */
  name: string;
  /** Подсказка/уточнение охвата (например, «Ката / Карон»). */
  hint: string;
  /**
   * Целевые `subdistrict_id` в API каталога. Обычно один ID, но для
   * административных районов (district) может быть несколько подрайонов.
   */
  subdistrictIds: readonly number[];
  /** Показывать ли пункт в списке фильтра «Район». */
  showInFilters?: boolean;
  /** Алиасы: русские, английские, транслит, пляжи и ориентиры. */
  aliases: readonly string[];
}

export const AREA_SLUGS = [
  // Подрайоны из таблицы subdistricts (17 записей из fazwaz.db)
  "kamala",
  "kathu",
  "patong",
  "wichit",
  "kata",
  "karon",
  "ko-kaew",
  "rawai",
  "ratsada",
  "talat-nuea",
  "talat-yai",
  "chalong",
  "mai-khao",
  "pa-klok",
  "sakhu",
  "si-sunthon",
  "thep-krasattri",
  "surin",
  "bangtao",
  "cherngtalay",
  // Районы из таблицы districts (скрыты из ручного списка, но доступны
  // через ИИ-поиск и прямые ссылки)
  "kathu-district",
  "phuket-town",
  "thalang",
] as const;

export type AreaSlug = (typeof AREA_SLUGS)[number];

/**
 * Справочник локаций. Покрывает все подрайоны и районы из БД каталога.
 * Исторические дубли (Ката+Карон → 5, Сурин+Банг Тао+Чернгтале → 17)
 * схлопываются при запросе в API.
 */
export const AREAS: readonly AreaDirectoryEntry[] = [
  {
    slug: "kamala",
    name: "Камала",
    hint: "Камала",
    subdistrictIds: [1],
    aliases: [
      "kamala",
      "камала",
      "kamala beach",
      "пляж камала",
      "камала бич",
      "камала-бич",
    ],
  },
  {
    slug: "kathu",
    name: "Катху",
    hint: "Катху",
    subdistrictIds: [2],
    aliases: ["kathu", "katu", "катху", "кату"],
  },
  {
    slug: "patong",
    name: "Патонг",
    hint: "Патонг",
    subdistrictIds: [3],
    aliases: [
      "patong",
      "патонг",
      "patong beach",
      "пляж патонг",
      "патонг бич",
      "патонг-бич",
      "patong bay",
      "патонг бэй",
    ],
  },
  {
    slug: "wichit",
    name: "Вичит",
    hint: "Вичит",
    subdistrictIds: [4],
    aliases: ["wichit", "vichit", "вичит", "вичид"],
  },
  {
    slug: "kata",
    name: "Ката",
    hint: "Ката / Карон",
    subdistrictIds: [5],
    aliases: [
      "kata",
      "ката",
      "ката/карон",
      "kata/karon",
      "kata beach",
      "пляж ката",
      "ката бич",
      "kata yai",
      "kata noi",
      "ката яй",
      "ката ной",
      "kata-yai",
      "kata-noi",
      "ката-яй",
      "ката-ной",
    ],
  },
  {
    slug: "karon",
    name: "Карон",
    hint: "Ката / Карон",
    subdistrictIds: [5],
    aliases: [
      "karon",
      "карон",
      "ката/карон",
      "kata/karon",
      "карон/ката",
      "karon/ката",
      "karon beach",
      "пляж карон",
      "карон бич",
      "karon noi",
      "карон ной",
    ],
  },
  {
    slug: "ko-kaew",
    name: "Ко-Кэу",
    hint: "Ко-Кэу",
    subdistrictIds: [6],
    aliases: [
      "ko-kaew",
      "ko kaew",
      "ko-kaeo",
      "ko kaeo",
      "koh kaew",
      "koh-kaew",
      "kohkaew",
      "kokaew",
      "ко-кэу",
      "ко кэу",
      "ко-кеу",
      "ко кеу",
      "ко-кэо",
      "ко кэо",
      "ко-каэо",
      "ко каэо",
      "кокэу",
      "кокеу",
    ],
  },
  {
    slug: "rawai",
    name: "Равай",
    hint: "Равай",
    subdistrictIds: [7],
    aliases: [
      "rawai",
      "равай",
      "раваи",
      "rawai beach",
      "пляж равай",
      "равай бич",
      "nai harn",
      "naiharn",
      "най харн",
      "найхарн",
      "най-харн",
      "nai harn beach",
      "пляж най харн",
      "ya nui",
      "yanui",
      "януи",
      "я нюи",
      "promthep",
      "промтеп",
      "промтхеп",
      "promthep cape",
      "мыс промтеп",
      "равай/най харн",
    ],
  },
  {
    slug: "ratsada",
    name: "Ратсада",
    hint: "Ратсада",
    subdistrictIds: [8],
    aliases: [
      "ratsada",
      "rat sada",
      "rat-sada",
      "ратсада",
      "рассада",
      "рацада",
    ],
  },
  {
    slug: "talat-nuea",
    name: "Талат-Нуэа",
    hint: "Талат-Нуэа",
    subdistrictIds: [9],
    aliases: [
      "talat-nuea",
      "talat nuea",
      "talat-nua",
      "talat nua",
      "talaat nuea",
      "талат-нуэа",
      "талат нуэа",
      "талат-нуа",
      "талат нуа",
      "талат-ныа",
      "талат ныа",
      "талат-нуеа",
      "талат нуеа",
    ],
  },
  {
    slug: "talat-yai",
    name: "Талат-Яй",
    hint: "Талат-Яй",
    subdistrictIds: [10],
    aliases: [
      "talat-yai",
      "talat yai",
      "talaat yai",
      "талат-яй",
      "талат яй",
      "талат-яи",
      "талат яи",
      "талат-йай",
      "талат йай",
      "phuket old town",
      "пхукет олд таун",
      "старый город",
      "old town",
    ],
  },
  {
    slug: "chalong",
    name: "Чалонг",
    hint: "Чалонг",
    subdistrictIds: [11],
    aliases: [
      "chalong",
      "чалонг",
      "чаланг",
      "chalong bay",
      "чалонг бэй",
      "chalong beach",
      "чалонг бич",
      "chalong pier",
      "чалонг пирс",
    ],
  },
  {
    slug: "mai-khao",
    name: "Май-Кхау",
    hint: "Май-Кхау",
    subdistrictIds: [12],
    aliases: [
      "mai-khao",
      "mai khao",
      "maikhao",
      "mai khao beach",
      "пляж май кхао",
      "май-кхау",
      "май кхау",
      "май-кхао",
      "май кхао",
      "майкхау",
      "майкхао",
    ],
  },
  {
    slug: "pa-klok",
    name: "Па-Кхлок",
    hint: "Па-Кхлок",
    subdistrictIds: [13],
    aliases: [
      "pa-klok",
      "pa klok",
      "pa-khlok",
      "pa khlok",
      "paklok",
      "pakhlok",
      "па-кхлок",
      "па кхлок",
      "па-клок",
      "па клок",
      "паклок",
      "пакхлок",
    ],
  },
  {
    slug: "sakhu",
    name: "Сакху",
    hint: "Сакху",
    subdistrictIds: [14],
    aliases: [
      "sakhu",
      "sakhu beach",
      "пляж сакху",
      "сакху",
      "саку",
      "naithon",
      "nai thon",
      "naithon beach",
      "найтон",
      "най-тон",
      "naiyang",
      "nai yang",
      "naiyang beach",
      "найянг",
      "най янг",
      "phuket airport",
      "аэропорт пхукета",
      "аэропорт",
    ],
  },
  {
    slug: "si-sunthon",
    name: "Си-Сунтхон",
    hint: "Си-Сунтхон",
    subdistrictIds: [15],
    aliases: [
      "si-sunthon",
      "si sunthon",
      "sisunthon",
      "si sunthorn",
      "sisunthorn",
      "si-sunthorn",
      "си-сунтхон",
      "си сунтхон",
      "си-сунтон",
      "си сунтон",
      "сисунтхон",
      "сисунтон",
      "си-сунтхорн",
    ],
  },
  {
    slug: "thep-krasattri",
    name: "Тхеп-Красаттри",
    hint: "Тхеп-Красаттри",
    subdistrictIds: [16],
    aliases: [
      "thep-krasattri",
      "thep krasattri",
      "thepkrasattri",
      "thep-krasatri",
      "thep krasatri",
      "тхеп-красаттри",
      "тхеп красаттри",
      "тхеп-красатри",
      "тхеп красатри",
      "теп-красаттри",
      "теп красаттри",
      "теп-красатри",
      "теп красатри",
      "тхепкрасаттри",
    ],
  },
  {
    slug: "surin",
    name: "Сурин",
    hint: "Чернгтале",
    subdistrictIds: [17],
    aliases: [
      "surin",
      "сурин",
      "surin beach",
      "пляж сурин",
      "сурин бич",
      "сурин-бич",
      "surin-beach",
      "чернгтале/сурин",
    ],
  },
  {
    slug: "bangtao",
    name: "Банг Тао",
    hint: "Чернгтале",
    subdistrictIds: [17],
    aliases: [
      "bangtao",
      "bang tao",
      "bang-tao",
      "bangtao beach",
      "bang tao beach",
      "bangtao-beach",
      "bang-tao-beach",
      "бангтао",
      "банг тао",
      "банг-тао",
      "пляж банг тао",
      "банг тао бич",
      "бангтао бич",
    ],
  },
  {
    slug: "cherngtalay",
    name: "Чернгтале",
    hint: "Чернгтале",
    subdistrictIds: [17],
    aliases: [
      "cherngtalay",
      "cherng talay",
      "cherng-talay",
      "choeng thale",
      "choeng-thale",
      "choengthale",
      "chengtalay",
      "чернгтале",
      "чернг тале",
      "чернг-тале",
      "ченгтале",
      "ченг тале",
      "лагуна пхукет",
      "laguna phuket",
      "laguna",
    ],
  },
  {
    slug: "kathu-district",
    name: "Катху (район)",
    hint: "Камала, Катху, Патонг",
    subdistrictIds: [1, 2, 3],
    showInFilters: false,
    aliases: ["kathu-district", "kathu district", "район катху", "катху район"],
  },
  {
    slug: "phuket-town",
    name: "Пхукет-Таун",
    hint: "Вичит, Карон, Ко-Кэу, Равай, Ратсада, Талат-Нуэа, Талат-Яй, Чалонг",
    subdistrictIds: [4, 5, 6, 7, 8, 9, 10, 11],
    showInFilters: false,
    aliases: [
      "phuket-town",
      "phuket town",
      "phuket town district",
      "пхукет-таун",
      "пхукет таун",
      "район пхукет-таун",
      "район пхукет таун",
      "phuket town район",
      "муанг пхукет",
      "mueang phuket",
    ],
  },
  {
    slug: "thalang",
    name: "Тхаланг",
    hint: "Май-Кхау, Па-Кхлок, Сакху, Си-Сунтхон, Тхеп-Красаттри, Чернгтале",
    subdistrictIds: [12, 13, 14, 15, 16, 17],
    showInFilters: false,
    aliases: [
      "thalang",
      "таланг",
      "тхаланг",
      "thalang district",
      "район тхаланг",
      "тхаланг район",
    ],
  },
];

/** Имя и ID должны покрывать все слаги из AREA_SLUGS. */
const areaBySlug = new Map<string, AreaDirectoryEntry>(
  AREAS.map((area) => [area.slug, area]),
);

export function isAreaSlug(value: string): value is AreaSlug {
  return areaBySlug.has(value);
}

/** Нормализует строку для сопоставления названий районов. */
function normalizeToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

const areaByAlias = new Map<string, AreaDirectoryEntry>();
for (const area of AREAS) {
  const tokens = [area.slug, area.name, ...area.aliases].map(normalizeToken);
  for (const token of tokens) {
    if (!token) continue;
    const compact = token.replace(/ /g, "");
    areaByAlias.set(token, area);
    if (compact) areaByAlias.set(compact, area);
  }
}

/** Разрешает слаг/алиас локации в канонический слаг справочника. */
export function resolveAreaSlug(value: string): AreaSlug | null {
  const token = normalizeToken(value);
  if (!token) return null;
  const found =
    areaByAlias.get(token) ?? areaByAlias.get(token.replace(/ /g, ""));
  return found ? found.slug : null;
}

export function getArea(slug: AreaSlug): AreaDirectoryEntry {
  const area = areaBySlug.get(slug);
  if (!area) {
    throw new Error(`Unknown area slug: ${slug}`);
  }
  return area;
}

export function getAreaName(slug: AreaSlug): string {
  return getArea(slug).name;
}

/** Уникальные ID подрайонов для API в порядке выбора районов. */
export function areasToSubdistrictIds(areas: readonly AreaSlug[]): number[] {
  const ids: number[] = [];
  for (const slug of areas) {
    for (const id of getArea(slug).subdistrictIds) {
      if (!ids.includes(id)) {
        ids.push(id);
      }
    }
  }
  return ids;
}

const SUBDISTRICT_LABELS = new Map<number, string>();
for (const area of AREAS) {
  if (area.subdistrictIds.length !== 1) continue;
  const id = area.subdistrictIds[0]!;
  if (!SUBDISTRICT_LABELS.has(id)) {
    SUBDISTRICT_LABELS.set(id, area.hint || area.name);
  }
}

/**
 * Обратное отображение для человекочитаемых подсказок: ID подрайона → площадь.
 * Используется только для отображения, не для выбора фильтров.
 */
export function subdistrictLabel(subdistrictId: number): string | null {
  return SUBDISTRICT_LABELS.get(subdistrictId) ?? null;
}

export const PROPERTY_TYPE_LABELS: Record<PropertyType, string> = {
  apartment: "Апартаменты",
  condo: "Кондо",
  villa: "Вилла",
  house: "Дом",
  townhouse: "Таунхаус",
  penthouse: "Пентхаус",
};

export function isPropertyType(value: string): value is PropertyType {
  return (PROPERTY_TYPES as readonly string[]).includes(value);
}

export function formatBedroomsLabel(bedrooms: number): string {
  if (bedrooms === 0) return "Студия";
  const mod10 = bedrooms % 10;
  const mod100 = bedrooms % 100;
  if (mod10 === 1 && mod100 !== 11) return `${bedrooms} спальня`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${bedrooms} спальни`;
  }
  return `${bedrooms} спален`;
}
