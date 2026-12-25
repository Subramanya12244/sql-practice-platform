// @vitest-environment node
// Editor history (lib/snapshots): debounced automatic snapshots, retention, the cross-document budget with LRU eviction, the safety
// snapshot before a destructive change, per-document isolation, the line diff, and the storage key registration (lib/localData.ts).
import { afterEach, describe, expect, it, vi } from "vitest";
import { SnapshotRecorder, SnapshotStore, docStorageKey, isDestructive, removedChars, type DocRef } from "../site/lib/snapshots/store";
import { diffLines, diffSummary, foldContext } from "../site/lib/snapshots/diff";
import { kindOf } from "../site/lib/localData";

/** In-memory Storage with an optional quota (in characters of key + value). */
function memoryStorage(quota = Number.POSITIVE_INFINITY) {
  const m = new Map<string, string>();
  const used = () => [...m].reduce((n, [k, v]) => n + k.length + v.length, 0);
  return {
    map: m,
    get length() { return m.size; },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      const before = m.get(k);
      m.set(k, v);
      if (used() > quota) { if (before === undefined) m.delete(k); else m.set(k, before); throw new DOMException("full", "QuotaExceededError"); }
    },
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  };
}

const A: DocRef = { docKey: "q-12", language: "sql" };
const B: DocRef = { docKey: "q-13", language: "sql" };

function setup(opts: { quota?: number; limits?: { auto?: number; named?: number; budget?: number } } = {}) {
  const storage = memoryStorage(opts.quota);
  let t = 1_000_000;
  const store = new SnapshotStore({ storage: () => storage, now: () => (t += 1000), limits: opts.limits });
  return { storage, store };
}

afterEach(() => { vi.useRealTimers(); });

describe("SnapshotRecorder: debounce", () => {
  it("records one automatic snapshot after 4 s idle, and nothing for an unchanged text", () => {
    vi.useFakeTimers();
    const { store } = setup();
    const r = new SnapshotRecorder(store, A);
    r.observe("SELECT 1");            // baseline: not recorded
    vi.advanceTimersByTime(10_000);
    expect(store.list(A)).toHaveLength(0);
    r.observe("SELECT 12");
    vi.advanceTimersByTime(3_000);
    r.observe("SELECT 123");          // typing restarts the 4 s wait
    vi.advanceTimersByTime(3_999);
    expect(store.list(A)).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(store.list(A).map((s) => [s.kind, s.text])).toEqual([["auto", "SELECT 123"]]);
    // Back to the same text as the latest snapshot: no new snapshot.
    r.observe("SELECT 1234");
    r.observe("SELECT 123");
    vi.advanceTimersByTime(4_000);
    expect(store.list(A)).toHaveLength(1);
    // A one-character change is enough.
    r.observe("SELECT 124");
    vi.advanceTimersByTime(4_000);
    expect(store.list(A).map((s) => s.text)).toEqual(["SELECT 124", "SELECT 123"]);
  });

  it("dispose records the pending text; whitespace-only text is never recorded automatically", () => {
    vi.useFakeTimers();
    const { store } = setup();
    const r = new SnapshotRecorder(store, A);
    r.observe("");
    r.observe("   ");
    vi.advanceTimersByTime(5_000);
    expect(store.list(A)).toHaveLength(0);
    r.observe("SELECT name FROM t");
    r.dispose();
    expect(store.list(A).map((s) => s.text)).toEqual(["SELECT name FROM t"]);
    vi.advanceTimersByTime(5_000);
    expect(store.list(A)).toHaveLength(1);
  });
});

describe("safety snapshot before a destructive change", () => {
  it("removedChars and isDestructive measure what is gone, not the length difference", () => {
    expect(removedChars("SELECT * FROM orders", "SELECT * FROM orders WHERE x")).toBe(0);
    expect(removedChars("abcdef", "abXYef")).toBe(2);
    expect(isDestructive("SELECT * FROM orders WHERE id = 1", "")).toBe(true);
    expect(isDestructive("SELECT * FROM orders WHERE id = 1", "x".repeat(40))).toBe(true); // select-all + retype
    expect(isDestructive("SELECT * FROM orders WHERE id = 1", "SELECT * FROM orders")).toBe(false);
    expect(isDestructive("SEL", "")).toBe(false); // below MIN_PROTECTED
  });

  it("select-all + delete records the previous text at once, before the debounce fires", () => {
    vi.useFakeTimers();
    const { store } = setup();
    const r = new SnapshotRecorder(store, A);
    const work = "SELECT c.name, count(*)\nFROM customers c\nGROUP BY c.name";
    r.observe(work);
    r.observe("");
    const list = store.list(A);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ kind: "safety", text: work, reason: "Before a large deletion" });
  });

  it("a reset to short starter code mid-typing keeps the unsaved work", () => {
    vi.useFakeTimers();
    const { store } = setup();
    const r = new SnapshotRecorder(store, A);
    r.observe("-- write here");
    r.observe("SELECT o.id, o.total FROM orders o WHERE o.total > 100");
    vi.advanceTimersByTime(1_000); // not idle long enough for an automatic snapshot
    r.observe("-- write here");
    expect(store.list(A)[0]).toMatchObject({ kind: "safety", text: "SELECT o.id, o.total FROM orders o WHERE o.total > 100" });
  });
});

