/**
 * Account sync for learner progress. Replaces the old "pull once, then overwrite the account blob on every write".
 *
 * The rules, in one place:
 *  1. Never overwrite the account with this browser's view. Before every whole-state write the engine reads the account's
 *     state and merges it into this browser with the existing, law-tested merge (mergeProgress: idempotent, commutative,
 *     associative), updates this browser with the result, and writes the merged result. A second device or a stale tab
 *     therefore adds to the account instead of replacing it.
 *  2. The same merge runs when the tab becomes visible or focused again, so a device that stayed open picks up the
 *     other device's work.
 *  3. Writes go through a retry queue (syncQueue.ts). A failed write is kept, retried with a growing delay and when the
 *     browser comes back online, and shows as "not syncing" in the account menu. The initial sync is a barrier task:
 *     if it fails, later writes wait behind it instead of being lost, and the progress sink is installed anyway.
 *  4. Sign-out calls finalFlush(): it pushes once and reports whether everything reached the account.
 *
 * Removals: the merge is a union, so an item the learner removed here (a bookmark, a revision mark, a "read" tick)
 * would come back from the account's older copy. The engine remembers the removable sets as of the last successful
 * sync and keeps locally removed items out of the merged result. Removals are not propagated to other devices, which
 * is the same as before (that needs tombstones: a schema change).
 *
 * Known gap (needs a migration, see docs/roadmap/PHASE1_SYNC_STAGING_CHECKLIST.md): the read-merge-write is not an atomic
 * compare-and-swap, because `profiles` has no version column. Two devices that write within the same few hundred
 * milliseconds can still overwrite each other once; each device keeps its own data and re-merges on its next write,
 * focus, or sign-out, so the loss is repaired rather than permanent.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { mergeProgress, progressToRows, progressToState, type MockRow, type ProgressRow, type RemoteState } from "./account";
import type { Progress, ProgressSink } from "./progress";
import { assertOk, type SyncQueue } from "./syncQueue";
import { send } from "./supabase";

export interface LocalStore {
  get(): Progress;
  replace(p: Progress): void;
}

export interface ProgressSyncDeps {
  sb: SupabaseClient;
  userId: string;
  local: LocalStore;
  queue: SyncQueue;
  /** Minimum time between focus re-pulls. */
  focusThrottleMs?: number;
  now?: () => number;
}

export interface ProgressSync {
  sink: ProgressSink;
  /** Enqueue the first pull-merge-push and wait for its first attempt. Never rejects: a failure shows in the queue status. */
  start(): Promise<boolean>;
  /** Pull and merge now (tab focus). If writes are pending, retry them instead. */
  reconcile(): Promise<void>;
  /** Push anything unsynced once. True when nothing is left unsynced, false when it did not all arrive (or time ran out). */
  finalFlush(timeoutMs?: number): Promise<boolean>;
  /** Delete this account's progress on the server. Only for an explicit "delete my account progress". */
  wipeAccount(): Promise<{ ok: true } | { ok: false; error: string }>;
  attachBrowserTriggers(): () => void;
  stop(): void;
}

interface Remote { rows: ProgressRow[]; state: RemoteState; mocks: MockRow[] }

/** Sets the learner can remove from. See "Removals" above. */
interface Base { bookmarks: Set<string>; revisionMarks: Set<string>; read: Set<string> }
const baseOf = (p: Progress): Base => ({ bookmarks: new Set(p.bookmarks ?? []), revisionMarks: new Set(p.revisionMarks ?? []), read: new Set(Object.keys(p.read ?? {})) });

