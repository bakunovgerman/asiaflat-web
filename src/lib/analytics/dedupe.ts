const recent = new Map<string, number>();

/** Подавляет повторную отправку одного события (Strict Mode, ре-рендеры). */
export function shouldTrackOnce(key: string, ttlMs = 1500): boolean {
  const now = Date.now();
  const last = recent.get(key);
  if (last !== undefined && now - last < ttlMs) {
    return false;
  }
  recent.set(key, now);
  if (recent.size > 200) {
    for (const [k, ts] of recent) {
      if (now - ts > 60_000) recent.delete(k);
    }
  }
  return true;
}

export function resetTrackDedupe(): void {
  recent.clear();
}
