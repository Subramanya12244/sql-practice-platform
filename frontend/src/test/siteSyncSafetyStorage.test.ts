// DL-011 (unknown or newer Progress.version is never overwritten, the original is kept) and ARC-010 (a failed localStorage
// write is not silent). Each test loads a fresh copy of the progress module so it reads storage from scratch.
import { beforeEach, describe, expect, it, vi } from "vitest";

const KEY = "sqlp.public.progress";
const backups = () => Object.keys(localStorage).filter((k) => k.startsWith(KEY + ".bak."));

beforeEach(() => { localStorage.clear(); vi.resetModules(); });

describe("DL-011: schema version safety", () => {
  it("a newer version is not overwritten by the next write and a backup copy is kept", async () => {
    const future = JSON.stringify({ version: 2, questions: { "1": { attempts: 4, solvedAt: "2026-11-01T00:00:00.000Z" } }, newField: { keep: true } });
    localStorage.setItem(KEY, future);
    const p = await import("../site/lib/progress");
    p.recordVisit("note:x", "X", "/x"); // any write
    p.recordAttempt(9, "select 1", true);
    expect(localStorage.getItem(KEY)).toBe(future);
    expect(backups()).toHaveLength(1);
    expect(localStorage.getItem(backups()[0])).toBe(future);
    const n = await import("../site/lib/syncNotices");
    expect(n.getNotices().newerVersion).toBe(true);
  });

  it("an unreadable blob is kept under a backup key before it is replaced", async () => {
    localStorage.setItem(KEY, "{not json");
    const p = await import("../site/lib/progress");
    p.recordVisit("note:x", "X", "/x");
    expect(backups().map((k) => localStorage.getItem(k))).toEqual(["{not json"]);
    expect(JSON.parse(localStorage.getItem(KEY)!).version).toBe(1);
    expect((await import("../site/lib/syncNotices")).getNotices().unreadable).toBe(true);
  });

  it("a version-1 record with a damaged section is backed up instead of crashing the pages", async () => {
    const damaged = JSON.stringify({ version: 1, questions: [], activeDays: "no" });
    localStorage.setItem(KEY, damaged);
    const p = await import("../site/lib/progress");
    expect(Array.isArray(p.getProgress().activeDays)).toBe(true);
    expect(backups().map((k) => localStorage.getItem(k))).toEqual([damaged]);
  });

  it("a healthy record loads untouched and creates no backup", async () => {
    const ok = JSON.stringify({ version: 1, questions: { "1": { attempts: 1 } }, activeDays: ["2026-11-01"], cards: {}, migrations: ["q98-142-to-q147-191"] });
    localStorage.setItem(KEY, ok);
    const p = await import("../site/lib/progress");
    expect(Object.keys(p.getProgress().questions)).toEqual(["1"]);
    expect(backups()).toHaveLength(0);
    expect((await import("../site/lib/syncNotices")).getNotices()).toMatchObject({ newerVersion: false, unreadable: false });
  });
});

describe("ARC-010: a failed write is visible, once", () => {
  it("raises one notice however many writes fail, and clears it when a write succeeds again", async () => {
    const p = await import("../site/lib/progress");
    const n = await import("../site/lib/syncNotices");
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("full", "QuotaExceededError"); });
    const seen: boolean[] = [];
    n.subscribeNotices(() => seen.push(n.getNotices().storageFailed));
    p.recordVisit("a", "A", "/a");
    p.recordVisit("b", "B", "/b");
    p.recordVisit("c", "C", "/c");
    await Promise.resolve();
    expect(n.getNotices().storageFailed).toBe(true);
    expect(seen).toEqual([true]); // one change, not one per write
    spy.mockRestore();
    p.recordVisit("d", "D", "/d");
    expect(n.getNotices().storageFailed).toBe(false);
  });
});

describe("ARC-010: structural validation of an import", () => {
  it("rejects each kind of damage with a message and applies nothing", async () => {
    const p = await import("../site/lib/progress");
    p.recordVisit("keep", "Keep", "/keep");
    const before = localStorage.getItem(KEY);
    const bad: [string, string][] = [
      ["not json", "this is not json"],
      ["array", "[]"],
      ["no version", JSON.stringify({ questions: {} })],
      ["questions wrong type", JSON.stringify({ version: 1, questions: [] })],
      ["attempts wrong type", JSON.stringify({ version: 1, questions: { "1": { attempts: "3" } } })],
      ["activeDays wrong type", JSON.stringify({ version: 1, questions: {}, activeDays: "x" })],
      ["cards wrong type", JSON.stringify({ version: 1, questions: {}, cards: { "1": { box: "a" } } })],
      ["daily wrong type", JSON.stringify({ version: 1, questions: {}, daily: { days: [] } })],
      ["newer version", JSON.stringify({ version: 2, questions: {} })],
      ["prototype key", '{"version":1,"questions":{"__proto__":{"attempts":1}}}'],
    ];
    for (const [name, json] of bad) {
      const r = p.importProgress(json);
      expect(r.ok, name).toBe(false);
      if (!r.ok) expect(r.error.length, name).toBeGreaterThan(10);
    }
    expect(localStorage.getItem(KEY)).toBe(before);
  });

  it("inspectImport describes a good file without applying it", async () => {
    const p = await import("../site/lib/progress");
    const file = JSON.stringify({ version: 1, questions: { "1": { attempts: 2, solvedAt: "2026-01-01T00:00:00.000Z" }, "2": { attempts: 1 } }, activeDays: ["2026-01-01"], cards: {} });
    const r = p.inspectImport(file);
    expect(r.ok && r.summary).toMatchObject({ solved: 1, attempted: 2, activeDays: 1 });
    expect(Object.keys(p.getProgress().questions)).toEqual([]);
  });
});
