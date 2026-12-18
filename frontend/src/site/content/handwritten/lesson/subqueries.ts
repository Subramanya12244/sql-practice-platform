import { defineHandwrittenNote } from "../../../lib/dual/types";

const PROD_SETUP =
  "CREATE TABLE products (product_name text, category_id int, unit_price numeric(10,2));\nINSERT INTO products VALUES ('Chai', 1, 18.00), ('Chang', 1, 19.00), ('Côte de Blaye', 1, 263.50), ('Ipoh Coffee', 1, 46.00), ('Aniseed Syrup', 2, 10.00), ('Vegie-spread', 2, 43.90);";

/** Handwritten counterpart of content/lessons/08-subqueries.md (/learn/subqueries). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "lesson:subqueries",
  sourceHash: "bb2ae7d0492b",
  title: "Subqueries: a query inside a query",
  summary: "A subquery is a SELECT nested inside another statement: it returns one value (scalar), a list for IN, or is tested with EXISTS; a correlated subquery uses the outer row's columns and is evaluated per outer row.",
  author: "C",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HL1", notes: ["HL1 re-check 2026-12-18: content passed. The line 8 annotation now says the subquery is re-evaluated for each outer row, which matches lesson line 10 and the takeaway. Gate passed; the PDF text carries the new wording.", "lead: fixed HL1 [minor] (2026-12-18): line 8 annotation now says per outer row.", "Content: changes-requested [minor]. sourceHash matches; read side by side with lessons/08-subqueries.md in full; code blocks verbatim (gate: 78 passed for the 7 HL1 ids); every annotation and walkthrough line checked against the code line it names; every re-run count, value and error message re-run on the site's Northwind (public/data/northwind.sql) in PGlite: match; all links resolve to built routes. Checked: average 28.8664 and 25 of 77, EXISTS 89 of 91, correlated 27, the scalar-subquery error text, 11 Beverages suppliers, 8 category maxima (no ties).", "syntax / code annotation `line: 8` (subqueries.ts line 62) | \"`t1.grp` comes from the outer row, so the average is recomputed per group.\": the lesson (line 10) and the note's own takeaway say a correlated subquery is evaluated per outer row, not once per group | \"`t1.grp` comes from the outer row, so the subquery is re-evaluated for each outer row: each row is compared with its own group's average.\" [minor]", "Visual: passed. 1440 and 390 px, light and dark: HTTP 200, 0 console errors, 0 horizontal overflow, 0 clipped SVG text, 0 SVG overlaps, 0 contrast failures, one h1, no heading skips (qa/hl1-visual-desktop.json, qa/hl1-visual-mobile.json); figures sampled from qa/screens/HL1. PDF 7 pages: every section heading present, no text outside the page, no blank pages (qa/hl1-pdf.json)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: three shapes, one twist",
      kicker: "1",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Subquery", md: "A `SELECT` **nested inside** another statement. It can return a **single value** (scalar), a **list** (used with `IN`), or be **tested for existence** (`EXISTS`). A **correlated** subquery references columns of the outer query and is evaluated **per outer row**." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "What a subquery hands back",
            desc: "The inner SELECT produces either one value used in a comparison, a list of values tested with IN, or just the fact that at least one row exists, tested with EXISTS. A correlated subquery is re-evaluated for each outer row using that row's values.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "inner", label: "inner SELECT", shape: "db" },
              { id: "scalar", label: "one value", sub: "x > (SELECT AVG ...)", tone: "definition" },
              { id: "list", label: "a list", sub: "id IN (SELECT id ...)", tone: "definition" },
              { id: "exists", label: "any row?", sub: "EXISTS (SELECT 1 ...)", tone: "definition" },
              { id: "corr", label: "correlated", sub: "re-run per outer row", tone: "advanced" },
            ],
            edges: [
              { id: "e1", from: "inner", to: "scalar", label: "scalar" },
              { id: "e2", from: "inner", to: "list", label: "list" },
              { id: "e3", from: "inner", to: "exists", label: "existence" },
              { id: "e4", from: "inner", to: "corr", label: "uses outer columns", style: "dashed" },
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
          code: "-- scalar\nWHERE x > (SELECT AVG(x) FROM t)\n-- list\nWHERE id IN (SELECT id FROM t2 WHERE ...)\n-- existence\nWHERE EXISTS (SELECT 1 FROM t2 WHERE t2.fk = t1.id)\n-- correlated\nWHERE x > (SELECT AVG(x) FROM t t2 WHERE t2.grp = t1.grp)",
          annotations: [
            { line: 2, note: "Must return **at most one row, one column**." },
            { line: 4, note: "One column, any number of rows." },
            { line: 6, note: "`SELECT 1`: the columns do not matter, only whether a row exists." },
            { line: 8, note: "`t1.grp` comes from the outer row, so the subquery is re-evaluated for each outer row: each row is compared with its own group's average." },
          ],
        },
        {
          type: "comparison",
          title: "The four forms",
          columns: [{ title: "Returns" }, { title: "Used with" }],
          rows: [
            { label: "scalar", cells: ["one value", "`=`, `>`, `<`, in `SELECT` too"] },
            { label: "list", cells: ["one column, many rows", "`IN`, `NOT IN`"] },
            { label: "existence", cells: ["true / false", "`EXISTS`, `NOT EXISTS`"] },
            { label: "correlated", cells: ["any of the above, per outer row", "references outer columns"] },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples on Northwind",
      kicker: "3",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "**Scalar: products priced above average:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT product_name, unit_price\nFROM products\nWHERE unit_price > (SELECT AVG(unit_price) FROM products);",
          annotations: [{ line: 3, note: "Runs once and becomes one number. Re-run: the average is 28.87 (28.8664), and 25 of 77 products are above it." }],
        },
        { type: "prose", md: "**EXISTS: customers who ordered at least once:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT c.company_name\nFROM customers c\nWHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id);",
          annotations: [{ line: 3, note: "Correlated on `c.customer_id`; stops at the first matching order. Re-run: 89 of 91 customers." }],
        },
        { type: "prose", md: "**Correlated: products above their own category's average price:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT p.product_name, p.category_id, p.unit_price\nFROM products p\nWHERE p.unit_price > (\n    SELECT AVG(p2.unit_price) FROM products p2 WHERE p2.category_id = p.category_id\n);",
          annotations: [
            { line: 2, note: "Outer copy `p`." },
            { line: 4, note: "Inner copy `p2`, limited to the outer row's category: a different average per category. Re-run: 27 of 77 products." },
          ],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["product_name", "category_id", "unit_price"], rows: [["Côte de Blaye", "1", "263.50"], ["Ipoh Coffee", "1", "46.00"], ["Chang", "1", "19.00"], ["Chai", "1", "18.00"], ["Vegie-spread", "2", "43.90"], ["Aniseed Syrup", "2", "10.00"]], caption: "6 sample products" },
          ],
          op: "per row: AVG of its own category",
          output: { type: "table", columns: ["product_name", "unit_price", "category_avg"], rows: [["Côte de Blaye", "263.50", "86.63"], ["Ipoh Coffee", "46.00", "86.63"], ["Chang", "19.00", "86.63"], ["Chai", "18.00", "86.63"], ["Vegie-spread", "43.90", "26.95"], ["Aniseed Syrup", "10.00", "26.95"]], highlightRows: [0, 4], tone: "result" },
          caption: "Real output of the executed example below. Each row is compared with its own category's average; only the highlighted rows pass `unit_price > category_avg`.",
        },
        {
          type: "example",
          example: {
            title: "See the per-row average",
            lang: "sql",
            setup: PROD_SETUP,
            code: "SELECT p.product_name, p.category_id, p.unit_price,\n       (SELECT ROUND(AVG(p2.unit_price), 2)\n        FROM products p2\n        WHERE p2.category_id = p.category_id) AS category_avg\nFROM products p\nORDER BY p.category_id, p.unit_price DESC;",
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "category_id", "unit_price", "category_avg"], rows: [["Côte de Blaye", "1", "263.50", "86.63"], ["Ipoh Coffee", "1", "46.00", "86.63"], ["Chang", "1", "19.00", "86.63"], ["Chai", "1", "18.00", "86.63"], ["Vegie-spread", "2", "43.90", "26.95"], ["Aniseed Syrup", "2", "10.00", "26.95"]] },
            walkthrough: [
              { lines: [2, 4], md: "The same correlated subquery as the lesson, moved into `SELECT` so its value is visible: category 1 averages 86.63, category 2 averages 26.95." },
            ],
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "4",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Many rows: error", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WHERE unit_price > (SELECT unit_price FROM products WHERE category_id = 1)" }] },
          right: { title: "Make it one value", tone: "result", blocks: [{ type: "code", lang: "sql", code: "WHERE unit_price > (SELECT MAX(unit_price) FROM products WHERE ...)" }] },
          verdict: "A scalar subquery returning more than one row raises an error. PGlite on Northwind: `more than one row returned by a subquery used as an expression`. Aggregate it, or use `IN` / `ANY`.",
        },
        {
          type: "example",
          example: {
            title: "One NULL makes NOT IN return nothing",
            lang: "sql",
            setup: "CREATE TABLE products (product_id int, product_name text);\nCREATE TABLE order_details (order_id int, product_id int);\nINSERT INTO products VALUES (9, 'Mishi Kobe Niku'), (11, 'Queso Cabrales'), (17, 'Alice Mutton');\nINSERT INTO order_details VALUES (10248, 11), (10249, NULL);",
            code: "SELECT 'NOT IN' AS method, COUNT(*) AS never_ordered\nFROM products\nWHERE product_id NOT IN (SELECT product_id FROM order_details)\nUNION ALL\nSELECT 'NOT EXISTS', COUNT(*)\nFROM products p\nWHERE NOT EXISTS (SELECT 1 FROM order_details od WHERE od.product_id = p.product_id);",
            run: "pglite",
            output: { kind: "table", columns: ["method", "never_ordered"], rows: [["NOT IN", "0"], ["NOT EXISTS", "2"]] },
            walkthrough: [
              { lines: [3, 3], md: "`9 NOT IN (11, NULL)` is `9 <> 11 AND 9 <> NULL` = unknown, never true: 0 rows." },
              { lines: [7, 7], md: "`NOT EXISTS` only asks whether a matching row exists: products 9 and 17 have none." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Correlated subquery vs window function",
            lang: "sql",
            setup: PROD_SETUP,
            code: "SELECT product_name, category_id, unit_price\nFROM (SELECT p.*, AVG(unit_price) OVER (PARTITION BY category_id) AS category_avg\n      FROM products p) t\nWHERE unit_price > category_avg\nORDER BY category_id;",
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "category_id", "unit_price"], rows: [["Côte de Blaye", "1", "263.50"], ["Vegie-spread", "2", "43.90"]] },
            walkthrough: [
              { lines: [2, 2], md: "One pass computes every category's average next to each row, instead of a subquery per row (see [Window functions](/learn/window-functions))." },
              { lines: [4, 4], md: "Same rows as the correlated version on these sample products." },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "Correlated subqueries can be slow on large tables; a join plus `GROUP BY` or a window function is often faster." },
      ],
    },
    {
      id: "exercises",
      heading: "Exercises",
      kicker: "5",
      covers: ["Exercises"],
      blocks: [
        { type: "prose", md: "The lesson's four practice prompts, each with its solution as printed in the lesson. Try them at [/learn/subqueries](/learn/subqueries) first." },
        { type: "steps", items: [{ title: "1. Products priced above the average product price." }] },
        { type: "code", lang: "sql", code: "SELECT product_name, unit_price FROM products WHERE unit_price > (SELECT AVG(unit_price) FROM products);", caption: "Solution (from the lesson). Re-run: 25 rows." },
        { type: "steps", items: [{ title: "2. Customers who never ordered, with NOT EXISTS." }] },
        { type: "code", lang: "sql", code: "SELECT c.customer_id, c.company_name FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id);", caption: "Solution (from the lesson). Re-run: FISSA and PARIS." },
        { type: "steps", items: [{ title: "3. Suppliers of at least one Beverages product, with IN." }] },
        { type: "code", lang: "sql", code: "SELECT company_name FROM suppliers WHERE supplier_id IN (SELECT p.supplier_id FROM products p JOIN categories c ON c.category_id = p.category_id WHERE c.category_name = 'Beverages');", caption: "Solution (from the lesson). Re-run: 11 suppliers." },
        { type: "steps", items: [{ title: "4. The most expensive product of each category, correlated." }] },
        { type: "code", lang: "sql", code: "SELECT p.category_id, p.product_name, p.unit_price FROM products p WHERE p.unit_price = (SELECT MAX(p2.unit_price) FROM products p2 WHERE p2.category_id = p.category_id);", caption: "Solution (from the lesson). Re-run: 8 rows, one per category (no ties on this data)." },
        {
          type: "bullets",
          items: [
            "**Related SQL Practice questions:** [Customers above average revenue](/questions/q06-customers-above-average-revenue), [Customers above average orders (correlated)](/questions/q15-customers-above-average-orders-correlated-subquery), [Customers above average revenue (correlated)](/questions/q16-customers-above-average-revenue-correlated-subquery), [Products never ordered](/questions/q29-products-never-ordered).",
            "**Concept guides:** [Correlated subquery](/concepts/correlated-subquery), [EXISTS vs IN](/concepts/exists-vs-in), [NULL handling](/concepts/null-handling-coalesce).",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "A subquery returns one value, a list for `IN`, or existence for `EXISTS`.",
    "A scalar subquery must return at most one row, or it errors.",
    "Correlated = uses outer columns, re-evaluated per outer row.",
    "`NOT IN` with a NULL in the list returns nothing: use `NOT EXISTS`.",
    "For big tables, a join + `GROUP BY` or a window function is often faster than a correlated subquery.",
  ],
  omittedCode: [
    { index: 4, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 5, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 6, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 7, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
  ],
});
