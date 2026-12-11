// The sync engine (lib/progressSync.ts) and the retry queue (lib/syncQueue.ts) against the in-memory fake Supabase.
// Each "device" has its own local progress and its own queue; devices share one FakeServer (the account).
// Proves the engine's behaviour for: two devices signed in at once, a failed first sync, failed single writes, offline then
// online, sign-out with unsynced work, reset, removals. It does not prove real Supabase behaviour (RLS, PostgREST responses,
// latency, true concurrency): see docs/roadmap/PHASE1_SYNC_STAGING_CHECKLIST.md.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createProgressSync, type ProgressSync } from "../site/lib/progressSync";
import { assertOk, createSyncQueue, type SyncQueue } from "../site/lib/syncQueue";
import type { Progress } from "../site/lib/progress";
import { makeClient, newServer, type FakeServer } from "./siteSyncFake";
import { clearLocalData, dataSink, setDataSink, startDataSync } from "../site/lib/dataSync";
import { syncQueue } from "../site/lib/syncQueue";

const empty = (): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"] });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const daysOf = (p: { daily?: Progress["daily"] }) => Object.keys(p.daily?.days ?? {}).sort();
const DEV_USER = "u1";

interface Device { name: string; store: Progress; replaces: number; queue: SyncQueue; sync: ProgressSync; edit(fn: (p: Progress) => Progress, kind?: "state" | "none"): void }

function device(server: FakeServer, name: string, initial: Progress = empty(), backoff = [15, 30]): Device {
  const queue = createSyncQueue({ backoff });
  const d: Device = {
    name, store: initial, replaces: 0, queue,
    sync: undefined as unknown as ProgressSync,
    edit(fn, kind = "state") {
      d.store = fn(d.store);
      if (kind === "state") d.sync.sink.state(d.store);
    },
  };
  d.sync = createProgressSync({
    sb: makeClient(server, DEV_USER) as unknown as SupabaseClient, userId: DEV_USER, queue, focusThrottleMs: 0,
    local: { get: () => d.store, replace: (p) => { d.store = p; d.replaces++; } },
  });
  return d;
}
const withDay = (id: string, extra: Record<string, unknown> = {}) => (p: Progress): Progress => ({ ...p, daily: { startedOn: "2026-11-01", days: { ...(p.daily?.days ?? {}), [id]: { passed: ["g1"], completedAt: "2026-11-02T10:00:00.000Z", ...extra } } } as Progress["daily"] });

let server: FakeServer;
const devices: Device[] = [];
const mk = (...a: Parameters<typeof device>) => { const d = device(...a); devices.push(d); return d; };
beforeEach(() => { server = newServer(); });
afterEach(() => { devices.splice(0).forEach((d) => d.sync.stop()); vi.restoreAllMocks(); });

