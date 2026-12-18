import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/concepts/conditional-aggregation-pivot.md (/concepts/conditional-aggregation-pivot). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:conditional-aggregation-pivot",
  sourceHash: "ac508524ff46",
  title: "Pivot rows to columns: CASE WHEN and FILTER inside aggregates",
  summary: "Conditional aggregation puts a condition inside each aggregate, so one GROUP BY query turns category rows into side-by-side columns: one per year, status or category.",
  author: "C1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H2", notes: ["Content: passed. All 3 source code blocks verbatim; rules, the three equivalent forms, NULL handling, mistakes, alternatives table and interview answers match. Both printed tables re-run on northwind.sql in PGlite: employee pivot first rows and shipper table (5/3/25, 5/3/26, 5/2/26) match exactly; labels \"not re-run\" are honest (could now say re-run, same rows). 4 new pglite examples verified by test.", "Visual: passed. Playwright scan (e2e/dual-qa-h2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, heading order and console checks clean; the only hits are engine-wide (E1 .vn-ic contrast 4.41:1, edge-label overlaps), which are reported to the lead and do not fail notes. PDF check (dualQaPdfH2.test.ts) passed; screenshots sampled."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Conditional aggregation", md: "A **condition inside an aggregate**, so one `GROUP BY` query produces several counts or sums **side by side**. It is the portable way to **pivot rows into columns**. PostgreSQL adds the cleaner `FILTER (WHERE ...)` syntax for the same idea." },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["order_id", "employee_id", "order_date"], rows: [[1, 1, "1996-07-04"], [2, 1, "1996-11-20"], [3, 1, "1997-03-02"], [4, 2, "1997-01-15"], [5, 2, "1997-08-09"], [6, 2, "1998-02-27"]], caption: "orders: long format, one row per order" },
          ],
          op: "GROUP BY employee_id + COUNT(*) FILTER (WHERE year = ...) per column",
          opLang: "sql",
          output: { type: "table", columns: ["employee_id", "y1996", "y1997", "y1998", "total"], rows: [["1", "2", "1", "0", "3"], ["2", "0", "2", "1", "3"]], tone: "result", caption: "wide format: one row per employee, one column per year" },
          caption: "Real result of the example below (PGlite). `GROUP BY` makes the rows; each filtered aggregate makes one column.",
        },
        {
          type: "example",
          example: {
            title: "A small year pivot with FILTER",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, employee_id int, order_date date);\nINSERT INTO orders VALUES\n  (1, 1, '1996-07-04'), (2, 1, '1996-11-20'), (3, 1, '1997-03-02'),\n  (4, 2, '1997-01-15'), (5, 2, '1997-08-09'), (6, 2, '1998-02-27');",
            code: "SELECT employee_id,\n       COUNT(*) FILTER (WHERE EXTRACT(YEAR FROM order_date) = 1996) AS y1996,\n       COUNT(*) FILTER (WHERE EXTRACT(YEAR FROM order_date) = 1997) AS y1997,\n       COUNT(*) FILTER (WHERE EXTRACT(YEAR FROM order_date) = 1998) AS y1998,\n       COUNT(*) AS total\nFROM orders\nGROUP BY employee_id\nORDER BY employee_id;",
            run: "pglite",
            output: { kind: "table", columns: ["employee_id", "y1996", "y1997", "y1998", "total"], rows: [["1", "2", "1", "0", "3"], ["2", "0", "2", "1", "3"]] },
            walkthrough: [
              { lines: [7, 7], md: "One output row per employee." },
              { lines: [2, 4], md: "Each column counts only the rows whose year matches; a year with no orders gives 0." },
              { lines: [5, 5], md: "An unfiltered `COUNT(*)` in the same scan gives the row total." },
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
          code: "SELECT group_col,\n       SUM(CASE WHEN condition_a THEN value ELSE 0 END) AS col_a,\n       COUNT(*) FILTER (WHERE condition_b)           AS col_b,\n       SUM(value) FILTER (WHERE condition_c)         AS col_c\nFROM some_table\nGROUP BY group_col;",
          annotations: [
            { line: 1, note: "The row key of the pivot." },
            { line: 2, note: "Portable form: `CASE` inside `SUM`, non-matching rows add 0." },
            { line: 3, note: "PostgreSQL form: only rows passing `FILTER` are counted.", tone: "advanced" },
            { line: 6, note: "`GROUP BY` = the rows; each aggregate = one column." },
          ],
        },
      ],
    },
    {
      id: "worked-examples",
      heading: "Worked examples: years per employee, status per shipper",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** how many orders did each employee handle in 1996, 1997 and 1998?" },
        {
          type: "code", lang: "sql",
          code: "SELECT e.employee_id,\n       e.first_name,\n       COUNT(*) FILTER (WHERE EXTRACT(YEAR FROM o.order_date) = 1996) AS y1996,\n       COUNT(*) FILTER (WHERE EXTRACT(YEAR FROM o.order_date) = 1997) AS y1997,\n       COUNT(*) FILTER (WHERE EXTRACT(YEAR FROM o.order_date) = 1998) AS y1998,\n       COUNT(*) AS total\nFROM employees e\nJOIN orders o ON o.employee_id = e.employee_id\nGROUP BY e.employee_id, e.first_name\nORDER BY e.employee_id;",
          annotations: [
            { line: 3, note: "One column per year, each with its own `FILTER`." },
            { line: 6, note: "Unfiltered total for comparison." },
            { line: 9, note: "Rows of the pivot: one per employee." },
          ],
        },
        { type: "prose", md: "**Illustrative result, first rows** (as printed in the guide, not re-run here):", tone: "warning" },
        { type: "table", columns: ["employee_id", "first_name", "y1996", "y1997", "y1998", "total"], rows: [[1, "Nancy", 11, 0, 0, 11], [2, "Andrew", 0, 11, 0, 11], [3, "Janet", 0, 0, 11, 11], [4, "Margaret", 11, 0, 0, 11], [6, "Michael", 0, 11, 11, 22]] },
        { type: "prose", md: "The same pivot with `CASE`, which works in **every** SQL database, here for shipping status per shipper:" },
        {
          type: "code", lang: "sql",
          code: "SELECT s.company_name AS shipper,\n       SUM(CASE WHEN o.shipped_date IS NULL THEN 1 ELSE 0 END)            AS unshipped,\n       SUM(CASE WHEN o.shipped_date > o.required_date THEN 1 ELSE 0 END)  AS late,\n       SUM(CASE WHEN o.shipped_date <= o.required_date THEN 1 ELSE 0 END) AS on_time\nFROM shippers s\nJOIN orders o ON o.ship_via = s.shipper_id\nGROUP BY s.company_name\nORDER BY s.company_name;",
          annotations: [
            { line: 2, note: "Unshipped orders handled **explicitly**: a NULL date fails both other tests." },
            { line: 3, note: "Late: shipped after it was required." },
            { line: 4, note: "On time: shipped on or before the required date." },
          ],
        },
        { type: "prose", md: "**Result as printed in the guide** (not re-run here):", tone: "warning" },
        { type: "table", columns: ["shipper", "unshipped", "late", "on_time"], rows: [["Federal Shipping", 5, 3, 25], ["Speedy Express", 5, 3, 26], ["United Package", 5, 2, 26]] },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works",
      kicker: "4",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One scan: every row is tested by every column's condition",
            desc: "A single order row from 1997 enters its employee's group. The y1996 test fails and adds nothing, the y1997 test passes and adds one, the y1998 test fails. The total column counts it regardless.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "row", label: "order row", sub: "employee 2 · 1997-08-09", shape: "db" },
              { id: "grp", label: "GROUP BY employee_id", sub: "→ employee 2's row", tone: "definition" },
              { id: "c96", label: "year = 1996?", shape: "diamond" },
              { id: "c97", label: "year = 1997?", shape: "diamond" },
              { id: "c98", label: "year = 1998?", shape: "diamond" },
              { id: "y96", label: "y1996", sub: "+0 / nothing", tone: "graphite" },
              { id: "y97", label: "y1997", sub: "+1", tone: "result" },
              { id: "y98", label: "y1998", sub: "+0 / nothing", tone: "graphite" },
            ],
            edges: [
              { from: "row", to: "grp" },
              { from: "grp", to: "c96" },
              { from: "grp", to: "c97" },
              { from: "grp", to: "c98" },
              { from: "c96", to: "y96", label: "no" },
              { from: "c97", to: "y97", label: "yes", tone: "result" },
              { from: "c98", to: "y98", label: "no" },
            ],
            steps: [
              { label: "GROUP BY picks the output row", show: ["row", "grp"] },
              { label: "Each aggregate tests its own condition", show: ["c96", "c97", "c98"] },
              { label: "Only matching columns grow", show: ["y96", "y97", "y98"] },
            ],
          },
        },
        {
          type: "steps",
          items: [
            { title: "GROUP BY defines the rows", md: "Employee, shipper, customer..." },
            { title: "Each aggregate defines a column", md: "Its `CASE` or `FILTER` decides which rows contribute; other rows add 0 (or nothing)." },
            { title: "One scan", md: "Every column comes from the same pass over the table, unlike one subquery per column." },
          ],
        },
        {
          type: "comparison",
          title: "Three equivalent ways to count matches",
          columns: [{ title: "Why it works" }],
          rows: [
            { label: "`COUNT(*) FILTER (WHERE x)`", cells: ["Only rows passing `x` reach `COUNT`."], verdict: "good" },
            { label: "`SUM(CASE WHEN x THEN 1 ELSE 0 END)`", cells: ["Matches add 1, others add 0."], verdict: "good" },
            { label: "`COUNT(CASE WHEN x THEN 1 END)`", cells: ["`CASE` without `ELSE` returns NULL, and `COUNT` ignores NULLs."], verdict: "good" },
            { label: "`COUNT(CASE WHEN x THEN 1 ELSE 0 END)`", cells: ["0 is a value, so **every row** is counted."], verdict: "bad" },
          ],
        },
        {
          type: "example",
          example: {
            title: "The three equivalent forms agree; COUNT with ELSE 0 does not",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, shipped_date date, required_date date);\nINSERT INTO orders VALUES\n  (1, '1997-01-10', '1997-01-08'), (2, '1997-02-01', '1997-02-05'),\n  (3, '1997-03-01', '1997-03-01'), (4, '1997-04-02', '1997-04-20'), (5, NULL, '1997-05-01');",
            code: "SELECT COUNT(*) FILTER (WHERE shipped_date > required_date)            AS filter_form,\n       SUM(CASE WHEN shipped_date > required_date THEN 1 ELSE 0 END)   AS sum_case,\n       COUNT(CASE WHEN shipped_date > required_date THEN 1 END)        AS count_no_else,\n       COUNT(CASE WHEN shipped_date > required_date THEN 1 ELSE 0 END) AS count_else_0\nFROM orders;",
            run: "pglite",
            output: { kind: "table", columns: ["filter_form", "sum_case", "count_no_else", "count_else_0"], rows: [["1", "1", "1", "5"]] },
            walkthrough: [
              { lines: [1, 3], md: "Only order 1 shipped after its required date: all three forms return 1." },
              { lines: [4, 4], md: "The `ELSE 0` hands `COUNT` a non-NULL value for every row: 5, wrong." },
            ],
          },
        },
        { type: "margin", tone: "definition", md: "Ratios fall out naturally: `AVG(CASE WHEN late THEN 1.0 ELSE 0 END)` is the late-shipment rate." },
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
          left: { title: "Wrong: counts every row", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "COUNT(CASE WHEN x THEN 1 ELSE 0 END)" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SUM(CASE WHEN x THEN 1 ELSE 0 END)" }, { type: "code", lang: "sql", code: "COUNT(CASE WHEN x THEN 1 END)" }] },
          verdict: "Use `SUM` with `ELSE 0`, or `COUNT` without `ELSE`.",
        },
        {
          type: "compare",
          left: { title: "NULL when nothing matches", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SUM(CASE WHEN x THEN 1 END)" }] },
          right: { title: "0 when nothing matches", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SUM(CASE WHEN x THEN 1 ELSE 0 END)" }] },
          verdict: "Missing `ELSE 0` in `SUM(CASE ...)`: add it, or wrap with `COALESCE`.",
        },
        { type: "callout", tone: "warning", title: "Filtering in WHERE instead", md: "`WHERE year = 1997` removes the other years' rows **before** aggregation, so the other columns become empty." },
        {
          type: "example",
          example: {
            title: "WHERE empties the other pivot columns",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, employee_id int, order_date date);\nINSERT INTO orders VALUES\n  (1, 1, '1996-07-04'), (2, 1, '1996-11-20'), (3, 1, '1997-03-02'),\n  (4, 2, '1997-01-15'), (5, 2, '1997-08-09'), (6, 2, '1998-02-27');",
            code: "SELECT employee_id,\n       COUNT(*) FILTER (WHERE EXTRACT(YEAR FROM order_date) = 1996) AS y1996,\n       COUNT(*) FILTER (WHERE EXTRACT(YEAR FROM order_date) = 1997) AS y1997,\n       COUNT(*) FILTER (WHERE EXTRACT(YEAR FROM order_date) = 1998) AS y1998\nFROM orders\nWHERE EXTRACT(YEAR FROM order_date) = 1997\nGROUP BY employee_id\nORDER BY employee_id;",
            run: "pglite",
            output: { kind: "table", columns: ["employee_id", "y1996", "y1997", "y1998"], rows: [["1", "0", "1", "0"], ["2", "0", "2", "0"]] },
            walkthrough: [
              { lines: [6, 6], md: "Only 1997 rows survive `WHERE`." },
              { lines: [2, 4], md: "Same data as the first example, but y1996 and y1998 are now 0: their rows never reached the aggregates." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "NULL dates fall in neither late nor on_time",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, shipped_date date, required_date date);\nINSERT INTO orders VALUES\n  (1, '1997-01-10', '1997-01-08'), (2, '1997-02-01', '1997-02-05'),\n  (3, '1997-03-01', '1997-03-01'), (4, '1997-04-02', '1997-04-20'), (5, NULL, '1997-05-01');",
            code: "SELECT SUM(CASE WHEN shipped_date IS NULL THEN 1 ELSE 0 END)            AS unshipped,\n       SUM(CASE WHEN shipped_date > required_date THEN 1 ELSE 0 END)  AS late,\n       SUM(CASE WHEN shipped_date <= required_date THEN 1 ELSE 0 END) AS on_time,\n       COUNT(*)                                                       AS total,\n       ROUND(AVG(CASE WHEN shipped_date > required_date THEN 1.0 ELSE 0 END), 2) AS late_rate\nFROM orders;",
            run: "pglite",
            output: { kind: "table", columns: ["unshipped", "late", "on_time", "total", "late_rate"], rows: [["1", "1", "3", "5", "0.20"]] },
            walkthrough: [
              { lines: [2, 3], md: "For order 5, `NULL > date` and `NULL <= date` are both NULL, so late + on_time = 4, not 5." },
              { lines: [1, 1], md: "An explicit `IS NULL` column accounts for the missing order." },
              { lines: [5, 5], md: "The late rate: `AVG` of 1.0 / 0 flags = 1 / 5." },
            ],
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**Hard-coded column list**: SQL needs the columns known in advance. A new year needs a new line; truly dynamic pivots require generated SQL or `crosstab` from the `tablefunc` extension.",
            "**Fan-out before pivoting**: joining `order_details` multiplies orders by lines. Use `COUNT(DISTINCT o.order_id) FILTER (...)` when counting orders after such a join.",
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
          title: "Need → approach",
          columns: [{ title: "Approach", tone: "result" }],
          rows: [
            { label: "Fixed set of columns, any database", cells: ["`SUM(CASE WHEN ...)`"] },
            { label: "Fixed set of columns, PostgreSQL", cells: ["`FILTER (WHERE ...)`: shorter, clearer"] },
            { label: "Unknown or many columns", cells: ["`crosstab()` or pivot in the reporting tool"] },
            { label: "One value per group, not columns", cells: ["Plain `GROUP BY` with the category as a row"] },
            { label: "Columns to rows (unpivot)", cells: ["`UNION ALL` or `CROSS JOIN LATERAL (VALUES ...)`; see [UNION vs UNION ALL](/concepts/union-vs-union-all)"] },
          ],
          note: "Conditional aggregation is also the cleanest way to compare two periods; see [year-over-year growth](/concepts/year-over-year-growth).",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "How do you pivot rows to columns in SQL without a PIVOT function?",
        "What is the difference between FILTER and CASE WHEN inside an aggregate?",
        "Why does COUNT(CASE WHEN ... THEN 1 ELSE 0 END) give the wrong answer?",
        "How do you count several statuses in one query?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Pivot without a PIVOT function?", md: "Group by the row key; write one aggregate per output column with a condition inside: `SUM(CASE WHEN year = 1997 THEN revenue ELSE 0 END) AS rev_1997`. PostgreSQL: `SUM(revenue) FILTER (WHERE year = 1997)`." },
            { title: "FILTER vs CASE WHEN?", md: "Same result. `FILTER` is standard SQL supported by PostgreSQL and easier to read; `CASE` works in nearly every database, including those without `FILTER`." },
            { title: "Why is COUNT(CASE ... ELSE 0 END) wrong?", md: "`COUNT` counts every non-NULL value and 0 is not NULL, so every row counts. Drop the `ELSE` or switch to `SUM`." },
            { title: "Several statuses in one query?", md: "One conditional aggregate per status in the same `SELECT`, grouped by the entity: one scan, statuses aligned on one row per entity." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`GROUP BY` makes the pivot's rows; each conditional aggregate makes one column.",
    "`COUNT(*) FILTER (WHERE x)` = `SUM(CASE WHEN x THEN 1 ELSE 0 END)` = `COUNT(CASE WHEN x THEN 1 END)`.",
    "Never `COUNT(... ELSE 0 END)`: 0 is counted.",
    "Keep the condition inside the aggregate, not in `WHERE`, or the other columns empty out.",
    "NULL comparisons match neither branch: give NULLs their own column.",
    "Columns must be known in advance; dynamic pivots need generated SQL or `crosstab`.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
