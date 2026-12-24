import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Source fenced code blocks of content/daily/days/a167.md, verbatim and in file order (index = position in the lesson). */
const SRC: string[] = [
  /* 0 */ "-- anti-join\nSELECT c.id FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE o.id IS NULL;\nSELECT c.id FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);\n\n-- top 1 per group\nSELECT * FROM (\n  SELECT g, item, metric, ROW_NUMBER() OVER (PARTITION BY g ORDER BY metric DESC, item) AS rn FROM t\n) x WHERE rn = 1;\n\n-- change versus previous period\nSELECT period, value, value - LAG(value) OVER (ORDER BY period) AS change FROM monthly;\n\n-- rate with a filtered count\nSELECT g, COUNT(*) FILTER (WHERE late) * 100.0 / COUNT(*) AS late_pct FROM t GROUP BY g;",
  /* 1 */ "WITH a(n) AS (VALUES (1), (2), (3)),\n     b(n) AS (VALUES (1), (NULL))\nSELECT 'not in' AS method, COUNT(*) AS rows_returned FROM a WHERE n NOT IN (SELECT n FROM b)\nUNION ALL\nSELECT 'not exists', COUNT(*) FROM a WHERE NOT EXISTS (SELECT 1 FROM b WHERE b.n = a.n)\nORDER BY method",
  /* 2 */ "method | rows_returned\nnot exists | 2\nnot in | 0",
  /* 3 */ "SELECT c.customer_id, c.company_name\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nWHERE o.order_id IS NULL\nORDER BY c.customer_id\nLIMIT 10",
  /* 4 */ "customer_id | company_name\nFISSA | FISSA Fabrica Inter. Salchichas\nPARIS | Paris spécialités",
  /* 5 */ "SELECT category_name, product_name, revenue\nFROM (\n    SELECT c.category_name, p.product_name,\n           ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 0) AS revenue,\n           ROW_NUMBER() OVER (PARTITION BY c.category_name\n                              ORDER BY SUM(od.unit_price * od.quantity * (1 - od.discount)) DESC, p.product_name) AS rn\n    FROM order_details od\n    JOIN products p ON p.product_id = od.product_id\n    JOIN categories c ON c.category_id = p.category_id\n    GROUP BY c.category_name, p.product_name\n) ranked\nWHERE rn = 1\nORDER BY category_name\nLIMIT 10",
  /* 6 */ "category_name | product_name | revenue\nBeverages | Côte de Blaye | 17510\nCondiments | Northwoods Cranberry Sauce | 3148\nConfections | Sir Rodney's Marmalade | 5577\nDairy Products | Mascarpone Fabioli | 4186\nGrains/Cereals | Gnocchi di nonna Alice | 2559\nMeat/Poultry | Thüringer Rostbratwurst | 17438\nProduce | Rössle Sauerkraut | 5497\nSeafood | Gravad lax | 3125",
  /* 7 */ "WITH monthly AS (\n    SELECT to_char(o.order_date, 'YYYY-MM') AS month,\n           ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 0) AS revenue\n    FROM orders o JOIN order_details od ON od.order_id = o.order_id\n    WHERE o.order_date >= DATE '1997-01-01' AND o.order_date < DATE '1998-01-01'\n    GROUP BY 1\n)\nSELECT month, revenue,\n       LAG(revenue) OVER (ORDER BY month) AS previous,\n       revenue - LAG(revenue) OVER (ORDER BY month) AS change\nFROM monthly\nORDER BY month\nLIMIT 10",
  /* 8 */ "month | revenue | previous | change\n1997-02 | 7451 | NULL | NULL\n1997-05 | 3460 | 7451 | -3991\n1997-08 | 17802 | 3460 | 14342\n1997-11 | 11346 | 17802 | -6456",
  /* 9 */ "SELECT e.last_name,\n       COUNT(*) AS orders,\n       COUNT(*) FILTER (WHERE o.shipped_date > o.required_date) AS late,\n       ROUND(COUNT(*) FILTER (WHERE o.shipped_date > o.required_date) * 100.0 / COUNT(*), 1) AS late_pct\nFROM employees e\nJOIN orders o ON o.employee_id = e.employee_id\nGROUP BY e.employee_id, e.last_name\nORDER BY late_pct DESC, e.last_name\nLIMIT 10",
  /* 10 */ "last_name | orders | late | late_pct\nDavolio | 11 | 1 | 9.1\nDodsworth | 11 | 1 | 9.1\nFuller | 11 | 1 | 9.1\nKing | 11 | 1 | 9.1\nLeverling | 11 | 1 | 9.1\nPeacock | 11 | 1 | 9.1\nSuyama | 22 | 2 | 9.1\nCallahan | 11 | 0 | 0.0",
  /* 11 */ "SELECT 'dense_rank' AS method, MAX(freight) AS second_highest\nFROM (SELECT freight, DENSE_RANK() OVER (ORDER BY freight DESC) AS r FROM orders) t\nWHERE r = 2\nUNION ALL\nSELECT 'max below max', MAX(freight) FROM orders WHERE freight < (SELECT MAX(freight) FROM orders)\nORDER BY method",
  /* 12 */ "method | second_highest\ndense_rank | 199.24\nmax below max | 199.24",
];

