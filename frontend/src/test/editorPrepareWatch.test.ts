import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CheckDiagnostic, PrepareExecutor } from "../site/lib/sqlEditor/sqlCheck";

// The executor module is the only database access: replace it with a fake that reports an unknown column on "prodct_id".
const calls: string[] = [];
let busy = false;
vi.mock("../site/lib/prepareCheck", () => ({
  prepareExecutor: (dataset: string): PrepareExecutor => async (statements) => {
    calls.push(dataset);
    if (busy) return null;
    return statements.map((s) => {
      const at = s.sql.indexOf("prodct_id");
      return at < 0 ? null : { message: 'column "prodct_id" does not exist', position: at + 1 };
    });
  },
}));

const { createPrepareWatch } = await import("../site/lib/editor/prepareWatch");

function host(text: { v: string }, opts: { dataset?: string | null; engine?: { from: number; to: number }[] } = {}) {
  const published: CheckDiagnostic[][] = [];
  return {
    published,
    host: {
      getText: () => text.v,
      dataset: () => (opts.dataset === undefined ? "northwind" : opts.dataset),
      parser: () => ({ ranges: [], active: false }),
      engine: () => opts.engine ?? [],
      hint: () => ({}),
      publish: (list: CheckDiagnostic[]) => published.push(list),
    },
  };
}

beforeEach(() => { vi.useFakeTimers(); calls.length = 0; busy = false; });
afterEach(() => { vi.useRealTimers(); });

const settle = async () => { for (let i = 0; i < 6; i++) { await vi.advanceTimersByTimeAsync(1000); } };

describe("CodeMirror pre-run check watcher (lib/editor/prepareWatch.ts)", () => {
  it("checks 800 ms after an edit, not before, and marks the unknown column", async () => {
    const text = { v: "SELECT prodct_id FROM products" };
    const h = host(text);
    const w = createPrepareWatch(h.host);
    w.changed();
    await vi.advanceTimersByTimeAsync(500);
    expect(calls).toHaveLength(0);
    await settle();
    const last = h.published.at(-1)!;
    expect(last).toHaveLength(1);
    expect(text.v.slice(last[0].from, last[0].to)).toBe("prodct_id");
    w.dispose();
  });

  it("never runs without a page database", async () => {
    const h = host({ v: "SELECT prodct_id FROM products" }, { dataset: null });
    const w = createPrepareWatch(h.host);
    w.changed();
    await settle();
    expect(calls).toHaveLength(0);
    w.dispose();
  });

  it("drops results for text that changed while checking", async () => {
    const text = { v: "SELECT prodct_id FROM products" };
    const h = host(text);
    const w = createPrepareWatch(h.host);
    w.changed();
    await vi.advanceTimersByTimeAsync(800);
    text.v = "SELECT product_id FROM products"; // edited before the result is published
    await settle();
    expect(h.published.every((l) => l.length === 0)).toBe(true);
    w.dispose();
  });

  it("puts nothing where the last run's engine error is", async () => {
    const text = { v: "SELECT prodct_id FROM products" };
    const h = host(text, { engine: [{ from: 7, to: 16 }] });
    const w = createPrepareWatch(h.host);
    w.changed();
    await settle();
    expect(h.published.at(-1) ?? []).toHaveLength(0);
    w.dispose();
  });

  it("a skipped check (busy database) is retried, and dispose clears the marks", async () => {
    const text = { v: "SELECT prodct_id FROM products" };
    const h = host(text);
    const w = createPrepareWatch(h.host);
    busy = true;
    w.changed();
    await settle();
    expect(h.published.at(-1)?.length ?? 0).toBe(0);
    busy = false;
    w.poke();
    await settle();
    expect(h.published.at(-1)).toHaveLength(1);
    w.dispose();
    expect(h.published.at(-1)).toEqual([]);
  });
});
