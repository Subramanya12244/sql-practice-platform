import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/patterns/gaps-and-islands.md (/patterns/gaps-and-islands). Converter TP2. */
const ORD =
  "DROP TABLE IF EXISTS orders CASCADE;\nCREATE TABLE orders (order_id int PRIMARY KEY, employee_id int);\nINSERT INTO orders VALUES\n  (10338, 1), (10339, 2), (10340, 3), (10341, 4), (10342, 6),\n  (10343, 6), (10344, 7), (10345, 8), (10346, 9), (10347, NULL);";
const OD =
  "DROP TABLE IF EXISTS order_details CASCADE;\nCREATE TABLE order_details (order_id int, product_id int NOT NULL, PRIMARY KEY (order_id, product_id));\nINSERT INTO order_details VALUES\n  (10311, 1), (10319, 2), (10299, 3), (10307, 4), (10315, 5), (10323, 6), (10303, 7), (10248, 8),\n  (10311, 8), (10250, 10), (10251, 11), (10252, 12), (10253, 13), (10254, 14), (10255, 15),\n  (10249, 16), (10251, 18), (10259, 19), (10253, 20);";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:gaps-and-islands",
  sourceHash: "06eb91b9e88a",
  title: "Gaps and islands",
  summary: "How to split ordered rows into islands with a LAG break flag and a running SUM, find the missing ranges between values with LEAD, use the row-number difference for consecutive integers, and why IS DISTINCT FROM matters.",
  author: "TP2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTP2", notes: ["Content: passed. Read side by side with patterns/gaps-and-islands.md; 3/3 printed code verbatim; all brief items present (problem, flag+SUM / LEAD / ROW_NUMBER PostgreSQL, real samples 10338-10347 and 19 order lines checked row by row, gate-run outputs, row-by-row flag example, flag-sum-group diagram, performance, mistakes with added `<>` NULL example, method comparison). Whole-site re-run in PGlite: order ids 10248-10347 have no gaps (100 rows); 89 breaks/islands with IS DISTINCT FROM vs 87 with `<>`; longest island 2 orders, 11 such islands all employee 6, LIMIT 10 shows ten; gaps 9 and 17; islands 1-8, 10-16, 18-77; EXPLAIN shows one Sort feeding both WindowAggs and a HashAggregate, confirming the Performance lines. Converter source issue 3 (no gaps in order ids) is labelled; nested-window CTE note and walkthrough line 8-9 restart are correct.", "Visual: passed. Static 0 broken/long/crowded; PDF 9 pages, 0 missing headings or code lines, 0 out-of-page/overlap/blank; DOM scan 390/1280 light/dark clean. Conceptual flow LAG > flag > SUM > GROUP BY is correct. Limitation: no screenshot; layout judged from spec and DOM text."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: runs and the holes between them",
      kicker: "1",
      layout: "wide",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Islands and gaps",
          md: "An **island** is a run of consecutive rows that belong together; a **gap** is a missing range between two islands. Example: runs of consecutive order ids handled by the same employee, and the missing values in an id sequence. Note: in the site's Northwind data the order ids 10248–10347 have **no gaps** (100 orders, checked in PGlite), so the printed gaps query uses `order_details.product_id` instead.",
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "**Sessions** from event timestamps (a new session after 30 minutes of inactivity).",
            "Periods during which a **status stayed the same**.",
            "**Missing ranges** in ids or dates.",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: break flag plus running sum",
      kicker: "2",
      layout: "wide",
      covers: ["Solution", "How it works"],
      blocks: [
        {
          type: "example",
          example: {
            title: "The flag and the island id, row by row",
            lang: "sql",
            setup: ORD,
            code: "WITH flagged AS (\n  SELECT order_id, employee_id,\n         CASE WHEN employee_id IS DISTINCT FROM LAG(employee_id) OVER (ORDER BY order_id)\n              THEN 1 ELSE 0 END AS is_break\n  FROM orders\n)\nSELECT order_id, employee_id, is_break,\n       SUM(is_break) OVER (ORDER BY order_id) AS island_id\nFROM flagged\nORDER BY order_id;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 4], md: "Flag 1 when the employee differs from the previous order's employee (the first row has no previous row: a break)." },
              { lines: [8, 8], md: "Running sum of the flags: the id goes up by 1 at every break and stays put inside an island." },
            ],
            outputNote: "Added example (not in the source): the intermediate `flagged` and `islands` values on ten real Northwind orders (10338–10347). The flag needs its own CTE because PostgreSQL does not allow one window function inside another (`SUM(… LAG(…) OVER …) OVER …` fails).",
            output: {
              kind: "table",
              columns: ["order_id", "employee_id", "is_break", "island_id"],
              rows: [["10338", "1", "1", "1"], ["10339", "2", "1", "2"], ["10340", "3", "1", "3"], ["10341", "4", "1", "4"], ["10342", "6", "1", "5"], ["10343", "6", "0", "5"], ["10344", "7", "1", "6"], ["10345", "8", "1", "7"], ["10346", "9", "1", "8"], ["10347", null, "1", "9"]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Islands of consecutive orders by the same employee",
            lang: "sql",
            setup: ORD,
            code: "WITH flagged AS (\n  SELECT order_id, employee_id,\n         CASE WHEN employee_id IS DISTINCT FROM LAG(employee_id) OVER (ORDER BY order_id)\n              THEN 1 ELSE 0 END AS is_break\n  FROM orders\n),\nislands AS (\n  SELECT order_id, employee_id,\n         SUM(is_break) OVER (ORDER BY order_id) AS island_id\n  FROM flagged\n)\nSELECT island_id, employee_id,\n       MIN(order_id) AS first_order, MAX(order_id) AS last_order, COUNT(*) AS orders\nFROM islands\nGROUP BY island_id, employee_id\nORDER BY orders DESC, island_id\nLIMIT 10;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 4], md: "`IS DISTINCT FROM` treats the NULL employee as a value, so order 10347 starts its own island." },
              { lines: [9, 9], md: "Running sum in the **same order** as `LAG`." },
              { lines: [12, 15], md: "One row per island: its range and length." },
              { lines: [16, 16], md: "`island_id` breaks ties, so the order is fixed." },
            ],
            outputNote: "Printed solution on the ten-order sample. On the whole site data (100 orders) there are 89 islands; the longest have 2 orders, and the printed `LIMIT 10` shows ten 2-order islands of employee 6.",
            output: {
              kind: "table",
              columns: ["island_id", "employee_id", "first_order", "last_order", "orders"],
              rows: [["5", "6", "10342", "10343", "2"], ["1", "1", "10338", "10338", "1"], ["2", "2", "10339", "10339", "1"], ["3", "3", "10340", "10340", "1"], ["4", "4", "10341", "10341", "1"], ["6", "7", "10344", "10344", "1"], ["7", "8", "10345", "10345", "1"], ["8", "9", "10346", "10346", "1"], ["9", null, "10347", "10347", "1"]],
            },
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Flag, sum, group",
            provenance: "conceptual",
            direction: "down",
            desc: "The flag-and-sum method: LAG compares each row with the previous one, a change sets is_break to 1, a running SUM of the flags gives every row of an island the same id, and GROUP BY the id describes each island.",
            nodes: [
              { id: "lag", label: "LAG(employee_id)", sub: "previous row" },
              { id: "flag", label: "is_break = 1", sub: "if value changed", tone: "warning" },
              { id: "sum", label: "SUM(is_break)", sub: "running: island_id", tone: "definition" },
              { id: "grp", label: "GROUP BY island_id", sub: "MIN, MAX, COUNT", tone: "result" },
            ],
            edges: [
              { from: "lag", to: "flag" },
              { from: "flag", to: "sum" },
              { from: "sum", to: "grp" },
            ],
            caption: "Gaps lie between one island's last value and the next island's first value.",
          },
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: gaps with LEAD, islands with ROW_NUMBER",
      kicker: "3",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Gaps: missing ranges between existing ids",
            lang: "sql",
            setup: OD,
            code: "WITH ids AS (\n  SELECT product_id AS id FROM order_details\n  UNION\n  SELECT 0\n)\nSELECT id + 1 AS gap_start, next_id - 1 AS gap_end\nFROM (SELECT id, LEAD(id) OVER (ORDER BY id) AS next_id FROM ids) t\nWHERE next_id > id + 1;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 4], md: "`UNION` de-duplicates; the sentinel 0 lets a gap at the very start (1, 2, …) show up." },
              { lines: [7, 7], md: "`LEAD` reads the next existing id." },
              { lines: [8, 8], md: "A jump of more than 1 is a gap from `id + 1` to `next_id - 1`." },
            ],
            outputNote: "Printed query on 19 real order lines (products 1–20 without 9 and 17; product 8 twice). The whole site data gives the same two gaps. No `ORDER BY` on the outer query, so row order is not guaranteed. Gaps **after** the largest id are not found (there is no next id).",
            output: { kind: "table", columns: ["gap_start", "gap_end"], rows: [["9", "9"], ["17", "17"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "Islands of consecutive integers: id minus row number",
            lang: "sql",
            setup: OD,
            code: "WITH ids AS (SELECT DISTINCT product_id AS id FROM order_details)\nSELECT MIN(id) AS island_start, MAX(id) AS island_end, COUNT(*) AS size\nFROM (SELECT id, id - ROW_NUMBER() OVER (ORDER BY id) AS grp FROM ids) t\nGROUP BY grp\nORDER BY island_start;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "`DISTINCT` first: a repeated id would shift the row numbers." },
              { lines: [3, 3], md: "Inside a run, `id` and `ROW_NUMBER` grow together, so `id - rn` is constant." },
            ],
            outputNote: "Printed query on the sample. On the whole site data: 1–8 (8), 10–16 (7), 18–77 (60).",
            output: { kind: "table", columns: ["island_start", "island_end", "size"], rows: [["1", "8", "8"], ["10", "16", "7"], ["18", "20", "3"]] },
          },
        },
        {
          type: "comparison",
          title: "Which method?",
          rowHeader: "Method",
          columns: [{ title: "Works for" }, { title: "Limit" }],
          rows: [
            { label: "Flag + running `SUM`", cells: ["Any \"new group starts when …\" rule: value change, time gap", "Two windows"], verdict: "good" },
            { label: "`id - ROW_NUMBER()`", cells: ["Consecutive integers or dates", "Needs distinct values"], verdict: "neutral" },
            { label: "`LEAD` jump > 1", cells: ["Listing the gaps", "Misses gaps after the last value"], verdict: "neutral" },
          ],
        },
      ],
    },
    {
      id: "walkthrough",
      heading: "Execution walkthrough",
      kicker: "4",
      covers: ["Execution walkthrough"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "1. flagged", md: "Sets `is_break = 1` when the employee differs from the previous order's employee. `IS DISTINCT FROM` treats the NULL employee as a value." },
            { title: "2. islands", md: "Sums the flags in order, so the island id increases by 1 at every change." },
            { title: "3. Final query", md: "Groups by island and reports its range and length.", tone: "result" },
          ],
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
            title: "<> misses the NULL breaks",
            lang: "sql",
            setup: ORD,
            code: "WITH f AS (\n  SELECT order_id, employee_id,\n    CASE WHEN employee_id IS DISTINCT FROM LAG(employee_id) OVER (ORDER BY order_id) THEN 1 ELSE 0 END AS brk_distinct,\n    CASE WHEN employee_id <> LAG(employee_id) OVER (ORDER BY order_id) THEN 1 ELSE 0 END AS brk_ne\n  FROM orders\n)\nSELECT order_id, employee_id,\n       SUM(brk_distinct) OVER (ORDER BY order_id) AS island_distinct,\n       SUM(brk_ne) OVER (ORDER BY order_id) AS island_ne\nFROM f\nWHERE order_id >= 10344\nORDER BY order_id;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 3], md: "Correct: the NULL employee of order 10347 differs from 9, so it is a break." },
              { lines: [4, 4], md: "`9 <> NULL` is NULL, so `ELSE 0`: no break. Order 10347 joins employee 9's island." },
              { lines: [8, 9], md: "The outer `WHERE` runs before these sums, so the island numbers restart at 10344; compare the last two rows." },
            ],
            outputNote: "Added example (not in the source), last four sample orders. On the whole site data `<>` flags 87 breaks instead of 89.",
            output: { kind: "table", columns: ["order_id", "employee_id", "island_distinct", "island_ne"], rows: [["10344", "7", "1", "1"], ["10345", "8", "2", "2"], ["10346", "9", "3", "3"], ["10347", null, "4", "3"]] },
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "Using `<>` instead of `IS DISTINCT FROM` when the column can be NULL. A NULL comparison returns NULL, so no break is flagged.",
            "Forgetting that the first row has no previous row. `LAG` returns NULL there, which `IS DISTINCT FROM` treats as a break.",
            "Ordering the running sum by a **different key** than `LAG`.",
            "Ordering by a non-unique column: ties give an arbitrary row order and unstable islands.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "6",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "Both windows share the same `ORDER BY`, so PostgreSQL **sorts once**.",
            "The final `GROUP BY` is a hash aggregate.",
            "An index on the ordering column avoids the sort.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Island = run of rows that belong together; gap = missing range between islands.",
    "Flag a break with `LAG` and `IS DISTINCT FROM`, then a running `SUM` = island id.",
    "`id - ROW_NUMBER()` works only for distinct consecutive integers or dates.",
    "`LEAD(id) > id + 1` lists gaps; add a sentinel for the start.",
    "Use the same `ORDER BY` in every window.",
  ],
});
