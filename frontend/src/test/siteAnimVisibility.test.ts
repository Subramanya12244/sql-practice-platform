// Visibility pause helpers: active only while in view, tab visible and no heavy work; dispose removes everything.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { observeActive } from "../site/lib/anim/visibility";
import { isHeavyWorkBusy, markHeavyWork, resetHeavyWork } from "../site/lib/anim/heavyWork";

class FakeIO {
  static instances: FakeIO[] = [];
  disconnected = false;
  constructor(public cb: (e: { isIntersecting: boolean }[]) => void, public opts?: IntersectionObserverInit) { FakeIO.instances.push(this); }
  observe() {}
  disconnect() { this.disconnected = true; }
  fire(isIntersecting: boolean) { this.cb([{ isIntersecting }]); }
}
const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event("visibilitychange"));
};

beforeEach(() => { FakeIO.instances = []; vi.stubGlobal("IntersectionObserver", FakeIO); resetHeavyWork(); setHidden(false); });
afterEach(() => { vi.unstubAllGlobals(); setHidden(false); });

describe("observeActive", () => {
  it("is active only while in view, tab visible and no heavy work; reports changes only", () => {
    const cb = vi.fn();
    const dispose = observeActive(document.createElement("div"), cb);
    const io = FakeIO.instances[0];
    expect(cb.mock.calls).toEqual([[false]]);
    io.fire(true);
    expect(cb).toHaveBeenLastCalledWith(true);
    io.fire(true);
    expect(cb).toHaveBeenCalledTimes(2);
    setHidden(true);
    expect(cb).toHaveBeenLastCalledWith(false);
    setHidden(false);
    expect(cb).toHaveBeenLastCalledWith(true);
    markHeavyWork("sql", true);
    expect(isHeavyWorkBusy()).toBe(true);
    expect(cb).toHaveBeenLastCalledWith(false);
    markHeavyWork("sql", false);
    expect(cb).toHaveBeenLastCalledWith(true);
    io.fire(false);
    expect(cb).toHaveBeenLastCalledWith(false);
    dispose();
  });

  it("two overlapping heavy runs keep it paused until both finish", () => {
    const cb = vi.fn();
    observeActive(document.createElement("div"), cb);
    FakeIO.instances[0].fire(true);
    markHeavyWork("sql", true);
    markHeavyWork("py", true);
    markHeavyWork("sql", false);
    expect(cb).toHaveBeenLastCalledWith(false);
    markHeavyWork("py", false);
    expect(cb).toHaveBeenLastCalledWith(true);
  });

  it("pauseOnHeavyWork:false ignores heavy work", () => {
    const cb = vi.fn();
    observeActive(document.createElement("div"), cb, { pauseOnHeavyWork: false });
    FakeIO.instances[0].fire(true);
    markHeavyWork("sql", true);
    expect(cb).toHaveBeenLastCalledWith(true);
  });

  it("dispose disconnects the observer and stops listening to visibility and heavy work", () => {
    const cb = vi.fn();
    const dispose = observeActive(document.createElement("div"), cb);
    FakeIO.instances[0].fire(true);
    dispose();
    expect(FakeIO.instances[0].disconnected).toBe(true);
    const n = cb.mock.calls.length;
    setHidden(true);
    markHeavyWork("x", true);
    expect(cb).toHaveBeenCalledTimes(n);
  });

  it("without IntersectionObserver the element counts as in view (never stuck inactive)", () => {
    vi.unstubAllGlobals();
    // @ts-expect-error simulate an engine without IntersectionObserver
    delete globalThis.IntersectionObserver;
    const cb = vi.fn();
    observeActive(document.createElement("div"), cb);
    expect(cb.mock.calls).toEqual([[true]]);
  });
});
