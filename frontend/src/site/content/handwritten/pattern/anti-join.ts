import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/patterns/anti-join.md (/patterns/anti-join). Converter TP2. */
const PRODUCTS =
  "DROP TABLE IF EXISTS order_details CASCADE;\nDROP TABLE IF EXISTS products CASCADE;\nCREATE TABLE products (product_id int PRIMARY KEY, product_name text NOT NULL);\nINSERT INTO products VALUES\n  (8, 'Northwoods Cranberry Sauce'), (9, 'Mishi Kobe Niku'), (10, 'Ikura'),\n  (16, 'Pavlova'), (17, 'Alice Mutton'), (18, 'Carnarvon Tigers');\nCREATE TABLE order_details (order_id int, product_id int NOT NULL REFERENCES products, quantity int,\n  PRIMARY KEY (order_id, product_id));\nINSERT INTO order_details VALUES\n  (10248, 8, 9), (10311, 8, 34), (10250, 10, 11),\n  (10249, 16, 11), (10256, 16, 17), (10251, 18, 13);";
const EMPS =
  "DROP TABLE IF EXISTS orders CASCADE;\nDROP TABLE IF EXISTS employees CASCADE;\nCREATE TABLE employees (employee_id int PRIMARY KEY, last_name text);\nINSERT INTO employees VALUES (4, 'Peacock'), (5, 'Buchanan'), (6, 'Suyama');\nCREATE TABLE orders (order_id int PRIMARY KEY, employee_id int);\nINSERT INTO orders VALUES (10341, 4), (10342, 6), (10347, NULL);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:anti-join",
  sourceHash: "00df155eb489",
  title: "Anti-join",
  summary: "How to return rows of one table with no match in another using NOT EXISTS, LEFT JOIN … IS NULL or EXCEPT, why NOT IN breaks on a single NULL, and how PostgreSQL runs all of them as a hash anti-join.",
  author: "TP2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX9", notes: ["lead: fixed mistakes item 2 and takeaway 3 per HTP2 [minor].", "Content: changes-requested [minor]. Read side by side with patterns/anti-join.md; 4/4 printed code verbatim; all 9 brief items present (problem, PostgreSQL, sample, output, logic, real plan diagram, performance, mistakes/NULL trap, when to choose). Re-run in PGlite 0.5.10 on the whole northwind.sql: 77 products / 250 order lines, never ordered = 9 and 17, one NULL orders.employee_id (10347), NOT IN count 0 vs NOT EXISTS 1 (employee 5); EXPLAIN (COSTS OFF) gives Hash Right Anti Join (hash on products, scan order_details) for NOT EXISTS and LEFT JOIN, and a Seq Scan Filter over a hashed SubPlan for NOT IN, so the provenance-real diagram and the comparison table are right. Unordered outputs are labelled not fixed.", "[minor] mistakes / bullets item 2 | wrong: \"… putting extra right-side filters in `WHERE` instead of `ON` (that turns it back into an inner join).\" | right: \"… putting extra right-side filters in `WHERE` instead of `ON`: the filter is NULL on the unmatched rows, so the anti-join returns nothing (on the site data `AND od.quantity > 10` in `WHERE` returns 0 rows; in `ON` it returns products 6, 9, 17 and 46).\" (checked in PGlite: in an anti-join a WHERE filter on the right side empties the result; it does not give inner-join rows.)", "[minor] takeaways / item 3 | wrong: \"`LEFT JOIN … WHERE b.<NOT NULL col> IS NULL` gives the same plan.\" | right: \"`LEFT JOIN … WHERE b.<join column> IS NULL` gives the same anti-join plan; testing another NOT NULL column returns the same rows, but PostgreSQL 18 plans a join plus a filter.\" (EXPLAIN in PGlite 0.5.10 / PostgreSQL 18.6 on the whole data: `WHERE od.product_id IS NULL` gives Hash Right Anti Join, but `WHERE od.order_id IS NULL` and `WHERE od.quantity IS NULL`, both NOT NULL columns, give Hash Right Join + Filter.)","Visual: passed. Static 0 broken / 0 long lines / 0 crowded; PDF 9 pages, 0 missing headings, 0 missing code lines, 0 out-of-page, 0 overlaps, 0 blank; DOM scan (390/1280, light/dark) 0 overflow, 0 clipped, 0 contrast, 0 errors. Plan diagram edges build/probe/unmatched match the real plan. Limitation: no screenshot, so rendered layout is judged from spec and DOM text only.","HX9 re-check: passed. Diff vs pre-fix copy shows only mistakes item 2, takeaway 3 and the review block; text matches HTP2 right-text. PGlite 0.5.10 (PostgreSQL 18.6) on whole northwind.sql: WHERE od.quantity > 10 gives 0 rows, in ON gives 6, 9, 17, 46; EXPLAIN gives Hash Right Anti Join for od.product_id IS NULL, Hash Right Join + Filter for od.order_id IS NULL and od.quantity IS NULL. Lead static/PDF/desktop/mobile evidence clean; gate 64/64."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: rows with no partner",
      kicker: "1",
      layout: "wide",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Anti-join",
          md: "Return rows from table A that have **no matching row** in table B, for example products that never appear in `order_details`. The result keeps only A's columns and never repeats an A row.",
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              caption: "products (sample)",
              columns: ["product_id", "product_name"],
              rows: [["8", "Northwoods Cranberry Sauce"], ["9", "Mishi Kobe Niku"], ["10", "Ikura"], ["16", "Pavlova"], ["17", "Alice Mutton"], ["18", "Carnarvon Tigers"]],
              highlightRows: [1, 4],
            },
            {
              type: "table",
              caption: "order_details.product_id",
              columns: ["order_id", "product_id"],
              rows: [["10248", "8"], ["10311", "8"], ["10250", "10"], ["10249", "16"], ["10256", "16"], ["10251", "18"]],
            },
          ],
          op: "WHERE NOT EXISTS (… od.product_id = p.product_id)",
          opLang: "sql",
          output: {
            type: "table",
            caption: "never ordered",
            columns: ["product_id", "product_name"],
            rows: [["17", "Alice Mutton"], ["9", "Mishi Kobe Niku"]],
            tone: "result",
          },
          caption: "Six real Northwind products and six real order lines (the sample used by the examples below). Products 9 and 17 have no order line, so they are the only survivors. Rows come back in the order PGlite produced them; the query has no `ORDER BY`.",
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "Questions worded **\"never\", \"without\", \"not in\", \"has no\"**.",
            "Finding **orphans** before you add a foreign key.",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: NOT EXISTS",
      kicker: "2",
      layout: "wide",
      covers: ["Solution"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Products that were never ordered",
            lang: "sql",
            setup: PRODUCTS,
            code: "SELECT p.product_id, p.product_name\nFROM products p\nWHERE NOT EXISTS (\n  SELECT 1\n  FROM order_details od\n  WHERE od.product_id = p.product_id\n);",
            run: "pglite",
            walkthrough: [
              { lines: [3, 3], md: "Keep `p` only if the subquery finds **nothing**." },
              { lines: [4, 4], md: "`SELECT 1`: the selected value is irrelevant; only existence counts." },
              { lines: [6, 6], md: "Correlation: the inner row must match the current product." },
            ],
            outputNote: "Printed solution, run in PGlite on the six-product sample. Row order is **not fixed**: there is no `ORDER BY` (add `ORDER BY p.product_id` when order matters). Re-run on the whole site `northwind.sql` (77 products) it also returns exactly products 9 and 17.",
            output: { kind: "table", columns: ["product_id", "product_name"], rows: [["17", "Alice Mutton"], ["9", "Mishi Kobe Niku"]] },
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One hash anti-join",
            provenance: "real",
            direction: "down",
            desc: "Plan PGlite (PostgreSQL 18) chose for the NOT EXISTS and LEFT JOIN forms on the whole Northwind data: Hash Right Anti Join. It hashes the 77 products, scans the 250 order_details rows and marks every product that is hit; products never hit (9 and 17) are returned.",
            nodes: [
              { id: "p", label: "products (77)", sub: "hashed", shape: "db" },
              { id: "od", label: "order_details (250)", sub: "scanned", shape: "db" },
              { id: "hj", label: "Hash Right Anti Join", sub: "match on product_id", tone: "definition" },
              { id: "out", label: "products 9 and 17", sub: "never matched", tone: "result" },
            ],
            edges: [
              { from: "p", to: "hj", label: "build" },
              { from: "od", to: "hj", label: "probe" },
              { from: "hj", to: "out", label: "unmatched" },
            ],
            caption: "From `EXPLAIN` in PGlite on the whole site data. The printed walkthrough hashes `order_details` instead; the planner picks the smaller side to hash, and either way the unmatched products survive.",
          },
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: LEFT JOIN, EXCEPT and a NULL-safe NOT IN",
      kicker: "3",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "example",
          example: {
            title: "LEFT JOIN and keep the unmatched rows",
            lang: "sql",
            setup: PRODUCTS,
            code: "SELECT p.product_id, p.product_name\nFROM products p\nLEFT JOIN order_details od ON od.product_id = p.product_id\nWHERE od.product_id IS NULL;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 3], md: "Every product stays; products without an order line get NULLs on the right." },
              { lines: [4, 4], md: "Test a right-side column that is **NOT NULL** in the table, so NULL can only mean \"no match\"." },
            ],
            outputNote: "Printed query on the same sample. Same rows as `NOT EXISTS`; row order not fixed (no `ORDER BY`).",
            output: { kind: "table", columns: ["product_id", "product_name"], rows: [["17", "Alice Mutton"], ["9", "Mishi Kobe Niku"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "EXCEPT on the key",
            lang: "sql",
            setup: PRODUCTS,
            code: "SELECT product_id FROM products\nEXCEPT\nSELECT product_id FROM order_details;",
            run: "pglite",
            walkthrough: [{ lines: [2, 2], md: "Set difference of **whole rows** (here one column), with duplicates removed. To get the name, join the keys back to `products`." }],
            outputNote: "Printed query on the sample. Only the key comes back; row order not fixed.",
            output: { kind: "table", columns: ["product_id"], rows: [["9"], ["17"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "NOT IN with the NULLs filtered out",
            lang: "sql",
            setup: PRODUCTS,
            code: "SELECT p.product_id, p.product_name\nFROM products p\nWHERE p.product_id NOT IN (\n  SELECT od.product_id FROM order_details od WHERE od.product_id IS NOT NULL\n);",
            run: "pglite",
            walkthrough: [{ lines: [4, 4], md: "`IS NOT NULL` guards against the NULL trap, even though the column is NOT NULL today." }],
            outputNote: "Printed query on the sample; row order not fixed. PostgreSQL runs it as a filter over a hashed subplan, not as an anti-join.",
            output: { kind: "table", columns: ["product_id", "product_name"], rows: [["9", "Mishi Kobe Niku"], ["17", "Alice Mutton"]] },
          },
        },
        {
          type: "comparison",
          title: "Four ways to say \"has no match\"",
          rowHeader: "Form",
          columns: [{ title: "Safe with NULLs?" }, { title: "Returns" }, { title: "PostgreSQL plan" }],
          rows: [
            { label: "`NOT EXISTS`", cells: ["Yes", "Any columns of A, no duplicates", "Hash anti-join"], verdict: "good" },
            { label: "`LEFT JOIN … IS NULL`", cells: ["Yes, if the tested column is NOT NULL", "Any columns; extra joins can multiply rows", "Same hash anti-join"], verdict: "good" },
            { label: "`EXCEPT`", cells: ["Yes (NULLs compare equal in set ops)", "Only the compared columns, de-duplicated", "Set operation"], verdict: "neutral" },
            { label: "`NOT IN (subquery)`", cells: ["No: one NULL empties the result", "Any columns of A", "Filter over a hashed subplan"], verdict: "bad" },
          ],
          note: "Plans checked with `EXPLAIN` in PGlite on the whole Northwind data.",
        },
      ],
    },
    {
      id: "null-trap",
      heading: "The NOT IN NULL trap, on real rows",
      kicker: "4",
      tone: "warning",
      layout: "two-col",
      covers: ["How it works"],
      blocks: [
        {
          type: "example",
          example: {
            title: "One NULL in the subquery empties NOT IN",
            lang: "sql",
            setup: EMPS,
            code: "SELECT\n  (SELECT count(*) FROM employees\n     WHERE employee_id NOT IN (SELECT employee_id FROM orders)) AS not_in,\n  (SELECT count(*) FROM employees e\n     WHERE NOT EXISTS (SELECT 1 FROM orders o\n                       WHERE o.employee_id = e.employee_id)) AS not_exists,\n  5 NOT IN (4, 6, NULL) AS five_not_in_list;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 3], md: "Order 10347 has `employee_id` NULL, so `5 NOT IN (4, 6, NULL)` is NULL, never true: **0 rows**." },
              { lines: [4, 6], md: "`NOT EXISTS` only asks whether a matching row exists: Buchanan (5) has none, so **1 row**." },
              { lines: [7, 7], md: "The same test on a literal list: NULL, not true." },
            ],
            outputNote: "Added example (not in the source). Real Northwind rows: employees 4, 5, 6 and orders 10341, 10342 and 10347, the order whose `employee_id` is NULL. On the whole site data the same two counts are also 0 and 1 (Buchanan, employee 5, has no orders).",
            output: { kind: "table", columns: ["not_in", "not_exists", "five_not_in_list"], rows: [["0", "1", null]] },
          },
        },
        {
          type: "steps",
          items: [
            { title: "NOT EXISTS", md: "Stops at the **first matching row** and keeps the outer row only when none is found." },
            { title: "LEFT JOIN", md: "Keeps every left row and fills the right columns with **NULL** when there is no match." },
            { title: "IS NULL on a NOT NULL column", md: "Testing a right-side NOT NULL column keeps **exactly the unmatched rows**." },
            { title: "NOT IN", md: "`x NOT IN (a, b, NULL)` means `x <> a AND x <> b AND x <> NULL`; the last part is NULL, so the row is never kept.", tone: "warning" },
          ],
        },
      ],
    },
    {
      id: "walkthrough",
      heading: "Execution walkthrough",
      kicker: "5",
      layout: "two-col",
      covers: ["Execution walkthrough"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "1. Build a hash table", md: "As printed: PostgreSQL builds a hash table of `order_details.product_id`. On the site data PGlite hashes the smaller `products` side instead (a *right* anti-join); the result is the same." },
            { title: "2. Probe", md: "Each row of the other side is looked up in the hash." },
            { title: "3. Return the misses", md: "Products **9 and 17** find no partner, so they are returned (verified on the whole `northwind.sql`).", tone: "result" },
          ],
        },
        {
          type: "table",
          caption: "Site data facts, re-run in PGlite on the whole `northwind.sql` (not gate-run)",
          columns: ["Fact", "Value"],
          rows: [
            ["products / order lines", "77 / 250"],
            ["never ordered", "9 Mishi Kobe Niku, 17 Alice Mutton"],
            ["orders with NULL employee_id", "1 (order 10347)"],
            ["employees NOT IN (SELECT employee_id FROM orders)", "0 rows"],
            ["employees with no order (NOT EXISTS)", "1 (Buchanan, 5)"],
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
          type: "bullets",
          style: "cross",
          items: [
            "`NOT IN (subquery)` where the subquery can return NULL. `x NOT IN (1, NULL)` is **never true**.",
            "In the `LEFT JOIN` form, testing a **nullable** right column, or putting extra right-side filters in `WHERE` instead of `ON`: the filter is NULL on the unmatched rows, so the anti-join returns nothing (on the site data `AND od.quantity > 10` in `WHERE` returns 0 rows; in `ON` it returns products 6, 9, 17 and 46).",
            "A `LEFT JOIN` with extra joined tables that **multiply rows**. `NOT EXISTS` never duplicates rows.",
          ],
        },
        {
          type: "margin",
          tone: "warning",
          md: "`EXCEPT` removes duplicates and returns only the compared columns: fine for keys, wrong when you need full rows.",
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and when to choose what",
      kicker: "7",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "**Index** the foreign-key column on the inner table (`order_details.product_id`).",
            "`NOT EXISTS` and `LEFT JOIN … IS NULL` both become **anti-joins** (same plan in PGlite on the site data).",
            "`NOT IN` with a subquery cannot become an anti-join because of NULL semantics. A hashed subplan is fine when it fits in memory; otherwise it becomes a slow per-row scan.",
            "Default to `NOT EXISTS`: clearest intent, NULL-safe, no duplicates. Use `EXCEPT` for quick key-only diffs.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Anti-join = rows of A with **no** match in B.",
    "`NOT EXISTS` is the safe default: NULL-safe, never duplicates.",
    "`LEFT JOIN … WHERE b.<join column> IS NULL` gives the same anti-join plan; testing another NOT NULL column returns the same rows, but PostgreSQL 18 plans a join plus a filter.",
    "`NOT IN` returns nothing if the subquery has one NULL: filter NULLs or avoid it.",
    "`EXCEPT` compares whole rows and removes duplicates.",
    "Index the inner table's join column.",
  ],
});
