import { defineHandwrittenNote } from "../../../lib/dual/types";

/** 13 orders for six customers (ERNSH 4, QUICK 3, ALFKI 2, ANTON 2, ANATR 1, BERGS 1), one line each, Northwind column types. */
const SETUP = `CREATE TABLE orders (order_id int, customer_id text, order_date date);
CREATE TABLE order_details (order_id int, unit_price numeric(10, 2), quantity int, discount real);
CREATE TABLE products (product_id int, category_id int, unit_price numeric(10, 2));
INSERT INTO orders VALUES
  (10643, 'ALFKI', '1997-08-25'), (10692, 'ALFKI', '1997-10-03'), (10308, 'ANATR', '1996-09-18'),
  (10365, 'ANTON', '1996-11-27'), (10507, 'ANTON', '1997-04-15'), (10278, 'BERGS', '1996-08-12'),
  (10258, 'ERNSH', '1996-07-17'), (10263, 'ERNSH', '1996-07-23'), (10351, 'ERNSH', '1996-11-11'),
  (10368, 'ERNSH', '1996-11-29'), (10285, 'QUICK', '1996-08-01'), (10294, 'QUICK', '1996-08-30'),
  (10313, 'QUICK', '1996-09-24');
INSERT INTO order_details VALUES
  (10643, 45.60, 15, 0.25), (10692, 43.90, 20, 0),    (10308, 29.60, 3, 0),
  (10365, 16.80, 24, 0),    (10507, 15.00, 15, 0.15), (10278, 15.50, 16, 0),
  (10258, 15.20, 50, 0.2),  (10263, 14.40, 60, 0.25), (10351, 21.08, 20, 0.05),
  (10368, 8.00, 5, 0.1),    (10285, 14.40, 45, 0.2),  (10294, 13.90, 15, 0),
  (10313, 36.80, 12, 0);
INSERT INTO products VALUES (1, 1, 18.00), (2, 1, 19.00), (24, 1, 4.50), (3, 2, 10.00);`;

const SAMPLE_NOTE = "Run in PGlite on the small sample above (made-up rows, Northwind column types), not on Northwind: the printed note shows no output for this query.";

