/**
 * Attempt event log (Phase 5, owner: agent F). `Progress.events` is an append-only, capped, union-merged log of what the
 * learner did: attempts, hints, solution reveals, reviews, Daily checks, assessment answers. It is additive: counters on
 * `QuestionProgress` keep their meaning; events add the per-action history that counters cannot give.
 *
 * Rules (pinned by siteLearningEvents.test.ts):
 *  - `appendEvent` is the ONLY writer. The writers inside progress.ts (recordAttempt, recordHint, ...) call the same pure
 *    `nextEvents` inside their own write(), so one action is one write.
 *  - Cap EVENT_CAP (1000) newest events and EVENT_MAX_AGE_DAYS (120) days, pruned on every write and every merge.
 *  - Dedupe: an event is dropped (appendEvent returns null) when an event with the same fingerprint
 *    (ref, type, ok, kind, lvl, n, sid, and the optional `payload`) is already logged within DEDUPE_WINDOW_MS (2 seconds).
 *    A double click or a double fire is one event; a real retry later than the window is a new event. The `payload`
 *    (for SQL: the whitespace-normalised query) is only compared, never stored, so two different queries inside the window
 *    are two events. The payload comparison uses an in-memory table (it does not survive a reload); when no payload is given
 *    the persisted log is compared.
 *  - Ids are deterministic from time plus fingerprint (`eventId`), so an identical event replayed or merged twice is one event.
 *  - Merge is a union by id (commutative, associative, idempotent), then pruned. Nothing is ever overwritten.
 *  - Write side guard (H-08): `nextEvents` stores only what `eventOk` accepts. A non-finite or wrongly typed OPTIONAL field
 *    (lvl, sec, n, ok, kind, sid) is dropped from the event; an event with an unusable id, ref, type or time is not stored
 *    (returned as `event: null`). JSON turns NaN into null, so without this one bad number made the next page load reject the
 *    whole progress record.
 *  - Read side: `read()` in progress.ts drops malformed events one by one (`sanitizeEvents`) instead of rejecting the record;
 *    only an imported file is rejected whole (`validateProgress`).
 */
import type { AttemptEvent, AttemptEventType } from "./contract";
import { EVENT_CAP, EVENT_MAX_AGE_DAYS } from "./contract";
import { appendEventToProgress, getProgress, type Progress } from "../progress";

export type { AttemptEvent, AttemptEventType };
export { EVENT_CAP, EVENT_MAX_AGE_DAYS };

/** Identical events closer together than this are one action (double click, double fire). */
export const DEDUPE_WINDOW_MS = 2000;

const TYPES: readonly AttemptEventType[] = ["attempt", "hint", "reveal", "review", "check", "assess", "skip"];

export type NewEvent = Omit<AttemptEvent, "id" | "at"> & {
  id?: string;
  at?: string;
  /** Compared for dedupe, never stored (the normalised submitted text). */
  payload?: string;
};

const dayMs = 86_400_000;

/** Small stable string hash (FNV-1a, base 36). Not security: only an id and a fingerprint. */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** Collapse whitespace and case so "SELECT  1" and "select 1" are the same submission. */
export const normalisePayload = (s: string): string => s.replace(/\s+/g, " ").trim().toLowerCase();

function fingerprint(e: NewEvent): string {
  return [e.ref, e.t, e.ok === undefined ? "" : e.ok ? 1 : 0, e.kind ?? "", e.lvl ?? "", e.n ?? "", e.sid ?? ""].join("|");
}

/** Deterministic id: the same event (time, fingerprint, payload) always gets the same id. */
export function eventId(e: NewEvent, atMs: number): string {
  return `${atMs.toString(36)}.${hash(`${fingerprint(e)}|${e.payload ?? ""}`)}`;
}

/** Keep events younger than EVENT_MAX_AGE_DAYS, newest EVENT_CAP, ordered by time then id. */
export function pruneEvents(events: AttemptEvent[], now: Date = new Date()): AttemptEvent[] {
  const min = now.getTime() - EVENT_MAX_AGE_DAYS * dayMs;
  const kept = events.filter((e) => {
    const t = Date.parse(e.at);
    return Number.isFinite(t) && t >= min;
  });
  // Ties on time keep their order (one action can log a hint and a reveal in the same millisecond); mergeEvents breaks ties by id.
  const sorted = kept.length > 1 && !isSortedByAt(kept) ? [...kept].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)) : kept;
  return sorted.length > EVENT_CAP ? sorted.slice(sorted.length - EVENT_CAP) : sorted;
}

const byTime = (a: AttemptEvent, b: AttemptEvent) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
function isSortedByAt(a: AttemptEvent[]): boolean {
  for (let i = 1; i < a.length; i++) if (a[i - 1].at > a[i].at) return false;
  return true;
}

/** Union by id, then prune. Commutative, associative and idempotent for a fixed `now`. A missing side is fine. */
export function mergeEvents(a: AttemptEvent[] | undefined, b: AttemptEvent[] | undefined, now: Date = new Date()): AttemptEvent[] {
  if (!a?.length && !b?.length) return [];
  const byId = new Map<string, AttemptEvent>();
  for (const e of b ?? []) byId.set(e.id, e);
  for (const e of a ?? []) byId.set(e.id, e);
  return pruneEvents([...byId.values()].sort(byTime), now);
}