describe("two devices signed in at the same time (DL-001, ARC-003)", () => {
  it("the second device's save does not erase the first's work, and each device ends with both", async () => {
    const a = mk(server, "A"), b = mk(server, "B");
    await a.sync.start(); await b.sync.start();

    a.edit(withDay("d001")); await a.queue.flush();
    b.edit(withDay("d002")); await b.queue.flush(); // B has never pulled A's change; the old code wrote B's blob over A's here
    expect(daysOf(server.state as { daily?: Progress["daily"] })).toEqual(["d001", "d002"]);
    expect(daysOf(b.store)).toEqual(["d001", "d002"]); // merged into B's browser on its own write

    await a.sync.reconcile(); // A comes back to the tab
    expect(daysOf(a.store)).toEqual(["d001", "d002"]);
  });

  it("question rows and the state blob both reach the other device on focus", async () => {
    const a = mk(server, "A"), b = mk(server, "B");
    await a.sync.start(); await b.sync.start();
    a.edit((p) => ({ ...p, questions: { ...p.questions, 5: { attempts: 2, solvedAt: "2026-11-09T10:00:00.000Z", practiced: true } } }), "none");
    a.sync.sink.question(5, a.store.questions[5], true);
    a.sync.sink.state(a.store);
    await a.queue.flush();
    await b.sync.reconcile();
    expect(b.store.questions[5]?.solvedAt).toBe("2026-11-09T10:00:00.000Z");
  });

  it("a focus re-pull that finds nothing new does not touch the local copy", async () => {
    const a = mk(server, "A");
    await a.sync.start();
    const before = a.replaces;
    await a.sync.reconcile();
    await a.sync.reconcile();
    expect(a.replaces).toBe(before);
  });

  it("is idempotent: syncing the same state again changes nothing", async () => {
    const a = mk(server, "A", withDay("d001")(empty())), b = mk(server, "B", withDay("d002")(empty()));
    await a.sync.start(); await b.sync.start(); await a.sync.reconcile();
    const snap = JSON.stringify({ a: daysOf(a.store), b: daysOf(b.store), s: server.state });
    a.sync.sink.state(a.store); await a.queue.flush();
    b.sync.sink.state(b.store); await b.queue.flush();
    expect(JSON.stringify({ a: daysOf(a.store), b: daysOf(b.store), s: server.state })).toBe(snap);
  });

  it("work done on this device while the account read is in flight is not overwritten by the merge", async () => {
    const a = mk(server, "A");
    await a.sync.start();
    server.state = { daily: { days: { d009: { passed: ["g1"] } } } };
    server.delayMs = 40;
    a.sync.sink.state(a.store);
    const flush = a.queue.flush();
    await wait(15); // the read request is on its way
    a.edit(withDay("d001"), "none"); // lands between the read request and its result
    await flush;
    server.delayMs = 0;
    expect(daysOf(a.store)).toEqual(["d001", "d009"]); // the merge was applied to the CURRENT local state
    a.sync.sink.state(a.store); await a.queue.flush();
    expect(daysOf(server.state as { daily?: Progress["daily"] })).toEqual(["d001", "d009"]);
  });
});

describe("a failed first sync (ARC-002, DL-002)", () => {
  it("installs the sink anyway, shows not syncing, and syncs everything once the account is reachable", async () => {
    const a = mk(server, "A", withDay("d001")(empty()));
    server.failReads = true;
    expect(await a.sync.start()).toBe(false);
    expect(a.queue.getSnapshot()).toMatchObject({ state: "failed", pending: 1 });
    expect(a.queue.getSnapshot().lastError).toMatch(/not syncing/i);

    a.edit(withDay("d002")); // work done while the first sync is failing is queued, not dropped
    await wait(50);
    expect(server.profileUpdates).toBe(0); // and nothing was pushed over an account we could not read
    expect(server.state).toEqual({});

    server.failReads = false; // the connection recovers; the retry timer fires by itself
    for (let i = 0; i < 40 && a.queue.getSnapshot().state !== "synced"; i++) await wait(20);
    expect(a.queue.getSnapshot()).toMatchObject({ state: "synced", pending: 0 });
    expect(a.queue.getSnapshot().lastSync).not.toBeNull();
    expect(daysOf(server.state as { daily?: Progress["daily"] })).toEqual(["d001", "d002"]);
  });

  it("does not overwrite what only the account holds while the read keeps failing", async () => {
    server.state = { daily: { days: { d009: { passed: ["g1"] } } } };
    const a = mk(server, "A", withDay("d001")(empty()));
    server.failReads = true;
    await a.sync.start();
    a.edit(withDay("d003"));
    await wait(80);
    expect(daysOf(server.state as { daily?: Progress["daily"] })).toEqual(["d009"]);
  });
});

