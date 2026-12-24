import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Five made-up sales lines: Condiments has no 2024 line, Seafood has no 2023 line. */
const SALES = `DROP TABLE IF EXISTS pv_sales CASCADE;
CREATE TABLE pv_sales (category text, year int, revenue numeric);
INSERT INTO pv_sales VALUES
  ('Beverages', 2023, 100), ('Beverages', 2024, 90), ('Beverages', 2024, 60),
  ('Condiments', 2023, 80),
  ('Seafood', 2024, 60);`;

const SAMPLE = "Added example. Run in PGlite on the labelled sample rows above, not on Northwind.";
const NW = "Re-run in PGlite on this site's whole Northwind data (`northwind.sql`); the printed pattern shows no output.";

/** Handwritten counterpart of content/patterns/pivot-report.md (/patterns/pivot-report). Converter TP3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:pivot-report",
  sourceHash: "7c6e5f76dadc",
  title: "Pivot report",
  summary: "Turn values of one dimension into columns with conditional aggregation: GROUP BY sets the rows and each SUM(...) FILTER (WHERE ...) or SUM(CASE ...) sets one fixed column; empty SUM cells are NULL, and dynamic columns need application code, crosstab() or jsonb_object_agg.",
  author: "TP3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTP3", notes: ["Content: passed. Re-run: 8 category rows exact (1997/1998); quarter pivot 21 rows, first 5 match, and the 3-way tie at 13 (Germany, USA, France) is flagged as unordered; CASE form head/tail match; jsonb_object_agg duplicate-key claim (Beverages 2024 becomes 60) is true. SUM NULL vs COUNT 0 and the all-NULL hard-coded year are shown.", "Visual: passed. 6-node flow (rows from GROUP BY, columns from FILTER).", "Checks (HTP3): printed source read side by side; all 8 printed headings taught; owner-brief items present (problem/use case, PostgreSQL, sample tables, expected output, how it works, diagram, performance, mistakes/edge cases, when-to-use grid); printed code verbatim; gate handwrittenNotes -t pattern:(12 refs) 160/160 passed (every pglite sample output re-run); every Northwind-captioned table re-run by HTP3 in PGlite on the WHOLE public/data/northwind.sql (incl. the 719-722 UPDATEs), elided tables compared head and tail; prose site claims re-run; walkthrough and annotation line refs checked; static 0 broken/long/crowded; PDF 0 missing headings/code lines, 0 out-of-page/overlaps/blank; lead DOM scan 390/1280 light/dark bad: []. Limitation: no screenshots, so layout and edge routing are judged from the spec and JSON only."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: values as columns",
      kicker: "1",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Pivot report",
          md: "Show **one row per entity** and **one column per value** of another dimension, for example category revenue with a column per year.",
        },
        {
          type: "bullets",
          style: "check",
          items: ["**Spreadsheet-style** reports.", "**Comparing periods** side by side.", "A **matrix of counts** (country by shipper)."],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Practice: [Pivot category revenue by year](/questions/q180-pivot-category-revenue-by-year), [Revenue by quarter](/questions/q160-revenue-by-quarter), [Employee shipping status counts](/questions/q179-employee-shipping-status-counts).",
            "Notes: [Conditional aggregation](/notes/conditional-aggregation), [FILTER clause](/notes/filter-clause), [CASE](/notes/case), [Date and time functions](/notes/date-time-functions).",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: one conditional aggregate per column",
      kicker: "2",
      layout: "wide",
      covers: ["Solution"],
      blocks: [
        {
          type: "callout",
          tone: "warning",
          title: "No PIVOT keyword",
          md: "PostgreSQL has **no `PIVOT` keyword** (SQL Server and Oracle do). Use **conditional aggregation**, one expression per output column.",
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH lines AS (
  SELECT c.category_name,
         EXTRACT(YEAR FROM o.order_date)::int AS year,
         od.unit_price * od.quantity * (1 - od.discount) AS revenue
  FROM order_details od
  JOIN orders o     ON o.order_id = od.order_id
  JOIN products p   ON p.product_id = od.product_id
  JOIN categories c ON c.category_id = p.category_id
),
latest AS (SELECT MAX(year) AS y FROM lines)
SELECT l.category_name,
       ROUND(SUM(revenue) FILTER (WHERE year = y - 1)::numeric, 2) AS previous_year,
       ROUND(SUM(revenue) FILTER (WHERE year = y)::numeric, 2)     AS latest_year,
       ROUND(SUM(revenue)::numeric, 2)                             AS all_years
FROM lines l CROSS JOIN latest
GROUP BY l.category_name
ORDER BY l.category_name;`,
          caption: "Printed solution. Pivot columns are fixed when the query is written; here they are relative to the latest year, so it works whatever years the orders cover. A real report would usually write literal years (`WHERE year = 2025`).",
          annotations: [
            { line: 1, note: "One row per order line with category, year and revenue." },
            { line: 10, note: "One-row CTE: the latest year `y`." },
            { line: 12, note: "Only lines of year `y - 1` feed this column." },
            { line: 16, note: "`GROUP BY` sets the **rows**: one per category." },
          ],
        },
        {
          type: "table",
          columns: ["category_name", "previous_year", "latest_year", "all_years"],
          rows: [["Beverages", "4772.43", "12857.70", "29335.53"], ["Condiments", "5794.68", "3351.39", "15176.76"], ["Confections", "5119.97", "7592.03", "20511.84"], ["Dairy Products", "6741.73", "4164.33", "18329.78"], ["Grains/Cereals", "1981.18", "2442.51", "7840.43"], ["Meat/Poultry", "6017.39", "7711.72", "18705.28"], ["Produce", "3755.46", "3245.22", "11841.02"], ["Seafood", "5875.95", "4570.87", "16579.17"]],
          tone: "result",
          caption: `${NW} Orders cover 1996 to 1998, so previous_year = 1997 and latest_year = 1998.`,
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Rows from GROUP BY, columns from FILTER",
            desc: "Every order line enters the group of its category. Inside the group, each conditional aggregate checks the line's year: the previous-year column adds the line only when year = y - 1, the latest-year column only when year = y, and all_years adds every line. One row per category comes out.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "line", label: "order line", sub: "category, year, revenue" },
              { id: "grp", label: "GROUP BY category", sub: "sets the rows", tone: "definition" },
              { id: "prev", label: "FILTER year = y - 1", sub: "previous_year" },
              { id: "last", label: "FILTER year = y", sub: "latest_year" },
              { id: "all", label: "no filter", sub: "all_years" },
              { id: "row", label: "one row per category", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "line", to: "grp" },
              { from: "grp", to: "prev" },
              { from: "grp", to: "last" },
              { from: "grp", to: "all" },
              { from: "prev", to: "row" },
              { from: "last", to: "row" },
              { from: "all", to: "row" },
            ],
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works, step by step",
      kicker: "3",
      covers: ["How it works", "Execution walkthrough"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "1. Attach the dimensions", md: "The joins attach category and order date to every order line." },
            { title: "2. Rows", md: "`GROUP BY category_name` forms one group per category." },
            { title: "3. Columns", md: "For each line, only the `FILTER` whose year matches adds its revenue." },
            { title: "4. Output", md: "Each group yields one row with one total per year." },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["category", "year", "revenue"], rows: [["Beverages", "2023", "100"], ["Beverages", "2024", "90"], ["Beverages", "2024", "60"], ["Condiments", "2023", "80"], ["Seafood", "2024", "60"]], caption: "pv_sales (long)" }],
          op: "GROUP BY category + SUM(revenue) FILTER (WHERE year = …)",
          opLang: "sql",
          output: { type: "table", columns: ["category", "y2023", "y2024"], rows: [["Beverages", "100", "150"], ["Condiments", "80", "NULL"], ["Seafood", "NULL", "60"]], tone: "result" },
          caption: "Real output of the example below (first three columns): long rows become one wide row per category; cells with no lines are NULL.",
        },
        {
          type: "example",
          example: {
            title: "Empty cells: SUM gives NULL, COUNT gives 0",
            lang: "sql",
            setup: SALES,
            code: `SELECT category,
       SUM(revenue) FILTER (WHERE year = 2023)              AS y2023,
       SUM(revenue) FILTER (WHERE year = 2024)              AS y2024,
       COALESCE(SUM(revenue) FILTER (WHERE year = 2024), 0) AS y2024_zero,
       COUNT(*)     FILTER (WHERE year = 2024)              AS lines_2024,
       SUM(revenue) FILTER (WHERE year = 2025)              AS y2025
FROM pv_sales
GROUP BY category
ORDER BY category;`,
            run: "pglite",
            output: { kind: "table", columns: ["category", "y2023", "y2024", "y2024_zero", "lines_2024", "y2025"], rows: [["Beverages", "100", "150", "150", "2", null], ["Condiments", "80", null, "0", "0", null], ["Seafood", null, "60", "60", "1", null]] },
            walkthrough: [
              { lines: [3, 3], md: "Condiments has no 2024 line: `SUM` over nothing is **NULL**." },
              { lines: [4, 4], md: "`COALESCE(…, 0)` shows a zero instead." },
              { lines: [5, 5], md: "`COUNT` over nothing is **0**." },
              { lines: [6, 6], md: "A hard-coded year with no data: an **all-NULL column**." },
            ],
            outputNote: SAMPLE,
          },
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: quarters, CASE, dynamic columns",
      kicker: "4",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT ship_country,
       COUNT(*) FILTER (WHERE EXTRACT(QUARTER FROM order_date) = 1) AS q1,
       COUNT(*) FILTER (WHERE EXTRACT(QUARTER FROM order_date) = 2) AS q2,
       COUNT(*) FILTER (WHERE EXTRACT(QUARTER FROM order_date) = 3) AS q3,
       COUNT(*) FILTER (WHERE EXTRACT(QUARTER FROM order_date) = 4) AS q4,
       COUNT(*) AS total
FROM orders
GROUP BY ship_country
ORDER BY total DESC;`,
          caption: "Printed: columns by quarter (order counts per shipping country). Quarters of all years are added together.",
        },
        {
          type: "table",
          columns: ["ship_country", "q1", "q2", "q3", "q4", "total"],
          rows: [["Germany", "6", "3", "4", "0", "13"], ["USA", "1", "4", "4", "4", "13"], ["France", "4", "4", "3", "2", "13"], ["Brazil", "3", "1", "4", "1", "9"], ["UK", "1", "3", "1", "3", "8"], ["…", "…", "…", "…", "…", "…"]],
          totalRows: 21,
          tone: "result",
          caption: `${NW} First 5 of 21 rows. Germany, USA and France tie at 13, and \`ORDER BY total DESC\` does not order tied rows: their order may differ between runs. Add \`ship_country\` as a tie-breaker for a fixed order.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT ship_country,
       SUM(CASE WHEN ship_via = 1 THEN 1 ELSE 0 END) AS shipper_1,
       SUM(CASE WHEN ship_via = 2 THEN 1 ELSE 0 END) AS shipper_2,
       SUM(CASE WHEN ship_via = 3 THEN 1 ELSE 0 END) AS shipper_3
FROM orders
GROUP BY ship_country
ORDER BY ship_country;`,
          caption: "Printed: portable `CASE` form (country by shipper).",
          annotations: [{ line: 2, note: "`ELSE 0`: a country with no shipper-1 order shows 0, not NULL." }],
        },
        {
          type: "table",
          columns: ["ship_country", "shipper_1", "shipper_2", "shipper_3"],
          rows: [["Argentina", "1", "0", "2"], ["Austria", "0", "2", "0"], ["Belgium", "1", "1", "0"], ["Brazil", "5", "1", "3"], ["…", "…", "…", "…"], ["Venezuela", "1", "2", "1"]],
          totalRows: 21,
          tone: "result",
          caption: `${NW} First 4 and last of 21 rows.`,
        },
        {
          type: "example",
          example: {
            title: "Dynamic columns as JSON with jsonb_object_agg",
            lang: "sql",
            setup: SALES,
            code: `SELECT category, jsonb_object_agg(year, revenue) AS by_year
FROM (SELECT category, year, SUM(revenue) AS revenue
      FROM pv_sales
      GROUP BY category, year) t
GROUP BY category
ORDER BY category;`,
            run: "pglite",
            output: { kind: "table", columns: ["category", "by_year"], rows: [["Beverages", "{\"2023\":100,\"2024\":150}"], ["Condiments", "{\"2023\":80}"], ["Seafood", "{\"2024\":60}"]] },
            walkthrough: [
              { lines: [2, 4], md: "Aggregate to one row per (category, year) **first**: with duplicate keys, `jsonb_object_agg` keeps only one value (checked: Beverages 2024 became 60, not 150)." },
              { lines: [1, 1], md: "Keys are whatever years exist: no column list to maintain." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "comparison",
          title: "Fixed or dynamic columns",
          rowHeader: "Approach",
          columns: [{ title: "Columns" }, { title: "Note" }],
          rows: [
            { label: "FILTER (WHERE …)", cells: ["fixed in the query", "PostgreSQL 9.4+; clearest"], verdict: "good" },
            { label: "SUM(CASE … END)", cells: ["fixed in the query", "portable to every database"], verdict: "good" },
            { label: "SQL built in app code", cells: ["dynamic", "the application writes one column per value"], verdict: "neutral" },
            { label: "crosstab() (tablefunc)", cells: ["dynamic values, declared output types", "needs the `tablefunc` extension"], verdict: "neutral" },
            { label: "jsonb_object_agg", cells: ["one JSON column", "no fixed columns; aggregate keys first"], verdict: "neutral" },
          ],
        },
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
          type: "example",
          example: {
            title: "Grouping by the pivot column too",
            lang: "sql",
            setup: SALES,
            code: `SELECT category, year, SUM(revenue) AS revenue
FROM pv_sales
GROUP BY category, year
ORDER BY category, year;`,
            run: "pglite",
            output: { kind: "table", columns: ["category", "year", "revenue"], rows: [["Beverages", "2023", "100"], ["Beverages", "2024", "150"], ["Condiments", "2023", "80"], ["Seafood", "2024", "60"]] },
            walkthrough: [{ lines: [3, 3], md: "One row per (category, year) pair: a long table, **not** a pivot." }],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**`GROUP BY category_name, year`:** one row per pair, not a pivot.",
            "**Missing cell is NULL, not 0** for `SUM`: wrap in `COALESCE(…, 0)` (section 3).",
            "**Hard-coding values that do not exist** in the data: an all-NULL column (section 3).",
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
            "**One scan and one hash aggregate**, whatever the number of columns.",
            "Each extra column only adds **a condition check per row**.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "PostgreSQL has no `PIVOT`: use conditional aggregation.",
    "`GROUP BY` sets the rows; each `SUM(x) FILTER (WHERE …)` sets one column.",
    "`SUM(CASE WHEN … THEN x END)` is the portable form.",
    "Empty cells: `SUM` gives NULL, `COUNT` gives 0; `COALESCE` for zeros.",
    "Columns are fixed in the query; dynamic needs app code, `crosstab()` or JSON.",
  ],
});
