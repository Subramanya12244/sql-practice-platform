// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHUNK_RELOAD_DELAY_MS, CHUNK_RELOAD_KEY, CHUNK_RELOAD_WINDOW_MS, installChunkRecovery, mayReload, noteRouteFailure } from "../site/lib/chunkRecovery";

/** A page left open across a deploy requests a removed chunk: reload once, never in a loop. */
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };
/** The failure alone, without the wait before the reload. */
const failNow = (payload?: unknown) => { const e = Object.assign(new Event("vite:preloadError", { cancelable: true }), { payload }); window.dispatchEvent(e); return e; };
const wait = () => vi.advanceTimersByTime(CHUNK_RELOAD_DELAY_MS);
const fire = (payload?: unknown) => { const e = failNow(payload); wait(); return e; };
let off: (() => void) | undefined;
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { off?.(); off = undefined; vi.useRealTimers(); });

describe("chunk-load recovery", () => {
  it("reloads once when a lazy chunk fails to load, and leaves the real import error in place", () => {
    const reload = vi.fn(); const storage = mem();
    off = installChunkRecovery(window, { reload, storage, now: () => 1_000_000 });
    const e = fire();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(e.defaultPrevented, "a prevented import would resolve to undefined").toBe(false);
    expect(storage.m.get(CHUNK_RELOAD_KEY)).toBe("1000000");
  });

  it("does not loop: a second failure within a minute lets the real error show", () => {
    const reload = vi.fn(); const storage = mem(); let t = 5_000_000;
    off = installChunkRecovery(window, { reload, storage, now: () => t });
    fire();
    t += CHUNK_RELOAD_WINDOW_MS - 1;
    fire();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloads again for a later deploy, once the minute has passed", () => {
    const reload = vi.fn(); const storage = mem(); let t = 9_000_000;
    off = installChunkRecovery(window, { reload, storage, now: () => t });
    fire();
    t += CHUNK_RELOAD_WINDOW_MS + 1;
    fire();
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("with storage that cannot be written it does not reload (it could not guard against a loop)", () => {
    const reload = vi.fn();
    const storage = { getItem: () => null, setItem: () => { throw new Error("blocked"); } };
    off = installChunkRecovery(window, { reload, storage, now: () => 1 });
    const e = fire();
    expect(reload).not.toHaveBeenCalled();
    expect(e.defaultPrevented).toBe(false);
  });

  it("with no storage at all it does not reload (a missing chunk could then loop)", () => {
    const reload = vi.fn();
    off = installChunkRecovery(window, { reload, storage: null, now: () => 1 });
    const e = fire();
    expect(reload).not.toHaveBeenCalled();
    expect(e.defaultPrevented).toBe(false);
  });

  it("mayReload: a stored time in the past minute blocks; garbage or nothing allows", () => {
    expect(mayReload(mem(), 10)).toBe(true);
    expect(mayReload({ getItem: () => "100", setItem() {} }, 100 + CHUNK_RELOAD_WINDOW_MS - 1)).toBe(false);
    expect(mayReload({ getItem: () => "100", setItem() {} }, 100 + CHUNK_RELOAD_WINDOW_MS)).toBe(true);
    expect(mayReload({ getItem: () => "not a number", setItem() {} }, 5)).toBe(true);
    expect(mayReload({ getItem: () => { throw new Error("x"); }, setItem() {} }, 5)).toBe(true);
  });

  it("reports the reload, then giving up, with the import error", () => {
    const report = vi.fn(); const reload = vi.fn();
    off = installChunkRecovery(window, { reload, storage: mem(), now: () => 1_000, report });
    const payload = new Error("Failed to fetch dynamically imported module: /assets/x.js");
    fire(payload); fire(payload);
    expect(report.mock.calls).toEqual([["reloading", payload], ["gave-up", payload]]);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reports giving up when storage is missing or cannot be written", () => {
    for (const storage of [null, { getItem: () => null, setItem: () => { throw new Error("blocked"); } }]) {
      const report = vi.fn(); const reload = vi.fn();
      off = installChunkRecovery(window, { reload, storage, now: () => 1, report });
      fire(); off();
      expect(report.mock.calls.map((c) => c[0])).toEqual(["gave-up"]);
      expect(reload).not.toHaveBeenCalled();
    }
  });

  it("a report that throws does not stop the reload", () => {
    const reload = vi.fn();
    off = installChunkRecovery(window, { reload, storage: mem(), now: () => 1_000, report: () => { throw new Error("log full"); } });
    fire();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("stops listening when removed", () => {
    const reload = vi.fn();
    const stop = installChunkRecovery(window, { reload, storage: mem(), now: () => 1 });
    stop();
    fire();
    expect(reload).not.toHaveBeenCalled();
  });
});

/** Firefox and WebKit abort running imports when a navigation starts; a reload then would cancel that navigation. */
describe("chunk-load recovery while the visitor is leaving", () => {
  const setup = (extra: Partial<Parameters<typeof installChunkRecovery>[1]> = {}, target: Parameters<typeof installChunkRecovery>[0] = window) => {
    const s = { reload: vi.fn(), report: vi.fn(), storage: mem(), t: 1_000_000, path: "/a" };
    off = installChunkRecovery(target, { reload: s.reload, report: s.report, storage: s.storage, now: () => s.t, path: () => s.path, ...extra });
    return { ...s, outcomes: () => s.report.mock.calls.map((c) => c[0]), set: (v: Partial<Pick<typeof s, "t" | "path">>) => Object.assign(s, v) };
  };
  const emit = (type: string, props: object = {}) => window.dispatchEvent(Object.assign(new Event(type), props));

  for (const signal of ["beforeunload", "pagehide"]) {
    it(`does not reload for an import that fails after ${signal}`, () => {
      const s = setup();
      emit(signal);
      fire();
      expect(s.reload).not.toHaveBeenCalled();
      expect(s.outcomes()).toEqual(["abandoned"]);
      expect(s.storage.m.has(CHUNK_RELOAD_KEY), "the one reload is not used up").toBe(false);
    });
  }

  it("does not reload when the navigation starts just after the failure (WebKit, history.back)", () => {
    const s = setup();
    failNow();
    vi.advanceTimersByTime(CHUNK_RELOAD_DELAY_MS - 1);
    emit("beforeunload");
    vi.advanceTimersByTime(10_000);
    expect(s.reload).not.toHaveBeenCalled();
    expect(mayReload(s.storage, s.t), "the next page may still take its reload").toBe(true);
  });

  it("without beforeunload (iOS) the Navigation API says that the document is leaving", () => {
    const navigation = new EventTarget();
    const target = { addEventListener: window.addEventListener.bind(window), removeEventListener: window.removeEventListener.bind(window), navigation };
    const s = setup({}, target as Parameters<typeof installChunkRecovery>[0]);
    const navigate = (props: object) => navigation.dispatchEvent(Object.assign(new Event("navigate"), props));
    navigate({ destination: { sameDocument: true }, downloadRequest: null }); // a client-side route change
    navigate({ destination: { sameDocument: false }, downloadRequest: "file.csv" }); // a download
    fire();
    expect(s.reload, "neither leaves the page").toHaveBeenCalledTimes(1);
    s.set({ t: s.t + CHUNK_RELOAD_WINDOW_MS });
    navigate({ destination: { sameDocument: false }, downloadRequest: null });
    fire();
    expect(s.reload).toHaveBeenCalledTimes(1);
    expect(s.outcomes()).toEqual(["reloading", "abandoned"]);
  });

  it("a navigation that never arrives (download, 204, Stop) does not switch the recovery off for good", () => {
    const s = setup();
    emit("beforeunload");
    s.set({ t: s.t + CHUNK_RELOAD_WINDOW_MS });
    fire();
    expect(s.reload).toHaveBeenCalledTimes(1);
  });

  it("recovers once when the visitor comes back to the page and its imports had been aborted", () => {
    const s = setup();
    emit("beforeunload"); failNow(); failNow(); emit("pagehide");
    emit("pageshow", { persisted: false }); wait();
    expect(s.reload).not.toHaveBeenCalled();
    emit("pageshow", { persisted: true }); wait();
    expect(s.reload).toHaveBeenCalledTimes(1);
    emit("pageshow", { persisted: true }); wait();
    expect(s.reload, "nothing is owed any more").toHaveBeenCalledTimes(1);
  });

  it("coming back to a page with no failure does not reload it", () => {
    const s = setup();
    emit("beforeunload"); emit("pagehide"); emit("pageshow", { persisted: true }); wait();
    expect(s.reload).not.toHaveBeenCalled();
    fire();
    expect(s.reload, "and recovery works again").toHaveBeenCalledTimes(1);
  });

  it("does not reload for the chunk of a client-side route that was left", () => {
    const s = setup(); const error = new Error("chunk of /a");
    failNow(error); noteRouteFailure(error, "/a"); s.set({ path: "/b" }); wait();
    expect(s.reload).not.toHaveBeenCalled();
    expect(s.outcomes()).toEqual(["abandoned"]);
    expect(mayReload(s.storage, s.t)).toBe(true);
  });

  it("reloads for the route on screen, also when it was left and opened again while loading", () => {
    const s = setup(); const error = new Error("chunk of /a");
    failNow(error); noteRouteFailure(error, "/a"); noteRouteFailure(error, "/b"); wait();
    expect(s.reload).toHaveBeenCalledTimes(1);
  });

  it("an abandoned failure does not hide a wanted one that arrives while it waits", () => {
    const s = setup(); const left = new Error("chunk of /a"); const wanted = new Error("chunk of /b");
    s.set({ path: "/b" });
    failNow(left); noteRouteFailure(left, "/a"); failNow(wanted); noteRouteFailure(wanted, "/b"); wait();
    expect(s.reload).toHaveBeenCalledTimes(1);
    expect(s.report.mock.calls).toEqual([["reloading", wanted]]);
  });

  it("many failures at once cost one reload", () => {
    const s = setup();
    for (let i = 0; i < 20; i++) failNow();
    vi.advanceTimersByTime(30_000);
    expect(s.reload).toHaveBeenCalledTimes(1);
    expect(s.outcomes()).toEqual(["reloading"]);
  });

  it("removing it cancels a reload that is waiting", () => {
    const s = setup();
    failNow(); off?.(); vi.advanceTimersByTime(10_000);
    expect(s.reload).not.toHaveBeenCalled();
  });
});
