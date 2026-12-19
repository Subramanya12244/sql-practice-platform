import { defineHandwrittenNote } from "../../../lib/dual/types";

/** 18 orders (ERNSH 6, QUICK 5, SAVEA 3, ALFKI 2, ANTON 1, BERGS 1: average 3) and 11 products in 3 categories. */
const SETUP = `CREATE TABLE orders (order_id int, customer_id text, order_date date);
INSERT INTO orders VALUES
  (10248, 'ERNSH', '1997-01-06'), (10249, 'ERNSH', '1997-01-13'), (10250, 'ERNSH', '1997-01-20'),
  (10251, 'ERNSH', '1997-01-27'), (10252, 'ERNSH', '1997-02-03'), (10253, 'ERNSH', '1997-02-10'),
  (10254, 'QUICK', '1997-02-17'), (10255, 'QUICK', '1997-02-24'), (10256, 'QUICK', '1997-03-03'),
  (10257, 'QUICK', '1997-03-10'), (10258, 'QUICK', '1997-03-17'), (10259, 'SAVEA', '1997-03-24'),
  (10260, 'SAVEA', '1997-03-31'), (10261, 'SAVEA', '1997-04-07'), (10262, 'ALFKI', '1997-04-14'),
  (10263, 'ALFKI', '1997-04-21'), (10264, 'ANTON', '1997-04-28'), (10265, 'BERGS', '1997-05-05');
CREATE TABLE products (product_name text, category_id int, unit_price numeric);
INSERT INTO products VALUES
  ('Chai', 1, 18.00), ('Chang', 1, 19.00), ('Cote de Blaye', 1, 263.50), ('Guarana Fantastica', 1, 4.50),
  ('Aniseed Syrup', 2, 10.00), ('Gumbo Mix', 2, 21.35), ('Cranberry Sauce', 2, 40.00), ('Cajun Seasoning', 2, 22.00),
  ('Pavlova', 3, 17.45), ('Teatime Biscuits', 3, 9.20), ('Marmalade', 3, 81.00);`;

const SAMPLE_NOTE = "Run in PGlite on the small sample above, not on Northwind: the printed note shows no output for this query.";

