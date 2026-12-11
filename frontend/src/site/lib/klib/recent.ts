/**
 * Knowledge Library: recently viewed entries (local only, `sqlp.klib.recent.v1`, newest first, last 20).
 * Any library entry id may be recorded. This store is separate on purpose: library ids are never pushed into
 * `progress.recent` (it drives continue targets) or the Visual Notes store. SSR and blocked storage see an empty list.
 */
import { createLocalStore, useLocalStore } from "../vnotes/prefs";

export const KLIB_RECENT_KEY = "sqlp.klib.recent.v1";
export const KLIB_RECENT_LIMIT = 20;
export interface RecentEntry { id: string; title: string; href: string; at: string }

const ID = /^(note|guide|lesson|day|pattern|map|vn|shortcut|cheatsheet|dataset|tool|klib):[A-Za-z0-9:_-]+$/;
const isIso = (s: unknown): s is string => typeof s === "string" && !Number.isNaN(Date.parse(s));

export function parseKlibRecent(raw: unknown): RecentEntry[] | null {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter((r): r is RecentEntry => !!r && typeof r === "object" && typeof r.id === "string" && ID.test(r.id)
      && typeof r.title === "string" && typeof r.href === "string" && r.href.startsWith("/") && !r.href.startsWith("//") && isIso(r.at))
    .slice(0, KLIB_RECENT_LIMIT);
}

const EMPTY: RecentEntry[] = [];
export const klibRecentStore = createLocalStore<RecentEntry[]>(KLIB_RECENT_KEY, parseKlibRecent, EMPTY);

/** Pure: put the entry first, drop older copies of the same id, keep the newest KLIB_RECENT_LIMIT. */
export function pushKlibRecent(list: RecentEntry[], e: Omit<RecentEntry, "at">, at = new Date().toISOString()): RecentEntry[] {
  return [{ ...e, at }, ...list.filter((r) => r.id !== e.id)].slice(0, KLIB_RECENT_LIMIT);
}
export function recordKlibRecent(e: Omit<RecentEntry, "at">): void {
  const list = klibRecentStore.get();
  if (list[0]?.id === e.id && list[0].title === e.title && list[0].href === e.href) return;
  klibRecentStore.set(pushKlibRecent(list, e));
}
export const readKlibRecent = (): RecentEntry[] => klibRecentStore.get();
export const useKlibRecent = (): RecentEntry[] => useLocalStore(klibRecentStore, EMPTY);