export function createProgressSync(deps: ProgressSyncDeps): ProgressSync {
  const { sb, userId, local, queue } = deps;
  const now = deps.now ?? Date.now;
  const focusThrottle = deps.focusThrottleMs ?? 15_000;
  let initialized = false;
  let base: Base | null = null;
  let lastPull = 0;
  let stopped = false;

  async function pull(): Promise<Remote> {
    const [rows, prof, mocks] = await Promise.all([
      sb.from("progress").select("question_number, attempts, solved_at, revealed, review_box, review_due").eq("user_id", userId),
      sb.from("profiles").select("state").eq("id", userId).single(),
      sb.from("mock_sessions").select("created_at, solved, total, used_sec, duration_min").eq("user_id", userId),
    ]);
    // If any read failed, merging with "nothing" and pushing would overwrite the account with this device's state.
    // (PGRST116 = the profile row does not exist yet: an empty account, not a failure.)
    const failed = rows.error ?? mocks.error ?? (prof.error && prof.error.code !== "PGRST116" ? prof.error : null);
    if (failed) throw new Error(`Could not read the account, not syncing: ${failed.message}`);
    lastPull = now();
    return { rows: (rows.data ?? []) as ProgressRow[], state: (prof.data?.state ?? {}) as RemoteState, mocks: (mocks.data ?? []) as MockRow[] };
  }

  /** Pull only the state blob: one small request before a state write. */
  async function pullState(): Promise<RemoteState> {
    const prof = await sb.from("profiles").select("state").eq("id", userId).single();
    if (prof.error && prof.error.code !== "PGRST116") throw new Error(`Could not read the account, not syncing: ${prof.error.message}`);
    lastPull = now();
    return (prof.data?.state ?? {}) as RemoteState;
  }

  /**
   * Merge the account into this browser and update this browser. Runs synchronously after the read has returned, on
   * the CURRENT local state, so work done while the request was in flight is not overwritten.
   */
  function mergeIntoLocal(remote: Remote): Progress {
    const mine = local.get();
    let merged = mergeProgress(mine, remote.rows, remote.state, remote.mocks);
    if (base) {
      const gone = (was: Set<string>, has: string[] | undefined) => new Set([...was].filter((k) => !(has ?? []).includes(k)));
      const bookmarks = gone(base.bookmarks, mine.bookmarks);
      const marks = gone(base.revisionMarks, mine.revisionMarks);
      const read = gone(base.read, Object.keys(mine.read ?? {}));
      if (bookmarks.size || marks.size || read.size) {
        merged = {
          ...merged,
          bookmarks: (merged.bookmarks ?? []).filter((k) => !bookmarks.has(k)),
          revisionMarks: (merged.revisionMarks ?? []).filter((k) => !marks.has(k)),
          read: Object.fromEntries(Object.entries(merged.read ?? {}).filter(([k]) => !read.has(k))),
        };
      }
    }
    // Skip the write (and the re-render of every page) when the account added nothing.
    const unchanged = JSON.stringify(merged) === JSON.stringify(mergeProgress(mine, [], {}, []));
    if (!unchanged) local.replace(merged);
    return unchanged ? mergeProgress(mine, [], {}, []) : merged;
  }

  /** First sync (and any later "everything changed" sync, such as an import): pull, merge, push the union. */
  async function fullSync() {
    const remote = await pull();
    const merged = mergeIntoLocal(remote);
    const remoteMockDates = new Set(remote.mocks.map((m) => m.created_at.slice(0, 16)));
    const newMocks = (merged.mocks ?? []).filter((m) => !remoteMockDates.has(m.date.slice(0, 16)));
    const results = await Promise.all([
      sb.from("progress").upsert(progressToRows(merged).map((r) => ({ ...r, user_id: userId, updated_at: new Date().toISOString() }))),
      sb.from("profiles").update({ state: progressToState(merged) }).eq("id", userId),
      newMocks.length
        ? sb.from("mock_sessions").insert(newMocks.map((m) => ({ user_id: userId, solved: m.solved, total: m.total, used_sec: m.usedSec, duration_min: m.durationMin, created_at: m.date })))
        : null,
      sb.rpc("touch_last_seen"),
    ]);
    assertOk(results.slice(0, 3));
    base = baseOf(merged);
    initialized = true;
  }

  /** Read the account state, merge, update this browser, write the merged state. */
  async function pushState() {
    const remote = await pullState();
    const merged = mergeIntoLocal({ rows: [], state: remote, mocks: [] });
    assertOk(await sb.from("profiles").update({ state: progressToState(merged) }).eq("id", userId));
    base = baseOf(merged);
  }

  const log = (action: string, detail: Record<string, unknown>) => send(sb.from("audit_log").insert({ user_id: userId, action, detail }));

  const sink: ProgressSink = {
    question(num, q, solvedNow) {
      queue.enqueue(`q:${num}`, () => {
        const cur = local.get().questions[num] ?? q;
        return sb.from("progress").upsert({
          user_id: userId, question_number: num, attempts: cur.attempts,
          solved_at: cur.solvedAt ?? null, revealed: Boolean(cur.revealed), updated_at: new Date().toISOString(),
          review_box: cur.reviewBox ?? null, review_due: cur.reviewDue ?? null,
        });
      });
      log(solvedNow ? "solve" : "submit", { question: num, attempts: q.attempts });
    },
    mock(m) {
      queue.enqueue(`mock:${m.date}`, () => sb.from("mock_sessions").insert({
        user_id: userId, solved: m.solved, total: m.total, used_sec: m.usedSec, duration_min: m.durationMin, created_at: m.date,
      }));
      log("mock_finish", { solved: m.solved, total: m.total });
    },
    state() {
      queue.enqueue("state", pushState);
    },
    bulk() {
      queue.enqueue("full", fullSync);
    },
    reset() {
      // A reset on this device is not a deletion on the account: forget the removal baseline and drop queued whole-state
      // writes. The next write or focus merges the account back in.
      base = null;
      queue.remove("state");
      queue.remove("full");
    },
  };

  let lastFocus = 0;
  async function reconcile() {
    if (stopped) return;
    if (!initialized || queue.getSnapshot().pending > 0) { await queue.flush(); return; }
    if (now() - Math.max(lastFocus, lastPull) < focusThrottle) return;
    lastFocus = now();
    try {
      mergeIntoLocal(await pull());
      queue.markSynced();
    } catch {
      // A failed read is not a failed sync: nothing local is waiting to be sent. The next trigger tries again.
    }
  }

  return {
    sink,
    async start() {
      queue.enqueue("init", fullSync, { barrier: true });
      return queue.flush();
    },
    reconcile,
    async finalFlush(timeoutMs = 8000) {
      if (initialized && queue.getSnapshot().pending === 0) return true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<boolean>((resolve) => { timer = setTimeout(() => resolve(false), timeoutMs); });
      try {
        return await Promise.race([queue.flush(), timeout]);
      } finally {
        clearTimeout(timer);
      }
    },
    async wipeAccount() {
      try {
        queue.reset();
        const results = await Promise.all([
          sb.from("progress").delete().eq("user_id", userId),
          sb.from("mock_sessions").delete().eq("user_id", userId),
          sb.from("profiles").update({ state: {} }).eq("id", userId),
        ]);
        assertOk(results);
        base = null;
        queue.markSynced();
        return { ok: true as const };
      } catch (e) {
        return { ok: false as const, error: e instanceof Error ? e.message : "The account could not be reached." };
      }
    },
    attachBrowserTriggers() {
      if (typeof window === "undefined") return () => undefined;
      const onVisible = () => { if (document.visibilityState === "visible") void reconcile(); };
      const onFocus = () => void reconcile();
      document.addEventListener("visibilitychange", onVisible);
      window.addEventListener("focus", onFocus);
      window.addEventListener("online", onFocus);
      return () => {
        document.removeEventListener("visibilitychange", onVisible);
        window.removeEventListener("focus", onFocus);
        window.removeEventListener("online", onFocus);
      };
    },
    stop() {
      stopped = true;
      queue.reset();
    },
  };
}

/** The sync for the signed-in account, so Settings can offer "delete my account progress". Set by AuthProvider. */
let active: ProgressSync | null = null;
export const setActiveSync = (s: ProgressSync | null) => { active = s; };
export const getActiveSync = () => active;