const SETUP_A = "CREATE TABLE deliveries (team text, late boolean, shipped_date date);\nINSERT INTO deliveries VALUES\n  ('north', true, DATE '2025-03-02'), ('north', false, DATE '2025-03-03'), ('north', false, NULL),\n  ('south', true, DATE '2025-03-04'), ('south', false, DATE '2025-03-05');";
const EX_A = "SELECT team,\n       COUNT(*) AS orders,\n       COUNT(shipped_date) AS shipped,\n       COUNT(*) FILTER (WHERE late) / COUNT(*) AS late_int,\n       ROUND(COUNT(*) FILTER (WHERE late) * 100.0 / COUNT(*), 1) AS late_pct\nFROM deliveries\nGROUP BY team\nORDER BY team;";
const SETUP_B = "CREATE TABLE monthly (month date PRIMARY KEY, revenue integer);\nINSERT INTO monthly VALUES (DATE '1997-02-01', 7451), (DATE '1997-05-01', 3460);";
const EX_B = "WITH months AS (\n    SELECT generate_series(DATE '1997-02-01', DATE '1997-05-01', INTERVAL '1 month')::date AS month\n)\nSELECT to_char(months.month, 'YYYY-MM') AS month,\n       m.revenue,\n       LAG(m.revenue) OVER (ORDER BY months.month) AS previous_month\nFROM months\nLEFT JOIN monthly m ON m.month = months.month\nORDER BY 1;";