/** Events for one item ref (or all), oldest first. Safe on records without events. */
export function eventsFor(progress: Pick<Progress, "events">, ref?: string): AttemptEvent[] {
  const all = progress.events ?? [];
  return ref === undefined ? all : all.filter((e) => e.ref === ref);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const optNum = (v: unknown) => v === undefined || (typeof v === "number" && Number.isFinite(v));
const optStr = (v: unknown) => v === undefined || typeof v === "string";

function eventOk(e: unknown): e is AttemptEvent {
  return isObj(e)
    && typeof e.id === "string" && e.id.length > 0 && e.id.length <= 200
    && typeof e.at === "string" && Number.isFinite(Date.parse(e.at))
    && typeof e.ref === "string" && e.ref.length > 0 && e.ref.length <= 200
    && typeof e.t === "string" && (TYPES as readonly string[]).includes(e.t)
    && (e.ok === undefined || typeof e.ok === "boolean")
    && optStr(e.kind) && optStr(e.sid) && optNum(e.lvl) && optNum(e.sec) && optNum(e.n);
}

/** The event with its bad optional fields removed, or null when the event itself is unusable. Never throws. */
function cleanEvent(e: AttemptEvent): AttemptEvent | null {
  const out: Record<string, unknown> = { ...e };
  for (const k of ["lvl", "sec", "n"]) if (!optNum(out[k])) delete out[k];
  for (const k of ["kind", "sid"]) if (!optStr(out[k])) delete out[k];
  if (out.ok !== undefined && typeof out.ok !== "boolean") delete out.ok;
  return eventOk(out) ? (out as unknown as AttemptEvent) : null;
}

/**
 * Returns the events when `v` is a well-formed event array, null otherwise (the caller rejects the record with a message).
 * `undefined` is not an event array: callers treat an absent field as fine before calling this.
 */
export function validateEvents(v: unknown): AttemptEvent[] | null {
  if (!Array.isArray(v)) return null;
  if (v.length > EVENT_CAP * 2) return null;
  const seen = new Set<string>();
  for (const e of v) {
    if (!eventOk(e) || seen.has(e.id)) return null;
    seen.add(e.id);
  }
  return v as AttemptEvent[];
}

/** Lenient filter for data that arrives from the account: drop malformed or repeated records one by one (never throws). */
export function sanitizeEvents(v: unknown): AttemptEvent[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: AttemptEvent[] = [];
  for (const e of v) {
    if (!eventOk(e) || seen.has(e.id)) continue;
    seen.add(e.id);
    out.push(e);
  }
  return out;
}

// In-memory payload fingerprints inside the window: key -> latest event time (ms).
const recentPayloads = new Map<string, number>();

/**
 * Pure core used by `appendEvent` and by the writers in progress.ts: returns the next list (pruned) and the stored event,
 * or `event: null` and the list unchanged when the event is a duplicate. `now` defaults to the event time.
 */
export function nextEvents(existing: AttemptEvent[] | undefined, e: NewEvent, now?: Date): { events: AttemptEvent[]; event: AttemptEvent | null } {
  const list = existing ?? [];
  const at = e.at ?? (now ?? new Date()).toISOString();
  const atMs = Date.parse(at);
  if (!Number.isFinite(atMs)) return { events: list, event: null };
  const id = e.id ?? eventId(e, atMs);
  if (list.some((x) => x.id === id)) return { events: list, event: null };
  const fp = fingerprint(e);
  if (e.payload !== undefined) {
    const key = `${fp}|${normalisePayload(e.payload)}`;
    const prev = recentPayloads.get(key);
    if (prev !== undefined && Math.abs(atMs - prev) < DEDUPE_WINDOW_MS) return { events: list, event: null };
    recentPayloads.set(key, atMs);
    if (recentPayloads.size > 64) for (const [k, t] of recentPayloads) if (atMs - t >= DEDUPE_WINDOW_MS) recentPayloads.delete(k);
  } else {
    for (let i = list.length - 1; i >= 0; i--) {
      const x = list[i];
      const dt = atMs - Date.parse(x.at);
      if (dt >= DEDUPE_WINDOW_MS) break; // sorted by time: older ones cannot match
      if (Math.abs(dt) < DEDUPE_WINDOW_MS && fingerprint(x) === fp) return { events: list, event: null };
    }
  }
  const { payload: _payload, ...rest } = e;
  void _payload;
  const event = cleanEvent({ ...rest, id, at } as AttemptEvent);
  if (!event) return { events: list, event: null };
  return { events: pruneEvents([...list, event], now ?? new Date(atMs)), event };
}

/** Test hook: forget the in-memory payload fingerprints. */
export function resetEventDedupe() {
  recentPayloads.clear();
}

/** The only writer of the log from outside progress.ts. Returns the stored event, or null when deduped (or blocked). */
export function appendEvent(e: NewEvent): AttemptEvent | null {
  return appendEventToProgress(e);
}

/** Convenience for readers. */
export const allEvents = (): AttemptEvent[] => getProgress().events ?? [];