describe("failed single writes are retried (ARC-002)", () => {
  it("a refused question write is kept, shown, retried with the latest value and then cleared", async () => {
    const a = mk(server, "A");
    await a.sync.start();
    server.failTables.add("progress");
    a.edit((p) => ({ ...p, questions: { ...p.questions, 7: { attempts: 1 } } }), "none");
    a.sync.sink.question(7, a.store.questions[7], false);
    await a.queue.flush();
    expect(a.queue.getSnapshot()).toMatchObject({ state: "failed", pending: 1 });
    a.edit((p) => ({ ...p, questions: { ...p.questions, 7: { attempts: 3, solvedAt: "2026-11-09T10:00:00.000Z" } } }), "none");
    a.sync.sink.question(7, a.store.questions[7], true); // same key: replaces the queued one
    expect(a.queue.getSnapshot().pending).toBe(1);
    server.failTables.clear();
    for (let i = 0; i < 40 && a.queue.getSnapshot().state !== "synced"; i++) await wait(20);
    expect(a.queue.getSnapshot()).toMatchObject({ state: "synced", pending: 0 });
    expect(server.progress.get(7)).toMatchObject({ attempts: 3, solved_at: "2026-11-09T10:00:00.000Z" });
  });

  it("a mock result whose first insert failed is stored exactly once after the retry", async () => {
    const a = mk(server, "A");
    await a.sync.start();
    server.failTables.add("mock_sessions");
    const mock = { date: "2026-11-10T10:00:00.000Z", solved: 3, total: 5, usedSec: 600, durationMin: 20 };
    a.edit((p) => ({ ...p, mocks: [mock] }), "none");
    a.sync.sink.mock(mock);
    await a.queue.flush();
    expect(server.mocks).toHaveLength(0);
    server.failTables.clear();
    await a.queue.flush();
    expect(server.mocks).toHaveLength(1);
    // A later full sync (sign-in on this device again) does not duplicate it.
    a.sync.sink.bulk?.(); await a.queue.flush();
    expect(server.mocks).toHaveLength(1);
  });

  it("a duplicate-key answer to a retried insert counts as delivered", () => {
    expect(() => assertOk({ error: { code: "23505", message: "duplicate key" } })).not.toThrow();
    expect(() => assertOk([{ error: null }, { error: { code: "42501", message: "denied" } }])).toThrow(/denied/);
    expect(() => assertOk(null)).not.toThrow();
  });
});

describe("offline, then online (ARC-002)", () => {
  it("keeps the work, reports not syncing, and syncs on the online event without waiting for the timer", async () => {
    const a = mk(server, "A", empty(), [60_000]); // the timer would take a minute: only the online event can fix this in time
    const detach = a.queue.attach();
    await a.sync.start();
    server.offline = true;
    a.edit(withDay("d001"));
    await a.queue.flush();
    expect(a.queue.getSnapshot()).toMatchObject({ state: "failed", pending: 1 });
    expect(a.queue.getSnapshot().lastError).toMatch(/fetch|reach/i);
    expect(a.store.daily?.days.d001).toBeDefined(); // still here on the device
    server.offline = false;
    window.dispatchEvent(new Event("online"));
    for (let i = 0; i < 40 && a.queue.getSnapshot().state !== "synced"; i++) await wait(10);
    expect(a.queue.getSnapshot().state).toBe("synced");
    expect(daysOf(server.state as { daily?: Progress["daily"] })).toEqual(["d001"]);
    detach();
  });

  it("the retry delay grows and is capped", async () => {
    const a = mk(server, "A", empty(), [10, 20, 40]);
    await a.sync.start();
    server.offline = true;
    a.edit(withDay("d001"));
    const spy = vi.spyOn(globalThis, "setTimeout");
    await a.queue.flush(); await wait(15); await wait(25); await wait(45); await wait(45);
    const delays = spy.mock.calls.map((c) => c[1]).filter((ms) => ms === 10 || ms === 20 || ms === 40);
    expect(delays.slice(0, 4)).toEqual([10, 20, 40, 40]);
    server.offline = false;
  });
});

