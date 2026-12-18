import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/lessons/02-where-operators.md (/learn/where-operators). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "lesson:where-operators",
  sourceHash: "bcbf1fb68e54",
  title: "WHERE and its operators: keep only the rows you want",
  summary: "WHERE keeps the rows whose condition is true, using comparisons, AND/OR/NOT, IN, BETWEEN and LIKE/ILIKE patterns; it runs before grouping and before SELECT aliases exist.",
  author: "C4",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HC", notes: ["Content: passed. Re-run in PGlite: 7 products > 50 with stock (53.00 to 263.50), 27 customers (11/11/5), 4 ILIKE %cho% rows and the single BETWEEN match Chocolade 12.75, LIKE case claim; all code verbatim.", "Visual: passed. e2e/dual-qa-c.spec.ts on preview dist-site-c at 390 and 1280 px, light and dark, reduced motion: 200, no overflow, switcher, SVGs non-empty, no clipped SVG or HTML text, heading order, axe contrast clean, no console errors; every diagram screenshot inspected. PDF (src/test/dualQaPdfC.test.ts): all headings present, nothing outside the page, no overlaps, no blank pages. Engine-wide only: table headers wrap (E-B)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "WHERE", md: "Keeps only the rows for which a condition is **true**. A row whose condition is false **or unknown (NULL)** is dropped." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "WHERE is a row filter that runs early",
            desc: "FROM produces the table's rows. WHERE tests each row: true keeps it, false or NULL drops it. Only then do GROUP BY and SELECT run, which is why SELECT aliases do not exist yet inside WHERE.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "from", label: "FROM table", sub: "all rows", shape: "db" },
              { id: "test", label: "condition?", sub: "per row", shape: "diamond", tone: "definition" },
              { id: "keep", label: "row kept", tone: "result" },
              { id: "drop", label: "row dropped", sub: "false or NULL", tone: "warning" },
              { id: "later", label: "GROUP BY, SELECT", sub: "aliases made here" },
            ],
            edges: [
              { from: "from", to: "test" },
              { from: "test", to: "keep", label: "true" },
              { from: "test", to: "drop", label: "not true" },
              { from: "keep", to: "later" },
            ],
            steps: [
              { label: "Read every row of the table", show: ["from"] },
              { label: "Test the condition on each row", show: ["test"] },
              { label: "Only true rows survive", show: ["keep", "drop"] },
              { label: "Grouping and SELECT run afterwards", show: ["later"] },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and operators",
      kicker: "2",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "SELECT ...\nFROM table_name\nWHERE condition;",
          annotations: [{ line: 3, note: "Any expression that is true, false or NULL per row." }],
        },
        {
          type: "comparison",
          title: "The operators",
          columns: [{ title: "Meaning", tone: "definition" }],
          rows: [
            { label: "`=`, `<>`, `<`, `<=`, `>`, `>=`", cells: ["comparison"] },
            { label: "`AND`, `OR`, `NOT`", cells: ["combine conditions"] },
            { label: "`IN (a, b, c)`", cells: ["equals any value in the list"] },
            { label: "`BETWEEN a AND b`", cells: ["inclusive range: `>= a AND <= b`"] },
            { label: "`LIKE 'A%'`", cells: ["pattern: `%` any characters, `_` one character"] },
            { label: "`ILIKE`", cells: ["case-insensitive `LIKE` (PostgreSQL)"] },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples on Northwind",
      kicker: "3",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "**Comparison and AND:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT product_name, unit_price, units_in_stock\nFROM products\nWHERE unit_price > 50 AND units_in_stock > 0;",
          annotations: [{ line: 3, note: "Both tests must be true. Re-run on this site's data: 7 of 77 products, from Manjimup Dried Apples (53.00) up to Côte de Blaye (263.50); all 7 have stock." }],
        },
        { type: "prose", md: "**IN list:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT company_name, country\nFROM customers\nWHERE country IN ('Germany', 'France', 'Spain');",
          annotations: [{ line: 3, note: "Shorthand for `country = 'Germany' OR country = 'France' OR country = 'Spain'`. Re-run: 27 customers (11 Germany, 11 France, 5 Spain)." }],
        },
        { type: "prose", md: "**BETWEEN and ILIKE:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT product_name, unit_price\nFROM products\nWHERE unit_price BETWEEN 10 AND 20\n  AND product_name ILIKE '%cho%';",
          annotations: [
            { line: 3, note: "Inclusive: 10.00 and 20.00 both qualify." },
            { line: 4, note: "`%cho%` = \"cho\" anywhere, any case." },
          ],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["product_name", "unit_price"], rows: [["Teatime Chocolate Biscuits", "9.20"], ["Schoggi Schokolade", "43.90"], ["Jack's New England Clam Chowder", "9.65"], ["Chocolade", "12.75"]], highlightRows: [3], caption: "the 4 of 77 products whose name contains \"cho\" in any case" },
          ],
          op: "WHERE unit_price BETWEEN 10 AND 20 AND product_name ILIKE '%cho%'",
          opLang: "sql",
          output: { type: "table", columns: ["product_name", "unit_price"], rows: [["Chocolade", "12.75"]], tone: "result" },
          caption: "Re-run on this site's Northwind data in PGlite: 1 row. The other three match the pattern but fail the price range (9.20, 43.90, 9.65). With case-sensitive `LIKE '%cho%'`, Chocolade (capital C) would not match at all.",
        },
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
          left: { title: "Reads as", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "a OR b AND c   -- a OR (b AND c)" }] },
          right: { title: "Say what you mean", tone: "result", blocks: [{ type: "code", lang: "sql", code: "(a OR b) AND c" }] },
          verdict: "`AND` binds tighter than `OR`. Mixing them without parentheses changes the answer.",
        },
        {
          type: "example",
          example: {
            title: "Same three values, two answers",
            lang: "sql",
            code: "SELECT TRUE OR FALSE AND FALSE   AS no_parens,\n       (TRUE OR FALSE) AND FALSE AS parens;",
            run: "pglite",
            output: { kind: "table", columns: ["no_parens", "parens"], rows: [["true", "false"]] },
            walkthrough: [
              { lines: [1, 1], md: "`FALSE AND FALSE` runs first, so this is `TRUE OR FALSE` = true." },
              { lines: [2, 2], md: "Parentheses force the `OR` first: `TRUE AND FALSE` = false." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "BETWEEN on a timestamp vs a date",
            lang: "sql",
            code: "SELECT TIMESTAMP '1997-12-31 15:00' BETWEEN '1997-01-01' AND '1997-12-31' AS ts_dec31,\n       DATE '1997-12-31'            BETWEEN '1997-01-01' AND '1997-12-31' AS date_dec31;",
            run: "pglite",
            output: { kind: "table", columns: ["ts_dec31", "date_dec31"], rows: [["false", "true"]] },
            walkthrough: [
              { lines: [1, 1], md: "On a timestamp, `'1997-12-31'` means midnight; 15:00 that day is past the upper end." },
              { lines: [2, 2], md: "On a date, both ends are included." },
            ],
          },
        },
        {
          type: "comparison",
          title: "Two more traps",
          columns: [{ title: "Wrong", tone: "warning" }, { title: "Right", tone: "result" }],
          rows: [
            { label: "Missing values", cells: ["`= NULL` never matches", "`IS NULL` (see [the NULLs lesson](/learn/nulls))"] },
            { label: "Case", cells: ["`LIKE` is case-sensitive in PostgreSQL", "`ILIKE`, or `lower(col) LIKE ...`"] },
          ],
        },
      ],
    },
    {
      id: "exercises",
      heading: "Exercises",
      kicker: "5",
      covers: ["Exercises"],
      blocks: [
        { type: "prose", md: "The lesson's four practice prompts, each with its solution as printed in the lesson. Try them in the lesson's editor at [/learn/where-operators](/learn/where-operators) first." },
        { type: "steps", items: [{ title: "1. Products priced between 20 and 30 inclusive." }] },
        { type: "code", lang: "sql", code: "SELECT product_name, unit_price FROM products WHERE unit_price BETWEEN 20 AND 30;", caption: "Solution (from the lesson)" },
        { type: "steps", items: [{ title: "2. Customers in the UK or USA." }] },
        { type: "code", lang: "sql", code: "SELECT company_name, country FROM customers WHERE country IN ('UK', 'USA');", caption: "Solution (from the lesson)" },
        { type: "steps", items: [{ title: "3. Product names starting with C, any case." }] },
        { type: "code", lang: "sql", code: "SELECT product_name FROM products WHERE product_name ILIKE 'c%';", caption: "Solution (from the lesson)" },
        { type: "steps", items: [{ title: "4. Discontinued products still in stock." }] },
        { type: "code", lang: "sql", code: "SELECT product_name, units_in_stock FROM products WHERE discontinued AND units_in_stock > 0;", caption: "Solution (from the lesson). `discontinued` is a boolean, so it is a condition on its own." },
      ],
    },
  ],
  takeaways: [
    "`WHERE` keeps rows whose condition is true; false and NULL rows are dropped.",
    "It runs before grouping and before `SELECT` aliases exist.",
    "`IN (...)` = any value in the list; `BETWEEN a AND b` includes both ends.",
    "`AND` binds tighter than `OR`: add parentheses.",
    "`LIKE` is case-sensitive (`%` many, `_` one character); use `ILIKE` to ignore case.",
    "`= NULL` never matches: use `IS NULL`.",
  ],
  omittedCode: [
    { index: 4, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 5, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 6, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 7, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
  ],
});
