"use client";

import { useEffect } from "react";

const SCROLL_PREFIX = "thainest:scroll:";
const RESTORE_KEY = "thainest:restore";

interface RestoreEntry {
  url: string;
  y: number;
}

function currentUrl(): string {
  return `${window.location.pathname}${window.location.search}`;
}

export function saveCatalogScrollNow(): void {
  try {
    const url = currentUrl();
    if (!window.location.pathname.startsWith("/catalog")) return;
    sessionStorage.setItem(`${SCROLL_PREFIX}${url}`, String(window.scrollY));
  } catch {
    // sessionStorage может быть недоступен
  }
}

export function clearCatalogRestore(): void {
  try {
    sessionStorage.removeItem(RESTORE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Запоминает позицию прокрутки каталога и восстанавливает её при возврате
 * из карточки (popstate/back/forward) с теми же фильтрами в URL.
 */
export function ScrollMemory() {
  useEffect(() => {
    let raf = 0;
    let timers: number[] = [];

    const save = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        saveCatalogScrollNow();
      });
    };

    const rememberCardClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || !/^\/catalog\/\d+/.test(href)) return;
      const entry: RestoreEntry = {
        url: currentUrl(),
        y: window.scrollY,
      };
      try {
        sessionStorage.setItem(RESTORE_KEY, JSON.stringify(entry));
      } catch {
        // ignore
      }
    };

    const applyRestore = (entry: RestoreEntry, delay: number) => {
      if (entry.url !== currentUrl()) return false;
      if (window.location.pathname !== "/catalog") return false;
      timers.forEach((id) => window.clearTimeout(id));
      timers = [
        window.setTimeout(() => window.scrollTo(0, entry.y), delay),
        window.setTimeout(() => window.scrollTo(0, entry.y), delay + 180),
      ];
      return true;
    };

    const restoreIfNeeded = (delay: number, fallbackToSaved: boolean) => {
      if (window.location.pathname !== "/catalog") return;
      try {
        const raw = sessionStorage.getItem(RESTORE_KEY);
        if (raw) {
          const entry = JSON.parse(raw) as RestoreEntry;
          if (applyRestore(entry, delay)) {
            sessionStorage.removeItem(RESTORE_KEY);
            return;
          }
        }
        if (fallbackToSaved) {
          const saved = sessionStorage.getItem(
            `${SCROLL_PREFIX}${currentUrl()}`,
          );
          if (saved !== null) {
            const y = Number(saved);
            if (Number.isFinite(y) && y > 0) {
              applyRestore({ url: currentUrl(), y }, delay);
            }
          }
        }
      } catch {
        // ignore
      }
    };

    const onPopState = () => {
      restoreIfNeeded(80, true);
    };

    restoreIfNeeded(60, false);
    window.addEventListener("scroll", save, { passive: true });
    window.addEventListener("click", rememberCardClick, true);
    window.addEventListener("popstate", onPopState);

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener("scroll", save);
      window.removeEventListener("click", rememberCardClick, true);
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  return null;
}
