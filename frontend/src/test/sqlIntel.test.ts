// SQL editor intelligence (workstream E1): context-aware completion, foreign-key join snippets, ambiguity marking, signature help,
// hover texts, robustness on half-typed SQL, a completion micro-benchmark, and the CodeMirror signature tooltip. The pure modules
// are shared by Monaco and CodeMirror, so one set of expectations covers both engines. Lexical scope first; the last block repeats
// the key completion cases with B's parser-backed scopeAt, which the editors use once it has loaded.
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { EditorSelection, EditorState } from "@codemirror/state";
import { EditorView, runScopeHandlers, showTooltip } from "@codemirror/view";
import schemaJson from "../../public/data/schema.json";
import { catalogFromSchemaTables, type EditorCatalog } from "../site/lib/sqlEditor/catalog";
import { complete, type CompletionEntry } from "../site/lib/sqlEditor/completion";
import { hoverInfo } from "../site/lib/sqlEditor/hover";
import { endsJoinTarget } from "../site/lib/sqlEditor/joinSuggest";
import { castTriggers, scopeFor, setScopeProvider, spaceTriggers } from "../site/lib/sqlEditor/service";
import { preloadParser } from "../site/lib/sqlviz/analyze";
import { scopeAt } from "../site/lib/sqlviz/scope";
import { signatureAt } from "../site/lib/sqlEditor/signature";
import { renderSignature, sqlExtras } from "../site/lib/editor/cm/sql";
import type { SchemaTable } from "../site/types";

const catalog = catalogFromSchemaTables(schemaJson as SchemaTable[], "test", "static");
const noKeys: EditorCatalog = { ...catalog, foreignKeys: [] };

/** Completion at `|`. */
function at(text: string, cat: EditorCatalog | null = catalog): CompletionEntry[] {
  const offset = text.indexOf("|");
  const sql = text.replace("|", "");
  return complete(sql, offset, scopeFor(sql, offset, cat), cat);
}
const labels = (e: CompletionEntry[], kind?: CompletionEntry["kind"]) => e.filter((x) => !kind || x.kind === kind).map((x) => x.label);
const sigAt = (text: string) => signatureAt(text.replace("|", ""), text.indexOf("|"));
const hoverText = (sql: string, word: string, nth = 0) => {
  let i = -1;
  for (let k = 0; k <= nth; k++) i = sql.indexOf(word, i + 1);
  return hoverInfo(sql, i + 1, catalog)?.lines.join("\n") ?? null;
};
const columnsOf = (t: string) => catalog.tables.find((x) => x.name === t)!.columns.map((c) => c.name);

