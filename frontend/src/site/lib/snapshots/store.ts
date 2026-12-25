/**
 * Local editor history (docs/editor-debug/briefs/E7_SCHEMA_HISTORY.md): snapshots of one document's text, kept in this browser only
 * and never synced. A document is `docKey` + language (a question, a Python file, a workspace exercise).
 *
 *  - automatic snapshots: taken by `SnapshotRecorder` after 4 s without typing, only when the text differs from the latest snapshot;
 *  - safety snapshots: taken before a change that removes more than half of the text (select-all + delete, a reset, a restore);
 *  - named checkpoints: the learner names the current text.
 *
 * Retention: at most 40 automatic (automatic + safety) and 20 named per document; the oldest automatic go first. All documents
 * together stay under ~512 KB (counted in UTF-16 characters of key + value); over that, whole documents are dropped least
 * recently written first, then the current document's oldest automatic snapshots.
 *
 * Storage: one key per document under the `sqlp.snapshots.` prefix (kind `learner` in lib/localData.ts, so the sign-out
 * "remove this browser's data" option clears it). Only the code itself is stored.
 */

export type SnapshotKind = "auto" | "named" | "safety";

export interface Snapshot {
  id: string;
  /** Epoch milliseconds. */
  at: number;
  kind: SnapshotKind;
  text: string;
  /** Named checkpoints: the learner's name. */
  name?: string;
  /** Safety snapshots: why it was taken ("Before a large deletion", "Before restore"). */
  reason?: string;
}

export interface DocRef {
  docKey: string;
  language: "sql" | "python";
}

export type AddResult = { ok: true; snapshot: Snapshot; added: boolean } | { ok: false; reason: "empty" | "limit" | "storage" };

type SnapStorage = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

interface DocRecord {
  v: 1;
  docKey: string;
  language: DocRef["language"];
  /** Last write (LRU across documents). */
  used: number;
  items: Snapshot[];
}

export const SNAPSHOT_PREFIX = "sqlp.snapshots.";
export const SNAPSHOT_LIMITS = { auto: 40, named: 20, budget: 512 * 1024 } as const;

export const docStorageKey = (doc: DocRef) => `${SNAPSHOT_PREFIX}${doc.language}.${encodeURIComponent(doc.docKey)}`;

const isAutoKind = (k: SnapshotKind) => k !== "named";

function defaultStorage(): SnapStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // blocked (privacy mode, sandboxed frame)
  }
}

export interface StoreOptions {
  storage?: () => SnapStorage | null;
  now?: () => number;
  limits?: Partial<{ auto: number; named: number; budget: number }>;
}

export class SnapshotStore {
  private readonly storage: () => SnapStorage | null;
  private readonly now: () => number;
  readonly limits: { auto: number; named: number; budget: number };
  private readonly listeners = new Set<() => void>();
  private seq = 0;
  /** Bumped on every change: a cheap `useSyncExternalStore` snapshot. */
  version = 0;

  constructor(opts: StoreOptions = {}) {
    this.storage = opts.storage ?? defaultStorage;
    this.now = opts.now ?? Date.now;
    this.limits = { ...SNAPSHOT_LIMITS, ...opts.limits };
  }

  /** False when this browser blocks local storage (the panel says history cannot be kept). */
  available(): boolean {
    return this.storage() !== null;
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };

  getVersion = () => this.version;

  /** Snapshots of one document, newest first. */
  list(doc: DocRef): Snapshot[] {
    return [...(this.read(doc)?.items ?? [])].sort((x, y) => y.at - x.at);
  }

  /** The most recent snapshot of any kind. */
  latest(doc: DocRef): Snapshot | undefined {
    return this.list(doc)[0];
  }

