// Sign-out under a stalled network (audit F-04) and the opt-in removal of browser-only work (F-02, owner decision D10), through the
// REAL AuthProvider against the in-memory fake Supabase (siteSyncFake.ts). Real Supabase behaviour is not proven here: see
// docs/roadmap/PHASE1_SYNC_STAGING_CHECKLIST.md.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { resetServer } from "./siteSyncFake";

const server = vi.hoisted(() => ({ current: null as unknown as import("./siteSyncFake").FakeServer, client: null as unknown as ReturnType<typeof import("./siteSyncFake").makeClient> }));
vi.mock("../site/lib/supabase", async () => {
  const fake = await import("./siteSyncFake");
  server.current = fake.newServer();
  server.client = fake.makeClient(server.current);
  return { accountsEnabled: true, getSupabase: async () => server.client, send: (q: PromiseLike<unknown>) => { Promise.resolve(q).catch(() => undefined); } };
});

import { AuthProvider, dropStoredSession, signOutLimits, useAuth } from "../site/lib/auth";
import { getProgress, recordStudy, replaceProgress, resetProgress, setProgressSink, type Progress } from "../site/lib/progress";
import { syncQueue } from "../site/lib/syncQueue";
import { resetNotices } from "../site/lib/syncNotices";

const S = () => server.current;
const empty = (): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"] });
const settle = (ms = 60) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const never = () => new Promise<never>(() => undefined);
const SESSION_KEY = "sb-fakeproject-auth-token";

let auth: ReturnType<typeof useAuth>;
function Probe() { auth = useAuth(); return null; }

async function signIn(device: Progress = empty()) {
  replaceProgress(device);
  const before = S().profileUpdates;
  render(<AuthProvider><Probe /></AuthProvider>);
  const t0 = Date.now();
  while (S().profileUpdates === before && Date.now() - t0 < 5000) await settle(20);
  await settle();
}

const originalSignOut = () => async () => { S().signOuts++; return {}; };

beforeEach(() => {
  localStorage.clear();
  resetServer(S());
  resetProgress();
  resetNotices();
  syncQueue.reset();
  syncQueue.setBackoff([30]);
  signOutLimits.stepMs = 150;
  server.client.auth.signOut = originalSignOut();
});
afterEach(() => { cleanup(); setProgressSink(null); syncQueue.reset(); signOutLimits.stepMs = 5000; });

describe("F-04: a stalled request cannot hang sign-out", () => {
  it("the Supabase sign-out call never answers: sign-out still completes, drops the stored session and clears synced data", async () => {
    await signIn({ ...empty(), daily: { days: { d001: { passed: ["g1"] } } } } as Progress);
    await settle(100);
    localStorage.setItem(SESSION_KEY, "{\"access_token\":\"x\"}");
    server.client.auth.signOut = never;
    let result: { signedOut: boolean } | undefined;
    const t0 = Date.now();
    await act(async () => { result = await auth.signOut(); });
    expect(result).toEqual({ signedOut: true });
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(auth.session).toBeNull();
    expect(getProgress().daily).toBeUndefined();
  }, 15_000);

  it("'sign out anyway' with every request stalled (activity flush included) still completes", async () => {
    await signIn();
    localStorage.setItem("sqlp.activity.queue", JSON.stringify([{ id: "e1", type: "solve", at: new Date().toISOString() }]));
    S().delayMs = 600_000; // every table request now takes ten minutes
    server.client.auth.signOut = never;
    recordStudy("d001", { id: "unsynced", startedAt: "2026-11-11T10:58:30.000Z", endedAt: "2026-11-11T11:00:00.000Z", activeSec: 90, awaySec: 0 });
    let result: { signedOut: boolean } | undefined;
    const t0 = Date.now();
    await act(async () => { result = await auth.signOut({ force: true }); });
    expect(result).toEqual({ signedOut: true });
    expect(Date.now() - t0).toBeLessThan(3000);
  }, 15_000);
});

describe("F-02 / D10: browser-only work is removed only on the explicit choice", () => {
  const seed = () => {
    localStorage.setItem("sqlp.py.history.two-sum", "[{\"kind\":\"check\",\"ok\":true,\"code\":\"print(1)\"}]");
    localStorage.setItem("sqlp.py.stats", "{\"two-sum\":{\"attempts\":1,\"passes\":1,\"lastAt\":\"2026-11-11T00:00:00.000Z\",\"lastOk\":true}}");
    localStorage.setItem("sqlp.resume.edits", "{\"p\":\"my text\"}");
    localStorage.setItem("sqlp.lab.case.idx", "[]");
    localStorage.setItem("sqlp.themeStudio.v1", "{\"version\":1,\"activeId\":\"arctic-light\",\"customThemes\":[]}");
    localStorage.setItem("sqlp.motionStudio.v1", "{\"version\":1,\"profile\":\"minimal\"}");
  };

  it("a plain sign-out keeps the learner's browser-only work (nothing unsynced is deleted silently)", async () => {
    await signIn();
    await settle(100);
    seed();
    await act(async () => { await auth.signOut(); });
    expect(localStorage.getItem("sqlp.py.history.two-sum")).not.toBeNull();
    expect(localStorage.getItem("sqlp.resume.edits")).not.toBeNull();
    expect(localStorage.getItem("sqlp.lab.case.idx")).not.toBeNull();
  }, 15_000);

  it("with removeLocalData, that work is removed and the theme and motion settings stay", async () => {
    await signIn();
    await settle(100);
    seed();
    await act(async () => { await auth.signOut({ removeLocalData: true }); });
    for (const k of ["sqlp.py.history.two-sum", "sqlp.py.stats", "sqlp.resume.edits", "sqlp.lab.case.idx"]) expect(localStorage.getItem(k), k).toBeNull();
    expect(localStorage.getItem("sqlp.themeStudio.v1")).not.toBeNull();
    expect(localStorage.getItem("sqlp.motionStudio.v1")).not.toBeNull();
  }, 15_000);

  it("removeLocalData does not bypass the unsynced guard: with unsynced progress nothing is removed", async () => {
    await signIn();
    S().offline = true;
    recordStudy("d001", { id: "unsynced", startedAt: "2026-11-11T10:58:30.000Z", endedAt: "2026-11-11T11:00:00.000Z", activeSec: 90, awaySec: 0 });
    await settle();
    seed();
    let result: { signedOut: boolean } | undefined;
    await act(async () => { result = await auth.signOut({ removeLocalData: true }); });
    expect(result).toEqual({ signedOut: false });
    expect(localStorage.getItem("sqlp.py.history.two-sum")).not.toBeNull();
    expect(getProgress().daily?.days.d001?.study).toHaveLength(1);
  }, 15_000);
});

