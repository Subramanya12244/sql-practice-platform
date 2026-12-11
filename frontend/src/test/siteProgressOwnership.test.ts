// Regression tests for incident 2026-12-10: an account showed 91 solved questions where the learner had solved 14.
// 88 rows had been seeded into the account from the GitHub repo; 77 were deleted on the server, and every signed-in browser
// uploaded them again, because the sync merged "this browser's copy ∪ the account" with no notion of whose copy it was or
// of a deliberate reset. These tests pin the rules in lib/progressSync.ts ("Ownership and resets") against the in-memory
// fake server. The server-side half (015_progress_reset_guard.sql) is tested on PGlite in supabaseProgressResetGuard.test.ts.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createProgressSync, staleReason, type ProgressSync } from "../site/lib/progressSync";
import { createSyncQueue } from "../site/lib/syncQueue";
import { exportProgress, getProgress, inspectImport, replaceProgress, resetProgress, type Progress, type QuestionProgress } from "../site/lib/progress";
import { makeClient, newServer, type FakeServer } from "./siteSyncFake";

const SEEDED_AT = "2026-11-04T18:20:11.550Z";
const RESET_AT = "2026-12-10T11:00:00.000Z";
const empty = (): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"] });
const solved = (at: string): QuestionProgress => ({ attempts: 1, solvedAt: at });
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const solvedCount = (p: Progress) => Object.values(p.questions).filter((q) => q.solvedAt).length;
const serverSolved = (s: FakeServer) => [...s.progress.values()].filter((r) => r.solved_at).length;

/** 88 seeded solves (1–88) plus 3 of the learner's own (101–103): the incident's 91. */
const seededCopy = (owner?: Progress["owner"]): Progress => ({
  ...empty(),
  questions: Object.fromEntries([...range(1, 88).map((n) => [n, solved(SEEDED_AT)]), ...range(101, 103).map((n) => [n, solved("2026-12-05T13:40:43.844Z")])]),
  ...(owner ? { owner } : {}),
});
const row = (n: number, at: string) => ({ question_number: n, attempts: 1, solved_at: at, revealed: false, review_box: null, review_due: null });
/** The account after the admin cleanup: 11 real solves kept with the seed date, 3 others, and the reset marker. */
function cleanedAccount(server: FakeServer) {
  server.progress.clear();
  for (const n of range(1, 11)) server.progress.set(n, row(n, SEEDED_AT));
  for (const n of range(101, 103)) server.progress.set(n, row(n, "2026-12-05T13:40:43.844Z"));
  server.state = { resetAt: RESET_AT };
}

interface Device { store: Progress; backups: Progress[]; sync: ProgressSync; flush(): Promise<boolean> }
const syncs: ProgressSync[] = [];
function device(server: FakeServer, userId: string, initial: Progress): Device {
  const queue = createSyncQueue({ backoff: [15, 30] });
  const d = { store: initial, backups: [] as Progress[] } as Device;
  d.sync = createProgressSync({
    sb: makeClient(server, userId) as unknown as SupabaseClient, userId, queue, focusThrottleMs: 0,
    local: { get: () => d.store, replace: (p) => { d.store = p; }, backup: (p) => { d.backups.push(p); } },
  });
  d.flush = () => queue.flush();
  syncs.push(d.sync);
  return d;
}
afterEach(() => { syncs.splice(0).forEach((s) => s.stop()); });

describe("incident replay: a cleaned-up account stays cleaned up", () => {
  it("a browser that synced before the cleanup drops its copy on sign-in instead of uploading the 77 again", async () => {
    const server = newServer();
    cleanedAccount(server);
    const d = device(server, "u1", seededCopy({ userId: "u1" }));
    expect(await d.sync.start()).toBe(true);
    expect(serverSolved(server)).toBe(14);
    expect(solvedCount(d.store)).toBe(14);
    expect(d.store.owner).toEqual({ userId: "u1", resetAt: RESET_AT });
    expect(d.backups).toHaveLength(1); // the dropped copy is kept in a backup slot, not destroyed
    expect(solvedCount(d.backups[0])).toBe(91);
  });

  it("an old browser copy with no owner at all (written before this fix) is dropped too", async () => {
    const server = newServer();
    cleanedAccount(server);
    const d = device(server, "u1", seededCopy());
    await d.sync.start();
    expect(serverSolved(server)).toBe(14);
    expect(solvedCount(d.store)).toBe(14);
  });

  it("a tab that stayed open through the cleanup takes the account on its next save, and does not re-add anything", async () => {
    const server = newServer();
    for (const [n, q] of Object.entries(seededCopy().questions)) server.progress.set(Number(n), row(Number(n), q.solvedAt!));
    const d = device(server, "u1", seededCopy());
    await d.sync.start();
    expect(serverSolved(server)).toBe(91);
    cleanedAccount(server); // the admin cleanup runs while the tab is open
    d.store = { ...d.store, activeDays: [...d.store.activeDays, "2026-12-10"] };
    d.sync.sink.state(d.store);
    await d.flush();
    expect(serverSolved(server)).toBe(14);
    expect(solvedCount(d.store)).toBe(14);
    expect(server.state.resetAt).toBe(RESET_AT);
  });

  it("a focus re-pull after the cleanup also drops the stale copy", async () => {
    const server = newServer();
    const d = device(server, "u1", seededCopy());
    await d.sync.start();
    cleanedAccount(server);
    await d.sync.reconcile();
    expect(solvedCount(d.store)).toBe(14);
    expect(serverSolved(server)).toBe(14);
  });

  it("after the drop, new work merges normally and the reset marker survives every write", async () => {
    const server = newServer();
    cleanedAccount(server);
    const d = device(server, "u1", seededCopy({ userId: "u1" }));
    await d.sync.start();
    d.store = { ...d.store, questions: { ...d.store.questions, 120: { attempts: 1, solvedAt: "2026-12-10T12:00:00.000Z", practiced: true } } };
    d.sync.sink.question(120, d.store.questions[120], true);
    d.sync.sink.state(d.store);
    await d.flush();
    expect(serverSolved(server)).toBe(15);
    expect(solvedCount(d.store)).toBe(15);
    expect(server.state.resetAt).toBe(RESET_AT);
    expect(d.backups).toHaveLength(1); // dropped once, not on every write
  });
});