describe("sign-out with unsynced work (ARC-002, DL-002)", () => {
  it("reports unsynced when the account cannot be reached, and clean once it can", async () => {
    const a = mk(server, "A");
    await a.sync.start();
    server.offline = true;
    a.edit(withDay("d001"));
    expect(await a.sync.finalFlush(2000)).toBe(false);
    expect(a.store.daily?.days.d001).toBeDefined(); // the engine never erases anything
    server.offline = false;
    expect(await a.sync.finalFlush(2000)).toBe(true);
    expect(daysOf(server.state as { daily?: Progress["daily"] })).toEqual(["d001"]);
  });

  it("with nothing unsynced it needs no network at all", async () => {
    const a = mk(server, "A");
    await a.sync.start();
    server.offline = true;
    expect(await a.sync.finalFlush(2000)).toBe(true);
  });

  it("gives up after the timeout instead of hanging", async () => {
    const a = mk(server, "A");
    await a.sync.start();
    a.queue.enqueue("hang", () => new Promise(() => undefined));
    const t0 = Date.now();
    expect(await a.sync.finalFlush(60)).toBe(false);
    expect(Date.now() - t0).toBeLessThan(1000);
  });

  it("does not finish while the first sync has never succeeded", async () => {
    const a = mk(server, "A", withDay("d001")(empty()));
    server.failReads = true;
    await a.sync.start();
    expect(await a.sync.finalFlush(500)).toBe(false);
  });
});

describe("reset and removals on a signed-in device (DL-013)", () => {
  const twenty = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`d${String(i + 1).padStart(3, "0")}`, { passed: ["g1"], completedAt: "2026-11-01T10:00:00.000Z" }]));

  it("a local reset followed by new work never empties the account, and the account's days come back at the next sync", async () => {
    const a = mk(server, "A", { ...empty(), daily: { startedOn: "2026-11-01", days: twenty } } as Progress);
    await a.sync.start();
    expect(daysOf(server.state as { daily?: Progress["daily"] })).toHaveLength(20);
    a.store = empty(); a.sync.sink.reset?.(); // what resetProgress() does
    a.edit(withDay("d050"));
    await a.queue.flush();
    expect(daysOf(server.state as { daily?: Progress["daily"] })).toHaveLength(21);
    expect(daysOf(a.store)).toHaveLength(21);
  });

  it("only an explicit wipeAccount() deletes the account's progress", async () => {
    server.progress.set(5, { question_number: 5, attempts: 1, solved_at: null, revealed: false });
    server.mocks.push({ solved: 1 });
    const a = mk(server, "A", { ...empty(), daily: { startedOn: "2026-11-01", days: twenty } } as Progress);
    await a.sync.start();
    expect(await a.sync.wipeAccount()).toEqual({ ok: true });
    expect(server.state).toEqual({ resetAt: expect.any(String) }); // only the reset marker, so other devices drop their copies
    expect(server.progress.size).toBe(0);
    expect(server.mocks).toHaveLength(0);
  });

  it("a failed wipe says so and leaves the account as it was", async () => {
    const a = mk(server, "A", withDay("d001")(empty()));
    await a.sync.start();
    server.failWrites = true;
    const r = await a.sync.wipeAccount();
    expect(r.ok).toBe(false);
    server.failWrites = false;
    expect(daysOf(server.state as { daily?: Progress["daily"] })).toEqual(["d001"]);
  });

  it("an item removed here stays removed after the next merge instead of coming back from the account's older copy", async () => {
    const a = mk(server, "A", { ...empty(), bookmarks: ["note:joins", "q:5"], revisionMarks: ["window functions"], read: { "joins": "2026-11-01T00:00:00.000Z", "cte": "2026-11-02T00:00:00.000Z" } });
    await a.sync.start();
    a.edit((p) => ({ ...p, bookmarks: ["q:5"], revisionMarks: [], read: { cte: "2026-11-02T00:00:00.000Z" } }));
    await a.queue.flush();
    expect(a.store.bookmarks).toEqual(["q:5"]);
    expect(a.store.revisionMarks).toEqual([]);
    expect(Object.keys(a.store.read ?? {})).toEqual(["cte"]);
    expect((server.state as { bookmarks?: string[] }).bookmarks).toEqual(["q:5"]);
  });

  it("an item ADDED on another device is still merged in", async () => {
    const a = mk(server, "A", { ...empty(), bookmarks: ["q:5"] }), b = mk(server, "B");
    await a.sync.start(); await b.sync.start();
    b.edit((p) => ({ ...p, bookmarks: [...(p.bookmarks ?? []), "q:9"] })); await b.queue.flush();
    a.edit((p) => ({ ...p, dailyGoal: 4 })); await a.queue.flush();
    expect([...(a.store.bookmarks ?? [])].sort()).toEqual(["q:5", "q:9"]);
  });
});

