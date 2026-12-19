import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Sample data: Northwind rows (real column names and values, fewer of them). */
const NW = `CREATE TABLE customers (customer_id varchar(10) PRIMARY KEY, company_name text NOT NULL, contact_name text);
CREATE TABLE products (product_id integer PRIMARY KEY, product_name text NOT NULL, unit_price numeric(10,2),
  discontinued boolean DEFAULT false);
CREATE TABLE orders (order_id integer PRIMARY KEY, customer_id varchar(10) REFERENCES customers, order_date date);
CREATE TABLE order_details (order_id integer REFERENCES orders, product_id integer REFERENCES products,
  unit_price numeric(10,2) NOT NULL, quantity integer NOT NULL, discount real NOT NULL DEFAULT 0,
  PRIMARY KEY (order_id, product_id));
INSERT INTO customers VALUES ('ALFKI', 'Alfreds Futterkiste', 'Maria Anders'), ('ANATR', 'Ana Trujillo Emparedados', 'Ana Trujillo'),
  ('BONAP', 'Bon app''', 'Laurence Lebihan'), ('FISSA', 'FISSA Fabrica Inter. Salchichas', 'Diego Roel'),
  ('PARIS', 'Paris spécialités', 'Marie Bertrand');
INSERT INTO products VALUES (1, 'Chai', 18.00, false), (2, 'Chang', 19.00, false), (5, 'Chef Anton''s Gumbo Mix', 21.35, true),
  (11, 'Queso Cabrales', 21.00, false), (42, 'Singaporean Hokkien Fried Mee', 14.00, true);
INSERT INTO orders VALUES (10248, 'BONAP', '1996-07-04'), (10249, 'ALFKI', '1996-07-05'), (10250, 'ANATR', '1996-08-08'),
  (10251, 'BONAP', '1996-09-08'), (10252, 'ALFKI', '1996-10-09');
INSERT INTO order_details VALUES (10248, 11, 14.00, 12, 0), (10248, 42, 9.80, 10, 0), (10249, 1, 14.40, 9, 0),
  (10250, 2, 15.20, 35, 0.15), (10250, 5, 17.00, 15, 0.15), (10251, 1, 14.40, 6, 0.05), (10252, 11, 16.80, 40, 0.05);`;

/** Like the site's runner: the example runs inside an open transaction (rolled back before the next example). */
const IN_TX = `${NW}
BEGIN;  -- the example runs inside this transaction, as on the site`;