describe("SnapshotStore: retention, budget, isolation", () => {
  it("keeps at most 40 automatic (oldest dropped first) and refuses a 21st named checkpoint", () => {
    const { store } = setup();
    for (let i = 0; i < 45; i++) store.add(A, `text ${i}`, i % 5 === 0 ? "safety" : "auto");
    const autos = store.list(A);
    expect(autos).toHaveLength(40);
    expect(autos[0].text).toBe("text 44");
    expect(autos.at(-1)!.text).toBe("text 5");
    for (let i = 0; i < 20; i++) expect(store.add(A, `named ${i}`, "named", { name: `cp ${i}` }).ok).toBe(true);
    expect(store.add(A, "one more", "named", { name: "x" })).toEqual({ ok: false, reason: "limit" });
    // More automatic snapshots never push named checkpoints out.
    for (let i = 0; i < 10; i++) store.add(A, `later ${i}`, "auto");
    const all = store.list(A);
    expect(all.filter((s) => s.kind === "named")).toHaveLength(20);
    expect(all.filter((s) => s.kind !== "named")).toHaveLength(40);
  });

  it("names are trimmed and bounded; an empty name becomes Checkpoint; identical named texts are both kept", () => {
    const { store } = setup();
    store.add(A, "SELECT 1", "named", { name: "  join works  " });
    store.add(A, "SELECT 1", "named", { name: "" });
    store.add(A, "SELECT 1", "named", { name: "y".repeat(200) });
    expect(store.list(A).map((s) => s.name!.length)).toEqual([80, 10, 10]);
    expect(store.list(A).map((s) => s.name)).toContain("join works");
    expect(store.list(A).map((s) => s.name)).toContain("Checkpoint");
  });

  it("documents are isolated by docKey and by language", () => {
    const { store, storage } = setup();
    store.add(A, "SELECT 1", "auto");
    store.add(B, "SELECT 2", "auto");
    store.add({ docKey: "q-12", language: "python" }, "print(1)", "auto");
    expect(store.list(A).map((s) => s.text)).toEqual(["SELECT 1"]);
    expect(store.list(B).map((s) => s.text)).toEqual(["SELECT 2"]);
    expect(store.list({ docKey: "q-12", language: "python" }).map((s) => s.text)).toEqual(["print(1)"]);
    expect([...storage.map.keys()].sort()).toEqual(["sqlp.snapshots.python.q-12", "sqlp.snapshots.sql.q-12", "sqlp.snapshots.sql.q-13"]);
    expect(docStorageKey({ docKey: "py/two sum:main.py", language: "python" })).toBe("sqlp.snapshots.python.py%2Ftwo%20sum%3Amain.py");
    store.remove(A, store.list(A)[0].id);
    expect(store.list(A)).toEqual([]);
    expect(storage.map.has("sqlp.snapshots.sql.q-12")).toBe(false);
    expect(store.list(B)).toHaveLength(1);
  });

  it("stays under the budget by dropping the least recently written documents first", () => {
    const { store, storage } = setup({ limits: { budget: 3_000 } });
    const big = (c: string) => c.repeat(600);
    store.add({ docKey: "d1", language: "sql" }, big("a"), "auto");
    store.add({ docKey: "d2", language: "sql" }, big("b"), "auto");
    store.add({ docKey: "d3", language: "sql" }, big("c"), "auto");
    store.add({ docKey: "d1", language: "sql" }, big("d"), "auto"); // d1 is now the most recently written
    expect(store.totalSize()).toBeLessThanOrEqual(3_000);
    store.add({ docKey: "d4", language: "sql" }, big("e"), "auto");
    expect(store.totalSize()).toBeLessThanOrEqual(3_000);
    const keys = [...storage.map.keys()];
    expect(keys).toContain("sqlp.snapshots.sql.d4");
    expect(keys).toContain("sqlp.snapshots.sql.d1");
    expect(keys).not.toContain("sqlp.snapshots.sql.d2"); // least recently written: gone first
  });

  it("a single document over budget sheds its oldest automatic snapshots, keeping named ones and the newest", () => {
    const { store } = setup({ limits: { budget: 2_500 } });
    store.add(A, "n".repeat(400), "named", { name: "keep me" });
    for (let i = 0; i < 6; i++) store.add(A, `${i}`.repeat(400), "auto");
    const list = store.list(A);
    expect(store.totalSize()).toBeLessThanOrEqual(2_500);
    expect(list[0].text).toBe("5".repeat(400));
    expect(list.some((s) => s.kind === "named")).toBe(true);
    expect(list.some((s) => s.text === "0".repeat(400))).toBe(false);
  });

  it("a quota error frees space and retries; blocked storage reports `storage`", () => {
    const storage = memoryStorage(1_500);
    let t = 0;
    const store = new SnapshotStore({ storage: () => storage, now: () => (t += 10) });
    storage.setItem("sqlp.snapshots.sql.old", JSON.stringify({ v: 1, docKey: "old", language: "sql", used: 1, items: [{ id: "x", at: 1, kind: "auto", text: "o".repeat(1000) }] }));
    const r = store.add(A, "SELECT ".repeat(60), "auto");
    expect(r.ok).toBe(true);
    expect(storage.map.has("sqlp.snapshots.sql.old")).toBe(false);
    const blocked = new SnapshotStore({ storage: () => null });
    expect(blocked.available()).toBe(false);
    expect(blocked.add(A, "x", "auto")).toEqual({ ok: false, reason: "storage" });
    expect(blocked.list(A)).toEqual([]);
  });

  it("ignores unreadable records and notifies subscribers on change", () => {
    const { store, storage } = setup();
    storage.setItem(docStorageKey(A), "{not json");
    expect(store.list(A)).toEqual([]);
    const fn = vi.fn();
    const off = store.subscribe(fn);
    store.add(A, "SELECT 1", "auto");
    store.add(A, "SELECT 1", "auto"); // same text: skipped, no notification
    expect(fn).toHaveBeenCalledTimes(1);
    off();
    store.add(A, "SELECT 2", "auto");
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("diffLines", () => {
  it("finds added and removed lines with line numbers and a summary", () => {
    const d = diffLines("SELECT a\nFROM t\nWHERE x = 1", "SELECT a, b\nFROM t\nWHERE x = 1\nORDER BY a");
    expect(d.lines.map((l) => `${l.kind}:${l.text}`)).toEqual(["del:SELECT a", "add:SELECT a, b", "same:FROM t", "same:WHERE x = 1", "add:ORDER BY a"]);
    expect(d.lines[2]).toMatchObject({ oldNo: 2, newNo: 2 });
    expect(d.lines[4]).toMatchObject({ newNo: 4 });
    expect([d.added, d.removed]).toEqual([2, 1]);
    expect(diffSummary(d)).toBe("+2 −1");
  });

  it("identical texts, empty sides and a minimal middle alignment", () => {
    expect(diffSummary(diffLines("a\nb", "a\nb"))).toBe("No changes");
    expect(diffLines("", "x\ny")).toMatchObject({ added: 2, removed: 0 });
    expect(diffLines("x\ny", "")).toMatchObject({ added: 0, removed: 2 });
    const d = diffLines("a\nb\nc\nd\ne", "a\nc\nd\nX\ne");
    expect(d.lines.map((l) => l.kind)).toEqual(["same", "del", "same", "same", "add", "same"]);
    expect(diffSummary(diffLines("a\r\nb", "a\nb"))).toBe("Whitespace or line endings only");
  });

  it("is correct on random edits: replaying the diff rebuilds both texts", () => {
    let seed = 7;
    const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
    for (let round = 0; round < 50; round++) {
      const a = Array.from({ length: rnd(30) }, () => `l${rnd(8)}`);
      const b = [...a];
      for (let k = 0; k < 6; k++) { const op = rnd(3); const i = rnd(b.length + 1); if (op === 0) b.splice(i, 0, `n${rnd(8)}`); else if (op === 1 && b.length) b.splice(Math.min(i, b.length - 1), 1); else if (b.length) b[Math.min(i, b.length - 1)] = `m${rnd(8)}`; }
      const d = diffLines(a.join("\n"), b.join("\n"));
      expect(d.lines.filter((l) => l.kind !== "add").map((l) => l.text)).toEqual(a.join("\n") === "" ? [] : a);
      expect(d.lines.filter((l) => l.kind !== "del").map((l) => l.text)).toEqual(b.join("\n") === "" ? [] : b);
    }
  });

  it("folds long unchanged runs around changes", () => {
    const old = Array.from({ length: 20 }, (_, i) => `line ${i}`).join("\n");
    const rows = foldContext(diffLines(old, old.replace("line 10", "LINE 10")).lines, 2);
    expect(rows.map((r) => r.kind)).toEqual(["fold", "same", "same", "del", "add", "same", "same", "fold"]);
    expect(rows[0]).toEqual({ kind: "fold", count: 8 });
  });
});

describe("storage key registration", () => {
  it("snapshot keys are learner data (cleared by the sign-out option, never synced)", () => {
    expect(kindOf("sqlp.snapshots.sql.q-12")).toBe("learner");
    expect(kindOf(docStorageKey({ docKey: "two-sum:main.py", language: "python" }))).toBe("learner");
  });
});