  /**
   * Add a snapshot. Automatic and safety snapshots are skipped (`added: false`, the existing one returned) when the text equals the
   * latest snapshot's; a named checkpoint is always added, and refused (`limit`) when the document already has the maximum.
   */
  add(doc: DocRef, text: string, kind: SnapshotKind, opts: { name?: string; reason?: string } = {}): AddResult {
    const storage = this.storage();
    if (!storage) return { ok: false, reason: "storage" };
    if (!text.trim() && kind !== "named") return { ok: false, reason: "empty" };
    const rec = this.read(doc) ?? { v: 1 as const, docKey: doc.docKey, language: doc.language, used: 0, items: [] };
    const latest = [...rec.items].sort((x, y) => y.at - x.at)[0];
    if (kind !== "named" && latest && latest.text === text) return { ok: true, snapshot: latest, added: false };
    if (kind === "named" && rec.items.filter((s) => s.kind === "named").length >= this.limits.named) return { ok: false, reason: "limit" };

    // Strictly increasing times within a document, so "newest first" is stable even when two snapshots land in the same millisecond.
    const at = Math.max(this.now(), (latest?.at ?? 0) + 1);
    const snap: Snapshot = { id: `${at.toString(36)}-${(this.seq++).toString(36)}`, at, kind, text };
    const name = opts.name?.trim().slice(0, 80);
    if (kind === "named") snap.name = name || "Checkpoint";
    if (opts.reason) snap.reason = opts.reason;
    rec.items.push(snap);
    rec.used = at;

    const autos = rec.items.filter((s) => isAutoKind(s.kind)).sort((x, y) => x.at - y.at);
    const drop = new Set(autos.slice(0, Math.max(0, autos.length - this.limits.auto)).map((s) => s.id));
    rec.items = rec.items.filter((s) => !drop.has(s.id));

    if (!this.write(doc, rec, snap.id)) return { ok: false, reason: "storage" };
    this.changed();
    return { ok: true, snapshot: snap, added: true };
  }

  remove(doc: DocRef, id: string): boolean {
    const rec = this.read(doc);
    if (!rec || !rec.items.some((s) => s.id === id)) return false;
    rec.items = rec.items.filter((s) => s.id !== id);
    const storage = this.storage();
    try {
      if (!rec.items.length) storage?.removeItem(docStorageKey(doc));
      else storage?.setItem(docStorageKey(doc), JSON.stringify(rec));
    } catch {
      return false;
    }
    this.changed();
    return true;
  }

  /** Characters used by every snapshot key (key + value), across documents. */
  totalSize(): number {
    return this.entries().reduce((n, e) => n + e.size, 0);
  }

  /* ───────────────────────────── internals ───────────────────────────── */

  private changed() {
    this.version++;
    for (const fn of [...this.listeners]) fn();
  }

  private read(doc: DocRef): DocRecord | null {
    try {
      const raw = this.storage()?.getItem(docStorageKey(doc));
      if (!raw) return null;
      const rec = JSON.parse(raw) as DocRecord;
      if (rec?.v !== 1 || !Array.isArray(rec.items)) return null;
      rec.items = rec.items.filter((s) => s && typeof s.text === "string" && typeof s.at === "number" && typeof s.id === "string");
      return rec;
    } catch {
      return null;
    }
  }

  /** Every snapshot key with its size and last write (an unreadable entry counts as the oldest). */
  private entries(): { key: string; size: number; used: number }[] {
    const storage = this.storage();
    if (!storage) return [];
    const out: { key: string; size: number; used: number }[] = [];
    try {
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (!key || !key.startsWith(SNAPSHOT_PREFIX)) continue;
        const raw = storage.getItem(key) ?? "";
        let used = 0;
        try { used = Number((JSON.parse(raw) as DocRecord).used) || 0; } catch { /* unreadable: evict first */ }
        out.push({ key, size: key.length + raw.length, used });
      }
    } catch {
      return out;
    }
    return out;
  }

  /**
   * Store `rec`, then bring every document under the budget: drop other documents least recently written first, then this
   * document's oldest automatic snapshots, then its oldest named ones. The snapshot just added (`keepId`) is never dropped.
   * A quota error is handled the same way, then retried.
   */
  private write(doc: DocRef, rec: DocRecord, keepId: string): boolean {
    const storage = this.storage();
    if (!storage) return false;
    const key = docStorageKey(doc);
    const budget = this.limits.budget;
    const sizeOf = (r: DocRecord) => key.length + JSON.stringify(r).length;
    const others = () => this.entries().filter((e) => e.key !== key);

    // 1. Other documents, least recently written first.
    const evictOthers = (need: number) => {
      const list = others().sort((x, y) => x.used - y.used);
      let total = list.reduce((n, e) => n + e.size, 0);
      for (const e of list) {
        if (total + need <= budget) break;
        try { storage.removeItem(e.key); } catch { /* blocked */ }
        total -= e.size;
      }
      return total;
    };
    // 2. This document's own oldest snapshots (automatic first), never the one just added.
    const trimSelf = (room: number) => {
      const order = [...rec.items].filter((s) => s.id !== keepId).sort((x, y) => (isAutoKind(x.kind) === isAutoKind(y.kind) ? x.at - y.at : isAutoKind(x.kind) ? -1 : 1));
      for (const s of order) {
        if (sizeOf(rec) <= room) break;
        rec.items = rec.items.filter((x) => x.id !== s.id);
      }
    };

    const rest = evictOthers(sizeOf(rec));
    if (rest + sizeOf(rec) > budget) trimSelf(budget - rest);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        storage.setItem(key, JSON.stringify(rec));
        return true;
      } catch {
        // Quota: free everything else, then shrink this document to half of what it was, and try once more.
        evictOthers(Number.POSITIVE_INFINITY);
        trimSelf(Math.floor(sizeOf(rec) / 2));
      }
    }
    return false;
  }
}

