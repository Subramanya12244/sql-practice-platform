import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/concepts/sql-for-excel-users.md (/concepts/sql-for-excel-users). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:sql-for-excel-users",
  sourceHash: "595c8c8cd962",
  title: "SQL for Excel users",
  summary: "Every Excel habit has a SQL twin: VLOOKUP becomes JOIN, SUMIF and COUNTIF become GROUP BY, IF becomes CASE, pivot tables become conditional aggregation, and you describe the result once instead of dragging a formula down.",
  author: "C3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP2", notes: ["Content: passed. All 5 source SQL blocks verbatim; mapping table complete. Every printed and added Northwind value re-run in PGlite against the whole of public/data/northwind.sql (H2 pattern 1 checked). VLOOKUP, country, CASE and pivot tables match; the re-run order of the three tied 13s (Germany, France, USA) is as the caption says.", "Visual: passed. Playwright scan (e2e/dual-qa-p2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, overlap, heading order, axe contrast and console checks clean (qa/p2-visual-*.json). PDF check (dualQaPdfP2.test.ts) passed: every heading present, no out-of-page text, overlaps or blank pages. Screenshots sampled; the only hit is engine defect 7 (mid-token word splits in phone table headers and sequence lanes), which does not fail a note."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Same ideas, new syntax", md: "A **table** is a sheet with fixed column types. A **query** is a formula that returns a whole new sheet. Instead of dragging a formula down, you **describe the result once**." },
        {
          type: "compare",
          left: { title: "Excel: cell by cell", tone: "graphite", blocks: [{ type: "bullets", items: ["Formula in `C2`, dragged to `C1000`", "Refers to cells like `B2`", "Rows keep the order you typed them in"] }] },
          right: { title: "SQL: whole columns", tone: "result", blocks: [{ type: "bullets", items: ["One rule for the column, applied to every row", "Refers to column names", "No built-in order: ask with `ORDER BY`"] }] },
          verdict: "Same thinking, different unit of work: the column, not the cell.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: the translation table",
      kicker: "2",
      layout: "wide",
      covers: ["Syntax"],
      blocks: [
        {
          type: "mindmap",
          center: "Excel → SQL",
          branches: [
            { label: "Tidy a sheet", tone: "definition", children: ["Filter → WHERE", "Sort A to Z → ORDER BY", "Dedupe → DISTINCT"] },
            { label: "Look up", tone: "result", children: ["VLOOKUP / XLOOKUP → JOIN"] },
            { label: "Summarise", tone: "highlight", children: ["SUMIF/COUNTIF → GROUP BY", "Pivot table → FILTER", "Running total → OVER"] },
            { label: "Per-row logic", tone: "advanced", children: ["IF / IFS → CASE WHEN", "IFERROR → COALESCE", "& → CONCAT or ||"] },
          ],
          caption: "The guide's mapping, grouped by job. Full table below.",
        },
        {
          type: "comparison",
          title: "Excel feature → SQL",
          columns: [{ title: "SQL" }],
          rows: [
            { label: "Filter a column", cells: ["`WHERE`"] },
            { label: "Sort A to Z", cells: ["`ORDER BY`"] },
            { label: "Remove duplicates", cells: ["`SELECT DISTINCT`"] },
            { label: "`VLOOKUP` / `XLOOKUP`", cells: ["`JOIN`"] },
            { label: "`SUMIF`, `COUNTIF`, `AVERAGEIF`", cells: ["`GROUP BY` with `SUM`, `COUNT`, `AVG`"] },
            { label: "`IF`, nested `IF`, `IFS`", cells: ["`CASE WHEN ... THEN ... END`"] },
            { label: "`IFERROR`, blank to 0", cells: ["`COALESCE`"] },
            { label: "Pivot table", cells: ["`GROUP BY` plus `SUM(...) FILTER (WHERE ...)`"] },
            { label: "Running total `=SUM($B$2:B2)`", cells: ["`SUM(...) OVER (ORDER BY ...)`"] },
            { label: "`&` or `CONCAT`", cells: ["`CONCAT` (or the double-pipe operator `||`)"] },
          ],
        },
      ],
    },
    {
      id: "vlookup",
      heading: "Example: VLOOKUP becomes JOIN",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "Look up each product's **supplier name**:" },
        {
          type: "code", lang: "sql",
          code: "SELECT p.product_name, p.unit_price, s.company_name AS supplier\nFROM products p\nLEFT JOIN suppliers s ON s.supplier_id = p.supplier_id\nWHERE p.product_id IN (1, 2, 3)\nORDER BY p.product_id;",
          annotations: [
            { line: 1, note: "`s.company_name` is the column VLOOKUP would return." },
            { line: 3, note: "The lookup key: `supplier_id` on both sides (exact match)." },
          ],
        },
        { type: "table", columns: ["product_name", "unit_price", "supplier"], rows: [["Chai", "18.00", "Exotic Liquids"], ["Chang", "19.00", "New Orleans Cajun Delights"], ["Aniseed Syrup", "10.00", "Grandma Kelly's Homestead"]], caption: "Output shown in the guide; re-run on the site's Northwind data, identical." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "LEFT JOIN as an exact-match VLOOKUP",
            desc: "Each product row looks up its supplier_id in suppliers. A match brings back company_name. No match keeps the product and shows NULL, where VLOOKUP would show #N/A.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "p", label: "products row", sub: "lookup value: supplier_id", shape: "db" },
              { id: "q", label: "supplier_id found?", shape: "diamond" },
              { id: "hit", label: "company_name", sub: "brought in", tone: "result" },
              { id: "miss", label: "NULL", sub: "Excel: #N/A", tone: "warning" },
            ],
            edges: [
              { id: "e1", from: "p", to: "q" },
              { id: "e2", from: "q", to: "hit", label: "yes" },
              { id: "e3", from: "q", to: "miss", label: "no" },
            ],
          },
        },
        { type: "margin", tone: "definition", md: "`LEFT JOIN` = VLOOKUP with exact match: every product stays, and a missing supplier shows `NULL` instead of `#N/A`." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: SUMIF, IF and pivots",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        { type: "callout", tone: "definition", title: "SUMIF and COUNTIF become GROUP BY", md: "Instead of one `COUNTIF` per country, **one query counts all of them**." },
        {
          type: "code", lang: "sql",
          code: "SELECT country, COUNT(*) AS customers\nFROM customers\nGROUP BY country\nORDER BY customers DESC, country\nLIMIT 5;",
          annotations: [
            { line: 3, note: "One output row per country: every `COUNTIF` at once." },
            { line: 4, note: "`country` breaks the France/Germany tie, so the order is stable." },
          ],
        },
        { type: "table", columns: ["country", "customers"], rows: [["USA", "13"], ["France", "11"], ["Germany", "11"], ["Brazil", "9"], ["UK", "7"]], caption: "Output shown in the guide; re-run, identical." },
        {
          type: "example",
          example: {
            title: "SUMIF and COUNTIF for one condition",
            lang: "sql",
            setup: "CREATE TABLE sales (country text, amount numeric);\nINSERT INTO sales VALUES ('USA', 100), ('USA', 50), ('UK', 70), ('France', 30);",
            code: "SELECT SUM(amount) FILTER (WHERE country = 'USA') AS sumif_filter,\n       SUM(CASE WHEN country = 'USA' THEN amount END) AS sumif_case,\n       COUNT(*) FILTER (WHERE amount >= 50) AS countif\nFROM sales;",
            run: "pglite",
            output: { kind: "table", columns: ["sumif_filter", "sumif_case", "countif"], rows: [["150", "150", "3"]] },
            walkthrough: [
              { lines: [1, 2], md: "`=SUMIF(A:A,\"USA\",B:B)` two ways: `FILTER` or `CASE`. Both give 150." },
              { lines: [3, 3], md: "`=COUNTIF(B:B,\">=50\")`: 100, 50 and 70 qualify." },
            ],
          },
        },
        { type: "callout", tone: "definition", title: "IF becomes CASE", md: "A nested `=IF(B2>=50,\"Premium\",IF(B2>=20,\"Mid\",\"Budget\"))` translates to one `CASE`; the first true `WHEN` wins, like the outer `IF`." },
        {
          type: "code", lang: "sql",
          code: "SELECT product_name,\n       unit_price,\n       CASE WHEN unit_price >= 50 THEN 'Premium'\n            WHEN unit_price >= 20 THEN 'Mid'\n            ELSE 'Budget'\n       END AS band\nFROM products\nORDER BY unit_price DESC\nLIMIT 4;",
          annotations: [
            { line: 3, note: "Outer `IF`: tested first." },
            { line: 4, note: "Only reached when the first test failed (the nested `IF`)." },
            { line: 5, note: "`ELSE` = the last argument of the inner `IF`." },
          ],
        },
        { type: "table", columns: ["product_name", "unit_price", "band"], rows: [["Côte de Blaye", "263.50", "Premium"], ["Thüringer Rostbratwurst", "123.79", "Premium"], ["Mishi Kobe Niku", "97.00", "Premium"], ["Sir Rodney's Marmalade", "81.00", "Premium"]], caption: "Output shown in the guide; re-run, identical." },
        { type: "callout", tone: "definition", title: "Pivot tables become conditional aggregation", md: "The pivot's **Rows** field goes in `GROUP BY`; each **Columns** field value gets its own `FILTER`; the **Values** field is what you `COUNT` or `SUM`." },
        {
          type: "code", lang: "sql",
          code: "SELECT ship_country,\n       COUNT(*) FILTER (WHERE ship_via = 1) AS shipper_1,\n       COUNT(*) FILTER (WHERE ship_via = 2) AS shipper_2,\n       COUNT(*) FILTER (WHERE ship_via = 3) AS shipper_3,\n       COUNT(*) AS total\nFROM orders\nGROUP BY ship_country\nORDER BY total DESC\nLIMIT 5;",
          annotations: [
            { line: 1, note: "Rows field." },
            { line: 2, note: "One column per value of the Columns field (`ship_via`)." },
            { line: 5, note: "The pivot's grand-total column." },
            { line: 8, note: "Three countries tie at 13: their order is not guaranteed without a tie-breaker." },
          ],
        },
        { type: "table", columns: ["ship_country", "shipper_1", "shipper_2", "shipper_3", "total"], rows: [["USA", "3", "5", "5", "13"], ["France", "4", "5", "4", "13"], ["Germany", "5", "5", "3", "13"], ["Brazil", "5", "1", "3", "9"], ["UK", "3", "4", "1", "8"]], caption: "Output shown in the guide. Re-run on the site's data, every row's counts match, but the three tied rows came back as Germany, France, USA." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["order_id", "ship_country", "ship_via"], rows: [["1", "USA", "1"], ["2", "USA", "2"], ["3", "USA", "2"], ["4", "UK", "3"], ["5", "UK", "1"]], caption: "orders: one row per order" }],
          op: "GROUP BY ship_country · COUNT(*) FILTER (WHERE ship_via = n)",
          opLang: "sql",
          output: { type: "table", columns: ["ship_country", "shipper_1", "shipper_2", "shipper_3", "total"], rows: [["USA", "1", "2", "0", "3"], ["UK", "1", "0", "1", "2"]], tone: "result" },
          caption: "Real PGlite result of the example below: long rows in, one pivoted row per country out. A `FILTER` that matches nothing counts 0.",
        },
        {
          type: "example",
          example: {
            title: "A five-order pivot",
            lang: "sql",
            setup: "CREATE TABLE orders (order_id int, ship_country text, ship_via int);\nINSERT INTO orders VALUES (1, 'USA', 1), (2, 'USA', 2), (3, 'USA', 2), (4, 'UK', 3), (5, 'UK', 1);",
            code: "SELECT ship_country,\n       COUNT(*) FILTER (WHERE ship_via = 1) AS shipper_1,\n       COUNT(*) FILTER (WHERE ship_via = 2) AS shipper_2,\n       COUNT(*) FILTER (WHERE ship_via = 3) AS shipper_3,\n       COUNT(*) AS total\nFROM orders\nGROUP BY ship_country\nORDER BY total DESC;",
            run: "pglite",
            output: { kind: "table", columns: ["ship_country", "shipper_1", "shipper_2", "shipper_3", "total"], rows: [["USA", "1", "2", "0", "3"], ["UK", "1", "0", "1", "2"]] },
            walkthrough: [
              { lines: [2, 4], md: "Each `FILTER` counts only its shipper's rows inside the country group." },
              { lines: [7, 7], md: "One output row per country." },
            ],
          },
        },
        { type: "prose", md: "See [pivot rows to columns](/concepts/pivot-rows-to-columns) for the full pattern." },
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
            "**Thinking in cells.** SQL has no `B2`. Write the rule once for a column and it applies to every row.",
            "**Expecting rows to stay in order.** A table has no built-in order. Add `ORDER BY` whenever order matters.",
            "**Treating `NULL` like a blank or 0.** `NULL = NULL` is not true, and `NULL + 5` is `NULL`. Use `IS NULL` and `COALESCE`.",
            "**Duplicate lookups.** `VLOOKUP` returns the first match; a `JOIN` returns every match, which can multiply rows if the lookup key is not unique.",
            "**Filtering a total with `WHERE`.** Filtering on `SUM` or `COUNT` needs `HAVING`.",
          ],
        },
        {
          type: "example",
          example: {
            title: "NULL is not a blank cell",
            lang: "sql",
            code: "SELECT CASE WHEN NULL = NULL THEN 'true' ELSE 'not true' END AS null_eq_null,\n       NULL + 5 AS null_plus_5,\n       COALESCE(NULL, 0) + 5 AS coalesce_plus_5,\n       CASE WHEN NULL IS NULL THEN 'true' ELSE 'not true' END AS null_is_null;",
            run: "pglite",
            output: { kind: "table", columns: ["null_eq_null", "null_plus_5", "coalesce_plus_5", "null_is_null"], rows: [["not true", null, "5", "true"]] },
            walkthrough: [
              { lines: [1, 2], md: "`NULL = NULL` is unknown, not true; `NULL + 5` stays NULL (Excel would treat a blank as 0)." },
              { lines: [3, 4], md: "`COALESCE` turns NULL into 0 first; `IS NULL` is the test that works." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "A non-unique lookup key multiplies rows",
            lang: "sql",
            setup: "CREATE TABLE products (product_id int, product_name text, supplier_id int);\nCREATE TABLE suppliers (supplier_id int, company_name text);\nINSERT INTO products VALUES (1, 'Chai', 1), (2, 'Tofu', 9);\nINSERT INTO suppliers VALUES (1, 'Exotic Liquids'), (1, 'Exotic Liquids Ltd'), (2, 'Tokyo Traders');",
            code: "SELECT p.product_name, s.company_name AS supplier\nFROM products p\nLEFT JOIN suppliers s ON s.supplier_id = p.supplier_id\nORDER BY p.product_id, s.company_name;",
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "supplier"], rows: [["Chai", "Exotic Liquids"], ["Chai", "Exotic Liquids Ltd"], ["Tofu", null]] },
            walkthrough: [
              { lines: [3, 3], md: "`supplier_id = 1` appears twice in `suppliers`, so Chai comes back twice. VLOOKUP would have stopped at the first match." },
            ],
          },
        },
        {
          type: "compare",
          left: { title: "Wrong: total in WHERE", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT country, COUNT(*) FROM sales WHERE COUNT(*) > 1 GROUP BY country;" }] },
          right: { title: "Right: total in HAVING", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SELECT country, COUNT(*) FROM sales GROUP BY country HAVING COUNT(*) > 1;" }] },
          verdict: "`WHERE` runs before the groups exist; PostgreSQL rejects the left query with *aggregate functions are not allowed in WHERE*.",
        },
      ],
    },
    {
      id: "when-to-use",
      heading: "When to use Excel vs SQL",
      kicker: "6",
      covers: ["When to use it vs alternatives"],
      blocks: [
        {
          type: "comparison",
          title: "Situation → better choice",
          columns: [{ title: "Better choice" }],
          rows: [
            { label: "A few thousand rows, one-off analysis", cells: ["Excel"], verdict: "neutral" },
            { label: "Hundreds of thousands of rows or more", cells: ["SQL"], verdict: "good" },
            { label: "Data refreshed from a database regularly", cells: ["SQL"], verdict: "good" },
            { label: "Combining many tables reliably", cells: ["SQL"], verdict: "good" },
            { label: "Quick charts and formatting for a meeting", cells: ["Excel, fed by a SQL query"], verdict: "neutral" },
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
        "What is the SQL equivalent of VLOOKUP?",
        "How do you do SUMIF in SQL?",
        "How do you build a pivot table in SQL?",
        "Why learn SQL if I already know Excel?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "SQL equivalent of VLOOKUP?", md: "A `JOIN`. `LEFT JOIN lookup_table ON key = key` keeps every row from the main table and brings in matching columns, with `NULL` where there is no match." },
            { title: "SUMIF in SQL?", md: "`GROUP BY` for one total per category: `SELECT category, SUM(amount) FROM t GROUP BY category`. For a single condition in one column: `SUM(amount) FILTER (WHERE condition)` or `SUM(CASE WHEN condition THEN amount END)`." },
            { title: "A pivot table in SQL?", md: "The pivot's row field goes in `GROUP BY`; write one conditional aggregate per column value with `FILTER` or `CASE WHEN`. The values field is what you `SUM` or `COUNT`." },
            { title: "Why SQL if I know Excel?", md: "SQL works directly on databases with millions of rows, is repeatable and reviewable as text, and joins many tables without fragile lookup formulas. Most analyst roles expect both." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Query = a formula that returns a whole new sheet; write the rule once per column.",
    "VLOOKUP → `LEFT JOIN` (NULL instead of `#N/A`), but a join returns **every** match.",
    "SUMIF / COUNTIF → `GROUP BY`, or `SUM(...) FILTER (WHERE ...)` for one condition.",
    "Nested IF → `CASE WHEN ... THEN ... ELSE ... END`; first true branch wins.",
    "Pivot → Rows in `GROUP BY`, one `FILTER` aggregate per column value.",
    "No built-in row order (`ORDER BY`), NULL is not blank (`COALESCE`), totals filter in `HAVING`.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
