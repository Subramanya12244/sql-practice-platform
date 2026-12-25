// Sync scenarios that the other sync suites do not pin yet (production-closure audit B2, 2026-12-25).
// The engine (lib/progressSync.ts) runs against the in-memory fake Supabase client (siteSyncFake.ts), wrapped here to inject
// per-table read faults and specific PostgREST errors. No network, no credentials, no real Supabase: this is the
// "mock-integration" level of docs/production/SUPABASE_MIGRATION_VERIFICATION.md, not proof that production syncs.
// Scenario numbers refer to the table in that document.
import { afterEach, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createProgressSync, type ProgressSync } from "../site/lib/progressSync";
import { createSyncQueue, type SyncQueue } from "../site/lib/syncQueue";
import type { Progress, QuestionProgress } from "../site/lib/progress";
import { makeClient, newServer, type FakeServer } from "./siteSyncFake";

type Fault = { message: string; code?: string } | null;
type FaultFn = (table: string, op: string) => Fault;

/** Wrap a fake client so `fault(table, op)` can answer a request with a PostgREST-style error instead of the fake's result. */
function withFaults(inner: ReturnType<typeof makeClient>, fault: FaultFn) {
  return {
    ...inner,
    from(table: string) {
      const b = inner.from(table) as unknown as Record<string | symbol, unknown>;
      let op = "select";
      const proxy: Record<string | symbol, unknown> = new Proxy(b, {
        get(target, prop) {
          if (prop === "then") {
            return (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => {
              const f = fault(table, op);
              return f ? Promise.resolve({ data: null, error: f }).then(res, rej) : (target.then as (a: unknown, b: unknown) => Promise<unknown>)(res, rej);
            };
          }
          const v = target[prop];
          if (typeof v !== "function") return v;
          return (...args: unknown[]) => {
            if (["upsert", "update", "insert", "delete"].includes(String(prop))) op = String(prop);
            (v as (...a: unknown[]) => unknown)(...args);
            return proxy;
          };
        },
      });
      return proxy;
    },
  };
}

const empty = (): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {} });
const solved = (at: string, attempts = 1): QuestionProgress => ({ attempts, solvedAt: at });
const row = (n: number, at: string | null, attempts = 1, extra: Record<string, unknown> = {}) =>
  ({ question_number: n, attempts, solved_at: at, revealed: false, review_box: null, review_due: null, ...extra });

interface Device { store: Progress; backups: Progress[]; sync: ProgressSync; queue: SyncQueue; flush(): Promise<boolean> }
const syncs: ProgressSync[] = [];
afterEach(() => { syncs.splice(0).forEach((s) => s.stop()); });