describe("completion positions", () => {
  it("FROM and JOIN offer tables (and CTEs), not columns", () => {
    expect(labels(at("SELECT * FROM |"), "table")).toEqual(expect.arrayContaining(["orders", "customers", "products"]));
    expect(labels(at("SELECT * FROM |"), "column")).toEqual([]);
    expect(labels(at("SELECT * FROM orders o JOIN |"), "table")).toContain("customers");
    expect(labels(at("WITH rev AS (SELECT 1 AS x) SELECT * FROM |"), "cte")).toEqual(["rev"]);
  });
  it("SELECT, WHERE, GROUP BY, ORDER BY, HAVING offer the in-scope columns", () => {
    for (const t of ["SELECT | FROM products", "SELECT * FROM products WHERE |", "SELECT * FROM products GROUP BY |", "SELECT * FROM products ORDER BY |", "SELECT category_id FROM products GROUP BY category_id HAVING |"]) {
      expect(labels(at(t), "column")).toEqual(expect.arrayContaining(["product_name", "unit_price"]));
      expect(labels(at(t), "column")).not.toContain("company_name");
    }
  });
  it("an alias qualifier gives that relation's columns only", () => {
    expect(labels(at("SELECT o.| FROM orders o JOIN customers c ON c.customer_id = o.customer_id"))).toEqual(columnsOf("orders"));
  });
  it("CTE columns are inferred from the CTE's SELECT list", () => {
    const sql = "WITH rev AS (SELECT order_id, SUM(freight) AS total FROM orders GROUP BY order_id) SELECT r.| FROM rev r";
    expect(labels(at(sql))).toEqual(["order_id", "total"]);
  });
  it("inside OVER ( only frame words, columns and scalar functions: no clause keywords, aggregates or window functions", () => {
    const e = at("SELECT ROW_NUMBER() OVER (|) FROM orders");
    expect(labels(e, "keyword")).toEqual(expect.arrayContaining(["PARTITION BY", "ORDER BY", "ROWS BETWEEN"]));
    expect(labels(e)).not.toContain("FROM");
    expect(labels(e)).not.toContain("LIMIT");
    expect(labels(e, "function")).not.toContain("SUM");
    expect(labels(e, "function")).not.toContain("RANK");
    expect(labels(e, "column")).toContain("order_date");
  });
  it("after ROWS BETWEEN: the frame bounds", () => {
    const e = at("SELECT SUM(freight) OVER (ORDER BY order_date ROWS BETWEEN |) FROM orders");
    expect(labels(e, "keyword")).toEqual(expect.arrayContaining(["UNBOUNDED PRECEDING", "CURRENT ROW"]));
  });
  it("types after :: (lower case) and in CAST(... AS (upper case)", () => {
    const e = at("SELECT order_id::| FROM orders");
    expect(e.every((x) => x.kind === "type")).toBe(true);
    expect(labels(e)).toEqual(expect.arrayContaining(["text", "integer", "numeric", "date"]));
    expect(labels(at("SELECT order_id::TE| FROM orders"))).toContain("TEXT");
    const c = at("SELECT CAST(freight AS |) FROM orders");
    expect(labels(c)).toEqual(expect.arrayContaining(["NUMERIC", "TEXT"]));
    expect(c.every((x) => x.kind === "type")).toBe(true);
    expect(at("SELECT freight AS |")).toEqual([]); // naming an alias: still nothing
  });
  it("operators after an operand, only when nothing is typed", () => {
    expect(labels(at("SELECT * FROM orders WHERE freight |"))).toEqual(expect.arrayContaining(["=", "<>", ">="]));
    expect(labels(at("SELECT * FROM orders WHERE |"))).not.toContain("=");
    expect(labels(at("SELECT * FROM orders WHERE freight f|"))).not.toContain("=");
  });
  it("triggers: a space after JOIN t [alias], and ::", () => {
    expect(spaceTriggers("SELECT * FROM orders o JOIN customers c ", 40)).toBe(true);
    expect(spaceTriggers("SELECT * FROM orders o JOIN customers ", 38)).toBe(true);
    expect(spaceTriggers("SELECT * FROM orders o WHERE x ", 31)).toBe(false);
    expect(castTriggers("SELECT x::", 10)).toBe(true);
    expect(castTriggers("SELECT x:", 9)).toBe(false);
    expect(endsJoinTarget("FROM a JOIN b AS x", 18)).toBe(true);
    expect(endsJoinTarget("FROM a JOIN b ON", 16)).toBe(false);
    expect(endsJoinTarget("FROM a JOIN", 11)).toBe(false);
  });
});