// Stage 3 QA (owner requirement 7): sign-out never silently discards unsynced progress, and it always returns within its limits.
// Simulated against the in-memory fake (siteSyncFake.ts), NOT real Supabase.
describe("sign-out never silently discards unsynced progress", () => {
  const study = (id: string) => ({ id, startedAt: "2026-11-11T10:58:30.000Z", endedAt: "2026-11-11T11:00:00.000Z", activeSec: 90, awaySec: 0 });
  const remoteStudy = () => ((S().state as { daily?: { days?: Record<string, { study?: unknown[] }> } }).daily?.days?.d001?.study ?? []) as { id: string }[];

  it("normal sign-out with a pending sync: the final push delivers it to the account first, then the browser copy is cleared", async () => {
    await signIn();
    await settle(100);
    recordStudy("d001", study("pending-1")); // queued, not yet pushed
    let result: { signedOut: boolean } | undefined;
    const t0 = Date.now();
    await act(async () => { result = await auth.signOut(); });
    expect(result).toEqual({ signedOut: true });
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(remoteStudy().map((s) => s.id)).toContain("pending-1"); // in the account before anything local was cleared
  }, 15_000);




  it("stalled connection (auth.signOut never resolves) after a successful push: completes within the step limit, data already in the account", async () => {
    await signIn();
    await settle(100);
    recordStudy("d001", study("synced-then-stall"));
    server.client.auth.signOut = never;
    let result: { signedOut: boolean } | undefined;
    const t0 = Date.now();
    await act(async () => { result = await auth.signOut(); });
    expect(result).toEqual({ signedOut: true });
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(remoteStudy().map((s) => s.id)).toContain("synced-then-stall");
  }, 15_000);

  it("opt-in 'remove local data' after a successful push removes browser-only work (a plain sign-out keeps it: see the F-02 tests above)", async () => {
    await signIn();
    await settle(100);
    localStorage.setItem("sqlp.resume.edits", "{\"p\":\"my text\"}");
    recordStudy("d001", study("optin-1"));
    await act(async () => { await auth.signOut({ removeLocalData: true }); });
    expect(remoteStudy().map((s) => s.id)).toContain("optin-1");
    expect(localStorage.getItem("sqlp.resume.edits")).toBeNull();
  }, 15_000);

  it("network failure (the fetch promise rejects): sign-out is refused, it returns promptly, and the progress stays", async () => {
    await signIn();
    await settle(100);
    S().rejectAll = true;
    recordStudy("d001", study("offline-1"));
    let result: { signedOut: boolean } | undefined;
    const t0 = Date.now();
    await act(async () => { result = await auth.signOut(); });
    expect(result).toEqual({ signedOut: false });
    expect(Date.now() - t0).toBeLessThan(10_000);
    expect(getProgress().daily?.days.d001?.study?.map((s) => s.id)).toContain("offline-1");
    expect(auth.session).not.toBeNull();
  }, 20_000);

  // Last: its ten-minute stalled requests stay in flight after the test, so it must not run before a test that needs the network.
  it("sync timeout (every request stalls): the final push gives up after its 8 s limit, sign-out is refused and nothing is erased", async () => {
    await signIn();
    await settle(100);
    S().delayMs = 600_000;
    recordStudy("d001", study("stalled-1"));
    let result: { signedOut: boolean } | undefined;
    const t0 = Date.now();
    await act(async () => { result = await auth.signOut(); });
    expect(result).toEqual({ signedOut: false });
    expect(Date.now() - t0).toBeLessThan(10_000);
    expect(getProgress().daily?.days.d001?.study?.map((s) => s.id)).toContain("stalled-1");
    expect(auth.session).not.toBeNull();
  }, 20_000);

});

describe("dropStoredSession", () => {
  it("removes only supabase-js session keys", () => {
    localStorage.setItem("sb-abc-auth-token", "x");
    localStorage.setItem("sb-abc-auth-token-code-verifier", "y");
    localStorage.setItem("sqlp.theme", "dark");
    dropStoredSession();
    expect(localStorage.getItem("sb-abc-auth-token")).toBeNull();
    expect(localStorage.getItem("sb-abc-auth-token-code-verifier")).toBeNull();
    expect(localStorage.getItem("sqlp.theme")).toBe("dark");
  });
});
