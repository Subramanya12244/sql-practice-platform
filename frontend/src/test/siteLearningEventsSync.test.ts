// Phase 5 (agent F): events through the account sync, against the in-memory fake account (siteSyncFake).
// Proves union merge across devices and the stale-old-bundle case. Does not prove real Supabase behaviour.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createProgressSync, type ProgressSync } from "../site/lib/progressSync";
import { createSyncQueue, type SyncQueue } from "../site/lib/syncQueue";
import type { Progress } from "../site/lib/progress";
import type { AttemptEvent } from "../site/lib/learning/events";
import { makeClient, newServer, type FakeServer } from "./siteSyncFake";

const empty = (): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"] });
const NOW = Date.now();
const ev = (id: string, minutesAgo: number, over: Partial<AttemptEvent> = {}): AttemptEvent => ({ id, at: new Date(NOW - minutesAgo * 60_000).toISOString(), ref: "sql:1", t: "attempt", ok: false, ...over });
const ids = (p: { events?: AttemptEvent[] }) => (p.events ?? []).map((e) => e.id).sort();

interface Device { store: Progress; queue: SyncQueue; sync: ProgressSync; edit(fn: (p: Progress) => Progress): void }
function device(server: FakeServer, initial: Progress = empty()): Device {
  const queue = createSyncQueue({ backoff: [15, 30] });
  const d: Device = {
    store: initial, queue, sync: undefined as unknown as ProgressSync,
    edit(fn) { d.store = fn(d.store); d.sync.sink.state(d.store); },
  };
  d.sync = createProgressSync({
    sb: makeClient(server, "u1") as unknown as SupabaseClient, userId: "u1", queue, focusThrottleMs: 0,
    local: { get: () => d.store, replace: (p) => { d.store = p; } },
  });
  return d;
}

let server: FakeServer;
const devices: Device[] = [];
const mk = (initial?: Progress) => { const d = device(server, initial); devices.push(d); return d; };
beforeEach(() => { server = newServer(); });
afterEach(() => { devices.splice(0).forEach((d) => d.sync.stop()); });

describe("events through account sync", () => {
  it("events sync inside profiles.state and arrive on a second device", async () => {
    const a = mk({ ...empty(), events: [ev("a1", 10), ev("a2", 9)] });
    await a.sync.start();
    expect((server.state.events as AttemptEvent[]).map((e) => e.id)).toEqual(["a1", "a2"]);
    const b = mk();
    await b.sync.start();
    expect(ids(b.store)).toEqual(["a1", "a2"]);
  });

  it("two devices adding different events converge on the union; nothing is overwritten", async () => {
    const a = mk(), b = mk();
    await a.sync.start(); await b.sync.start();
    a.edit((p) => ({ ...p, events: [...(p.events ?? []), ev("a1", 5)] }));
    b.edit((p) => ({ ...p, events: [...(p.events ?? []), ev("b1", 4)] }));
    await a.queue.flush(); await b.queue.flush();
    await a.sync.reconcile(); await b.sync.reconcile();
    await a.queue.flush(); await b.queue.flush();
    expect(ids(a.store)).toEqual(["a1", "b1"]);
    expect(ids(b.store)).toEqual(["a1", "b1"]);
    expect((server.state.events as AttemptEvent[]).map((e) => e.id).sort()).toEqual(["a1", "b1"]);
  });

  it("an event replayed from two devices is one event (union by id)", async () => {
    const shared = ev("s1", 3);
    const a = mk({ ...empty(), events: [shared] }), b = mk({ ...empty(), events: [shared] });
    await a.sync.start(); await b.sync.start();
    expect(ids(a.store)).toEqual(["s1"]);
    expect((server.state.events as AttemptEvent[])).toHaveLength(1);
  });

  it("stale old bundle: it pushes a state without `events`, the account loses them, the next push from a current device restores them from its local copy", async () => {
    // A current device has events and has synced.
    const a = mk({ ...empty(), events: [ev("a1", 8), ev("a2", 7)] });
    await a.sync.start();
    expect(server.state.events).toBeDefined();
    // An old cached bundle (no events in its progressToState whitelist) overwrites the blob. We model exactly that push.
    const { events: _dropped, ...withoutEvents } = server.state;
    void _dropped;
    server.state = withoutEvents;
    expect(server.state.events).toBeUndefined();
    // The current device's local copy still has them (an old bundle also keeps unknown keys in localStorage: it spreads the record).
    expect(ids(a.store)).toEqual(["a1", "a2"]);
    // Any later state write from a current device re-adds them.
    a.edit((p) => ({ ...p, events: [...(p.events ?? []), ev("a3", 1)] }));
    await a.queue.flush();
    expect((server.state.events as AttemptEvent[]).map((e) => e.id)).toEqual(["a1", "a2", "a3"]);
    // And a brand-new device signing in afterwards sees all three.
    const c = mk();
    await c.sync.start();
    expect(ids(c.store)).toEqual(["a1", "a2", "a3"]);
  });

  it("a device with no events never gets an empty events key pushed over the account's events", async () => {
    const a = mk({ ...empty(), events: [ev("a1", 8)] });
    await a.sync.start();
    const b = mk(); // fresh, no events
    await b.sync.start();
    b.edit((p) => ({ ...p, dailyGoal: 5 }));
    await b.queue.flush();
    expect((server.state.events as AttemptEvent[]).map((e) => e.id)).toEqual(["a1"]);
  });

  it("malformed events on the account are dropped on pull and never stored locally", async () => {
    server.state = { events: [ev("ok1", 3), { id: 42 }, "junk"] };
    const a = mk();
    await a.sync.start();
    expect(ids(a.store)).toEqual(["ok1"]);
  });
});