describe("DataForge data writes use the same retry queue (ARC-002)", () => {
  afterEach(() => { setDataSink(null); clearLocalData(); syncQueue.reset(); });

  it("a failed visualization write is kept and retried; a missing table is not retried forever", async () => {
    syncQueue.reset(); syncQueue.setBackoff([20]);
    await startDataSync(makeClient(server) as unknown as SupabaseClient, DEV_USER);
    server.failTables.add("query_visualization_sessions");
    dataSink()!.viz("q1", { id: "v1", at: "2026-11-10T10:00:00.000Z", sql: "select 1", attempt: 1, dataset: "d", structure: "s", stages: [] } as never);
    expect(await syncQueue.flush()).toBe(false);
    expect(syncQueue.getSnapshot()).toMatchObject({ state: "failed", pending: 1 });
    server.failTables.clear();
    for (let i = 0; i < 40 && syncQueue.getSnapshot().state !== "synced"; i++) await wait(20);
    expect(syncQueue.getSnapshot().state).toBe("synced");
    expect(server.writes.filter((w) => w.table === "query_visualization_sessions" && w.op === "insert")).toHaveLength(1);

    expect(() => assertOk({ error: { code: "42P01", message: 'relation "x" does not exist' } })).not.toThrow();
    expect(() => assertOk({ error: { message: "Could not find the table 'public.x' in the schema cache" } })).not.toThrow();
  });
});

describe("the retry queue itself", () => {
  it("runs tasks in order, replaces a task with the same key, and stops at a failed barrier", async () => {
    const q = createSyncQueue({ backoff: [5] });
    const ran: string[] = [];
    let ok = false;
    q.enqueue("init", () => { ran.push("init"); if (!ok) throw new Error("no"); return undefined; }, { barrier: true });
    q.enqueue("a", () => { ran.push("a1"); });
    q.enqueue("a", () => { ran.push("a2"); });
    expect(await q.flush()).toBe(false);
    expect(ran).toEqual(["init"]); // later tasks wait behind the barrier
    ok = true;
    expect(await q.flush()).toBe(true);
    expect(ran).toEqual(["init", "init", "a2"]); // a1 was replaced by a2
    expect(q.getSnapshot()).toMatchObject({ state: "synced", pending: 0 });
  });

  it("a failing task does not stop independent tasks (no head-of-line blocking)", async () => {
    const q = createSyncQueue({ backoff: [60_000] });
    const ran: string[] = [];
    q.enqueue("bad", () => { throw new Error("refused"); });
    q.enqueue("good", () => { ran.push("good"); });
    expect(await q.flush()).toBe(false);
    expect(ran).toEqual(["good"]);
    expect(q.getSnapshot().pending).toBe(1);
  });

  it("notifies subscribers and exposes a stable snapshot between changes", async () => {
    const q = createSyncQueue({ backoff: [60_000] });
    const seen: string[] = [];
    q.subscribe(() => seen.push(q.getSnapshot().state));
    const s1 = q.getSnapshot();
    expect(q.getSnapshot()).toBe(s1);
    q.enqueue("x", () => undefined);
    await q.flush();
    expect(seen).toContain("syncing");
    expect(seen[seen.length - 1]).toBe("synced");
  });
});
