/**
 * Visual Notes: recently viewed notes (VN_KEYS.recent, newest first, last 20) and downloaded notes (VN_KEYS.downloads).
 * Both are local only. Downloads shape (written by Agent E's lib/vnotes/pdf `recordDownloads` after a successful export;
 * this module only reads it): { [noteId: NoteId]: isoDateOfLastDownload }
 */
import { createLocalStore, useLocalStore } from "./prefs";
import { VN_KEYS, parseNoteId, type NoteId } from "./types";

export const RECENT_LIMIT = 20;
export interface RecentNote { id: NoteId; title: string; at: string }

const isIso = (s: unknown): s is string => typeof s === "string" && !Number.isNaN(Date.parse(s));

export function parseRecent(raw: unknown): RecentNote[] | null {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter((r): r is RecentNote => !!r && typeof r === "object" && typeof r.id === "string" && !!parseNoteId(r.id) && typeof r.title === "string" && isIso(r.at))
    .slice(0, RECENT_LIMIT);
}

const EMPTY_RECENT: RecentNote[] = [];
export const recentStore = createLocalStore<RecentNote[]>(VN_KEYS.recent, parseRecent, EMPTY_RECENT);

/** Pure: put `id` first, drop older copies, keep the newest RECENT_LIMIT. */
export function pushRecent(list: RecentNote[], id: NoteId, title: string, at = new Date().toISOString()): RecentNote[] {
  return [{ id, title, at }, ...list.filter((r) => r.id !== id)].slice(0, RECENT_LIMIT);
}
export function recordRecent(id: NoteId, title: string): void {
  const list = recentStore.get();
  if (list[0]?.id === id && list[0].title === title) return;
  recentStore.set(pushRecent(list, id, title));
}
export const readRecent = (): RecentNote[] => recentStore.get();
export const useRecent = (): RecentNote[] => useLocalStore(recentStore, EMPTY_RECENT);

export type DownloadMap = Record<string, string>;
export function parseDownloads(raw: unknown): DownloadMap | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: DownloadMap = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (parseNoteId(k) && isIso(v)) out[k] = v;
  return out;
}
const EMPTY_DOWNLOADS: DownloadMap = {};
export const downloadsStore = createLocalStore<DownloadMap>(VN_KEYS.downloads, parseDownloads, EMPTY_DOWNLOADS);
export const readDownloads = (): DownloadMap => downloadsStore.get();
export const useDownloads = (): DownloadMap => useLocalStore(downloadsStore, EMPTY_DOWNLOADS);
