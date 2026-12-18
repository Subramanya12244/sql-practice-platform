import { defineHandwrittenNote } from "../../../lib/dual/types";

const CO_SETUP =
  "CREATE TABLE customers (customer_id text, company_name text);\nCREATE TABLE orders (order_id int, customer_id text, order_date date);\nINSERT INTO customers VALUES ('ALFKI', 'Alfreds'), ('BONAP', 'Bon app'), ('FISSA', 'FISSA');\nINSERT INTO orders VALUES (10, 'ALFKI', '1997-08-25'), (11, 'ALFKI', '1998-01-15'), (12, 'BONAP', '1997-10-03');";

/** Handwritten counterpart of content/concepts/left-join.md (/concepts/left-join). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:left-join",
  sourceHash: "e7dd4ab1814b",
  title: "LEFT JOIN: keep every left row",
  summary: "A LEFT JOIN keeps every row of the left table and pads the right side with NULL when nothing matches; that NULL powers anti joins, and it is also why WHERE filters, COUNT(*) and broken chains quietly undo it.",
  author: "C2b",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H4r", notes: ["Content: passed. Re-run: FISSA 0, PARIS 0, BOTTM 1 are the first three of 91 rows, matching the 'illustrative, re-run gave same first three rows' label. NULL padding, fan-out and INNER-breaks-chain diagrams correct; pglite examples pass; code verbatim.", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 11 pages, title and all 9 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-B headers wrap (customer_i/d)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "LEFT JOIN = LEFT OUTER JOIN", md: "Returns **every row of the left table**, plus matching rows of the right table. A left row with no match is **not dropped**: its right-side columns come back as **NULL**." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "What happens to each left row in a LEFT JOIN",
            desc: "Each left row is checked against the ON condition. With one or more matches it is repeated once per match. With no match it appears once, with NULL in every right-side column. Either way it survives.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "row", label: "left row", sub: "e.g. one customer", shape: "db" },
              { id: "q", label: "ON matches?", shape: "diamond" },
              { id: "many", label: "1 row per match", sub: "fan-out: 2 orders → 2 rows", tone: "result" },
              { id: "pad", label: "1 row, right side NULL", sub: "never ordered → still listed", tone: "warning" },
              { id: "out", label: "result", sub: "≥ left table's row count", tone: "result", shape: "pill" },
            ],
            edges: [
              { id: "e1", from: "row", to: "q" },
              { id: "e2", from: "q", to: "many", label: "yes" },
              { id: "e3", from: "q", to: "pad", label: "no" },
              { id: "e4", from: "many", to: "out" },
              { id: "e5", from: "pad", to: "out" },
            ],
            steps: [
              { label: "Every left row is tested", show: ["row", "q", "e1"] },
              { label: "Matches repeat the left row (fan-out)", show: ["many", "e2"] },
              { label: "No match: one row padded with NULL", show: ["pad", "e3"] },
              { label: "Nothing from the left is lost", show: ["out", "e4", "e5"] },
            ],
          },
        },
        { type: "margin", tone: "definition", md: "Question words that call for it: **\"all customers\"**, **\"including those with none\"**, **\"never ordered\"**." },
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
          code: "SELECT a.col, b.col\nFROM table_a a\nLEFT JOIN table_b b\n  ON b.a_id = a.id;\n\n-- Anti join: left rows with no match\nSELECT a.*\nFROM table_a a\nLEFT JOIN table_b b ON b.a_id = a.id\nWHERE b.a_id IS NULL;",
          annotations: [
            { line: 2, note: "The **left** (preserved) table comes first, in `FROM`." },
            { line: 4, note: "The match condition lives in `ON`." },
            { line: 10, note: "Keep only padded rows: the left rows that matched nothing." },
          ],
        },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: orders per customer, zeros included",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** list every customer with their number of orders, including customers who have never ordered." },
        {
          type: "code", lang: "sql",
          code: "SELECT c.customer_id,\n       c.company_name,\n       COUNT(o.order_id) AS order_count\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nGROUP BY c.customer_id, c.company_name\nORDER BY order_count ASC, c.customer_id;",
          annotations: [
            { line: 3, note: "Count a **right-side** column: NULLs are not counted, so no orders → 0." },
            { line: 5, note: "`customers` is preserved: all of them reach `GROUP BY`." },
          ],
        },
        { type: "prose", md: "**Illustrative result** (the guide labels it illustrative; re-running it on the site's Northwind data gave the same first three rows):", tone: "warning" },
        { type: "table", columns: ["customer_id", "company_name", "order_count"], rows: [["FISSA", "FISSA Fabrica Inter. Salchichas", 0], ["PARIS", "Paris spécialités", 0], ["BOTTM", "Bottom-Dollar Markets", 1]] },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["customer_id", "order_id", "order_date"], rows: [["ALFKI", "10", "1997-08-25"], ["ALFKI", "11", "1998-01-15"], ["BONAP", "12", "1997-10-03"], ["FISSA", null, null]], caption: "after the LEFT JOIN (FISSA padded with NULL)", highlightRows: [3], tone: "warning" }],
          op: "GROUP BY customer_id · COUNT(*) vs COUNT(o.order_id)",
          opLang: "sql",
          output: { type: "table", columns: ["customer_id", "count_star", "count_orders"], rows: [["ALFKI", "2", "2"], ["BONAP", "1", "1"], ["FISSA", "1", "0"]], highlightRows: [2], tone: "result" },
          caption: "Real results of the two examples below (PGlite). The padded row still **exists**, so `COUNT(*)` sees it as 1; `COUNT(o.order_id)` skips its NULL and gives 0.",
        },
        {
          type: "example",
          example: {
            title: "The joined rows before grouping",
            lang: "sql",
            setup: CO_SETUP,
            code: "SELECT c.customer_id, o.order_id, o.order_date\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nORDER BY c.customer_id, o.order_id;",
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "order_id", "order_date"], rows: [["ALFKI", "10", "1997-08-25"], ["ALFKI", "11", "1998-01-15"], ["BONAP", "12", "1997-10-03"], ["FISSA", null, null]] },
            walkthrough: [
              { lines: [3, 3], md: "ALFKI matches two orders and repeats (fan-out); FISSA matches none and appears once with NULLs." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "COUNT(*) vs COUNT(right column)",
            lang: "sql",
            setup: CO_SETUP,
            code: "SELECT c.customer_id,\n       COUNT(*)          AS count_star,\n       COUNT(o.order_id) AS count_orders\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nGROUP BY c.customer_id\nORDER BY c.customer_id;",
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "count_star", "count_orders"], rows: [["ALFKI", "2", "2"], ["BONAP", "1", "1"], ["FISSA", "1", "0"]] },
            walkthrough: [
              { lines: [2, 3], md: "Same groups, different answers for FISSA: `COUNT(*)` counts rows, `COUNT(o.order_id)` counts non-NULL order ids." },
            ],
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: three rules, anti joins, chains",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Every left row is kept at least once", tone: "result" },
            { title: "Several matches → it repeats once per match", md: "Fan-out: row counts grow with the number of matches." },
            { title: "No match → it appears once with NULL in every right-side column", md: "That NULL is what powers the **anti join**.", tone: "warning" },
          ],
        },
        { type: "callout", tone: "definition", title: "Anti join", md: "Filter `WHERE right_key IS NULL` to keep only the left rows that had **no** match." },
        {
          type: "code", lang: "sql",
          code: "-- Products that have never been ordered\nSELECT p.product_id, p.product_name\nFROM products p\nLEFT JOIN order_details od ON od.product_id = p.product_id\nWHERE od.product_id IS NULL;",
          annotations: [
            { line: 5, note: "Test the **join key** (or a primary key): it cannot be NULL in a real match, so NULL here means \"no match\"." },
          ],
        },
        { type: "margin", tone: "warning", md: "Testing a nullable column instead would also keep real matches that just have a missing value there." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Chained left joins: every link must stay LEFT",
            desc: "customers left join orders left join order_details keeps all customers. Switching the second link to an inner join drops customers without orders again, because their NULL order_id matches no order line.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "c", label: "customers", sub: "all kept", shape: "db" },
              { id: "o", label: "LEFT JOIN orders", sub: "no orders → NULL order_id", tone: "definition" },
              { id: "od", label: "LEFT JOIN order_details", sub: "NULL order_id → NULL lines", tone: "result" },
              { id: "bad", label: "INNER JOIN order_details", sub: "NULL order_id matches nothing → row dropped", tone: "warning" },
            ],
            edges: [
              { from: "c", to: "o" },
              { from: "o", to: "od", label: "keeps zero-order customers" },
              { from: "o", to: "bad", label: "breaks the chain", style: "dashed", tone: "warning" },
            ],
          },
        },
        {
          type: "code", lang: "sql",
          code: "SELECT c.customer_id,\n       COALESCE(ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2), 0) AS revenue\nFROM customers c\nLEFT JOIN orders o         ON o.customer_id = c.customer_id\nLEFT JOIN order_details od ON od.order_id   = o.order_id\nGROUP BY c.customer_id\nORDER BY revenue;",
          annotations: [
            { line: 2, note: "`SUM` over only NULLs is NULL; `COALESCE(..., 0)` turns \"no orders\" into 0." },
            { line: 5, note: "The second link stays `LEFT` too." },
          ],
        },
        {
          type: "example",
          example: {
            title: "LEFT then LEFT vs LEFT then INNER",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text);\nCREATE TABLE orders (order_id int, customer_id text);\nCREATE TABLE order_details (order_id int, amount numeric);\nINSERT INTO customers VALUES ('ALFKI'), ('BONAP'), ('FISSA');\nINSERT INTO orders VALUES (10, 'ALFKI'), (12, 'BONAP');\nINSERT INTO order_details VALUES (10, 50), (10, 20), (12, 30);",
            code: "SELECT 'LEFT then LEFT' AS chain, c.customer_id, SUM(od.amount) AS raw_sum,\n       COALESCE(SUM(od.amount), 0) AS revenue\nFROM customers c\nLEFT JOIN orders o         ON o.customer_id = c.customer_id\nLEFT JOIN order_details od ON od.order_id   = o.order_id\nGROUP BY c.customer_id\nUNION ALL\nSELECT 'LEFT then INNER', c.customer_id, SUM(od.amount), COALESCE(SUM(od.amount), 0)\nFROM customers c\nLEFT JOIN orders o          ON o.customer_id = c.customer_id\nINNER JOIN order_details od ON od.order_id   = o.order_id\nGROUP BY c.customer_id\nORDER BY 1 DESC, 2;",
            run: "pglite",
            output: { kind: "table", columns: ["chain", "customer_id", "raw_sum", "revenue"], rows: [["LEFT then LEFT", "ALFKI", "70", "70"], ["LEFT then LEFT", "BONAP", "30", "30"], ["LEFT then LEFT", "FISSA", null, "0"], ["LEFT then INNER", "ALFKI", "70", "70"], ["LEFT then INNER", "BONAP", "30", "30"]] },
            walkthrough: [
              { lines: [1, 2], md: "FISSA survives the all-LEFT chain: `raw_sum` is NULL, `COALESCE` shows 0." },
              { lines: [10, 11], md: "One `INNER` link and FISSA disappears from the result entirely." },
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
          left: { title: "Wrong: right-table filter in WHERE", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "LEFT JOIN orders o ... WHERE o.order_date >= '1998-01-01'" }] },
          right: { title: "Right: filter inside ON", tone: "result", blocks: [{ type: "code", lang: "sql", code: "ON o.customer_id = c.customer_id AND o.order_date >= DATE '1998-01-01'" }] },
          verdict: "Padded rows have NULL `order_date`; the `WHERE` comparison is not true, so they are removed and the query becomes an inner join.",
        },
        {
          type: "example",
          example: {
            title: "Same condition, two placements",
            lang: "sql",
            setup: CO_SETUP,
            code: "SELECT 'condition in ON' AS placement, c.customer_id, o.order_id\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\n                  AND o.order_date >= DATE '1998-01-01'\nUNION ALL\nSELECT 'condition in WHERE', c.customer_id, o.order_id\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nWHERE o.order_date >= DATE '1998-01-01'\nORDER BY 1, 2;",
            run: "pglite",
            output: { kind: "table", columns: ["placement", "customer_id", "order_id"], rows: [["condition in ON", "ALFKI", "11"], ["condition in ON", "BONAP", null], ["condition in ON", "FISSA", null], ["condition in WHERE", "ALFKI", "11"]] },
            walkthrough: [
              { lines: [3, 4], md: "In `ON` the date only restricts which orders match: all three customers stay." },
              { lines: [9, 9], md: "In `WHERE` it filters after the join: BONAP and FISSA are gone." },
            ],
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**`COUNT(*)` instead of `COUNT(right_col)`**: customers with zero orders get counted as 1.",
            "**Breaking the chain**: a later `INNER JOIN` on a right-side table drops the unmatched left rows. Keep every downstream link `LEFT`.",
            "**Forgetting `COALESCE` on `SUM`**: zero-order customers show NULL revenue, which sorts and displays oddly.",
            "**NULL sort position**: PostgreSQL sorts NULLs last in `ASC` and first in `DESC`. `MAX(o.order_date) DESC` puts never-ordered customers on top unless you add `NULLS LAST`.",
            "**Concatenating names across a left join**: `e.first_name || ' ' || e.last_name` returns NULL for a missing employee, but `CONCAT(...)` returns `' '`. Pick based on whether NULL is the required output.",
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
          title: "\"Rows in A with no match in B\": three idioms",
          columns: [{ title: "NULL-safe" }, { title: "Notes" }],
          rows: [
            { label: "`LEFT JOIN ... WHERE b.key IS NULL`", cells: ["Yes", "Easy to extend with right-side columns"], verdict: "good" },
            { label: "`NOT EXISTS (SELECT 1 FROM b WHERE b.key = a.key)`", cells: ["Yes", "Clearest intent; the planner treats it as an anti join"], verdict: "good" },
            { label: "`NOT IN (SELECT b.key FROM b)`", cells: ["**No**", "Returns zero rows if any `b.key` is NULL"], verdict: "bad" },
          ],
          note: "Use `INNER JOIN` when unmatched rows should be excluded, and `FULL OUTER JOIN` when unmatched rows from both sides matter.",
        },
        {
          type: "code", lang: "sql",
          code: "SELECT c.customer_id, c.company_name\nFROM customers c\nWHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id);",
          annotations: [{ line: 3, note: "Correlated: \"no order exists for this customer\"." }],
        },
        {
          type: "example",
          example: {
            title: "One NULL in orders.customer_id breaks NOT IN",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text, company_name text);\nCREATE TABLE orders (order_id int, customer_id text);\nINSERT INTO customers VALUES ('ALFKI', 'Alfreds'), ('BONAP', 'Bon app'), ('FISSA', 'FISSA');\nINSERT INTO orders VALUES (10, 'ALFKI'), (12, 'BONAP'), (13, NULL);",
            code: "SELECT 'NOT IN' AS idiom, COUNT(*) AS never_ordered\nFROM customers c\nWHERE c.customer_id NOT IN (SELECT customer_id FROM orders)\nUNION ALL\nSELECT 'NOT EXISTS', COUNT(*)\nFROM customers c\nWHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)\nUNION ALL\nSELECT 'LEFT JOIN ... IS NULL', COUNT(*)\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nWHERE o.order_id IS NULL;",
            run: "pglite",
            output: { kind: "table", columns: ["idiom", "never_ordered"], rows: [["NOT IN", "0"], ["NOT EXISTS", "1"], ["LEFT JOIN ... IS NULL", "1"]] },
            walkthrough: [
              { lines: [3, 3], md: "`'FISSA' <> NULL` is unknown, so `NOT IN` is never true: 0 rows." },
              { lines: [5, 12], md: "Both NULL-safe idioms find FISSA." },
            ],
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What is the difference between LEFT JOIN and INNER JOIN?",
        "How do you find customers who have never placed an order?",
        "Why does a WHERE condition turn my LEFT JOIN into an INNER JOIN?",
        "Is LEFT JOIN the same as LEFT OUTER JOIN?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "LEFT JOIN vs INNER JOIN?", md: "`INNER JOIN` keeps only rows with a match in both tables. `LEFT JOIN` keeps every left row and fills right-side columns with NULL when nothing matches, so its row count is always at least the left table's." },
            { title: "Customers who never ordered?", md: "Left join `customers` to `orders` and keep `o.order_id IS NULL`, or `WHERE NOT EXISTS` with a correlated subquery on `orders`. Avoid `NOT IN` if the subquery column can be NULL." },
            { title: "Why does WHERE turn it into an INNER JOIN?", md: "Unmatched rows have NULL right-side columns; any comparison with NULL is not true, so `WHERE` removes them. Put right-table conditions in `ON`." },
            { title: "LEFT JOIN = LEFT OUTER JOIN?", md: "Yes. `OUTER` is optional; both produce identical results in PostgreSQL and standard SQL." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Every left row survives: matches repeat it, no match pads the right side with NULL.",
    "Anti join: `LEFT JOIN ... WHERE right_key IS NULL`; test the join key or a primary key.",
    "Count a right-side column: `COUNT(*)` counts the padded row as 1.",
    "Right-table filters go in `ON`; in `WHERE` they turn the query into an inner join.",
    "Keep every link of a chain `LEFT`, and wrap `SUM` in `COALESCE(..., 0)`.",
    "`NOT IN` returns nothing if the subquery has a NULL; prefer `NOT EXISTS`.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