/** Handwritten counterpart of content/notes/ctes/cte.md (/notes/cte). Converter TS2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:cte",
  sourceHash: "de742e8319ad",
  title: "CTE: name a query, then use it like a table",
  summary: "A Common Table Expression (WITH name AS (query)) is a named result set that exists only for the one statement that follows it, turning nested queries into readable top-down steps that can be referenced more than once.",
  author: "TS2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS2", notes: ["Content: passed. Average in walkthrough (863.88) recomputed; data-modifying CTE runs on a throw-away sample with the printed transaction advice. Checks: side-by-side read of the printed source; all printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; gate handwrittenNotes -t note:<ref> passed (PGlite outputs re-run and match); walkthrough and annotation line refs counted; prose error messages re-run in PGlite 0.5.10 (PG 18.6). Visual: static (0 broken/long/crowded), PDF (0 missing headings/code, 0 out-of-page/overlap/blank), DOM 390/1280 light/dark bad: []. Limitation: no screenshots by rule, so pixel-level rendering is unverified."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: a named step inside one statement",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Common Table Expression",
          md: "A **temporary named result set** defined with `WITH name AS (query)`. It exists **only for the single statement** that follows it, and turns a nested query into a **sequence of readable steps**.",
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "Long analytics queries become **top-to-bottom steps** instead of nested subqueries.",
            "The same intermediate result can be **referenced more than once**.",
            "Interviewers expect CTEs for **\"aggregate, then filter or rank\"** problems.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: build, read, discard",
      kicker: "2",
      covers: ["How it works", "Visual explanation"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Life of a CTE in one statement",
            desc: "PostgreSQL evaluates the query inside WITH, either inlined into the main query or as a materialized result. The main query reads the CTE as if it were a table. When the statement ends, the CTE is gone; nothing is stored.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "with", label: "WITH name AS (…)", tone: "definition" },
              { id: "eval", label: "evaluate", sub: "inline or materialized", shape: "diamond" },
              { id: "main", label: "main query", sub: "reads it like a table" },
              { id: "end", label: "statement ends", sub: "CTE gone, nothing stored", tone: "warning", shape: "pill" },
            ],
            edges: [
              { from: "with", to: "eval", label: "1" },
              { from: "eval", to: "main", label: "2" },
              { from: "main", to: "end", label: "3" },
            ],
          },
        },
        {
          type: "code",
          lang: "text",
          code: `WITH customer_revenue AS ( ...GROUP BY... )   -- step 1: build named result
     |
     v
SELECT ... FROM customer_revenue              -- step 2: query it like a table
WHERE revenue > (SELECT AVG(...) FROM customer_revenue)`,
          caption: "The printed note's visual explanation: the same CTE is read twice in step 2.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "3",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `WITH cte_name (optional_col1, optional_col2) AS (
    SELECT ...
)
SELECT ...
FROM cte_name;`,
          annotations: [
            { line: 1, note: "Optional column list renames the CTE's output columns." },
            { line: 3, note: "No semicolon here: CTE and main query are **one statement**." },
            { line: 5, note: "Read it like a table." },
          ],
        },
      ],
    },
    {
      id: "simple",
      heading: "Simple examples",
      kicker: "4",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Revenue per customer as a named step",
            lang: "sql",
            setup: SETUP,
            code: `WITH customer_revenue AS (
    SELECT o.customer_id,
           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue
    FROM orders o
    JOIN order_details od ON od.order_id = o.order_id
    GROUP BY o.customer_id
)
SELECT customer_id, ROUND(revenue::numeric, 2) AS revenue
FROM customer_revenue
ORDER BY revenue DESC
LIMIT 5;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["customer_id", "revenue"],
              rows: [["ERNSH", "1692.52"], ["ALFKI", "1391.00"], ["QUICK", "1168.50"], ["ANTON", "594.45"], ["BERGS", "248.00"]],
            },
            walkthrough: [
              { lines: [1, 7], md: "Step 1: one revenue row per customer." },
              { lines: [8, 11], md: "Step 2: round, sort and keep the top 5 (ANATR, the sixth, is cut)." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "Column names listed after the CTE name",
            lang: "sql",
            setup: SETUP,
            code: `WITH order_counts (customer_id, n_orders) AS (
    SELECT customer_id, COUNT(*) FROM orders GROUP BY customer_id
)
SELECT * FROM order_counts WHERE n_orders >= 3 ORDER BY n_orders DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "n_orders"], rows: [["ERNSH", "4"], ["QUICK", "3"]] },
            walkthrough: [
              { lines: [1, 1], md: "The list names the unnamed `COUNT(*)` column `n_orders`." },
              { lines: [4, 4], md: "The main query filters on that name." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "intermediate",
      heading: "Intermediate: read the CTE twice",
      kicker: "5",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Customers above the average customer revenue",
            lang: "sql",
            setup: SETUP,
            code: `WITH customer_revenue AS (
    SELECT o.customer_id,
           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue
    FROM orders o
    JOIN order_details od ON od.order_id = o.order_id
    GROUP BY o.customer_id
)
SELECT customer_id, ROUND(revenue::numeric, 2) AS revenue
FROM customer_revenue
WHERE revenue > (SELECT AVG(revenue) FROM customer_revenue)
ORDER BY revenue DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "revenue"], rows: [["ERNSH", "1692.52"], ["ALFKI", "1391.00"], ["QUICK", "1168.50"]] },
            walkthrough: [
              { lines: [9, 10], md: "`customer_revenue` is read **twice**: once for the rows, once for the average (about 863.88 on this sample)." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: rank in a CTE, modify data in a CTE",
      kicker: "6",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Latest order per customer",
            desc: "The ranked CTE numbers each customer's orders from newest to oldest with ROW_NUMBER. The outer query keeps rn = 1, which is one row per customer: the latest order.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "ord", label: "orders", shape: "db" },
              { id: "rank", label: "ranked CTE", sub: "ROW_NUMBER per customer", tone: "definition" },
              { id: "filter", label: "WHERE rn = 1", shape: "diamond" },
              { id: "out", label: "latest order", sub: "one per customer", tone: "result" },
            ],
            edges: [
              { from: "ord", to: "rank", label: "newest = 1" },
              { from: "rank", to: "filter" },
              { from: "filter", to: "out" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "CTE plus a window function",
            lang: "sql",
            setup: SETUP,
            code: `WITH ranked AS (
    SELECT customer_id, order_id, order_date,
           ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY order_date DESC, order_id DESC) AS rn
    FROM orders
)
SELECT customer_id, order_id, order_date
FROM ranked
WHERE rn = 1
ORDER BY customer_id
LIMIT 10;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["customer_id", "order_id", "order_date"],
              rows: [["ALFKI", "10692", "1997-10-03"], ["ANATR", "10308", "1996-09-18"], ["ANTON", "10507", "1997-04-15"], ["BERGS", "10278", "1996-08-12"], ["ERNSH", "10368", "1996-11-29"], ["QUICK", "10313", "1996-09-24"]],
            },
            walkthrough: [
              { lines: [3, 3], md: "Numbering restarts per customer; `order_id DESC` breaks same-day ties." },
              { lines: [8, 8], md: "A window result cannot be filtered in the same `SELECT`'s `WHERE`; the CTE makes it a column first." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "A data-modifying CTE (PostgreSQL)",
            lang: "sql",
            setup: SETUP,
            code: `WITH raised AS (
    UPDATE products
    SET unit_price = unit_price * 1.10
    WHERE category_id = 1
    RETURNING product_id, unit_price
)
SELECT COUNT(*) AS products_raised FROM raised;`,
            run: "pglite",
            output: { kind: "table", columns: ["products_raised"], rows: [["3"]] },
            walkthrough: [
              { lines: [2, 4], md: "The `UPDATE` really changes the three category-1 products." },
              { lines: [5, 5], md: "`RETURNING` hands the changed rows to the CTE, so the main query can count or log them." },
            ],
            outputNote: "Run in PGlite on a throw-away 4-product sample. On a real database, wrap it in a transaction when testing, as the printed note advises.",
          },
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real-world uses",
      kicker: "7",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "comparison",
          title: "Inline or materialized?",
          rowHeader: "Case",
          columns: [{ title: "PostgreSQL behaviour" }],
          rows: [
            { label: "Before 12", cells: ["Always materialized: an **optimization fence**"] },
            { label: "12+: non-recursive, referenced once, no side effects", cells: ["**Inlined** into the main query"] },
            { label: "`AS MATERIALIZED (...)`", cells: ["Forced: computed once and stored"] },
            { label: "`AS NOT MATERIALIZED (...)`", cells: ["Forced: inlined"] },
          ],
          note: "PostgreSQL also allows `INSERT`, `UPDATE` and `DELETE` inside `WITH`; standard SQL and many other databases do not.",
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**KPI reports:** per-entity metrics in a CTE, then compare to a benchmark.",
            "**Top-N per group:** rank in a CTE, filter `rn <= N` outside.",
            "**Cleanup scripts:** `DELETE ... RETURNING` inside a CTE to log what was removed.",
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "8",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets",
          style: "cross",
          items: [
            "A **semicolon between the CTE and the main query**: they form one statement.",
            "Expecting the CTE to **exist in the next statement**: use a view or temporary table.",
            "Forgetting **`ORDER BY` in the outer query**: ordering inside a CTE does not guarantee output order.",
            "Referencing a CTE **before it is defined** in a multi-CTE chain.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "9",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "PostgreSQL 12+: **simple CTEs perform like the equivalent subquery**.",
            "A CTE **referenced several times is materialized** by default: it can help (computed once) or hurt (no predicate push-down, no index use on the result).",
            "Check with **`EXPLAIN`**: a **`CTE Scan`** node means materialization.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "10",
      covers: ["Interview questions", "What is a CTE and why use one?", "Is a CTE stored anywhere?", "Is a CTE slower than a subquery?", "What does MATERIALIZED do?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What is a CTE and why use one?", md: "A **named, statement-scoped** result set defined with `WITH`. It improves **readability** and lets you **reuse** an intermediate result." },
            { title: "Is a CTE stored anywhere?", md: "**No.** It lives only for one statement. Use a view or temporary table to persist it." },
            { title: "Is a CTE slower than a subquery?", md: "In PostgreSQL 12+, usually not: single-use CTEs are **inlined**. Before 12 they were always materialized and could block optimizations." },
            { title: "What does MATERIALIZED do?", md: "Forces PostgreSQL to **compute the CTE once and store the result** instead of inlining it." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`WITH name AS (query) SELECT ... FROM name`.",
    "Scope: one statement only.",
    "Can be referenced multiple times in the main query.",
    "PostgreSQL 12+ inlines single-use, side-effect-free CTEs.",
    "`AS MATERIALIZED` / `AS NOT MATERIALIZED` override the planner.",
    "Outer `ORDER BY` controls final order.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
