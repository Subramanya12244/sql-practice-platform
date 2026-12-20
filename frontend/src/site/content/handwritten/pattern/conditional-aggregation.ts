import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/patterns/conditional-aggregation.md (/patterns/conditional-aggregation). Converter TP2. */
const ORD =
  "DROP TABLE IF EXISTS orders CASCADE;\nCREATE TABLE orders (order_id int PRIMARY KEY, employee_id int, required_date date, shipped_date date,\n  freight numeric(10,2), ship_country text);\nINSERT INTO orders VALUES\n  (10338, 1, '1996-08-04', '1996-07-10', 26.38, 'Poland'),\n  (10339, 2, '1997-08-22', NULL, 127.35, 'Germany'),\n  (10340, 3, '1998-10-07', '1998-10-16', 159.46, 'Mexico'),\n  (10341, 4, '1996-11-07', '1996-10-13', 87.32, 'Mexico'),\n  (10342, 6, '1997-12-09', '1997-11-14', 17.39, 'UK'),\n  (10343, 6, '1999-01-09', '1998-12-15', 79.42, 'Sweden'),\n  (10344, 7, '1996-02-10', '1996-01-16', 199.24, 'Germany'),\n  (10345, 8, '1997-03-14', '1997-02-17', 108.18, 'France'),\n  (10346, 9, '1998-03-29', NULL, 194.36, 'Spain'),\n  (10347, NULL, '1996-05-14', '1996-04-19', 172.85, 'France');";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:conditional-aggregation",
  sourceHash: "ebd6068a1134",
  title: "Conditional aggregation",
  summary: "How to compute several filtered counts, sums and ratios in one GROUP BY pass with COUNT(*) FILTER (WHERE …), SUM(CASE …) or a boolean cast, and the COUNT-counts-zeros, NULL-comparison and WHERE mistakes.",
  author: "TP2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTP2", notes: ["Content: passed. Read side by side with patterns/conditional-aggregation.md; 3/3 printed code verbatim; all brief items present (problem, FILTER/CASE/cast PostgreSQL, 10-row real sample 10338-10347 checked row by row against northwind.sql, outputs gate-run, logic steps, diagram, performance, mistakes with an added COUNT/ELSE 0 example, when to pivot instead). Whole-site re-run in PGlite: per-employee table (11/11/11/11/22/11/11/11/1; late 1/1/1/1/2/1/0/1/0) matches, late_pct 9.1 for all employees except 8, heavy_orders 5th-place tie Mexico/Spain/UK = 5 confirmed, so the LIMIT 5 non-determinism note is right; sample ties also labelled.", "Visual: passed. Static 0 broken/long/crowded; PDF 8 pages, 0 missing headings or code lines, 0 out-of-page/overlap/blank; DOM scan 390/1280 light/dark clean. Conceptual flow diagram (one row, three filters) has correct true/false tones. Limitation: no screenshot; layout judged from spec and DOM text."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: many conditions, one pass",
      kicker: "1",
      layout: "wide",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Conditional aggregation",
          md: "Compute **several counts or sums with different conditions in one query**, such as shipped and unshipped orders per employee. Each aggregate decides per row whether that row counts for it.",
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "Status breakdowns (**shipped, late, pending**) per entity.",
            "Ratios such as the **share of late orders**.",
            "Avoiding several separate queries or self-joins.",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: COUNT(*) FILTER",
      kicker: "2",
      layout: "wide",
      covers: ["Solution"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Shipped, unshipped and late orders per employee",
            lang: "sql",
            setup: ORD,
            code: "SELECT employee_id,\n       COUNT(*) AS orders,\n       COUNT(*) FILTER (WHERE shipped_date IS NOT NULL)     AS shipped,\n       COUNT(*) FILTER (WHERE shipped_date IS NULL)         AS unshipped,\n       COUNT(*) FILTER (WHERE shipped_date > required_date) AS late\nFROM orders\nGROUP BY employee_id\nORDER BY employee_id NULLS LAST;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 2], md: "Every row of the group." },
              { lines: [3, 5], md: "Each `FILTER` sees the same rows and keeps only those whose condition is **true**." },
              { lines: [5, 5], md: "Unshipped rows (`shipped_date` NULL) make the comparison NULL, so they are not late." },
              { lines: [7, 8], md: "One group per employee; the order with a NULL employee is its own group, sorted last." },
            ],
            outputNote: "Printed solution on ten real Northwind orders (10338–10347). Order 10340 shipped 9 days after its required date; 10339 and 10346 are unshipped; 10347 has no employee.",
            output: {
              kind: "table",
              columns: ["employee_id", "orders", "shipped", "unshipped", "late"],
              rows: [
                ["1", "1", "1", "0", "0"],
                ["2", "1", "0", "1", "0"],
                ["3", "1", "1", "0", "1"],
                ["4", "1", "1", "0", "0"],
                ["6", "2", "2", "0", "0"],
                ["7", "1", "1", "0", "0"],
                ["8", "1", "1", "0", "0"],
                ["9", "1", "0", "1", "0"],
                [null, "1", "1", "0", "0"],
              ],
            },
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One row, three filters",
            provenance: "conceptual",
            direction: "right",
            desc: "Order 10340 (employee 3, shipped after its required date) enters its group once. The shipped and late filters are true, the unshipped filter is false, so only two counters increase.",
            nodes: [
              { id: "row", label: "order 10340", sub: "employee 3", shape: "pill" },
              { id: "f1", label: "shipped IS NOT NULL", sub: "true: +1", tone: "result" },
              { id: "f2", label: "shipped IS NULL", sub: "false: +0", tone: "warning" },
              { id: "f3", label: "shipped > required", sub: "true: +1", tone: "result" },
            ],
            edges: [
              { from: "row", to: "f1" },
              { from: "row", to: "f2" },
              { from: "row", to: "f3" },
            ],
            caption: "Each aggregate tests the row on its own. A row is never removed from the group; it just does not count where its condition is false or NULL.",
          },
        },
        {
          type: "table",
          caption: "The same query re-run in PGlite on the whole site `northwind.sql` (100 orders; not gate-run). Employee 5 (Buchanan) has no orders, so there is no row 5.",
          columns: ["employee_id", "orders", "shipped", "unshipped", "late"],
          rows: [
            ["1", "11", "9", "2", "1"],
            ["2", "11", "9", "2", "1"],
            ["3", "11", "10", "1", "1"],
            ["4", "11", "9", "2", "1"],
            ["6", "22", "19", "3", "2"],
            ["7", "11", "10", "1", "1"],
            ["8", "11", "9", "2", "0"],
            ["9", "11", "9", "2", "1"],
            [null, "1", "1", "0", "0"],
          ],
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: CASE and boolean casts",
      kicker: "3",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Portable SUM(CASE …) / COUNT(CASE …) and a ratio",
            lang: "sql",
            setup: ORD,
            code: "SELECT employee_id,\n       SUM(CASE WHEN shipped_date IS NOT NULL THEN 1 ELSE 0 END) AS shipped,\n       COUNT(CASE WHEN shipped_date > required_date THEN 1 END)  AS late,\n       ROUND(AVG(CASE WHEN shipped_date > required_date THEN 1.0 ELSE 0 END) * 100, 1) AS late_pct\nFROM orders\nGROUP BY employee_id\nORDER BY employee_id NULLS LAST;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 2], md: "`SUM` with `ELSE 0`: non-matching rows add 0." },
              { lines: [3, 3], md: "`COUNT` with no `ELSE`: non-matching rows give NULL, which `COUNT` ignores." },
              { lines: [4, 4], md: "`AVG` of 1.0/0 is the share of late orders; × 100 and round to a percentage." },
            ],
            outputNote: "Printed query on the same ten orders. On the whole site data every employee except 8 has `late_pct` 9.1 (1 of 11, or 2 of 22 for employee 6).",
            output: {
              kind: "table",
              columns: ["employee_id", "shipped", "late", "late_pct"],
              rows: [
                ["1", "1", "0", "0.0"],
                ["2", "0", "0", "0.0"],
                ["3", "1", "1", "100.0"],
                ["4", "1", "0", "0.0"],
                ["6", "2", "0", "0.0"],
                ["7", "1", "0", "0.0"],
                ["8", "1", "0", "0.0"],
                ["9", "0", "0", "0.0"],
                [null, "1", "0", "0.0"],
              ],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Sum a boolean cast to an integer",
            lang: "sql",
            setup: ORD,
            code: "SELECT ship_country,\n       SUM((freight > 50)::int) AS heavy_orders,\n       COUNT(*) AS orders\nFROM orders\nGROUP BY ship_country\nORDER BY heavy_orders DESC\nLIMIT 5;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 2], md: "`true::int` = 1, `false::int` = 0 (PostgreSQL only)." },
              { lines: [6, 7], md: "Sorted only by `heavy_orders`: rows that tie keep **no fixed order**, and `LIMIT` cuts through a tie." },
            ],
            outputNote: "Printed query on the ten orders. France, Germany and Mexico tie on 2 and Spain and Sweden on 1, so the order inside each tie is not fixed. On the whole site data the 5th place is a tie too (Mexico, Spain and UK all have 5), so which of them the printed `LIMIT 5` shows is not fixed; add `, ship_country` to the `ORDER BY` to make it deterministic.",
            output: {
              kind: "table",
              columns: ["ship_country", "heavy_orders", "orders"],
              rows: [["France", "2", "2"], ["Germany", "2", "2"], ["Mexico", "2", "2"], ["Spain", "1", "1"], ["Sweden", "1", "1"]],
            },
          },
        },
        {
          type: "comparison",
          title: "FILTER, CASE or a cast?",
          rowHeader: "Form",
          columns: [{ title: "Works in" }, { title: "Note" }],
          rows: [
            { label: "`COUNT(*) FILTER (WHERE …)`", cells: ["Standard SQL; PostgreSQL and some others", "Clearest; any aggregate"], verdict: "good" },
            { label: "`SUM(CASE … 1 ELSE 0 END)`", cells: ["Every database", "Portable"], verdict: "good" },
            { label: "`AVG(CASE … 1.0 ELSE 0 END)`", cells: ["Every database", "Gives a ratio directly"], verdict: "neutral" },
            { label: "`SUM((cond)::int)`", cells: ["PostgreSQL", "Short; a NULL condition adds nothing"], verdict: "neutral" },
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works and the execution walkthrough",
      kicker: "4",
      layout: "two-col",
      covers: ["How it works", "Execution walkthrough"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "1. Group", md: "Orders are grouped by `employee_id`. The order with a **NULL employee** forms its own group." },
            { title: "2. Test", md: "For each row, each `FILTER` condition is checked **separately**." },
            { title: "3. Count", md: "Each count increases only for rows that pass its condition." },
            { title: "4. One scan", md: "One scan produces all the columns.", tone: "result" },
          ],
        },
        {
          type: "prose",
          md: "Every row passes through `GROUP BY` once. `FILTER (WHERE …)` skips rows that fail the condition. `CASE` returns **NULL** (ignored by `COUNT`) or **0** (adds nothing to `SUM`).",
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "5",
      tone: "warning",
      layout: "wide",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "example",
          example: {
            title: "COUNT counts the zeros; WHERE removes rows from every column",
            lang: "sql",
            setup: ORD,
            code: "SELECT\n  COUNT(CASE WHEN shipped_date > required_date THEN 1 ELSE 0 END) AS count_else_0,\n  COUNT(CASE WHEN shipped_date > required_date THEN 1 END)        AS count_no_else,\n  SUM(CASE WHEN shipped_date > required_date THEN 1 ELSE 0 END)   AS sum_else_0,\n  (SELECT COUNT(*) FROM orders WHERE shipped_date > required_date) AS where_total_orders\nFROM orders;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 2], md: "Wrong: `ELSE 0` is a value, and `COUNT` counts every non-NULL value: 10." },
              { lines: [3, 4], md: "Right: `COUNT` with no `ELSE`, or `SUM` with `ELSE 0`: 1 late order." },
              { lines: [5, 5], md: "Condition in `WHERE`: the \"total orders\" column now sees only the late row." },
            ],
            outputNote: "Added example (not in the source), on the same ten orders.",
            output: { kind: "table", columns: ["count_else_0", "count_no_else", "sum_else_0", "where_total_orders"], rows: [["10", "1", "1", "1"]] },
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "`COUNT(CASE WHEN … THEN 1 ELSE 0 END)`: `COUNT` counts the zeros too. Use `SUM` with `ELSE 0`, or `COUNT` with no `ELSE`.",
            "Comparing with NULL: `shipped_date > required_date` is NULL when `shipped_date` is NULL, so the row is not counted. Usually what you want, but check it.",
            "Putting the condition in `WHERE`, which removes rows from **every** column.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and when to use it",
      kicker: "6",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "**One table scan** for all the metrics: much cheaper than one subquery per metric.",
            "`FILTER` and `CASE` perform about the same.",
            "When the categories become **columns of a report** (one column per status or month), this is the pivot pattern; when categories are unknown in advance, a plain `GROUP BY status` returns rows instead.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "One `GROUP BY`, many conditional aggregates.",
    "`COUNT(*) FILTER (WHERE …)` in PostgreSQL; `SUM(CASE … ELSE 0 END)` everywhere.",
    "`COUNT(CASE …)` must have **no** `ELSE 0`.",
    "`AVG(CASE … 1.0 ELSE 0 END)` gives a ratio.",
    "A NULL comparison counts as not matching.",
    "Never move a per-column condition into `WHERE`.",
  ],
});
