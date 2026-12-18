import { defineHandwrittenNote } from "../../../lib/dual/types";

const SALES_SETUP =
  "CREATE TABLE sales (category text, yr int, revenue numeric);\nINSERT INTO sales VALUES\n  ('Beverages', 1996, 100), ('Beverages', 1996, 50), ('Beverages', 1997, 80),\n  ('Produce', 1996, 40), ('Produce', 1998, 70);";

/** Handwritten counterpart of content/concepts/pivot-rows-to-columns.md (/concepts/pivot-rows-to-columns). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:pivot-rows-to-columns",
  sourceHash: "b31630c1b088",
  title: "Pivot rows to columns",
  summary: "Pivoting turns values stored in rows into separate columns; PostgreSQL has no PIVOT keyword, so you group by the row key and write one conditional aggregate per output column with FILTER (WHERE ...) or CASE WHEN.",
  author: "C2b",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H4r", notes: ["Content: passed. Category x year table matches a re-run in all 8 rows / 24 values. Converter flag: exactly France, Germany and USA tie at 13 (then Brazil 9, UK 8); the sheet keeps the guide's order, highlights the 3 tied rows and the line-8 annotation says ORDER BY total DESC has no tiebreaker; a re-run returned Germany, France, USA, as the note states. Routing diagram and ELSE 0 demo correct. Optional: the 'No lines for a year -> NULL' warning (:117) hangs on the 1998 node only.", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 10 pages, title and all 9 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-B shipper table wraps Franc/e, Germa/ny; E-C '1996 lines' x '1997 lines' edge labels collide."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Pivot = long → wide", md: "Values that live in rows (years, statuses, shippers) become **separate columns**, so one row per entity holds a side-by-side comparison. PostgreSQL has **no `PIVOT` keyword**: the portable answer is **conditional aggregation**." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["category", "yr", "revenue"], rows: [["Beverages", 1996, 100], ["Beverages", 1996, 50], ["Beverages", 1997, 80], ["Produce", 1996, 40], ["Produce", 1998, 70]], caption: "long: one row per sale" }],
          op: "GROUP BY category · SUM(revenue) FILTER (WHERE yr = …) per year",
          opLang: "sql",
          output: { type: "table", columns: ["category", "y1996", "y1997", "y1998"], rows: [["Beverages", "150", "80", null], ["Produce", "40", null, "70"]], tone: "result" },
          caption: "Real result of the example below (PGlite). A year with no rows for a category gives NULL.",
        },
        {
          type: "example",
          example: {
            title: "Long sales pivoted to one column per year",
            lang: "sql",
            setup: SALES_SETUP,
            code: "SELECT category,\n       SUM(revenue) FILTER (WHERE yr = 1996) AS y1996,\n       SUM(revenue) FILTER (WHERE yr = 1997) AS y1997,\n       SUM(revenue) FILTER (WHERE yr = 1998) AS y1998\nFROM sales\nGROUP BY category\nORDER BY category;",
            run: "pglite",
            output: { kind: "table", columns: ["category", "y1996", "y1997", "y1998"], rows: [["Beverages", "150", "80", null], ["Produce", "40", null, "70"]] },
            walkthrough: [
              { lines: [2, 4], md: "Three aggregates over the same group, each seeing only its year: 100 + 50 = 150 for Beverages 1996." },
              { lines: [6, 6], md: "One output row per category." },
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
          code: "SELECT row_key,\n       SUM(metric) FILTER (WHERE pivot_col = 'A') AS a,\n       SUM(metric) FILTER (WHERE pivot_col = 'B') AS b\nFROM t\nGROUP BY row_key;\n\n-- Portable form\nSELECT row_key,\n       SUM(CASE WHEN pivot_col = 'A' THEN metric END) AS a,\n       SUM(CASE WHEN pivot_col = 'B' THEN metric END) AS b\nFROM t\nGROUP BY row_key;",
          annotations: [
            { line: 2, note: "One aggregate per output column, restricted by `FILTER`." },
            { line: 5, note: "Group by the row key **only**." },
            { line: 9, note: "No `ELSE`: non-matching rows become NULL and are skipped." },
          ],
        },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: revenue per category, one column per year",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "SELECT c.category_name,\n       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))\n             FILTER (WHERE EXTRACT(YEAR FROM o.order_date) = 1996)::numeric, 2) AS y1996,\n       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))\n             FILTER (WHERE EXTRACT(YEAR FROM o.order_date) = 1997)::numeric, 2) AS y1997,\n       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))\n             FILTER (WHERE EXTRACT(YEAR FROM o.order_date) = 1998)::numeric, 2) AS y1998\nFROM order_details od\nJOIN orders o     ON o.order_id    = od.order_id\nJOIN products p   ON p.product_id  = od.product_id\nJOIN categories c ON c.category_id = p.category_id\nGROUP BY c.category_name\nORDER BY c.category_name;",
          annotations: [
            { line: 3, note: "This column only sees 1996 lines." },
            { line: 9, note: "Join down to the line grain, then aggregate." },
            { line: 12, note: "One row per category." },
          ],
        },
        { type: "prose", md: "**Result as printed in the guide** (same rows when re-run on the site's Northwind data):" },
        { type: "table", columns: ["category_name", "y1996", "y1997", "y1998"], rows: [["Beverages", "11705.40", "4772.42", "12857.70"], ["Condiments", "6030.69", "5794.68", "3351.39"], ["Confections", "7799.85", "5119.97", "7592.03"], ["Dairy Products", "7423.72", "6741.73", "4164.32"], ["Grains/Cereals", "3416.74", "1981.17", "2442.51"], ["Meat/Poultry", "4976.17", "6017.39", "7711.72"], ["Produce", "4840.34", "3755.46", "3245.22"], ["Seafood", "6132.35", "5875.95", "4570.86"]] },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Each row is routed to the aggregate whose filter it passes",
            desc: "GROUP BY makes one output row per category. Within a group, every input row is offered to each FILTER; it is added only to the column for its year. Rows that match no filter contribute nothing, and an empty column shows NULL.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "grp", label: "GROUP BY category_name", sub: "one output row per category", shape: "db" },
              { id: "f96", label: "SUM … FILTER (1996)", tone: "definition" },
              { id: "f97", label: "SUM … FILTER (1997)", tone: "definition" },
              { id: "f98", label: "SUM … FILTER (1998)", tone: "definition" },
              { id: "row", label: "one output row", sub: "y1996 · y1997 · y1998", tone: "result", shape: "pill" },
            ],
            edges: [
              { id: "a", from: "grp", to: "f96", label: "1996 lines" },
              { id: "b", from: "grp", to: "f97", label: "1997 lines" },
              { id: "c", from: "grp", to: "f98", label: "1998 lines" },
              { from: "f96", to: "row" },
              { from: "f97", to: "row" },
              { from: "f98", to: "row" },
            ],
            notes: [{ target: "f98", md: "No lines for a year → NULL; wrap in `COALESCE(..., 0)`.", tone: "warning" }],
          },
        },
        {
          type: "steps",
          items: [
            { title: "`GROUP BY category_name` → one output row per category" },
            { title: "Each `SUM ... FILTER` sees only its year's lines", md: "Three independent totals over the same group." },
            { title: "Rows matching no filter contribute nothing", md: "A category with no sales in a year shows NULL; `COALESCE(..., 0)` if you need 0.", tone: "warning" },
          ],
        },
        { type: "callout", tone: "definition", title: "Counting instead of summing", md: "Pivot order counts by shipper for the busiest destination countries: `COUNT(*) FILTER (...)`." },
        {
          type: "code", lang: "sql",
          code: "SELECT ship_country,\n       COUNT(*) FILTER (WHERE ship_via = 1) AS shipper_1,\n       COUNT(*) FILTER (WHERE ship_via = 2) AS shipper_2,\n       COUNT(*) FILTER (WHERE ship_via = 3) AS shipper_3,\n       COUNT(*) AS total\nFROM orders\nGROUP BY ship_country\nORDER BY total DESC\nLIMIT 5;",
          annotations: [
            { line: 5, note: "An unfiltered aggregate beside the pivoted ones: the row total." },
            { line: 8, note: "Three countries tie at 13 and there is no tiebreaker, so their order is not fixed." },
          ],
        },
        { type: "prose", md: "**Result as printed in the guide.** Re-run on the site's Northwind data it returns the same five rows and counts, but the three countries tied at 13 came back as Germany, France, USA: `ORDER BY total DESC` does not fix their order." },
        { type: "table", columns: ["ship_country", "shipper_1", "shipper_2", "shipper_3", "total"], rows: [["USA", 3, 5, 5, 13], ["France", 4, 5, 4, 13], ["Germany", 5, 5, 3, 13], ["Brazil", 5, 1, 3, 9], ["UK", 3, 4, 1, 8]], highlightRows: [0, 1, 2] },
        { type: "margin", tone: "advanced", md: "**`crosstab`** (extension `tablefunc`) can pivot dynamically shaped data, but needs `CREATE EXTENSION tablefunc`, a fixed output column list and carefully ordered input. In interviews, conditional aggregation is the expected answer." },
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
          left: { title: "Wrong: ELSE 0 inside COUNT", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "COUNT(CASE WHEN ... THEN 1 ELSE 0 END)" }] },
          right: { title: "Right: no ELSE (or use SUM)", tone: "result", blocks: [{ type: "code", lang: "sql", code: "COUNT(CASE WHEN ... THEN 1 END)" }] },
          verdict: "0 is not NULL, so `COUNT` counts every row. The same `ELSE 0` also drags an `AVG` down.",
        },
        {
          type: "example",
          example: {
            title: "CASE pivot, COALESCE, and the ELSE 0 trap",
            lang: "sql",
            setup: SALES_SETUP,
            code: "SELECT category,\n       SUM(CASE WHEN yr = 1996 THEN revenue END)              AS y1996,\n       COALESCE(SUM(CASE WHEN yr = 1997 THEN revenue END), 0) AS y1997,\n       COUNT(CASE WHEN yr = 1998 THEN 1 END)                  AS n1998,\n       COUNT(CASE WHEN yr = 1998 THEN 1 ELSE 0 END)           AS n1998_wrong\nFROM sales\nGROUP BY category\nORDER BY category;",
            run: "pglite",
            output: { kind: "table", columns: ["category", "y1996", "y1997", "n1998", "n1998_wrong"], rows: [["Beverages", "150", "80", "0", "3"], ["Produce", "40", "0", "1", "2"]] },
            walkthrough: [
              { lines: [3, 3], md: "Produce has no 1997 sales: `COALESCE` shows 0 instead of NULL." },
              { lines: [4, 5], md: "Beverages has no 1998 sales, yet `ELSE 0` reports 3: it counted every row." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Grouping by the pivot column too",
            lang: "sql",
            setup: SALES_SETUP,
            code: "SELECT category, yr,\n       SUM(revenue) FILTER (WHERE yr = 1996) AS y1996,\n       SUM(revenue) FILTER (WHERE yr = 1997) AS y1997\nFROM sales\nGROUP BY category, yr\nORDER BY category, yr;",
            run: "pglite",
            output: { kind: "table", columns: ["category", "yr", "y1996", "y1997"], rows: [["Beverages", "1996", "150", null], ["Beverages", "1997", null, "80"], ["Produce", "1996", "40", null], ["Produce", "1998", null, null]] },
            walkthrough: [{ lines: [5, 5], md: "`yr` in `GROUP BY` puts the years back into rows: a diagonal of values and NULLs." }],
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**Forgetting `GROUP BY`**: you get one grand-total row.",
            "**Expecting dynamic columns**: SQL needs the output columns at parse time. A new year means editing the query or generating it in code.",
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
          title: "Pivot approaches",
          columns: [{ title: "Portable" }, { title: "Dynamic columns" }, { title: "Notes" }],
          rows: [
            { label: "`SUM(...) FILTER (WHERE ...)`", cells: ["PostgreSQL, SQLite", "No", "Cleanest syntax"], verdict: "good" },
            { label: "`SUM(CASE WHEN ... END)`", cells: ["Everywhere", "No", "Interview default"], verdict: "good" },
            { label: "`crosstab()`", cells: ["PostgreSQL only", "Partly", "Needs `tablefunc`"], verdict: "neutral" },
            { label: "`PIVOT` keyword", cells: ["SQL Server, Oracle, Snowflake", "No", "Not in PostgreSQL"], verdict: "bad" },
          ],
          note: "More `FILTER` examples: [conditional aggregation](/concepts/conditional-aggregation-pivot).",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "How do you pivot rows to columns in SQL?",
        "Does PostgreSQL have a PIVOT function?",
        "How do you unpivot columns back into rows?",
        "What is the difference between FILTER and CASE WHEN?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Pivot rows to columns?", md: "Group by the row key, one conditional aggregate per output column: `SUM(CASE WHEN year = 1997 THEN revenue END) AS y1997`, or in PostgreSQL `SUM(revenue) FILTER (WHERE year = 1997)`." },
            { title: "Does PostgreSQL have PIVOT?", md: "No. It has conditional aggregation with `FILTER` and `crosstab` from the `tablefunc` extension. SQL Server, Oracle and Snowflake have a `PIVOT` clause." },
            { title: "Unpivot columns back into rows?", md: "`UNION ALL` of one `SELECT` per column, or in PostgreSQL `CROSS JOIN LATERAL (VALUES ('1996', y1996), ('1997', y1997)) v(year, revenue)`." },
            { title: "FILTER vs CASE WHEN?", md: "Same result. `FILTER` is SQL-standard, supported by PostgreSQL and SQLite, and reads more clearly; `CASE WHEN` inside the aggregate works in every database." },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["category", "y1996", "y1997"], rows: [["Beverages", 150, 80], ["Produce", 40, null]], caption: "wide" }],
          op: "CROSS JOIN LATERAL (VALUES ('1996', y1996), ('1997', y1997))",
          opLang: "sql",
          output: { type: "table", columns: ["category", "year", "revenue"], rows: [["Beverages", "1996", "150"], ["Beverages", "1997", "80"], ["Produce", "1996", "40"], ["Produce", "1997", null]], tone: "result" },
          caption: "Real result of the example below (PGlite): the reverse transform, wide → long.",
        },
        {
          type: "example",
          example: {
            title: "Unpivot with CROSS JOIN LATERAL VALUES",
            lang: "sql",
            setup: "CREATE TABLE wide (category text, y1996 numeric, y1997 numeric);\nINSERT INTO wide VALUES ('Beverages', 150, 80), ('Produce', 40, NULL);",
            code: "SELECT w.category, v.year, v.revenue\nFROM wide w\nCROSS JOIN LATERAL (VALUES ('1996', w.y1996), ('1997', w.y1997)) AS v(year, revenue)\nORDER BY w.category, v.year;",
            run: "pglite",
            output: { kind: "table", columns: ["category", "year", "revenue"], rows: [["Beverages", "1996", "150"], ["Beverages", "1997", "80"], ["Produce", "1996", "40"], ["Produce", "1997", null]] },
            walkthrough: [{ lines: [3, 3], md: "For each wide row, `VALUES` emits one (year, revenue) pair per column." }],
          },
        },
      ],
    },
  ],
  takeaways: [
    "Pivot = long → wide: one row per key, one column per value.",
    "PostgreSQL has no `PIVOT`: group by the row key, one conditional aggregate per column.",
    "`SUM(x) FILTER (WHERE ...)` and `SUM(CASE WHEN ... THEN x END)` give the same result.",
    "No `ELSE 0` inside `COUNT`/`AVG`; empty columns are NULL, so `COALESCE` if 0 is needed.",
    "Never group by the pivot column; output columns are fixed at parse time.",
    "Unpivot: `UNION ALL` or `CROSS JOIN LATERAL (VALUES ...)`.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
