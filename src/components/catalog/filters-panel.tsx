"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AREAS,
  PROPERTY_TYPES,
  PROPERTY_TYPE_LABELS,
  formatBedroomsLabel,
  type AreaSlug,
  type PropertyType,
} from "@/lib/locations";
import {
  createEmptyFilters,
  normalizeCatalogFilters,
  type CatalogFilters,
} from "@/lib/search-params";
import { DATES_HINT } from "@/content/labels";
import type { FiltersView } from "@/lib/catalog/types";

export type FilterSection = "all" | "area" | "budget";

interface FiltersPanelProps {
  section: FilterSection;
  filters: CatalogFilters;
  filtersView: FiltersView;
  onApply: (next: CatalogFilters) => void;
  onClose?: () => void;
}

function toIntOrUndefined(value: string): number | undefined {
  const digits = value.replace(/\D/g, "");
  if (!digits) return undefined;
  const num = Number(digits);
  return Number.isSafeInteger(num) && num > 0 ? num : undefined;
}

function CheckRow({
  checked,
  onChange,
  label,
  hint,
  count,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint?: string;
  count?: number;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 transition hover:bg-secondary/60">
      <Checkbox
        checked={checked}
        onCheckedChange={(next) => onChange(Boolean(next))}
      />
      <span className="flex-1 text-sm leading-snug text-foreground">
        {label}
        {hint ? (
          <span className="block text-xs text-muted-foreground">{hint}</span>
        ) : null}
      </span>
      {count !== undefined ? (
        <span className="text-xs text-muted-foreground tabular-nums">
          {count}
        </span>
      ) : null}
    </label>
  );
}

function toggleValue<T>(list: T[], value: T, checked: boolean): T[] {
  if (checked) return list.includes(value) ? list : [...list, value];
  return list.filter((item) => item !== value);
}

