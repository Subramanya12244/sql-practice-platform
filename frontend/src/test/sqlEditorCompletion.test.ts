import { beforeAll, describe, expect, it } from "vitest";
import schemaJson from "../../public/data/schema.json";
import { catalogFromSchemaTables } from "../site/lib/sqlEditor/catalog";
import { complete, type CompletionEntry } from "../site/lib/sqlEditor/completion";
import { scopeFor, setScopeProvider } from "../site/lib/sqlEditor/languageService";
import { liteScopeAt } from "../site/lib/sqlEditor/scopeLite";
import { preloadParser } from "../site/lib/sqlviz/analyze";
import { scopeAt } from "../site/lib/sqlviz/scope";
import type { SchemaTable } from "../site/types";

// The same expectations hold with B's parser-backed scopeAt (libpg-query, when loaded) and with the lexical fallback.
const MODE = (process.env.SQL_SCOPE ?? "both") as "both" | "lite" | "parser";
let useParser = false;
beforeAll(async () => {
  if (MODE === "lite") return;
  await preloadParser();
  setScopeProvider(scopeAt);
  useParser = true;
}, 60_000);

const catalog = catalogFromSchemaTables(schemaJson as SchemaTable[], "test", "static");
const tableNames = new Set(catalog.tables.map((t) => t.name));
const columnNames = new Set(catalog.tables.flatMap((t) => t.columns.map((c) => c.name)));

/** Completion at `|`. */
function at(text: string): CompletionEntry[] {
  const offset = text.indexOf("|");
  const sql = text.replace("|", "");
  const scope = useParser ? scopeFor(sql, offset, catalog) : liteScopeAt(sql, offset, catalog);
  return complete(sql, offset, scope, catalog);
}
const labels = (e: CompletionEntry[], kind?: CompletionEntry["kind"]) => e.filter((x) => !kind || x.kind === kind).map((x) => x.label);

const CTE = (inner: string, outer: string, from = "rev r") => `WITH rev AS (
  SELECT o.order_id, SUM(od.unit_price * od.quantity) AS total
  FROM orders o
  JOIN order_details od ON od.order_id = ${inner}
  GROUP BY o.order_id
)
SELECT ${outer} FROM ${from}`;

describe("completion: qualifiers resolve to the right relation", () => {
  it("alias inside a CTE body gives that table's columns", () => {
    const e = at(CTE("o.|", "r.total"));
    expect(labels(e)).toEqual(catalog.tables.find((t) => t.name === "orders")!.columns.map((c) => c.name));
  });
  it("CTE alias gives the CTE's own output columns", () => {
    expect(labels(at(CTE("o.order_id", "r.|")))).toEqual(["order_id", "total"]);
  });
  it("derived-table alias gives the subquery's output columns", () => {
    expect(labels(at("SELECT t.| FROM (SELECT product_id, SUM(quantity) AS qty FROM order_details GROUP BY product_id) t"))).toEqual(["product_id", "qty"]);
  });
  it("an unbound qualifier gives nothing (never a look-alike table)", () => {
    expect(at("SELECT s.| FROM orders o")).toEqual([]);
    expect(at("SELECT x.| FROM orders o")).toEqual([]);
  });
  it("a table hidden by its alias is not a valid qualifier", () => {
    expect(at("SELECT products.| FROM products p")).toEqual([]);
  });
  it("AS aliases, comma joins and quoted names resolve", () => {
    expect(labels(at("SELECT c.| FROM customers AS c"))).toContain("company_name");
    expect(labels(at("SELECT c.| FROM orders o, customers c"))).toContain("company_name");
    expect(labels(at('SELECT o.| FROM "orders" o'))).toContain("order_date");
  });
  it("a column list on a CTE renames its outputs", () => {
    expect(labels(at("WITH x(a, b) AS (SELECT order_id, freight FROM orders) SELECT x.| FROM x"))).toEqual(["a", "b"]);
  });
  it("SELECT * over known relations expands; t.* takes that relation", () => {
    expect(labels(at("WITH s AS (SELECT * FROM shippers) SELECT s.| FROM s"))).toEqual(["shipper_id", "company_name", "phone"]);
    expect(labels(at("SELECT d.| FROM (SELECT sh.* FROM shippers sh) d"))).toEqual(["shipper_id", "company_name", "phone"]);
  });
  it("SELECT * over an unknown relation is not guessed", () => {
    expect(at("WITH s AS (SELECT * FROM not_a_table) SELECT s.| FROM s")).toEqual([]);
  });
  it("function and cast items take PostgreSQL's default names; unnamed expressions are left out", () => {
    expect(labels(at("SELECT t.| FROM (SELECT COUNT(*), MAX(freight), order_id::text, freight * 2 FROM orders GROUP BY order_id) t"))).toEqual(["count", "max", "order_id"]);
  });
  it("a correlated subquery sees the outer alias", () => {
    expect(labels(at("SELECT * FROM products p WHERE unit_price > (SELECT AVG(unit_price) FROM products x WHERE x.category_id = p.|)"))).toContain("category_id");
  });
  it("chained CTEs see earlier CTEs", () => {
    const sql = "WITH a AS (SELECT customer_id, COUNT(*) AS n FROM orders GROUP BY customer_id), b AS (SELECT a.| FROM a) SELECT * FROM b";
    expect(labels(at(sql))).toEqual(["customer_id", "n"]);
  });
  it("lower-case and multi-line text", () => {
    expect(labels(at("select *\nfrom orders o\nwhere o.|"))).toContain("freight");
  });
});

