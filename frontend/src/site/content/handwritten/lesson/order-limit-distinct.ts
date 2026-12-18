import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/lessons/03-order-limit-distinct.md (/learn/order-limit-distinct). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "lesson:order-limit-distinct",
  sourceHash: "d9a91ebaf559",
  title: "ORDER BY, LIMIT/OFFSET and DISTINCT: sort, slice, de-duplicate",
  summary: "Rows have no natural order: ORDER BY defines one, LIMIT and OFFSET take a slice of it, DISTINCT drops duplicate rows and PostgreSQL's DISTINCT ON keeps the first row per group.",
  author: "C4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HC", notes: ["Content: passed. Re-run in PGlite: top 5 prices, page 2 BSBEV..ERNSH, 91 customers/21 countries, 16 supplier countries, DISTINCT ON 8 rows, 11th/12th tie at 43.90; flow order DISTINCT, ORDER BY, OFFSET, LIMIT correct; all code verbatim.", "Visual: passed. e2e/dual-qa-c.spec.ts on preview dist-site-c at 390 and 1280 px, light and dark, reduced motion: 200, no overflow, switcher, SVGs non-empty, no clipped SVG or HTML text, heading order, axe contrast clean, no console errors; every diagram screenshot inspected. PDF (src/test/dualQaPdfC.test.ts): all headings present, nothing outside the page, no overlaps, no blank pages. Engine-wide only: table headers wrap (E-B)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Order is something you ask for", md: "Rows have **no natural order**. `ORDER BY` defines one, `LIMIT` / `OFFSET` take a **slice** of it, and `DISTINCT` drops **duplicate rows**." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Sort first, then slice",
            desc: "Result rows are de-duplicated by DISTINCT, sorted by ORDER BY, then OFFSET skips rows from the top and LIMIT keeps the next n. A slice without a sort is a slice of an arbitrary order.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "rows", label: "result rows", sub: "no natural order", shape: "db" },
              { id: "dist", label: "DISTINCT", sub: "drop duplicate rows" },
              { id: "sort", label: "ORDER BY", sub: "defines the order", tone: "definition" },
              { id: "skip", label: "OFFSET 20", sub: "skip 20 rows", tone: "warning" },
              { id: "take", label: "LIMIT 10", sub: "keep the next 10", tone: "result" },
            ],
            edges: [
              { from: "rows", to: "dist" },
              { from: "dist", to: "sort" },
              { from: "sort", to: "skip" },
              { from: "skip", to: "take" },
            ],
            steps: [
              { label: "Start from the unordered rows", show: ["rows"] },
              { label: "Remove duplicate rows", show: ["dist"] },
              { label: "Sort them", show: ["sort"] },
              { label: "Skip, then take a page", show: ["skip", "take"] },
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
          code: "SELECT DISTINCT col1, col2\nFROM t\nORDER BY col1 DESC, col2 ASC\nLIMIT 10 OFFSET 20;",
          annotations: [
            { line: 1, note: "`DISTINCT` applies to the whole `(col1, col2)` row." },
            { line: 3, note: "`ASC` is the default. Later keys break ties of earlier ones. You can also order by an alias or a position (`ORDER BY 2`), though names are clearer." },
            { line: 4, note: "Skip 20 rows, return the next 10: rows 21 to 30." },
          ],
        },
        {
          type: "comparison",
          title: "Where NULLs sort in PostgreSQL",
          columns: [{ title: "Default" }, { title: "Override", tone: "advanced" }],
          rows: [
            { label: "`ASC`", cells: ["NULLs **last**", "`NULLS FIRST`"] },
            { label: "`DESC`", cells: ["NULLs **first**", "`NULLS LAST`"] },
          ],
        },
        {
          type: "example",
          example: {
            title: "NULLs last ascending, first descending",
            lang: "sql",
            setup: "CREATE TABLE t (v int);\nINSERT INTO t VALUES (3), (NULL), (1);",
            code: "SELECT (SELECT string_agg(coalesce(v::text, 'NULL'), ' ' ORDER BY v ASC)  FROM t) AS asc_order,\n       (SELECT string_agg(coalesce(v::text, 'NULL'), ' ' ORDER BY v DESC) FROM t) AS desc_order,\n       (SELECT string_agg(coalesce(v::text, 'NULL'), ' ' ORDER BY v DESC NULLS LAST) FROM t) AS desc_nulls_last;",
            run: "pglite",
            output: { kind: "table", columns: ["asc_order", "desc_order", "desc_nulls_last"], rows: [["1 3 NULL", "NULL 3 1", "3 1 NULL"]] },
            walkthrough: [
              { lines: [1, 1], md: "Ascending: NULL goes last." },
              { lines: [2, 2], md: "Descending: NULL goes first." },
              { lines: [3, 3], md: "`NULLS LAST` overrides the default." },
            ],
          },
        },
        { type: "margin", tone: "advanced", md: "`DISTINCT ON (expr)` (PostgreSQL) keeps the **first row per group** according to `ORDER BY`." },
      ],
    },
    {
      id: "examples",
      heading: "Examples on Northwind",
      kicker: "3",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "**Top 5 most expensive products:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT product_name, unit_price\nFROM products\nORDER BY unit_price DESC, product_name\nLIMIT 5;",
          annotations: [{ line: 3, note: "`product_name` is the tie-breaker." }],
        },
        { type: "table", columns: ["product_name", "unit_price"], rows: [["Côte de Blaye", "263.50"], ["Thüringer Rostbratwurst", "123.79"], ["Mishi Kobe Niku", "97.00"], ["Sir Rodney's Marmalade", "81.00"], ["Carnarvon Tigers", "62.50"]], tone: "result", caption: "Re-run on this site's Northwind data in PGlite: all 5 rows." },
        { type: "prose", md: "**Second page of 10 customers:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT customer_id, company_name\nFROM customers\nORDER BY customer_id\nLIMIT 10 OFFSET 10;",
          annotations: [{ line: 4, note: "Page 2 = skip page 1 (10 rows), take 10. Page n: `OFFSET (n - 1) * 10`." }],
        },
        {
          type: "dataframe",
          name: "customers ORDER BY customer_id (91 rows)",
          columns: ["customer_id", "company_name"],
          index: [1, "…", 11, 12, "…", 20, "…"],
          rows: [["ALFKI", "Alfreds Futterkiste"], ["…", "…"], ["BSBEV", "B's Beverages"], ["CACTU", "Cactus Comidas para llevar"], ["…", "…"], ["ERNSH", "Ernst Handel"], ["…", "…"]],
          highlight: { rows: [2, 3, 4, 5], tone: "result" },
          caption: "Re-run on this site's data: `OFFSET 10` skips positions 1 to 10; `LIMIT 10` returns positions 11 (BSBEV) to 20 (ERNSH). Elided rows shown as …",
        },
        { type: "prose", md: "**Distinct countries, and the cheapest product per category:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT DISTINCT country FROM customers ORDER BY country;\n\nSELECT DISTINCT ON (category_id) category_id, product_name, unit_price\nFROM products\nORDER BY category_id, unit_price, product_name;",
          annotations: [
            { line: 1, note: "91 customers, 21 distinct countries (re-run)." },
            { line: 3, note: "One row per `category_id`: the **first** one in the `ORDER BY` order." },
            { line: 5, note: "`ORDER BY` must start with the `DISTINCT ON` expression; then cheapest first, name as tie-breaker." },
          ],
        },
        { type: "table", columns: ["category_id", "product_name", "unit_price"], rows: [[1, "Guaraná Fantástica", "4.50"], [2, "Aniseed Syrup", "10.00"], [3, "Teatime Chocolate Biscuits", "9.20"], [4, "Geitost", "2.50"], [5, "Filo Mix", "7.00"], [6, "Tourtière", "7.45"], [7, "Longlife Tofu", "10.00"], [8, "Konbu", "6.00"]], tone: "result", caption: "Re-run of the `DISTINCT ON` query on this site's Northwind data in PGlite: 8 rows, one per category." },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "4",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Arbitrary rows", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT product_name FROM products LIMIT 5;" }] },
          right: { title: "A defined top 5", tone: "result", blocks: [{ type: "code", lang: "sql", code: "... ORDER BY unit_price DESC, product_name LIMIT 5;" }] },
          verdict: "`LIMIT` without `ORDER BY` returns arbitrary rows. With ties on the sort key, `LIMIT` may cut between them unpredictably: add a tie-breaker. On this site's data, the 11th and 12th most expensive products (Schoggi Schokolade, Vegie-spread) both cost 43.90.",
        },
        { type: "callout", tone: "warning", title: "DISTINCT is per row", md: "`DISTINCT` applies to the **whole row**, not just the first column." },
        {
          type: "example",
          example: {
            title: "DISTINCT keeps each different (country, city) pair",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text, country text, city text);\nINSERT INTO customers VALUES ('A', 'Mexico', 'México D.F.'), ('B', 'Mexico', 'México D.F.'), ('C', 'UK', 'London'), ('D', 'UK', 'Cowes');",
            code: "SELECT DISTINCT country, city\nFROM customers\nORDER BY country, city;",
            run: "pglite",
            output: { kind: "table", columns: ["country", "city"], rows: [["Mexico", "México D.F."], ["UK", "Cowes"], ["UK", "London"]] },
            walkthrough: [
              { lines: [1, 1], md: "The two Mexico rows are identical pairs and collapse to one; UK appears twice because its cities differ." },
              { lines: [3, 3], md: "Sorted by country, then city." },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "Large `OFFSET` values are slow: the database still reads all the skipped rows." },
      ],
    },
    {
      id: "exercises",
      heading: "Exercises",
      kicker: "5",
      covers: ["Exercises"],
      blocks: [
        { type: "prose", md: "The lesson's three practice prompts, each with its solution as printed in the lesson. The lesson checks the row order (`orderBy`) for all three. Try them at [/learn/order-limit-distinct](/learn/order-limit-distinct) first." },
        { type: "steps", items: [{ title: "1. The 5 most expensive products with their unit price." }] },
        { type: "code", lang: "sql", code: "SELECT product_name, unit_price FROM products ORDER BY unit_price DESC, product_name LIMIT 5;", caption: "Solution (from the lesson)" },
        { type: "steps", items: [{ title: "2. Each distinct supplier country, A to Z." }] },
        { type: "code", lang: "sql", code: "SELECT DISTINCT country FROM suppliers ORDER BY country;", caption: "Solution (from the lesson). Re-run: 16 countries." },
        { type: "steps", items: [{ title: "3. Products 11 to 20 by product_name." }] },
        { type: "code", lang: "sql", code: "SELECT product_id, product_name FROM products ORDER BY product_name LIMIT 10 OFFSET 10;", caption: "Solution (from the lesson)" },
      ],
    },
  ],
  takeaways: [
    "No `ORDER BY`, no defined order: `LIMIT` alone returns arbitrary rows.",
    "Add a tie-breaker column so `LIMIT` never cuts between tied rows unpredictably.",
    "`LIMIT n OFFSET m` skips m rows, returns n; large offsets still read every skipped row.",
    "PostgreSQL: NULLs last in `ASC`, first in `DESC`; override with `NULLS FIRST` / `NULLS LAST`.",
    "`DISTINCT` de-duplicates whole rows; `DISTINCT ON (expr)` keeps the first row per group by `ORDER BY`.",
  ],
  omittedCode: [
    { index: 4, reason: "Exercise fence (prompt, orderBy check + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the metadata lines are not code." },
    { index: 5, reason: "Exercise fence (prompt, orderBy check + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the metadata lines are not code." },
    { index: 6, reason: "Exercise fence (prompt, orderBy check + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the metadata lines are not code." },
  ],
});