/** Handwritten counterpart of content/daily/days/a167.md (Daily analyst day 167). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a167",
  sourceHash: "b91f982a99e2",
  title: "Day 167: SQL interview practice: a routine, the staple patterns and the planted traps",
  summary: "Answer every SQL interview question with one routine (clarify, grain, plan, write in pieces, test an edge case, explain), know the staples (anti-join, top-N per group, second-highest, LAG change, filtered counts) on Northwind, and name the traps aloud: NOT IN with NULLs, join fan-out, ties, WHERE versus HAVING, integer division, COUNT(col) and date boundaries.",
  author: "TA09",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTA09", notes: [
    "Content: a167.md read side by side. All 6 printed SQL blocks re-run in PGlite on public/data/northwind.sql (match). ER types match northwind.sql. TA09 source issue confirmed: 1997 orders exist only in months 02, 05, 08, 11, so LAG compares with the previous month present; the caption says so and the added generate_series example (gate-verified) fills the gaps. Added integer-division/COUNT(col) example gate-verified. Example 3 transform's elided row is marked as an excerpt.",
    "Visual (text evidence only, no screenshots): static check drawn 6, broken/longLines/crowded all empty; PDF 18 pages, no missing headings or code lines, no out-of-page text, overlaps or blank pages; diagram specs read against the code (edge direction, node labels, tones).",
    "DOM: lead scan qa/tn/daily-analyst-09-visual-{desktop,mobile}.json (2026-12-24, 1280 and 390 px, light and dark): status 200, overflow 0, switcher 1, 19 sections, 10 SVGs with none empty, clipped or overlapping, one h1 with no heading skips, no contrast failures, no console errors."
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Work a SQL interview question in a fixed **routine**: clarify, state the grain, plan, write, test on edge cases, explain.",
          "Write the **staples** correctly: anti-join, top-N per group, second-highest value, month-over-month change, conditional aggregation.",
          "Name and avoid the **traps**: `NOT IN` with NULLs, joins that multiply rows, window ties, `WHERE` vs `HAVING`, integer division.",
          "Pace a time-boxed question and explain an answer aloud in **under two minutes**.",
        ] },
      ],
    },
    {
      id: "what-it-tests",
      heading: "What a SQL interview tests",
      kicker: "2",
      layout: "two-col",
      covers: ["Understand", "What a SQL interview tests"],
      blocks: [
        { type: "table", columns: ["Format", "Typical"], rows: [["questions", "2 to 4"], ["time", "30 to 45 minutes"], ["schema", "small, seen for the first time"]] },
        { type: "mindmap", center: "SQL interview", branches: [
          { label: "Question list", tone: "definition", children: ["joins, anti-joins", "GROUP BY + HAVING", "top-N per group", "running totals, change", "deduplication", "conditional counts"] },
          { label: "What is watched", tone: "result", children: ["ambiguous to precise", "notices data traps", "tests the answer", "explains it"] },
        ], caption: "A correct query written in silence and abandoned at the first error scores lower than a nearly correct one that is explained, tested and repaired." },
      ],
    },
    {
      id: "routine",
      heading: "A routine for every question",
      kicker: "3",
      layout: "wide",
      covers: ["A routine for every question"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Six steps, every question",
            desc: "Clarify: restate and ask what is unclear. Grain: decide what one output row is, which gives the GROUP BY and the join shape. Plan: name the tables and join keys and sketch in words. Write: build in small pieces, checking each. Test: look at rows and an edge case such as no orders, a tie or a NULL. Explain: two sentences, plus what you would check at scale.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "c", label: "1 clarify", sub: "ties? which date?", tone: "definition" },
              { id: "g", label: "2 grain", sub: "one row per what?", tone: "definition" },
              { id: "p", label: "3 plan", sub: "tables, join keys" },
              { id: "w", label: "4 write", sub: "small pieces" },
              { id: "t", label: "5 test", sub: "edge case", tone: "warning" },
              { id: "e", label: "6 explain", sub: "two sentences", tone: "result" },
            ],
            edges: [
              { from: "c", to: "g" },
              { from: "g", to: "p" },
              { from: "p", to: "w" },
              { from: "w", to: "t" },
              { from: "t", to: "e" },
            ],
          },
        },
        { type: "table", columns: ["Phase", "Budget (medium question)"], rows: [["clarify + plan", "2 min"], ["write + test", "8 min"], ["explain", "1 min"]], caption: "Practise out loud, with a clock. Out of time? Say what you would do next rather than going quiet." },
      ],
    },
    {
      id: "staples",
      heading: "The staple patterns",
      kicker: "4",
      layout: "wide",
      covers: ["The staple patterns"],
      blocks: [
        { type: "comparison", title: "Five staples", columns: [{ title: "Question" }, { title: "Pattern" }], rows: [
          { label: "Anti-join", cells: ["customers with no orders", "`LEFT JOIN ... WHERE right.key IS NULL` or `NOT EXISTS`"] },
          { label: "Top-N per group", cells: ["best product in each category", "`ROW_NUMBER() OVER (PARTITION BY g ORDER BY metric DESC, tiebreaker)` in a subquery or CTE, then `rn = 1`"] },
          { label: "Second-highest", cells: ["second-highest freight", "`DENSE_RANK() = 2`, or `MAX(x) WHERE x < (SELECT MAX(x) ...)`"] },
          { label: "Period change", cells: ["revenue vs last month", "aggregate to the period first, then `LAG(value) OVER (ORDER BY period)`"] },
          { label: "Conditional aggregation", cells: ["share of late orders per employee", "`COUNT(*) FILTER (WHERE ...)` or `SUM(CASE WHEN ... THEN 1 ELSE 0 END)`: one pass"] },
        ], note: "A window function cannot be filtered in the same `SELECT`'s `WHERE`: filter outside. Want ties kept? `RANK` or `DENSE_RANK`, and say which you chose." },
      ],
    },
    {
      id: "traps",
      heading: "Traps interviewers plant",
      kicker: "5",
      layout: "wide",
      covers: ["Traps interviewers plant"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Why NOT IN returns nothing when the list holds a NULL",
            desc: "x NOT IN (1, NULL) means x <> 1 AND x <> NULL. Comparing with NULL gives unknown, so for x = 2 the result is true AND unknown, which is unknown, and the row is not returned. For x = 1 it is false. No row is ever true. NOT EXISTS checks for a matching row instead and returns 2 and 3.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "q", label: "2 NOT IN (1, NULL)", shape: "pill" },
              { id: "and", label: "2 <> 1 AND 2 <> NULL", sub: "true AND unknown" },
              { id: "u", label: "unknown", sub: "row dropped", tone: "warning" },
              { id: "ne", label: "NOT EXISTS", sub: "returns 2 and 3", tone: "result" },
            ],
            edges: [
              { from: "q", to: "and", label: "expands to" },
              { from: "and", to: "u" },
              { from: "q", to: "ne", label: "use instead", style: "dashed" },
            ],
          },
        },
        { type: "comparison", title: "The planted traps", columns: [{ title: "What goes wrong" }, { title: "Say and do" }], rows: [
          { label: "`NOT IN` with NULLs", cells: ["one NULL in the subquery: no rows at all", "`NOT EXISTS` or the `LEFT JOIN` form"], verdict: "bad" },
          { label: "Join fan-out", cells: ["order-level `freight` summed after joining lines: once per line", "aggregate to the right grain first"], verdict: "bad" },
          { label: "Ties", cells: ["`ROW_NUMBER` picks one arbitrarily; `RANK` leaves gaps", "add a tiebreaker; say which function"] },
          { label: "`WHERE` vs `HAVING`", cells: ["`WHERE` filters rows before grouping", "`HAVING` filters groups after"] },
          { label: "Integer division", cells: ["`1 / 2` is `0` in PostgreSQL", "cast to `numeric` or `* 100.0`"], verdict: "bad" },
          { label: "`COUNT(col)` vs `COUNT(*)`", cells: ["`COUNT(col)` ignores NULLs", "choose on purpose"] },
          { label: "Date boundaries", cells: ["`BETWEEN` on timestamps", "`>= start AND < next_day`"] },
        ], note: "Naming a trap aloud before the interviewer does is one of the strongest signals you can give." },
        { type: "example", example: {
          title: "Integer division and COUNT(col), on a tiny table",
          lang: "sql",
          setup: SETUP_A,
          code: EX_A,
          run: "pglite",
          output: { kind: "table", columns: ["team", "orders", "shipped", "late_int", "late_pct"], rows: [["north", "3", "2", "0", "33.3"], ["south", "2", "2", "0", "50.0"]] },
          walkthrough: [
            { lines: [1, 3], md: "`COUNT(*)` counts every row; `COUNT(shipped_date)` skips north's NULL: 3 vs 2." },
            { lines: [4, 4], md: "Integer divided by integer: 1 / 3 and 1 / 2 both truncate to **0**." },
            { lines: [5, 5], md: "`* 100.0` makes it numeric first: 33.3 and 50.0." },
            { lines: [6, 8], md: "One row per team." },
          ],
        } },
      ],
    },
    {
      id: "misconception",
      heading: "Why it matters, and the misconception",
      kicker: "6",
      layout: "two-col",
      covers: ["Why it matters, and the misconception"],
      blocks: [
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["Interviews reward the cleverest query."] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["They reward the **clearest correct** one, with its assumptions stated.", "A chain of simple, checked CTEs beats a one-line nested expression you cannot explain."] }] },
        },
        { type: "bullets", style: "arrow", items: [
          "The interview questions are the ones to ask a stakeholder.",
          "Speed on staples frees attention for clarifying questions.",
          "Reconciling with a second method (anti-join two ways, a total against the overall sum) also stops wrong numbers reaching a report.",
        ] },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "7",
      layout: "wide",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[0], caption: "The four staples as templates (the lesson marks this `sql-syntax`).", annotations: [
          { line: 2, note: "Anti-join, `LEFT JOIN` form ..." },
          { line: 3, note: "... and the `NOT EXISTS` form." },
          { line: 7, note: "Rank inside each group, tiebreaker last." },
          { line: 8, note: "Filter the window result **outside**." },
          { line: 11, note: "Change against the previous row's value." },
          { line: 14, note: "Rate in one pass; `100.0` avoids integer division." },
        ] },
        { type: "table", columns: ["Tool", "Use", "Watch for"], rows: [
          ["`LEFT JOIN ... IS NULL` / `NOT EXISTS`", "Rows with no match", "`NOT IN` and NULLs"],
          ["`ROW_NUMBER`, `RANK`, `DENSE_RANK`", "Top-N per group, nth value", "Ties, gaps"],
          ["`LAG`, `LEAD`", "Previous or next row's value", "First row is NULL"],
          ["`COUNT(*) FILTER (WHERE ...)`", "Conditional counts", "Denominator choice"],
          ["`HAVING`", "Filter groups", "Not for row filters"],
          ["`::numeric`, `* 100.0`", "Avoid integer division", "Rounding last"],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: the NOT IN trap",
      kicker: "8",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: The NOT IN trap"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[1], caption: "Runs on the PostgreSQL-compatible browser database (re-run in PGlite: matches).", annotations: [
          { line: 2, note: "The second list contains a NULL." },
          { line: 3, note: "`NOT IN`: never true here." },
          { line: 5, note: "`NOT EXISTS`: looks for a matching row." },
        ] },
        { type: "code", lang: "text", code: SRC[2], caption: "Output shown in the lesson." },
        { type: "table", columns: ["n in a", "NOT IN (1, NULL)", "NOT EXISTS match"], rows: [[1, "false", "false"], [2, "unknown", "true"], [3, "unknown", "true"]], highlightCols: [1], caption: "Row by row: `NOT IN` returns 0 rows, `NOT EXISTS` returns 2. Worth knowing by heart." },
      ],
    },
    {
      id: "northwind",
      heading: "Examples 2 to 6 run on Northwind",
      kicker: "9",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "er", tables: [
          { name: "customers", columns: [{ name: "customer_id", type: "VARCHAR(10)", pk: true }, { name: "company_name", type: "VARCHAR(100)", notNull: true }] },
          { name: "orders", columns: [{ name: "order_id", type: "SERIAL", pk: true }, { name: "customer_id", type: "VARCHAR(10)", fk: { table: "customers", column: "customer_id" } }, { name: "employee_id", type: "INTEGER", fk: { table: "employees", column: "employee_id" } }, { name: "order_date", type: "DATE" }, { name: "required_date", type: "DATE" }, { name: "shipped_date", type: "DATE" }, { name: "freight", type: "NUMERIC(10,2)" }] },
          { name: "order_details", columns: [{ name: "order_id", type: "INTEGER", pk: true, fk: { table: "orders", column: "order_id" } }, { name: "product_id", type: "INTEGER", pk: true, fk: { table: "products", column: "product_id" } }, { name: "unit_price", type: "NUMERIC(10,2)" }, { name: "quantity", type: "INTEGER" }, { name: "discount", type: "REAL" }] },
          { name: "products", columns: [{ name: "product_id", type: "SERIAL", pk: true }, { name: "product_name", type: "VARCHAR(100)", notNull: true }, { name: "category_id", type: "INTEGER", fk: { table: "categories", column: "category_id" } }] },
          { name: "categories", columns: [{ name: "category_id", type: "SERIAL", pk: true }, { name: "category_name", type: "VARCHAR(50)", notNull: true }] },
          { name: "employees", columns: [{ name: "employee_id", type: "SERIAL", pk: true }, { name: "last_name", type: "VARCHAR(50)", notNull: true }] },
        ], relations: [
          { from: { table: "orders", column: "customer_id" }, to: { table: "customers", column: "customer_id" } },
          { from: { table: "orders", column: "employee_id" }, to: { table: "employees", column: "employee_id" } },
          { from: { table: "order_details", column: "order_id" }, to: { table: "orders", column: "order_id" } },
          { from: { table: "order_details", column: "product_id" }, to: { table: "products", column: "product_id" } },
          { from: { table: "products", column: "category_id" }, to: { table: "categories", column: "category_id" } },
        ], caption: "Only the columns the examples use (from the site's `northwind.sql`). Grain check: `order_details` has one row per order **line**, so order-level `freight` must not be summed after joining it." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: anti-join on Northwind",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 2: Anti-join on Northwind"],
      blocks: [
        { type: "steps", items: [
          { title: "Question", md: "which customers have never placed an order?" },
          { title: "Grain", md: "one row per customer." },
          { title: "Test step", md: "confirm the count with `NOT EXISTS`.", tone: "result" },
        ] },
        { type: "code", lang: "sql", code: SRC[3], caption: "Re-run on the site's Northwind in PGlite: matches.", annotations: [
          { line: 3, note: "Keep every customer." },
          { line: 4, note: "No order matched: the order side is NULL." },
        ] },
        { type: "code", lang: "text", code: SRC[4], caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: top product per category",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Top product per category"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[5], caption: "Re-run on the site's Northwind in PGlite: matches.", annotations: [
          { line: 4, note: "Revenue per product: price x quantity less discount." },
          { line: 5, note: "Rank products within each category ..." },
          { line: 6, note: "... by revenue, product name as tiebreaker: deterministic." },
          { line: 10, note: "Aggregate to product **before** ranking." },
          { line: 12, note: "Filter the rank outside the subquery." },
        ] },
        { type: "code", lang: "text", code: SRC[6], caption: "Output shown in the lesson." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["category_name", "product_name", "revenue", "rn"], rows: [["Beverages", "Côte de Blaye", 17510, 1], ["Beverages", "(next product)", "…", 2], ["Seafood", "Gravad lax", 3125, 1]], caption: "ranked (excerpt)" }],
          op: "WHERE rn = 1",
          opLang: "sql",
          output: { type: "table", columns: ["category_name", "product_name", "revenue"], rows: [["Beverages", "Côte de Blaye", 17510], ["Seafood", "Gravad lax", 3125]] },
          caption: "One row per category survives (2 of the 8 shown; values from the lesson's output).",
        },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: month-over-month change with LAG",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 4: Month-over-month change with LAG"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[7], caption: "Re-run on the site's Northwind in PGlite: matches.", annotations: [
          { line: 1, note: "Aggregate to months first, in a CTE." },
          { line: 5, note: "Half-open year range." },
          { line: 9, note: "Previous row's revenue." },
          { line: 10, note: "Change; the first month has none: NULL, and say so." },
        ] },
        { type: "code", lang: "text", code: SRC[8], caption: "Output shown in the lesson." },
        { type: "dataframe", name: "monthly + LAG", columns: ["month", "revenue", "previous", "change"], rows: [["1997-02", 7451, null, null], ["1997-05", 3460, 7451, -3991], ["1997-08", 17802, 3460, 14342], ["1997-11", 11346, 17802, -6456]], highlight: { cols: [2], tone: "warning" }, caption: "`LAG` takes the previous **row**, not the previous calendar month: this dataset has orders only in four months of 1997, so 1997-05 is compared with 1997-02. Clarify step: should missing months count as zero?" },
        { type: "example", example: {
          title: "Previous calendar month: fill the gaps before LAG",
          lang: "sql",
          setup: SETUP_B,
          code: EX_B,
          run: "pglite",
          output: { kind: "table", columns: ["month", "revenue", "previous_month"], rows: [["1997-02", "7451", null], ["1997-03", null, "7451"], ["1997-04", null, null], ["1997-05", "3460", null]] },
          walkthrough: [
            { lines: [1, 3], md: "Every calendar month from February to May, gaps included." },
            { lines: [4, 6], md: "`LAG` now runs over the full month list." },
            { lines: [7, 9], md: "Left join: months without revenue stay, with NULL. May's previous month is April (no revenue), not February." },
          ],
        } },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: conditional aggregation for a rate",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 5: Conditional aggregation for a rate"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[9], caption: "Re-run on the site's Northwind in PGlite: matches.", annotations: [
          { line: 2, note: "Denominator: every order of the employee (state that choice)." },
          { line: 3, note: "Late = shipped after the required date." },
          { line: 4, note: "`* 100.0` before dividing: no integer division." },
          { line: 7, note: "Group by the id as well as the name." },
        ] },
        { type: "code", lang: "text", code: SRC[10], caption: "Output shown in the lesson." },
        { type: "margin", md: "One pass gives both numbers. Suyama has 22 orders and 2 late: the same 9.1% as the 1-of-11 rows." },
      ],
    },
    {
      id: "example-6",
      heading: "Example 6: second-highest value, two ways",
      kicker: "14",
      layout: "two-col",
      covers: ["Example 6: Second-highest value, two ways"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[11], caption: "Re-run on the site's Northwind in PGlite: matches.", annotations: [
          { line: 2, note: "`DENSE_RANK`: tied values share a rank, no gaps." },
          { line: 3, note: "Rank 2 = second-highest **value**." },
          { line: 5, note: "No window: the largest value below the maximum." },
        ] },
        { type: "code", lang: "text", code: SRC[12], caption: "Output shown in the lesson." },
        { type: "comparison", title: "If the top freight were tied", columns: [{ title: "DENSE_RANK = 2" }, { title: "MAX below MAX" }, { title: "ROW_NUMBER = 2" }], rows: [
          { label: "returns", cells: ["the next lower value", "the next lower value", "the tied top value again"] },
        ], note: "Both methods agree (199.24). A good answer says what happens with a tied top value." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "15",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Interview patterns at work", columns: [{ title: "Pattern" }, { title: "Use" }], rows: [
          { label: "Stakeholder questions", cells: ["clarify + grain", "\"top customers\": by what, over which period, one row per what?"] },
          { label: "Data quality checks", cells: ["anti-joins (Ex. 2)", "orders without customers, customers without orders: a daily check"] },
          { label: "Performance reviews and SLAs", cells: ["conditional aggregation (Ex. 5)", "late deliveries per team in one query"] },
          { label: "Trend reporting", cells: ["period-over-period change (Ex. 4)", "the base of every monthly business review"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "16",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "bullets", style: "cross", items: [
          "`NOT IN` against a nullable column. Symptom: zero rows. Fix: `NOT EXISTS`, or filter the NULLs out.",
          "Filtering a window function in `WHERE`. Symptom: an error that window functions are not allowed there. Fix: subquery or CTE, filter outside.",
          "Summing an order-level column after joining to order lines. Symptom: totals too high. Fix: aggregate lines first or sum in a subquery.",
          "Integer division in a rate. Symptom: 0 for every group (section 5). Fix: `* 100.0` or a cast.",
        ] },
        { type: "glossary", items: [
          { term: "routine", md: "clarify, grain, plan, write, test, explain" },
          { term: "top 1 per group", md: "`ROW_NUMBER() OVER (PARTITION BY g ORDER BY m DESC, tie)` then `rn = 1`" },
          { term: "change", md: "`LAG(x) OVER (ORDER BY period)`; first row NULL" },
          { term: "rate", md: "`COUNT(*) FILTER (WHERE ...) * 100.0 / COUNT(*)`" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 168 preview",
      kicker: "17",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "25-minute timer", md: "On a later day, without the lesson, three fresh Northwind questions: customers with no orders, the top product per supplier, the month with the largest revenue increase." },
          { title: "Say the routine aloud", md: "for each question." },
          { title: "Check yourself", md: "compare each result with a second method (`NOT EXISTS` against `LEFT JOIN`); note which routine step you skipped when you ran over time.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 168 (Excel and Power BI interviews)", md: "One sentence each: how `XLOOKUP` differs from `VLOOKUP`, and what a one-to-many relationship in Power BI does to a filter." },
      ],
    },
  ],
  takeaways: [
    "One routine: clarify, grain, plan, write in pieces, test an edge case, explain.",
    "Know the staples: anti-join, top-N per group, nth value, `LAG`, filtered counts.",
    "Prefer `NOT EXISTS` to `NOT IN` unless the subquery cannot return NULLs.",
    "Aggregate to the right grain before joining or windowing; add a tiebreaker to rankings.",
    "Say your assumptions aloud: they are part of the answer.",
  ],
});
