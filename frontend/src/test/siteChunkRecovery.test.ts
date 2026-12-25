// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { CHUNK_RELOAD_KEY, CHUNK_RELOAD_WINDOW_MS, installChunkRecovery, mayReload } from "../site/lib/chunkRecovery";

/** A page left open across a deploy requests a removed chunk: reload once, never in a loop. */
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };
const fire = () => { const e = new Event("vite:preloadError", { cancelable: true }); window.dispatchEvent(e); return e; };
let off: (() => void) | undefined;
afterEach(() => { off?.(); off = undefined; });

describe("chunk-load recovery", () => {
  it("reloads once when a lazy chunk fails to load, and stops the import error from being thrown", () => {
    const reload = vi.fn(); const storage = mem();
    off = installChunkRecovery(window, { reload, storage, now: () => 1_000_000 });
    const e = fire();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(e.defaultPrevented).toBe(true);
    expect(storage.m.get(CHUNK_RELOAD_KEY)).toBe("1000000");
  });

  it("does not loop: a second failure within a minute lets the real error show", () => {
    const reload = vi.fn(); const storage = mem(); let t = 5_000_000;
    off = installChunkRecovery(window, { reload, storage, now: () => t });
    fire();
    t += CHUNK_RELOAD_WINDOW_MS - 1;
    const second = fire();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(second.defaultPrevented).toBe(false);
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
    const fail = () => window.dispatchEvent(Object.assign(new Event("vite:preloadError", { cancelable: true }), { payload }));
    fail(); fail();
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
    expect(fire().defaultPrevented).toBe(true);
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
