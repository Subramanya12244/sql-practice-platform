import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/subqueries/correlated-subqueries.md (/notes/correlated-subqueries). Converter TS4. */
const SUBQ = "DROP TABLE IF EXISTS categories, products, customers, employees, orders, order_details CASCADE;\nCREATE TABLE categories (category_id int PRIMARY KEY, category_name text);\nINSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments'), (8, 'Seafood');\nCREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int, unit_price numeric(10,2), discontinued int);\nINSERT INTO products VALUES\n  (1, 'Chai', 1, 18.00, 0), (2, 'Chang', 1, 19.00, 0), (38, 'Cote de Blaye', 1, 263.50, 0), (43, 'Ipoh Coffee', 1, 46.00, 0),\n  (3, 'Aniseed Syrup', 2, 10.00, 0), (4, 'Chef Anton''s Cajun Seasoning', 2, 22.00, 0), (5, 'Chef Anton''s Gumbo Mix', 2, 21.35, 1),\n  (10, 'Ikura', 8, 31.00, 0), (18, 'Carnarvon Tigers', 8, 62.50, 0), (13, 'Konbu', 8, 6.00, 0);\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, country text);\nINSERT INTO customers VALUES\n  ('ALFKI', 'Alfreds Futterkiste', 'Germany'), ('ANATR', 'Ana Trujillo Emparedados', 'Mexico'),\n  ('BLAUS', 'Blauer See Delikatessen', 'Germany'), ('FISSA', 'FISSA Fabrica Inter. Salchichas', 'Spain'),\n  ('PARIS', 'Paris specialites', 'France');\nCREATE TABLE employees (employee_id int PRIMARY KEY, first_name text, last_name text, title text, country text, reports_to int);\nINSERT INTO employees VALUES\n  (2, 'Andrew', 'Fuller', 'Vice President, Sales', 'USA', NULL),\n  (1, 'Nancy', 'Davolio', 'Sales Representative', 'USA', 2),\n  (5, 'Steven', 'Buchanan', 'Sales Manager', 'UK', 2),\n  (6, 'Michael', 'Suyama', 'Sales Representative', 'UK', 5);\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, employee_id int, order_date date, freight numeric(10,2));\nINSERT INTO orders VALUES\n  (10643, 'ALFKI', 6, '1997-08-25', 29.46), (10692, 'ALFKI', 1, '1997-10-03', 61.02),\n  (10308, 'ANATR', 1, '1996-09-18', 1.61), (10614, 'BLAUS', 5, '1997-07-29', 1.93),\n  (10501, 'BLAUS', 6, '1997-04-09', 8.85);\nCREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10,2), quantity int, discount real);\nINSERT INTO order_details VALUES\n  (10643, 1, 18.00, 15, 0.25), (10643, 38, 263.50, 2, 0.25), (10692, 3, 10.00, 20, 0),\n  (10308, 1, 18.00, 1, 0), (10614, 10, 31.00, 14, 0), (10501, 18, 62.50, 20, 0), (10501, 3, 10.00, 6, 0);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:correlated-subqueries",
  sourceHash: "b78825f6662e",
  title: "Correlated subqueries: one inner result per outer row",
  summary: "How a correlated subquery reads the current outer row to compare each row with its own group, how PostgreSQL runs it as a SubPlan, and when to rewrite it as a JOIN to an aggregate, a window function or LATERAL.",
  author: "TS4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS4", notes: ["Content: passed. Diagram values re-run on whole data (category 1 avg 37.98, Chai 18.00, Cote de Blaye 263.50); sample avg 86.63 and 49.94 correct; printed 'same idea' slip labelled in margin; SubPlan plan re-run.","Checks: printed source read side by side; covers headings all taught; Quick revision = takeaways; source code verbatim; gate handwrittenNotes 254/254 passed (every pglite output re-run); site figures re-run in PGlite 0.5.10 (PG 18.6) on the WHOLE public/data/northwind.sql; walkthrough/annotation lines checked; static (0 broken/long/crowded), PDF (0 missing headings/code lines, 0 out-of-page/overlaps/blank) and lead DOM scan 390/1280 light/dark (bad: []) clean. Limitation: no screenshots, so edge routing/visual density is judged from spec + engine layout code only."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: a subquery per outer row",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "A correlated subquery **references a column of the outer query**, such as `p.category_id`. Logically it is **evaluated again for every outer row**. \"Products priced above **their own** category's average\" needs a different average per row.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One outer row at a time",
            provenance: "real",
            direction: "right",
            desc: "Outer row Chai, category 1, price 18.00. The subquery computes AVG(price) for category 1: 37.98. 18.00 > 37.98 is false, so Chai is dropped. The next outer row, Cote de Blaye at 263.50, uses the same category average and is kept.",
            nodes: [
              { id: "row", label: "outer row: Chai", sub: "cat 1, 18.00" },
              { id: "sub", label: "AVG(price)", sub: "WHERE cat = 1: 37.98", tone: "definition" },
              { id: "test", label: "18.00 > 37.98?", shape: "diamond" },
              { id: "drop", label: "drop Chai", tone: "warning" },
              { id: "next", label: "next: Cote de Blaye", sub: "263.50 > 37.98: keep", tone: "result" },
            ],
            edges: [
              { from: "row", to: "sub", label: "cat = 1" },
              { from: "sub", to: "test" },
              { from: "test", to: "drop", label: "no" },
              { from: "drop", to: "next", label: "next row", style: "dashed" },
            ],
            caption: "The printed trace, redrawn. Values as printed; checked against the site's Northwind dataset (category 1 average 37.98).",
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works and the syntax",
      kicker: "2",
      layout: "two-col",
      covers: ["Why it matters", "How it works", "Syntax"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "The outer query reads a row" },
            { title: "The subquery runs with that row's values", tone: "definition" },
            { title: "The outer WHERE or SELECT uses the result" },
            { title: "The next row repeats", md: "The planner **may** turn this into a join instead." },
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Answers **\"compared with its peers\"** questions directly.",
            "`EXISTS` / `NOT EXISTS` are **almost always correlated**.",
            "Interviewers ask for a **JOIN or window rewrite** and the performance trade-off.",
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT o.col\nFROM outer_table o\nWHERE o.val > (SELECT AVG(i.val)\n               FROM inner_table i\n               WHERE i.group_key = o.group_key);",
          caption: "Syntax, as printed.",
          annotations: [{ line: 5, note: "`o.group_key` comes from the **outer** row: this is the correlation.", tone: "definition" }],
        },
      ],
    },
    {
      id: "simple",
      heading: "Simple example: above the category average",
      kicker: "3",
      layout: "wide",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Products priced above their category's average",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT p.product_name, p.category_id, p.unit_price\nFROM products p\nWHERE p.unit_price > (\n  SELECT AVG(p2.unit_price)\n  FROM products p2\n  WHERE p2.category_id = p.category_id\n)\nORDER BY p.category_id, p.unit_price DESC;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 7], md: "For each `p`, average the prices of products `p2` in **the same category**." },
              { lines: [6, 6], md: "`p2.category_id = p.category_id`: the inner alias compared with the outer one." },
            ],
            outputNote: "Source queries as printed, run on ten Northwind products in three categories (category 1 average here: 86.63, not the full-data 37.98).",
            output: {
              kind: "table",
              columns: ["product_name", "category_id", "unit_price"],
              rows: [
                ["Cote de Blaye", "1", "263.50"],
                ["Chef Anton's Cajun Seasoning", "2", "22.00"],
                ["Chef Anton's Gumbo Mix", "2", "21.35"],
                ["Carnarvon Tigers", "8", "62.50"],
              ],
            },
          },
        },
      ],
    },
    {
      id: "intermediate",
      heading: "Intermediate: per-row counts and latest rows",
      kicker: "4",
      layout: "wide",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Order count per customer, zeros included",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT c.customer_id,\n       (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.customer_id) AS order_count\nFROM customers c\nORDER BY order_count, c.customer_id\nLIMIT 5;",
            run: "pglite",
            walkthrough: [{ lines: [2, 2], md: "`COUNT(*)` over no rows is **0**, so FISSA and PARIS get 0 without a LEFT JOIN." }],
            output: {
              kind: "table",
              columns: ["customer_id", "order_count"],
              rows: [["FISSA", "0"], ["PARIS", "0"], ["ANATR", "1"], ["ALFKI", "2"], ["BLAUS", "2"]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Latest order for each customer",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT o.customer_id, o.order_id, o.order_date\nFROM orders o\nWHERE o.order_date = (\n  SELECT MAX(o2.order_date) FROM orders o2 WHERE o2.customer_id = o.customer_id\n)\nORDER BY o.customer_id\nLIMIT 5;",
            run: "pglite",
            walkthrough: [{ lines: [3, 5], md: "Keep the order whose date equals that customer's `MAX(order_date)`." }],
            output: {
              kind: "table",
              columns: ["customer_id", "order_id", "order_date"],
              rows: [["ALFKI", "10692", "1997-10-03"], ["ANATR", "10308", "1996-09-18"], ["BLAUS", "10614", "1997-07-29"]],
            },
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: max per group, and the window rewrite",
      kicker: "5",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Most expensive product per category, ties kept",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT p.category_id, p.product_name, p.unit_price\nFROM products p\nWHERE p.unit_price = (\n  SELECT MAX(unit_price) FROM products p2 WHERE p2.category_id = p.category_id\n)\nORDER BY p.category_id;",
            run: "pglite",
            walkthrough: [{ lines: [3, 5], md: "Equality with the category maximum: two products tied at the top would both be kept." }],
            output: {
              kind: "table",
              columns: ["category_id", "product_name", "unit_price"],
              rows: [["1", "Cote de Blaye", "263.50"], ["2", "Chef Anton's Cajun Seasoning", "22.00"], ["8", "Carnarvon Tigers", "62.50"]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Above the category average with a window function",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT category_id, product_name, unit_price\nFROM (\n  SELECT p.*, AVG(unit_price) OVER (PARTITION BY category_id) AS cat_avg\n  FROM products p\n) t\nWHERE unit_price > cat_avg\nORDER BY category_id, unit_price DESC;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 3], md: "`AVG(...) OVER (PARTITION BY category_id)` puts each category's average on every row, in one scan." },
              { lines: [6, 6], md: "Filter in the outer query; the same rows as the simple example." },
            ],
            output: {
              kind: "table",
              columns: ["category_id", "product_name", "unit_price"],
              rows: [
                ["1", "Cote de Blaye", "263.50"],
                ["2", "Chef Anton's Cajun Seasoning", "22.00"],
                ["2", "Chef Anton's Gumbo Mix", "21.35"],
                ["8", "Carnarvon Tigers", "62.50"],
              ],
            },
          },
        },
        {
          type: "margin",
          tone: "definition",
          md: "The printed note calls this window query \"the same idea\" after the max example; it actually re-does the **above-average** filter of the simple example, as its output shows.",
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
          type: "example",
          example: {
            title: "Unqualified columns: `category_id = category_id`",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT p.product_name\nFROM products p\nWHERE p.unit_price > (SELECT AVG(unit_price)\n                      FROM products\n                      WHERE category_id = category_id)\nORDER BY p.product_name;",
            run: "pglite",
            walkthrough: [
              {
                lines: [3, 5],
                md: "Both names resolve to the **inner** table, so the test is always true: the subquery averages **all** products (49.94) and is no longer correlated.",
              },
            ],
            output: { kind: "table", columns: ["product_name"], rows: [["Carnarvon Tigers"], ["Cote de Blaye"]] },
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "Same alias inside and outside without qualifying columns: `WHERE category_id = category_id` is **always true**.",
            "Expecting a `SELECT`-list correlated subquery to return **several rows**: it must return a single value.",
            "Ignoring the cost on large tables: a `SubPlan` can run **millions of times**.",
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
          type: "bullets",
          style: "arrow",
          items: [
            "Employees earning **above their department's average**.",
            "**Latest status** per entity.",
            "**Per-row counts** in a report that must include zero counts.",
          ],
        },
        {
          type: "example",
          example: {
            title: "A correlated subquery is a SubPlan",
            lang: "sql",
            setup: SUBQ,
            code: "EXPLAIN (COSTS OFF)\nSELECT p.product_name\nFROM products p\nWHERE p.unit_price > (SELECT AVG(p2.unit_price)\n                      FROM products p2\n                      WHERE p2.category_id = p.category_id);",
            run: "pglite",
            walkthrough: [{ lines: [4, 6], md: "The scalar subquery stays a `SubPlan`, re-run for each outer row (PostgreSQL 18 in PGlite)." }],
            output: {
              kind: "table",
              columns: ["QUERY PLAN"],
              rows: [
                ["Seq Scan on products p"],
                ["  Filter: (unit_price > (SubPlan 1))"],
                ["  SubPlan 1"],
                ["    ->  Aggregate"],
                ["          ->  Seq Scan on products p2"],
                ["                Filter: (category_id = p.category_id)"],
              ],
            },
          },
        },
        {
          type: "comparison",
          title: "Rewrite options",
          rowHeader: "Form",
          columns: [{ title: "How" }, { title: "Cost" }],
          rows: [
            {
              label: "Correlated subquery",
              cells: ["Re-run per outer row", "Outer rows x inner cost; index the correlation column, e.g. `orders(customer_id)`"],
            },
            { label: "JOIN + GROUP BY", cells: ["Join a pre-aggregated derived table or CTE", "Aggregates once"], verdict: "good" },
            { label: "Window function", cells: ["`AVG(...) OVER (PARTITION BY ...)`, filter outside", "One scan"], verdict: "good" },
            { label: "`LATERAL`", cells: ["Correlated subquery returning several columns or rows", "Per outer row"] },
          ],
          note: "PostgreSQL turns correlated `EXISTS` and `IN` into **semi-joins**; it does **not** de-correlate scalar subqueries in `SELECT` or `WHERE`.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: [
        "Interview questions",
        "What makes a subquery correlated?",
        "How would you rewrite a correlated \"above group average\" query?",
        "Is a correlated subquery always slow?",
        "Why might a correlated `COUNT` subquery be better than a `LEFT JOIN` + `GROUP BY`?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "What makes a subquery correlated?",
              md: "It **references a column from the outer query**, so its result depends on the current outer row.",
            },
            {
              title: "Rewrite \"above group average\"?",
              md: "Join to a `GROUP BY` derived table of averages, or use `AVG(...) OVER (PARTITION BY ...)` and filter in an outer query.",
            },
            {
              title: "Always slow?",
              md: "**No.** With an index on the correlation key it can be fast, and `EXISTS` becomes a semi-join. Scalar subqueries in `SELECT` run for each row.",
            },
            {
              title: "Correlated COUNT vs LEFT JOIN + GROUP BY?",
              md: "It returns **0** for rows with no matches and **does not multiply rows** when there are several one-to-many joins.",
            },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "It references outer columns, so it runs logically once per outer row.",
    "It shows as a `SubPlan` in `EXPLAIN`.",
    "It is ideal for \"compared with its own group\" filters.",
    "Index the correlation column.",
    "Rewrite options are JOIN + GROUP BY, a window function or `LATERAL`.",
    "Always qualify columns with aliases.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [
    {
      index: 6,
      reason: "Plain-text per-row trace (Chai vs Cote de Blaye); redrawn natively as the 'One outer row at a time' diagram in section 1 with the same values.",
    },
  ],
});
