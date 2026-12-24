import { describe, expect, it } from "vitest";

import {
  AREAS,
  areasToSubdistrictIds,
  formatBedroomsLabel,
  getArea,
  resolveAreaSlug,
  subdistrictLabel,
} from "./locations";

describe("locations directory", () => {
  it("маппит слаги в целевые subdistrict_id", () => {
    expect(getArea("kata").subdistrictId).toBe(5);
    expect(getArea("karon").subdistrictId).toBe(5);
    expect(getArea("surin").subdistrictId).toBe(17);
    expect(getArea("bangtao").subdistrictId).toBe(17);
    expect(getArea("patong").subdistrictId).toBe(3);
  });

  it("схлопывает дубли подрайонов при запросе в API", () => {
    expect(
      areasToSubdistrictIds(["surin", "bangtao", "kata", "karon"]),
    ).toEqual([17, 5]);
    expect(areasToSubdistrictIds(["kata", "karon", "kata"])).toEqual([5]);
    expect(areasToSubdistrictIds(["patong"])).toEqual([3]);
  });

  it("распознаёт русские, английские и транслит-алиасы", () => {
    expect(resolveAreaSlug("Ката")).toBe("kata");
    expect(resolveAreaSlug("Karon")).toBe("karon");
    expect(resolveAreaSlug("банг тао")).toBe("bangtao");
    expect(resolveAreaSlug("Bang-Tao")).toBe("bangtao");
    expect(resolveAreaSlug("Патонг")).toBe("patong");
    expect(resolveAreaSlug("неизвестный")).toBeNull();
  });

  it("содержит подсказки для объединённых районов", () => {
    expect(getArea("kata").hint).toBe("Ката / Карон");
    expect(getArea("surin").hint).toBe("Чернгтале");
    expect(AREAS).toHaveLength(5);
    expect(subdistrictLabel(5)).toBe("Ката / Карон");
  });

  it("склоняет спальни", () => {
    expect(formatBedroomsLabel(0)).toBe("Студия");
    expect(formatBedroomsLabel(1)).toBe("1 спальня");
    expect(formatBedroomsLabel(2)).toBe("2 спальни");
    expect(formatBedroomsLabel(5)).toBe("5 спален");
  });
});