describe("foreign-key join snippets", () => {
  it("after JOIN <table> [alias]: ON predicates from declared keys", () => {
    expect(labels(at("SELECT * FROM orders o JOIN customers c |"), "join")).toEqual(["ON c.customer_id = o.customer_id"]);
    expect(labels(at("SELECT * FROM orders o JOIN customers |"), "join")).toEqual(["ON customers.customer_id = o.customer_id"]);
    expect(labels(at("select * from orders o join customers c on|"), "join")).toEqual(["on c.customer_id = o.customer_id"]);
    expect(labels(at("SELECT * FROM orders o JOIN customers c ON |"), "join")).toEqual(["c.customer_id = o.customer_id"]);
  });
  it("nothing without foreign-key metadata, and nothing for an unrelated table", () => {
    expect(labels(at("SELECT * FROM orders o JOIN customers c |", noKeys), "join")).toEqual([]);
    expect(labels(at("SELECT * FROM orders o JOIN customers c ON |", noKeys), "join")).toEqual([]);
    expect(labels(at("SELECT * FROM categories k JOIN customers c |"), "join")).toEqual([]);
  });
  it("not after a comma FROM item (no JOIN)", () => {
    expect(labels(at("SELECT * FROM orders o, customers c |"), "join")).toEqual([]);
  });
});

describe("ambiguity", () => {
  it("a bare column in two relations is marked ambiguous; both qualified forms are offered", () => {
    const e = at("SELECT | FROM orders o JOIN customers c ON c.customer_id = o.customer_id");
    const amb = e.find((x) => x.kind === "ambiguous" && x.label === "customer_id");
    expect(amb?.detail).toBe("ambiguous: in o, c");
    expect(labels(e, "column")).toEqual(expect.arrayContaining(["o.customer_id", "c.customer_id"]));
    expect(labels(e, "column")).not.toContain("customer_id");
    expect(e.find((x) => x.label === "company_name")?.kind).toBe("column"); // unique: not ambiguous
  });
});

describe("signature help", () => {
  it("active parameter follows the commas", () => {
    const s = sigAt("SELECT ROUND(freight, |) FROM orders")!;
    expect(s.name).toBe("ROUND");
    expect(s.activeParameter).toBe(1);
    expect(s.params.map((p) => s.label.slice(p.start, p.end))).toEqual(["numeric", "digits"]);
    expect(sigAt("SELECT ROUND(|")!.activeParameter).toBe(0);
  });
  it("variadic tails stay on the repeated parameter; keyword separators count", () => {
    expect(sigAt("SELECT COALESCE(a, b, c|")!.activeParameter).toBe(0);
    expect(sigAt("SELECT CONCAT_WS(',', a, b|")!.activeParameter).toBe(1);
    expect(sigAt("SELECT SUBSTRING(x FROM 2 FOR |")!.activeParameter).toBe(2);
    expect(sigAt("SELECT EXTRACT(year FROM |")!.activeParameter).toBe(1);
    expect(sigAt("SELECT CAST(x AS |")!.name).toBe("CAST");
  });
  it("innermost call wins; grouping parens pass through; nested arguments do not count", () => {
    expect(sigAt("SELECT ROUND(ABS(|")!.name).toBe("ABS");
    expect(sigAt("SELECT ROUND((a + |")!.name).toBe("ROUND");
    expect(sigAt("SELECT ROUND(ABS(a, b), |")!.activeParameter).toBe(1);
    expect(sigAt("SELECT TO_CHAR(d, 'YYYY, MM|')")!.activeParameter).toBe(1);
  });
  it("nothing outside a known call", () => {
    for (const t of ["SELECT ROUND(x)|", "SELECT my_fn(|", "SELECT COALESCE((SELECT |", "SELECT x IN (|", "SELECT ROW_NUMBER() OVER (|", "-- ROUND(|", "SELECT 1 /* ROUND(| */"]) {
      expect(sigAt(t)).toBeNull();
    }
  });
});

