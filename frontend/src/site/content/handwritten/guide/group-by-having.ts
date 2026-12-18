import { defineHandwrittenNote } from "../../../lib/dual/types";

const SHOP_SETUP =
  "CREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, country text);\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text REFERENCES customers, amount numeric);\nINSERT INTO customers VALUES ('ALFKI', 'Alfreds Futterkiste', 'Germany'), ('BONAP', 'Bon app''', 'France'), ('FOLKO', 'Folk och fä HB', 'Sweden');\nINSERT INTO orders VALUES (1, 'ALFKI', 3000), (2, 'ALFKI', 2500), (3, 'BONAP', 1200), (4, 'FOLKO', 9000), (5, 'FOLKO', 4000), (6, 'BONAP', 800);";

/** Handwritten counterpart of content/concepts/group-by-having.md (/concepts/group-by-having). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:group-by-having",
  sourceHash: "66f8467b6f20",
  title: "GROUP BY and HAVING: summarise groups, then filter them",
  summary: "GROUP BY collapses rows that share values into one summary row per group; WHERE filters rows before grouping and HAVING filters groups after the aggregates are computed.",
  author: "C1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H2", notes: ["Content: passed. All 3 source code blocks verbatim; logical order, WHERE vs HAVING, functional dependency on the primary key, alias rule, above-average two-pass pattern, every mistake, use table and interview answers match. Converter point checked: the table labelled \"same rows when re-run\" re-run on northwind.sql in PGlite: identical (FOLKO 12905.32, GOURL 9578.85, BOLID 8095.04). 3 new pglite examples verified by test.", "Visual: passed. Playwright scan (e2e/dual-qa-h2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, heading order and console checks clean; the only hits are engine-wide (E1 .vn-ic contrast 4.41:1, edge-label overlaps), which are reported to the lead and do not fail notes. PDF check (dualQaPdfH2.test.ts) passed; screenshots sampled."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        {
          type: "glossary",
          items: [
            { term: "GROUP BY", md: "Collapses rows sharing the same values in one or more columns into **one summary row**, so `SUM`, `COUNT`, `AVG` run **per group**.", tone: "definition" },
            { term: "HAVING", md: "Filters **groups**, after the aggregates are computed. Answers \"which customers spent more than $10,000?\", which `WHERE` alone cannot.", tone: "definition" },
          ],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["order_id", "customer_id", "amount"], rows: [[1, "ALFKI", 3000], [2, "ALFKI", 2500], [3, "BONAP", 1200], [4, "FOLKO", 9000], [5, "FOLKO", 4000], [6, "BONAP", 800]], highlightRows: [5], caption: "orders: order 6 fails WHERE amount >= 1000" },
          ],
          op: "WHERE amount >= 1000 → GROUP BY customer → HAVING SUM(amount) > 5000",
          opLang: "sql",
          output: { type: "table", columns: ["customer_id", "company_name", "orders", "revenue"], rows: [["FOLKO", "Folk och fä HB", "2", "13000"], ["ALFKI", "Alfreds Futterkiste", "2", "5500"]], tone: "result" },
          caption: "Real result of the example below (PGlite). WHERE removed one **row**; BONAP's group (1200) was removed by HAVING as a **group**.",
        },
        {
          type: "example",
          example: {
            title: "WHERE filters rows, HAVING filters groups",
            lang: "sql",
            setup: SHOP_SETUP,
            code: "SELECT c.customer_id,\n       c.company_name,\n       COUNT(*)      AS orders,\n       SUM(o.amount) AS revenue\nFROM customers c\nJOIN orders o ON o.customer_id = c.customer_id\nWHERE o.amount >= 1000\nGROUP BY c.customer_id\nHAVING SUM(o.amount) > 5000\nORDER BY revenue DESC;",
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "company_name", "orders", "revenue"], rows: [["FOLKO", "Folk och fä HB", "2", "13000"], ["ALFKI", "Alfreds Futterkiste", "2", "5500"]] },
            walkthrough: [
              { lines: [7, 7], md: "Row filter first: order 6 (800) never reaches a group." },
              { lines: [8, 8], md: "Groups: ALFKI 5500, BONAP 1200, FOLKO 13000. `company_name` is allowed without grouping because `customer_id` is the primary key (functional dependency)." },
              { lines: [9, 9], md: "Group filter: BONAP is dropped." },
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
          code: "SELECT group_col, AGG_FUNC(value_col) AS metric\nFROM some_table\nWHERE row_condition          -- filters rows BEFORE grouping\nGROUP BY group_col\nHAVING AGG_FUNC(value_col) > threshold   -- filters groups AFTER grouping\nORDER BY metric DESC;",
          annotations: [
            { line: 1, note: "Every selected column: grouped or aggregated." },
            { line: 4, note: "Sets the grain: one output row per group." },
            { line: 5, note: "Repeat the aggregate expression, not the alias." },
            { line: 6, note: "`ORDER BY` may use the alias." },
          ],
        },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: customers above $5,000",
      kicker: "3",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** which customers have generated more than $5,000 in net revenue?" },
        {
          type: "code", lang: "sql",
          code: "SELECT c.customer_id,\n       c.company_name,\n       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue\nFROM customers c\nJOIN orders o         ON o.customer_id = c.customer_id\nJOIN order_details od ON od.order_id   = o.order_id\nGROUP BY c.customer_id, c.company_name\nHAVING SUM(od.unit_price * od.quantity * (1 - od.discount)) > 5000\nORDER BY revenue DESC;",
          annotations: [
            { line: 6, note: "One row per order line." },
            { line: 7, note: "One row per customer." },
            { line: 8, note: "Same expression again: the alias `revenue` does not exist yet." },
            { line: 9, note: "Here the alias is fine." },
          ],
        },
        { type: "prose", md: "**Result as printed in the guide** (re-run on this site's Northwind data during conversion: same rows):" },
        { type: "table", columns: ["customer_id", "company_name", "revenue"], rows: [["FOLKO", "Folk och fä HB", "12905.32"], ["GOURL", "Gourmet Lanchonetes", "9578.85"], ["BOLID", "Bólido Comidas preparadas", "8095.04"]] },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: the logical order",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Logical evaluation order of a grouped query",
            desc: "FROM and JOIN, then WHERE, then GROUP BY, then the aggregates, then HAVING, then SELECT, then ORDER BY, then LIMIT. WHERE runs before aggregates exist; HAVING runs before SELECT aliases exist; ORDER BY runs after them.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "from", label: "FROM / JOIN", shape: "db" },
              { id: "where", label: "WHERE", sub: "rows · no aggregates", tone: "definition" },
              { id: "group", label: "GROUP BY", sub: "sets the grain", tone: "definition" },
              { id: "agg", label: "aggregates", sub: "SUM, COUNT, AVG", tone: "advanced" },
              { id: "having", label: "HAVING", sub: "groups · no SELECT aliases", tone: "definition" },
              { id: "select", label: "SELECT", sub: "aliases created", tone: "result" },
              { id: "order", label: "ORDER BY", sub: "alias OK" },
              { id: "limit", label: "LIMIT" },
            ],
            edges: [
              { from: "from", to: "where" }, { from: "where", to: "group" }, { from: "group", to: "agg" },
              { from: "agg", to: "having" }, { from: "having", to: "select" }, { from: "select", to: "order" }, { from: "order", to: "limit" },
            ],
            notes: [
              { target: "where", md: "`WHERE SUM(...)` → error: aggregates do not exist yet.", tone: "warning" },
              { target: "having", md: "`HAVING revenue > 5000` → no alias yet: repeat the expression.", tone: "warning" },
            ],
          },
        },
        {
          type: "comparison",
          title: "Each clause's job",
          columns: [{ title: "Sees" }, { title: "Rule" }],
          rows: [
            { label: "`WHERE`", cells: ["Individual rows", "Cannot reference `SUM(...)` or any aggregate"] },
            { label: "`GROUP BY`", cells: ["Rows → groups", "Every `SELECT` column grouped or aggregated; grouping by a primary key lets you select its functionally dependent columns (e.g. `c.company_name`)"] },
            { label: "`HAVING`", cells: ["One row per group", "Can compare aggregate values"] },
            { label: "`ORDER BY`", cells: ["Final rows", "May use `SELECT` aliases"] },
          ],
        },
        {
          type: "compare",
          left: { title: "Error: alias not yet defined", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "HAVING revenue > 5000" }] },
          right: { title: "Repeat the expression", tone: "result", blocks: [{ type: "code", lang: "sql", code: "HAVING SUM(od.unit_price * od.quantity * (1 - od.discount)) > 5000" }] },
          verdict: "PostgreSQL allows `ORDER BY revenue`, but not `HAVING revenue > 5000`.",
        },
        { type: "callout", tone: "advanced", title: "\"Above average\" needs two passes", md: "Compare each group to the average of all groups. Aggregates cannot be nested (`AVG(SUM(...))` is an error), so aggregate per group first, then compare." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Pass 1 groups, pass 2 compares with the average of the groups",
            desc: "orders joined to order_details are grouped by customer into customer_revenue. A scalar subquery averages customer_revenue. The outer query keeps customers whose revenue is above that average.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "orders ⋈ order_details", shape: "db" },
              { id: "cr", label: "customer_revenue", sub: "SUM per customer", tone: "definition" },
              { id: "avg", label: "(SELECT AVG(revenue) FROM customer_revenue)", sub: "one number", tone: "advanced" },
              { id: "out", label: "WHERE revenue > average", tone: "result" },
            ],
            edges: [
              { from: "src", to: "cr", label: "pass 1: GROUP BY" },
              { from: "cr", to: "avg", label: "pass 2" },
              { from: "cr", to: "out" },
              { from: "avg", to: "out", style: "dashed" },
            ],
          },
        },
        {
          type: "code", lang: "sql",
          code: "WITH customer_revenue AS (\n    SELECT o.customer_id,\n           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue\n    FROM orders o\n    JOIN order_details od ON od.order_id = o.order_id\n    GROUP BY o.customer_id\n)\nSELECT customer_id, revenue\nFROM customer_revenue\nWHERE revenue > (SELECT AVG(revenue) FROM customer_revenue)\nORDER BY revenue DESC;",
          annotations: [
            { line: 6, note: "Pass 1: one row per customer." },
            { line: 10, note: "Pass 2: `WHERE` works here because `revenue` is now a column of the CTE." },
          ],
        },
        {
          type: "example",
          example: {
            title: "Above the average customer",
            lang: "sql",
            setup: SHOP_SETUP,
            code: "WITH customer_revenue AS (\n    SELECT customer_id, SUM(amount) AS revenue\n    FROM orders\n    GROUP BY customer_id\n)\nSELECT customer_id, revenue,\n       ROUND((SELECT AVG(revenue) FROM customer_revenue), 2) AS avg_of_customers\nFROM customer_revenue\nWHERE revenue > (SELECT AVG(revenue) FROM customer_revenue)\nORDER BY revenue DESC;",
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "revenue", "avg_of_customers"], rows: [["FOLKO", "13000", "6833.33"]] },
            walkthrough: [
              { lines: [1, 5], md: "Totals: ALFKI 5500, BONAP 2000, FOLKO 13000." },
              { lines: [7, 9], md: "Average of the three totals = 20500 / 3; only FOLKO is above it." },
            ],
          },
        },
        { type: "margin", tone: "definition", md: "Alternative: `HAVING SUM(...) > (SELECT AVG(...) FROM (...) t)` directly on the grouped query; the CTE version is easier to read." },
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
          left: { title: "Error", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WHERE SUM(quantity) > 100" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "sql", code: "HAVING SUM(quantity) > 100" }] },
          verdict: "\"aggregate functions are not allowed in WHERE\": move aggregate conditions to `HAVING`.",
        },
        {
          type: "compare",
          left: { title: "Filters late", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "HAVING country = 'Germany'" }] },
          right: { title: "Filters early", tone: "result", blocks: [{ type: "code", lang: "sql", code: "WHERE country = 'Germany'" }] },
          verdict: "A row condition in `HAVING` works only if `country` is grouped, and later than needed. In `WHERE`, fewer rows are grouped.",
        },
        {
          type: "compare",
          left: { title: "Names can collide", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "GROUP BY first_name" }] },
          right: { title: "Key, plus display columns", tone: "result", blocks: [{ type: "code", lang: "sql", code: "GROUP BY employee_id, first_name, last_name" }] },
          verdict: "Two employees can share a name: group by the key.",
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**Nesting aggregates**: `AVG(COUNT(*))` is invalid. Aggregate per group in a CTE or derived table, then aggregate again.",
            "**Averaging at the wrong grain**: average order value = revenue per order, averaged across orders. Averaging line-item revenue gives a different, smaller number. Build per-order totals first.",
            "**Fan-out inflating counts**: `orders` joined to `order_details` repeats each order per line. Use `COUNT(DISTINCT o.order_id)`.",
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
            { label: "One summary row per group", cells: ["`GROUP BY`"] },
            { label: "Filter groups by an aggregate", cells: ["`HAVING`"] },
            { label: "Keep every detail row and show its group total next to it", cells: ["Window function: `SUM(...) OVER (PARTITION BY ...)`"] },
            { label: "Compare a group to the average of all groups", cells: ["CTE + scalar subquery, or `HAVING` with a subquery"] },
            { label: "Remove duplicate rows without aggregation", cells: ["`SELECT DISTINCT`"] },
          ],
          note: "Window functions do not collapse rows (\"each product and its category total\"); `GROUP BY` suits reports with one row per entity.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What is the difference between WHERE and HAVING?",
        "Can you use HAVING without GROUP BY?",
        "Why does PostgreSQL say a column must appear in the GROUP BY clause?",
        "How do you find groups above the overall average?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "WHERE vs HAVING?", md: "`WHERE` filters rows before grouping and cannot use aggregates; `HAVING` filters groups after aggregation and can. Row conditions in `WHERE` for efficiency, aggregate conditions in `HAVING`." },
            { title: "HAVING without GROUP BY?", md: "Yes: the whole result is one group, so `HAVING` decides whether that single summary row is returned. `SELECT COUNT(*) FROM orders HAVING COUNT(*) > 500` returns one row or none." },
            { title: "\"Column must appear in the GROUP BY clause\"?", md: "Each output row stands for many input rows, so a non-aggregated column would be ambiguous. Exception: columns functionally dependent on a grouped primary key." },
            { title: "Groups above the overall average?", md: "Per-group aggregate in a CTE or derived table, then compare with `AVG` of that set in a scalar subquery. `AVG(SUM(...))` cannot be nested in one level." },
          ],
        },
        {
          type: "example",
          example: {
            title: "HAVING without GROUP BY: one row or none",
            lang: "sql",
            setup: SHOP_SETUP,
            code: "SELECT 'more than 3 orders' AS test, COUNT(*) AS n FROM orders HAVING COUNT(*) > 3\nUNION ALL\nSELECT 'more than 10 orders', COUNT(*) FROM orders HAVING COUNT(*) > 10;",
            run: "pglite",
            output: { kind: "table", columns: ["test", "n"], rows: [["more than 3 orders", "6"]] },
            walkthrough: [
              { lines: [1, 1], md: "6 orders > 3: the single summary row is returned." },
              { lines: [3, 3], md: "6 is not > 10: that query returns no row at all." },
            ],
          },
        },
      ],
    },
  ],
  takeaways: [
    "`GROUP BY` sets the grain: one output row per group.",
    "Order: FROM → WHERE → GROUP BY → aggregates → HAVING → SELECT → ORDER BY → LIMIT.",
    "`WHERE` = row filter (no aggregates); `HAVING` = group filter (aggregates OK, no `SELECT` aliases).",
    "Every selected column must be grouped or aggregated (or depend on a grouped primary key).",
    "Group by keys, not display names; watch grain and fan-out.",
    "\"Above average\": aggregate in a CTE, then compare with a scalar `AVG` subquery.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
