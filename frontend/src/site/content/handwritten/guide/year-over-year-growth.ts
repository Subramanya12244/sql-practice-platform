import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/concepts/year-over-year-growth.md (/concepts/year-over-year-growth). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:year-over-year-growth",
  sourceHash: "f4af038c9d74",
  title: "Year-over-year growth with LAG",
  summary: "Year-over-year growth is (this_year - last_year) / last_year: aggregate to one row per year, bring the previous year onto the row with LAG, and divide safely with NULLIF; for two fixed years, conditional aggregation with FILTER is a compact alternative.",
  author: "C3r",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP2", notes: ["Re-check HP2: passed. Walkthrough refs now [3,3] (int_growth) and [4,5] (ROUND(100.0 * ... NULLIF)), confirmed against the code lines; mobile re-scan of the rebuilt dist-site-p2 clean.", "lead: fixed walkthrough refs [4,4]->[3,3] and [5,6]->[4,5] per HP2", "Content: changes-requested [minor]. Both source SQL blocks verbatim with correct annotations; all mistakes, approaches and interview answers covered. Every printed and added Northwind value re-run in PGlite against the whole of public/data/northwind.sql (H2 pattern 1 checked). Yearly table, the 8-category FILTER result (incl. the omitted Grains/Cereals 23.3, Produce -13.6, Seafood -22.2) and the per-year date ranges in the margin all verified.", "mistakes / example 'Integer division and a zero base year' walkthrough | lines [4,4] says integer arithmetic truncates to 0, but line 4 is the `ROUND(100.0 * ...` line | lines [3,3] (the `int_growth` expression) [minor]", "mistakes / example 'Integer division and a zero base year' walkthrough | lines [5,6] describes the `100.0` numeric version, but line 6 is `FROM yearly_orders` | lines [4,5] [minor]", "Visual: passed. Playwright scan (e2e/dual-qa-p2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, overlap, heading order, axe contrast and console checks clean (qa/p2-visual-*.json). PDF check (dualQaPdfP2.test.ts) passed: every heading present, no out-of-page text, overlaps or blank pages. Screenshots sampled; the only hit is engine defect 7 (mid-token word splits in phone table headers and sequence lanes), which does not fail a note."] },
  sections: [
    {
      id: "big-idea",
      heading: "This year vs the same metric last year",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "YoY growth", md: "`(this_year - last_year) / last_year`, usually × 100 for a percentage. In SQL: **aggregate by year**, then use **`LAG`** to fetch the prior year's value onto the same row." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["yr", "revenue"], rows: [["1996", "52325.26"], ["1997", "40058.78"], ["1998", "45935.76"]], caption: "yearly (one row per year)" }],
          op: "LAG(revenue) OVER (ORDER BY yr)",
          opLang: "sql",
          output: { type: "table", columns: ["yr", "revenue", "prev_revenue", "yoy_pct"], rows: [["1996", "52325.26", null, null], ["1997", "40058.78", "52325.26", "-23.4"], ["1998", "45935.76", "40058.78", "14.7"]], highlightCols: [2], tone: "result" },
          caption: "Each row reaches one row back for last year's value. Values as printed in the guide (re-run on the site's Northwind data in PGlite: identical).",
        },
        { type: "margin", tone: "warning", md: "1996 has no previous year: growth is **NULL**, not 0 or 100%." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "2",
      layout: "wide",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "WITH yearly AS (\n    SELECT EXTRACT(YEAR FROM date_col)::int AS yr,\n           SUM(metric) AS total\n    FROM some_table\n    GROUP BY 1\n)\nSELECT yr,\n       total,\n       LAG(total) OVER (ORDER BY yr) AS prev_total,\n       100 * (total - LAG(total) OVER (ORDER BY yr))\n           / NULLIF(LAG(total) OVER (ORDER BY yr), 0) AS yoy_pct\nFROM yearly;",
          annotations: [
            { line: 2, note: "Yearly grain: one row per year." },
            { line: 9, note: "Previous row's total, in year order." },
            { line: 10, note: "Multiply by 100 **before** dividing." },
            { line: 11, note: "`NULLIF(..., 0)`: a zero denominator becomes NULL, not an error." },
          ],
        },
      ],
    },
    {
      id: "example",
      heading: "Worked example: Northwind revenue by year",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** what was total revenue each year, and how much did it grow versus the previous year?" },
        {
          type: "code", lang: "sql",
          code: "WITH yearly AS (\n    SELECT EXTRACT(YEAR FROM o.order_date)::int AS yr,\n           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue\n    FROM orders o\n    JOIN order_details od ON od.order_id = o.order_id\n    GROUP BY 1\n)\nSELECT yr,\n       ROUND(revenue::numeric, 2) AS revenue,\n       ROUND(LAG(revenue) OVER (ORDER BY yr)::numeric, 2) AS prev_revenue,\n       ROUND((100 * (revenue - LAG(revenue) OVER (ORDER BY yr))\n              / NULLIF(LAG(revenue) OVER (ORDER BY yr), 0))::numeric, 1) AS yoy_pct\nFROM yearly\nORDER BY yr;",
          annotations: [
            { line: 6, note: "**1** aggregate to the yearly grain." },
            { line: 10, note: "**2** bring last year onto this row." },
            { line: 12, note: "**3** percentage with a safe denominator." },
            { line: 9, note: "**4** round only the final output." },
          ],
        },
        { type: "table", columns: ["yr", "revenue", "prev_revenue", "yoy_pct"], rows: [[1996, "52325.26", null, null], [1997, "40058.78", "52325.26", "-23.4"], [1998, "45935.76", "40058.78", "14.7"]], caption: "Result as printed in the guide (re-running it on the site's Northwind data in PGlite gave the same three rows).", tone: "result" },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: four steps, or FILTER for two years",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "YoY in four steps",
            desc: "Aggregate order lines to one row per year. LAG over year order brings the previous year's value onto the same row. Compute 100 times the difference divided by NULLIF of the previous value. Round only at the end.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "agg", label: "1 aggregate per year", sub: "EXTRACT / DATE_TRUNC", tone: "definition" },
              { id: "lag", label: "2 LAG(revenue)", sub: "OVER (ORDER BY yr)", tone: "advanced" },
              { id: "pct", label: "3 100 × Δ / NULLIF(prev, 0)", sub: "×100 before ÷" },
              { id: "rnd", label: "4 ROUND last", tone: "result", shape: "pill" },
            ],
            edges: [
              { id: "e1", from: "agg", to: "lag" },
              { id: "e2", from: "lag", to: "pct" },
              { id: "e3", from: "pct", to: "rnd" },
            ],
            steps: [
              { label: "One row per year", show: ["agg"] },
              { label: "Last year onto this row", show: ["lag", "e1"] },
              { label: "Safe percentage", show: ["pct", "e2"] },
              { label: "Round the output only", show: ["rnd", "e3"] },
            ],
          },
        },
        {
          type: "steps",
          items: [
            { title: "Aggregate to the yearly grain", md: "`EXTRACT(YEAR ...)` or `DATE_TRUNC('year', ...)` gives one row per year." },
            { title: "Bring last year onto this row", md: "`LAG(revenue) OVER (ORDER BY yr)` reads the previous row's revenue. See [LAG and LEAD](/concepts/lag-and-lead)." },
            { title: "Compute the percentage", md: "Multiply by 100 before dividing; wrap the denominator in `NULLIF(..., 0)`." },
            { title: "Round last", md: "Intermediate math stays precise." },
          ],
        },
        { type: "callout", tone: "advanced", title: "YoY per category with FILTER", md: "Comparing two **known** years? Pivot them into columns: often clearer. This is the [conditional aggregation](/concepts/conditional-aggregation-pivot) pattern." },
        {
          type: "code", lang: "sql",
          code: "WITH y AS (\n    SELECT c.category_name,\n           EXTRACT(YEAR FROM o.order_date)::int AS yr,\n           SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue\n    FROM orders o\n    JOIN order_details od ON od.order_id    = o.order_id\n    JOIN products p       ON p.product_id   = od.product_id\n    JOIN categories c     ON c.category_id  = p.category_id\n    GROUP BY 1, 2\n)\nSELECT category_name,\n       ROUND(SUM(revenue) FILTER (WHERE yr = 1997)::numeric, 2) AS rev_1997,\n       ROUND(SUM(revenue) FILTER (WHERE yr = 1998)::numeric, 2) AS rev_1998,\n       ROUND((100 * (SUM(revenue) FILTER (WHERE yr = 1998) - SUM(revenue) FILTER (WHERE yr = 1997))\n              / NULLIF(SUM(revenue) FILTER (WHERE yr = 1997), 0))::numeric, 1) AS growth_pct\nFROM y\nGROUP BY category_name\nORDER BY growth_pct DESC NULLS LAST;",
          annotations: [
            { line: 9, note: "One row per category and year." },
            { line: 12, note: "Each year becomes its own column." },
            { line: 14, note: "Growth is computed across columns, no `LAG` needed." },
            { line: 18, note: "A category missing 1997 gets NULL growth and sorts last." },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["category_name", "yr", "revenue"], rows: [["Beverages", "1997", "4772.43"], ["Beverages", "1998", "12857.70"], ["Confections", "1997", "5119.97"], ["Confections", "1998", "7592.03"]], caption: "y (sample rows)" }],
          op: "GROUP BY category_name · SUM(revenue) FILTER (WHERE yr = …)",
          opLang: "sql",
          output: { type: "table", columns: ["category_name", "rev_1997", "rev_1998", "growth_pct"], rows: [["Beverages", "4772.43", "12857.70", "169.4"], ["Confections", "5119.97", "7592.03", "48.3"]], tone: "result" },
          caption: "Rows to columns: two year-rows per category become one row. Values from the guide's printed result and the converter's PGlite run on Northwind.",
        },
        { type: "table", columns: ["category_name", "rev_1997", "rev_1998", "growth_pct"], rows: [["Beverages", "4772.43", "12857.70", "169.4"], ["Confections", "5119.97", "7592.03", "48.3"], ["Meat/Poultry", "6017.39", "7711.72", "28.2"], ["Dairy Products", "6741.73", "4164.33", "-38.2"], ["Condiments", "5794.68", "3351.39", "-42.2"]], caption: "As printed in the guide, middle rows omitted (the full re-run on Northwind in PGlite has 8 categories; the omitted three are Grains/Cereals 23.3, Produce -13.6, Seafood -22.2).", tone: "result" },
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
          type: "bullets", style: "cross",
          items: [
            "**Integer division.** Two integers (order counts): `(b - a) / a` truncates to 0. Multiply by `100.0` or cast to numeric first.",
            "**Dividing by zero.** A year with zero revenue raises an error (PGlite: `division by zero`). Use `NULLIF(prev, 0)`.",
            "**LAG without partitioning per group.** Per-category YoY with `LAG` needs `PARTITION BY category_name`, or one category's first year compares against another's last year.",
            "**Missing years.** `LAG` takes the previous *row*: if a category had no 1997 sales, its 1998 row compares to 1996. Build a full year list, or use `FILTER` with explicit years.",
            "**Partial years.** Comparing a full year with a partial one exaggerates growth. Check `MIN` and `MAX` dates per year, or compare the same months (YTD vs prior YTD).",
            "**Rounding before dividing.** Rounded inputs give slightly wrong percentages.",
          ],
        },
        { type: "margin", tone: "warning", md: "On the site's Northwind data no year is complete: 1996 runs 01-01 to 10-26, 1997 02-02 to 11-27, 1998 03-03 to 12-28 (converter's PGlite check)." },
        {
          type: "example",
          example: {
            title: "Integer division and a zero base year",
            lang: "sql",
            setup: "CREATE TABLE yearly_orders (yr int, orders int);\nINSERT INTO yearly_orders VALUES (1996, 0), (1997, 3), (1998, 4);",
            code: "SELECT yr, orders,\n       LAG(orders) OVER (ORDER BY yr) AS prev_orders,\n       (orders - LAG(orders) OVER (ORDER BY yr)) / NULLIF(LAG(orders) OVER (ORDER BY yr), 0) AS int_growth,\n       ROUND(100.0 * (orders - LAG(orders) OVER (ORDER BY yr))\n             / NULLIF(LAG(orders) OVER (ORDER BY yr), 0), 1) AS yoy_pct\nFROM yearly_orders\nORDER BY yr;",
            run: "pglite",
            output: { kind: "table", columns: ["yr", "orders", "prev_orders", "int_growth", "yoy_pct"], rows: [["1996", "0", null, null, null], ["1997", "3", "0", null, null], ["1998", "4", "3", "0", "33.3"]] },
            walkthrough: [
              { lines: [3, 3], md: "Integer arithmetic: (4 - 3) / 3 truncates to 0." },
              { lines: [4, 5], md: "`100.0` makes it numeric: 33.3. For 1997, `NULLIF(0, 0)` gives NULL instead of a division-by-zero error." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "LAG with and without PARTITION BY",
            lang: "sql",
            setup: "CREATE TABLE cat_year (category_name text, yr int, revenue numeric);\nINSERT INTO cat_year VALUES ('Beverages', 1997, 100), ('Beverages', 1998, 150), ('Seafood', 1997, 80), ('Seafood', 1998, 60);",
            code: "SELECT category_name, yr, revenue,\n       LAG(revenue) OVER (ORDER BY category_name, yr) AS prev_no_partition,\n       LAG(revenue) OVER (PARTITION BY category_name ORDER BY yr) AS prev_partitioned\nFROM cat_year\nORDER BY category_name, yr;",
            run: "pglite",
            output: { kind: "table", columns: ["category_name", "yr", "revenue", "prev_no_partition", "prev_partitioned"], rows: [["Beverages", "1997", "100", null, null], ["Beverages", "1998", "150", "100", "100"], ["Seafood", "1997", "80", "150", null], ["Seafood", "1998", "60", "80", "80"]] },
            walkthrough: [
              { lines: [2, 2], md: "Seafood 1997 picks up Beverages 1998 (150): a cross-category comparison." },
              { lines: [3, 3], md: "Partitioned: Seafood's first year correctly has no previous value." },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A missing year: previous row ≠ previous year",
            desc: "Produce has rows for 1996 and 1998 only. LAG over the existing rows makes 1998 compare with 1996. Left joining to a full year list inserts an empty 1997 row, so 1998's previous value is NULL, which is honest.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "y96", label: "1996: 50", shape: "db" },
              { id: "y97", label: "1997: no row", tone: "warning", shape: "note" },
              { id: "y98", label: "1998: 90", shape: "db" },
              { id: "fix", label: "generate_series + LEFT JOIN", sub: "1997 row with NULL", tone: "result" },
            ],
            edges: [
              { from: "y96", to: "y98", label: "LAG skips 1997", tone: "warning", style: "dashed" },
              { from: "y97", to: "fix", label: "fill the gap" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Fill missing years before LAG",
            lang: "sql",
            setup: "CREATE TABLE cat_year (category_name text, yr int, revenue numeric);\nINSERT INTO cat_year VALUES ('Produce', 1996, 50), ('Produce', 1998, 90);",
            code: "SELECT 'LAG over existing rows' AS method, yr, revenue,\n       LAG(revenue) OVER (ORDER BY yr) AS prev_revenue\nFROM cat_year\nUNION ALL\nSELECT 'full year list', g.yr, c.revenue,\n       LAG(c.revenue) OVER (ORDER BY g.yr)\nFROM generate_series(1996, 1998) AS g(yr)\nLEFT JOIN cat_year c ON c.yr = g.yr\nORDER BY 1 DESC, 2;",
            run: "pglite",
            output: { kind: "table", columns: ["method", "yr", "revenue", "prev_revenue"], rows: [["full year list", "1996", "50", null], ["full year list", "1997", null, "50"], ["full year list", "1998", "90", null], ["LAG over existing rows", "1996", "50", null], ["LAG over existing rows", "1998", "90", "50"]] },
            walkthrough: [
              { lines: [1, 3], md: "Only two rows: 1998 is compared with 1996, a two-year change reported as YoY." },
              { lines: [7, 8], md: "A complete year series: 1998's previous year is the empty 1997, so its YoY is NULL." },
            ],
          },
        },
      ],
    },
    {
      id: "when-to-use",
      heading: "Which approach?",
      kicker: "6",
      covers: ["When to use it vs alternatives"],
      blocks: [
        {
          type: "comparison",
          title: "Situation → approach",
          columns: [{ title: "Approach" }],
          rows: [
            { label: "Many consecutive years", cells: ["`LAG() OVER (ORDER BY yr)`"] },
            { label: "Per group, many years", cells: ["`LAG() OVER (PARTITION BY grp ORDER BY yr)`"] },
            { label: "Two specific years side by side", cells: ["`SUM(...) FILTER (WHERE yr = ...)`"] },
            { label: "Same month last year", cells: ["`LAG(x, 12)` on a complete monthly series, or self-join on `month - INTERVAL '1 year'`"] },
            { label: "Month-over-month", cells: ["`LAG` on a monthly CTE: [Month-over-Month Revenue Change](/questions/q152-month-over-month-revenue-change)"] },
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "How do you calculate year-over-year growth in SQL?",
        "Why use NULLIF in the growth formula?",
        "How would you compute YoY growth per category?",
        "What if a year is missing from the data?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "YoY growth in SQL?", md: "Aggregate by year in a CTE, `LAG(metric) OVER (ORDER BY year)` for the previous year, then `100 * (metric - prev) / NULLIF(prev, 0)`. The first year returns NULL." },
            { title: "Why NULLIF?", md: "`NULLIF(prev, 0)` turns a zero denominator into NULL, so the division returns NULL instead of raising an error. Growth from zero is undefined anyway." },
            { title: "YoY per category?", md: "`PARTITION BY category` in the `LAG` window, or pivot the two years into columns with `FILTER` and compute across columns." },
            { title: "A year is missing?", md: "`LAG` compares with the most recent existing year, which is wrong. Generate a complete year series and left join to it, or compare explicit years with conditional aggregation." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "YoY = `100 * (this - prev) / NULLIF(prev, 0)`; first year is NULL.",
    "Aggregate to one row per year, then `LAG(...) OVER (ORDER BY yr)`.",
    "Per group: `PARTITION BY` the group in the `LAG` window.",
    "`LAG` = previous row, not previous year: fill missing years first.",
    "Two fixed years: `SUM(...) FILTER (WHERE yr = ...)` as columns.",
    "Multiply by `100.0` before dividing; round only at the end.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