describe("a browser copy belongs to one account", () => {
  it("progress left by account A is not merged into account B when B signs in on that browser", async () => {
    const serverB = newServer();
    serverB.progress.set(5, row(5, "2026-12-01T09:00:00.000Z"));
    const d = device(serverB, "uB", seededCopy({ userId: "uA" }));
    await d.sync.start();
    expect(serverSolved(serverB)).toBe(1);
    expect(Object.keys(d.store.questions)).toEqual(["5"]);
    expect(d.store.owner).toEqual({ userId: "uB" });
    expect(d.backups).toHaveLength(1);
  });

  it("work done signed out (no owner) still joins the account on first sign-in when the account was never reset", async () => {
    const server = newServer();
    const d = device(server, "u1", { ...empty(), questions: { 7: solved("2026-12-09T10:00:00.000Z") } });
    await d.sync.start();
    expect(serverSolved(server)).toBe(1);
    expect(d.store.owner).toEqual({ userId: "u1" });
    expect(d.backups).toHaveLength(0);
  });

  it("the same account with the same marker merges as before: nothing is dropped", async () => {
    const server = newServer();
    cleanedAccount(server);
    const mine = { ...empty(), questions: { 130: solved("2026-12-10T12:00:00.000Z") }, owner: { userId: "u1", resetAt: RESET_AT } };
    const d = device(server, "u1", mine);
    await d.sync.start();
    expect(serverSolved(server)).toBe(15);
    expect(d.backups).toHaveLength(0);
  });

  it("staleReason names the rule", () => {
    expect(staleReason({ ...empty(), owner: { userId: "a" } }, {}, "b")).toBe("other-account");
    expect(staleReason(empty(), { resetAt: RESET_AT }, "b")).toBe("account-reset");
    expect(staleReason({ ...empty(), owner: { userId: "b", resetAt: "2026-01-01T00:00:00.000Z" } }, { resetAt: RESET_AT }, "b")).toBe("account-reset");
    expect(staleReason({ ...empty(), owner: { userId: "b", resetAt: RESET_AT } }, { resetAt: RESET_AT }, "b")).toBeNull();
    expect(staleReason(empty(), {}, "b")).toBeNull();
  });
});

describe("\"delete my account progress\" sticks on other devices", () => {
  it("device B, synced before A's wipe, does not upload its copy back; A keeps working after the wipe", async () => {
    const server = newServer();
    const a = device(server, "u1", { ...empty(), questions: { 1: solved("2026-11-01T10:00:00.000Z") } });
    const b = device(server, "u1", { ...empty(), questions: { 2: solved("2026-11-02T10:00:00.000Z") } });
    await a.sync.start(); await b.sync.start();
    expect(serverSolved(server)).toBe(2);

    expect(await a.sync.wipeAccount()).toEqual({ ok: true });
    expect(serverSolved(server)).toBe(0);
    expect(typeof server.state.resetAt).toBe("string");
    expect(a.store.owner?.resetAt).toBe(server.state.resetAt);

    // A solves something new after the wipe: it is not dropped as stale.
    a.store = { ...empty(), owner: a.store.owner, questions: { 3: { attempts: 1, solvedAt: new Date().toISOString(), practiced: true } } };
    a.sync.sink.question(3, a.store.questions[3], true);
    a.sync.sink.state(a.store);
    await a.flush();
    expect([...server.progress.keys()]).toEqual([3]);

    // B comes back: its old copy goes, A's new solve arrives.
    await b.sync.reconcile();
    expect(Object.keys(b.store.questions)).toEqual(["3"]);
    expect([...server.progress.keys()]).toEqual([3]);
  });
});

describe("a queued question write after a reset", () => {
  it("sends nothing when the question is gone from this browser", async () => {
    const server = newServer();
    const d = device(server, "u1", { ...empty(), questions: { 9: { attempts: 2 } } });
    await d.sync.start();
    server.progress.clear();
    d.sync.sink.question(9, { attempts: 2 }, false);
    d.store = empty();
    await d.flush();
    expect(server.progress.size).toBe(0);
  });
});

describe("the owner record stays in this browser", () => {
  beforeEach(() => { localStorage.clear(); resetProgress(); });

  it("is not exported and not imported", () => {
    replaceProgress({ ...empty(), questions: { 1: solved(SEEDED_AT) }, owner: { userId: "u1", resetAt: RESET_AT } });
    expect(JSON.parse(exportProgress()).owner).toBeUndefined();
    const file = JSON.stringify({ ...empty(), owner: { userId: "someone-else" } });
    const r = inspectImport(file);
    expect(r.ok && r.progress.owner).toBeFalsy();
  });

  it("an in-app reset while signed in keeps it; sign-out's reset clears it", () => {
    replaceProgress({ ...empty(), questions: { 1: solved(SEEDED_AT) }, owner: { userId: "u1", resetAt: RESET_AT } });
    resetProgress({ keepOwner: true });
    expect(getProgress().owner).toEqual({ userId: "u1", resetAt: RESET_AT });
    expect(Object.keys(getProgress().questions)).toHaveLength(0);
    resetProgress();
    expect(getProgress().owner).toBeUndefined();
  });
});