describe("hover", () => {
  it("column: type, relation, keys and nullability", () => {
    const sql = "SELECT o.order_id, o.customer_id FROM orders o";
    expect(hoverText(sql, "order_id")).toMatch(/primary key/);
    expect(hoverText(sql, "order_id")).toMatch(/NOT NULL/);
    expect(hoverText(sql, "customer_id")).toMatch(/references customers\.customer_id/);
    expect(hoverText(sql, "customer_id")).toMatch(/nullable/);
    expect(hoverText(sql, "customer_id")).toMatch(/orders/);
  });
  it("table: column count and keys", () => {
    const t = hoverText("SELECT * FROM orders o", "orders")!;
    expect(t).toContain(`${columnsOf("orders").length} columns`);
    expect(t).toContain("primary key (order_id)");
    expect(t).toContain("customer_id → customers.customer_id");
  });
  it("CTE: definition preview at the definition and at a reference", () => {
    const sql = "WITH rev AS (\n  SELECT order_id, freight\n  FROM orders\n)\nSELECT * FROM rev r";
    expect(hoverText(sql, "rev", 0)).toContain("SELECT order_id, freight");
    expect(hoverText(sql, "rev", 1)).toContain("SELECT order_id, freight");
  });
  it("function: signature and doc; keywords: one sentence; SELECT: nothing", () => {
    expect(hoverText("SELECT ROUND(freight, 2) FROM orders", "ROUND")).toMatch(/ROUND\(numeric \[, digits\]\)[\s\S]*Rounds/);
    expect(hoverText("SELECT category_id FROM products GROUP BY category_id HAVING COUNT(*) > 1", "HAVING")).toMatch(/filters groups/);
    expect(hoverText("SELECT DISTINCT ON (customer_id) * FROM orders", "DISTINCT")).toMatch(/first row of each group/);
    expect(hoverText("SELECT SUM(freight) OVER (ORDER BY order_date ROWS BETWEEN 1 PRECEDING AND CURRENT ROW) FROM orders", "ROWS")).toMatch(/physical rows/);
    expect(hoverText("SELECT 1", "SELECT")).toBeNull();
  });
});

describe("robustness on incomplete SQL", () => {
  const samples = [
    "SELECT", "SELECT * FROM", "SELECT o. FROM orders o", "WITH x AS (", "WITH x AS (SELECT", "SELECT ROUND(", "SELECT CAST(x AS",
    "SELECT * FROM orders o JOIN", "SELECT * FROM orders o JOIN customers c ON c.", "SELECT 'unterminated", "SELECT \"quoted", "/* open comment",
    "SELECT SUM(x) OVER (PARTITION BY", "SELECT ((((", "SELECT ))))", "SELECT a::", "SELECT * FROM (SELECT * FROM orders", ";;;", "",
  ];
  it("completion, hover and signature help never throw at any offset", () => {
    for (const s of samples) for (let i = 0; i <= s.length; i++) {
      expect(() => { complete(s, i, scopeFor(s, i, catalog), catalog); hoverInfo(s, i, catalog); signatureAt(s, i); }).not.toThrow();
    }
  });
  it("works with no catalog at all", () => {
    expect(() => at("SELECT * FROM orders o JOIN customers c |", null)).not.toThrow();
    expect(labels(at("SELECT * FROM orders o JOIN customers c |", null), "join")).toEqual([]);
  });
});

describe("performance", () => {
  it("completion on a 200-line query stays fast (logs the real p95)", () => {
    const lines = ["WITH base AS (", "  SELECT o.order_id, o.customer_id, o.order_date, od.unit_price * od.quantity AS amount", "  FROM orders o JOIN order_details od ON od.order_id = o.order_id", ")"];
    while (lines.length < 196) lines.push(`, c${lines.length} AS (SELECT customer_id, SUM(amount) AS total FROM base WHERE amount > ${lines.length} GROUP BY customer_id)`);
    lines.push("SELECT b.", "FROM base b", "JOIN customers c ON c.customer_id = b.customer_id", "WHERE b.amount > 10 ORDER BY 1");
    const sql = lines.join("\n");
    expect(sql.split("\n").length).toBe(200);
    const offset = sql.indexOf("SELECT b.") + "SELECT b.".length;
    const times: number[] = [];
    for (let i = 0; i < 25; i++) {
      const t0 = performance.now();
      const e = complete(sql, offset, scopeFor(sql, offset, catalog), catalog);
      signatureAt(sql, offset);
      times.push(performance.now() - t0);
      expect(e.length).toBeGreaterThan(0);
    }
    times.sort((a, b) => a - b);
    const p95 = times[Math.floor(times.length * 0.95) - 1];
    console.info(`[sqlIntel] completion p95 on 200 lines: ${p95.toFixed(1)} ms (median ${times[Math.floor(times.length / 2)].toFixed(1)} ms)`);
    expect(p95).toBeLessThan(600); // generous under parallel test load; the target is 150 ms
  });
});