/** Handwritten counterpart of content/notes/ctes/cte-vs-subquery.md (/notes/cte-vs-subquery). Converter TS2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:cte-vs-subquery",
  sourceHash: "db8849d7ee42",
  title: "CTE vs subquery: same result, different shape",
  summary: "Most CTEs and subqueries are interchangeable: a CTE is named, reusable, reads top-down and can recurse, while a subquery is inline and can be correlated with the outer row; since PostgreSQL 12 a single-use CTE gets the same plan as a derived table.",
  author: "TS2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS2", notes: ["Content: passed. Margin verified in PGlite: a top-level WITH naming outer alias p fails with `missing FROM-clause entry for table \"p\"`; a WITH inside the correlated subquery may use p. Printed subquery forms return the same rows as the CTE runs (ERNSH/QUICK/SAVEA; ERNSH/QUICK). Optional (not defects): the section-5 diagram shows executed values (avg 3, ERNSH, QUICK) but is marked conceptual; the printed performance line 'the planner often rewrites it into a join' is true for EXISTS/IN, but EXPLAIN in PGlite keeps the note's own category-average example as a per-row SubPlan. Checks: side-by-side read of the printed source; all printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; gate handwrittenNotes -t note:<ref> passed (PGlite outputs re-run and match); walkthrough and annotation line refs counted; prose error messages re-run in PGlite 0.5.10 (PG 18.6). Visual: static (0 broken/long/crowded), PDF (0 missing headings/code, 0 out-of-page/overlap/blank), DOM 390/1280 light/dark bad: []. Limitation: no screenshots by rule, so pixel-level rendering is unverified."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: two shapes for the same logic",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Why it matters", "Visual explanation"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "Subquery", md: "A query **nested inside** another query's `SELECT`, `FROM`, `WHERE` or `HAVING`.", tone: "definition" },
            { term: "CTE", md: "A query **named in a `WITH` clause** and referenced by the main statement.", tone: "definition" },
          ],
        },
        {
          type: "comparison",
          title: "Subquery vs CTE at a glance",
          rowHeader: "Aspect",
          columns: [{ title: "Subquery" }, { title: "CTE" }],
          rows: [
            { label: "Readability for many steps", cells: ["Nested, inside-out", "Linear, top-down"] },
            { label: "Reuse in same statement", cells: ["Repeat the text", "Reference by name"] },
            { label: "Correlated with outer row", cells: ["Yes", "No (see the margin note)"] },
            { label: "Recursion", cells: ["No", "`WITH RECURSIVE`"] },
            { label: "PostgreSQL 12+ single use", cells: ["Same plan", "Same plan"] },
          ],
          note: "The printed note's visual explanation, as a grid.",
        },
        {
          type: "margin",
          tone: "highlight",
          md: "**Why it matters:** interviewers ask *\"which would you use and why?\"*; the right form keeps complex queries maintainable; and in **older PostgreSQL** the choice changed the plan.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: plans, reuse, correlation",
      kicker: "2",
      covers: ["How it works"],
      blocks: [
        {
          type: "bullets",
          style: "number",
          items: [
            "A **derived table** (`FROM (subquery) alias`) and a **single-use CTE** produce the **same plan** in PostgreSQL 12+.",
            "A CTE **referenced twice** is computed **once** and reused. **Two identical subqueries** are **planned separately**.",
            "**Correlated** subqueries depend on the outer row. A CTE in the statement's `WITH` cannot see the main query's rows.",
          ],
        },
        {
          type: "margin",
          tone: "advanced",
          md: "Precisely: a **top-level** `WITH` that names the outer alias `p` fails with `missing FROM-clause entry for table \"p\"`. A `WITH` written **inside** a correlated subquery may use `p` (both checked in PGlite).",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax side by side",
      kicker: "3",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `-- Derived-table subquery
SELECT ... FROM (SELECT ... ) AS t WHERE ...;

-- Same logic as a CTE
WITH t AS (SELECT ...)
SELECT ... FROM t WHERE ...;`,
          annotations: [
            { line: 2, note: "Inline: read from the inside out." },
            { line: 5, note: "Named first, then used: read top to bottom." },
          ],
        },
      ],
    },
    {
      id: "simple",
      heading: "Simple examples: one query, two forms",
      kicker: "4",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT customer_id, n_orders
FROM (
    SELECT customer_id, COUNT(*) AS n_orders
    FROM orders
    GROUP BY customer_id
) t
WHERE n_orders >= 3
ORDER BY n_orders DESC;`,
          caption: "Customers with at least 3 orders, as a subquery (printed example). On the sample it returns the same three rows as the CTE below (checked in PGlite).",
        },
        {
          type: "example",
          example: {
            title: "Customers with at least 3 orders, as a CTE",
            lang: "sql",
            setup: SETUP,
            code: `WITH t AS (
    SELECT customer_id, COUNT(*) AS n_orders
    FROM orders
    GROUP BY customer_id
)
SELECT customer_id, n_orders
FROM t
WHERE n_orders >= 3
ORDER BY n_orders DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "n_orders"], rows: [["ERNSH", "6"], ["QUICK", "5"], ["SAVEA", "3"]] },
            walkthrough: [
              { lines: [1, 5], md: "The derived table moves up and gets its name `t` first." },
              { lines: [6, 9], md: "The outer query is unchanged: it reads `t` like a table." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "intermediate",
      heading: "Intermediate: reuse favours a CTE",
      kicker: "5",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One definition, two readers",
            desc: "In the CTE version the per-customer count t is defined once. The main query reads t to list customers, and the AVG subquery reads the same t to compute the average. The subquery version writes the same aggregation twice, as t and t2, and plans each separately.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "ord", label: "orders", shape: "db" },
              { id: "t", label: "t", sub: "count per customer", tone: "definition" },
              { id: "avg", label: "AVG(n_orders)", sub: "reads t: 3" },
              { id: "main", label: "main SELECT", sub: "reads t" },
              { id: "out", label: "n_orders > avg", sub: "ERNSH, QUICK", tone: "result" },
            ],
            edges: [
              { from: "ord", to: "t", label: "once" },
              { from: "t", to: "avg" },
              { from: "t", to: "main" },
              { from: "avg", to: "out" },
              { from: "main", to: "out" },
            ],
            caption: "The average (3) and the result are the real output of the CTE example below.",
          },
        },
        {
          type: "compare",
          left: {
            title: "Subquery: aggregation written twice",
            tone: "warning",
            blocks: [
              {
                type: "code",
                lang: "sql",
                code: `SELECT customer_id, n_orders
FROM (SELECT customer_id, COUNT(*) AS n_orders FROM orders GROUP BY customer_id) t
WHERE n_orders > (
    SELECT AVG(n_orders)
    FROM (SELECT customer_id, COUNT(*) AS n_orders FROM orders GROUP BY customer_id) t2
)
ORDER BY n_orders DESC;`,
                annotations: [
                  { line: 2, note: "Aggregation #1." },
                  { line: 5, note: "Aggregation #2: the same text again." },
                ],
              },
            ],
          },
          right: {
            title: "CTE: written once, read twice",
            tone: "result",
            blocks: [
              {
                type: "code",
                lang: "sql",
                code: `WITH t AS (
    SELECT customer_id, COUNT(*) AS n_orders FROM orders GROUP BY customer_id
)
SELECT customer_id, n_orders
FROM t
WHERE n_orders > (SELECT AVG(n_orders) FROM t)
ORDER BY n_orders DESC;`,
                annotations: [{ line: 6, note: "`t` is reused by name." }],
              },
            ],
          },
          verdict: "Same rows from both on the sample: ERNSH 6, QUICK 5 (checked in PGlite).",
        },
        {
          type: "example",
          example: {
            title: "Customers above the average order count (CTE form)",
            lang: "sql",
            setup: SETUP,
            code: `WITH t AS (
    SELECT customer_id, COUNT(*) AS n_orders FROM orders GROUP BY customer_id
)
SELECT customer_id, n_orders
FROM t
WHERE n_orders > (SELECT AVG(n_orders) FROM t)
ORDER BY n_orders DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "n_orders"], rows: [["ERNSH", "6"], ["QUICK", "5"]] },
            walkthrough: [
              { lines: [6, 6], md: "18 orders over 6 customers: the average is 3, so SAVEA (exactly 3) is not above it." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: correlation and materialization",
      kicker: "6",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Correlated subquery: above its own category average",
            lang: "sql",
            setup: SETUP,
            code: `SELECT p.product_name, p.category_id, p.unit_price
FROM products p
WHERE p.unit_price > (
    SELECT AVG(p2.unit_price)
    FROM products p2
    WHERE p2.category_id = p.category_id
)
ORDER BY p.category_id, p.unit_price DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "category_id", "unit_price"], rows: [["Cote de Blaye", "1", "263.50"], ["Cranberry Sauce", "2", "40.00"], ["Marmalade", "3", "81.00"]] },
            walkthrough: [
              { lines: [6, 6], md: "`p.category_id` comes from the **outer** row: the average is recomputed for each product's category." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "CTE equivalent: precompute all averages, then join",
            lang: "sql",
            setup: SETUP,
            code: `WITH cat_avg AS (
    SELECT category_id, AVG(unit_price) AS avg_price
    FROM products
    GROUP BY category_id
)
SELECT p.product_name, p.category_id, p.unit_price
FROM products p
JOIN cat_avg c ON c.category_id = p.category_id
WHERE p.unit_price > c.avg_price
ORDER BY p.category_id, p.unit_price DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "category_id", "unit_price"], rows: [["Cote de Blaye", "1", "263.50"], ["Cranberry Sauce", "2", "40.00"], ["Marmalade", "3", "81.00"]] },
            walkthrough: [
              { lines: [1, 5], md: "One average **per category**, computed once." },
              { lines: [8, 8], md: "The **join key** replaces the correlation: forget it and every product is compared with every average." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH t AS NOT MATERIALIZED (
    SELECT order_id, customer_id, order_date FROM orders
)
SELECT * FROM t WHERE order_id = 10248;`,
          caption: "Control materialization explicitly (PostgreSQL 12+, printed example).",
          annotations: [{ line: 1, note: "Allows the planner to inline `t`, so `order_id = 10248` can be pushed into the scan." }],
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and when to use which",
      kicker: "7",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "bullets",
          style: "dot",
          items: [
            "PostgreSQL **12+ inlines** CTEs that are **non-recursive, side-effect free and referenced once**. Earlier versions **always materialized** them.",
            "**Multi-referenced** CTEs are **materialized by default**. Use `NOT MATERIALIZED` to allow inlining.",
            "**Data-modifying statements in `WITH`** are PostgreSQL-specific and always run **exactly once**.",
          ],
        },
        {
          type: "comparison",
          title: "Which form, when",
          rowHeader: "Situation",
          columns: [{ title: "Use" }],
          rows: [
            { label: "Short one-off filter", cells: ["Inline `IN (subquery)` or `EXISTS`"] },
            { label: "Multi-step report", cells: ["CTEs, read top to bottom"] },
            { label: "Per-row comparison", cells: ["Correlated subquery, or CTE + join"] },
            { label: "Recursion", cells: ["Only a CTE: `WITH RECURSIVE`"] },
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
            "Claiming CTEs are **always slower or always faster**: in PostgreSQL 12+ it depends on materialization.",
            "Rewriting a correlated subquery as a CTE **without adding the join key**.",
            "Nesting **three or more** subqueries when a CTE chain would read better.",
            "Using a CTE when a simple **`EXISTS`** would be clearest.",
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
          type: "comparison",
          title: "Cost by situation",
          rowHeader: "Situation",
          columns: [{ title: "Effect" }],
          rows: [
            { label: "Single-use CTE", cells: ["No difference in PostgreSQL 12+"] },
            { label: "Multi-use CTE", cells: ["Materialization saves recomputation but **blocks predicate push-down** into the CTE"] },
            { label: "Correlated subquery", cells: ["May run **once per outer row**; the planner often rewrites it into a join. Check `EXPLAIN`."] },
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "10",
      covers: [
        "Interview questions",
        "What is the main difference between a CTE and a subquery?",
        "Are CTEs slower in PostgreSQL?",
        "When must you use a CTE?",
        "When is a subquery the better choice?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Main difference between a CTE and a subquery?", md: "A CTE is **named and defined before** the main query, so it can be **reused** and read linearly. A subquery is **inline** and can be **correlated** with the outer row." },
            { title: "Are CTEs slower in PostgreSQL?", md: "Not since **PostgreSQL 12** for single-use CTEs, which are **inlined**. Multi-referenced CTEs are **materialized**, which can help or hurt." },
            { title: "When must you use a CTE?", md: "For **recursion** (`WITH RECURSIVE`) and for PostgreSQL **data-modifying `WITH`** statements." },
            { title: "When is a subquery the better choice?", md: "Short **`IN` or `EXISTS`** filters and **correlated, per-row** logic." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Same result, different readability.",
    "CTE: named, reusable, top-down, can recurse.",
    "Subquery: inline, can be correlated.",
    "PostgreSQL 12+: single-use CTEs are inlined.",
    "`MATERIALIZED` / `NOT MATERIALIZED` control the plan.",
    "Verify with `EXPLAIN`, not assumptions.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
