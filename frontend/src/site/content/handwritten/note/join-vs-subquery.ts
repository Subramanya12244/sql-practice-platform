import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/joins/join-vs-subquery.md (/notes/join-vs-subquery). Converter TS4. */
const NW = "DROP TABLE IF EXISTS customers, orders, products, order_details CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, country text);\nINSERT INTO customers VALUES\n  ('ALFKI', 'Alfreds Futterkiste', 'Germany'),\n  ('ANATR', 'Ana Trujillo Emparedados', 'Mexico'),\n  ('FISSA', 'FISSA Fabrica Inter. Salchichas', 'Spain'),\n  ('PARIS', 'Paris specialites', 'France');\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, employee_id int, ship_via int, order_date date);\nINSERT INTO orders VALUES\n  (10643, 'ALFKI', 6, 1, '1997-08-25'),\n  (10692, 'ALFKI', 4, 2, '1997-10-03'),\n  (10308, 'ANATR', 7, 3, '1996-09-18');\nCREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int, unit_price numeric);\nINSERT INTO products VALUES\n  (1, 'Chai', 1, 18), (2, 'Chang', 1, 19), (3, 'Aniseed Syrup', 2, 10), (4, 'Ikura', 8, 31);\nCREATE TABLE order_details (order_id int, product_id int, unit_price numeric, quantity int, discount real);\nINSERT INTO order_details VALUES\n  (10643, 1, 18, 15, 0.25), (10643, 2, 19, 21, 0.25), (10692, 3, 10, 20, 0), (10308, 1, 18, 1, 0);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:join-vs-subquery",
  sourceHash: "a44d7167298e",
  title: "JOIN vs subquery: choose by what you need back",
  summary: "When to use a JOIN, a semi-join (EXISTS/IN), an anti-join (NOT EXISTS) or a scalar subquery, how PostgreSQL rewrites them into join plans, and why a join repeats rows while EXISTS never does.",
  author: "TS4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS4", notes: ["Content: passed. Sample outputs (19.5 avg, 359.875 avg revenue, ALFKI 701.75) re-computed; first example labels the 4-customer sample; diagrams match the printed decision table.","Checks: printed source read side by side; covers headings all taught; Quick revision = takeaways; source code verbatim; gate handwrittenNotes 254/254 passed (every pglite output re-run); site figures re-run in PGlite 0.5.10 (PG 18.6) on the WHOLE public/data/northwind.sql; walkthrough/annotation lines checked; static (0 broken/long/crowded), PDF (0 missing headings/code lines, 0 out-of-page/overlaps/blank) and lead DOM scan 390/1280 light/dark (bad: []) clean. Limitation: no screenshots, so edge routing/visual density is judged from spec + engine layout code only."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: what do you need back?",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Pick the form by the question",
            provenance: "conceptual",
            direction: "right",
            desc: "Ask what you need from the other table. Columns from it: JOIN, which repeats rows per match. Only whether a match exists: EXISTS or IN, a semi-join. Only rows with no match: NOT EXISTS or LEFT JOIN IS NULL, an anti-join. One value per row: a scalar subquery or a join to an aggregate.",
            nodes: [
              { id: "q", label: "need from table b?", shape: "diamond" },
              { id: "join", label: "JOIN", sub: "repeats per match", tone: "warning" },
              { id: "semi", label: "EXISTS / IN", sub: "semi-join, no repeats", tone: "result" },
              { id: "anti", label: "NOT EXISTS", sub: "or LEFT JOIN IS NULL", tone: "result" },
              { id: "scalar", label: "scalar subquery", sub: "or join to aggregate", tone: "definition" },
            ],
            edges: [
              { from: "q", to: "join", label: "its columns" },
              { from: "q", to: "semi", label: "has at least one" },
              { from: "q", to: "anti", label: "has none" },
              { from: "q", to: "scalar", label: "one value per row" },
            ],
          },
        },
        {
          type: "comparison",
          title: "The printed decision table",
          rowHeader: "Need",
          columns: [{ title: "Best form", tone: "result" }, { title: "Duplicates?" }],
          rows: [
            { label: "Columns from both tables", cells: ["`JOIN`", "yes, per match"] },
            { label: "\"Has at least one\"", cells: ["`EXISTS` / `IN`", "no"] },
            { label: "\"Has none\"", cells: ["`NOT EXISTS` / `LEFT JOIN ... IS NULL`", "no"] },
            { label: "One value per row", cells: ["scalar subquery / join to aggregate", "no"] },
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How PostgreSQL plans them",
      kicker: "2",
      layout: "two-col",
      covers: ["Why it matters", "How it works", "Syntax"],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "JOIN", md: "Combines rows; columns from both tables; one-to-many matches **repeat** rows." },
            { term: "Semi-join", md: "`EXISTS`, `IN`: keeps rows with **at least one** match; never duplicates.", tone: "result" },
            { term: "Anti-join", md: "`NOT EXISTS`, `LEFT JOIN ... IS NULL`: keeps rows with **no** match.", tone: "result" },
            { term: "Scalar subquery", md: "Returns **one value**, usable as a column or in a comparison.", tone: "definition" },
          ],
        },
        {
          type: "callout",
          tone: "definition",
          title: "Rewrites",
          md: "PostgreSQL rewrites `IN (subquery)` and `EXISTS` into **semi-joins** and `NOT EXISTS` into **anti-joins**, so they often plan like joins. `NOT IN` **cannot** become an anti-join because of NULL semantics. Correlated scalar subqueries **may run once per outer row**.",
        },
        {
          type: "prose",
          md: "Why it matters: interviewers ask \"rewrite this with a join\" or \"why did your join return duplicates?\". Semantics avoid wrong answers; the planner avoids **myths about speed**.",
        },
        {
          type: "code",
          lang: "sql",
          code: "-- join: need columns from b\nSELECT a.*, b.col FROM a JOIN b ON b.a_id = a.id;\n\n-- semi-join: only test existence\nSELECT a.* FROM a WHERE EXISTS (SELECT 1 FROM b WHERE b.a_id = a.id);\n\n-- anti-join\nSELECT a.* FROM a WHERE NOT EXISTS (SELECT 1 FROM b WHERE b.a_id = a.id);\n\n-- scalar subquery\nSELECT a.*, (SELECT MAX(b.col) FROM b WHERE b.a_id = a.id) FROM a;",
          caption: "The four forms, as printed.",
          annotations: [
            { line: 2, note: "Need `b.col`: join." },
            { line: 5, note: "Only existence: semi-join.", tone: "result" },
            { line: 8, note: "No match: anti-join.", tone: "result" },
            { line: 11, note: "One value per row of `a`.", tone: "definition" },
          ],
        },
      ],
    },
    {
      id: "simple",
      heading: "Simple examples: join repeats, EXISTS does not",
      kicker: "3",
      layout: "wide",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "A join repeats each customer per order",
            lang: "sql",
            setup: NW,
            code: "SELECT COUNT(*) AS join_rows,\n       COUNT(DISTINCT c.customer_id) AS distinct_customers\nFROM customers c\nJOIN orders o ON o.customer_id = c.customer_id;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 2], md: "3 joined rows, but only 2 distinct customers: ALFKI has two orders." },
              { lines: [4, 4], md: "One-to-many join: one row per matching order." },
            ],
            outputNote: "Source queries as printed, run on four sample customers and three orders (not the full Northwind data).",
            output: { kind: "table", columns: ["join_rows", "distinct_customers"], rows: [["3", "2"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "EXISTS returns each customer once",
            lang: "sql",
            setup: NW,
            code: "SELECT c.customer_id, c.company_name\nFROM customers c\nWHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)\nORDER BY c.customer_id\nLIMIT 5;",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "Semi-join: ALFKI passes once, however many orders it has. No `DISTINCT` needed." }],
            output: { kind: "table", columns: ["customer_id", "company_name"], rows: [["ALFKI", "Alfreds Futterkiste"], ["ANATR", "Ana Trujillo Emparedados"]] },
          },
        },
      ],
    },
    {
      id: "intermediate",
      heading: "Intermediate: two anti-joins and a benchmark",
      kicker: "4",
      layout: "wide",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "NOT EXISTS",
            blocks: [
              {
                type: "code",
                lang: "sql",
                code: "SELECT p.product_id, p.product_name\nFROM products p\nWHERE NOT EXISTS (SELECT 1 FROM order_details od WHERE od.product_id = p.product_id);",
              },
            ],
          },
          right: {
            title: "LEFT JOIN ... IS NULL",
            blocks: [
              {
                type: "code",
                lang: "sql",
                code: "SELECT p.product_id, p.product_name\nFROM products p\nLEFT JOIN order_details od ON od.product_id = p.product_id\nWHERE od.product_id IS NULL;",
              },
            ],
          },
          verdict: "Two equivalent anti-joins. On the sample rows both return product **4, Ikura**, the one product with no order line.",
        },
        {
          type: "example",
          example: {
            title: "NOT EXISTS anti-join, run",
            lang: "sql",
            setup: NW,
            code: "SELECT p.product_id, p.product_name\nFROM products p\nWHERE NOT EXISTS (SELECT 1 FROM order_details od WHERE od.product_id = p.product_id);",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "Keep a product only when no `order_details` row references it." }],
            output: { kind: "table", columns: ["product_id", "product_name"], rows: [["4", "Ikura"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "Compare with an overall aggregate",
            lang: "sql",
            setup: NW,
            code: "SELECT product_name, unit_price\nFROM products\nWHERE unit_price > (SELECT AVG(unit_price) FROM products)\nORDER BY unit_price DESC\nLIMIT 5;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 3], md: "The scalar subquery returns one number: the average price (19.5 on the sample)." },
              { lines: [4, 5], md: "Most expensive first." },
            ],
            output: { kind: "table", columns: ["product_name", "unit_price"], rows: [["Ikura", "31"]] },
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: correlated subquery vs join to an aggregate",
      kicker: "5",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Same result, different work",
            provenance: "conceptual",
            direction: "right",
            desc: "Correlated form: for each customer, run MAX(order_date) over that customer's orders. Join form: group orders once by customer into lo, then LEFT JOIN customers to lo. Both return the latest order date or NULL.",
            nodes: [
              { id: "c", label: "customers c" },
              { id: "corr", label: "MAX per outer row", sub: "may run per customer", tone: "warning" },
              { id: "agg", label: "lo: GROUP BY", sub: "aggregates once", tone: "result" },
              { id: "out", label: "customer_id, last_order", tone: "definition" },
            ],
            edges: [
              { from: "c", to: "corr", label: "correlated" },
              { from: "corr", to: "out" },
              { from: "c", to: "agg", label: "LEFT JOIN" },
              { from: "agg", to: "out" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Latest order: correlated scalar subquery",
            lang: "sql",
            setup: NW,
            code: "SELECT c.customer_id,\n       (SELECT MAX(o.order_date) FROM orders o WHERE o.customer_id = c.customer_id) AS last_order\nFROM customers c\nORDER BY c.customer_id\nLIMIT 5;",
            run: "pglite",
            walkthrough: [{ lines: [2, 2], md: "Correlated on `c.customer_id`: evaluated for each customer; NULL when there is no order." }],
            output: {
              kind: "table",
              columns: ["customer_id", "last_order"],
              rows: [["ALFKI", "1997-10-03"], ["ANATR", "1996-09-18"], ["FISSA", null], ["PARIS", null]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Latest order: join to a grouped derived table",
            lang: "sql",
            setup: NW,
            code: "SELECT c.customer_id, lo.last_order\nFROM customers c\nLEFT JOIN (SELECT customer_id, MAX(order_date) AS last_order\n           FROM orders GROUP BY customer_id) lo\n  ON lo.customer_id = c.customer_id\nORDER BY c.customer_id\nLIMIT 5;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 4], md: "`lo` aggregates orders once, one row per customer." },
              { lines: [5, 5], md: "`LEFT JOIN` keeps customers with no orders (NULL), matching the subquery form." },
            ],
            output: {
              kind: "table",
              columns: ["customer_id", "last_order"],
              rows: [["ALFKI", "1997-10-03"], ["ANATR", "1996-09-18"], ["FISSA", null], ["PARIS", null]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Revenue above the average customer revenue",
            lang: "sql",
            setup: NW,
            code: "WITH rev AS (\n  SELECT o.customer_id, SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue\n  FROM orders o\n  JOIN order_details od ON od.order_id = o.order_id\n  GROUP BY o.customer_id\n)\nSELECT customer_id, ROUND(revenue::numeric, 2) AS revenue\nFROM rev\nWHERE revenue > (SELECT AVG(revenue) FROM rev)\nORDER BY revenue DESC\nLIMIT 5;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 6], md: "CTE `rev`: one revenue row per customer." },
              { lines: [9, 9], md: "Scalar subquery over the CTE: the average customer revenue (359.875 on the sample)." },
            ],
            output: { kind: "table", columns: ["customer_id", "revenue"], rows: [["ALFKI", "701.75"]] },
          },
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
          type: "bullets",
          style: "cross",
          items: [
            "A **join for an existence test**, then `DISTINCT` to remove duplicates.",
            "`NOT IN` against a **nullable** column.",
            "Correlated scalar subqueries over **large tables** when a single grouped join would do.",
            "Believing \"**subqueries are always slower**\": the planner often produces the same plan.",
          ],
        },
      ],
    },
    {
      id: "in-practice",
      heading: "Real world, PostgreSQL and performance",
      kicker: "7",
      covers: ["Real-world scenarios", "PostgreSQL specifics", "Performance"],
      blocks: [
        {
          type: "comparison",
          title: "Scenario to form",
          rowHeader: "Scenario",
          columns: [{ title: "Form", tone: "result" }],
          rows: [
            { label: "Filter by membership (campaign list)", cells: ["`EXISTS`"] },
            { label: "Show details from the related table", cells: ["`JOIN`"] },
            { label: "Missing records", cells: ["`NOT EXISTS`"] },
            { label: "Benchmarks (vs average, vs max)", cells: ["Scalar subquery or window function"] },
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "`IN`/`EXISTS` are **flattened into semi-joins**; `NOT EXISTS` into **anti-joins**.",
            "`NOT IN (subquery)` returns **no rows** if the subquery yields any NULL, and is planned less efficiently.",
            "A scalar subquery returning more than one row raises *more than one row returned by a subquery used as an expression*.",
            "Since PostgreSQL 12, CTEs referenced once are **inlined** unless marked `MATERIALIZED`.",
          ],
        },
        {
          type: "callout",
          tone: "tip",
          title: "Performance",
          md: "Semi- and anti-joins **stop at the first match**, so they can beat a join plus `DISTINCT`. A correlated subquery may run per outer row: fine for small outer sets with an index on the correlation column; a grouped join scales better for large ones. Compare with `EXPLAIN ANALYZE`.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: [
        "Interview questions",
        "When should you use EXISTS instead of JOIN?",
        "Is a subquery slower than a join?",
        "Why prefer NOT EXISTS over NOT IN?",
        "How do you rewrite a correlated scalar subquery as a join?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "EXISTS instead of JOIN?",
              md: "When you only need to **test that a related row exists**. `EXISTS` never duplicates outer rows and can stop at the first match.",
            },
            {
              title: "Is a subquery slower than a join?",
              md: "**Not inherently.** PostgreSQL often turns `IN`/`EXISTS` into the same semi-join plan. Check `EXPLAIN`.",
            },
            {
              title: "Why NOT EXISTS over NOT IN?",
              md: "`NOT IN` returns **no rows** if the subquery contains a NULL. `NOT EXISTS` handles NULLs correctly and plans as an anti-join.",
            },
            {
              title: "Correlated scalar subquery as a join?",
              md: "Aggregate the inner table **by the correlation key** in a derived table, then `LEFT JOIN` it on that key.",
            },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Need columns from the other table: `JOIN`.",
    "Need only existence: `EXISTS` / `IN` (semi-join).",
    "Need absence: `NOT EXISTS` or `LEFT JOIN ... IS NULL`.",
    "Avoid `NOT IN` with nullable columns.",
    "Correlated scalar subquery = join to a grouped derived table.",
    "Measure with `EXPLAIN ANALYZE`, do not guess.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
