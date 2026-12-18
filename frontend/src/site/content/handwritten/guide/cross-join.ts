import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/concepts/cross-join.md (/concepts/cross-join). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:cross-join",
  sourceHash: "75305e54b196",
  title: "CROSS JOIN: every row meets every row",
  summary: "A CROSS JOIN returns the Cartesian product of two tables, rows(A) × rows(B) with no join condition, and is used on purpose to build every combination, often as a scaffold that shows zeros.",
  author: "C1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H2", notes: ["Content: passed. All 3 source code blocks verbatim; Cartesian product, rows(A) x rows(B), scaffold + LEFT JOIN, each mistake (Q71, supplier name, ORDER BY), use table and interview answers match. Re-ran on northwind.sql: 9 employees x 8 categories = 72 rows and the printed first rows (Nancy Davolio / Beverages, Condiments, Confections) match. 3 new pglite examples verified by test.", "Visual: passed. Playwright scan (e2e/dual-qa-h2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, heading order and console checks clean; the only hits are engine-wide (E1 .vn-ic contrast 4.41:1, edge-label overlaps), which are reported to the lead and do not fail notes. PDF check (dualQaPdfH2.test.ts) passed; screenshots sampled."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "CROSS JOIN = Cartesian product", md: "Every row of the first table paired with **every** row of the second. **No join condition.** 9 rows × 8 rows = **72** rows." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "3 employees × 2 categories: every pairing, 6 rows",
            desc: "Each of the employees Nancy, Andrew and Janet is linked to both categories, Beverages and Condiments, giving six pairs and no unmatched rows.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "e1", label: "Nancy", sub: "employee 1" },
              { id: "e2", label: "Andrew", sub: "employee 2" },
              { id: "e3", label: "Janet", sub: "employee 3" },
              { id: "c1", label: "Beverages", tone: "definition" },
              { id: "c2", label: "Condiments", tone: "definition" },
            ],
            edges: [
              { from: "e1", to: "c1" }, { from: "e1", to: "c2" },
              { from: "e2", to: "c1" }, { from: "e2", to: "c2" },
              { from: "e3", to: "c1" }, { from: "e3", to: "c2" },
            ],
            caption: "6 lines = 6 result rows. No `ON`, so nothing is dropped and nothing is matched.",
          },
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["employee_id", "first_name"], rows: [[1, "Nancy"], [2, "Andrew"], [3, "Janet"]], caption: "employees: 3 rows" },
            { type: "table", columns: ["category_id", "category_name"], rows: [[1, "Beverages"], [2, "Condiments"]], caption: "categories: 2 rows" },
          ],
          op: "employees CROSS JOIN categories",
          opLang: "sql",
          output: { type: "table", columns: ["employee_id", "first_name", "category_name"], rows: [["1", "Nancy", "Beverages"], ["1", "Nancy", "Condiments"], ["2", "Andrew", "Beverages"], ["2", "Andrew", "Condiments"], ["3", "Janet", "Beverages"], ["3", "Janet", "Condiments"]], tone: "result", caption: "3 × 2 = 6 rows" },
          caption: "Real result of the example below (PGlite).",
        },
        {
          type: "example",
          example: {
            title: "Every employee with every category",
            lang: "sql",
            setup: "CREATE TABLE employees (employee_id int PRIMARY KEY, first_name text);\nCREATE TABLE categories (category_id int PRIMARY KEY, category_name text);\nINSERT INTO employees VALUES (1, 'Nancy'), (2, 'Andrew'), (3, 'Janet');\nINSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments');",
            code: "SELECT e.employee_id, e.first_name, c.category_name\nFROM employees e\nCROSS JOIN categories c\nORDER BY e.employee_id, c.category_name;",
            run: "pglite",
            output: { kind: "table", columns: ["employee_id", "first_name", "category_name"], rows: [["1", "Nancy", "Beverages"], ["1", "Nancy", "Condiments"], ["2", "Andrew", "Beverages"], ["2", "Andrew", "Condiments"], ["3", "Janet", "Beverages"], ["3", "Janet", "Condiments"]] },
            walkthrough: [
              { lines: [3, 3], md: "No `ON`: each of the 3 employees pairs with both categories." },
              { lines: [4, 4], md: "`ORDER BY` makes the combination order guaranteed." },
            ],
          },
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
          type: "code", lang: "sql",
          code: "SELECT a.col, b.col\nFROM table_a a\nCROSS JOIN table_b b;\n\n-- Equivalent older forms\nSELECT ... FROM table_a a, table_b b;\nSELECT ... FROM table_a a JOIN table_b b ON TRUE;",
          annotations: [
            { line: 3, note: "Explicit keyword: signals intent to reviewers.", tone: "result" },
            { line: 6, note: "Comma list with no `WHERE`: same product, easy to create by accident.", tone: "warning" },
            { line: 7, note: "Always-true condition: same as a cross join." },
          ],
        },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: employee × category",
      kicker: "3",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** list every possible combination of employee and product category." },
        {
          type: "code", lang: "sql",
          code: "SELECT e.employee_id,\n       e.first_name || ' ' || e.last_name AS employee,\n       c.category_name\nFROM employees e\nCROSS JOIN categories c\nORDER BY e.employee_id, c.category_name;",
          annotations: [
            { line: 2, note: "`||` concatenates first and last name." },
            { line: 5, note: "9 employees × 8 categories." },
          ],
        },
        { type: "prose", md: "**Illustrative result** (as printed in the guide, not re-run here):", tone: "warning" },
        { type: "table", columns: ["employee_id", "employee", "category_name"], rows: [[1, "Nancy Davolio", "Beverages"], [1, "Nancy Davolio", "Condiments"], [1, "Nancy Davolio", "Confections"], ["…", "…", "…"]] },
        { type: "margin", tone: "result", md: "With 9 employees and 8 categories, expect **72 rows**." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: row math and the scaffold pattern",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        { type: "callout", tone: "tip", title: "Self-check", md: "Row count is **always** `rows(A) × rows(B)`. If your count is not the product, something else is filtering." },
        {
          type: "example",
          example: {
            title: "Row math: product, related-only, and an empty side",
            lang: "sql",
            setup: "CREATE TABLE employees (employee_id int PRIMARY KEY, first_name text);\nCREATE TABLE categories (category_id int PRIMARY KEY, category_name text);\nCREATE TABLE sales_lines (employee_id int, category_id int, revenue numeric);\nCREATE TABLE shippers (shipper_id int PRIMARY KEY);\nINSERT INTO employees VALUES (1, 'Nancy'), (2, 'Andrew');\nINSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments');\nINSERT INTO sales_lines VALUES (1, 1, 100), (1, 1, 50), (2, 2, 30);",
            code: "SELECT (SELECT COUNT(*) FROM employees CROSS JOIN categories) AS cross_rows,\n       (SELECT COUNT(*)\n        FROM (SELECT DISTINCT e.employee_id, s.category_id\n              FROM employees e\n              JOIN sales_lines s ON s.employee_id = e.employee_id) t) AS joined_combos,\n       (SELECT COUNT(*) FROM employees CROSS JOIN shippers) AS cross_with_empty;",
            run: "pglite",
            output: { kind: "table", columns: ["cross_rows", "joined_combos", "cross_with_empty"], rows: [["4", "2", "0"]] },
            walkthrough: [
              { lines: [1, 1], md: "2 employees × 2 categories = 4 combinations." },
              { lines: [2, 5], md: "Joining through sales finds only the 2 combinations that actually sold." },
              { lines: [6, 6], md: "`shippers` is empty here: 2 × 0 = 0 rows." },
            ],
          },
        },
        { type: "prose", md: "**Scaffold + LEFT JOIN.** A plain `GROUP BY` report shows only combinations that had sales. Cross join first to create **every** combination, then left join actual sales so missing combinations show **0**." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Scaffold every combination, then attach the facts",
            desc: "employees cross join categories builds combos, every pair. Orders, order_details and products grouped by employee and category build sales, only pairs that sold. combos LEFT JOIN sales on both keys keeps every pair; COALESCE turns missing revenue into 0.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "dims", label: "employees × categories", sub: "CROSS JOIN", shape: "db" },
              { id: "combos", label: "combos", sub: "every pair", tone: "definition" },
              { id: "facts", label: "orders ⋈ order_details ⋈ products", sub: "fact rows", shape: "db" },
              { id: "sales", label: "sales", sub: "SUM per (employee, category): only pairs that sold", tone: "definition" },
              { id: "lj", label: "combos LEFT JOIN sales", sub: "ON employee_id AND category_id", tone: "advanced" },
              { id: "out", label: "COALESCE(revenue, 0)", sub: "complete matrix, zeros shown", tone: "result" },
            ],
            edges: [
              { from: "dims", to: "combos" },
              { from: "facts", to: "sales", label: "GROUP BY" },
              { from: "combos", to: "lj", label: "keeps all" },
              { from: "sales", to: "lj", label: "attaches if found" },
              { from: "lj", to: "out" },
            ],
            steps: [
              { label: "Build every combination", show: ["dims", "combos"] },
              { label: "Aggregate the real sales", show: ["facts", "sales"] },
              { label: "Left join and fill gaps with 0", show: ["lj", "out"] },
            ],
          },
        },
        {
          type: "code", lang: "sql",
          code: "WITH combos AS (\n    SELECT e.employee_id, c.category_id, c.category_name\n    FROM employees e\n    CROSS JOIN categories c\n),\nsales AS (\n    SELECT o.employee_id, p.category_id,\n           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue\n    FROM orders o\n    JOIN order_details od ON od.order_id  = o.order_id\n    JOIN products p       ON p.product_id = od.product_id\n    GROUP BY o.employee_id, p.category_id\n)\nSELECT cb.employee_id, cb.category_name,\n       ROUND(COALESCE(s.revenue, 0)::numeric, 2) AS revenue\nFROM combos cb\nLEFT JOIN sales s\n  ON s.employee_id = cb.employee_id\n AND s.category_id = cb.category_id\nORDER BY cb.employee_id, cb.category_name;",
          annotations: [
            { line: 4, note: "Scaffold: all employee-category pairs." },
            { line: 12, note: "Facts: one row per pair that actually sold." },
            { line: 15, note: "No sale → NULL revenue → 0." },
            { line: 17, note: "LEFT JOIN keeps every scaffold row." },
            { line: 19, note: "Match on **both** keys." },
          ],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["employee_id", "category_name"], rows: [[1, "Beverages"], [1, "Condiments"], [2, "Beverages"], [2, "Condiments"]], caption: "combos (scaffold)" },
            { type: "table", columns: ["employee_id", "category_id", "revenue"], rows: [[1, 1, 150], [2, 2, 30]], caption: "sales: only 2 pairs sold" },
          ],
          op: "combos LEFT JOIN sales + COALESCE(revenue, 0)",
          opLang: "sql",
          output: { type: "table", columns: ["employee_id", "category_name", "revenue"], rows: [["1", "Beverages", "150"], ["1", "Condiments", "0"], ["2", "Beverages", "0"], ["2", "Condiments", "30"]], highlightRows: [1, 2], tone: "result" },
          caption: "Real result of the simplified example below (PGlite): the two combinations with no sales appear with 0.",
        },
        {
          type: "example",
          example: {
            title: "Scaffold + LEFT JOIN on a tiny sales table",
            lang: "sql",
            setup: "CREATE TABLE employees (employee_id int PRIMARY KEY, first_name text);\nCREATE TABLE categories (category_id int PRIMARY KEY, category_name text);\nCREATE TABLE sales_lines (employee_id int, category_id int, revenue numeric);\nINSERT INTO employees VALUES (1, 'Nancy'), (2, 'Andrew');\nINSERT INTO categories VALUES (1, 'Beverages'), (2, 'Condiments');\nINSERT INTO sales_lines VALUES (1, 1, 100), (1, 1, 50), (2, 2, 30);",
            code: "WITH combos AS (\n    SELECT e.employee_id, c.category_id, c.category_name\n    FROM employees e\n    CROSS JOIN categories c\n),\nsales AS (\n    SELECT employee_id, category_id, SUM(revenue) AS revenue\n    FROM sales_lines\n    GROUP BY employee_id, category_id\n)\nSELECT cb.employee_id, cb.category_name,\n       COALESCE(s.revenue, 0) AS revenue\nFROM combos cb\nLEFT JOIN sales s\n  ON s.employee_id = cb.employee_id\n AND s.category_id = cb.category_id\nORDER BY cb.employee_id, cb.category_name;",
            run: "pglite",
            output: { kind: "table", columns: ["employee_id", "category_name", "revenue"], rows: [["1", "Beverages", "150"], ["1", "Condiments", "0"], ["2", "Beverages", "0"], ["2", "Condiments", "30"]] },
            walkthrough: [
              { lines: [1, 5], md: "4 scaffold rows." },
              { lines: [6, 10], md: "`sales_lines` stands in for the orders join chain: 2 pairs with revenue." },
              { lines: [11, 17], md: "Every scaffold row survives; missing revenue becomes 0." },
            ],
          },
        },
        { type: "margin", tone: "result", md: "Complete matrices: every product × every shipper, every customer × every month..." },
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
          type: "compare",
          left: { title: "Wrong: inner-join chain", tone: "warning", blocks: [{ type: "prose", md: "employees → orders → order_details → products → categories with `ON` clauses." }, { type: "prose", md: "Returns only pairs where the employee **actually sold** in that category." }] },
          right: { title: "Right: Cartesian product", tone: "result", blocks: [{ type: "code", lang: "sql", code: "FROM employees e CROSS JOIN categories c" }, { type: "prose", md: "Every pair, sold or not." }] },
          verdict: "A recorded mistake on this site (Q71). In the row-math example above: 2 related combinations vs 4 possible.",
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**Accidental cross joins**: a forgotten join condition, or comma-listed tables with no `WHERE`, creates an unintended Cartesian product; on large tables, millions of rows.",
            "**Cross joining big tables**: `customers × products` is already thousands of rows. Cross join small **dimension** tables, not fact tables like `order_details`.",
            "**Wrong name column**: \"supplier name\" means `suppliers.company_name`, not `contact_name` (a recorded slip on the supplier combination questions).",
            "**Missing `ORDER BY`**: combination order is not guaranteed; graders that compare exact output will reject the answer.",
          ],
        },
      ],
    },
    {
      id: "when-to-use",
      heading: "When to use it vs alternatives",
      kicker: "6",
      covers: ["When to use it vs alternatives"],
      blocks: [
        {
          type: "comparison",
          title: "Need → use",
          columns: [{ title: "Use", tone: "result" }],
          rows: [
            { label: "Every combination of two lists", cells: ["`CROSS JOIN`"] },
            { label: "Only related combinations", cells: ["`INNER JOIN ... ON`"] },
            { label: "All combinations with metrics, zeros included", cells: ["`CROSS JOIN` scaffold + `LEFT JOIN` facts"] },
            { label: "Pairs from the same table", cells: ["Self join with `t1.id < t2.id`"] },
            { label: "A series of dates or numbers", cells: ["`generate_series()` (often cross joined)"] },
          ],
          note: "`CROSS JOIN` and `INNER JOIN ... ON TRUE` are the same thing; the explicit keyword signals intent.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What is a CROSS JOIN?",
        "How many rows does a CROSS JOIN return?",
        "When is a CROSS JOIN actually useful?",
        "What is the difference between CROSS JOIN and INNER JOIN?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What is a CROSS JOIN?", md: "Every row of one table combined with every row of another: a Cartesian product. No `ON` condition; size = product of the row counts." },
            { title: "How many rows?", md: "Exactly `rows(A) × rows(B)`: 9 employees × 8 categories = 72. If either table is empty, the result is empty." },
            { title: "When is it useful?", md: "Every combination (product × shipper matrix) or a complete report scaffold that shows zeros: cross join the dimensions, left join the facts, wrap sums in `COALESCE(..., 0)`." },
            { title: "CROSS vs INNER JOIN?", md: "`INNER JOIN` keeps only pairs satisfying `ON`; `CROSS JOIN` keeps all pairs. An inner join with an always-true condition behaves like a cross join." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`CROSS JOIN` = every row × every row, no `ON`; size is exactly `rows(A) × rows(B)`.",
    "Same as `FROM a, b` without `WHERE`, or `JOIN ... ON TRUE`; prefer the explicit keyword.",
    "Scaffold pattern: cross join dimensions, `LEFT JOIN` facts on all keys, `COALESCE(sum, 0)`.",
    "An inner-join chain through the facts is not \"every combination\": it keeps only pairs that occurred.",
    "Cross join small dimension tables, never fact tables; always add `ORDER BY`.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
