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
  /** Целевой `subdistrict_id` в API каталога. */
  subdistrictId: number;
  /** Алиасы: русские, английские, транслит. */
  aliases: readonly string[];
}

export const AREA_SLUGS = [
  "kata",
  "karon",
  "surin",
  "bangtao",
  "patong",
] as const;

export type AreaSlug = (typeof AREA_SLUGS)[number];

/**
 * Статический справочник локаций. Построен на подрайонах каталога:
 * дубли (Сурин+Банг Тао → 17, Ката+Карон → 5) схлопываются при запросе в API.
 */
export const AREAS: readonly AreaDirectoryEntry[] = [
  {
    slug: "kata",
    name: "Ката",
    hint: "Ката / Карон",
    subdistrictId: 5,
    aliases: ["kata", "ката", "ката/карон"],
  },
  {
    slug: "karon",
    name: "Карон",
    hint: "Ката / Карон",
    subdistrictId: 5,
    aliases: ["karon", "карон"],
  },
  {
    slug: "surin",
    name: "Сурин",
    hint: "Чернгтале",
    subdistrictId: 17,
    aliases: ["surin", "сурин", "чернгтале", "чернгтале/сурин", "chengtalay"],
  },
  {
    slug: "bangtao",
    name: "Банг Тао",
    hint: "Чернгтале",
    subdistrictId: 17,
    aliases: [
      "bangtao",
      "bang tao",
      "бангтао",
      "банг тао",
      "банг-тао",
      "bang-tao",
    ],
  },
  {
    slug: "patong",
    name: "Патонг",
    hint: "Патонг",
    subdistrictId: 3,
    aliases: ["patong", "патонг"],
  },
];

const areaBySlug = new Map<string, AreaDirectoryEntry>(
  AREAS.map((area) => [area.slug, area]),
);

function normalizeToken(value: string): string {
  return value.trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
}

const areaByAlias = new Map<string, AreaDirectoryEntry>();
for (const area of AREAS) {
  areaByAlias.set(normalizeToken(area.slug), area);
  areaByAlias.set(normalizeToken(area.name), area);
  for (const alias of area.aliases) {
    areaByAlias.set(normalizeToken(alias), area);
  }
}

/** Разрешает слаг/алиас локации в канонический слаг справочника. */
export function resolveAreaSlug(value: string): AreaSlug | null {
  const found = areaByAlias.get(normalizeToken(value));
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

export function isAreaSlug(value: string): value is AreaSlug {
  return areaBySlug.has(value);
}

/** Уникальные ID подрайонов для API в порядке выбора районов. */
export function areasToSubdistrictIds(areas: readonly AreaSlug[]): number[] {
  const ids: number[] = [];
  for (const slug of areas) {
    const id = getArea(slug).subdistrictId;
    if (!ids.includes(id)) {
      ids.push(id);
    }
  }
  return ids;
}

/**
 * Обратное отображение для человекочитаемых подсказок: ID подрайона → площадь.
 * Используется только для отображения, не для выбора фильтров.
 */
export function subdistrictLabel(subdistrictId: number): string | null {
  if (subdistrictId === 5) return "Ката / Карон";
  if (subdistrictId === 17) return "Сурин / Банг Тао";
  if (subdistrictId === 3) return "Патонг";
  return null;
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
