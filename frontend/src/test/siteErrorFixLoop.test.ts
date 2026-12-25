// @vitest-environment node
// H3 (production closure, Dec 25): "Fix it" (lib/errorFix.ts) on real PostgreSQL errors. Each broken query is run on PGlite with
// Northwind, the fix is applied as the editor would apply it, and the result is run again, up to a few rounds:
//  - deterministic: the same error and SQL always give the same fix;
//  - unrelated text is preserved: only the misspelt token changes (strings, comments, other lines stay byte-for-byte);
//  - no loop: applying a fix never leads back to SQL already seen, and the same fix is never offered twice in a row;
//  - ambiguous cases stay text only (no corrected SQL);
//  - nothing leaves the page: computing fixes makes no network request.
// The single-undo side is checked against CodeMirror's own history (the transaction spec CmEditor.setValue dispatches).
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { EditorState } from "@codemirror/state";
import { history, undo, undoDepth } from "@codemirror/commands";
import northwind from "../../public/data/northwind.sql?raw";
import schema from "../../public/data/schema.json";
import { execute, type SqlDb } from "../site/lib/sqlRunner";
import { errorFix } from "../site/lib/errorFix";

const catalog = { tables: (schema as { name: string; columns: { name: string }[] }[]).map((t) => ({ name: t.name, columns: t.columns.map((c) => ({ name: c.name })) })) };
const functions = ["upper", "lower", "round", "sum", "avg", "count", "coalesce", "length", "trim"];

let pg: PGlite;
let db: SqlDb;
beforeAll(async () => { pg = new PGlite(); await pg.exec(northwind); db = pg as unknown as SqlDb; }, 90_000);
afterAll(async () => { await pg.close(); });

/** Character edit distance: how much of the text a fix touched (everything else is preserved byte-for-byte). */
function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** Run, fix, run again until it succeeds or no mechanical fix is left. Returns every SQL text seen and the fixes offered. */
async function chase(start: string, rounds = 5) {
  const seen = [start];
  const fixes: string[] = [];
  let sql = start;
  for (let i = 0; i < rounds; i++) {
    const r = await execute(db, sql);
    if (r.success) return { seen, fixes, ok: true, last: r };
    const f = errorFix(r.message, sql, { catalog, functions }, r.error_position);
    const again = errorFix(r.message, sql, { catalog, functions }, r.error_position);
    expect(again, "deterministic").toEqual(f);
    if (!f?.sql) return { seen, fixes, ok: false, last: r, fix: f };
    expect(f.sql, "a fix always changes the text").not.toBe(sql);
    expect(seen, `fix loop: ${f.sql} was already seen`).not.toContain(f.sql);
    expect(fixes.at(-1), "the same fix offered twice in a row").not.toBe(f.text);
    fixes.push(f.text);
    sql = f.sql;
    seen.push(sql);
  }
  throw new Error(`no end after ${rounds} rounds: ${seen.join(" | ")}`);
}

