import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/subqueries/in-not-in.md (/notes/in-not-in). Converter TS4. */
const INQ = "DROP TABLE IF EXISTS categories, products, customers, employees, orders, order_details CASCADE;\nCREATE TABLE categories (category_id int PRIMARY KEY, category_name text);\nINSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments'), (8, 'Seafood');\nCREATE TABLE products (product_id int PRIMARY KEY, product_name text, category_id int, unit_price numeric(10,2), discontinued int);\nINSERT INTO products VALUES\n  (1, 'Chai', 1, 18.00, 0), (2, 'Chang', 1, 19.00, 0), (38, 'Cote de Blaye', 1, 263.50, 0), (43, 'Ipoh Coffee', 1, 46.00, 0),\n  (3, 'Aniseed Syrup', 2, 10.00, 0), (4, 'Chef Anton''s Cajun Seasoning', 2, 22.00, 0), (5, 'Chef Anton''s Gumbo Mix', 2, 21.35, 1),\n  (10, 'Ikura', 8, 31.00, 0), (18, 'Carnarvon Tigers', 8, 62.50, 0), (13, 'Konbu', 8, 6.00, 0);\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, country text);\nINSERT INTO customers VALUES\n  ('ALFKI', 'Alfreds Futterkiste', 'Germany'), ('ANATR', 'Ana Trujillo Emparedados', 'Mexico'),\n  ('BLAUS', 'Blauer See Delikatessen', 'Germany'), ('FISSA', 'FISSA Fabrica Inter. Salchichas', 'Spain'),\n  ('PARIS', 'Paris specialites', 'France');\nCREATE TABLE employees (employee_id int PRIMARY KEY, first_name text, last_name text, title text, country text, reports_to int);\nINSERT INTO employees VALUES\n  (2, 'Andrew', 'Fuller', 'Vice President, Sales', 'USA', NULL),\n  (1, 'Nancy', 'Davolio', 'Sales Representative', 'USA', 2),\n  (5, 'Steven', 'Buchanan', 'Sales Manager', 'UK', 2),\n  (6, 'Michael', 'Suyama', 'Sales Representative', 'UK', 5);\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, employee_id int, order_date date, freight numeric(10,2));\nINSERT INTO orders VALUES\n  (10643, 'ALFKI', 6, '1997-08-25', 29.46), (10692, 'ALFKI', 1, '1997-10-03', 61.02),\n  (10308, 'ANATR', 1, '1996-09-18', 1.61), (10614, 'BLAUS', 2, '1997-07-29', 1.93),\n  (10501, 'BLAUS', 6, '1997-04-09', 8.85);\nCREATE TABLE order_details (order_id int, product_id int, unit_price numeric(10,2), quantity int, discount real);\nINSERT INTO order_details VALUES\n  (10643, 1, 18.00, 15, 0.25), (10643, 38, 263.50, 2, 0.25), (10692, 3, 10.00, 20, 0),\n  (10308, 1, 18.00, 1, 0), (10614, 10, 31.00, 14, 0), (10501, 18, 62.50, 20, 0), (10501, 3, 10.00, 6, 0);\nINSERT INTO orders VALUES (10999, 'BLAUS', NULL, '1998-01-02', 4.20);\nINSERT INTO order_details VALUES (10999, 10, 31.00, 40, 0);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:in-not-in",
  sourceHash: "46caabcd9b1a",
  title: "IN and NOT IN: membership and the NULL trap",
  summary: "How IN and NOT IN test membership in a literal list or a one-column subquery, why a single NULL makes NOT IN return no rows, how to make it safe or use NOT EXISTS, and PostgreSQL's = ANY(array) form.",
  author: "TS4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS4", notes: ["Content: passed. Whole data re-run: unfixed NOT IN 0 rows, 1 NULL-employee order (10347), not_in_safe = not_exists = 1 (Buchanan); the printed 'every employee has orders' error is corrected in the callout; sample (Buchanan no orders, order 10999 NULL employee) matches the site's shape.","Checks: printed source read side by side; covers headings all taught; Quick revision = takeaways; source code verbatim; gate handwrittenNotes 254/254 passed (every pglite output re-run); site figures re-run in PGlite 0.5.10 (PG 18.6) on the WHOLE public/data/northwind.sql; walkthrough/annotation lines checked; static (0 broken/long/crowded), PDF (0 missing headings/code lines, 0 out-of-page/overlaps/blank) and lead DOM scan 390/1280 light/dark (bad: []) clean. Limitation: no screenshots, so edge routing/visual density is judged from spec + engine layout code only."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: membership, and the NULL trap",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "`x IN (a, b, c)` = `x = a OR x = b OR x = c`. `x NOT IN (...)` = `x <> a AND x <> b AND x <> c`. With a subquery, the list is the subquery's **single column**.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "4 NOT IN (1, 2, NULL)",
            provenance: "conceptual",
            direction: "right",
            desc: "NOT IN expands to an AND chain: 4 <> 1 is TRUE, 4 <> 2 is TRUE, 4 <> NULL is UNKNOWN. TRUE AND TRUE AND UNKNOWN is UNKNOWN, so WHERE filters the row out.",
            nodes: [
              { id: "a", label: "4 <> 1", sub: "TRUE", tone: "result" },
              { id: "b", label: "4 <> 2", sub: "TRUE", tone: "result" },
              { id: "c", label: "4 <> NULL", sub: "UNKNOWN", tone: "warning" },
              { id: "and", label: "AND", sub: "UNKNOWN", shape: "diamond" },
              { id: "out", label: "row filtered", sub: "not TRUE", tone: "warning" },
            ],
            edges: [{ from: "a", to: "and" }, { from: "b", to: "and" }, { from: "c", to: "and" }, { from: "and", to: "out" }],
            caption: "One NULL in the list and `NOT IN` can never be TRUE.",
          },
        },
        {
          type: "example",
          example: {
            title: "The printed truth table, run",
            lang: "sql",
            setup: INQ,
            code: "SELECT 3 IN (1, 2, 3)        AS in_no_null,\n       4 IN (1, 2, NULL)     AS in_with_null,\n       4 NOT IN (1, 2)       AS not_in_no_null,\n       4 NOT IN (1, 2, NULL) AS not_in_with_null;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 2], md: "`IN`: TRUE on a match; a NULL in the list turns a miss into UNKNOWN (NULL)." },
              { lines: [3, 4], md: "`NOT IN`: TRUE without NULLs; with a NULL in the list, UNKNOWN." },
            ],
            outputNote: "The printed table's four expressions, executed. NULL in the output is SQL's UNKNOWN; `WHERE` filters it like FALSE.",
            output: { kind: "table", columns: ["in_no_null", "in_with_null", "not_in_no_null", "not_in_with_null"], rows: [["true", null, "true", null]] },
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
          type: "prose",
          md: "For a subquery, PostgreSQL usually builds a **hashed set** or a **semi-join**. For `NOT IN`, any NULL in the list makes a comparison `x <> NULL`, which is **UNKNOWN**: a row whose value is not in the list gets UNKNOWN instead of TRUE and is **filtered out**.",
        },
        {
          type: "bullets",
          style: "check",
          items: ["Replaces long `OR` chains.", "Filters rows by **membership in another table**.", "Shows how **three-valued logic** behaves with NULLs."],
        },
        {
          type: "code",
          lang: "sql",
          code: "WHERE col IN (value1, value2, ...)\nWHERE col IN (SELECT col FROM other_table WHERE ...)\nWHERE col NOT IN (SELECT col FROM other_table WHERE col IS NOT NULL)",
          caption: "Syntax, as printed.",
          annotations: [{ line: 3, note: "`IS NOT NULL` inside makes `NOT IN` safe.", tone: "result" }],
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
          type: "example",
          example: {
            title: "Literal list",
            lang: "sql",
            setup: INQ,
            code: "SELECT customer_id, company_name, country\nFROM customers\nWHERE country IN ('Germany', 'France')\nORDER BY country, customer_id;",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "Same as `country = 'Germany' OR country = 'France'`." }],
            outputNote: "Source queries as printed, run on a small Northwind-shaped sample (5 customers, 10 products, 6 orders), not the full dataset.",
            output: {
              kind: "table",
              columns: ["customer_id", "company_name", "country"],
              rows: [["PARIS", "Paris specialites", "France"], ["ALFKI", "Alfreds Futterkiste", "Germany"], ["BLAUS", "Blauer See Delikatessen", "Germany"]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Subquery list: Beverages or Seafood",
            lang: "sql",
            setup: INQ,
            code: "SELECT product_name, category_id\nFROM products\nWHERE category_id IN (SELECT category_id FROM categories\n                      WHERE category_name IN ('Beverages', 'Seafood'))\nORDER BY category_id;",
            run: "pglite",
            walkthrough: [{ lines: [3, 4], md: "The subquery returns one column, `category_id`: 1 and 8." }],
            output: {
              kind: "table",
              columns: ["product_name", "category_id"],
              rows: [["Chai", "1"], ["Chang", "1"], ["Cote de Blaye", "1"], ["Ipoh Coffee", "1"], ["Ikura", "8"], ["Carnarvon Tigers", "8"], ["Konbu", "8"]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Customers with no orders using NOT IN",
            lang: "sql",
            setup: INQ,
            code: "SELECT customer_id\nFROM customers\nWHERE customer_id NOT IN (SELECT customer_id FROM orders);",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "Safe only because `orders.customer_id` has **no NULLs**." }],
            output: { kind: "table", columns: ["customer_id"], rows: [["FISSA"], ["PARIS"]] },
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: one NULL, zero rows",
      kicker: "4",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "The NULL trap",
            lang: "sql",
            setup: INQ,
            code: "SELECT employee_id FROM employees\nWHERE employee_id NOT IN (SELECT employee_id FROM orders);   -- 0 rows",
            run: "pglite",
            walkthrough: [{ lines: [2, 2], md: "Buchanan (employee 5) has no orders, yet the result is empty: sample order 10999 has a NULL `employee_id` (on the site it is order 10347)." }],
            outputNote: "Sample data with one NULL `employee_id` in `orders`, like the site's Northwind data.",
            output: { kind: "table", columns: ["employee_id"], rows: [] },
          },
        },
        {
          type: "example",
          example: {
            title: "The cause: a single NULL",
            lang: "sql",
            setup: INQ,
            code: "SELECT COUNT(*) AS null_employee_orders\nFROM orders WHERE employee_id IS NULL;",
            run: "pglite",
            walkthrough: [{ lines: [2, 2], md: "One order without an employee." }],
            output: { kind: "table", columns: ["null_employee_orders"], rows: [["1"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "Excluding NULLs: NOT IN and NOT EXISTS agree",
            lang: "sql",
            setup: INQ,
            code: "SELECT\n  (SELECT COUNT(*) FROM employees\n   WHERE employee_id NOT IN (SELECT employee_id FROM orders WHERE employee_id IS NOT NULL)) AS not_in_safe,\n  (SELECT COUNT(*) FROM employees e\n   WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.employee_id = e.employee_id)) AS not_exists;",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "`WHERE employee_id IS NOT NULL` removes the NULL from the list." }, { lines: [4, 5], md: "`NOT EXISTS` needs no fix." }],
            output: { kind: "table", columns: ["not_in_safe", "not_exists"], rows: [["1", "1"]] },
          },
        },
        {
          type: "callout",
          tone: "warning",
          title: "Checked against the site's Northwind data",
          md: "The printed note says every employee has orders, so both counts are 0. On the site's Northwind dataset **both counts are 1**: employee 5 (Buchanan) has no orders. The point stands: the two forms **agree**, while the unfixed `NOT IN` returns 0 rows.",
        },
        {
          type: "example",
          example: {
            title: "Row-value IN",
            lang: "sql",
            setup: INQ,
            code: "SELECT order_id, product_id, quantity\nFROM order_details\nWHERE (order_id, product_id) IN (SELECT order_id, product_id FROM order_details WHERE quantity >= 30)\nORDER BY quantity DESC\nLIMIT 5;",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "`(order_id, product_id)` pairs compared with the pairs the subquery returns." }],
            output: { kind: "table", columns: ["order_id", "product_id", "quantity"], rows: [["10999", "10", "40"]] },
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
          type: "bullets",
          style: "cross",
          items: [
            "`NOT IN` with a **nullable** subquery column: silently returns **zero rows**.",
            "Returning **several columns** from a subquery for a single-column `IN`.",
            "Listing **thousands of literals** in `IN` instead of joining to a table or using `= ANY(array)`.",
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
          type: "comparison",
          title: "Which form, where",
          rowHeader: "Need",
          columns: [{ title: "Use", tone: "result" }, { title: "Note" }],
          rows: [
            { label: "Small fixed set of statuses or countries", cells: ["`IN (...)` literal list", "An empty `IN ()` is a syntax error"] },
            {
              label: "IDs from another query (target segment)",
              cells: ["`IN (subquery)`", "Semi-join: about as fast as `EXISTS`; a subquery with no rows is FALSE"],
            },
            { label: "Exclude blocked IDs", cells: ["`NOT EXISTS`", "`NOT IN` only if the column is `NOT NULL`"] },
            { label: "Parameters", cells: ["`WHERE id = ANY($1)`", "PostgreSQL's array form of `IN`"] },
          ],
          note: "`NOT IN (subquery)` **cannot** become a hash anti-join because of NULL semantics: it becomes a hashed SubPlan, or a slow plain SubPlan for a large list. Prefer `NOT EXISTS`.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "Why does `NOT IN` return no rows when the subquery has a NULL?",
        "IN vs EXISTS: which to use?",
        "How do you make NOT IN safe?",
        "Does `IN` return duplicates if the subquery has duplicate values?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "Why does NOT IN return no rows with a NULL?",
              md: "`x NOT IN (..., NULL)` expands to `... AND x <> NULL`. `x <> NULL` is UNKNOWN, so the condition is **never TRUE**.",
            },
            { title: "IN vs EXISTS?", md: "Same result for **positive** checks; both plan as semi-joins. For **negative** checks use `NOT EXISTS`." },
            { title: "How do you make NOT IN safe?", md: "Add `WHERE col IS NOT NULL` in the subquery, or rewrite as `NOT EXISTS`." },
            { title: "Duplicates from a duplicated subquery list?", md: "**No.** `IN` tests membership: each outer row appears at most once." },
          ],
        },
        {
          type: "example",
          example: {
            title: "IN never duplicates outer rows",
            lang: "sql",
            setup: INQ,
            code: "SELECT c.customer_id\nFROM customers c\nWHERE c.customer_id IN (SELECT o.customer_id FROM orders o)\nORDER BY c.customer_id;",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "ALFKI and BLAUS appear several times in `orders`, but once each in the result." }],
            output: { kind: "table", columns: ["customer_id"], rows: [["ALFKI"], ["ANATR"], ["BLAUS"]] },
          },
        },
      ],
    },
  ],
  takeaways: [
    "`IN` is shorthand for a chain of `=` ... `OR`.",
    "`NOT IN` is shorthand for a chain of `<>` ... `AND`.",
    "One NULL in a `NOT IN` list gives zero rows.",
    "Prefer `NOT EXISTS` for anti-joins.",
    "`= ANY(array)` is PostgreSQL's array form.",
    "`IN (subquery)` never duplicates outer rows.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
