import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/subqueries/scalar-subqueries.md (/notes/scalar-subqueries). Converter TS4. */
const SUBQ = "DROP TABLE IF EXISTS categories, products, customers, employees, orders, order_details CASCADE;\nCREATE TABLE categories (category_id int PRIMARY KEY, category_name text);\nINSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments'), (8, 'Seafood');\nCREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int, unit_price numeric(10,2), discontinued int);\nINSERT INTO products VALUES\n  (1, 'Chai', 1, 18.00, 0), (2, 'Chang', 1, 19.00, 0), (38, 'Cote de Blaye', 1, 263.50, 0), (43, 'Ipoh Coffee', 1, 46.00, 0),\n  (3, 'Aniseed Syrup', 2, 10.00, 0), (4, 'Chef Anton''s Cajun Seasoning', 2, 22.00, 0), (5, 'Chef Anton''s Gumbo Mix', 2, 21.35, 1),\n  (10, 'Ikura', 8, 31.00, 0), (18, 'Carnarvon Tigers', 8, 62.50, 0), (13, 'Konbu', 8, 6.00, 0);\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, country text);\nINSERT INTO customers VALUES\n  ('ALFKI', 'Alfreds Futterkiste', 'Germany'), ('ANATR', 'Ana Trujillo Emparedados', 'Mexico'),\n  ('BLAUS', 'Blauer See Delikatessen', 'Germany'), ('FISSA', 'FISSA Fabrica Inter. Salchichas', 'Spain'),\n  ('PARIS', 'Paris specialites', 'France');\nCREATE TABLE employees (employee_id int PRIMARY KEY, first_name text, last_name text, title text, country text, reports_to int);\nINSERT INTO employees VALUES\n  (2, 'Andrew', 'Fuller', 'Vice President, Sales', 'USA', NULL),\n  (1, 'Nancy', 'Davolio', 'Sales Representative', 'USA', 2),\n  (5, 'Steven', 'Buchanan', 'Sales Manager', 'UK', 2),\n  (6, 'Michael', 'Suyama', 'Sales Representative', 'UK', 5);\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, employee_id int, order_date date, freight numeric(10,2));\nINSERT INTO orders VALUES\n  (10643, 'ALFKI', 6, '1997-08-25', 29.46), (10692, 'ALFKI', 1, '1997-10-03', 61.02),\n  (10308, 'ANATR', 1, '1996-09-18', 1.61), (10614, 'BLAUS', 5, '1997-07-29', 1.93),\n  (10501, 'BLAUS', 6, '1997-04-09', 8.85);\nCREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10,2), quantity int, discount real);\nINSERT INTO order_details VALUES\n  (10643, 1, 18.00, 15, 0.25), (10643, 38, 263.50, 2, 0.25), (10692, 3, 10.00, 20, 0),\n  (10308, 1, 18.00, 1, 0), (10614, 10, 31.00, 14, 0), (10501, 18, 62.50, 20, 0), (10501, 3, 10.00, 6, 0);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:scalar-subqueries",
  sourceHash: "90ac32ad6de0",
  title: "Scalar subqueries: a query that is one value",
  summary: "How a scalar subquery returns a single value that SQL uses like a constant in SELECT, WHERE and HAVING, why PostgreSQL runs a non-correlated one once as an InitPlan, and what happens when it returns no rows or several.",
  author: "TS4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS4", notes: ["Content: passed. Whole data re-run: avg 28.87, product 9 at 97.00; sample values 49.94, 102.87, 5/3 = 1.67 correct; setup drops temp `attempts`; InitPlan plan re-run.","Checks: printed source read side by side; covers headings all taught; Quick revision = takeaways; source code verbatim; gate handwrittenNotes 254/254 passed (every pglite output re-run); site figures re-run in PGlite 0.5.10 (PG 18.6) on the WHOLE public/data/northwind.sql; walkthrough/annotation lines checked; static (0 broken/long/crowded), PDF (0 missing headings/code lines, 0 out-of-page/overlaps/blank) and lead DOM scan 390/1280 light/dark (bad: []) clean. Limitation: no screenshots, so edge routing/visual density is judged from spec + engine layout code only."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: one number, computed in the query",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "A scalar subquery is a `SELECT` in parentheses that returns **at most one row and one column**; SQL treats it as **a single value**. **No rows: NULL. More than one row: the query fails.**",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Computed once, compared per row",
            provenance: "real",
            direction: "right",
            desc: "The subquery SELECT AVG(unit_price) FROM products returns 28.87 once. Each product row is compared with that value: row 1 at 18.00 and row 2 at 19.00 fail; row 9 at 97.00 passes.",
            nodes: [
              { id: "avg", label: "AVG(unit_price)", sub: "28.87, computed once", tone: "definition" },
              { id: "r1", label: "row 1: 18.00", sub: "> 28.87? no", tone: "warning" },
              { id: "r2", label: "row 2: 19.00", sub: "> 28.87? no", tone: "warning" },
              { id: "r9", label: "row 9: 97.00", sub: "> 28.87? yes", tone: "result" },
            ],
            edges: [{ from: "avg", to: "r1" }, { from: "avg", to: "r2" }, { from: "avg", to: "r9" }],
            caption: "The printed picture, redrawn. Values as printed; checked against the site's Northwind dataset (average 28.87, product 9 at 97.00).",
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: an InitPlan",
      kicker: "2",
      layout: "two-col",
      covers: ["Why it matters", "How it works", "Syntax"],
      blocks: [
        {
          type: "prose",
          md: "A **non-correlated** scalar subquery does not reference the outer query, so PostgreSQL **runs it once** and reuses the value for every outer row: an `InitPlan` in `EXPLAIN`.",
        },
        {
          type: "example",
          example: {
            title: "The plan shows an InitPlan",
            lang: "sql",
            setup: SUBQ,
            code: "EXPLAIN (COSTS OFF)\nSELECT product_name\nFROM products\nWHERE unit_price > (SELECT AVG(unit_price) FROM products);",
            run: "pglite",
            walkthrough: [{ lines: [4, 4], md: "The subquery has no outer reference: computed once, before the scan filters rows." }],
            outputNote: "Run on a small Northwind-shaped sample (10 products); the plan shape does not depend on the data.",
            output: {
              kind: "table",
              columns: ["QUERY PLAN"],
              rows: [
                ["Seq Scan on products"],
                ["  Filter: (unit_price > (InitPlan 1).col1)"],
                ["  InitPlan 1"],
                ["    ->  Aggregate"],
                ["          ->  Seq Scan on products products_1"],
              ],
            },
          },
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "Avoids hard-coding values such as `WHERE unit_price > 28.87`.",
            "\"Above average\" interview questions use it all the time.",
            "The simplest subquery, and the basis for **correlated** subqueries.",
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT col, (SELECT agg(x) FROM other_table) AS label\nFROM table_name\nWHERE col > (SELECT agg(col) FROM table_name);",
          caption: "Syntax, as printed: in `SELECT` and in `WHERE`.",
        },
      ],
    },
    {
      id: "simple",
      heading: "Simple examples: above the average",
      kicker: "3",
      layout: "wide",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Products priced above the average price",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT product_name, unit_price\nFROM products\nWHERE unit_price > (SELECT AVG(unit_price) FROM products)\nORDER BY unit_price DESC;",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "The subquery is one number (49.94 on the sample); every row is compared with it." }],
            outputNote: "Source queries as printed, run on ten Northwind products and five orders, not the full dataset (full-data average: 28.87).",
            output: { kind: "table", columns: ["product_name", "unit_price"], rows: [["Cote de Blaye", "263.50"], ["Carnarvon Tigers", "62.50"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "The overall average next to each row",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT product_name, unit_price,\n       ROUND((SELECT AVG(unit_price) FROM products), 2) AS avg_price\nFROM products\nORDER BY product_id\nLIMIT 5;",
            run: "pglite",
            walkthrough: [{ lines: [2, 2], md: "In the `SELECT` list the scalar subquery is a column with the same value on every row." }],
            output: {
              kind: "table",
              columns: ["product_name", "unit_price", "avg_price"],
              rows: [
                ["Chai", "18.00", "49.94"],
                ["Chang", "19.00", "49.94"],
                ["Aniseed Syrup", "10.00", "49.94"],
                ["Chef Anton's Cajun Seasoning", "22.00", "49.94"],
                ["Chef Anton's Gumbo Mix", "21.35", "49.94"],
              ],
            },
          },
        },
      ],
    },
    {
      id: "intermediate",
      heading: "Intermediate: second highest, share of total",
      kicker: "4",
      layout: "wide",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Second-highest price",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT MAX(unit_price) AS second_highest\nFROM products\nWHERE unit_price < (SELECT MAX(unit_price) FROM products);",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "Inner: the maximum (263.50). Outer: the largest value below it." }],
            output: { kind: "table", columns: ["second_highest"], rows: [["62.50"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "Freight as a percentage of total freight",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT order_id, freight,\n       ROUND(100 * freight / (SELECT SUM(freight) FROM orders), 2) AS pct_of_total\nFROM orders\nORDER BY freight DESC\nLIMIT 5;",
            run: "pglite",
            walkthrough: [{ lines: [2, 2], md: "Divide by the grand total (102.87 on the sample), computed once." }],
            output: {
              kind: "table",
              columns: ["order_id", "freight", "pct_of_total"],
              rows: [["10692", "61.02", "59.32"], ["10643", "29.46", "28.64"], ["10501", "8.85", "8.60"], ["10614", "1.93", "1.88"], ["10308", "1.61", "1.57"]],
            },
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: a scalar subquery in HAVING",
      kicker: "5",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Customers above the average order count",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT customer_id, COUNT(*) AS orders\nFROM orders\nGROUP BY customer_id\nHAVING COUNT(*) > (\n  SELECT AVG(cnt) FROM (\n    SELECT COUNT(*) AS cnt FROM orders GROUP BY customer_id\n  ) t\n)\nORDER BY orders DESC;",
            run: "pglite",
            walkthrough: [
              { lines: [4, 8], md: "Inner query: order count per customer, then their average (5 orders / 3 customers = 1.67)." },
              { lines: [4, 4], md: "`HAVING` compares each group's `COUNT(*)` with that single value." },
            ],
            output: { kind: "table", columns: ["customer_id", "orders"], rows: [["ALFKI", "2"], ["BLAUS", "2"]] },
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
          type: "example",
          example: {
            title: "Several rows, or none",
            lang: "sql",
            setup: `${SUBQ}\nDROP TABLE IF EXISTS attempts;`,
            code: "CREATE TEMP TABLE attempts (attempt text, outcome text);\nDO $$\nBEGIN\n  PERFORM (SELECT unit_price FROM products WHERE category_id = 1);\nEXCEPTION WHEN OTHERS THEN\n  INSERT INTO attempts VALUES ('several rows', SQLERRM);\nEND $$;\nINSERT INTO attempts\nSELECT 'no rows', COUNT(*)::text || ' rows pass'\nFROM products\nWHERE unit_price > (SELECT unit_price FROM products WHERE product_id = 999);\nSELECT * FROM attempts;",
            run: "pglite",
            walkthrough: [
              { lines: [4, 4], md: "Category 1 has four products: four rows where one value is expected." },
              { lines: [6, 6], md: "The error is caught and its message stored." },
              { lines: [8, 11], md: "No product 999: the subquery is NULL, the comparison is never TRUE, so no row passes." },
            ],
            output: {
              kind: "table",
              columns: ["attempt", "outcome"],
              rows: [["several rows", "more than one row returned by a subquery used as an expression"], ["no rows", "0 rows pass"]],
            },
          },
        },
        {
          type: "compare",
          left: {
            title: "Aggregate in WHERE",
            tone: "warning",
            blocks: [
              { type: "code", lang: "sql", code: "WHERE unit_price > AVG(unit_price)" },
              { type: "prose", md: "Not allowed: `WHERE` filters rows **before** grouping." },
            ],
          },
          right: {
            title: "Aggregate in a subquery",
            tone: "result",
            blocks: [
              { type: "code", lang: "sql", code: "WHERE unit_price > (SELECT AVG(unit_price) FROM products)" },
              { type: "prose", md: "The subquery is a complete query that yields one value." },
            ],
          },
          verdict: "Put the aggregate in a scalar subquery (or use a window function).",
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Several rows** where one value is expected, such as `(SELECT unit_price FROM products WHERE category_id = 1)`. Use `IN` or an aggregate.",
            "`WHERE unit_price > AVG(unit_price)`: aggregates are **not allowed in `WHERE`**.",
            "Forgetting that an **empty result is NULL**, which silently filters out every row.",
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
            "Compare sales to a **company-wide KPI**: \"reps above average revenue\".",
            "Show each value as a **percentage of a grand total**.",
            "Look up a **single configuration value** or the latest date.",
          ],
        },
        {
          type: "glossary",
          items: [
            { term: "Too many rows", md: "`ERROR: more than one row returned by a subquery used as an expression`.", tone: "warning" },
            { term: "No rows", md: "The result is NULL, so a comparison with it is **never true**." },
            { term: "AVG of integers", md: "Returns `numeric` in PostgreSQL: **no integer truncation**." },
          ],
        },
        {
          type: "example",
          example: {
            title: "Compute once, name it: CROSS JOIN a one-row table",
            lang: "sql",
            setup: SUBQ,
            code: "SELECT p.product_name, p.unit_price, s.avg_price\nFROM products p\nCROSS JOIN (SELECT ROUND(AVG(unit_price), 2) AS avg_price FROM products) s\nWHERE p.unit_price > s.avg_price\nORDER BY p.unit_price DESC;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 3], md: "One-row derived table `s`: the average is computed once and has a name." },
              { lines: [4, 4], md: "Reuse `s.avg_price` anywhere without repeating the subquery." },
            ],
            output: {
              kind: "table",
              columns: ["product_name", "unit_price", "avg_price"],
              rows: [["Cote de Blaye", "263.50", "49.94"], ["Carnarvon Tigers", "62.50", "49.94"]],
            },
          },
        },
        {
          type: "margin",
          tone: "advanced",
          md: "A non-correlated scalar subquery runs once, so it is cheap. **Repeating** it in several places can mean extra scans: use a CTE or a `CROSS JOIN` to a one-row derived table.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: [
        "Interview questions",
        "What happens if a scalar subquery returns two rows?",
        "Why can't you write `WHERE price > AVG(price)`?",
        "How do you find the second-highest value with a subquery?",
        "Does a scalar subquery run once per row?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Two rows returned?", md: "The query **fails at runtime**: *more than one row returned by a subquery used as an expression*." },
            {
              title: "Why not WHERE price > AVG(price)?",
              md: "`WHERE` filters rows **before grouping**, so aggregates are not available. Use a scalar subquery or a window function.",
            },
            { title: "Second-highest value?", md: "`SELECT MAX(x) FROM t WHERE x < (SELECT MAX(x) FROM t)`. This handles **ties at the top**." },
            { title: "Once per row?", md: "Only when **correlated**. A non-correlated one runs once." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Returns one row and one column, so it is used like a value.",
    "No rows gives NULL. More than one row gives an error.",
    "It can appear in `SELECT`, `WHERE`, `HAVING` and `ORDER BY`.",
    "Non-correlated subqueries run once (an InitPlan).",
    "It is the standard tool for \"above average\" questions.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [
    {
      index: 6,
      reason: "Plain-text picture of one average compared with each row; redrawn natively as the 'Computed once, compared per row' diagram in section 1 with the same values.",
    },
  ],
});
