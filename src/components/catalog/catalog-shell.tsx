"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryStates } from "nuqs";
import {
  ChevronDown,
  Loader2,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  ResponsiveSheet,
  ResponsiveSheetBody,
  ResponsiveSheetContent,
  ResponsiveSheetDescription,
  ResponsiveSheetHeader,
  ResponsiveSheetTitle,
} from "@/components/ui/responsive-sheet";
import {
  AI_SEARCH_DESCRIPTION,
  AI_SEARCH_TITLE,
  DATES_HINT,
  FALLBACK_CHIP_LABEL,
  SEARCH_BUTTON_LABEL,
  SEARCH_PLACEHOLDER,
} from "@/content/labels";
import {
  FiltersPanel,
  type FilterSection,
} from "@/components/catalog/filters-panel";
import { clearCatalogRestore } from "@/components/catalog/scroll-memory";
import { shouldTrackOnce } from "@/lib/analytics/dedupe";
import { track, trackUiClick } from "@/lib/analytics/client";
import type { FiltersView } from "@/lib/catalog/types";
import {
  AI_APPLIED_FIELDS,
  AI_ERROR_CODES,
  AI_NOTICE_CODES,
  type AiErrorCode,
  type AiRecognizedEvent,
} from "@/lib/validation/events";
import { formatDateRange } from "@/lib/dates";
import { formatNumber } from "@/lib/format";
import {
  AREAS,
  PROPERTY_TYPE_LABELS,
  formatBedroomsLabel,
  getAreaName,
} from "@/lib/locations";
import {
  createEmptyFilters,
  filtersToQueryString,
  filtersToUrlState,
  hasActiveSearchFilters,
  normalizeCatalogFilters,
  toSearchFiltersPayload,
  withFilterChange,
  type CatalogFilters,
} from "@/lib/search-params";
import { catalogParsers } from "@/lib/search-params-client";

type SearchMode = "manual" | "ai" | "deeplink";
type AiOutcome = "applied" | "partial" | "failed";

interface AiFeedback {
  outcome?: AiOutcome;
  notices: string[];
  unsupported: string[];
  error?: string;
}

interface AiSearchResponse {
  ok: boolean;
  outcome?: AiOutcome;
  filters?: unknown;
  notices?: string[];
  ai_notice_codes?: unknown;
  ai_applied?: unknown;
  ai_recognized?: unknown;
  unsupported_conditions?: string[];
  error?: { code?: string; message?: string };
}

function pickList<T extends string>(
  value: unknown,
  allowed: readonly T[],
): T[] {
  if (!Array.isArray(value)) return [];
  const allowedSet = new Set<string>(allowed);
  const result: T[] = [];
  for (const item of value) {
    if (
      typeof item === "string" &&
      allowedSet.has(item) &&
      !result.includes(item as T)
    ) {
      result.push(item as T);
    }
  }
  return result;
}

function mapAiErrorCode(code: string | undefined): AiErrorCode {
  if (
    typeof code === "string" &&
    (AI_ERROR_CODES as readonly string[]).includes(code)
  ) {
    return code as AiErrorCode;
  }
  return "ai_unavailable";
}

function catalogStateForEvent(filters: CatalogFilters): {
  check_in?: string;
  check_out?: string;
  fallback?: "patong";
  page: number;
  page_size: number;
} {
  const state: {
    check_in?: string;
    check_out?: string;
    fallback?: "patong";
    page: number;
    page_size: number;
  } = {
    page: filters.page,
    page_size: filters.pageSize,
  };
  if (filters.checkIn && filters.checkOut) {
    state.check_in = filters.checkIn;
    state.check_out = filters.checkOut;
  }
  if (filters.fallback) state.fallback = filters.fallback;
  return state;
}

interface CatalogShellProps {
  filters: CatalogFilters;
  filtersView: FiltersView;
  resultCount: number;
  isFallback: boolean;
  fallbackMessage?: string;
  dateNotice?: string;
  initialSearchMode: SearchMode;
  children: ReactNode;
}

const CHIP_CLASS =
  "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1 text-sm font-medium text-foreground shadow-xs transition hover:border-foreground/20 hover:bg-secondary/70 md:min-h-8";

