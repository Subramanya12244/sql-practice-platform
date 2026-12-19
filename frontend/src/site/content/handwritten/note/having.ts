import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Ten orders for four customers (ERNSH 4, ALFKI 3, ANTON 2, BERGS 1), one line each, and nine products. */
const SETUP = `CREATE TABLE orders (order_id int, customer_id text, employee_id int, order_date date, freight numeric);
CREATE TABLE order_details (order_id int, unit_price numeric, quantity int, discount numeric);
CREATE TABLE products (product_id int, category_id int, unit_price numeric);
INSERT INTO orders VALUES
  (10001, 'ALFKI', 1, '1997-08-25', 29.46),  (10002, 'ALFKI', 4, '1998-01-15', 61.02),
  (10003, 'ALFKI', 4, '1998-03-16', 23.94),  (10004, 'ANTON', 3, '1997-11-27', 22.00),
  (10005, 'ANTON', 1, '1998-01-28', 58.43),  (10006, 'BERGS', 2, '1998-02-12', 7.09),
  (10007, 'ERNSH', 2, '1997-12-03', 146.06), (10008, 'ERNSH', 1, '1998-01-06', 79.70),
  (10009, 'ERNSH', 4, '1998-02-23', 77.92),  (10010, 'ERNSH', 2, '1998-04-07', 30.85);
INSERT INTO order_details VALUES
  (10001, 45.60, 15, 0),    (10002, 18.00, 60, 0), (10003, 25.00, 4, 0),
  (10004, 12.00, 20, 0.10), (10005, 30.00, 5, 0),  (10006, 9.50, 30, 0),
  (10007, 62.50, 20, 0.05), (10008, 40.00, 25, 0), (10009, 21.00, 12, 0),
  (10010, 14.00, 6, 0);
INSERT INTO products VALUES
  (1, 1, 18.00), (2, 1, 19.00), (3, 2, 46.00), (4, 1, 263.50), (5, 1, 4.50),
  (6, 2, 10.00), (7, 2, 21.35), (8, 2, 40.00), (9, 3, 17.45);`;

const SAMPLE_NOTE = "Run in PGlite on the small sample above, not on Northwind: the printed note shows no output for this query.";

