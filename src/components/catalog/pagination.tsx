"use client";

import { useState } from "react";
import { useQueryStates } from "nuqs";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { trackUiClick } from "@/lib/analytics/client";
import { catalogParsers } from "@/lib/search-params-client";
import {
  filtersToUrlState,
  normalizeCatalogFilters,
  type CatalogFilters,
} from "@/lib/search-params";

interface PaginationProps {
  filters: CatalogFilters;
  total: number;
}

export function Pagination({ filters, total }: PaginationProps) {
  const [, setQueryStates] = useQueryStates(catalogParsers, {
    shallow: false,
    history: "push",
    scroll: false,
  });
  const [pending, setPending] = useState(false);

  const pageSize = filters.pageSize;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (totalPages <= 1) return null;

  const page = Math.min(Math.max(filters.page, 1), totalPages);

  const goTo = (nextPage: number) => {
    const next = normalizeCatalogFilters({ ...filters, page: nextPage });
    trackUiClick("pagination", `page=${next.page}`);
    setPending(true);
    void setQueryStates(filtersToUrlState(next), { scroll: false }).finally(
      () => {
        setPending(false);
        document
          .getElementById("catalog-results")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      },
    );
  };

  return (
    <nav
      aria-label="Пагинация каталога"
      className="flex flex-col items-center justify-between gap-3 border-t border-border/70 pt-6 sm:flex-row"
    >
      <p className="text-sm text-muted-foreground">
        Страница {page} из {totalPages}
      </p>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          className="min-h-11 rounded-xl px-4 md:min-h-10"
          disabled={page <= 1 || pending}
          onClick={() => goTo(page - 1)}
        >
          <ChevronLeft className="size-4" />
          Назад
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 rounded-xl px-4 md:min-h-10"
          disabled={page >= totalPages || pending}
          onClick={() => goTo(page + 1)}
        >
          Вперёд
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </nav>
  );
}
