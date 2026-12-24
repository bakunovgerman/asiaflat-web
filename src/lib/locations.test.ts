import { describe, expect, it } from "vitest";

import {
  AREAS,
  AREA_SLUGS,
  areasToSubdistrictIds,
  formatBedroomsLabel,
  getArea,
  resolveAreaSlug,
  subdistrictLabel,
} from "./locations";

describe("locations directory", () => {
  it("маппит слаги в целевые subdistrict_id", () => {
    expect(getArea("kata").subdistrictIds).toEqual([5]);
    expect(getArea("karon").subdistrictIds).toEqual([5]);
    expect(getArea("surin").subdistrictIds).toEqual([17]);
    expect(getArea("bangtao").subdistrictIds).toEqual([17]);
    expect(getArea("cherngtalay").subdistrictIds).toEqual([17]);
    expect(getArea("patong").subdistrictIds).toEqual([3]);
    expect(getArea("rawai").subdistrictIds).toEqual([7]);
    expect(getArea("kathu-district").subdistrictIds).toEqual([1, 2, 3]);
  });

  it("покрывает все 17 подрайонов и 3 района из БД", () => {
    const visibleIds = new Set(
      AREAS.filter((area) => area.showInFilters !== false).flatMap(
        (area) => area.subdistrictIds,
      ),
    );
    for (let id = 1; id <= 17; id += 1) {
      expect(visibleIds.has(id)).toBe(true);
      expect(subdistrictLabel(id)).toBeTruthy();
    }
    expect(getArea("phuket-town").subdistrictIds).toEqual([
      4, 5, 6, 7, 8, 9, 10, 11,
    ]);
    expect(getArea("thalang").subdistrictIds).toEqual([
      12, 13, 14, 15, 16, 17,
    ]);
    expect(AREAS.every((area) => AREA_SLUGS.includes(area.slug))).toBe(true);
    expect(new Set(AREA_SLUGS).size).toBe(AREA_SLUGS.length);
  });

  it("схлопывает дубли подрайонов при запросе в API", () => {
    expect(
      areasToSubdistrictIds(["surin", "bangtao", "kata", "karon"]),
    ).toEqual([17, 5]);
    expect(areasToSubdistrictIds(["kata", "karon", "kata"])).toEqual([5]);
    expect(areasToSubdistrictIds(["patong"])).toEqual([3]);
    expect(areasToSubdistrictIds(["kathu-district", "kathu"])).toEqual([
      1, 2, 3,
    ]);
  });

  it("распознаёт русские, английские и транслит-алиасы", () => {
    expect(resolveAreaSlug("Ката")).toBe("kata");
    expect(resolveAreaSlug("Karon")).toBe("karon");
    expect(resolveAreaSlug("банг тао")).toBe("bangtao");
    expect(resolveAreaSlug("Bang-Tao")).toBe("bangtao");
    expect(resolveAreaSlug("Патонг")).toBe("patong");
    expect(resolveAreaSlug("Равай")).toBe("rawai");
    expect(resolveAreaSlug("Rawai")).toBe("rawai");
    expect(resolveAreaSlug("Най Харн")).toBe("rawai");
    expect(resolveAreaSlug("Nai Harn")).toBe("rawai");
    expect(resolveAreaSlug("Ко-Кэу")).toBe("ko-kaew");
    expect(resolveAreaSlug("Koh Kaew")).toBe("ko-kaew");
    expect(resolveAreaSlug("Май-Кхау")).toBe("mai-khao");
    expect(resolveAreaSlug("Mai Khao")).toBe("mai-khao");
    expect(resolveAreaSlug("Па-Кхлок")).toBe("pa-klok");
    expect(resolveAreaSlug("Си-Сунтхон")).toBe("si-sunthon");
    expect(resolveAreaSlug("Чернгтале")).toBe("cherngtalay");
    expect(resolveAreaSlug("Choeng Thale")).toBe("cherngtalay");
    expect(resolveAreaSlug("Талат-Нуэа")).toBe("talat-nuea");
    expect(resolveAreaSlug("Талат-Яй")).toBe("talat-yai");
    expect(resolveAreaSlug("Тхаланг")).toBe("thalang");
    expect(resolveAreaSlug("Пхукет-Таун")).toBe("phuket-town");
    expect(resolveAreaSlug("неизвестный")).toBeNull();
  });

  it("содержит подсказки для объединённых районов", () => {
    expect(getArea("kata").hint).toBe("Ката / Карон");
    expect(getArea("surin").hint).toBe("Чернгтале");
    expect(getArea("rawai").name).toBe("Равай");
    expect(AREAS.filter((a) => a.showInFilters !== false)).toHaveLength(20);
    expect(subdistrictLabel(5)).toBe("Ката / Карон");
    expect(subdistrictLabel(17)).toBe("Чернгтале");
    expect(subdistrictLabel(7)).toBe("Равай");
  });

  it("склоняет спальни", () => {
    expect(formatBedroomsLabel(0)).toBe("Студия");
    expect(formatBedroomsLabel(1)).toBe("1 спальня");
    expect(formatBedroomsLabel(2)).toBe("2 спальни");
    expect(formatBedroomsLabel(5)).toBe("5 спален");
  });
});
