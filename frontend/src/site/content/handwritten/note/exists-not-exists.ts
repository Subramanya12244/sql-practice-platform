import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/subqueries/exists-not-exists.md (/notes/exists-not-exists). Converter TS4. */
const SUBQ = "DROP TABLE IF EXISTS categories, products, customers, employees, orders, order_details CASCADE;\nCREATE TABLE categories (category_id int PRIMARY KEY, category_name text);\nINSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments'), (8, 'Seafood');\nCREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int, unit_price numeric(10,2), discontinued int);\nINSERT INTO products VALUES\n  (1, 'Chai', 1, 18.00, 0), (2, 'Chang', 1, 19.00, 0), (38, 'Cote de Blaye', 1, 263.50, 0), (43, 'Ipoh Coffee', 1, 46.00, 0),\n  (3, 'Aniseed Syrup', 2, 10.00, 0), (4, 'Chef Anton''s Cajun Seasoning', 2, 22.00, 0), (5, 'Chef Anton''s Gumbo Mix', 2, 21.35, 1),\n  (10, 'Ikura', 8, 31.00, 0), (18, 'Carnarvon Tigers', 8, 62.50, 0), (13, 'Konbu', 8, 6.00, 0);\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, country text);\nINSERT INTO customers VALUES\n  ('ALFKI', 'Alfreds Futterkiste', 'Germany'), ('ANATR', 'Ana Trujillo Emparedados', 'Mexico'),\n  ('BLAUS', 'Blauer See Delikatessen', 'Germany'), ('FISSA', 'FISSA Fabrica Inter. Salchichas', 'Spain'),\n  ('PARIS', 'Paris specialites', 'France');\nCREATE TABLE employees (employee_id int PRIMARY KEY, first_name text, last_name text, title text, country text, reports_to int);\nINSERT INTO employees VALUES\n  (2, 'Andrew', 'Fuller', 'Vice President, Sales', 'USA', NULL),\n  (1, 'Nancy', 'Davolio', 'Sales Representative', 'USA', 2),\n  (5, 'Steven', 'Buchanan', 'Sales Manager', 'UK', 2),\n  (6, 'Michael', 'Suyama', 'Sales Representative', 'UK', 5);\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, employee_id int, order_date date, freight numeric(10,2));\nINSERT INTO orders VALUES\n  (10643, 'ALFKI', 6, '1997-08-25', 29.46), (10692, 'ALFKI', 1, '1997-10-03', 61.02),\n  (10308, 'ANATR', 1, '1996-09-18', 1.61), (10614, 'BLAUS', 5, '1997-07-29', 1.93),\n  (10501, 'BLAUS', 6, '1997-04-09', 8.85);\nCREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10,2), quantity int, discount real);\nINSERT INTO order_details VALUES\n  (10643, 1, 18.00, 15, 0.25), (10643, 38, 263.50, 2, 0.25), (10692, 3, 10.00, 20, 0),\n  (10308, 1, 18.00, 1, 0), (10614, 10, 31.00, 14, 0), (10501, 18, 62.50, 20, 0), (10501, 3, 10.00, 6, 0);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:exists-not-exists",
  sourceHash: "ef3688cd90e1",
  title: "EXISTS and NOT EXISTS: test for a match",
  summary: "How EXISTS and NOT EXISTS test whether a correlated subquery returns any row, why they never duplicate outer rows and are NULL-safe anti-joins, and how PostgreSQL plans them as semi- and anti-joins.",
  author: "TS4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS4", notes: ["Content: passed. Whole data: FISSA/PARIS, products 9 and 17, managers Fuller and Buchanan re-run; samples labelled; Anti Join plan and 1/0 example correct.","Checks: printed source read side by side; covers headings all taught; Quick revision = takeaways; source code verbatim; gate handwrittenNotes 254/254 passed (every pglite output re-run); site figures re-run in PGlite 0.5.10 (PG 18.6) on the WHOLE public/data/northwind.sql; walkthrough/annotation lines checked; static (0 broken/long/crowded), PDF (0 missing headings/code lines, 0 out-of-page/overlaps/blank) and lead DOM scan 390/1280 light/dark (bad: []) clean. Limitation: no screenshots, so edge routing/visual density is judged from spec + engine layout code only."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: does a match exist?",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "`EXISTS (subquery)` is **true if the subquery returns at least one row**. `NOT EXISTS` is true if it returns **none**. The values the subquery returns are **ignored**.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "NOT EXISTS, customer by customer",
            provenance: "conceptual",
            direction: "right",
            desc: "ALFKI has orders, so EXISTS is true and NOT EXISTS is false: not returned. FISSA and PARIS have no orders, so EXISTS is false and NOT EXISTS is true: returned.",
            nodes: [
              { id: "alfki", label: "ALFKI", sub: "orders: 2" },
              { id: "fissa", label: "FISSA", sub: "orders: none" },
              { id: "t", label: "EXISTS true", sub: "NOT EXISTS false", tone: "warning" },
              { id: "f", label: "EXISTS false", sub: "NOT EXISTS true", tone: "result" },
              { id: "out", label: "returned", sub: "FISSA, PARIS", tone: "result" },
            ],
            edges: [{ from: "alfki", to: "t" }, { from: "fissa", to: "f" }, { from: "f", to: "out" }],
            caption: "The printed picture, redrawn (PARIS behaves like FISSA). The result is the transform below.",
          },
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              caption: "customers c",
              columns: ["customer_id"],
              rows: [["ALFKI"], ["ANATR"], ["BLAUS"], ["FISSA"], ["PARIS"]],
              highlightRows: [3, 4],
            },
            {
              type: "table",
              caption: "orders o",
              columns: ["order_id", "customer_id"],
              rows: [["10643", "ALFKI"], ["10692", "ALFKI"], ["10308", "ANATR"], ["10614", "BLAUS"], ["10501", "BLAUS"]],
            },
          ],
          op: "WHERE NOT EXISTS (... o.customer_id = c.customer_id)",
          opLang: "sql",
          output: {
            type: "table",
            caption: "no matching order",
            columns: ["customer_id", "company_name"],
            rows: [["PARIS", "Paris specialites"], ["FISSA", "FISSA Fabrica Inter. Salchichas"]],
          },
          caption: "The printed simple example, run in PGlite on five sample customers. The printed answer on full Northwind is the same: FISSA and PARIS.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: stop at the first match",
      kicker: "2",
      layout: "two-col",
      covers: ["Why it matters", "How it works", "Syntax"],
      blocks: [
        {
          type: "prose",
          md: "The subquery is **correlated** to the outer row. The database **stops at the first matching row**: a **semi-join** for `EXISTS`, an **anti-join** for `NOT EXISTS`.",
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "The **safest anti-join**: unlike `NOT IN`, not affected by NULLs.",
            "**Never duplicates** outer rows, unlike a JOIN to a one-to-many table.",
            "One of the most common interview topics: **\"customers without orders\"**.",
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT ... FROM a\nWHERE [NOT] EXISTS (SELECT 1 FROM b WHERE b.key = a.key);",
          caption: "Syntax, as printed.",
          annotations: [{ line: 2, note: "`b.key = a.key` ties the subquery to the outer row.", tone: "definition" }],
        },
      ],
    },
    {
      id: "examples",
      heading: "Simple and intermediate examples",
      kicker: "3",
      layout: "wide",
      covers: ["Simple examples", "Intermediate examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT c.customer_id, c.company_name\nFROM customers c\nWHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id);",
          caption: "Customers with no orders, as printed. Result on the sample: the transform in section 1.",
          annotations: [{ line: 3, note: "Anti-join on the correlated key." }],
        },
        {
          type: "example",
          example: {
            title: "Products ordered at least once",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT p.product_id, p.product_name\nFROM products p\nWHERE EXISTS (SELECT 1 FROM order_details od WHERE od.product_id = p.product_id)\nORDER BY p.product_id\nLIMIT 5;",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "Semi-join: each product once, however many order lines it has." }],
            outputNote: "Source queries as printed, run on a small Northwind-shaped sample (10 products, 5 orders), not the full dataset.",
            output: {
              kind: "table",
              columns: ["product_id", "product_name"],
              rows: [["1", "Chai"], ["3", "Aniseed Syrup"], ["10", "Ikura"], ["18", "Carnarvon Tigers"], ["38", "Cote de Blaye"]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Products never ordered",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT p.product_id, p.product_name\nFROM products p\nWHERE NOT EXISTS (SELECT 1 FROM order_details od WHERE od.product_id = p.product_id);",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "On the sample, five products have no order line; on full Northwind the printed answer is products 9 and 17." }],
            output: {
              kind: "table",
              columns: ["product_id", "product_name"],
              rows: [["2", "Chang"], ["13", "Konbu"], ["5", "Chef Anton's Gumbo Mix"], ["4", "Chef Anton's Cajun Seasoning"], ["43", "Ipoh Coffee"]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Employees who manage someone",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT m.employee_id, m.first_name, m.last_name\nFROM employees m\nWHERE EXISTS (SELECT 1 FROM employees e WHERE e.reports_to = m.employee_id);",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "A self-referencing `EXISTS`: some employee `e` reports to `m`." }],
            output: { kind: "table", columns: ["employee_id", "first_name", "last_name"], rows: [["2", "Andrew", "Fuller"], ["5", "Steven", "Buchanan"]] },
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: conditions inside, and the LEFT JOIN form",
      kicker: "4",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Bought Beverages but never Seafood",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT c.customer_id\nFROM customers c\nWHERE EXISTS (SELECT 1 FROM orders o\n              JOIN order_details od ON od.order_id = o.order_id\n              JOIN products p ON p.product_id = od.product_id\n              WHERE o.customer_id = c.customer_id AND p.category_id = 1)\n  AND NOT EXISTS (SELECT 1 FROM orders o\n                  JOIN order_details od ON od.order_id = o.order_id\n                  JOIN products p ON p.product_id = od.product_id\n                  WHERE o.customer_id = c.customer_id AND p.category_id = 8)\nORDER BY c.customer_id;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 6], md: "`EXISTS`: some order line of this customer is in category 1." },
              { lines: [7, 10], md: "`AND NOT EXISTS`: no order line of this customer is in category 8." },
              { lines: [6, 6], md: "The category filter sits **inside** the subquery, with the correlation." },
            ],
            output: { kind: "table", columns: ["customer_id"], rows: [["ALFKI"], ["ANATR"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "The LEFT JOIN ... IS NULL anti-join",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT c.customer_id\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nWHERE o.order_id IS NULL;",
            run: "pglite",
            walkthrough: [{ lines: [3, 4], md: "Same answer as `NOT EXISTS`: FISSA and PARIS." }],
            output: { kind: "table", columns: ["customer_id"], rows: [["PARIS"], ["FISSA"]] },
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "5",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Forgetting the correlation",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT\n  (SELECT COUNT(*) FROM customers c\n    WHERE NOT EXISTS (SELECT 1 FROM orders o))                                    AS uncorrelated,\n  (SELECT COUNT(*) FROM customers c\n    WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)) AS correlated;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 3], md: "Uncorrelated: `orders` has rows, so `NOT EXISTS` is false for **every** customer: 0." },
              { lines: [4, 5], md: "Correlated: 2 customers (FISSA, PARIS)." },
            ],
            output: { kind: "table", columns: ["uncorrelated", "correlated"], rows: [["0", "2"]] },
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Forgetting the correlation**: `EXISTS` becomes true for every row as soon as the table has any row.",
            "`NOT IN` when the subquery **can return NULL**: zero rows. Use `NOT EXISTS`.",
            "A filter in the **outer** `WHERE` that belongs **inside** the subquery, such as a date range.",
          ],
        },
      ],
    },
    {
      id: "in-practice",
      heading: "Real world, PostgreSQL and performance",
      kicker: "6",
      covers: ["Real-world scenarios", "PostgreSQL specifics", "Performance"],
      blocks: [
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Inactive customers** and churn lists.",
            "**Products with no sales**, so they can be discontinued.",
            "**Data-quality checks**: child rows whose parent is missing.",
          ],
        },
        {
          type: "example",
          example: {
            title: "NOT EXISTS plans as an Anti Join",
            lang: "sql",
            setup: SUBQ,
            code: "EXPLAIN (COSTS OFF)\nSELECT c.customer_id\nFROM customers c\nWHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id);",
            run: "pglite",
            walkthrough: [{ lines: [4, 4], md: "The planner turns `NOT EXISTS` into an anti-join, like `LEFT JOIN ... IS NULL`." }],
            output: {
              kind: "table",
              columns: ["QUERY PLAN"],
              rows: [
                ["Hash Right Anti Join"],
                ["  Hash Cond: (o.customer_id = c.customer_id)"],
                ["  ->  Seq Scan on orders o"],
                ["  ->  Hash"],
                ["        ->  Seq Scan on customers c"],
              ],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "The select list is never evaluated",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT c.customer_id\nFROM customers c\nWHERE EXISTS (SELECT 1 / 0 FROM orders o WHERE o.customer_id = c.customer_id)\nORDER BY c.customer_id;",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "`1 / 0` would raise *division by zero* if evaluated. Inside `EXISTS` it is not: only row existence counts." }],
            output: { kind: "table", columns: ["customer_id"], rows: [["ALFKI"], ["ANATR"], ["BLAUS"]] },
          },
        },
        {
          type: "callout",
          tone: "tip",
          title: "Performance",
          md: "`EXISTS` **stops at the first match**. An index on the inner correlation column, such as `order_details(product_id)`, makes each probe an index lookup. With hash anti-joins the cost is about the same as `LEFT JOIN / IS NULL`.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "Why prefer NOT EXISTS over NOT IN?",
        "Does it matter what you select inside EXISTS?",
        "EXISTS vs INNER JOIN?",
        "Name three ways to find customers without orders.",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "Why NOT EXISTS over NOT IN?",
              md: "If the subquery returns any NULL, `NOT IN` is UNKNOWN for every row and returns **nothing**. `NOT EXISTS` only checks whether a row exists.",
            },
            { title: "Does the select list inside EXISTS matter?", md: "**No.** Only whether a row exists. `SELECT 1` is the convention." },
            { title: "EXISTS vs INNER JOIN?", md: "`EXISTS` returns each outer row **at most once**. A JOIN repeats it per match and needs `DISTINCT`." },
            {
              title: "Three ways to find customers without orders?",
              md: "`NOT EXISTS`, `LEFT JOIN ... WHERE o.order_id IS NULL`, and `EXCEPT` on the key columns.",
            },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`EXISTS` is true when at least one row exists. The selected values are ignored.",
    "`NOT EXISTS` is the NULL-safe anti-join.",
    "Always correlate the subquery to the outer row.",
    "It never duplicates outer rows.",
    "PostgreSQL plans it as a Semi Join or an Anti Join.",
    "Index the inner join column.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [
    {
      index: 7,
      reason: "Plain-text picture of EXISTS per customer; redrawn natively as the 'NOT EXISTS, customer by customer' diagram and the transform in section 1.",
    },
  ],
});
