import { defineConceptNote } from "../../../lib/klib/types";

const SALES = `CREATE TABLE sales (region text NOT NULL, rep text NOT NULL, sale_date date NOT NULL, amount int NOT NULL);
INSERT INTO sales VALUES
  ('North', 'Asha', '2026-01-05', 300), ('North', 'Ben',  '2026-01-06', 500),
  ('North', 'Asha', '2026-01-06', 200), ('North', 'Cara', '2026-01-09', 500),
  ('South', 'Dev',  '2026-01-05', 400), ('South', 'Eva',  '2026-01-07', 250),
  ('South', 'Dev',  '2026-01-08', 150);`;

/** Visual entry note (C1). Long-form theory: notes/window-functions/* (13), guide window-functions, Daily d049-d053. */
export default defineConceptNote({
  version: 1,
  id: "sql-window-functions",
  subject: "sql",
  category: "Window functions",
  title: "Window functions: PARTITION BY, ORDER BY and frames",
  difficulty: "Intermediate",
  summary: "A window function computes a value for each row from a set of related rows (its window) without collapsing them, controlled by PARTITION BY, ORDER BY and an optional frame.",
  keywords: ["window function", "over", "partition by", "row_number", "rank", "dense_rank", "lag", "lead", "running total", "window frame", "rows between", "range"],
  tags: ["window-functions", "ranking", "running-totals", "analytics"],
  estMinutes: 18,
  topics: ["sql-window-functions"],
  prerequisites: ["note:group-by", "note:order-by", "klib:sql-logical-order"],
  related: ["note:over", "note:partition-by", "note:window-order-by", "note:running-totals", "note:lag", "klib:sql-cte"],
  status: "published",
  covers: {
    tags: ["PARTITION BY", "ROW_NUMBER", "RANK", "DENSE_RANK", "LAG", "LEAD", "SUM OVER", "Window Frame", "ROWS frame", "Named WINDOW", "SUM() OVER ()", "Window Functions", "window-functions"],
    learningTopics: ["sql:window-functions"],
    notes: ["over", "partition-by", "window-order-by", "row-number", "rank", "dense-rank", "lag", "lead", "running-totals", "moving-averages", "first-value", "last-value", "ranking-within-groups"],
  },

  learn: [
    "How `OVER (...)` keeps every row while adding a value computed from other rows.",
    "What PARTITION BY, ORDER BY and the frame clause each control.",
    "The difference between ROW_NUMBER, RANK and DENSE_RANK on ties.",
    "Why the default frame makes a running total jump on tied ORDER BY values, and how ROWS fixes it.",
  ],
  definition:
    "A **window function** is evaluated for each row over a set of rows defined by its `OVER` clause: `PARTITION BY` splits rows into independent groups, `ORDER BY` orders rows inside each partition, and the **frame** (`ROWS`/`RANGE`/`GROUPS BETWEEN …`) selects which ordered rows feed aggregate-style functions. Unlike `GROUP BY`, the input rows are not collapsed.",
  why:
    "Rankings, top-N per group, running totals, moving averages, period-over-period change and percent of total all need a row's value **next to** a value computed from its neighbours or its group. Without window functions you would join a table to an aggregated copy of itself or use correlated subqueries.",
  analogy:
    "A league table per division: each team keeps its own row, and next to it you write its position within its division (partition), ordered by points (order), or its points so far this season (frame).",
  howItWorks: [
    {
      heading: "The three parts of OVER",
      blocks: [
        { type: "bullets", style: "number", items: [
          "`PARTITION BY region`: the calculation restarts for each region. Omit it and the whole result is one partition.",
          "`ORDER BY sale_date`: order inside the partition. Needed for meaningful ranking and LAG/LEAD results (PostgreSQL accepts `ROW_NUMBER() OVER ()`, but the order is then arbitrary); for aggregates it switches on a running frame.",
          "Frame: which rows around the current row are aggregated. Default with ORDER BY: `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` (includes the current row's **peers**, rows with equal ORDER BY values). Default without ORDER BY: the whole partition.",
        ] },
      ],
    },
    {
      heading: "Function families",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "Examples" }, { title: "Needs ORDER BY?" }, { title: "Uses the frame?" }],
          rows: [
            { label: "Ranking", cells: ["`ROW_NUMBER`, `RANK`, `DENSE_RANK`, `NTILE`, `PERCENT_RANK`", "Yes, for a meaningful result", "No"] },
            { label: "Offset", cells: ["`LAG`, `LEAD`", "Yes, for a meaningful result", "No"] },
            { label: "Value", cells: ["`FIRST_VALUE`, `LAST_VALUE`, `NTH_VALUE`", "Usually", "Yes: `LAST_VALUE` needs a frame that reaches the end"] },
            { label: "Aggregate", cells: ["`SUM`, `AVG`, `COUNT`, `MIN`, `MAX` with `OVER`", "Optional", "Yes"] },
          ],
        },
      ],
    },
    {
      heading: "Where they run",
      blocks: [
        { type: "callout", tone: "warning", title: "After WHERE, GROUP BY and HAVING", md: "Window functions are computed after grouping and before `ORDER BY`/`LIMIT`, so they cannot appear in `WHERE`. Filter on them in an outer query or CTE." },
      ],
    },
  ],
  visual: [
    {
      type: "table",
      columns: ["region", "rep", "amount", "ROW_NUMBER", "RANK", "DENSE_RANK"],
      rows: [
        ["North", "Ben", 500, 1, 1, 1], ["North", "Cara", 500, 2, 1, 1], ["North", "Asha", 300, 3, 3, 2], ["North", "Asha", 200, 4, 4, 3],
        ["South", "Dev", 400, 1, 1, 1], ["South", "Eva", 250, 2, 2, 2], ["South", "Dev", 150, 3, 3, 3],
      ],
      highlightRows: [0, 1],
      caption: "Real output of example 1. Each region is a partition: numbering restarts for South. Ben and Cara tie at 500: ROW_NUMBER still separates them, RANK skips 2, DENSE_RANK does not skip.",
    },
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "How a window function sees the rows",
        desc: "Rows are split by PARTITION BY, ordered by ORDER BY, a frame is chosen around the current row, and the function's value is attached to that row.",
        provenance: "conceptual",
        direction: "right",
        nodes: [
          { id: "rows", label: "result rows", sub: "after WHERE / GROUP BY", shape: "db" },
          { id: "part", label: "PARTITION BY region", sub: "North | South", tone: "definition" },
          { id: "order", label: "ORDER BY sale_date", sub: "inside each partition", tone: "definition" },
          { id: "frame", label: "frame", sub: "ROWS BETWEEN … AND CURRENT ROW", tone: "advanced" },
          { id: "out", label: "value per row", sub: "rows are not collapsed", tone: "result" },
        ],
        edges: [
          { from: "rows", to: "part" },
          { from: "part", to: "order" },
          { from: "order", to: "frame" },
          { from: "frame", to: "out" },
        ],
        steps: [
          { label: "1. Start from the rows that survived WHERE, GROUP BY and HAVING", show: ["rows"] },
          { label: "2. Split them into partitions", show: ["part"] },
          { label: "3. Order each partition", show: ["order"] },
          { label: "4. For aggregates, choose the frame around the current row", show: ["frame"] },
          { label: "5. Attach the computed value to the current row", show: ["out"] },
        ],
      },
    },
  ],
  interactive: [{ widget: "sql-window-frame", caption: "Move the current row and change the frame (ROWS vs RANGE, preceding/following) to see which rows are summed." }],
  syntax: {
    lang: "sql",
    template: "{function} OVER (\n  PARTITION BY {partition}\n  ORDER BY {order}\n  {frame}\n)",
    parts: [
      { key: "function", label: "function", md: "Ranking (`RANK()`), offset (`LAG(x)`), value or aggregate (`SUM(x)`)." },
      { key: "partition", label: "PARTITION BY", md: "Groups that are computed independently.", optional: true, tone: "definition" },
      { key: "order", label: "ORDER BY", md: "Order inside a partition; add a unique tie-breaker when the result must be deterministic.", optional: true, tone: "definition" },
      { key: "frame", label: "frame", md: "`ROWS | RANGE | GROUPS BETWEEN start AND end`, e.g. `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW`.", optional: true, tone: "advanced" },
    ],
  },
  examples: [
    {
      title: "ROW_NUMBER vs RANK vs DENSE_RANK per region",
      lang: "sql",
      setup: SALES,
      code: `SELECT region, rep, amount,
       ROW_NUMBER() OVER (PARTITION BY region ORDER BY amount DESC, rep) AS row_num,
       RANK()       OVER (PARTITION BY region ORDER BY amount DESC) AS rnk,
       DENSE_RANK() OVER (PARTITION BY region ORDER BY amount DESC) AS dense_rnk
FROM sales
ORDER BY region, row_num;`,
      run: "pglite",
      output: { kind: "table", columns: ["region", "rep", "amount", "row_num", "rnk", "dense_rnk"], rows: [["North", "Ben", "500", "1", "1", "1"], ["North", "Cara", "500", "2", "1", "1"], ["North", "Asha", "300", "3", "3", "2"], ["North", "Asha", "200", "4", "4", "3"], ["South", "Dev", "400", "1", "1", "1"], ["South", "Eva", "250", "2", "2", "2"], ["South", "Dev", "150", "3", "3", "3"]] },
      walkthrough: [
        { lines: [2, 2], md: "`ROW_NUMBER` always gives 1, 2, 3… The extra `rep` in ORDER BY breaks the 500 tie (Ben before Cara) so the numbering is repeatable." },
        { lines: [3, 3], md: "`RANK` gives tied rows the same rank and leaves a gap: 1, 1, 3, 4." },
        { lines: [4, 4], md: "`DENSE_RANK` gives tied rows the same rank without gaps: 1, 1, 2, 3." },
        { lines: [5, 6], md: "All seven rows are returned; numbering restarts in the South partition." },
      ],
    },
    {
      title: "Running total: default RANGE frame vs ROWS",
      lang: "sql",
      setup: SALES,
      code: `SELECT sale_date, amount,
       SUM(amount) OVER (ORDER BY sale_date) AS default_frame,
       SUM(amount) OVER (ORDER BY sale_date, amount
                         ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS rows_frame
FROM sales
WHERE region = 'North'
ORDER BY sale_date, amount;`,
      run: "pglite",
      output: { kind: "table", columns: ["sale_date", "amount", "default_frame", "rows_frame"], rows: [["2026-01-05", "300", "300", "300"], ["2026-01-06", "200", "1000", "500"], ["2026-01-06", "500", "1000", "1000"], ["2026-01-09", "500", "1500", "1500"]] },
      walkthrough: [
        { lines: [6, 6], md: "Only North's four sales; `WHERE` runs before the window." },
        { lines: [2, 2], md: "With ORDER BY and no frame, the frame is `RANGE … CURRENT ROW`, which includes all **peers** (rows with the same date). Both 2026-01-06 rows see 300 + 200 + 500 = 1000." },
        { lines: [3, 4], md: "`ROWS` counts physical rows, so the total grows one row at a time: 300, 500, 1000, 1500. The tie-breaker `amount` fixes which 01-06 row comes first; without it the order of peers, and so this column, is not guaranteed." },
        { lines: [7, 7], md: "The outer ORDER BY only sorts the output; it does not define the window's order." },
      ],
    },
    {
      title: "LAG and percent of total without collapsing rows",
      lang: "sql",
      setup: SALES,
      code: `SELECT region, sale_date, amount,
       amount - LAG(amount) OVER (PARTITION BY region ORDER BY sale_date, rep) AS change_vs_prev,
       SUM(amount) OVER (PARTITION BY region) AS region_total,
       ROUND(100.0 * amount / SUM(amount) OVER (PARTITION BY region), 1) AS pct_of_region
FROM sales
ORDER BY region, sale_date, rep;`,
      run: "pglite",
      output: { kind: "table", columns: ["region", "sale_date", "amount", "change_vs_prev", "region_total", "pct_of_region"], rows: [["North", "2026-01-05", "300", null, "1500", "20.0"], ["North", "2026-01-06", "200", "-100", "1500", "13.3"], ["North", "2026-01-06", "500", "300", "1500", "33.3"], ["North", "2026-01-09", "500", "0", "1500", "33.3"], ["South", "2026-01-05", "400", null, "800", "50.0"], ["South", "2026-01-07", "250", "-150", "800", "31.3"], ["South", "2026-01-08", "150", "-100", "800", "18.8"]] },
      walkthrough: [
        { lines: [2, 2], md: "`LAG(amount)` reads the previous row of the same region; the first row of each region has no previous row, so the difference is NULL." },
        { lines: [3, 3], md: "No ORDER BY inside OVER: the frame is the whole partition, so every row shows its region's total (North 1500, South 800)." },
        { lines: [4, 4], md: "Dividing by the windowed total gives each sale's share; `100.0` forces numeric division." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Expecting a running total but getting jumps on ties",
      wrong: { lang: "sql", code: "SUM(amount) OVER (ORDER BY sale_date)" },
      right: { lang: "sql", code: "SUM(amount) OVER (ORDER BY sale_date, sale_id\n                  ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)" },
      why: "The default frame is RANGE, which includes every row with the same ORDER BY value (example 2). Use ROWS with a unique tie-breaker for a row-by-row total.",
    },
    {
      title: "LAST_VALUE returning the current row",
      wrong: { lang: "sql", code: "LAST_VALUE(product) OVER (PARTITION BY customer ORDER BY order_date)" },
      right: { lang: "sql", code: "LAST_VALUE(product) OVER (PARTITION BY customer ORDER BY order_date\n  ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING)" },
      why: "The default frame ends at the current row (and its peers), so the \"last\" value is the current one. Extend the frame to the end of the partition.",
    },
    {
      title: "Filtering on a window function in WHERE",
      wrong: { lang: "sql", code: "SELECT * FROM sales\nWHERE ROW_NUMBER() OVER (PARTITION BY region ORDER BY amount DESC) = 1;" },
      right: { lang: "sql", code: "SELECT * FROM (\n  SELECT s.*, ROW_NUMBER() OVER (PARTITION BY region ORDER BY amount DESC) AS rn\n  FROM sales s) t\nWHERE rn = 1;" },
      why: "Window functions run after WHERE; PostgreSQL reports *window functions are not allowed in WHERE*.",
    },
  ],
  whenToUse: [
    "Ranking and top-N per group (`ROW_NUMBER`/`DENSE_RANK` + outer filter).",
    "Running totals, moving averages and cumulative counts.",
    "Comparing a row with the previous/next row (`LAG`/`LEAD`) or with its group total (percent of total).",
  ],
  whenNotToUse: [
    "When you want one row per group: `GROUP BY` is simpler and returns fewer rows.",
    "For existence checks (\"customers with any order\"): `EXISTS` is clearer.",
  ],
  interview: [
    { q: "What is the difference between GROUP BY and a window function?", a: "GROUP BY collapses each group to one output row. A window function keeps every input row and adds a value computed over its window (partition and frame).", level: "Beginner" },
    { q: "ROW_NUMBER vs RANK vs DENSE_RANK?", a: "On ties ROW_NUMBER still gives distinct numbers (arbitrary unless you add a tie-breaker), RANK gives equal ranks and skips the following numbers, DENSE_RANK gives equal ranks without gaps.", level: "Beginner" },
    { q: "What is the default window frame?", a: "With ORDER BY: RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW, which includes the current row's peers. Without ORDER BY: the entire partition.", level: "Intermediate" },
    { q: "ROWS vs RANGE vs GROUPS?", a: "ROWS counts physical rows. RANGE is based on ORDER BY values (peers are treated together; with an offset like `INTERVAL '7 days' PRECEDING` it is value-based). GROUPS counts peer groups.", level: "Advanced" },
  ],
  deeperReading: [
    { entryId: "note:over", label: "Theory note: OVER (window functions entry point)", href: "/notes/over" },
    { entryId: "note:partition-by", label: "Theory note: PARTITION BY", href: "/notes/partition-by" },
    { entryId: "note:running-totals", label: "Theory note: running totals", href: "/notes/running-totals" },
    { entryId: "guide:window-functions", label: "Concept guide: window functions", href: "/concepts/window-functions" },
    { entryId: "guide:rank-vs-dense-rank-vs-row-number", label: "Concept guide: RANK vs DENSE_RANK vs ROW_NUMBER", href: "/concepts/rank-vs-dense-rank-vs-row-number" },
    { entryId: "map:window-functions", label: "Mind map: window functions", href: "/mindmaps/window-functions" },
    { entryId: "day:d052", label: "Daily lesson: running totals and window frames", href: "/daily/day/52" },
  ],
  practice: [
    { kind: "sql-question", ref: "q148-rank-vs-dense-rank-product-prices", href: "/questions/q148-rank-vs-dense-rank-product-prices", label: "Q148 RANK vs DENSE_RANK" },
    { kind: "sql-question", ref: "q149-top-3-products-by-revenue-per-category", href: "/questions/q149-top-3-products-by-revenue-per-category", label: "Q149 Top 3 products per category" },
    { kind: "sql-question", ref: "q150-running-total-of-monthly-revenue", href: "/questions/q150-running-total-of-monthly-revenue", label: "Q150 Running total of monthly revenue" },
    { kind: "sql-question", ref: "q152-month-over-month-revenue-change", href: "/questions/q152-month-over-month-revenue-change", label: "Q152 Month-over-month change (LAG)" },
    { kind: "sql-question", ref: "q156-first-and-latest-product-per-customer", href: "/questions/q156-first-and-latest-product-per-customer", label: "Q156 FIRST_VALUE and LAST_VALUE" },
    { kind: "daily", ref: "d049", href: "/daily/day/49", label: "Daily day 49: OVER and PARTITION BY" },
  ],
  revision: [
    "Window functions add a per-row value; rows are not collapsed.",
    "PARTITION BY = independent groups; ORDER BY = order inside; frame = rows aggregated.",
    "Default frame with ORDER BY is RANGE … CURRENT ROW (includes peers).",
    "ROW_NUMBER 1,2,3 · RANK 1,1,3 · DENSE_RANK 1,1,2.",
    "Add a unique tie-breaker for deterministic ROW_NUMBER and ROWS frames.",
    "Filter window results in an outer query or CTE.",
  ],
  keyTerms: [
    { term: "Partition", md: "A subset of rows with the same PARTITION BY values; calculations restart per partition." },
    { term: "Frame", md: "The rows within the partition, relative to the current row, that an aggregate or value function reads." },
    { term: "Peers", md: "Rows with equal ORDER BY values in the same partition." },
  ],
  references: ["PostgreSQL 18 documentation: Window Functions (tutorial 3.5, syntax 4.2.8, functions 9.22)"],
});