describe("CodeMirror signature tooltip (sqlExtras)", () => {
  let view: EditorView | null = null;
  afterEach(() => { view?.destroy(); view = null; });
  const tooltips = (s: EditorState) => s.facet(showTooltip).filter(Boolean);

  it("shows while the caret is inside a call, hides outside, Escape dismisses it for that call", () => {
    const doc = "SELECT ROUND(freight, 2) FROM orders";
    view = new EditorView({ state: EditorState.create({ doc, selection: EditorSelection.cursor(doc.indexOf(", 2") + 2), extensions: sqlExtras(() => catalog) }), parent: document.body });
    expect(tooltips(view.state)).toHaveLength(1);
    view.dispatch({ selection: EditorSelection.cursor(3) });
    expect(tooltips(view.state)).toHaveLength(0);
    view.dispatch({ selection: EditorSelection.cursor(doc.indexOf("freight") + 2) });
    expect(tooltips(view.state)).toHaveLength(1);
    expect(runScopeHandlers(view, new KeyboardEvent("keydown", { key: "Escape" }), "editor")).toBe(true);
    expect(tooltips(view.state)).toHaveLength(0);
    view.dispatch({ selection: EditorSelection.cursor(doc.indexOf(", 2") + 3) }); // same call: stays dismissed
    expect(tooltips(view.state)).toHaveLength(0);
    expect(runScopeHandlers(view, new KeyboardEvent("keydown", { key: "Escape" }), "editor")).toBe(false); // nothing to close: Escape passes on
    view.dispatch({ selection: EditorSelection.cursor(3) });
    view.dispatch({ selection: EditorSelection.cursor(doc.indexOf("freight")) }); // left and came back: shows again
    expect(tooltips(view.state)).toHaveLength(1);
  });
  it("renders the signature with the active parameter emphasised, as text", () => {
    const dom = renderSignature(signatureAt("SELECT LAG(x, ", 14)!);
    expect(dom.getAttribute("role")).toBe("tooltip");
    expect(dom.querySelector(".cm-df-sig-active")?.textContent).toBe("offset");
    expect(dom.textContent).toContain("LAG(expr [, offset [, default]]) OVER (...)");
    expect(dom.textContent).toContain("Esc to close");
  });
});

describe("with the parser-backed scope (libpg-query loaded)", () => {
  beforeAll(async () => { await preloadParser(); setScopeProvider(scopeAt); }, 60_000);
  afterAll(() => setScopeProvider(null));
  it("FK join snippet, ambiguity, CTE columns, window words and types behave the same", () => {
    expect(labels(at("SELECT * FROM orders o JOIN customers c |"), "join")).toEqual(["ON c.customer_id = o.customer_id"]);
    expect(labels(at("SELECT * FROM orders o JOIN customers c |", noKeys), "join")).toEqual([]);
    const e = at("SELECT | FROM orders o JOIN customers c ON c.customer_id = o.customer_id");
    expect(e.find((x) => x.kind === "ambiguous" && x.label === "customer_id")?.detail).toBe("ambiguous: in o, c");
    expect(labels(at("WITH rev AS (SELECT order_id, SUM(freight) AS total FROM orders GROUP BY order_id) SELECT r.| FROM rev r"))).toEqual(["order_id", "total"]);
    expect(labels(at("SELECT ROW_NUMBER() OVER (|) FROM orders"), "keyword")).toContain("PARTITION BY");
    expect(labels(at("SELECT order_id::| FROM orders"))).toContain("text");
  });
});
