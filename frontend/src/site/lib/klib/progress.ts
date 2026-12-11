/**
 * Knowledge Library progress (local only, `sqlp.klib.progress.v1` = `{ version: 1, read: { "klib:<id>": iso } }`).
 * Only NEW concept notes are marked here. Existing content keeps its own stores, which the library only READS:
 *   `note:<slug>` → progress.read[slug] (theory notes),  `day:<id>` → progress.daily.days[id] (Daily lessons).
 * Never writes progress.read or progress.recent (they earn XP and drive continue targets; audit B §4, R5).
 */
import type { Progress } from "../progress";
import { createLocalStore, useLocalStore } from "../vnotes/prefs";

export const KLIB_PROGRESS_KEY = "sqlp.klib.progress.v1";
export interface KlibProgress { version: 1; read: Record<string, string> }
const EMPTY: KlibProgress = { version: 1, read: {} };

export function parseKlibProgress(raw: unknown): KlibProgress | null {
  if (!raw || typeof raw !== "object" || (raw as { version?: unknown }).version !== 1) return null;
  const read: Record<string, string> = {};
  const r = (raw as { read?: unknown }).read;
  if (r && typeof r === "object" && !Array.isArray(r)) {
    for (const [k, v] of Object.entries(r)) if (/^klib:[a-z0-9-]+$/.test(k) && typeof v === "string" && !Number.isNaN(Date.parse(v))) read[k] = v;
  }
  return { version: 1, read };
}

export const klibProgressStore = createLocalStore<KlibProgress>(KLIB_PROGRESS_KEY, parseKlibProgress, EMPTY);
export const useKlibProgress = (): KlibProgress => useLocalStore(klibProgressStore, EMPTY);

/** Mark (or unmark) a concept note as read. Only `klib:` ids are accepted. */
export function markConceptRead(id: string, isRead = true, at = new Date().toISOString()): void {
  if (!/^klib:[a-z0-9-]+$/.test(id)) return;
  const cur = klibProgressStore.get();
  const read = { ...cur.read };
  if (isRead) read[id] = at; else delete read[id];
  klibProgressStore.set({ version: 1, read });
}

export type EntryState = "read" | "done" | null;
/**
 * Read state of an entry from the store its progressKey names, or null when there is no reliable signal.
 * `done` only for a Daily day the learner completed; `read` for a theory note marked read or a concept note marked read.
 */
export function entryState(progressKey: string | undefined, p: Pick<Progress, "read" | "daily">, k: KlibProgress): EntryState {
  if (!progressKey) return null;
  const i = progressKey.indexOf(":");
  const kind = progressKey.slice(0, i);
  const ref = progressKey.slice(i + 1);
  if (kind === "klib") return k.read[progressKey] ? "read" : null;
  if (kind === "note") return p.read?.[ref] ? "read" : null;
  if (kind === "day") return p.daily?.days?.[ref]?.completedAt ? "done" : null;
  return null;
}
