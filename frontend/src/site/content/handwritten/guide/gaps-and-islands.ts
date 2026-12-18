import { defineHandwrittenNote } from "../../../lib/dual/types";

const VALS_SETUP = "CREATE TABLE t (val int);\nINSERT INTO t VALUES (1), (2), (3), (6), (7), (10);";

/** Handwritten counterpart of content/concepts/gaps-and-islands.md (/concepts/gaps-and-islands). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:gaps-and-islands",
  sourceHash: "594c27df4525",
  title: "Gaps and islands: streaks, sessions and missing ranges",
  summary: "Gaps and islands problems group consecutive rows into runs (islands) or find the holes between them (gaps); LAG/LEAD compare neighbours, a running SUM of start flags numbers sessions, and a ROW_NUMBER difference labels each run.",
  author: "C1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H2", notes: ["Content: passed. All 4 source code blocks verbatim; LEAD gaps, LAG flag + running SUM sessions, ROW_NUMBER difference trick, val - ROW_NUMBER shortcut, every mistake (dedupe/DENSE_RANK, tiebreakers, group by value and label, off-by-one), technique table and interview answers match. Converter point checked: the 3 tables labelled \"same rows when re-run\" (5 longest gaps, first 4 islands, 3 shipper streaks) re-run on northwind.sql in PGlite: identical. 6 new pglite examples verified by test.", "Visual: passed. Playwright scan (e2e/dual-qa-h2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, heading order and console checks clean; the only hits are engine-wide (E1 .vn-ic contrast 4.41:1, edge-label overlaps), which are reported to the lead and do not fail notes. PDF check (dualQaPdfH2.test.ts) passed; screenshots sampled."] },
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
            { term: "Island", md: "A **run** of consecutive rows: a login streak, a burst of orders, a sequence of the same shipper.", tone: "result" },
            { term: "Gap", md: "A **hole** between runs: missing invoice numbers, periods with no sales.", tone: "warning" },
          ],
        },
        { type: "array", name: "val", values: [1, 2, 3, 6, 7, 10], caption: "Sorted values: 1 2 3 · 6 7 · 10" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The values 1, 2, 3, 6, 7, 10 as islands and gaps",
            desc: "Island 1 to 3, then gap 4 to 5, then island 6 to 7, then gap 8 to 9, then island 10.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "i1", label: "island 1–3", sub: "3 values", tone: "result" },
              { id: "g1", label: "gap 4–5", sub: "2 missing", tone: "warning", shape: "note" },
              { id: "i2", label: "island 6–7", sub: "2 values", tone: "result" },
              { id: "g2", label: "gap 8–9", sub: "2 missing", tone: "warning", shape: "note" },
              { id: "i3", label: "island 10", sub: "1 value", tone: "result" },
            ],
            edges: [{ from: "i1", to: "g1" }, { from: "g1", to: "i2" }, { from: "i2", to: "g2" }, { from: "g2", to: "i3" }],
          },
        },
        {
          type: "comparison",
          title: "Two standard tools",
          columns: [{ title: "Does" }, { title: "Finds" }],
          rows: [
            { label: "`LAG` / `LEAD`", cells: ["Puts the neighbouring row beside each row", "Gaps; island starts (for sessions)"] },
            { label: "Difference of two `ROW_NUMBER`s", cells: ["Gives every row of a run the same constant", "Island labels"] },
          ],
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
          code: "-- Gaps: compare each value with the next one\nSELECT val, next_val\nFROM (SELECT val, LEAD(val) OVER (ORDER BY val) AS next_val FROM t) x\nWHERE next_val - val > 1;\n\n-- Islands: flag starts, then running-sum the flags\nWITH flagged AS (\n    SELECT val,\n           CASE WHEN val - LAG(val) OVER (ORDER BY val) <= threshold THEN 0 ELSE 1 END AS new_island\n    FROM t\n)\nSELECT val, SUM(new_island) OVER (ORDER BY val) AS island_id\nFROM flagged;",
          annotations: [
            { line: 3, note: "`LEAD` = next row's value." },
            { line: 4, note: "A step above 1 is a gap." },
            { line: 9, note: "1 = this row starts a new island (first row: `LAG` is NULL → 1)." },
            { line: 12, note: "Running total of start flags = island id." },
          ],
        },
      ],
    },
    {
      id: "gaps",
      heading: "Worked example: longest stretches with no orders",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** find the longest stretches with no orders at all." },
        {
          type: "code", lang: "sql",
          code: "SELECT order_date AS gap_after,\n       next_date  AS gap_before,\n       next_date - order_date - 1 AS missing_days\nFROM (\n    SELECT order_date,\n           LEAD(order_date) OVER (ORDER BY order_date) AS next_date\n    FROM (SELECT DISTINCT order_date FROM orders) d\n) x\nWHERE next_date - order_date > 1\nORDER BY missing_days DESC, gap_after\nLIMIT 5;",
          annotations: [
            { line: 7, note: "Step 1: one row per active day." },
            { line: 6, note: "Step 2: the next active day beside each row." },
            { line: 9, note: "Step 3: DATE − DATE is integer days; above 1 = gap." },
            { line: 3, note: "Empty days **inside** the gap: −1." },
          ],
        },
        { type: "prose", md: "**Result as printed in the guide** (re-run on this site's Northwind data during conversion: same rows):" },
        { type: "table", columns: ["gap_after", "gap_before", "missing_days"], rows: [["1996-10-26", "1997-02-02", 98], ["1997-11-27", "1998-03-03", 95], ["1997-05-25", "1997-08-04", 70], ["1996-01-25", "1996-04-04", 69], ["1998-09-25", "1998-12-04", 69]] },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: gaps, sessions, same-value runs",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Deduplicate", md: "`DISTINCT order_date` leaves one row per active day." },
            { title: "Look ahead", md: "`LEAD` puts the next active day beside each row; DATE − DATE gives integer days." },
            { title: "Measure", md: "Difference above 1 = gap; `next_date - order_date - 1` = empty days inside it." },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["val"], rows: [[1], [2], [3], [6], [7], [10]], caption: "t" }],
          op: "ROW_NUMBER() OVER (ORDER BY val) · val − rn · LEAD(val)",
          opLang: "sql",
          output: { type: "table", columns: ["val", "rn", "grp", "next_val"], rows: [["1", "1", "0", "2"], ["2", "2", "0", "3"], ["3", "3", "0", "6"], ["6", "4", "2", "7"], ["7", "5", "2", "10"], ["10", "6", "4", null]], highlightRows: [2, 4], tone: "result" },
          caption: "Real result of the example below (PGlite). `grp` is constant inside each island (0, 2, 4); highlighted rows have `next_val - val > 1`: a gap follows.",
        },
        {
          type: "example",
          example: {
            title: "Both tools on one sequence",
            lang: "sql",
            setup: VALS_SETUP,
            code: "SELECT val,\n       ROW_NUMBER() OVER (ORDER BY val)       AS rn,\n       val - ROW_NUMBER() OVER (ORDER BY val) AS grp,\n       LEAD(val) OVER (ORDER BY val)          AS next_val\nFROM t\nORDER BY val;",
            run: "pglite",
            output: { kind: "table", columns: ["val", "rn", "grp", "next_val"], rows: [["1", "1", "0", "2"], ["2", "2", "0", "3"], ["3", "3", "0", "6"], ["6", "4", "2", "7"], ["7", "5", "2", "10"], ["10", "6", "4", null]] },
            walkthrough: [
              { lines: [2, 3], md: "Inside a run, `val` and `rn` both rise by 1, so `val - rn` stays constant." },
              { lines: [4, 4], md: "After 3 the next value is 6 (gap 4–5); after 7 it is 10 (gap 8–9)." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Collapse each island to its bounds",
            lang: "sql",
            setup: VALS_SETUP,
            code: "SELECT MIN(val) AS island_start, MAX(val) AS island_end, COUNT(*) AS length\nFROM (SELECT val, val - ROW_NUMBER() OVER (ORDER BY val) AS grp FROM t) x\nGROUP BY grp\nORDER BY island_start;",
            run: "pglite",
            output: { kind: "table", columns: ["island_start", "island_end", "length"], rows: [["1", "3", "3"], ["6", "7", "2"], ["10", "10", "1"]] },
            walkthrough: [{ lines: [1, 3], md: "For strictly consecutive integers or days, `val - ROW_NUMBER() OVER (ORDER BY val)` is the whole trick: group by it, then `MIN` / `MAX` / `COUNT`." }],
          },
        },
        { type: "callout", tone: "definition", title: "Islands with a tolerance (sessions)", md: "Treat order days **less than a week apart** as one burst. Flag each row that starts a new island, then a running `SUM` of the flags is the island id." },
        {
          type: "code", lang: "sql",
          code: "WITH d AS (\n    SELECT DISTINCT order_date FROM orders\n),\nflagged AS (\n    SELECT order_date,\n           CASE WHEN order_date - LAG(order_date) OVER (ORDER BY order_date) <= 7\n                THEN 0 ELSE 1 END AS new_island\n    FROM d\n),\nnumbered AS (\n    SELECT order_date,\n           SUM(new_island) OVER (ORDER BY order_date) AS island_id\n    FROM flagged\n)\nSELECT island_id,\n       MIN(order_date) AS island_start,\n       MAX(order_date) AS island_end,\n       COUNT(*)        AS order_days\nFROM numbered\nGROUP BY island_id\nORDER BY island_id\nLIMIT 4;",
          annotations: [
            { line: 2, note: "One row per active day." },
            { line: 6, note: "Within 7 days of the previous day → same island (0)." },
            { line: 12, note: "Running sum turns start flags into ids 1, 2, 3..." },
            { line: 20, note: "Collapse each island to its bounds." },
          ],
        },
        { type: "prose", md: "**Result as printed in the guide** (same rows when re-run on the site's Northwind data):" },
        { type: "table", columns: ["island_id", "island_start", "island_end", "order_days"], rows: [[1, "1996-01-01", "1996-01-25", 7], [2, "1996-04-04", "1996-04-28", 7], [3, "1996-07-03", "1996-07-27", 7], [4, "1996-10-02", "1996-10-26", 7]] },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["order_id", "order_date"], rows: [[1, "1997-01-02"], [2, "1997-01-02"], [3, "1997-01-05"], [4, "1997-01-20"], [5, "1997-01-24"], [6, "1997-02-15"]], caption: "orders (two on Jan 2)" }],
          op: "DISTINCT · LAG flag (≤ 7 days → 0) · running SUM",
          opLang: "sql",
          output: { type: "table", columns: ["order_date", "days_since_prev", "new_island", "island_id"], rows: [["1997-01-02", null, "1", "1"], ["1997-01-05", "3", "0", "1"], ["1997-01-20", "15", "1", "2"], ["1997-01-24", "4", "0", "2"], ["1997-02-15", "22", "1", "3"]], highlightRows: [0, 2, 4], tone: "result" },
          caption: "Real result of the example below (PGlite). Highlighted rows start an island; the running sum of their flags numbers the islands.",
        },
        {
          type: "example",
          example: {
            title: "Flags and running sum, step by step",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, order_date date);\nINSERT INTO orders VALUES (1, '1997-01-02'), (2, '1997-01-02'), (3, '1997-01-05'), (4, '1997-01-20'), (5, '1997-01-24'), (6, '1997-02-15');",
            code: "WITH d AS (\n    SELECT DISTINCT order_date FROM orders\n),\nflagged AS (\n    SELECT order_date,\n           order_date - LAG(order_date) OVER (ORDER BY order_date) AS days_since_prev,\n           CASE WHEN order_date - LAG(order_date) OVER (ORDER BY order_date) <= 7\n                THEN 0 ELSE 1 END AS new_island\n    FROM d\n)\nSELECT order_date, days_since_prev, new_island,\n       SUM(new_island) OVER (ORDER BY order_date) AS island_id\nFROM flagged\nORDER BY order_date;",
            run: "pglite",
            output: { kind: "table", columns: ["order_date", "days_since_prev", "new_island", "island_id"], rows: [["1997-01-02", null, "1", "1"], ["1997-01-05", "3", "0", "1"], ["1997-01-20", "15", "1", "2"], ["1997-01-24", "4", "0", "2"], ["1997-02-15", "22", "1", "3"]] },
            walkthrough: [
              { lines: [1, 3], md: "The two Jan 2 orders become one active day." },
              { lines: [6, 8], md: "First row: `LAG` is NULL, the comparison is not TRUE, so the flag is 1. Steps over 7 days also flag 1." },
              { lines: [11, 12], md: "Running sum of flags: 1, 1, 2, 2, 3." },
            ],
          },
        },
        { type: "callout", tone: "advanced", title: "Islands of the same value: the ROW_NUMBER difference trick", md: "Runs of consecutive orders by the **same shipper**: subtract a per-shipper row number from a global row number. Inside a run both counters rise together, so their difference stays **constant** and labels the run." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["order_id", "ship_via"], rows: [[1, 1], [2, 1], [3, 2], [4, 2], [5, 2], [6, 1]], caption: "orders in date order" }],
          op: "ROW_NUMBER() OVER (ORDER BY ...) − ROW_NUMBER() OVER (PARTITION BY ship_via ORDER BY ...)",
          opLang: "sql",
          output: { type: "table", columns: ["order_id", "ship_via", "rn_all", "rn_shipper", "grp"], rows: [["1", "1", "1", "1", "0"], ["2", "1", "2", "2", "0"], ["3", "2", "3", "1", "2"], ["4", "2", "4", "2", "2"], ["5", "2", "5", "3", "2"], ["6", "1", "6", "3", "3"]], highlightCols: [4], tone: "result" },
          caption: "Real result of the example below (PGlite). Runs: shipper 1 (grp 0), shipper 2 (grp 2), shipper 1 again (grp 3). Group by **ship_via and grp** together.",
        },
        {
          type: "example",
          example: {
            title: "Two row numbers and their difference",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, order_date date, ship_via int);\nINSERT INTO orders VALUES\n  (1, '1997-01-01', 1), (2, '1997-01-02', 1), (3, '1997-01-03', 2),\n  (4, '1997-01-04', 2), (5, '1997-01-05', 2), (6, '1997-01-06', 1);",
            code: "SELECT order_id, ship_via,\n       ROW_NUMBER() OVER (ORDER BY order_date, order_id) AS rn_all,\n       ROW_NUMBER() OVER (PARTITION BY ship_via ORDER BY order_date, order_id) AS rn_shipper,\n       ROW_NUMBER() OVER (ORDER BY order_date, order_id)\n     - ROW_NUMBER() OVER (PARTITION BY ship_via ORDER BY order_date, order_id) AS grp\nFROM orders\nORDER BY order_id;",
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "ship_via", "rn_all", "rn_shipper", "grp"], rows: [["1", "1", "1", "1", "0"], ["2", "1", "2", "2", "0"], ["3", "2", "3", "1", "2"], ["4", "2", "4", "2", "2"], ["5", "2", "5", "3", "2"], ["6", "1", "6", "3", "3"]] },
            walkthrough: [
              { lines: [2, 3], md: "Same deterministic `ORDER BY` (date, then id) in both counters." },
              { lines: [4, 5], md: "The difference jumps whenever another shipper interrupts the run." },
            ],
          },
        },
        {
          type: "code", lang: "sql",
          code: "WITH s AS (\n    SELECT order_id, order_date, ship_via,\n           ROW_NUMBER() OVER (ORDER BY order_date, order_id)\n         - ROW_NUMBER() OVER (PARTITION BY ship_via ORDER BY order_date, order_id) AS grp\n    FROM orders\n)\nSELECT ship_via,\n       MIN(order_date) AS streak_start,\n       MAX(order_date) AS streak_end,\n       COUNT(*)        AS consecutive_orders\nFROM s\nGROUP BY ship_via, grp\nORDER BY consecutive_orders DESC, streak_start;",
          annotations: [
            { line: 4, note: "Global row number − per-shipper row number." },
            { line: 12, note: "Value **and** label together." },
          ],
        },
        { type: "prose", md: "**Result as printed in the guide** (same rows when re-run on the site's Northwind data):" },
        { type: "table", columns: ["ship_via", "streak_start", "streak_end", "consecutive_orders"], rows: [[1, "1996-01-01", "1996-10-26", 34], [2, "1997-02-02", "1997-11-27", 33], [3, "1998-03-03", "1998-12-28", 33]] },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "5",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        { type: "callout", tone: "warning", title: "Not deduplicating first", md: "Two rows on the same day break the `date - ROW_NUMBER()` trick. Use `DISTINCT` or `DENSE_RANK`." },
        {
          type: "example",
          example: {
            title: "A duplicate day splits the streak; DENSE_RANK keeps it whole",
            lang: "sql",
            setup: "CREATE TABLE logins (user_id int, login_date date);\nINSERT INTO logins VALUES (1, '1997-03-01'), (1, '1997-03-02'), (1, '1997-03-02'), (1, '1997-03-03');",
            code: "SELECT login_date,\n       login_date - ROW_NUMBER() OVER (ORDER BY login_date)::int AS grp_row_number,\n       login_date - DENSE_RANK() OVER (ORDER BY login_date)::int AS grp_dense_rank\nFROM logins\nORDER BY login_date;",
            run: "pglite",
            output: { kind: "table", columns: ["login_date", "grp_row_number", "grp_dense_rank"], rows: [["1997-03-01", "1997-02-28", "1997-02-28"], ["1997-03-02", "1997-02-28", "1997-02-28"], ["1997-03-02", "1997-02-27", "1997-02-28"], ["1997-03-03", "1997-02-27", "1997-02-28"]] },
            walkthrough: [
              { lines: [2, 2], md: "The repeated Mar 2 takes an extra row number, so the label shifts: one 3-day streak becomes two groups." },
              { lines: [3, 3], md: "`DENSE_RANK` gives both Mar 2 rows the same rank: one constant label." },
            ],
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**Missing tiebreakers**: both `ROW_NUMBER`s need the same deterministic `ORDER BY`, or runs split randomly.",
            "**Grouping by the label alone**: in the same-value version, group by the value **and** the label (`GROUP BY ship_via, grp`).",
            "**Off-by-one gap sizes**: missing days = `next - current - 1`, not `next - current`.",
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
          title: "Problem → technique",
          columns: [{ title: "Technique", tone: "result" }],
          rows: [
            { label: "Find missing ranges", cells: ["`LEAD` and keep rows where the step is above 1"] },
            { label: "Runs of consecutive numbers or days", cells: ["`val - ROW_NUMBER()`"] },
            { label: "Runs of the same status or value", cells: ["Difference of two `ROW_NUMBER`s"] },
            { label: "Sessions with a time-out", cells: ["`LAG` flag plus running `SUM`"] },
            { label: "Full calendar of missing days", cells: ["`generate_series` with a `LEFT JOIN`"] },
          ],
        },
        {
          type: "example",
          example: {
            title: "Missing days with generate_series + LEFT JOIN",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, order_date date);\nINSERT INTO orders VALUES (1, '1997-01-01'), (2, '1997-01-02'), (3, '1997-01-05'), (4, '1997-01-06');",
            code: "SELECT g.day::date AS missing_day\nFROM generate_series(DATE '1997-01-01', DATE '1997-01-06', INTERVAL '1 day') AS g(day)\nLEFT JOIN orders o ON o.order_date = g.day::date\nWHERE o.order_id IS NULL\nORDER BY missing_day;",
            run: "pglite",
            output: { kind: "table", columns: ["missing_day"], rows: [["1997-01-03"], ["1997-01-04"]] },
            walkthrough: [
              { lines: [2, 2], md: "Build the full calendar, one row per day." },
              { lines: [3, 4], md: "Keep calendar days with no matching order." },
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
        "What is the gaps and islands problem in SQL?",
        "How do you find consecutive days in SQL?",
        "How do you find missing numbers in a sequence?",
        "How do you split events into sessions with a 30-minute timeout?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What is gaps and islands?", md: "Grouping consecutive rows into runs (islands) or finding the missing ranges between them (gaps): login streaks, missing IDs, periods without sales." },
            { title: "Consecutive days?", md: "One row per day, compute `day - ROW_NUMBER() OVER (ORDER BY day)`, group by it: `COUNT(*)` = streak length, `MIN`/`MAX` = bounds." },
            { title: "Missing numbers in a sequence?", md: "`LEAD(id) OVER (ORDER BY id)`, keep `next_id - id > 1`; the gap runs from `id + 1` to `next_id - 1`. Or `LEFT JOIN` against `generate_series` and keep NULL matches." },
            { title: "Sessions with a 30-minute timeout?", md: "Flag each event whose gap from the previous one (`LAG`) exceeds the timeout, then a running `SUM` of the flag **partitioned by user** is the session id." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Islands = runs of consecutive rows; gaps = holes between them.",
    "Gaps: `LEAD`, keep steps above 1; missing count = `next - current - 1`.",
    "Consecutive values: `val - ROW_NUMBER()` is constant inside a run (deduplicate first, or use `DENSE_RANK`).",
    "Same-value runs: global `ROW_NUMBER` − per-value `ROW_NUMBER`; group by value and label.",
    "Sessions: `LAG` start flag, running `SUM` = session id.",
    "Give every `ROW_NUMBER` the same deterministic `ORDER BY`.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