/** How many characters of `prev` are gone in `next` (common prefix and suffix kept). */
export function removedChars(prev: string, next: string): number {
  let p = 0;
  const max = Math.min(prev.length, next.length);
  while (p < max && prev.charCodeAt(p) === next.charCodeAt(p)) p++;
  let s = 0;
  while (s < max - p && prev.charCodeAt(prev.length - 1 - s) === next.charCodeAt(next.length - 1 - s)) s++;
  return prev.length - p - s;
}

/**
 * A change that removes more than half of the text (select-all + delete or retype, a reset to the starter code). Texts shorter than
 * `MIN_PROTECTED` non-blank characters are not worth a safety snapshot (they would only crowd the timeline while typing).
 */
export const MIN_PROTECTED = 10;
export function isDestructive(prev: string, next: string): boolean {
  return prev.trim().length >= MIN_PROTECTED && removedChars(prev, next) > prev.length / 2;
}

export interface RecorderOptions {
  idleMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (t: unknown) => void;
}

/**
 * Watches one document's text (`observe` on every change) and records snapshots: an automatic one after `idleMs` (4 s) without
 * changes, and a safety snapshot of the previous text, at once, before a destructive change. The first observed text is the baseline
 * and is not recorded on its own. `dispose` records pending changes (the learner switched documents or left the page).
 */
export class SnapshotRecorder {
  private last: string | null = null;
  private dirty = false;
  private timer: unknown = null;
  private readonly idleMs: number;
  private readonly setTimer: NonNullable<RecorderOptions["setTimer"]>;
  private readonly clearTimer: NonNullable<RecorderOptions["clearTimer"]>;

  constructor(private readonly store: SnapshotStore, private readonly doc: DocRef, opts: RecorderOptions = {}) {
    this.idleMs = opts.idleMs ?? 4000;
    this.setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = opts.clearTimer ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
  }

  observe(text: string) {
    const prev = this.last;
    this.last = text;
    if (prev === null || prev === text) return;
    if (isDestructive(prev, text)) this.store.add(this.doc, prev, "safety", { reason: "Before a large deletion" });
    this.dirty = true;
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = this.setTimer(() => { this.timer = null; this.flush(); }, this.idleMs);
  }

  /** Record the pending text now (no-op when nothing changed since the last record). */
  flush() {
    if (this.timer !== null) { this.clearTimer(this.timer); this.timer = null; }
    if (!this.dirty || this.last === null) return;
    this.dirty = false;
    this.store.add(this.doc, this.last, "auto");
  }

  /** A safety snapshot of `text` (default: the last observed text) right now, e.g. before the page resets the editor. */
  protect(reason: string, text = this.last ?? "") {
    return this.store.add(this.doc, text, "safety", { reason });
  }

  dispose() {
    this.flush();
  }
}

/** The browser's snapshot store, shared by the recorder (workbench) and the History panel. */
export const snapshots = new SnapshotStore();