export function CatalogShell({
  filters,
  filtersView,
  resultCount,
  isFallback,
  fallbackMessage,
  dateNotice,
  initialSearchMode,
  children,
}: CatalogShellProps) {
  const [, setQueryStates] = useQueryStates(catalogParsers, {
    shallow: false,
    history: "push",
    scroll: false,
  });
  const [phrase, setPhrase] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [feedback, setFeedback] = useState<AiFeedback | null>(null);
  const [sheet, setSheet] = useState<FilterSection | null>(null);

  const modeRef = useRef<SearchMode>(initialSearchMode);
  const [pendingSearch, setPendingSearch] = useState<{
    mode: SearchMode;
    query: string;
  } | null>(null);
  const appliedPendingRef = useRef<typeof pendingSearch>(null);
  const lastSearchSignature = useRef<string | null>(null);

  useEffect(() => {
    const currentFiltersQuery = filtersToQueryString(
      normalizeCatalogFilters(filters),
    );
    if (pendingSearch && appliedPendingRef.current !== pendingSearch) {
      if (pendingSearch.query !== currentFiltersQuery) return;
      appliedPendingRef.current = pendingSearch;
      modeRef.current = pendingSearch.mode;
    }
    const signature = JSON.stringify({
      filters: toSearchFiltersPayload(filters),
      checkIn: filters.checkIn,
      checkOut: filters.checkOut,
      fallback: filters.fallback,
      page: filters.page,
      pageSize: filters.pageSize,
      count: resultCount,
      mode: modeRef.current,
    });
    if (lastSearchSignature.current === signature) return;
    lastSearchSignature.current = signature;
    if (!shouldTrackOnce(`search:${signature}`, 10_000)) return;
    track({
      event_type: "search",
      search_mode: modeRef.current,
      result_count: resultCount,
      filters: toSearchFiltersPayload(filters),
      ...catalogStateForEvent(filters),
    });
  }, [filters, resultCount, pendingSearch]);

  const applyFilters = (
    next: CatalogFilters,
    mode: SearchMode,
    clearFeedback = true,
  ) => {
    const normalized = normalizeCatalogFilters(next);
    setPendingSearch({
      mode,
      query: filtersToQueryString(normalized),
    });
    clearCatalogRestore();
    if (clearFeedback) setFeedback(null);
    void setQueryStates(filtersToUrlState(normalized), {
      scroll: false,
    });
  };

  const updateFilters = (patch: Partial<CatalogFilters>) => {
    applyFilters(withFilterChange(filters, patch), "manual");
  };

  const handleAiSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (aiLoading) return;
    const trimmed = phrase.trim();
    if (!trimmed) {
      setFeedback({
        notices: [],
        unsupported: [],
        error: "Опишите, какое жильё ищете.",
      });
      return;
    }
    setAiLoading(true);
    setFeedback(null);
    let aiErrorCode: AiErrorCode = "network";
    try {
      const response = await fetch("/api/ai/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ phrase: trimmed, currentFilters: filters }),
      });
      aiErrorCode = "ai_unavailable";
      let payload: AiSearchResponse | null = null;
      try {
        payload = (await response.json()) as AiSearchResponse;
      } catch {
        payload = null;
      }
      if (!response.ok || !payload?.ok) {
        aiErrorCode = mapAiErrorCode(payload?.error?.code);
        throw new Error(
          payload?.error?.message ||
            "Не удалось разобрать запрос. Текущая выдача сохранена — попробуйте ещё раз или используйте фильтры.",
        );
      }
      const outcome: AiOutcome =
        payload.outcome === "applied" ||
        payload.outcome === "partial" ||
        payload.outcome === "failed"
          ? payload.outcome
          : "failed";
      const merged = normalizeCatalogFilters(
        (payload.filters as CatalogFilters | undefined) ?? filters,
      );
      const notices = Array.isArray(payload.notices)
        ? payload.notices.filter(
            (item): item is string => typeof item === "string",
          )
        : [];
      const unsupported = Array.isArray(payload.unsupported_conditions)
        ? payload.unsupported_conditions.filter(
            (item): item is string => typeof item === "string",
          )
        : [];
      const noticeCodes = pickList(payload.ai_notice_codes, AI_NOTICE_CODES);
      const appliedFields = pickList(payload.ai_applied, AI_APPLIED_FIELDS);
      const recognized =
        payload.ai_recognized &&
        typeof payload.ai_recognized === "object" &&
        !Array.isArray(payload.ai_recognized)
          ? (payload.ai_recognized as AiRecognizedEvent)
          : undefined;
      track({
        event_type: "ai_search",
        ai_outcome: outcome,
        filters: toSearchFiltersPayload(merged),
        ...catalogStateForEvent(merged),
        ...(recognized ? { ai_recognized: recognized } : {}),
        ...(appliedFields.length > 0 ? { ai_applied: appliedFields } : {}),
        ...(unsupported.length > 0
          ? { ai_unsupported_conditions: unsupported }
          : {}),
        ...(noticeCodes.length > 0 ? { ai_notice_codes: noticeCodes } : {}),
      });
      setFeedback({ outcome, notices, unsupported });
      if (outcome !== "failed") {
        setPhrase("");
        const changed =
          filtersToQueryString(merged) !== filtersToQueryString(filters);
        if (changed) {
          applyFilters(merged, "ai", false);
        } else {
          setPendingSearch({
            mode: "ai",
            query: filtersToQueryString(normalizeCatalogFilters(merged)),
          });
          clearCatalogRestore();
          void setQueryStates(filtersToUrlState(merged), { scroll: false });
        }
      }
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : "Не удалось разобрать запрос. Текущая выдача сохранена.";
      setFeedback({ notices: [], unsupported: [], error: message });
      track({
        event_type: "ai_search",
        ai_outcome: "failed",
        filters: toSearchFiltersPayload(filters),
        ...catalogStateForEvent(filters),
        ai_error_code: aiErrorCode,
      });
    } finally {
      setAiLoading(false);
    }
  };

  const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
  for (const area of filters.areas) {
    chips.push({
      key: `area-${area}`,
      label: getAreaName(area),
      onRemove: () =>
        updateFilters({ areas: filters.areas.filter((item) => item !== area) }),
    });
  }
  for (const type of filters.propertyTypes) {
    chips.push({
      key: `type-${type}`,
      label: PROPERTY_TYPE_LABELS[type],
      onRemove: () =>
        updateFilters({
          propertyTypes: filters.propertyTypes.filter((item) => item !== type),
        }),
    });
  }
  for (const bedroom of filters.bedrooms) {
    chips.push({
      key: `bed-${bedroom}`,
      label: formatBedroomsLabel(bedroom),
      onRemove: () =>
        updateFilters({
          bedrooms: filters.bedrooms.filter((item) => item !== bedroom),
        }),
    });
  }
  if (filters.priceMin !== undefined || filters.priceMax !== undefined) {
    let label: string;
    if (filters.priceMin !== undefined && filters.priceMax !== undefined) {
      label = `${formatNumber(filters.priceMin)}–${formatNumber(filters.priceMax)} ₽/мес`;
    } else if (filters.priceMax !== undefined) {
      label = `до ${formatNumber(filters.priceMax)} ₽/мес`;
    } else {
      label = `от ${formatNumber(filters.priceMin!)} ₽/мес`;
    }
    chips.push({
      key: "price",
      label,
      onRemove: () =>
        updateFilters({ priceMin: undefined, priceMax: undefined }),
    });
  }
  if (filters.checkIn && filters.checkOut) {
    chips.push({
      key: "dates",
      label: `${formatDateRange(filters.checkIn, filters.checkOut)} · ${DATES_HINT}`,
      onRemove: () =>
        updateFilters({ checkIn: undefined, checkOut: undefined }),
    });
  }

  const hasFilters =
    hasActiveSearchFilters(filters) || Boolean(filters.fallback);

  const hasFeedback =
    feedback !== null &&
    (Boolean(feedback.error) ||
      feedback.unsupported.length > 0 ||
      feedback.notices.length > 0);

  const showAreaHint = filters.areas.some(
    (slug) => AREAS.find((a) => a.slug === slug)?.hint !== getAreaName(slug),
  );

  return (
    <div className="relative z-10 -mt-[18px] space-y-4 sm:-mt-36 md:-mt-[180px] lg:-mt-[205px]">
      <section
        aria-label="Поиск жилья"
        className="rounded-3xl border border-border bg-card p-4 shadow-[0_24px_60px_-30px_rgba(20,58,50,0.35)] sm:p-6 lg:max-w-[70%]"
      >
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-4">
          <div className="flex items-center gap-2.5">
            <Sparkles
              className="size-5 shrink-0 fill-brand-yellow text-brand-yellow sm:size-6"
              aria-hidden="true"
            />
            <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {AI_SEARCH_TITLE}
            </h2>
          </div>
          <p className="text-sm text-muted-foreground sm:border-l sm:border-border sm:pl-4 sm:text-base">
            {AI_SEARCH_DESCRIPTION}
          </p>
        </div>

        <form
          onSubmit={handleAiSubmit}
          className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center"
        >
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-3.5 left-3.5 size-5 text-muted-foreground"
              aria-hidden="true"
            />
            <label htmlFor="ai-search-input" className="sr-only">
              Опишите, какое жильё ищете
            </label>
            <textarea
              id="ai-search-input"
              name="query"
              rows={1}
              maxLength={1000}
              value={phrase}
              onChange={(event) => setPhrase(event.target.value)}
              placeholder={SEARCH_PLACEHOLDER}
              className="block min-h-20 w-full resize-none rounded-xl border border-input bg-background/60 py-3 pr-4 pl-11 text-base leading-6 text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:bg-card focus-visible:ring-3 focus-visible:ring-ring/15 sm:min-h-12 sm:py-2.5"
              onKeyDown={(event) => {
                if (
                  event.key !== "Enter" ||
                  event.shiftKey ||
                  event.nativeEvent.isComposing
                ) {
                  return;
                }
                if (
                  window.matchMedia("(pointer: coarse)").matches ||
                  window.matchMedia("(max-width: 639px)").matches
                ) {
                  return;
                }
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }}
            />
          </div>
          <Button
            type="submit"
            size="lg"
            className="min-h-12 w-full shrink-0 gap-2 rounded-xl px-6 text-base font-bold sm:w-auto"
            disabled={aiLoading}
            aria-busy={aiLoading}
          >
            {aiLoading ? (
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
            ) : null}
            {SEARCH_BUTTON_LABEL}
          </Button>
        </form>

        {hasFeedback && feedback ? (
          <div
            role="status"
            aria-live="polite"
            className="mt-3 space-y-1 rounded-xl border border-border bg-background/70 px-3.5 py-2.5 text-sm text-foreground"
          >
            {feedback.error ? <p>{feedback.error}</p> : null}
            {feedback.unsupported.length > 0 ? (
              <p>
                Нельзя учесть фильтрами каталога:{" "}
                {feedback.unsupported.join(", ")}. Эти пожелания уточнит
                менеджер.
              </p>
            ) : null}
            {feedback.notices.map((notice) => (
              <p key={notice} className="text-muted-foreground">
                {notice}
              </p>
            ))}
          </div>
        ) : null}

        <div className="mt-3.5 flex flex-wrap items-center gap-1.5 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 gap-1 rounded-xl px-2.5 text-[0.8125rem] sm:gap-1.5 sm:px-3.5 sm:text-sm md:min-h-10"
            onClick={() => {
              trackUiClick("filter_open", "filter=area");
              setSheet("area");
            }}
          >
            Район
            {filters.areas.length > 0 ? (
              <span
                className="size-1.5 rounded-full bg-brand-yellow ring-2 ring-brand-yellow/30"
                aria-hidden="true"
              />
            ) : null}
            <ChevronDown
              className="size-3.5 text-muted-foreground sm:size-4"
              aria-hidden="true"
            />
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 gap-1 rounded-xl px-2.5 text-[0.8125rem] sm:gap-1.5 sm:px-3.5 sm:text-sm md:min-h-10"
            onClick={() => {
              trackUiClick("filter_open", "filter=budget");
              setSheet("budget");
            }}
          >
            Бюджет
            {filters.priceMin !== undefined ||
            filters.priceMax !== undefined ? (
              <span
                className="size-1.5 rounded-full bg-brand-yellow ring-2 ring-brand-yellow/30"
                aria-hidden="true"
              />
            ) : null}
            <ChevronDown
              className="size-3.5 text-muted-foreground sm:size-4"
              aria-hidden="true"
            />
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 gap-1 rounded-xl px-2.5 text-[0.8125rem] sm:gap-1.5 sm:px-3.5 sm:text-sm md:min-h-10"
            onClick={() => {
              trackUiClick("filter_open", "filter=all");
              setSheet("all");
            }}
          >
            <SlidersHorizontal
              className="size-3.5 text-muted-foreground sm:size-4"
              aria-hidden="true"
            />
            Все фильтры
          </Button>
        </div>
      </section>

      {(dateNotice || chips.length > 0 || isFallback) && (
        <section aria-label="Активные фильтры" className="space-y-2">
          {dateNotice ? (
            <p
              role="status"
              className="rounded-xl border border-border bg-card px-3.5 py-2.5 text-sm text-foreground"
            >
              {dateNotice}
            </p>
          ) : null}
          {(chips.length > 0 || isFallback) && (
            <div className="flex flex-wrap items-center gap-2">
              {chips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  className={CHIP_CLASS}
                  onClick={() => {
                    trackUiClick("chip_remove", `chip=${chip.key}`);
                    chip.onRemove();
                  }}
                  aria-label={`Убрать фильтр: ${chip.label}`}
                >
                  <span>{chip.label}</span>
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              ))}
              {isFallback ? (
                <button
                  type="button"
                  className={CHIP_CLASS}
                  onClick={() => updateFilters({ fallback: undefined })}
                  aria-label={`Убрать: ${FALLBACK_CHIP_LABEL}`}
                >
                  <span>{FALLBACK_CHIP_LABEL}</span>
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              ) : null}
              {hasFilters ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11 rounded-full px-3.5 md:min-h-8"
                  onClick={() => {
                    trackUiClick("filter_reset");
                    applyFilters(
                      {
                        ...createEmptyFilters(),
                        sort: filters.sort,
                        pageSize: filters.pageSize,
                      },
                      "manual",
                    );
                  }}
                >
                  Сбросить всё
                </Button>
              ) : null}
            </div>
          )}
          {showAreaHint && !isFallback ? (
            <p className="text-xs text-muted-foreground">
              «Ката» и «Карон» в каталоге соответствуют одному подрайону (Ката /
              Карон), «Сурин», «Банг Тао» и «Чернгтале» — подрайону Чернгтале.
            </p>
          ) : null}
        </section>
      )}

      {isFallback && fallbackMessage ? (
        <p
          role="status"
          className="rounded-xl border border-primary/60 bg-accent px-3.5 py-2.5 text-sm text-foreground"
        >
          {fallbackMessage}
        </p>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          Найдено объявлений:{" "}
          <span className="font-semibold text-foreground">{resultCount}</span>
        </p>
        <div className="flex items-center gap-2">
          <label
            htmlFor="catalog-sort"
            className="shrink-0 text-sm text-muted-foreground"
          >
            Сортировка:
          </label>
          <div className="relative">
            <select
              id="catalog-sort"
              value={filters.sort}
              onChange={(event) => {
                const sort =
                  event.target.value === "price_desc"
                    ? "price_desc"
                    : "price_asc";
                trackUiClick("sort_change", `sort=${sort}`);
                applyFilters(withFilterChange(filters, { sort }), "manual");
              }}
              className="min-h-11 w-full appearance-none rounded-xl border border-input bg-card py-2 pr-9 pl-3.5 text-sm font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/15 sm:min-h-10"
            >
              <option value="price_asc">Сначала дешевле</option>
              <option value="price_desc">Сначала дороже</option>
            </select>
            <ChevronDown
              className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      <div id="catalog-results" className="scroll-mt-24">
        {children}
      </div>

      <ResponsiveSheet
        open={sheet !== null}
        onOpenChange={(open) => {
          if (!open) setSheet(null);
        }}
      >
        <ResponsiveSheetContent variant="side">
          <ResponsiveSheetHeader>
            <ResponsiveSheetTitle>
              {sheet === "area"
                ? "Район"
                : sheet === "budget"
                  ? "Бюджет"
                  : "Все фильтры"}
            </ResponsiveSheetTitle>
            <ResponsiveSheetDescription>
              {sheet === "budget"
                ? "Цена в рублях за месяц."
                : sheet === "all"
                  ? "Район, тип жилья, спальни, бюджет и даты поездки."
                  : "Основные районы Пхукета."}
            </ResponsiveSheetDescription>
          </ResponsiveSheetHeader>
          <ResponsiveSheetBody className="p-0">
            {sheet ? (
              <FiltersPanel
                key={sheet}
                section={sheet}
                filters={filters}
                filtersView={filtersView}
                onApply={(next) => {
                  if (sheet) {
                    trackUiClick("filter_apply", `filter=${sheet}`);
                  }
                  applyFilters(next, "manual");
                  setSheet(null);
                }}
              />
            ) : null}
          </ResponsiveSheetBody>
        </ResponsiveSheetContent>
      </ResponsiveSheet>
    </div>
  );
}
