// Python practice counters travel with the synced progress record (audit F-03): no new table or migration, an additive `pyStats`
// field in profiles.state, merged so that nothing is lost (higher counts, earliest first solve, latest check).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mergePyStats, sanitizePyStats, type PyStats } from "../site/lib/pyStats";
import { mergeProgress, progressToState } from "../site/lib/account";
import type { Progress } from "../site/lib/progress";

const base = (): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: [] });
const A: PyStats = { "two-sum": { attempts: 3, passes: 1, firstSolvedAt: "2026-11-01T10:00:00.000Z", lastAt: "2026-11-02T10:00:00.000Z", lastOk: true } };
const B: PyStats = {
  "two-sum": { attempts: 5, passes: 1, lastAt: "2026-11-03T10:00:00.000Z", lastOk: false },
  "fizz": { attempts: 1, passes: 1, firstSolvedAt: "2026-11-04T10:00:00.000Z", lastAt: "2026-11-04T10:00:00.000Z", lastOk: true },
};

describe("mergePyStats", () => {
  it("keeps the higher counts, the earliest first solve and the latest check", () => {
    expect(mergePyStats(A, B)).toEqual({
      fizz: B.fizz,
      "two-sum": { attempts: 5, passes: 1, firstSolvedAt: "2026-11-01T10:00:00.000Z", lastAt: "2026-11-03T10:00:00.000Z", lastOk: false },
    });
  });
  it("is commutative, idempotent and associative", () => {
    const C: PyStats = { fizz: { attempts: 4, passes: 2, lastAt: "2026-11-05T10:00:00.000Z", lastOk: true } };
    expect(mergePyStats(A, B)).toEqual(mergePyStats(B, A));
    const ab = mergePyStats(A, B);
    expect(mergePyStats(ab, ab)).toEqual(ab);
    expect(mergePyStats(mergePyStats(A, B), C)).toEqual(mergePyStats(A, mergePyStats(B, C)));
  });
  it("drops malformed account data instead of failing", () => {
    expect(sanitizePyStats({ x: { attempts: "3", lastAt: 5 }, y: null, z: { attempts: -1, passes: NaN, lastAt: "2026-11-01T00:00:00.000Z" } })).toEqual({ z: { attempts: 0, passes: 0, lastAt: "2026-11-01T00:00:00.000Z", lastOk: false } });
    expect(sanitizePyStats([1, 2])).toBeUndefined();
  });
});

describe("account round trip (profiles.state)", () => {
  it("a second device gets the first device's Python solves; absent on both sides stays absent", () => {
    const deviceA = { ...base(), pyStats: A };
    const state = progressToState(deviceA);
    expect(state.pyStats).toEqual(A);
    const deviceB = mergeProgress({ ...base(), pyStats: B }, [], state, []);
    expect(deviceB.pyStats?.["two-sum"]?.firstSolvedAt).toBe("2026-11-01T10:00:00.000Z");
    expect(deviceB.pyStats?.fizz).toEqual(B.fizz);
    expect("pyStats" in mergeProgress(base(), [], {}, [])).toBe(false);
  });
});

// Stage 3 QA (owner requirement 8): two simulated devices sharing one account blob (the read-merge-write the sync engine does).
describe("two devices, one account: Python solves merge additively", () => {
  it("each device's solves end up on both, nothing is lost, and repeating the sync changes nothing", () => {
    const solve = (slug: string, at: string) => ({ [slug]: { attempts: 1, passes: 1, firstSolvedAt: at, lastAt: at, lastOk: true } });
    let laptop: Progress = { ...base(), pyStats: solve("two-sum", "2026-11-01T10:00:00.000Z") };
    let phone: Progress = { ...base(), pyStats: solve("fizz", "2026-11-02T10:00:00.000Z") };
    let account: ReturnType<typeof progressToState> | Record<string, never> = {};
    const sync = (device: Progress) => { const merged = mergeProgress(device, [], account, []); account = progressToState(merged); return merged; };
    laptop = sync(laptop); // laptop pushes two-sum
    phone = sync(phone); // phone pulls two-sum, adds fizz, pushes both
    laptop = sync(laptop); // laptop pulls fizz
    for (const d of [laptop, phone]) expect(Object.keys(d.pyStats ?? {}).sort()).toEqual(["fizz", "two-sum"]);
    expect(laptop.pyStats).toEqual(phone.pyStats);
    // A later attempt on the phone only adds: counts never go down and the first solve date stays.
    phone = { ...phone, pyStats: mergePyStats(phone.pyStats, { "two-sum": { attempts: 2, passes: 1, lastAt: "2026-11-05T10:00:00.000Z", lastOk: false } }) };
    phone = sync(phone);
    laptop = sync(laptop);
    expect(laptop.pyStats?.["two-sum"]).toEqual({ attempts: 2, passes: 1, firstSolvedAt: "2026-11-01T10:00:00.000Z", lastAt: "2026-11-05T10:00:00.000Z", lastOk: false });
    const before = JSON.stringify(account);
    laptop = sync(sync(laptop));
    expect(JSON.stringify(account)).toBe(before); // idempotent
  });
});

describe("one-time merge of this browser's sqlp.py.stats into the record", () => {
  beforeEach(() => { localStorage.clear(); vi.resetModules(); });

  it("an existing record picks up the local counters once, and keeps the rest of the record unchanged", async () => {
    localStorage.setItem("sqlp.public.progress", JSON.stringify({ ...base(), lessons: { "x#0": "2026-11-01T00:00:00.000Z" } }));
    localStorage.setItem("sqlp.py.stats", JSON.stringify(A));
    const { getProgress, PY_STATS_MIGRATION } = await import("../site/lib/progress");
    const p = getProgress();
    expect(p.pyStats).toEqual(A);
    expect(p.lessons).toEqual({ "x#0": "2026-11-01T00:00:00.000Z" });
    expect(p.migrations).toContain(PY_STATS_MIGRATION);
  });

  it("readStats shows counters merged from the account even when this browser has none", async () => {
    localStorage.setItem("sqlp.public.progress", JSON.stringify({ ...base(), pyStats: B, migrations: ["py-stats-into-progress"] }));
    const { readStats } = await import("../site/lib/pyPractice");
    expect(readStats().fizz?.passes).toBe(1);
  });

  it("a reset record does not pull old local counters back into the account copy", async () => {
    localStorage.setItem("sqlp.py.stats", JSON.stringify(A));
    const { resetProgress, getProgress } = await import("../site/lib/progress");
    resetProgress();
    expect(getProgress().pyStats).toBeUndefined();
  });

  it("absorbLocalPyStats adds local counters the record lacks, and only then reports a change", async () => {
    localStorage.setItem("sqlp.public.progress", JSON.stringify({ ...base(), migrations: ["py-stats-into-progress"] }));
    localStorage.setItem("sqlp.py.stats", JSON.stringify(A));
    const { absorbLocalPyStats, getProgress } = await import("../site/lib/progress");
    expect(absorbLocalPyStats()).toBe(true);
    expect(getProgress().pyStats).toEqual(A);
    expect(absorbLocalPyStats()).toBe(false);
  });
});
