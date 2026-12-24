import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d053.md (Daily day 53). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d053",
  sourceHash: "8826d3508e60",
  title: "Day 53: NTILE, FIRST_VALUE and percentiles",
  summary: "Distribution analysis goes beyond the average: NTILE deals ordered rows into buckets of equal row counts, FIRST_VALUE and LAST_VALUE read the edges of a window frame (LAST_VALUE needs an explicit full frame), and the ordered-set aggregates percentile_cont and percentile_disc give the median and other exact cut points.",
  author: "TC07",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX3", notes: ["lead: fixed distribution comparison cell (75th percentile 33.25, PGlite) per HTC07 [minor].", "HX3 re-check (dl-fix-5): diff vs pre-fix copy = the comparison cell (33.2 to 33.25) and this review block only; re-ran in PGlite on public/data/northwind.sql: percentile_cont(0.75) and percentile_disc(0.75) over products.unit_price both return 33.25; handwritten gate day:d053 11 passed, static and PDF JSON clean.", "Content: changes-requested (1 [minor]). Read side by side with d053.md in full. All printed fences (sql-syntax, sql run, output) found verbatim in the note (d054 Example 5 and d055 Example 2 outputs as dataframes with identical values); every ##/### heading in covers; nothing omitted. The note's own pglite examples pass the gate (94 tests for d050-d057). Revision solutions (run \"none\") re-run by HTC07 in a fresh PGlite 0.5.10 (PostgreSQL 18.6) on public/data/northwind.sql: pasted/summarised output matches. Verified: `function percentile_cont(numeric) does not exist` and `percentile value 50 is not between 0 and 1` exact; category 2 raw median 21.200000000000003 (double precision); percentile_disc returns numeric; revision results (Brazil 9/138.58/131.73 ... USA 13/94.28/94.48; quartiles 25 x 4) identical.", "[minor] combining-misconception-why / comparison \"Two ways to read a distribution\", row \"says\", cell 2 | wrong: \"\\\"the 75th percentile value is 33.2\\\"\" | right: \"\\\"the 75th percentile value is 33.25\\\"\". Why: on the course Northwind, percentile_cont(0.75) WITHIN GROUP (ORDER BY unit_price) and percentile_disc(0.75) both return 33.25 (PGlite run by HTC07; it is the top of Example 1's quartile 3). The lesson's \"33.2\" is a source slip copied without correction (for SOURCE_ISSUES, round DL).", "Visual (text evidence only): static check 0 broken, 0 label lines over 24, 0 crowded diagrams; PDF 12 pages, no missing heading or code line, no out-of-page text, overlaps or blank pages. Walkthrough ranges and annotation lines checked by script and by hand: no overlap, no blank start or end, the last statement is covered. Diagram edge directions, labels, tones and table/dataframe headers checked against the code and outputs.", "Limitation: the lead's DOM scan JSON (qa/tn/daily-common-07-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast and console errors at 390/1280 px are unverified; whether the LAST_VALUE diagram's two group frames render is also unverified. No screenshot taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Split ordered rows into equal-sized groups with `NTILE` and read the result as quartiles or deciles.",
          "Fetch the first or last value of a window with `FIRST_VALUE` and `LAST_VALUE`, and avoid the default-frame trap of `LAST_VALUE`.",
          "Compute medians and other percentiles with `percentile_cont` and `percentile_disc`.",
          "Describe how a distribution is spread with buckets, medians and percentiles instead of only an average.",
        ] },
      ],
    },
    {
      id: "averages-not-enough",
      heading: "Why averages are not enough",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Why averages are not enough"],
      blocks: [
        { type: "callout", tone: "definition", title: "Median and distribution", md: "The **median** is the middle value when the data is sorted; extremes do not move it. **Distribution analysis** describes how values spread: where the middle is, how far the top is from the bottom, which values are in the top quarter." },
        { type: "prose", md: "The 77 Northwind prices run from 2.50 to 263.50; a few very expensive products pull the **average** up." },
        { type: "mindmap", center: "Distribution tools", branches: [
          { label: "NTILE", tone: "definition", children: ["cut ordered rows into buckets"] },
          { label: "FIRST_VALUE / LAST_VALUE", tone: "advanced", children: ["compare each row with the edges of its group"] },
          { label: "percentile_cont / _disc", tone: "result", children: ["read exact cut points"] },
        ], caption: "The three tools of the day." },
      ],
    },
    {
      id: "ntile",
      heading: "NTILE: equal-sized buckets",
      kicker: "3",
      layout: "wide",
      covers: ["NTILE: equal-sized buckets"],
      blocks: [
        { type: "prose", md: "`NTILE(n) OVER (ORDER BY x)` sorts the rows and deals them into `n` buckets numbered 1 to `n`, each with (almost) the same **number of rows**. `NTILE(4)`: quartiles, bucket 1 the lowest quarter. `NTILE(10)`: deciles. Uneven counts: the **first** buckets get one extra row, so 77 rows in 4 buckets are 20, 19, 19, 19. `PARTITION BY` makes buckets separately per group." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["id", "x"], rows: [[1, 10], [2, 20], [3, 30], [4, 30], [5, 40], [6, 50], [7, 60]] }],
          op: "NTILE(3) OVER (ORDER BY x, id)",
          opLang: "sql",
          output: { type: "table", columns: ["id", "x", "bucket"], rows: [[1, 10, 1], [2, 20, 1], [3, 30, 1], [4, 30, 2], [5, 40, 2], [6, 50, 3], [7, 60, 3]], highlightRows: [2, 3], tone: "warning" },
          caption: "Output of the example below. 7 rows in 3 buckets: 3, 2, 2. The two 30s land in **different** buckets: `NTILE` only looks at row positions.",
        },
        {
          type: "example",
          example: {
            title: "Seven rows, three buckets, a split tie",
            lang: "sql",
            setup: "CREATE TABLE v (id INTEGER PRIMARY KEY, x INTEGER);\nINSERT INTO v VALUES (1, 10), (2, 20), (3, 30), (4, 30), (5, 40), (6, 50), (7, 60);",
            code: "SELECT id, x, NTILE(3) OVER (ORDER BY x, id) AS bucket\nFROM v\nORDER BY x, id;",
            run: "pglite",
            output: { kind: "table", columns: ["id", "x", "bucket"], rows: [["1", "10", "1"], ["2", "20", "1"], ["3", "30", "1"], ["4", "30", "2"], ["5", "40", "2"], ["6", "50", "3"], ["7", "60", "3"]] },
            walkthrough: [
              { lines: [1, 3], md: "`id` is the unique tie-breaker, so the split of the tied 30s is the same on every run." },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "Two points that matter", md: "Buckets hold equal numbers of **rows**, not equal ranges of **values**: bucket 4's range can be enormous. Tied values can be split across buckets; add a unique tie-breaker so the split is repeatable." },
      ],
    },
    {
      id: "first-last-value",
      heading: "FIRST_VALUE and LAST_VALUE",
      kicker: "4",
      layout: "wide",
      covers: ["FIRST_VALUE and LAST_VALUE"],
      blocks: [
        { type: "prose", md: "`FIRST_VALUE(x)` returns `x` from the **first row of the window frame**, `LAST_VALUE(x)` from the last. Typical use: next to every product, the cheapest product of its category, so the difference can be computed. They read from the **frame** (day 52), so the frame matters." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Why LAST_VALUE repeats the row",
            desc: "With ORDER BY and no frame clause, the default frame runs from the first row of the partition to the current row. FIRST_VALUE reads the frame's first row, which is always the partition's first row, so it works. LAST_VALUE reads the frame's last row, which is the current row or its last peer, so it repeats the row's own value. With ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING, the frame is the whole partition and LAST_VALUE returns the partition's last row.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "def", label: "default frame", tone: "warning", style: "dashed" },
              { id: "full", label: "full frame", tone: "result" },
            ],
            nodes: [
              { id: "d1", label: "partition start", group: "def" },
              { id: "d2", label: "current row", sub: "frame ends here", group: "def", tone: "warning" },
              { id: "f1", label: "partition start", group: "full" },
              { id: "f2", label: "partition end", sub: "frame ends here", group: "full", tone: "result" },
            ],
            edges: [
              { from: "d1", to: "d2", label: "LAST_VALUE = own" },
              { from: "f1", to: "f2", label: "LAST_VALUE = last" },
            ],
            caption: "Fix: `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`. `FIRST_VALUE` is safe: the default frame always starts at the first row. `NTH_VALUE(x, n)` follows the same frame rule.",
          },
        },
      ],
    },
    {
      id: "percentiles",
      heading: "Percentiles: ordered-set aggregates",
      kicker: "5",
      layout: "wide",
      covers: ["Percentiles: ordered-set aggregates"],
      blocks: [
        { type: "callout", tone: "definition", title: "Percentile", md: "The k-th percentile is the value below which k percent of the data lie. The median is the 50th. PostgreSQL computes it with an **ordered-set aggregate**: the fraction in the first parentheses, the sort after `WITHIN GROUP`." },
        { type: "code", lang: "sql", code: "percentile_cont(0.5) WITHIN GROUP (ORDER BY unit_price)", caption: "0.5 for the median, 0.9 for the 90th percentile." },
        { type: "comparison", title: "Continuous or discrete", columns: [{ title: "percentile_cont", tone: "definition" }, { title: "percentile_disc", tone: "advanced" }], rows: [
          { label: "between two rows", cells: ["interpolates: the median of an even count is the mean of the two middle values", "returns an **actual** value: the first whose position reaches the fraction"] },
          { label: "result type", cells: ["`double precision` (float noise possible)", "the type of the sorted value"] },
          { label: "both", cells: ["aggregates: one row per `GROUP BY` group; ignore NULLs", "aggregates: one row per `GROUP BY` group; ignore NULLs"] },
        ] },
        {
          type: "example",
          example: {
            title: "Even count: cont interpolates, disc picks a value",
            lang: "sql",
            setup: "CREATE TABLE v (x INTEGER);\nINSERT INTO v VALUES (10), (20), (30), (40);",
            code: "SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY x) AS median_cont,\n       percentile_disc(0.5) WITHIN GROUP (ORDER BY x) AS median_disc\nFROM v;",
            run: "pglite",
            output: { kind: "table", columns: ["median_cont", "median_disc"], rows: [["25", "20"]] },
            walkthrough: [
              { lines: [1, 1], md: "Halfway between 20 and 30: 25, a value not in the data." },
              { lines: [2, 3], md: "The first value whose position reaches 0.5: 20." },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "Float noise", md: "`percentile_cont` returns `double precision`, so values such as `21.200000000000003` appear (category 2's raw median, checked in PGlite). On a `numeric` column too, the continuous version returns `double precision`. For display: `ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY x)::numeric, 2)`." },
      ],
    },
    {
      id: "combining-misconception-why",
      heading: "Combining the tools, misconceptions, why it matters",
      kicker: "6",
      covers: ["Combining the tools", "Common misconception", "Why it matters"],
      blocks: [
        { type: "comparison", title: "Two ways to read a distribution", columns: [{ title: "NTILE" }, { title: "Percentile function" }], rows: [
          { label: "says", cells: ["\"this row is in the top quarter by position\"", "\"the 75th percentile value is 33.25\""] },
          { label: "gives", cells: ["a label on every row", "a cut point (threshold)"] },
          { label: "use for", cells: ["customer segmentation: every customer needs a label", "\"the 90th percentile order value\""] },
        ] },
        {
          type: "compare",
          left: { title: "Misconceptions", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "`NTILE(4)` makes four equal value **ranges** (0 to 66, 66 to 132): it makes four equal **row counts**.",
            "`LAST_VALUE` returns the group's last value: not with the default frame.",
            "Mean and median are interchangeable: a big difference means a **skewed** distribution.",
          ] }] },
          right: { title: "Why it matters", tone: "result", blocks: [{ type: "prose", md: "Value tiers of customers, the top decile of slow deliveries, a median instead of a misleading mean, and every row against the best or worst of its group are standard analyst tasks built on exactly these functions." }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "7",
      layout: "wide",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "sql", code: "NTILE(n) OVER ([PARTITION BY g] ORDER BY x)\nFIRST_VALUE(x) OVER (PARTITION BY g ORDER BY y [frame])\nLAST_VALUE(x)  OVER (PARTITION BY g ORDER BY y ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING)\npercentile_cont(fraction) WITHIN GROUP (ORDER BY x)\npercentile_disc(fraction) WITHIN GROUP (ORDER BY x)", annotations: [
          { line: 3, note: "full frame for LAST_VALUE" },
          { line: 4, note: "aggregate, not a window function" },
        ] },
        { type: "comparison", title: "What each returns", columns: [{ title: "Returns" }], rows: [
          { label: "`NTILE(n)`", cells: ["bucket number 1 to `n`; sizes differ by at most one row"] },
          { label: "`FIRST_VALUE(x)`", cells: ["`x` of the first row in the frame"] },
          { label: "`LAST_VALUE(x)`", cells: ["`x` of the last row in the frame (default frame ends at the current row)"] },
          { label: "`percentile_cont(f)`", cells: ["interpolated value at fraction `f` (0 to 1); double precision"] },
          { label: "`percentile_disc(f)`", cells: ["an actual value from the data at fraction `f`"] },
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: quartiles, uneven bucket sizes",
      kicker: "8",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: quartiles with NTILE", "Example 2: uneven bucket sizes"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT quartile, COUNT(*) AS products, MIN(unit_price) AS lowest, MAX(unit_price) AS highest\nFROM (\n  SELECT unit_price,\n         NTILE(4) OVER (ORDER BY unit_price, product_id) AS quartile\n  FROM products\n) AS t\nGROUP BY quartile\nORDER BY quartile;", caption: "Example 1: label, then summarise each bucket.", annotations: [
          { line: 4, note: "quartile by price position" },
          { line: 7, note: "one row per bucket" },
        ] },
        { type: "code", lang: "text", code: "quartile | products | lowest | highest\n1 | 20 | 2.50 | 13.25\n2 | 19 | 14.00 | 19.50\n3 | 19 | 20.00 | 33.25\n4 | 19 | 34.00 | 263.50", caption: "Output shown in the lesson (re-run on PGlite with the course's Northwind: identical). Equal counts; bucket 4 spans 34.00 to 263.50." },
        { type: "code", lang: "sql", code: "SELECT tile, COUNT(*) AS products\nFROM (\n  SELECT NTILE(5) OVER (ORDER BY product_id) AS tile\n  FROM products\n  WHERE category_id = 1\n) AS t\nGROUP BY tile\nORDER BY tile;", caption: "Example 2: 12 products in 5 buckets." },
        { type: "code", lang: "text", code: "tile | products\n1 | 3\n2 | 3\n3 | 2\n4 | 2\n5 | 2", caption: "Output shown in the lesson (re-run: identical). 12 = 3 + 3 + 2 + 2 + 2: extras go to the first buckets." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: the cheapest in each category, the LAST_VALUE trap",
      kicker: "9",
      layout: "two-col",
      covers: ["Example 3: compare every row with the cheapest in its category", "Example 4: the LAST_VALUE default-frame trap"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT category_id, product_name, unit_price,\n       FIRST_VALUE(product_name) OVER w AS cheapest_product,\n       unit_price - FIRST_VALUE(unit_price) OVER w AS above_cheapest\nFROM products\nWHERE category_id IN (1, 2)\nWINDOW w AS (PARTITION BY category_id ORDER BY unit_price, product_id)\nORDER BY category_id, unit_price, product_id\nLIMIT 5;", caption: "Example 3: no frame clause needed for `FIRST_VALUE`.", annotations: [
          { line: 2, note: "cheapest name" },
          { line: 3, note: "distance from it" },
        ] },
        { type: "code", lang: "text", code: "category_id | product_name | unit_price | cheapest_product | above_cheapest\n1 | Guaraná Fantástica | 4.50 | Guaraná Fantástica | 0.00\n1 | Rhönbräu Klosterbier | 7.75 | Guaraná Fantástica | 3.25\n1 | Sasquatch Ale | 14.00 | Guaraná Fantástica | 9.50\n1 | Laughing Lumberjack Lager | 14.00 | Guaraná Fantástica | 9.50\n1 | Outback Lager | 15.00 | Guaraná Fantástica | 10.50", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "sql", code: "SELECT product_id, unit_price,\n       LAST_VALUE(unit_price) OVER (PARTITION BY category_id ORDER BY unit_price, product_id) AS lv_default,\n       LAST_VALUE(unit_price) OVER (PARTITION BY category_id ORDER BY unit_price, product_id\n                                    ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS lv_full\nFROM products\nWHERE category_id = 8\nORDER BY unit_price, product_id\nLIMIT 5;", caption: "Example 4: category 8's dearest product is 62.50.", annotations: [
          { line: 2, note: "default frame: trap" },
          { line: 4, note: "full frame: fix" },
        ] },
        { type: "code", lang: "text", code: "product_id | unit_price | lv_default | lv_full\n13 | 6.00 | 6.00 | 62.50\n45 | 9.50 | 9.50 | 62.50\n41 | 9.65 | 9.65 | 62.50\n46 | 12.00 | 12.00 | 62.50\n58 | 13.25 | 13.25 | 62.50", caption: "Output shown in the lesson (re-run: identical). `lv_default` repeats each row's own price." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: median against mean, customer value tiers",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 5: median, percentile and mean", "Example 6: customer value tiers"],
      blocks: [
        { type: "code", lang: "sql", code: "SELECT category_id,\n       ROUND(AVG(unit_price), 2) AS mean_price,\n       ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY unit_price)::numeric, 2) AS median_cont,\n       percentile_disc(0.5) WITHIN GROUP (ORDER BY unit_price) AS median_disc,\n       ROUND(percentile_cont(0.9) WITHIN GROUP (ORDER BY unit_price)::numeric, 2) AS p90\nFROM products\nWHERE category_id IN (1, 2, 3, 4)\nGROUP BY category_id\nORDER BY category_id;", caption: "Example 5: the casts and `ROUND` hide float noise.", annotations: [
          { line: 3, note: "median, interpolated" },
          { line: 4, note: "a real price" },
          { line: 5, note: "90th percentile" },
        ] },
        { type: "code", lang: "text", code: "category_id | mean_price | median_cont | median_disc | p90\n1 | 37.98 | 18.00 | 18.00 | 43.30\n2 | 23.06 | 21.20 | 21.05 | 38.85\n3 | 25.16 | 16.25 | 16.25 | 48.22\n4 | 28.73 | 33.00 | 32.00 | 39.70", caption: "Output shown in the lesson (re-run: identical). Category 3: mean 25.16 against median 16.25, a sign of skew." },
        { type: "code", lang: "sql", code: "WITH revenue AS (\n  SELECT o.customer_id,\n         SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue\n  FROM orders AS o\n  JOIN order_details AS od ON od.order_id = o.order_id\n  GROUP BY o.customer_id\n), tiers AS (\n  SELECT customer_id, revenue,\n         NTILE(4) OVER (ORDER BY revenue DESC, customer_id) AS tier\n  FROM revenue\n)\nSELECT tier, COUNT(*) AS customers,\n       ROUND(SUM(revenue)::numeric, 2) AS tier_revenue,\n       ROUND((100 * SUM(revenue) / SUM(SUM(revenue)) OVER ())::numeric, 1) AS pct_of_revenue\nFROM tiers\nGROUP BY tier\nORDER BY tier;", caption: "Example 6: tier 1 is the highest because the sort is descending. Customers without orders are not in it: it starts from `orders`.", annotations: [
          { line: 9, note: "label every customer" },
          { line: 14, note: "share of all revenue" },
        ] },
        { type: "code", lang: "text", code: "tier | customers | tier_revenue | pct_of_revenue\n1 | 23 | 83493.11 | 60.4\n2 | 22 | 32087.65 | 23.2\n3 | 22 | 17803.28 | 12.9\n4 | 22 | 4935.75 | 3.6", caption: "Output shown in the lesson (re-run: identical). A quarter of the customers bring 60.4 percent of revenue." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "11",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Distribution tools at work", columns: [{ title: "Tool" }, { title: "Use" }], rows: [
          { label: "Customer segmentation", cells: ["`NTILE`, Example 6", "\"top 25 percent\" campaigns; shows how concentrated revenue is"] },
          { label: "Robust statistics", cells: ["median, p90, Example 5", "skewed delivery and response times; service-level targets are often percentiles"] },
          { label: "Benchmarking in groups", cells: ["`FIRST_VALUE`, Example 3", "price against the cheapest, salary against the department minimum, sales against a launch's first month"] },
          { label: "Outlier screening", cells: ["90th / 99th percentile, `NTILE(10)` or `NTILE(100)`", "rows above the cut are review candidates; a bucket label dashboards can filter on"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "12",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "`LAST_VALUE` with the default frame: each row's own value.",
            "`percentile_cont(0.5) OVER (...)`: not accepted (PGlite: `function percentile_cont(numeric) does not exist`).",
            "`percentile_cont(50)`: `percentile value 50 is not between 0 and 1`.",
            "Expecting equal value ranges, or ties kept together.",
            "No tie-breaker in the `NTILE` order.",
            "Raw output such as `21.200000000000003`.",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`.",
            "`WITHIN GROUP (ORDER BY ...)`.",
            "A fraction between 0 and 1: `0.5`.",
            "Equal row counts; read the ranges.",
            "`ORDER BY x, id`.",
            "`::numeric` and `ROUND`.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Quartiles", md: "`NTILE(4) OVER (ORDER BY x, id)`" },
          { term: "Median", md: "`percentile_cont(0.5) WITHIN GROUP (ORDER BY x)`" },
          { term: "Last row of the group", md: "full frame required" },
          { term: "Window or aggregate", md: "percentiles are aggregates (`GROUP BY`); `NTILE`, `FIRST_VALUE`, `LAST_VALUE` are window functions" },
        ] },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 54 preview",
      kicker: "13",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Query 1", md: "Per `ship_country` for Germany, France, Brazil and USA: `orders_count`, `mean_freight`, `median_freight` (2 decimals), ordered by `ship_country`." },
          { title: "Query 2", md: "Label every order with its freight quartile (`NTILE(4)`) and count orders per quartile." },
          { title: "Check", md: "Quartile counts add up to 100 and differ by at most one row." },
        ] },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "-- (1) mean and median freight per country\nSELECT ship_country, COUNT(*) AS orders_count,\n       ROUND(AVG(freight), 2) AS mean_freight,\n       ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY freight)::numeric, 2) AS median_freight\nFROM orders\nWHERE ship_country IN ('Germany', 'France', 'Brazil', 'USA')\nGROUP BY ship_country\nORDER BY ship_country;\n\n-- (2) freight quartiles\nSELECT quartile, COUNT(*) AS orders_count\nFROM (\n  SELECT NTILE(4) OVER (ORDER BY freight, order_id) AS quartile\n  FROM orders\n) AS t\nGROUP BY quartile\nORDER BY quartile;",
            run: "none",
            output: { kind: "text", text: "query 1:\nBrazil | 9 | 138.58 | 131.73\nFrance | 13 | 110.53 | 108.18\nGermany | 13 | 111.92 | 123.78\nUSA | 13 | 94.28 | 94.48\nquery 2: 25, 25, 25, 25 (sum 100)" },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Pasted from a PGlite run against the course's Northwind copy.",
            walkthrough: [
              { lines: [2, 8], md: "Percentiles are aggregates: one row per country with `GROUP BY`." },
              { lines: [11, 17], md: "`NTILE` is a window function: label in the subquery, count outside. 100 orders divide evenly by 4." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 54 (recursive CTEs)", md: "Run `SELECT employee_id, last_name, reports_to FROM employees ORDER BY employee_id;` and draw by hand who reports to whom." },
      ],
    },
  ],
  takeaways: [
    "`NTILE(n)`: `n` buckets of equal row counts (sizes differ by at most one), not equal value ranges.",
    "`FIRST_VALUE` reads the frame's first row; `LAST_VALUE` needs an explicit full frame for the partition's last row.",
    "`percentile_cont(f) WITHIN GROUP (ORDER BY x)` interpolates; `percentile_disc` returns an existing value; `f = 0.5` is the median.",
    "Percentile functions are aggregates; `NTILE`, `FIRST_VALUE` and `LAST_VALUE` are window functions.",
    "Mean far from median means a skewed distribution.",
  ],
});