describe("completion: scope-correct unqualified suggestions", () => {
  it("one relation: bare column names, no table-qualified names", () => {
    const e = at("SELECT pr| FROM products p");
    expect(labels(e, "column")).toContain("product_name");
    expect(labels(e).some((l) => l.startsWith("products."))).toBe(false);
    expect(labels(e, "column").every((l) => catalog.tables.find((t) => t.name === "products")!.columns.some((c) => c.name === l))).toBe(true);
  });
  it("several relations: alias-qualified names; bare only when unambiguous", () => {
    const e = at("SELECT | FROM orders o JOIN customers c ON c.customer_id = o.customer_id");
    expect(labels(e)).toContain("o.order_id");
    expect(labels(e)).toContain("c.company_name");
    expect(labels(e)).toContain("company_name");
    expect(labels(e, "column")).not.toContain("customer_id"); // in both tables: must be qualified
    expect(labels(e).some((l) => l.startsWith("orders.") || l.startsWith("customers."))).toBe(false);
    expect(labels(e).some((l) => l.startsWith("products."))).toBe(false);
  });
  it("CTE columns are offered unqualified in the outer query", () => {
    expect(labels(at(CTE("o.order_id", "to|")), "column")).toEqual(["order_id", "total"]);
  });
  it("output aliases are offered in ORDER BY", () => {
    expect(labels(at("SELECT category_id, COUNT(*) AS n FROM products GROUP BY category_id ORDER BY |"))).toContain("n");
  });
});

describe("completion: FROM items and joins", () => {
  it("FROM offers schema tables and visible CTEs", () => {
    const e = at(CTE("o.order_id", "*", "re|"));
    expect(labels(e, "cte")).toEqual(["rev"]);
    expect(labels(e, "table")).toEqual([...tableNames]);
  });
  it("JOIN ... ON offers foreign-key predicates with the aliases in use", () => {
    const e = at("SELECT * FROM orders o JOIN customers c ON |");
    expect(labels(e, "join")).toEqual(["c.customer_id = o.customer_id"]);
  });
  it("self join through a self-referencing foreign key", () => {
    expect(labels(at("SELECT * FROM employees e JOIN employees m ON |"), "join")).toEqual(["m.reports_to = e.employee_id", "m.employee_id = e.reports_to"]);
  });
  it("three-way join: predicates for the new table only", () => {
    const e = at("SELECT * FROM order_details od JOIN orders o ON o.order_id = od.order_id JOIN products p ON |");
    expect(labels(e, "join")).toEqual(["p.product_id = od.product_id"]);
  });
});

describe("completion: keywords and invented names", () => {
  it("no SELF JOIN keyword, anywhere", () => {
    for (const t of ["SELECT * FROM employees e SEL|", "SELECT * FROM employees e |", "SELECT |", "|"]) expect(labels(at(t)).map((l) => l.toUpperCase())).not.toContain("SELF JOIN");
  });
  it("start of a statement offers statement keywords only", () => {
    expect(labels(at("|"))).toEqual(["SELECT", "WITH", "WITH RECURSIVE", "VALUES", "EXPLAIN", "TABLE"]);
  });
  it("keywords follow the case being typed", () => {
    expect(labels(at("select * from orders o whe|"), "keyword")).toContain("where");
  });
  it("no aggregates offered in WHERE; window functions only in SELECT / ORDER BY", () => {
    const w = labels(at("SELECT * FROM orders WHERE |"), "function");
    expect(w).not.toContain("SUM");
    expect(w).not.toContain("ROW_NUMBER");
    expect(labels(at("SELECT | FROM orders"), "function")).toContain("ROW_NUMBER");
  });
  it("nothing inside comments or strings, nothing after AS", () => {
    expect(at("SELECT 1 -- o.|")).toEqual([]);
    expect(at("SELECT 'o.|'")).toEqual([]);
    expect(at("SELECT freight AS |  FROM orders")).toEqual([]);
  });
  it("every suggested identifier exists in the schema or in the query itself", () => {
    const queries = [
      "SELECT | FROM orders o JOIN customers c ON c.customer_id = o.customer_id",
      CTE("o.|", "r.total"),
      CTE("o.order_id", "|"),
      "SELECT * FROM products p WHERE p.unit_price > (SELECT AVG(x.unit_price) FROM products x WHERE |)",
      "SELECT t.| FROM (SELECT product_id, SUM(quantity) AS qty FROM order_details GROUP BY product_id) t",
    ];
    const own = new Set(["rev", "r", "o", "od", "c", "p", "x", "t", "total", "qty"]);
    for (const q of queries) {
      for (const e of at(q)) {
        if (e.kind === "keyword" || e.kind === "function") continue;
        for (const part of e.label.split(/[^a-z_0-9]+/i).filter(Boolean)) {
          expect(tableNames.has(part) || columnNames.has(part) || own.has(part), `${q} -> ${e.label}`).toBe(true);
        }
      }
    }
  });
});

describe("lexical scope", () => {
  it("reports the clause at the cursor", () => {
    const c = (t: string) => liteScopeAt(t.replace("|", ""), t.indexOf("|"), catalog).clause;
    expect(c("SELECT | FROM t")).toBe("select");
    expect(c("SELECT a FROM t WHERE |")).toBe("where");
    expect(c("SELECT a FROM t JOIN u ON |")).toBe("join-on");
    expect(c("SELECT a FROM t GROUP BY |")).toBe("group-by");
    expect(c("SELECT a FROM t ORDER BY |")).toBe("order-by");
    expect(c("SELECT a FROM t, |")).toBe("from");
  });
  it("does not throw on unbalanced or empty input", () => {
    for (const t of ["", "(", ")))", "SELECT (((", "WITH", "WITH x AS (", "SELECT 'unterminated", 'SELECT "q', "/* open"]) {
      expect(() => liteScopeAt(t, t.length, catalog)).not.toThrow();
    }
  });
});