/** Handwritten counterpart of content/notes/advanced-sql/views.md (/notes/views). Converter TS1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:views",
  sourceHash: "7dda9c2ab140",
  title: "Views: a saved query with a name",
  summary: "Plain views as named, stored SELECTs that the planner inlines; stacking views; automatically updatable views and WITH CHECK OPTION; materialized views that store results and need REFRESH; why SELECT * is frozen at creation; and how views compare with CTEs and temp tables.",
  author: "TS1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS1", notes: [
    "Content: passed. Converter points checked: setups end with `BEGIN;` like the site runner (which wraps runs in BEGIN ... ROLLBACK, sqlRunner.ts:262,278); the unordered `WHERE revenue = 0` output is labelled ('whatever PGlite returned'); the EXPLAIN example carries the PGlite tag and its walkthrough states only the general fact (no view node, filter applied to `orders` before the join). Verified in the runs: WITH CHECK OPTION error `new row violates check option for view \"active_products\"`; materialized view stale 5 vs live 6; `SELECT *` view keeps 4 columns after ADD COLUMN; REFRESH CONCURRENTLY with a unique index succeeds. Checks: side-by-side read of content/notes/advanced-sql/views.md; all 6 printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; gate handwrittenNotes -t note:views passed; walkthrough and annotation line refs counted.",
    "Visual: diagram specs read: stacked-views flow follows the data (base tables -> order_line_revenue -> customer_revenue -> query); view vs materialized flow matches the printed sketch. Static: 0 broken/long/crowded. PDF (re-run): 16 pages, 0 missing headings/code, 0 out-of-page/overlap/blank. DOM JSON 390/1280 light/dark: bad []. Limitation: no screenshots by rule, so pixel-level rendering is unverified.",
  ] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: name the query once",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "View", tone: "definition", blocks: [{ type: "prose", md: "A **stored `SELECT` that behaves like a table**. It holds **no data**: each query against it runs the underlying query." }] },
          right: { title: "Materialized view", tone: "advanced", blocks: [{ type: "prose", md: "**Stores the result** and must be **refreshed**. PostgreSQL and Oracle; \"indexed view\" in SQL Server." }] },
          verdict: "The same revenue join appears in dozens of reports. A view lets every query read `FROM customer_revenue` instead of repeating four joins.",
        },
        {
          type: "bullets", style: "check",
          items: [
            "**One definition** of a business metric, reused everywhere.",
            "**Hides complexity and columns** (security: grant on the view, not the tables).",
            "**Stable interface** while base tables change.",
            "Interview favourite: view vs materialized view vs CTE vs temp table.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: inlined at query time",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "bullets", style: "arrow",
          items: [
            "`CREATE VIEW v AS SELECT ...` stores the query text (parsed).",
            "At query time the planner **inlines** the view, so filters on the view can be **pushed into it**.",
            "A **simple view** (one table, no aggregates/DISTINCT/GROUP BY/LIMIT) is automatically **updatable** in PostgreSQL.",
            "`WITH CHECK OPTION` rejects inserts/updates through the view that would fall outside its `WHERE`.",
          ],
        },
        {
          type: "example",
          example: {
            title: "A filter on the view lands on the base table",
            lang: "sql",
            setup: NW,
            code: `CREATE VIEW order_line_revenue AS
SELECT od.order_id, o.customer_id,
       od.unit_price * od.quantity * (1 - od.discount) AS revenue
FROM order_details od JOIN orders o ON o.order_id = od.order_id;
EXPLAIN (COSTS OFF) SELECT * FROM order_line_revenue WHERE customer_id = 'ALFKI';`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["QUERY PLAN"],
              rows: [["Hash Join"], ["  Hash Cond: (od.order_id = o.order_id)"], ["  ->  Seq Scan on order_details od"], ["  ->  Hash"], ["        ->  Seq Scan on orders o"], ["              Filter: ((customer_id)::text = 'ALFKI'::text)"]],
            },
            walkthrough: [{ lines: [5, 5], md: "No \"view\" node in the plan: the definition was inlined, and the `customer_id` filter is applied while scanning `orders`, **before** the join." }],
          },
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
          type: "code", lang: "sql",
          code: `CREATE [OR REPLACE] [TEMP] VIEW view_name AS
SELECT ...;

CREATE MATERIALIZED VIEW mv_name AS SELECT ...;
REFRESH MATERIALIZED VIEW [CONCURRENTLY] mv_name;

DROP VIEW [IF EXISTS] view_name;`,
          caption: "As printed.",
          annotations: [
            { line: 1, note: "`OR REPLACE`: only add columns at the end; no type changes.", tone: "warning" },
            { line: 4, note: "Runs the query once and stores the rows.", tone: "advanced" },
            { line: 5, note: "Re-run it; `CONCURRENTLY` needs a unique index and does not block readers." },
          ],
        },
      ],
    },
    {
      id: "simple-examples",
      heading: "Simple example: define once, query like a table",
      kicker: "4",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "A revenue-per-line view",
            lang: "sql",
            setup: IN_TX,
            code: `CREATE VIEW order_line_revenue AS
SELECT od.order_id, od.product_id, o.customer_id, o.order_date,
       od.unit_price * od.quantity * (1 - od.discount) AS revenue
FROM order_details od
JOIN orders o ON o.order_id = od.order_id;

SELECT customer_id, ROUND(SUM(revenue)::numeric, 2) AS total
FROM order_line_revenue
GROUP BY customer_id
ORDER BY total DESC
LIMIT 5;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "total"], rows: [["ALFKI", "768.00"], ["ANATR", "668.95"], ["BONAP", "348.08"]] },
            walkthrough: [
              { lines: [1, 5], md: "The join and the revenue formula, written once." },
              { lines: [7, 11], md: "Reports now read the view as if it were a table." },
            ],
          },
        },
      ],
    },
    {
      id: "intermediate-examples",
      heading: "Intermediate: views on views",
      kicker: "5",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Stacked views",
            desc: "order_details and orders feed the view order_line_revenue. customers and order_line_revenue feed the view customer_revenue through a LEFT JOIN. The final query reads customer_revenue.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "od", label: "order_details", shape: "db" },
              { id: "o", label: "orders", shape: "db" },
              { id: "olr", label: "order_line_revenue", sub: "view", tone: "definition" },
              { id: "c", label: "customers", shape: "db" },
              { id: "cr", label: "customer_revenue", sub: "view on a view", tone: "advanced" },
              { id: "q", label: "WHERE revenue = 0", sub: "the query", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "od", to: "olr" },
              { from: "o", to: "olr" },
              { from: "olr", to: "cr", label: "LEFT JOIN" },
              { from: "c", to: "cr" },
              { from: "cr", to: "q" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Customers with no revenue, via two views",
            lang: "sql",
            setup: IN_TX,
            code: `CREATE VIEW order_line_revenue AS
SELECT od.order_id, o.customer_id,
       od.unit_price * od.quantity * (1 - od.discount) AS revenue
FROM order_details od JOIN orders o ON o.order_id = od.order_id;

CREATE VIEW customer_revenue AS
SELECT c.customer_id, c.company_name,
       COALESCE(SUM(r.revenue), 0) AS revenue
FROM customers c
LEFT JOIN order_line_revenue r ON r.customer_id = c.customer_id
GROUP BY c.customer_id, c.company_name;

SELECT * FROM customer_revenue WHERE revenue = 0;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "company_name", "revenue"], rows: [["PARIS", "Paris spécialités", "0"], ["FISSA", "FISSA Fabrica Inter. Salchichas", "0"]] },
            walkthrough: [
              { lines: [6, 11], md: "`LEFT JOIN` keeps customers without orders; `COALESCE` turns their NULL sum into 0." },
              { lines: [13, 13], md: "Two customers never ordered. No `ORDER BY`, so the row order is whatever PGlite returned." },
            ],
          },
        },
      ],
    },
    {
      id: "advanced-updatable",
      heading: "Advanced: writing through a view",
      kicker: "6",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Updatable view WITH CHECK OPTION",
            lang: "sql",
            setup: IN_TX,
            code: `CREATE VIEW active_products AS
SELECT product_id, product_name, unit_price, discontinued
FROM products
WHERE discontinued = false
WITH CHECK OPTION;

UPDATE active_products SET unit_price = unit_price + 1
WHERE product_id = 1
RETURNING product_id, product_name, unit_price;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_id", "product_name", "unit_price"], rows: [["1", "Chai", "19.00"]] },
            walkthrough: [
              { lines: [1, 4], md: "One table, no aggregates: automatically updatable." },
              { lines: [7, 9], md: "The update goes through to `products`: Chai 18.00 becomes 19.00. The row still satisfies the view's `WHERE`." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "An update that would leave the view",
            lang: "sql",
            setup: `${NW}
CREATE VIEW active_products AS
SELECT product_id, product_name, unit_price, discontinued
FROM products
WHERE discontinued = false
WITH CHECK OPTION;
CREATE TABLE attempts (attempt text, outcome text);`,
            code: `DO $$
BEGIN
  UPDATE active_products SET discontinued = true WHERE product_id = 1;
EXCEPTION WHEN with_check_option_violation THEN
  INSERT INTO attempts VALUES ('discontinue product 1 via the view', SQLERRM);
END $$;
SELECT * FROM attempts;`,
            run: "pglite",
            output: { kind: "table", columns: ["attempt", "outcome"], rows: [["discontinue product 1 via the view", "new row violates check option for view \"active_products\""]] },
            walkthrough: [{ lines: [3, 3], md: "The changed row would no longer match `discontinued = false`, so `WITH CHECK OPTION` rejects it." }],
          },
        },
      ],
    },
    {
      id: "advanced-materialized",
      heading: "Advanced: materialized views",
      kicker: "7",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Monthly revenue, stored, indexed, refreshed",
            lang: "sql",
            setup: IN_TX,
            code: `CREATE MATERIALIZED VIEW monthly_revenue AS
SELECT DATE_TRUNC('month', o.order_date)::date AS month,
       SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue
FROM orders o JOIN order_details od ON od.order_id = o.order_id
GROUP BY 1;

CREATE UNIQUE INDEX ON monthly_revenue (month);
REFRESH MATERIALIZED VIEW CONCURRENTLY monthly_revenue;

SELECT month, ROUND(revenue::numeric, 2) AS revenue
FROM monthly_revenue ORDER BY month LIMIT 6;`,
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue"], rows: [["1996-07-01", "395.60"], ["1996-08-01", "668.95"], ["1996-09-01", "82.08"], ["1996-10-01", "638.40"]] },
            walkthrough: [
              { lines: [1, 5], md: "The aggregation runs now and its rows are stored." },
              { lines: [7, 7], md: "Index it like a table; the **unique** index is what allows `CONCURRENTLY`." },
              { lines: [8, 8], md: "Recompute without blocking readers." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Stale until refreshed",
            lang: "sql",
            setup: NW,
            code: `CREATE MATERIALIZED VIEW order_count AS SELECT COUNT(*) AS n FROM orders;
CREATE VIEW order_count_live AS SELECT COUNT(*) AS n FROM orders;
INSERT INTO orders VALUES (10253, 'PARIS', '1996-10-10');
SELECT 'materialized (stale)' AS source, n FROM order_count
UNION ALL SELECT 'plain view (live)', n FROM order_count_live;`,
            run: "pglite",
            output: { kind: "table", columns: ["source", "n"], rows: [["materialized (stale)", "5"], ["plain view (live)", "6"]] },
            walkthrough: [
              { lines: [3, 3], md: "A new order arrives after both are created." },
              { lines: [4, 5], md: "The plain view re-runs its query: 6. The materialized view still holds 5 until `REFRESH`." },
            ],
          },
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world scenarios and PostgreSQL specifics",
      kicker: "8",
      layout: "two-col",
      covers: ["Real-world scenarios", "PostgreSQL specifics"],
      blocks: [
        {
          type: "bullets", style: "arrow",
          items: [
            "A **`reporting` schema** of views for BI tools.",
            "**Row/column security**: expose `customers_public` without contact details.",
            "**Materialized views** for expensive dashboards refreshed nightly.",
            "**Renaming/refactoring** tables while keeping old names as views.",
          ],
        },
        {
          type: "bullets", style: "dot",
          items: [
            "Views are expanded by the rule system: **no performance penalty** versus writing the query inline.",
            "`CREATE OR REPLACE VIEW` can only **add columns at the end** and cannot change existing column types.",
            "`REFRESH ... CONCURRENTLY` needs a **unique index** and avoids blocking readers.",
            "`security_barrier` and `security_invoker` (PostgreSQL 15+) control how views interact with row-level security.",
            "Complex views can be made writable with **`INSTEAD OF` triggers**.",
          ],
        },
      ],
    },
    {
      id: "visual",
      heading: "Visual: what happens to a query on a view",
      kicker: "9",
      layout: "wide",
      covers: ["Visual explanation"],
      blocks: [
        {
          type: "code", lang: "text",
          code: `query:  SELECT * FROM customer_revenue WHERE revenue = 0
            |
            v  planner inlines the definition
SELECT ... FROM customers c LEFT JOIN (order_details JOIN orders) ...
GROUP BY ... HAVING/WHERE revenue = 0
            |
            v  runs on base tables every time  (view)
               or reads stored rows           (materialized view)`,
          caption: "As printed.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "View runs, materialized view reads",
            desc: "A query names customer_revenue. For a plain view the planner inlines the definition and runs it on the base tables every time. For a materialized view it reads the stored rows, which are as fresh as the last REFRESH.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "q", label: "SELECT ... FROM", sub: "customer_revenue", shape: "pill" },
              { id: "kind", label: "view kind?", shape: "diamond" },
              { id: "inl", label: "inline definition", sub: "planner", tone: "definition" },
              { id: "base", label: "base tables", sub: "every time", shape: "db" },
              { id: "mv", label: "stored rows", sub: "as of last REFRESH", shape: "db", tone: "advanced" },
            ],
            edges: [
              { from: "q", to: "kind" },
              { from: "kind", to: "inl", label: "view" },
              { from: "inl", to: "base" },
              { from: "kind", to: "mv", label: "materialized" },
            ],
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "10",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "Assuming a view **caches results**. Only materialized views do.",
            "`SELECT *` in a view: PostgreSQL **expands it at creation time**, so new base columns do not appear.",
            "**Deep stacks** of views hiding expensive joins nobody remembers.",
            "Forgetting to **refresh** a materialized view and reporting stale data.",
          ],
        },
        {
          type: "example",
          example: {
            title: "SELECT * is frozen at creation",
            lang: "sql",
            setup: NW,
            code: `CREATE VIEW products_v AS SELECT * FROM products;
ALTER TABLE products ADD COLUMN category_id integer;
SELECT column_name FROM information_schema.columns
WHERE table_name = 'products_v' ORDER BY ordinal_position;`,
            run: "pglite",
            output: { kind: "table", columns: ["column_name"], rows: [["product_id"], ["product_name"], ["unit_price"], ["discontinued"]] },
            walkthrough: [{ lines: [2, 4], md: "`category_id` was added to the table after the view was created; the view still has only the four original columns." }],
          },
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "11",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "A plain view **costs the same as its query**. Optimise the underlying query.",
            "Filters usually **push down** into simple views, but not always through aggregates, window functions or `DISTINCT`.",
            "Materialized views trade **freshness for speed**; index them like tables.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "12",
      covers: [
        "Interview questions",
        "View vs materialized view?",
        "View vs CTE?",
        "Can you update through a view?",
        "What does WITH CHECK OPTION do?",
      ],
      blocks: [
        {
          type: "comparison",
          title: "View vs materialized view vs CTE",
          columns: [{ title: "View" }, { title: "Materialized view" }, { title: "CTE" }],
          rows: [
            { label: "Stores", cells: ["only the query", "the result", "nothing (one statement)"] },
            { label: "Freshness", cells: ["always current", "stale until `REFRESH`", "current"] },
            { label: "Indexable", cells: ["no", "yes", "no"] },
            { label: "Reuse", cells: ["schema object, many queries and users", "schema object", "that statement only"] },
          ],
        },
        {
          type: "steps",
          items: [
            { title: "Can you update through a view?", md: "In PostgreSQL, **yes** for simple single-table views without aggregates, `DISTINCT`, `GROUP BY`, `LIMIT` or set operations. Others need `INSTEAD OF` triggers." },
            { title: "What does WITH CHECK OPTION do?", md: "It **rejects inserts or updates through the view** that would produce rows the view's `WHERE` would not show." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "View = saved query, no data.",
    "Materialized view = saved result, needs `REFRESH`.",
    "Simple views are auto-updatable in PostgreSQL.",
    "`WITH CHECK OPTION` keeps writes inside the view.",
    "`SELECT *` is frozen at creation.",
    "Good for reuse, security and stable interfaces.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
