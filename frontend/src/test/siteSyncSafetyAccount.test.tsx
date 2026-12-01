// Account sync safety through the REAL AuthProvider (lib/auth.tsx) and the real progress store, against an in-memory fake
// Supabase (siteSyncFake.ts). Findings: DL-001/ARC-003 (a stale device overwrote the account), ARC-002/DL-002 (sign-out
// erased unsynced work), DL-013 (reset propagated an empty state), DL-014 (import replaced everything).
// Proves what auth.tsx and progress.ts DO against this fake. Does not prove real Supabase behaviour: see
// docs/roadmap/PHASE1_SYNC_STAGING_CHECKLIST.md.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { resetServer } from "./siteSyncFake";

const server = vi.hoisted(() => ({ current: null as unknown as import("./siteSyncFake").FakeServer }));
vi.mock("../site/lib/supabase", async () => {
  const fake = await import("./siteSyncFake");
  server.current = fake.newServer();
  const client = fake.makeClient(server.current);
  return { accountsEnabled: true, getSupabase: async () => client, send: (q: PromiseLike<unknown>) => { Promise.resolve(q).catch(() => undefined); } };
});

import { AuthProvider, useAuth } from "../site/lib/auth";
import { exportProgress, getProgress, importProgress, replaceProgress, resetProgress, recordStudy, setProgressSink, updateDay, type Progress } from "../site/lib/progress";
import type { StudySession } from "../site/lib/dailyStudy";
import { syncQueue } from "../site/lib/syncQueue";
import { getNotices, resetNotices } from "../site/lib/syncNotices";

const S = () => server.current;
const empty = (): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"] });
const study = (id: string, endedAt: string, activeSec: number): StudySession => ({ id, startedAt: new Date(Date.parse(endedAt) - activeSec * 1000).toISOString(), endedAt, activeSec, awaySec: 0 });
const settle = (ms = 60) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const days = (st: Record<string, unknown>) => Object.keys(((st.daily as Progress["daily"]) ?? { days: {} }).days).sort();

let auth: ReturnType<typeof useAuth>;
function Probe() { auth = useAuth(); return null; }

async function signInDevice(device: Progress) {
  replaceProgress(device);
  const before = S().profileUpdates;
  const r = render(<AuthProvider><Probe /></AuthProvider>);
  const t0 = Date.now();
  while (S().profileUpdates === before && Date.now() - t0 < 5000) await settle(20);
  await settle();
  return r;
}

beforeEach(() => { localStorage.clear(); resetServer(S()); resetProgress(); resetNotices(); syncQueue.reset(); syncQueue.setBackoff([30]); });
afterEach(() => { cleanup(); setProgressSink(null); syncQueue.reset(); });

describe("DL-001 / ARC-003: a write never erases what another device saved", () => {
  it("device B saved a day while this tab was open: this tab's next save keeps B's day on the account and pulls it here", async () => {
    await signInDevice(empty());
    // Device B (another browser, same account) saves a Daily day and a solved question.
    S().state = { ...S().state, daily: { startedOn: "2026-11-01", days: { d009: { passed: ["g1"], completedAt: "2026-11-09T10:00:00.000Z" } } }, activeDays: ["2026-11-09"] };
    S().progress.set(5, { question_number: 5, attempts: 2, solved_at: "2026-11-09T10:00:00.000Z", revealed: false });
    // This tab (stale) does unrelated work.
    updateDay("d001", (r) => ({ ...r, attempted: ["g1"] }));
    await settle(150);
    expect(days(S().state)).toEqual(["d001", "d009"]);
    expect(days(getProgress().daily ? { daily: getProgress().daily } : {})).toContain("d009");
  });
});

