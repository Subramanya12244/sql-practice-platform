import { defineHandwrittenNote } from "../../../lib/dual/types";

const SP_SETUP =
  "CREATE TABLE suppliers (supplier_id int, company_name text);\nCREATE TABLE products (product_id int, product_name text, supplier_id int);\nINSERT INTO suppliers VALUES (1, 'Exotic Liquids'), (2, 'New Orleans Cajun'), (3, 'Grandma Kelly');\nINSERT INTO products VALUES (1, 'Chai', 1), (2, 'Chang', 1), (3, 'Gumbo Mix', 2), (4, 'Orphan Tea', NULL);";

/** Handwritten counterpart of content/concepts/right-join.md (/concepts/right-join). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:right-join",
  sourceHash: "13ab597354f9",
  title: "RIGHT JOIN: which table is preserved?",
  summary: "A RIGHT JOIN keeps every row of the table written after the keyword and pads the left side with NULL; it mirrors LEFT JOIN, and in a chain each RIGHT JOIN preserves the newest table added.",
  author: "C2b",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["Content: changes-requested. Wrong order in the chain flow (converter rule 9), how-it-works diagram (:150-173): node `lost` ('no-order customers / vanish') hangs off the order_details node (edge e3) and appears only in step 3, after step 2. In fact the FIRST join, customers RIGHT JOIN orders, already preserves orders and drops customers with no orders: PGlite on northwind.sql gives 91 customers, 89 distinct after step 1 (FISSA and PARIS gone), still 89 after step 2. Fix: attach `lost` to node o and show it with step 1 ('Step 1 keeps every order; no-order customers already drop out').", "Everything else checked: first 3 printed rows re-run identical (18 Aux joyeux, 16 Bigfoot, 5 Cooperativa, 3 products each); 91-customer count for the customers-last chain correct; code verbatim. Optional: takeaway (:295) 'never COUNT(*)' is broader than the source, which says it for outer joins.", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 10 pages, title and all 9 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-B headers wrap; E-C the two 'preserves b' edge labels collide.", "X4: fixed chain flow: lost node attached to o (edge e3) and shown at step 1; step 3 removed, desc updated", "HP1 re-check: chain flow attaches 'no-order customers' to the RIGHT JOIN orders node at step 1; PGlite on northwind.sql: 91 customers, 89 after step 1 (FISSA, PARIS gone), 89 after step 2. Skipped optional item does not block: takeaway 'never COUNT(*)' is in the outer-join counting context of the guide. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "RIGHT JOIN = RIGHT OUTER JOIN", md: "Returns **every row of the right table** (the one after `RIGHT JOIN`) and the matching rows of the left table. Left-side columns are **NULL** when there is no match." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "a RIGHT JOIN b gives the same rows as b LEFT JOIN a",
            desc: "Both forms preserve table b and pad table a's columns with NULL when nothing matches. Only the column order of SELECT * differs.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "r", label: "a RIGHT JOIN b", sub: "b written last", tone: "definition" },
              { id: "l", label: "b LEFT JOIN a", sub: "b written first", tone: "definition" },
              { id: "res", label: "all rows of b", sub: "a's columns NULL when unmatched", tone: "result", shape: "db" },
            ],
            edges: [
              { from: "r", to: "res", label: "preserves b" },
              { from: "l", to: "res", label: "preserves b" },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "The key skill: **know which table is preserved**. Direction and table order decide it together." },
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
          code: "SELECT a.col, b.col\nFROM table_a a\nRIGHT JOIN table_b b\n  ON a.b_id = b.id;     -- every row of table_b is kept",
          annotations: [
            { line: 2, note: "Optional side: may get NULLs." },
            { line: 3, note: "Preserved side: the table **after** `RIGHT JOIN`." },
          ],
        },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: products per supplier",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** show every supplier with the number of products they supply, including suppliers with none." },
        {
          type: "code", lang: "sql",
          code: "SELECT s.supplier_id,\n       s.company_name,\n       COUNT(p.product_id) AS product_count\nFROM products p\nRIGHT JOIN suppliers s ON p.supplier_id = s.supplier_id\nGROUP BY s.supplier_id, s.company_name\nORDER BY product_count DESC, s.company_name;",
          annotations: [
            { line: 3, note: "Count the optional side: a supplier with no products gets 0." },
            { line: 5, note: "`suppliers` is on the right, so every supplier appears." },
          ],
        },
        { type: "prose", md: "**Illustrative result** (the guide labels it illustrative; re-running it on the site's Northwind data gave the same first three rows):", tone: "warning" },
        { type: "table", columns: ["supplier_id", "company_name", "product_count"], rows: [[18, "Aux joyeux ecclésiastiques", 3], [16, "Bigfoot Breweries", 3], [5, "Cooperativa de Quesos", 3]] },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["supplier_id", "company_name", "product_name"], rows: [["1", "Exotic Liquids", "Chai"], ["1", "Exotic Liquids", "Chang"], ["2", "New Orleans Cajun", "Gumbo Mix"], ["3", "Grandma Kelly", null]], caption: "products RIGHT JOIN suppliers (Grandma Kelly padded)", highlightRows: [3], tone: "warning" }],
          op: "GROUP BY supplier_id · COUNT(*) vs COUNT(p.product_id)",
          opLang: "sql",
          output: { type: "table", columns: ["supplier_id", "count_star", "product_count"], rows: [["1", "2", "2"], ["2", "1", "1"], ["3", "1", "0"]], highlightRows: [2], tone: "result" },
          caption: "Real results of the examples below (PGlite). `COUNT(*)` counts the NULL-padded row as 1; `COUNT(p.product_id)` gives 0.",
        },
        {
          type: "example",
          example: {
            title: "COUNT(*) vs COUNT(p.product_id)",
            lang: "sql",
            setup: SP_SETUP,
            code: "SELECT s.supplier_id,\n       COUNT(*)            AS count_star,\n       COUNT(p.product_id) AS product_count\nFROM products p\nRIGHT JOIN suppliers s ON p.supplier_id = s.supplier_id\nGROUP BY s.supplier_id\nORDER BY s.supplier_id;",
            run: "pglite",
            output: { kind: "table", columns: ["supplier_id", "count_star", "product_count"], rows: [["1", "2", "2"], ["2", "1", "1"], ["3", "1", "0"]] },
            walkthrough: [{ lines: [2, 3], md: "Supplier 3 has no products: one padded row, so `COUNT(*)` = 1 but `COUNT(p.product_id)` = 0." }],
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: order decides, chains preserve the newest table",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        { type: "prose", md: "The join keeps all rows of whichever table is written **after** `RIGHT JOIN`. Swap the two names and the preserved side flips." },
        {
          type: "compare",
          left: {
            title: "products RIGHT JOIN suppliers",
            tone: "definition",
            blocks: [{ type: "table", columns: ["company_name", "product_name"], rows: [["Exotic Liquids", "Chai"], ["Exotic Liquids", "Chang"], ["New Orleans Cajun", "Gumbo Mix"], ["Grandma Kelly", null]], highlightRows: [3] }],
          },
          right: {
            title: "suppliers RIGHT JOIN products",
            tone: "advanced",
            blocks: [{ type: "table", columns: ["company_name", "product_name"], rows: [["Exotic Liquids", "Chai"], ["Exotic Liquids", "Chang"], ["New Orleans Cajun", "Gumbo Mix"], [null, "Orphan Tea"]], highlightRows: [3] }],
          },
          verdict: "Same tables, same `ON`: the first keeps the supplier with no products, the second keeps the product with no supplier. Real results of the two examples below (PGlite).",
        },
        {
          type: "example",
          example: {
            title: "Suppliers preserved",
            lang: "sql",
            setup: SP_SETUP,
            code: "SELECT s.company_name, p.product_name\nFROM products p\nRIGHT JOIN suppliers s ON p.supplier_id = s.supplier_id\nORDER BY s.supplier_id, p.product_name;",
            run: "pglite",
            output: { kind: "table", columns: ["company_name", "product_name"], rows: [["Exotic Liquids", "Chai"], ["Exotic Liquids", "Chang"], ["New Orleans Cajun", "Gumbo Mix"], ["Grandma Kelly", null]] },
            walkthrough: [{ lines: [3, 3], md: "`suppliers` is after `RIGHT JOIN`: Grandma Kelly stays; Orphan Tea (no supplier) is dropped." }],
          },
        },
        {
          type: "example",
          example: {
            title: "Products preserved (names swapped)",
            lang: "sql",
            setup: SP_SETUP,
            code: "SELECT s.company_name, p.product_name\nFROM suppliers s\nRIGHT JOIN products p ON p.supplier_id = s.supplier_id\nORDER BY p.product_id;",
            run: "pglite",
            output: { kind: "table", columns: ["company_name", "product_name"], rows: [["Exotic Liquids", "Chai"], ["Exotic Liquids", "Chang"], ["New Orleans Cajun", "Gumbo Mix"], [null, "Orphan Tea"]] },
            walkthrough: [{ lines: [2, 3], md: "Now `products` is after `RIGHT JOIN`: Orphan Tea stays with a NULL supplier; Grandma Kelly is gone." }],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "In a chain, each RIGHT JOIN preserves the newest table",
            desc: "Joins run left to right. customers RIGHT JOIN orders preserves orders; that result RIGHT JOIN order_details preserves order_details. Customers without orders already vanish at the first join, so they never reach order_details.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "c", label: "customers", sub: "written first", shape: "db" },
              { id: "o", label: "RIGHT JOIN orders", sub: "now orders is preserved", tone: "definition" },
              { id: "od", label: "RIGHT JOIN order_details", sub: "final preserved table", tone: "warning" },
              { id: "lost", label: "no-order customers", sub: "vanish", tone: "warning", shape: "note" },
            ],
            edges: [
              { id: "e1", from: "c", to: "o" },
              { id: "e2", from: "o", to: "od" },
              { id: "e3", from: "o", to: "lost", style: "dashed", tone: "warning" },
            ],
            steps: [
              { label: "Step 1 keeps every order; no-order customers already drop out", show: ["c", "o", "e1", "lost", "e3"] },
              { label: "Step 2 keeps every order line", show: ["od", "e2"] },
            ],
          },
        },
        {
          type: "code", lang: "sql",
          code: "FROM customers c\nRIGHT JOIN orders o         ON o.customer_id = c.customer_id\nRIGHT JOIN order_details od ON od.order_id   = o.order_id",
          annotations: [{ line: 3, note: "Final preserved table: `order_details`, not `customers`." }],
        },
        { type: "prose", md: "To keep all customers with right joins, `customers` must be the **last** right-hand table:" },
        {
          type: "code", lang: "sql",
          code: "SELECT c.customer_id,\n       c.company_name,\n       COALESCE(ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2), 0) AS revenue\nFROM order_details od\nRIGHT JOIN orders o    ON od.order_id   = o.order_id\nRIGHT JOIN customers c ON o.customer_id = c.customer_id\nGROUP BY c.customer_id, c.company_name\nORDER BY revenue DESC;",
          annotations: [
            { line: 5, note: "Lines attached to orders: all orders kept." },
            { line: 6, note: "Orders attached to customers: all customers kept." },
            { line: 3, note: "`COALESCE(..., 0)` for customers with no lines." },
          ],
        },
        {
          type: "example",
          example: {
            title: "Customers kept by each chain order",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text);\nCREATE TABLE orders (order_id int, customer_id text);\nCREATE TABLE order_details (order_id int, amount numeric);\nINSERT INTO customers VALUES ('ALFKI'), ('BONAP'), ('FISSA');\nINSERT INTO orders VALUES (10, 'ALFKI'), (12, 'BONAP');\nINSERT INTO order_details VALUES (10, 50), (10, 20), (12, 30);",
            code: "SELECT 'customers first (preserves order_details)' AS chain,\n       COUNT(DISTINCT c.customer_id) AS customers_kept\nFROM customers c\nRIGHT JOIN orders o         ON o.customer_id = c.customer_id\nRIGHT JOIN order_details od ON od.order_id   = o.order_id\nUNION ALL\nSELECT 'customers last (preserves customers)',\n       COUNT(DISTINCT c.customer_id)\nFROM order_details od\nRIGHT JOIN orders o    ON od.order_id   = o.order_id\nRIGHT JOIN customers c ON o.customer_id = c.customer_id;",
            run: "pglite",
            output: { kind: "table", columns: ["chain", "customers_kept"], rows: [["customers first (preserves order_details)", "2"], ["customers last (preserves customers)", "3"]] },
            walkthrough: [
              { lines: [3, 5], md: "FISSA has no orders, so it never reaches `order_details`: 2 customers." },
              { lines: [9, 11], md: "With `customers` last, FISSA is kept: 3 customers." },
            ],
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
          type: "compare",
          left: { title: "Wrong chain direction (Q49)", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "customers RIGHT JOIN orders RIGHT JOIN order_details" }] },
          right: { title: "Keep customers", tone: "result", blocks: [{ type: "code", lang: "sql", code: "order_details RIGHT JOIN orders RIGHT JOIN customers" }] },
          verdict: "A recorded mistake on this site: the first form preserved `order_details`, so no-order customers were dropped. Put the table to keep last, or rewrite with `LEFT JOIN` from it.",
        },
        {
          type: "example",
          example: {
            title: "WHERE on the left table undoes the outer join",
            lang: "sql",
            setup: "CREATE TABLE suppliers (supplier_id int, company_name text);\nCREATE TABLE products (product_id int, product_name text, supplier_id int, discontinued boolean);\nINSERT INTO suppliers VALUES (1, 'Exotic Liquids'), (2, 'New Orleans Cajun'), (3, 'Grandma Kelly');\nINSERT INTO products VALUES (1, 'Chai', 1, false), (2, 'Chang', 1, true), (3, 'Gumbo Mix', 2, true);",
            code: "SELECT 'filter in ON' AS placement, s.supplier_id, COUNT(p.product_id) AS active_products\nFROM products p\nRIGHT JOIN suppliers s ON p.supplier_id = s.supplier_id AND p.discontinued = false\nGROUP BY s.supplier_id\nUNION ALL\nSELECT 'filter in WHERE', s.supplier_id, COUNT(p.product_id)\nFROM products p\nRIGHT JOIN suppliers s ON p.supplier_id = s.supplier_id\nWHERE p.discontinued = false\nGROUP BY s.supplier_id\nORDER BY 1, 2;",
            run: "pglite",
            output: { kind: "table", columns: ["placement", "supplier_id", "active_products"], rows: [["filter in ON", "1", "1"], ["filter in ON", "2", "0"], ["filter in ON", "3", "0"], ["filter in WHERE", "1", "1"]] },
            walkthrough: [
              { lines: [3, 3], md: "In `ON`: every supplier stays, with 0 active products where none match." },
              { lines: [9, 9], md: "In `WHERE`: NULL-padded and non-matching rows are removed: an inner join." },
            ],
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**Selecting an ungrouped column**: the same Q49 attempt selected `contact_name` without grouping it. Group by the primary key and include display columns, or aggregate them.",
            "**`WHERE` on the left table**: `WHERE p.discontinued = false` removes the NULL rows of unmatched suppliers. Move it into `ON`.",
            "**`COUNT(*)` with an outer join**: it counts the NULL-padded row. Count a column from the optional side.",
            "**Mixing LEFT and RIGHT in one chain**: legal but hard to reason about. Pick one direction.",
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
          title: "Which join?",
          columns: [{ title: "Prefer", tone: "result" }],
          rows: [
            { label: "Keep all rows of one table", cells: ["`LEFT JOIN` with that table first (most readable)"], verdict: "good" },
            { label: "Same, but the preserved table is already last in a long query", cells: ["`RIGHT JOIN`"], verdict: "neutral" },
            { label: "Keep unmatched rows from both sides", cells: ["`FULL OUTER JOIN`"], verdict: "neutral" },
            { label: "Keep only matches", cells: ["`INNER JOIN`"], verdict: "neutral" },
          ],
          note: "Many teams avoid `RIGHT JOIN` and always write `LEFT JOIN` with the preserved table first: readers expect the main table in `FROM`. Every right join can be rewritten as a left join by swapping table order; interviewers still ask about it to test which side is preserved.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What is the difference between LEFT JOIN and RIGHT JOIN?",
        "Which table is preserved in a chain of RIGHT JOINs?",
        "Why would anyone use RIGHT JOIN instead of LEFT JOIN?",
        "How do you count related rows correctly with a RIGHT JOIN?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "LEFT JOIN vs RIGHT JOIN?", md: "`LEFT JOIN` keeps all rows of the table before the keyword; `RIGHT JOIN` keeps all rows of the table after it. `a RIGHT JOIN b` equals `b LEFT JOIN a`, apart from column order." },
            { title: "Preserved table in a chain of RIGHT JOINs?", md: "The table on the right of the **last** `RIGHT JOIN`. Joins run left to right, so each preserves the newly added table; earlier tables can lose rows." },
            { title: "Why use RIGHT JOIN at all?", md: "Convenience: adding a table at the end of an existing query that must be fully preserved. Any `RIGHT JOIN` can be rewritten as a `LEFT JOIN`, which most style guides prefer." },
            { title: "Counting related rows correctly?", md: "`COUNT` a non-null column of the left (optional) table, such as `COUNT(p.product_id)`: unmatched rows count as 0. `COUNT(*)` would count them as 1." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`RIGHT JOIN` keeps every row of the table written **after** it; the other side gets NULLs.",
    "`a RIGHT JOIN b` = `b LEFT JOIN a` (apart from column order).",
    "In a chain, each `RIGHT JOIN` preserves the newest table: put the table to keep last.",
    "Left-table filters go in `ON`; in `WHERE` they turn the query into an inner join.",
    "Count a column of the optional side, never `COUNT(*)`.",
    "Most style guides prefer `LEFT JOIN` with the preserved table first.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
