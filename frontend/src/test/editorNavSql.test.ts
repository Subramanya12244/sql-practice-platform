// SQL navigation model (lib/sqlEditor/navigation.ts): definitions, references and renames across CTEs, subqueries, set operations
// and shadowed aliases; rename refusals; the outline; the FROM items quick fixes read.
import { describe, expect, it } from "vitest";
import { cteNames, definitionAt, referencesAt, relationsAt, renameEdits, symbols } from "../site/lib/sqlEditor/navigation";

/** Offset of the n-th (0-based) occurrence of `word` as a whole word, plus `delta`. */
function at(text: string, word: string, n = 0, delta = 0): number {
  const re = new RegExp(`(?<![\\w"])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w"])`, "g");
  const hits = [...text.matchAll(re)];
  if (!hits[n]) throw new Error(`no occurrence ${n} of ${word}`);
  return hits[n].index! + delta;
}

function apply(text: string, edits: { from: number; to: number; text: string }[]): string {
  let out = text;
  for (const e of [...edits].sort((a, b) => b.from - a.from)) out = out.slice(0, e.from) + e.text + out.slice(e.to);
  return out;
}

const refText = (text: string, off: number) => referencesAt(text, off).map((r) => `${text.slice(r.from, r.to)}@${r.line}${r.isDefinition ? "*" : ""}`);

describe("definitionAt", () => {
  const sql = "SELECT o.id, c.name\nFROM orders o\nJOIN customers c ON c.id = o.customer_id\nWHERE o.total > 10";

  it("a qualifier goes to its table alias", () => {
    const d = definitionAt(sql, at(sql, "o", 3));
    expect(d).toMatchObject({ kind: "alias", name: "o", line: 2, renamable: true });
    expect(sql.slice(d!.from, d!.to)).toBe("o");
    expect(d!.from).toBe(at(sql, "o", 1));
  });

  it("the caret at the end of a word still counts; on the definition it returns itself", () => {
    expect(definitionAt(sql, at(sql, "c", 0, 1))?.from).toBe(at(sql, "c", 1));
    expect(definitionAt(sql, at(sql, "c", 1))?.from).toBe(at(sql, "c", 1));
  });

  it("a CTE name in FROM goes to the CTE; a column of the CTE goes to its output name", () => {
    const q = "WITH totals AS (\n  SELECT customer_id, SUM(total) AS spent FROM orders GROUP BY customer_id\n)\nSELECT t.spent FROM totals t ORDER BY t.spent";
    expect(definitionAt(q, at(q, "totals", 1))).toMatchObject({ kind: "cte", name: "totals", line: 1 });
    const col = definitionAt(q, at(q, "spent", 1));
    expect(col).toMatchObject({ kind: "output", name: "spent", line: 2 });
    expect(col!.from).toBe(at(q, "spent", 0));
    // A plain column of the CTE's select list is a definition too, but not renamable.
    const q2 = "WITH x AS (SELECT id FROM t) SELECT x.id FROM x";
    expect(definitionAt(q2, at(q2, "id", 1))).toMatchObject({ kind: "column", renamable: false, from: at(q2, "id", 0) });
    // The CTE name used as a qualifier (no alias).
    expect(definitionAt(q2, at(q2, "x", 1))).toMatchObject({ kind: "cte", from: at(q2, "x", 0) });
  });

  it("an explicit CTE column list wins over the body's names", () => {
    const q = "WITH c(a, b) AS (SELECT 1, 2) SELECT c.b FROM c";
    expect(definitionAt(q, at(q, "b", 1))).toMatchObject({ kind: "column-list", from: at(q, "b", 0) });
  });

  it("non-recursive CTEs see earlier CTEs only; WITH RECURSIVE sees itself", () => {
    const q = "WITH a AS (SELECT * FROM b), b AS (SELECT * FROM a) SELECT * FROM b";
    expect(definitionAt(q, at(q, "b", 0))).toBeNull(); // a real table b, not the later CTE
    expect(definitionAt(q, at(q, "a", 1))?.from).toBe(at(q, "a", 0));
    expect(definitionAt(q, at(q, "b", 2))?.from).toBe(at(q, "b", 1));
    const r = "WITH RECURSIVE n AS (SELECT 1 AS k UNION ALL SELECT k + 1 FROM n WHERE k < 5) SELECT * FROM n";
    expect(definitionAt(r, at(r, "n", 1))?.from).toBe(at(r, "n", 0));
  });

  it("an inner alias shadows the outer one; correlated references reach the outer alias", () => {
    const q = "SELECT * FROM orders o\nWHERE EXISTS (\n  SELECT 1 FROM order_items o WHERE o.order_id = 1\n)\nAND o.total > 0";
    expect(definitionAt(q, at(q, "o", 2))?.line).toBe(3); // inner o.order_id → inner alias
    expect(definitionAt(q, at(q, "o", 3))?.line).toBe(1); // outer o.total → outer alias
    const c = "SELECT * FROM orders o WHERE EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id)";
    expect(definitionAt(c, at(c, "o", 1))?.from).toBe(at(c, "o", 0));
  });

  it("UNION branches do not see each other's aliases; ORDER BY output aliases resolve", () => {
    const q = "SELECT a.x FROM t1 a UNION SELECT a.x FROM t2 a";
    expect(definitionAt(q, at(q, "a", 0))?.from).toBe(at(q, "a", 1));
    expect(definitionAt(q, at(q, "a", 2))?.from).toBe(at(q, "a", 3));
    const o = "SELECT name, price * qty AS revenue FROM items ORDER BY revenue DESC";
    expect(definitionAt(o, at(o, "revenue", 1))).toMatchObject({ kind: "output", from: at(o, "revenue", 0) });
    const implicit = "SELECT count(*) n FROM items ORDER BY n";
    expect(definitionAt(implicit, at(implicit, "n", 1))?.from).toBe(at(implicit, "n", 0));
  });

  it("derived tables, quoted names and functions in FROM", () => {
    const q = 'SELECT "Big".total FROM (SELECT SUM(x) AS total FROM t) AS "Big"';
    expect(definitionAt(q, q.indexOf('"Big"') + 1)).toMatchObject({ kind: "alias", name: "Big", text: '"Big"' });
    expect(definitionAt(q, at(q, "total", 0))).toMatchObject({ kind: "output", from: at(q, "total", 1) });
    const f = "SELECT g.n FROM generate_series(1, 3) AS g(n)";
    expect(definitionAt(f, at(f, "g", 0))?.from).toBe(at(f, "g", 1));
    expect(definitionAt(f, at(f, "n", 0))).toMatchObject({ kind: "column-list", from: at(f, "n", 1) });
  });

  it("strings, comments, keywords and unknown names have no definition", () => {
    const q = "SELECT 'o.x' -- o.y\nFROM orders o WHERE missing.col = 1";
    expect(definitionAt(q, 9)).toBeNull();
    expect(definitionAt(q, q.indexOf("o.y"))).toBeNull();
    expect(definitionAt(q, at(q, "missing"))).toBeNull();
    expect(definitionAt(q, 2)).toBeNull();
  });

  it("schema-qualified tables and IS DISTINCT FROM do not confuse it; UPDATE / DELETE aliases work", () => {
    const q = "SELECT s.a FROM public.sales s WHERE s.a IS DISTINCT FROM s.b";
    expect(definitionAt(q, at(q, "s", 2))?.from).toBe(at(q, "s", 1));
    expect(definitionAt(q, at(q, "public"))).toBeNull();
    const u = "UPDATE orders o SET total = 0 FROM customers c WHERE c.id = o.customer_id";
    expect(definitionAt(u, at(u, "o", 1))?.from).toBe(at(u, "o", 0));
    const d = "DELETE FROM orders o USING customers c WHERE c.id = o.customer_id";
    expect(definitionAt(d, at(d, "c", 1))?.from).toBe(at(d, "c", 0));
  });

  it("half-typed SQL never throws", () => {
    for (const s of ["SELECT o. FROM orders o", "WITH x AS (SELECT", "SELECT (((", "FROM", ") ) ;", "WITH RECURSIVE"]) {
      expect(() => { definitionAt(s, s.length); referencesAt(s, 3); symbols(s); }).not.toThrow();
    }
    expect(definitionAt("SELECT o. FROM orders o", 7)?.from).toBe(22);
  });
});