describe("ARC-002 / DL-002: sign-out never silently erases work that did not reach the account", () => {
  it("offline with unsynced work: sign-out stops, nothing is erased, the learner is told, and the account is not signed out of", async () => {
    await signInDevice(empty());
    S().offline = true;
    recordStudy("d001", study("unsynced", "2026-11-11T11:00:00.000Z", 90));
    await settle();
    let result: { signedOut: boolean } | undefined;
    await act(async () => { result = await auth.signOut(); });
    expect(result).toEqual({ signedOut: false });
    expect(getProgress().daily?.days.d001?.study?.map((s) => s.id)).toEqual(["unsynced"]);
    expect(getNotices().unsyncedSignOut).toBe(true);
    expect(S().signOuts).toBe(0);
  }, 15_000);

  it("the learner can still sign out anyway (never blocked): this browser is cleared only because they chose it", async () => {
    await signInDevice(empty());
    S().offline = true;
    recordStudy("d001", study("unsynced", "2026-11-11T11:00:00.000Z", 90));
    await settle();
    await act(async () => { await auth.signOut(); });
    const backup = JSON.parse(exportProgress()) as Progress; // what "Download backup" saves, taken before clearing
    expect(backup.daily?.days.d001?.study).toHaveLength(1);
    let result: { signedOut: boolean } | undefined;
    await act(async () => { result = await auth.signOut({ force: true }); });
    expect(result).toEqual({ signedOut: true });
    expect(S().signOuts).toBe(1);
    expect(getProgress().daily).toBeUndefined();
    expect(getNotices().unsyncedSignOut).toBe(false);
  }, 15_000);

  it("unsynced work that CAN be pushed is pushed once, then sign-out completes", async () => {
    await signInDevice(empty());
    S().offline = true;
    recordStudy("d001", study("late", "2026-11-11T11:00:00.000Z", 90));
    await settle();
    S().offline = false; // back online before the learner clicks Sign out, but before the retry timer fired
    let result: { signedOut: boolean } | undefined;
    await act(async () => { result = await auth.signOut(); });
    expect(result).toEqual({ signedOut: true });
    expect(days(S().state)).toEqual(["d001"]); // it reached the account before this browser was cleared
    expect(getProgress().daily).toBeUndefined();
  }, 15_000);

  it("with everything already synced, sign-out needs no extra push and clears this browser", async () => {
    await signInDevice({ ...empty(), daily: { days: { d001: { passed: ["g1"] } } } } as Progress);
    await settle(100);
    let result: { signedOut: boolean } | undefined;
    await act(async () => { result = await auth.signOut(); });
    expect(result).toEqual({ signedOut: true });
    expect(getProgress().daily).toBeUndefined();
  });

  it("a failed first sync does not stop sign-in: work done meanwhile is saved once the account answers", async () => {
    S().failReads = true;
    replaceProgress({ ...empty(), daily: { days: { d001: { passed: ["g1"] } } } } as Progress);
    render(<AuthProvider><Probe /></AuthProvider>);
    await settle(100);
    expect(syncQueue.getSnapshot().state).toBe("failed");
    updateDay("d002", (r) => ({ ...r, attempted: ["g1"] })); // the old code had no sink here: this stayed local forever
    S().failReads = false;
    for (let i = 0; i < 40 && syncQueue.getSnapshot().state !== "synced"; i++) await settle(30);
    expect(syncQueue.getSnapshot().state).toBe("synced");
    expect(days(S().state)).toEqual(["d001", "d002"]);
  }, 15_000);
});

describe("DL-013: reset on a signed-in device does not empty the account", () => {
  it("20 completed days on the account, local reset, one more action: the account still has them", async () => {
    const twenty = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`d${String(i + 1).padStart(3, "0")}`, { passed: ["g1"], completedAt: "2026-11-01T10:00:00.000Z" }]));
    await signInDevice({ ...empty(), daily: { startedOn: "2026-11-01", days: twenty } } as Progress);
    expect(days(S().state)).toHaveLength(20);
    resetProgress();
    updateDay("d050", (r) => ({ ...r, attempted: ["g1"] }));
    await settle(150);
    expect(days(S().state).length).toBeGreaterThanOrEqual(20);
  });
});

describe("DL-014: import merges by default", () => {
  it("importing an older backup keeps newer local work", () => {
    replaceProgress({ ...empty(), questions: { "7": { attempts: 3, solvedAt: "2026-11-10T10:00:00.000Z", practiced: true } }, activeDays: ["2026-11-10"] });
    const oldBackup = JSON.stringify({ ...empty(), questions: { "5": { attempts: 1, solvedAt: "2026-10-01T10:00:00.000Z", practiced: true } }, activeDays: ["2026-10-01"] });
    importProgress(oldBackup);
    const p = getProgress();
    expect(Object.keys(p.questions).sort()).toEqual(["5", "7"]);
    expect(p.activeDays).toEqual(["2026-10-01", "2026-11-10"]);
  });

  it("a malformed file is rejected whole and nothing changes", () => {
    replaceProgress({ ...empty(), activeDays: ["2026-11-10"] });
    const before = JSON.stringify(getProgress());
    importProgress(JSON.stringify({ version: 1, questions: {}, activeDays: "oops", cards: [] }));
    expect(JSON.stringify(getProgress())).toBe(before);
  });
});
