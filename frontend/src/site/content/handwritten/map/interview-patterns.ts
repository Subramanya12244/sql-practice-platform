import { defineHandwrittenNote } from "../../../lib/dual/types";

const RANK_SETUP = "CREATE TABLE products (product text, category text, revenue int);\nINSERT INTO products VALUES\n  ('Chai', 'Drinks', 90), ('Chang', 'Drinks', 90), ('Lager', 'Drinks', 40),\n  ('Tofu', 'Food', 70), ('Pasta', 'Food', 55), ('Bread', 'Food', 20);";
const LOGIN_SETUP = "CREATE TABLE logins (user_id int, login_date date);\nINSERT INTO logins VALUES\n  (1, '2024-03-01'), (1, '2024-03-02'), (1, '2024-03-03'),\n  (1, '2024-03-07'), (1, '2024-03-08');";

/** Handwritten study version of the mind map content/mindmaps/interview-patterns.json (/mindmaps/interview-patterns). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "map:interview-patterns",
  sourceHash: "661c375501e3",
  title: "SQL Interview Patterns: the mind map, drawn out",
  summary: "The whole SQL Interview Patterns map on paper: ranking, duplicates, missing data, time series, reporting and hierarchies, each with the technique that solves it.",
  author: "E1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H2", notes: ["Content: passed. The technique row is captioned as \"not a branch of the printed map\" and its grouping is accurate. Both PGlite examples re-run and match (incl. date minus row_number, 2024 leap year). All node labels present.", "Nit: the Missing-data conceptmap hangs \"Customers w/o orders\" off Anti-join (\"instance of\"); true, and the mindmap block keeps the source hierarchy.", "Visual: passed. Playwright scan (e2e/dual-qa-h2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, heading order and console checks clean; the only hits are engine-wide (E1 .vn-ic contrast 4.41:1, edge-label overlaps), which are reported to the lead and do not fail notes. PDF check (dualQaPdfH2.test.ts) passed; screenshots sampled."] },
  sections: [
    {
      id: "overview",
      heading: "The map at a glance",
      kicker: "0",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Interview Patterns", md: "**Recognize the shape, reuse the solution.** The recurring SQL interview problems (duplicates, top-N, gaps, growth, anti-joins, pivots) and the technique behind each. ([query optimization note](/notes/query-optimization))" },
        {
          type: "mindmap",
          center: "Interview Patterns",
          branches: [
            { label: "Ranking problems", tone: "definition", children: ["Second highest", "Nth highest", "Top N per group", "Latest per group", "First & last event"] },
            { label: "Duplicates", tone: "warning", children: ["Find duplicates", "Remove duplicates"] },
            { label: "Missing data", tone: "warning", children: ["Anti-join", "Customers w/o orders", "Inactive customers", "Unmatched both sides"] },
            { label: "Time series", tone: "advanced", children: ["Running total", "Moving average", "Month-over-month", "Year-over-year", "Consecutive dates", "Gaps and islands"] },
            { label: "Reporting", tone: "result", children: ["Conditional counts", "Pivot report", "Above average"] },
            { label: "Hierarchies", tone: "definition", children: ["Self-join one level", "Recursive tree walk"] },
          ],
          caption: "Six problem families, 22 patterns. In an interview: name the family first, then the technique.",
        },
        {
          type: "comparison",
          title: "Problem shape → technique",
          columns: [{ title: "Signal in the question" }, { title: "Reach for" }],
          rows: [
            { label: "Ranking problems", cells: ["highest, top N, latest, first", "`DENSE_RANK` / `ROW_NUMBER` in a CTE, filter outside"] },
            { label: "Duplicates", cells: ["appears more than once", "`GROUP BY ... HAVING COUNT(*) > 1`, `ROW_NUMBER > 1`"] },
            { label: "Missing data", cells: ["never, without, no match", "`NOT EXISTS`, `LEFT JOIN ... IS NULL`, `FULL OUTER JOIN`"] },
            { label: "Time series", cells: ["running, moving, growth, streak", "window `SUM`/`AVG`, `LAG`, `ROW_NUMBER` tricks"] },
            { label: "Reporting", cells: ["counts per status, one column per year", "`FILTER`, conditional aggregation, scalar subquery"] },
            { label: "Hierarchies", cells: ["manager, reports to, tree", "self-join, `WITH RECURSIVE`"] },
          ],
        },
      ],
    },
    {
      id: "ranking-problems",
      heading: "Ranking problems",
      kicker: "1",
      tone: "definition",
      covers: ["Ranking problems"],
      blocks: [
        { type: "callout", tone: "definition", title: "Ranking problems", md: "**Order, then pick.** Rank inside a CTE, filter the rank outside (a window function cannot be filtered in `WHERE` at the same level). ([ranking within groups note](/notes/ranking-within-groups))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Top N per group: partition, rank, filter",
            desc: "Rows are split into partitions by group, ordered by the metric within each partition, given a rank, and the outer query keeps rank less than or equal to N.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "rows", label: "rows", shape: "db" },
              { id: "part", label: "PARTITION BY group", tone: "definition" },
              { id: "ord", label: "ORDER BY metric DESC" },
              { id: "rank", label: "DENSE_RANK() AS rnk", tone: "advanced" },
              { id: "filt", label: "WHERE rnk <= N", sub: "outside the CTE", tone: "result" },
            ],
            edges: [
              { from: "rows", to: "part" },
              { from: "part", to: "ord" },
              { from: "ord", to: "rank" },
              { from: "rank", to: "filt" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Second highest", md: "`DENSE_RANK() = 2`, or `MAX` below `MAX`: `MAX(x) WHERE x < (SELECT MAX(x) ...)`. [DENSE_RANK note](/notes/dense-rank) · [pattern](/patterns/second-highest) · [Q148](/questions/q148-rank-vs-dense-rank-product-prices)" },
            { term: "Nth highest", md: "`DENSE_RANK` **handles ties**: tied values share a rank and the next rank is not skipped. [DENSE_RANK note](/notes/dense-rank) · [pattern](/patterns/nth-highest) · [Q149](/questions/q149-top-3-products-by-revenue-per-category)" },
            { term: "Top N per group", md: "**Rank in partition, filter `<= N`.** [Note](/notes/ranking-within-groups) · [pattern](/patterns/top-n-per-group) · [Q149](/questions/q149-top-3-products-by-revenue-per-category), [Q14](/questions/q14-highest-revenue-product-per-category)" },
            { term: "Latest per group", md: "`ROW_NUMBER() = 1` ordered by date descending, or Postgres `DISTINCT ON (group)`. [ROW_NUMBER note](/notes/row-number) · [pattern](/patterns/latest-record-per-group) · [Q147](/questions/q147-latest-order-per-customer), [Q26](/questions/q26-customers-and-latest-order-date)" },
            { term: "First & last event", md: "`FIRST_VALUE` / `LAST_VALUE` (watch the frame for `LAST_VALUE`), or `MIN`/`MAX` when only the value is needed. [FIRST_VALUE note](/notes/first-value) · [pattern](/patterns/earliest-latest-transactions) · [Q156](/questions/q156-first-and-latest-product-per-customer)" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Top 2 per category with ties kept (DENSE_RANK)",
            lang: "sql",
            setup: RANK_SETUP,
            code: "WITH ranked AS (\n  SELECT product, category, revenue,\n         DENSE_RANK() OVER (PARTITION BY category ORDER BY revenue DESC) AS rnk\n  FROM products\n)\nSELECT category, product, revenue, rnk\nFROM ranked\nWHERE rnk <= 2\nORDER BY category, rnk, product;",
            run: "pglite",
            output: { kind: "table", columns: ["category", "product", "revenue", "rnk"], rows: [["Drinks", "Chai", "90", "1"], ["Drinks", "Chang", "90", "1"], ["Drinks", "Lager", "40", "2"], ["Food", "Tofu", "70", "1"], ["Food", "Pasta", "55", "2"]] },
            walkthrough: [
              { lines: [3, 3], md: "The rank restarts per category; Chai and Chang tie at 90 and both get 1." },
              { lines: [8, 8], md: "Filter outside the CTE. With `DENSE_RANK` the next value (Lager) is rank 2, not 3." },
            ],
          },
        },
      ],
    },
    {
      id: "duplicates",
      heading: "Duplicates",
      kicker: "2",
      tone: "warning",
      covers: ["Duplicates"],
      blocks: [
        { type: "callout", tone: "definition", title: "Duplicates", md: "**Find and remove.** Group to find them; number them to delete all but one. ([GROUP BY note](/notes/group-by))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Find, then remove: GROUP BY for finding, ROW_NUMBER for deleting",
            desc: "Finding: group by the key and keep groups with more than one row. Removing: number the rows inside each key with ROW_NUMBER, then delete rows with number greater than one, identified by ctid or id.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "t", label: "table with repeats", shape: "db" },
              { id: "find", label: "Find duplicates", sub: "GROUP BY key HAVING COUNT(*) > 1", tone: "warning" },
              { id: "num", label: "ROW_NUMBER per key", sub: "1, 2, 3 …", tone: "advanced" },
              { id: "del", label: "Remove duplicates", sub: "DELETE where rn > 1 (by ctid/id)", tone: "result" },
            ],
            edges: [
              { from: "t", to: "find", label: "which keys?" },
              { from: "t", to: "num", label: "which rows?" },
              { from: "num", to: "del" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Find duplicates", md: "`GROUP BY key HAVING COUNT(*) > 1`. [HAVING note](/notes/having) · [pattern](/patterns/find-duplicates) · [Q62](/questions/q62-employees-who-are-managers)" },
            { term: "Remove duplicates", tone: "warning", md: "`DELETE` where `ROW_NUMBER() > 1`, matching rows by `ctid` (physical row id) or a unique `id`. [ROW_NUMBER note](/notes/row-number) · [pattern](/patterns/remove-duplicates) · [Q187](/questions/q187-delete-small-order-lines-with-returning)" },
          ],
        },
      ],
    },
    {
      id: "missing-data",
      heading: "Missing data",
      kicker: "3",
      tone: "warning",
      covers: ["Missing data"],
      blocks: [
        { type: "callout", tone: "definition", title: "Missing data", md: "**Rows without a match** in another table. ([EXISTS / NOT EXISTS note](/notes/exists-not-exists))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Missing data: four shapes of no match",
            provenance: "conceptual",
            nodes: [
              { id: "m", label: "Missing data", sub: "rows without a match", tone: "warning", shape: "pill" },
              { id: "anti", label: "Anti-join", sub: "NOT EXISTS / LEFT JOIN IS NULL" },
              { id: "no", label: "Customers w/o orders", sub: "classic LEFT JOIN anti-join" },
              { id: "in", label: "Inactive customers", sub: "MAX(order_date) < cutoff, or none" },
              { id: "un", label: "Unmatched both sides", sub: "FULL OUTER JOIN, one side NULL", tone: "advanced" },
            ],
            edges: [
              { from: "m", to: "anti", kind: "relates" },
              { from: "anti", to: "no", label: "instance of", kind: "relates" },
              { from: "m", to: "in", kind: "relates" },
              { from: "m", to: "un", kind: "relates" },
            ],
          },
        },
        {
          type: "compare",
          left: { title: "NOT EXISTS", tone: "result", blocks: [{ type: "code", lang: "sql", code: "WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)" }] },
          right: { title: "LEFT JOIN ... IS NULL", tone: "result", blocks: [{ type: "code", lang: "sql", code: "LEFT JOIN orders o USING (customer_id) WHERE o.order_id IS NULL" }] },
          verdict: "Both are anti-joins: keep the left rows with **no** match. Test a NOT NULL column of the right side for IS NULL.",
        },
        {
          type: "glossary",
          items: [
            { term: "Anti-join", md: "`NOT EXISTS` or `LEFT JOIN ... IS NULL`. [Note](/notes/exists-not-exists) · [pattern](/patterns/anti-join) · [Q29](/questions/q29-products-never-ordered), [Q61](/questions/q61-employees-without-a-manager)" },
            { term: "Customers w/o orders", md: "The **classic LEFT JOIN anti-join**. [LEFT JOIN note](/notes/left-join) · [pattern](/patterns/customers-without-orders) · [Q28](/questions/q28-customers-with-no-orders)" },
            { term: "Inactive customers", md: "`MAX(order_date) < cutoff`, **or no orders at all** (keep those with a LEFT JOIN). [LEFT JOIN note](/notes/left-join) · [pattern](/patterns/inactive-customers) · [Q167](/questions/q167-customers-inactive-in-last-six-months)" },
            { term: "Unmatched both sides", tone: "advanced", md: "`FULL OUTER JOIN` where **one side is NULL**: orphans from either table. [FULL OUTER JOIN note](/notes/full-outer-join) · [pattern](/patterns/unmatched-records) · [Q51](/questions/q51-customers-and-orders-full-outer-join), [Q54](/questions/q54-suppliers-and-products-full-outer-join)" },
          ],
        },
      ],
    },
    {
      id: "time-series",
      heading: "Time series",
      kicker: "4",
      tone: "advanced",
      covers: ["Time series"],
      blocks: [
        { type: "callout", tone: "definition", title: "Time series", md: "**Compare rows over time** with window functions. ([LAG note](/notes/lag))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Time series: window frames vs LAG vs row-number tricks",
            provenance: "conceptual",
            nodes: [
              { id: "ts", label: "Time series", sub: "compare rows over time", tone: "advanced", shape: "pill" },
              { id: "fr", label: "window frames", sub: "SUM / AVG OVER", tone: "definition" },
              { id: "run", label: "Running total" },
              { id: "mov", label: "Moving average" },
              { id: "lag", label: "LAG", sub: "previous row", tone: "definition" },
              { id: "mom", label: "Month-over-month" },
              { id: "yoy", label: "Year-over-year" },
              { id: "isl", label: "Gaps and islands" },
              { id: "rn", label: "ROW_NUMBER trick", tone: "definition" },
              { id: "con", label: "Consecutive dates" },
            ],
            edges: [
              { from: "ts", to: "fr", kind: "relates" },
              { from: "ts", to: "lag", kind: "relates" },
              { from: "ts", to: "rn", kind: "relates" },
              { from: "fr", to: "run" },
              { from: "fr", to: "mov" },
              { from: "lag", to: "mom" },
              { from: "lag", to: "yoy" },
              { from: "lag", to: "isl" },
              { from: "rn", to: "con" },
            ],
            caption: "The middle row (window frames, LAG, ROW_NUMBER trick) groups the six patterns by technique; it is not a branch of the printed map.",
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Running total", md: "`SUM(x) OVER (ORDER BY month)`. [Running totals note](/notes/running-totals) · [pattern](/patterns/running-total) · [Q150](/questions/q150-running-total-of-monthly-revenue)" },
            { term: "Moving average", md: "`AVG(x) OVER (ORDER BY month ROWS 2 PRECEDING)`: current row plus the two before it. [Note](/notes/moving-averages) · [pattern](/patterns/moving-average) · [Q151](/questions/q151-three-month-moving-average-revenue)" },
            { term: "Month-over-month", md: "`(x - LAG(x)) / NULLIF(LAG(x), 0)`: `NULLIF` avoids divide by zero. [LAG note](/notes/lag) · [pattern](/patterns/month-over-month-growth) · [Q152](/questions/q152-month-over-month-revenue-change)" },
            { term: "Year-over-year", md: "`LAG` over **yearly totals** (aggregate first, then compare). [LAG note](/notes/lag) · [pattern](/patterns/year-over-year-growth) · [Q166](/questions/q166-year-over-year-revenue-growth)" },
            { term: "Consecutive dates", md: "`date - ROW_NUMBER` days is constant inside a run: use it as the **group key**. [ROW_NUMBER note](/notes/row-number) · [pattern](/patterns/consecutive-dates)" },
            { term: "Gaps and islands", md: "**Detect breaks with `LAG`** (gap = date minus previous date), then group the runs. [LAG note](/notes/lag) · [pattern](/patterns/gaps-and-islands) · [Q158](/questions/q158-average-gap-between-employee-orders)" },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["login_date", "row_number", "date − row_number"], rows: [["2024-03-01", 1, "2024-02-29"], ["2024-03-02", 2, "2024-02-29"], ["2024-03-03", 3, "2024-02-29"], ["2024-03-07", 4, "2024-03-03"], ["2024-03-08", 5, "2024-03-03"]] }],
          op: "GROUP BY date − ROW_NUMBER",
          opLang: "text",
          output: { type: "table", columns: ["run_start", "run_end", "days"], rows: [["2024-03-01", "2024-03-03", "3"], ["2024-03-07", "2024-03-08", "2"]] },
          caption: "Consecutive dates: the key stays constant inside a run and jumps at a gap. Output = the PGlite run below.",
        },
        {
          type: "example",
          example: {
            title: "Streaks of consecutive login days",
            lang: "sql",
            setup: LOGIN_SETUP,
            code: "WITH numbered AS (\n  SELECT user_id, login_date,\n         login_date - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY login_date)::int AS grp\n  FROM logins\n)\nSELECT user_id, MIN(login_date) AS run_start, MAX(login_date) AS run_end, COUNT(*) AS days\nFROM numbered\nGROUP BY user_id, grp\nORDER BY run_start;",
            run: "pglite",
            output: { kind: "table", columns: ["user_id", "run_start", "run_end", "days"], rows: [["1", "2024-03-01", "2024-03-03", "3"], ["1", "2024-03-07", "2024-03-08", "2"]] },
            walkthrough: [
              { lines: [3, 3], md: "`date - integer` subtracts days: the result is the same date for every day of one streak." },
              { lines: [6, 8], md: "Group by that key: each group is one island; MIN/MAX give its start and end." },
            ],
          },
        },
      ],
    },
    {
      id: "reporting",
      heading: "Reporting",
      kicker: "5",
      tone: "result",
      covers: ["Reporting"],
      blocks: [
        { type: "callout", tone: "definition", title: "Reporting", md: "**Reshape and summarize**: counts per condition, one column per value, comparisons to an average. ([conditional aggregation note](/notes/conditional-aggregation))" },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["category", "year", "revenue"], rows: [["Tea", 2023, 10], ["Tea", 2024, 15], ["Cake", 2024, 7]] }],
          op: "SUM(revenue) FILTER (WHERE year = 2023) AS y2023, ... GROUP BY category",
          opLang: "sql",
          output: { type: "table", columns: ["category", "y2023", "y2024"], rows: [["Tea", 10, 15], ["Cake", null, 7]] },
          caption: "**Pivot report**: one aggregate per column value. Illustrative values (not executed).",
        },
        {
          type: "glossary",
          items: [
            { term: "Conditional counts", md: "`COUNT(*) FILTER (WHERE ...)`, one per status. [FILTER clause note](/notes/filter-clause) · [pattern](/patterns/conditional-aggregation) · [Q179](/questions/q179-employee-shipping-status-counts), [Q92](/questions/q92-countries-with-more-customers-than-employees-and-suppliers)" },
            { term: "Pivot report", md: "**One aggregate per column value.** [Note](/notes/conditional-aggregation) · [pattern](/patterns/pivot-report) · [Q180](/questions/q180-pivot-category-revenue-by-year)" },
            { term: "Above average", md: "Compare to a **scalar** average (whole table) or a **peer** average (same category, correlated subquery or window `AVG`). [Scalar subqueries note](/notes/scalar-subqueries) · [Q6](/questions/q06-customers-above-average-revenue), [Q13](/questions/q13-products-sold-above-category-average-quantity)" },
          ],
        },
      ],
    },
    {
      id: "hierarchies",
      heading: "Hierarchies",
      kicker: "6",
      tone: "definition",
      covers: ["Hierarchies"],
      blocks: [
        { type: "callout", tone: "definition", title: "Hierarchies", md: "**Self-referencing tables**: a row points to another row of the same table (`employees.reports_to`). ([self join note](/notes/self-join))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One level with a self-join, any depth with WITH RECURSIVE",
            desc: "A self-join joins employees to employees once, giving each employee their manager's name. WITH RECURSIVE starts from the anchor (the top manager) and repeatedly joins the next level until no rows are added.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "anchor", label: "anchor: top manager", sub: "reports_to IS NULL", tone: "definition" },
              { id: "l1", label: "level 1 reports", sub: "join on reports_to" },
              { id: "l2", label: "level 2 reports", sub: "join again" },
              { id: "stop", label: "no new rows → stop", shape: "pill", tone: "result" },
            ],
            edges: [
              { from: "anchor", to: "l1", label: "Self-join one level" },
              { from: "l1", to: "l2", label: "recursive step" },
              { from: "l2", to: "stop" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Self-join one level", md: "Join the table to itself once: **employee with manager name**. [Note](/notes/self-join) · [pattern](/patterns/self-referencing) · [Q61](/questions/q61-employees-without-a-manager), [Q63](/questions/q63-employees-reporting-to-the-same-manager)" },
            { term: "Recursive tree walk", tone: "advanced", md: "`WITH RECURSIVE` walks the tree to **any depth**: anchor query `UNION ALL` recursive step. [Recursive CTE note](/notes/recursive-cte) · [pattern](/patterns/hierarchical-queries)" },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Recognize the shape, reuse the solution: name the family, then the technique.",
    "Ranking: rank in a CTE (`DENSE_RANK` keeps ties, `ROW_NUMBER` picks one), filter outside.",
    "Duplicates: find with `GROUP BY ... HAVING COUNT(*) > 1`, delete where `ROW_NUMBER > 1`.",
    "Missing data: `NOT EXISTS` or `LEFT JOIN ... IS NULL`; both sides: `FULL OUTER JOIN`.",
    "Time series: window `SUM`/`AVG` for running and moving, `LAG` for growth and gaps, `date - ROW_NUMBER` for streaks.",
    "Reporting: `FILTER` per status or per pivot column; compare to scalar or peer averages.",
    "Hierarchies: self-join for one level, `WITH RECURSIVE` for any depth.",
  ],
});