describe("referencesAt", () => {
  it("lists the definition and every use, in order, with lines", () => {
    const q = "SELECT o.id\nFROM orders o\nWHERE o.total > 1\nORDER BY o.id";
    expect(refText(q, at(q, "o", 2))).toEqual(["o@1", "o@2*", "o@3", "o@4"]);
  });

  it("stays inside the alias's scope (a shadowing inner alias is separate)", () => {
    const q = "SELECT o.id FROM orders o WHERE o.id IN (SELECT o.order_id FROM items o)";
    expect(referencesAt(q, at(q, "o", 0)).map((r) => r.from)).toEqual([at(q, "o", 0), at(q, "o", 1), at(q, "o", 2)]);
    expect(referencesAt(q, at(q, "o", 4)).map((r) => r.from)).toEqual([at(q, "o", 3), at(q, "o", 4)]);
  });

  it("a CTE's references across CTE bodies and the main query", () => {
    const q = "WITH a AS (SELECT 1 AS v), b AS (SELECT v FROM a)\nSELECT * FROM a JOIN b ON true";
    expect(refText(q, at(q, "a", 0))).toEqual(["a@1*", "a@1", "a@2"]);
  });

  it("empty where there is nothing to resolve", () => {
    expect(referencesAt("SELECT 1", 3)).toEqual([]);
    expect(referencesAt("", 0)).toEqual([]);
  });
});