/** One browser signed in as `userId`. `holder` lets two syncs share one browser store (account switching). */
function device(server: FakeServer, userId: string, initial: Progress, opts: { fault?: FaultFn; queue?: SyncQueue; holder?: { store: Progress; backups: Progress[] } } = {}): Device {
  const queue = opts.queue ?? createSyncQueue({ backoff: [15, 30] });
  const holder = opts.holder ?? { store: initial, backups: [] as Progress[] };
  const client = opts.fault ? withFaults(makeClient(server, userId), opts.fault) : makeClient(server, userId);
  const sync = createProgressSync({
    sb: client as unknown as SupabaseClient, userId, queue, focusThrottleMs: 0,
    local: { get: () => holder.store, replace: (p) => { holder.store = p; }, backup: (p) => { holder.backups.push(p); } },
  });
  syncs.push(sync);
  return {
    get store() { return holder.store; }, set store(p) { holder.store = p; },
    get backups() { return holder.backups; },
    sync, queue, flush: () => queue.flush(),
  };
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("stale request completing late (scenario 22)", () => {
  it("a focus re-pull still in flight at sign-out does not write the account back into the signed-out browser", async () => {
    const server = newServer();
    server.progress.set(1, row(1, "2026-12-01T10:00:00.000Z"));
    const d = device(server, "u1", empty());
    expect(await d.sync.start()).toBe(true);
    server.progress.set(2, row(2, "2026-12-02T10:00:00.000Z")); // another device solved something meanwhile
    server.delayMs = 40;
    const late = d.sync.reconcile(); // tab focus: the read is now in flight
    // auth.tsx signOut: finalFlush is clean (nothing pending), the sync is stopped, then this browser is cleared.
    expect(await d.sync.finalFlush()).toBe(true);
    d.sync.stop();
    d.store = empty();
    await late;
    expect(d.store).toEqual(empty());
  });

  it("account switch: A's late read cannot put A's progress into B's browser, so B's next write cannot upload it", async () => {
    const serverA = newServer();
    const serverB = newServer();
    for (let n = 1; n <= 5; n++) serverA.progress.set(n, row(n, "2026-12-01T10:00:00.000Z"));
    serverB.progress.set(50, row(50, "2026-12-03T10:00:00.000Z"));
    const holder = { store: empty(), backups: [] as Progress[] };
    const queue = createSyncQueue({ backoff: [15, 30] }); // the app shares one queue between accounts
    const a = device(serverA, "uA", empty(), { holder, queue });
    expect(await a.sync.start()).toBe(true);
    serverA.delayMs = 40;
    const late = a.sync.reconcile();
    a.sync.stop(); // onSession(B) stops A's sync first
    holder.store = empty(); // sign-out cleared the browser
    const b = device(serverB, "uB", empty(), { holder, queue });
    expect(await b.sync.start()).toBe(true);
    await late;
    expect(Object.keys(holder.store.questions)).toEqual(["50"]);
    expect(holder.store.owner?.userId).toBe("uB");
    // B solves question 3: only B's own attempt may reach B's account.
    holder.store = { ...holder.store, questions: { ...holder.store.questions, 3: solved("2026-12-04T10:00:00.000Z") } };
    b.sync.sink.question(3, holder.store.questions[3], true);
    await b.flush();
    expect([...serverB.progress.keys()].sort((x, y) => x - y)).toEqual([3, 50]);
    expect(serverB.progress.get(3)?.attempts).toBe(1);
    expect(serverB.progress.has(1)).toBe(false);
  });

  it("a whole-state write whose read returns after stop() writes nothing anywhere", async () => {
    const server = newServer();
    const d = device(server, "u1", empty());
    await d.sync.start();
    const before = server.profileUpdates;
    server.delayMs = 30;
    d.store = { ...d.store, activeDays: ["2026-12-05"] };
    d.sync.sink.state(d.store);
    await wait(5); // the state read is in flight
    d.sync.stop();
    d.store = empty();
    await wait(80);
    expect(server.profileUpdates).toBe(before);
    expect(d.store).toEqual(empty());
  });
});

describe("duplicate sync requests (scenario 4)", () => {
  it("start() twice and concurrent reconciles store each row and mock once", async () => {
    const server = newServer();
    const local: Progress = { ...empty(), questions: { 7: solved("2026-12-01T09:00:00.000Z", 2) },
      mocks: [{ date: "2026-12-01T09:30:00.000Z", solved: 3, total: 5, usedSec: 600, durationMin: 15 }] };
    const d = device(server, "u1", local);
    const results = await Promise.all([d.sync.start(), d.sync.start(), d.sync.reconcile(), d.sync.reconcile()]);
    expect(results.slice(0, 2)).toEqual([true, true]);
    expect(server.progress.size).toBe(1);
    expect(server.mocks).toHaveLength(1);
    await d.sync.start();
    expect(server.mocks).toHaveLength(1);
    expect(d.store.mocks).toHaveLength(1);
  });
});

describe("interruption and partial failure (scenarios 7, 8, 14)", () => {
  it("upload interrupted after the rows arrived but before the state blob: retried until both are on the account", async () => {
    const server = newServer();
    let stateDown = true;
    const d = device(server, "u1", { ...empty(), questions: { 4: solved("2026-12-01T09:00:00.000Z") }, activeDays: ["2026-12-01"] },
      { fault: (t, op) => (stateDown && t === "profiles" && op === "update" ? { message: "Failed to fetch" } : null) });
    expect(await d.sync.start()).toBe(false);
    expect(server.progress.size).toBe(1); // the rows went through
    expect(server.state.activeDays).toBeUndefined(); // the state did not
    expect(d.queue.getSnapshot().state).toBe("failed");
    stateDown = false;
    expect(await d.flush()).toBe(true);
    expect(server.state.activeDays).toEqual(["2026-12-01"]);
    expect(server.progress.size).toBe(1);
  });

  it("download interrupted (one of the three reads fails): nothing is written and the browser copy is untouched", async () => {
    const server = newServer();
    server.state = { activeDays: ["2026-11-30"] };
    let mocksDown = true;
    const local: Progress = { ...empty(), activeDays: ["2026-12-01"] };
    const d = device(server, "u1", local, { fault: (t, op) => (mocksDown && t === "mock_sessions" && op === "select" ? { message: "upstream request timeout", code: "57014" } : null) });
    expect(await d.sync.start()).toBe(false);
    expect(server.writes).toEqual([]);
    expect(d.store).toEqual(local);
    mocksDown = false;
    expect(await d.flush()).toBe(true);
    expect(d.store.activeDays).toEqual(["2026-11-30", "2026-12-01"]);
    expect(server.state.activeDays).toEqual(["2026-11-30", "2026-12-01"]);
  });

  it("partial server failure on one table (mock_sessions refused): the other writes land, the mock is retried, nothing doubles", async () => {
    const server = newServer();
    server.failTables.add("mock_sessions");
    const d = device(server, "u1", { ...empty(), questions: { 9: solved("2026-12-02T09:00:00.000Z") },
      mocks: [{ date: "2026-12-02T10:00:00.000Z", solved: 4, total: 5, usedSec: 500, durationMin: 15 }] });
    expect(await d.sync.start()).toBe(false);
    expect(server.progress.size).toBe(1);
    expect(server.mocks).toHaveLength(0);
    server.failTables.clear();
    expect(await d.flush()).toBe(true);
    expect(server.mocks).toHaveLength(1);
    expect(await d.sync.start()).toBe(true);
    expect(server.mocks).toHaveLength(1);
  });
});

describe("auth and permission errors (scenarios 9, 16)", () => {
  it("expired session (JWT expired): writes stay queued and nothing local is lost; they go through once the session is refreshed", async () => {
    const server = newServer();
    const d = device(server, "u1", empty(), { fault: () => (expired ? { message: "JWT expired", code: "PGRST301" } : null) });
    let expired = false;
    await d.sync.start();
    expired = true;
    d.store = { ...d.store, questions: { 11: solved("2026-12-03T08:00:00.000Z") } };
    d.sync.sink.question(11, d.store.questions[11], true);
    expect(await d.flush()).toBe(false);
    expect(d.queue.getSnapshot()).toMatchObject({ state: "failed", pending: 1, lastError: "JWT expired" });
    expect(d.store.questions[11].solvedAt).toBe("2026-12-03T08:00:00.000Z");
    expect(await d.sync.finalFlush(50)).toBe(false); // sign-out would stop and warn, not erase
    expired = false; // supabase-js refreshed the token
    expect(await d.flush()).toBe(true);
    expect(server.progress.get(11)?.solved_at).toBe("2026-12-03T08:00:00.000Z");
  });

  it("permission denied (42501) on the state write is a failure, not a silent success", async () => {
    const server = newServer();
    const d = device(server, "u1", empty(), { fault: (t, op) => (t === "profiles" && op === "update" ? { message: "permission denied for table profiles", code: "42501" } : null) });
    expect(await d.sync.start()).toBe(false);
    expect(d.queue.getSnapshot().lastError).toBe("permission denied for table profiles");
    expect(await d.sync.finalFlush(50)).toBe(false);
  });
});

describe("invalid responses and schema mismatch (scenarios 15, 17)", () => {
  it("a malformed state blob from the account does not break the browser copy and is replaced by a valid one", async () => {
    const server = newServer();
    server.state = { activeDays: "not-a-list", bookmarks: "q1", revisionMarks: 5, cards: 7, lessons: null, events: [{ bogus: true }], pyStats: "x" } as unknown as Record<string, unknown>;
    const local: Progress = { ...empty(), activeDays: ["2026-12-01"], bookmarks: ["7"], questions: { 2: solved("2026-12-01T08:00:00.000Z") } };
    const d = device(server, "u1", local);
    expect(await d.sync.start()).toBe(true);
    expect(d.store.questions[2]?.solvedAt).toBe("2026-12-01T08:00:00.000Z");
    // Bug found by this test (fixed in lib/account.ts): a string list field was spread into characters ("n", "o", "t", ...),
    // which then became fake active days in this browser and on the account.
    expect(d.store.activeDays).toEqual(["2026-12-01"]);
    expect(d.store.bookmarks).toEqual(["7"]);
    expect(d.store.revisionMarks).toEqual([]);
    expect(server.state.activeDays).toEqual(["2026-12-01"]);
    expect(server.state.events).toEqual([]);
  });

  it("a missing column (PGRST204, migration not applied) keeps the row queued instead of dropping it", async () => {
    const server = newServer();
    const d = device(server, "u1", empty(), {
      fault: (t, op) => (missing && t === "progress" && op === "upsert" ? { message: "Could not find the 'review_box' column of 'progress' in the schema cache", code: "PGRST204" } : null),
    });
    let missing = false;
    await d.sync.start();
    missing = true;
    d.store = { ...d.store, questions: { 5: solved("2026-12-03T09:00:00.000Z") } };
    d.sync.sink.question(5, d.store.questions[5], true);
    expect(await d.flush()).toBe(false);
    expect(d.queue.has("q:5")).toBe(true);
    missing = false;
    expect(await d.flush()).toBe(true);
    expect(server.progress.has(5)).toBe(true);
  });

  it("a missing table (42P01 / PGRST205) is not retried forever: the write counts as done", async () => {
    const server = newServer();
    const d = device(server, "u1", empty(), { fault: (t, op) => (t === "mock_sessions" && op === "insert" ? { message: "Could not find the table 'public.mock_sessions' in the schema cache", code: "PGRST205" } : null) });
    await d.sync.start();
    d.sync.sink.mock({ date: "2026-12-03T10:00:00.000Z", solved: 1, total: 2, usedSec: 60, durationMin: 5 });
    expect(await d.flush()).toBe(true);
    expect(d.queue.getSnapshot().pending).toBe(0);
  });
});

describe("conflict policy: older local, newer local, identical times (scenarios 18, 19, 20)", () => {
  it("older local solve: the earliest solve wins on both sides; attempts take the maximum", async () => {
    const server = newServer();
    server.progress.set(3, row(3, "2026-12-05T10:00:00.000Z", 2));
    const d = device(server, "u1", { ...empty(), questions: { 3: solved("2026-12-01T10:00:00.000Z", 5) } });
    await d.sync.start();
    expect(d.store.questions[3]).toMatchObject({ solvedAt: "2026-12-01T10:00:00.000Z", attempts: 5 });
    expect(server.progress.get(3)).toMatchObject({ solved_at: "2026-12-01T10:00:00.000Z", attempts: 5 });
  });

  it("newer local solve: the account's earlier solve wins; a newer local timestamp never replaces it", async () => {
    const server = newServer();
    server.progress.set(3, row(3, "2026-12-01T10:00:00.000Z", 6));
    const d = device(server, "u1", { ...empty(), questions: { 3: solved("2026-12-05T10:00:00.000Z", 1) } });
    await d.sync.start();
    expect(d.store.questions[3]).toMatchObject({ solvedAt: "2026-12-01T10:00:00.000Z", attempts: 6 });
    expect(server.progress.get(3)).toMatchObject({ solved_at: "2026-12-01T10:00:00.000Z", attempts: 6 });
  });

  it("review schedule: the further box wins regardless of which side is newer; an equal box keeps this browser's", async () => {
    const server = newServer();
    server.progress.set(8, row(8, "2026-12-01T10:00:00.000Z", 1, { review_box: 2, review_due: "2026-12-10" }));
    server.progress.set(9, row(9, "2026-12-01T10:00:00.000Z", 1, { review_box: 3, review_due: "2026-12-20" }));
    const d = device(server, "u1", { ...empty(), questions: {
      8: { ...solved("2026-12-01T10:00:00.000Z"), reviewBox: 4, reviewDue: "2026-12-30" },
      9: { ...solved("2026-12-01T10:00:00.000Z"), reviewBox: 3, reviewDue: "2026-12-18" } } });
    await d.sync.start();
    expect(d.store.questions[8]).toMatchObject({ reviewBox: 4, reviewDue: "2026-12-30" });
    expect(d.store.questions[9]).toMatchObject({ reviewBox: 3, reviewDue: "2026-12-18" });
    expect(server.progress.get(8)).toMatchObject({ review_box: 4 });
  });

  it("identical timestamps on both sides: stable and idempotent, no duplicate mock, no extra writes on a second sync", async () => {
    const server = newServer();
    const at = "2026-12-02T12:00:00.000Z";
    server.progress.set(1, row(1, at, 2));
    server.mocks.push({ created_at: at, solved: 2, total: 4, used_sec: 300, duration_min: 10 });
    server.state = { activeDays: ["2026-12-02"] };
    const local: Progress = { ...empty(), questions: { 1: solved(at, 2) }, activeDays: ["2026-12-02"], mocks: [{ date: at, solved: 2, total: 4, usedSec: 300, durationMin: 10 }] };
    const d = device(server, "u1", local);
    await d.sync.start();
    expect(d.store.questions[1]).toMatchObject({ solvedAt: at, attempts: 2 });
    expect(d.store.mocks).toHaveLength(1);
    expect(server.mocks).toHaveLength(1);
    const snapshot = JSON.stringify(d.store);
    const writes = server.writes.length;
    await d.sync.reconcile();
    expect(JSON.stringify(d.store)).toBe(snapshot);
    expect(server.writes.length).toBe(writes);
  });
});

describe("logout then login on the same browser (scenario 11)", () => {
  it("after sign-out cleared the browser, signing in again restores the account's progress", async () => {
    const server = newServer();
    const first = device(server, "u1", { ...empty(), questions: { 12: solved("2026-12-01T10:00:00.000Z") }, activeDays: ["2026-12-01"] });
    await first.sync.start();
    expect(await first.sync.finalFlush()).toBe(true);
    first.sync.stop();
    const second = device(server, "u1", empty()); // resetProgress() left an empty record
    expect(await second.sync.start()).toBe(true);
    expect(second.store.questions[12]?.solvedAt).toBe("2026-12-01T10:00:00.000Z");
    expect(second.store.activeDays).toEqual(["2026-12-01"]);
    expect(second.store.owner).toEqual({ userId: "u1" });
  });
});