export function FiltersPanel({
  section,
  filters,
  filtersView,
  onApply,
}: FiltersPanelProps) {
  const [draft, setDraft] = useState<CatalogFilters>(() =>
    normalizeCatalogFilters(filters),
  );

  const showAreas = section === "all" || section === "area";
  const showBudget = section === "all" || section === "budget";
  const showTypesAndBedrooms = section === "all";
  const showDates = section === "all";

  const typeOptions = (() => {
    const base =
      filtersView.propertyTypes.length > 0
        ? filtersView.propertyTypes
        : PROPERTY_TYPES.map((type) => ({
            value: type,
            label: PROPERTY_TYPE_LABELS[type],
            count: undefined as number | undefined,
          }));
    const extras = draft.propertyTypes
      .filter((type) => !base.some((opt) => opt.value === type))
      .map((type) => ({
        value: type,
        label: PROPERTY_TYPE_LABELS[type],
        count: undefined as number | undefined,
      }));
    return [...base, ...extras];
  })();

  const bedroomOptions = (() => {
    const base =
      filtersView.bedrooms.length > 0
        ? filtersView.bedrooms
        : [0, 1, 2, 3, 4].map((value) => ({
            value,
            label: formatBedroomsLabel(value),
            count: undefined as number | undefined,
          }));
    const extras = draft.bedrooms
      .filter((value) => !base.some((opt) => opt.value === value))
      .map((value) => ({
        value,
        label: formatBedroomsLabel(value),
        count: undefined as number | undefined,
      }));
    return [...base, ...extras].sort((a, b) => a.value - b.value);
  })();

  const apply = () => {
    onApply(normalizeCatalogFilters({ ...draft, page: 1 }));
  };

  const resetSection = () => {
    if (section === "area") {
      setDraft((prev) => ({ ...prev, areas: [] }));
      return;
    }
    if (section === "budget") {
      setDraft((prev) => ({
        ...prev,
        priceMin: undefined,
        priceMax: undefined,
      }));
      return;
    }
    const empty = createEmptyFilters();
    setDraft((prev) => ({
      ...empty,
      sort: prev.sort,
      pageSize: prev.pageSize,
      fallback: prev.fallback,
    }));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
        {showAreas && (
          <section aria-labelledby="filter-areas-title" className="space-y-1">
            <h3 id="filter-areas-title" className="text-sm font-semibold">
              Район
            </h3>
            <p className="pb-1 text-xs text-muted-foreground">
              Выберите один или несколько районов.
            </p>
            <div className="grid gap-0.5">
              {AREAS.filter((area) => area.showInFilters !== false).map(
                (area) => {
                  let count: number | undefined;
                  for (const id of area.subdistrictIds) {
                    const found = filtersView.subdistricts.find(
                      (s) => s.value === id,
                    );
                    if (found) count = (count ?? 0) + found.count;
                  }
                  return (
                    <CheckRow
                      key={area.slug}
                      checked={draft.areas.includes(area.slug)}
                      onChange={(next) =>
                        setDraft((prev) => ({
                          ...prev,
                          areas: toggleValue<AreaSlug>(
                            prev.areas,
                            area.slug,
                            next,
                          ),
                        }))
                      }
                      label={area.name}
                      hint={area.hint !== area.name ? area.hint : undefined}
                      count={count}
                    />
                  );
                },
              )}
            </div>
          </section>
        )}

        {showTypesAndBedrooms && (
          <>
            <section aria-labelledby="filter-types-title" className="space-y-1">
              <h3 id="filter-types-title" className="text-sm font-semibold">
                Тип жилья
              </h3>
              <div className="grid gap-0.5">
                {typeOptions.map((option) => (
                  <CheckRow
                    key={option.value}
                    checked={draft.propertyTypes.includes(option.value)}
                    onChange={(next) =>
                      setDraft((prev) => ({
                        ...prev,
                        propertyTypes: toggleValue<PropertyType>(
                          prev.propertyTypes,
                          option.value,
                          next,
                        ),
                      }))
                    }
                    label={option.label}
                    count={option.count}
                  />
                ))}
              </div>
            </section>

            <section
              aria-labelledby="filter-bedrooms-title"
              className="space-y-1"
            >
              <h3 id="filter-bedrooms-title" className="text-sm font-semibold">
                Спальни
              </h3>
              <div className="grid gap-0.5">
                {bedroomOptions.map((option) => (
                  <CheckRow
                    key={option.value}
                    checked={draft.bedrooms.includes(option.value)}
                    onChange={(next) =>
                      setDraft((prev) => ({
                        ...prev,
                        bedrooms: toggleValue<number>(
                          prev.bedrooms,
                          option.value,
                          next,
                        ),
                      }))
                    }
                    label={option.label}
                    count={option.count}
                  />
                ))}
              </div>
            </section>
          </>
        )}

        {showBudget && (
          <section aria-labelledby="filter-budget-title" className="space-y-3">
            <h3 id="filter-budget-title" className="text-sm font-semibold">
              Бюджет, ₽/мес
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="filter-price-min">От</Label>
                <Input
                  id="filter-price-min"
                  inputMode="numeric"
                  className="h-11"
                  placeholder="Например, 50000"
                  value={draft.priceMin ?? ""}
                  onChange={(event) => {
                    const value = toIntOrUndefined(event.target.value);
                    setDraft((prev) => ({ ...prev, priceMin: value }));
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="filter-price-max">До</Label>
                <Input
                  id="filter-price-max"
                  inputMode="numeric"
                  className="h-11"
                  placeholder="Например, 200000"
                  value={draft.priceMax ?? ""}
                  onChange={(event) => {
                    const value = toIntOrUndefined(event.target.value);
                    setDraft((prev) => ({ ...prev, priceMax: value }));
                  }}
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Максимальный бюджет — жёсткое ограничение по цене в рублях.
            </p>
          </section>
        )}

        {showDates && (
          <section aria-labelledby="filter-dates-title" className="space-y-3">
            <h3 id="filter-dates-title" className="text-sm font-semibold">
              Даты поездки
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="filter-check-in">Заезд</Label>
                <Input
                  id="filter-check-in"
                  type="date"
                  className="h-11"
                  value={draft.checkIn ?? ""}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      checkIn: event.target.value || undefined,
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="filter-check-out">Выезд</Label>
                <Input
                  id="filter-check-out"
                  type="date"
                  className="h-11"
                  value={draft.checkOut ?? ""}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      checkOut: event.target.value || undefined,
                    }))
                  }
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Даты не фильтруют выдачу каталога: {DATES_HINT}.
            </p>
          </section>
        )}
      </div>

      <div className="flex flex-col gap-2 border-t border-border/70 p-4 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          className="min-h-11 rounded-xl sm:min-h-10"
          onClick={resetSection}
        >
          Сбросить
        </Button>
        <Button
          type="button"
          className="min-h-11 rounded-xl sm:min-h-10"
          onClick={apply}
        >
          Применить
        </Button>
      </div>
    </div>
  );
}