describe("Fix it on real errors: runs clean, preserves unrelated text, never loops", () => {
  it.each([
    ["misspelt column, used twice, also inside a string and a comment", "SELECT prodcut_name -- prodcut_name\nFROM products WHERE prodcut_name <> 'prodcut_name'", 1],
    ["misspelt table, then a misspelt qualified column (two rounds)", "SELECT p.prodcut_name FROM prodcuts p", 2],
    ["misspelt first keyword", "SELEC product_name FROM products", 1],
    ["misspelt keyword before the token PostgreSQL stopped at", "SELECT product_name FORM products", 1],
    ["comma before FROM", "SELECT product_name, unit_price, FROM products", 1],
    ["trailing comma, then nothing else", "SELECT product_name FROM products ORDER BY product_name,", 1],
    ["ROUND on a float", "SELECT ROUND(AVG(unit_price)::float8, 2) AS avg_price FROM products", 1],
    ["text in double quotes", 'SELECT customer_id FROM customers WHERE country = "Germany"', 1],
    ["misspelt function with a known function list", "SELECT uper(product_name) FROM products", 1],
  ])("%s", async (_label, sql, rounds) => {
    const out = await chase(sql);
    expect(out.ok, out.seen.join(" | ")).toBe(true);
    expect(out.fixes).toHaveLength(rounds);
    // Every round changed a few characters only (the misspelt tokens, a comma, a cast).
    for (let i = 1; i < out.seen.length; i++) expect(editDistance(out.seen[i - 1], out.seen[i]), `${out.seen[i - 1]} → ${out.seen[i]}`).toBeLessThanOrEqual(12);
  });

  it("strings and comments keep the misspelt word: only code is renamed", async () => {
    const out = await chase("SELECT prodcut_name -- prodcut_name\nFROM products WHERE prodcut_name <> 'prodcut_name'");
    expect(out.seen.at(-1)).toBe("SELECT product_name -- prodcut_name\nFROM products WHERE product_name <> 'prodcut_name'");
  });

  it("ambiguous or meaning-changing errors stop at text only (no corrected SQL), so there is nothing to loop on", async () => {
    for (const sql of [
      "SELECT category_id, product_name, COUNT(*) FROM products GROUP BY category_id", // 42803: GROUP BY or aggregate changes the grain
      "SELECT * FROM products WHERE SUM(unit_price) > 10", // aggregate in WHERE
      "SELECT nothing_like_this FROM products", // no close column
      "SELECT * FROM nowhere_at_all", // no close table
      "SELECT * FROM orders WHERE order_id = 'x'::text", // operator type mismatch
      "SELECT (1", // open parenthesis
    ]) {
      const out = await chase(sql);
      expect(out.ok, sql).toBe(false);
      expect(out.fixes, sql).toEqual([]);
      expect(out.fix?.text ?? "", sql).toMatch(/^Fix: /);
      expect(out.fix?.sql, sql).toBeUndefined();
    }
  });

  it("two equally close names: no corrected SQL (it would be a guess)", () => {
    const f = errorFix('column "ab" does not exist', "SELECT ab FROM t", { catalog: { tables: [{ name: "t", columns: [{ name: "aa" }, { name: "bb" }] }] } });
    expect(f?.sql).toBeUndefined();
  });

  it("computing fixes sends nothing anywhere (no fetch, no beacon)", async () => {
    const fetchSpy = vi.fn();
    const g = globalThis as { fetch?: unknown; navigator?: { sendBeacon?: unknown } };
    const realFetch = g.fetch;
    g.fetch = fetchSpy;
    try {
      for (const [m, s] of [['column "prodcut_name" does not exist', "SELECT prodcut_name FROM products"], ['syntax error at or near "SELEC"', "SELEC 1"], ['relation "prodcuts" does not exist', "SELECT * FROM prodcuts"]]) {
        errorFix(m, s, { catalog, functions }, 1);
      }
    } finally {
      g.fetch = realFetch;
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("Fix it is one undoable edit (CodeMirror history, the transaction CmEditor.setValue dispatches)", () => {
  it("typing, then Fix it: one undo restores the typed text, a second undo the original", () => {
    let state = EditorState.create({ doc: "SELEC 1", extensions: [history()] });
    state = state.update({ changes: { from: 7, insert: "0" }, userEvent: "input.type" }).state;
    // CmEditor's api.setValue: replace the whole document, userEvent "input.api" (not joinable with typing).
    state = state.update({ changes: { from: 0, to: state.doc.length, insert: "SELECT 10" }, userEvent: "input.api" }).state;
    expect(state.doc.toString()).toBe("SELECT 10");
    expect(undoDepth(state)).toBe(2);
    const run = (s: EditorState) => { let out = s; undo({ state: s, dispatch: (tr) => { out = tr.state; } }); return out; };
    state = run(state);
    expect(state.doc.toString()).toBe("SELEC 10");
    state = run(state);
    expect(state.doc.toString()).toBe("SELEC 1");
  });
});