/** Handwritten counterpart of content/notes/aggregations/having.md (/notes/having). Converter TS2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:having",
  sourceHash: "9eb4c6c80625",
  title: "HAVING: filter groups, not rows",
  summary: "WHERE filters rows before grouping and cannot see aggregates; HAVING runs after GROUP BY and keeps only the groups whose aggregate condition is true, such as customers with at least two orders.",
  author: "TS2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS2", notes: ["Content: passed. Re-run in PGlite: `aggregate functions are not allowed in WHERE`; alias `n` gives `column \"n\" does not exist`; on a table named orders `HAVING orders > 3` gives `operator does not exist: orders > integer` (margin correct); HAVING COUNT(*) > 50 without GROUP BY returns no rows. Revenue/average walkthrough (1259.625) recomputed. Checks: side-by-side read of the printed source; all printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; gate handwrittenNotes -t note:<ref> passed (PGlite outputs re-run and match); walkthrough and annotation line refs counted; prose error messages re-run in PGlite 0.5.10 (PG 18.6). Visual: static (0 broken/long/crowded), PDF (0 missing headings/code, 0 out-of-page/overlap/blank), DOM 390/1280 light/dark bad: []. Limitation: no screenshots by rule, so pixel-level rendering is unverified."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: two filters at two moments",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Why it matters", "How it works", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "HAVING",
          md: "A filter applied **after `GROUP BY`** has formed groups and computed aggregates. It keeps only the **groups** where the condition is true. If a condition uses `COUNT(*)` or `SUM(...)`, it belongs in `HAVING`.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Row filter, then group filter",
            desc: "Rows pass through WHERE, the row filter, which cannot see aggregates. The kept rows are grouped and aggregated. HAVING, the group filter, then keeps whole groups. SELECT, ORDER BY and LIMIT come after.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "rows", label: "rows", sub: "FROM", shape: "db" },
              { id: "where", label: "WHERE", sub: "row filter", shape: "diamond", tone: "definition" },
              { id: "group", label: "GROUP BY", sub: "+ aggregates" },
              { id: "having", label: "HAVING", sub: "group filter", shape: "diamond", tone: "warning" },
              { id: "select", label: "SELECT", sub: "then ORDER BY, LIMIT", tone: "result" },
            ],
            edges: [
              { from: "rows", to: "where" },
              { from: "where", to: "group", label: "kept rows" },
              { from: "group", to: "having", label: "groups" },
              { from: "having", to: "select", label: "kept groups" },
            ],
            notes: [
              { target: "where", md: "Runs **before** grouping: cannot see aggregates.", side: "bottom" },
              { target: "having", md: "Runs **after**: may use aggregates and grouped columns only.", side: "bottom" },
            ],
          },
        },
        {
          type: "code",
          lang: "text",
          code: `rows ──WHERE──▶ kept rows ──GROUP BY──▶ groups + aggregates ──HAVING──▶ kept groups ──▶ SELECT
         (row filter)                                         (group filter)`,
          caption: "The printed note's visual explanation.",
        },
        {
          type: "margin",
          tone: "warning",
          md: "**Why it matters:** \"customers with at least 2 orders\" is a **group-level** filter. Interviewers check that you know `WHERE COUNT(*) > 3` is an **error**.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "2",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT group_col, aggregate(expr)
FROM table_name
WHERE row_condition
GROUP BY group_col
HAVING aggregate_condition;`,
          annotations: [
            { line: 3, note: "Row condition: no aggregates allowed." },
            { line: 5, note: "Group condition: aggregates and grouped columns only." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Simple and intermediate examples",
      kicker: "3",
      covers: ["Simple examples", "Intermediate examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT country, COUNT(*) AS customers
FROM customers
GROUP BY country
HAVING COUNT(*) >= 5
ORDER BY customers DESC;`,
          caption: "Countries with at least 5 customers (printed example).",
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              columns: ["customer_id", "orders"],
              rows: [["ALFKI", 3], ["ANTON", 2], ["BERGS", 1], ["ERNSH", 4]],
              highlightRows: [2],
              tone: "warning",
              caption: "after GROUP BY customer_id: one row per customer",
            },
          ],
          op: "HAVING COUNT(*) >= 2",
          opLang: "sql",
          output: { type: "table", columns: ["customer_id", "orders"], rows: [["ERNSH", "4"], ["ALFKI", "3"], ["ANTON", "2"]], tone: "result" },
          caption: "BERGS (1 order) is dropped as a **whole group**. Output is the real result of the example below.",
        },
        {
          type: "example",
          example: {
            title: "Customers with at least 2 orders",
            lang: "sql",
            setup: SETUP,
            code: `SELECT customer_id, COUNT(*) AS orders
FROM orders
GROUP BY customer_id
HAVING COUNT(*) >= 2
ORDER BY orders DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "orders"], rows: [["ERNSH", "4"], ["ALFKI", "3"], ["ANTON", "2"]] },
            walkthrough: [
              { lines: [3, 3], md: "Four groups, one per customer." },
              { lines: [4, 4], md: "Keep groups with 2 or more rows: BERGS drops out." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "WHERE and HAVING together",
            lang: "sql",
            setup: SETUP,
            code: `SELECT customer_id, COUNT(*) AS orders_1998
FROM orders
WHERE order_date >= DATE '1998-01-01'
GROUP BY customer_id
HAVING COUNT(*) >= 2
ORDER BY orders_1998 DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "orders_1998"], rows: [["ERNSH", "3"], ["ALFKI", "2"]] },
            walkthrough: [
              { lines: [3, 3], md: "`WHERE` keeps only 1998 orders, **before** grouping." },
              { lines: [5, 5], md: "`HAVING` keeps customers with 2 or more of them: ANTON has one 1998 order and drops out." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "The HAVING aggregate need not be selected",
            lang: "sql",
            setup: SETUP,
            code: `SELECT category_id
FROM products
GROUP BY category_id
HAVING AVG(unit_price) > 30;`,
            run: "pglite",
            output: { kind: "table", columns: ["category_id"], rows: [["1"]] },
            walkthrough: [
              { lines: [4, 4], md: "`AVG(unit_price)` is computed per group only for the filter; category 1 averages 76.25, the others stay under 30." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: compare with a global value",
      kicker: "4",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Each group vs the average",
            desc: "The inner subquery sums revenue per customer. The scalar subquery around it averages those sums into one number. The outer query also sums revenue per customer, and HAVING keeps the customers whose sum is above that one number.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "inner", label: "t: revenue", sub: "per customer" },
              { id: "avg", label: "AVG(t.rev)", sub: "one number", tone: "definition" },
              { id: "outer", label: "outer GROUP BY", sub: "revenue per customer" },
              { id: "hav", label: "HAVING sum > avg", shape: "diamond", tone: "warning" },
              { id: "out", label: "above-average", sub: "customers", tone: "result" },
            ],
            edges: [
              { from: "inner", to: "avg" },
              { from: "avg", to: "hav" },
              { from: "outer", to: "hav" },
              { from: "hav", to: "out" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Customers above the average customer revenue",
            lang: "sql",
            setup: SETUP,
            code: `SELECT o.customer_id,
       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue
FROM orders o
JOIN order_details od ON od.order_id = o.order_id
GROUP BY o.customer_id
HAVING SUM(od.unit_price * od.quantity * (1 - od.discount)) >
       (SELECT AVG(t.rev)
        FROM (SELECT SUM(d.unit_price * d.quantity * (1 - d.discount)) AS rev
              FROM orders o2
              JOIN order_details d ON d.order_id = o2.order_id
              GROUP BY o2.customer_id) t)
ORDER BY revenue DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "revenue"], rows: [["ERNSH", "2523.50"], ["ALFKI", "1864.00"]] },
            walkthrough: [
              { lines: [8, 11], md: "Inner query: revenue per customer (ALFKI 1864, ANTON 366, BERGS 285, ERNSH 2523.5)." },
              { lines: [7, 7], md: "Scalar subquery: their average, 1259.625." },
              { lines: [6, 6], md: "Keep each customer whose own sum is above it." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT employee_id, COUNT(*) AS orders, ROUND(AVG(freight), 2) AS avg_freight
FROM orders
WHERE employee_id IS NOT NULL
GROUP BY employee_id
HAVING COUNT(*) >= 10 AND AVG(freight) > 20;`,
          caption: "Several conditions on different aggregates (printed example, Northwind).",
          annotations: [
            { line: 5, note: "Combine group conditions with `AND` / `OR`, like a `WHERE`." },
          ],
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real-world uses",
      kicker: "5",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "bullets",
          style: "dot",
          items: [
            "**No `SELECT` aliases in `HAVING`**: repeat the expression. MySQL allows the alias; standard SQL does not.",
            "**`HAVING` without `GROUP BY`** is allowed: the whole table becomes one group.",
            "`FILTER (WHERE ...)` works inside aggregates used in `HAVING`.",
          ],
        },
        {
          type: "example",
          example: {
            title: "HAVING without GROUP BY",
            lang: "sql",
            setup: SETUP,
            code: `SELECT COUNT(*) AS orders
FROM orders
HAVING COUNT(*) > 5;`,
            run: "pglite",
            output: { kind: "table", columns: ["orders"], rows: [["10"]] },
            walkthrough: [
              { lines: [3, 3], md: "The whole table is one group of 10 rows, so one row comes back. With `> 50` the same query returns **no rows** (checked in PGlite)." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Duplicate emails:** `GROUP BY email HAVING COUNT(*) > 1`.",
            "**Managers:** employees with at least one direct report (query below).",
            "**Key accounts:** customers whose lifetime revenue exceeds a threshold.",
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT reports_to AS manager_id, COUNT(*) AS direct_reports
FROM employees
WHERE reports_to IS NOT NULL
GROUP BY reports_to
HAVING COUNT(*) >= 1;`,
          caption: "Managers and their direct reports (printed example).",
          annotations: [
            { line: 3, note: "Row filter: employees with no manager are dropped before grouping." },
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "6",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Wrong: aggregate in WHERE",
            tone: "warning",
            blocks: [
              { type: "code", lang: "sql", code: "SELECT customer_id FROM orders WHERE COUNT(*) > 3 GROUP BY customer_id;" },
              { type: "prose", md: "`ERROR: aggregate functions are not allowed in WHERE` (checked in PGlite)." },
            ],
          },
          right: {
            title: "Right: aggregate in HAVING",
            tone: "result",
            blocks: [
              { type: "code", lang: "sql", code: "SELECT customer_id FROM orders GROUP BY customer_id HAVING COUNT(*) > 3;" },
              { type: "prose", md: "`WHERE` runs before groups exist; `HAVING` runs after." },
            ],
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "A **plain row filter in `HAVING`**: it works but filters late, after grouping all rows.",
            "A **`SELECT` alias in `HAVING`** in PostgreSQL: with alias `n`, `HAVING n > 3` fails with `column \"n\" does not exist` (checked in PGlite).",
            "Forgetting that `COUNT(col)` **ignores NULLs** while `COUNT(*)` does not.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "7",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "Move **every non-aggregate condition into `WHERE`**: fewer rows reach the grouping step.",
            "`HAVING` itself is cheap; the **cost is in the aggregation** before it.",
            "For \"exists at least one\" checks, **`EXISTS`** can beat `GROUP BY ... HAVING COUNT(*) >= 1`.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: [
        "Interview questions",
        "What is the difference between WHERE and HAVING?",
        "Can you use HAVING without GROUP BY?",
        "Why does HAVING orders > 3 fail in PostgreSQL?",
        "How do you find duplicate values?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "WHERE vs HAVING?", md: "`WHERE` filters **individual rows before grouping** and cannot use aggregates. `HAVING` filters **groups after aggregation** and can." },
            { title: "HAVING without GROUP BY?", md: "Yes. The whole result is **one group**: `SELECT COUNT(*) FROM orders HAVING COUNT(*) > 50` returns **one row or none**." },
            { title: "Why does HAVING orders > 3 fail in PostgreSQL?", md: "`HAVING` is evaluated **before `SELECT`**, so the alias does not exist yet. Repeat `COUNT(*)`." },
            { title: "How do you find duplicate values?", md: "`SELECT col, COUNT(*) FROM t GROUP BY col HAVING COUNT(*) > 1`." },
          ],
        },
        {
          type: "margin",
          tone: "advanced",
          md: "On a table that is itself named `orders`, `HAVING orders > 3` fails with a different message, `operator does not exist: orders > integer`: the name resolves to the **table's row**, not to the alias (checked in PGlite).",
        },
      ],
    },
  ],
  takeaways: [
    "`WHERE` = row filter, before grouping.",
    "`HAVING` = group filter, after aggregation.",
    "Aggregates are not allowed in `WHERE`.",
    "No `SELECT` aliases in `HAVING` in PostgreSQL.",
    "Put non-aggregate filters in `WHERE` for speed.",
    "`HAVING` without `GROUP BY` treats the table as one group.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