describe("renameEdits", () => {
  it("renames an alias everywhere in its scope", () => {
    const q = "SELECT o.id FROM orders o WHERE o.total > 1";
    const r = renameEdits(q, at(q, "o", 1), "ord");
    expect("edits" in r && apply(q, r.edits)).toBe("SELECT ord.id FROM orders ord WHERE ord.total > 1");
  });

  it("renames a CTE in its body references and the main query, not a shadowing inner CTE", () => {
    const q = "WITH x AS (SELECT 1 AS v) SELECT * FROM x WHERE EXISTS (WITH x AS (SELECT 2) SELECT * FROM x)";
    const r = renameEdits(q, at(q, "x", 1), "base");
    expect("edits" in r && apply(q, r.edits)).toBe("WITH base AS (SELECT 1 AS v) SELECT * FROM base WHERE EXISTS (WITH x AS (SELECT 2) SELECT * FROM x)");
  });

  it("renames an output alias with its ORDER BY and outer alias.column uses", () => {
    const q = "SELECT d.revenue FROM (SELECT SUM(x) AS revenue FROM t ORDER BY revenue) d";
    const r = renameEdits(q, at(q, "revenue", 2), "total");
    expect("edits" in r && apply(q, r.edits)).toBe("SELECT d.total FROM (SELECT SUM(x) AS total FROM t ORDER BY total) d");
  });

  it("keeps a quoted new name as typed", () => {
    const q = "SELECT a.x FROM t a";
    const r = renameEdits(q, 7, '"My T"');
    expect("edits" in r && apply(q, r.edits)).toBe('SELECT "My T".x FROM t "My T"');
  });

  it("refuses invalid names, reserved words, the same name and collisions in the same FROM list", () => {
    const q = "SELECT a.x, b.y FROM t1 a, t2 b";
    expect(renameEdits(q, at(q, "a"), "1abc")).toMatchObject({ error: expect.stringContaining("not a valid name") });
    expect(renameEdits(q, at(q, "a"), "order")).toMatchObject({ error: expect.stringContaining("not a valid name") });
    expect(renameEdits(q, at(q, "a"), "A")).toMatchObject({ error: expect.stringContaining("same") });
    expect(renameEdits(q, at(q, "a"), "b")).toMatchObject({ error: expect.stringContaining("already used") });
    const w = "WITH a AS (SELECT 1), b AS (SELECT 2) SELECT * FROM a, b";
    expect(renameEdits(w, at(w, "a"), "B")).toMatchObject({ error: expect.stringContaining("already used") });
  });

  it("refuses a rename that would capture an outer reference (shadowing)", () => {
    const q = "SELECT * FROM orders o WHERE EXISTS (SELECT 1 FROM items i WHERE i.order_id = o.id)";
    expect(renameEdits(q, at(q, "i", 1), "o")).toMatchObject({ error: expect.stringContaining("would change") });
    // Renaming the outer one to a free name is fine.
    expect("edits" in renameEdits(q, at(q, "o", 0), "ord")).toBe(true);
  });

  it("refuses columns and places that are not symbols", () => {
    const q = "WITH x AS (SELECT id FROM t) SELECT x.id FROM x";
    expect(renameEdits(q, at(q, "id", 1), "key")).toMatchObject({ error: expect.stringContaining("table column") });
    expect(renameEdits(q, 1, "y")).toMatchObject({ error: expect.stringContaining("Put the cursor") });
  });
});

describe("symbols", () => {
  it("lists CTEs, the main query and nested subqueries with lines and depth", () => {
    const q = "WITH a AS (\n  SELECT * FROM (SELECT 1 AS v) inner_d\n), b AS (SELECT 2)\nSELECT * FROM a\nWHERE EXISTS (SELECT 1 FROM b)";
    expect(symbols(q).map((s) => `${s.depth}:${s.kind}:${s.name}@${s.line}`)).toEqual([
      "0:cte:a@1",
      "1:subquery:inner_d@2",
      "0:cte:b@3",
      "0:query:Main query@4",
      "1:subquery:Subquery@5",
    ]);
  });

  it("numbers several statements and names the statement kind", () => {
    const s = symbols("SELECT 1;\nUPDATE t SET a = 1;");
    expect(s.map((x) => `${x.name}/${x.detail}@${x.line}`)).toEqual(["Statement 1/SELECT@1", "Statement 2/UPDATE@2"]);
  });
});

describe("relationsAt / cteNames (quick fixes)", () => {
  it("returns the FROM items of the branch at an offset", () => {
    const q = "SELECT id FROM orders o JOIN customers ON true, (SELECT 1) d";
    expect(relationsAt(q, at(q, "id"))).toEqual([
      { name: "orders", alias: "o", qualifier: "o" },
      { name: null, alias: "d", qualifier: "d" },
      { name: "customers", alias: null, qualifier: "customers" },
    ]);
  });

  it("lists CTE names", () => {
    expect(cteNames("WITH a AS (SELECT 1), b AS (WITH c AS (SELECT 1) SELECT * FROM c) SELECT 1")).toEqual(["a", "b", "c"]);
  });
});
