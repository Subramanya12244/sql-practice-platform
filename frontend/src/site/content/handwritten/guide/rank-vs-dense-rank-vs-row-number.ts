import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/concepts/rank-vs-dense-rank-vs-row-number.md (/concepts/rank-vs-dense-rank-vs-row-number). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:rank-vs-dense-rank-vs-row-number",
  sourceHash: "1792b6552f79",
  title: "RANK vs DENSE_RANK vs ROW_NUMBER",
  summary: "ROW_NUMBER, RANK and DENSE_RANK number rows in a chosen order and differ only on ties: ROW_NUMBER is always unique, RANK shares the number and then skips, DENSE_RANK shares it without skipping.",
  author: "C2b",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["Content: changes-requested. interview 'RANK vs DENSE_RANK?' (:235) says 'RANK then skips as many numbers as there were tied rows (1, 2, 2, 4)'. Its own example disproves it: 2 tied rows skip one number (3); the gap is tie size minus 1 (next rank = tied rank + tie size). The sheet copied a source error (rank-vs-dense-rank-vs-row-number.md:108; converter rule 6 says do not copy it). Fix: 'RANK then jumps past the tied rows (1, 2, 2, 4)'. The comparison cell 'Skips by tie size' (:106, from source :59) is ambiguous; make it 'gap = tie size - 1'. Lead: log as a source issue.", "Everything else checked: LIMIT 12 OFFSET 8 re-run matches printed rows 9-16 incl. the 43.90 tie (11/11 then 13/12) and the 38.00 tie (15/15/14); code verbatim; links exist. Optional: line 83 'same rows' (query returns 12 rows; the guide prints 8); the transform op (:32) omits the player tiebreaker.", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 10 pages, title and all 9 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-B the 8x5 DataFrame squeezes product names letter by letter (Scho/ggi/Scho/kola/de).", "X4: fixed interview RANK wording (jumps past tied rows) and comparison cell \"Gap = tie size - 1\"", "HP1 re-check: interview now says RANK jumps past the tied rows (1, 2, 2, 4); comparison cell 'Gap = tie size - 1'. Skipped optional items do not block: line 83 'same rows' is true for the 8 printed rows 9-16; the transform op without a tiebreaker is a summary label. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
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
            { term: "ROW_NUMBER", md: "Always unique: 1, 2, 3, 4. Ties get different numbers.", tone: "definition" },
            { term: "RANK", md: "Ties share a number, then it **skips**: 1, 2, 2, 4.", tone: "warning" },
            { term: "DENSE_RANK", md: "Ties share a number, **no skip**: 1, 2, 2, 3.", tone: "result" },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["player", "points"], rows: [["Ana", 90], ["Ben", 80], ["Cal", 80], ["Dee", 70], ["Eve", 60]], caption: "Ben and Cal tie" }],
          op: "ROW_NUMBER · RANK · DENSE_RANK  OVER (ORDER BY points DESC)",
          opLang: "sql",
          output: { type: "table", columns: ["player", "points", "row_num", "rnk", "dense_rnk"], rows: [["Ana", "90", "1", "1", "1"], ["Ben", "80", "2", "2", "2"], ["Cal", "80", "3", "2", "2"], ["Dee", "70", "4", "4", "3"], ["Eve", "60", "5", "5", "4"]], highlightRows: [1, 2], tone: "result" },
          caption: "Real result of the example below (PGlite). After the tie, `rnk` jumps to 4 while `dense_rnk` continues at 3.",
        },
        {
          type: "example",
          example: {
            title: "All three on one tie",
            lang: "sql",
            setup: "CREATE TABLE scores (player text, points int);\nINSERT INTO scores VALUES ('Ana', 90), ('Ben', 80), ('Cal', 80), ('Dee', 70), ('Eve', 60);",
            code: "SELECT player, points,\n       ROW_NUMBER() OVER (ORDER BY points DESC, player) AS row_num,\n       RANK()       OVER (ORDER BY points DESC)         AS rnk,\n       DENSE_RANK() OVER (ORDER BY points DESC)         AS dense_rnk\nFROM scores\nORDER BY points DESC, player;",
            run: "pglite",
            output: { kind: "table", columns: ["player", "points", "row_num", "rnk", "dense_rnk"], rows: [["Ana", "90", "1", "1", "1"], ["Ben", "80", "2", "2", "2"], ["Cal", "80", "3", "2", "2"], ["Dee", "70", "4", "4", "3"], ["Eve", "60", "5", "5", "4"]] },
            walkthrough: [
              { lines: [2, 2], md: "`player` as tiebreaker makes the row numbers repeatable." },
              { lines: [3, 4], md: "1, 2, 2, 4, 5 versus 1, 2, 2, 3, 4." },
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
          code: "SELECT col,\n       ROW_NUMBER() OVER (PARTITION BY grp ORDER BY metric DESC) AS row_num,\n       RANK()       OVER (PARTITION BY grp ORDER BY metric DESC) AS rnk,\n       DENSE_RANK() OVER (PARTITION BY grp ORDER BY metric DESC) AS dense_rnk\nFROM some_table;",
          annotations: [
            { line: 2, note: "`PARTITION BY` is optional: numbering restarts per group." },
            { line: 3, note: "`ORDER BY` inside `OVER` is required for meaningful ranks." },
          ],
        },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: products by price",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** rank products by unit price, most expensive first, and compare the three functions." },
        {
          type: "code", lang: "sql",
          code: "SELECT product_name,\n       unit_price,\n       ROW_NUMBER() OVER (ORDER BY unit_price DESC) AS row_num,\n       RANK()       OVER (ORDER BY unit_price DESC) AS rnk,\n       DENSE_RANK() OVER (ORDER BY unit_price DESC) AS dense_rnk\nFROM products\nORDER BY unit_price DESC, product_name\nLIMIT 12 OFFSET 8;",
          annotations: [{ line: 8, note: "Skip the 8 priciest; the printed table shows rows 9–16." }],
        },
        { type: "prose", md: "**Illustrative result, rows 9–16** (the guide labels it illustrative; re-running it on the site's Northwind data gave the same rows):", tone: "warning" },
        {
          type: "dataframe",
          columns: ["product_name", "unit_price", "row_num", "rnk", "dense_rnk"],
          rows: [["Ipoh Coffee", "46.00", 9, 9, 9], ["Rössle Sauerkraut", "45.60", 10, 10, 10], ["Schoggi Schokolade", "43.90", 11, 11, 11], ["Vegie-spread", "43.90", 12, 11, 11], ["Northwoods Cranberry Sauce", "40.00", 13, 13, 12], ["Alice Mutton", "39.00", 14, 14, 13], ["Gnocchi di nonna Alice", "38.00", 15, 15, 14], ["Queso Manchego La Pastora", "38.00", 16, 15, 14]],
          highlight: { rows: [2, 3, 4], tone: "warning" },
          caption: "The 43.90 tie: both get `rnk` 11, so the next product jumps to 13; `dense_rnk` continues at 12; `row_num` ignores the tie (11, 12).",
        },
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
          type: "comparison",
          title: "The three functions on ties",
          columns: [{ title: "Tied rows" }, { title: "After a tie" }, { title: "Max value" }],
          rows: [
            { label: "`ROW_NUMBER()`", cells: ["Different numbers (arbitrary order)", "+1", "Row count"] },
            { label: "`RANK()`", cells: ["Same number", "Gap = tie size - 1", "Row count"] },
            { label: "`DENSE_RANK()`", cells: ["Same number", "+1", "Number of distinct values"] },
          ],
        },
        {
          type: "bullets", style: "arrow",
          items: [
            "`RANK` = \"how many rows are strictly ahead of me, plus one\": sports-league ranking (1, 2, 2, 4).",
            "`DENSE_RANK` = \"which distinct value level am I on\": what \"second highest price\" needs (see [Nth highest value](/concepts/nth-highest-value)).",
            "`ROW_NUMBER` = a position: \"exactly one row per group\" and pagination.",
          ],
        },
        { type: "callout", tone: "warning", title: "Tied rows under ROW_NUMBER", md: "Their order is not guaranteed: add a unique tiebreaker for stable results." },
        {
          type: "code", lang: "sql",
          code: "SELECT product_name, unit_price,\n       ROW_NUMBER() OVER (ORDER BY unit_price DESC, product_id) AS row_num\nFROM products;",
          annotations: [{ line: 2, note: "`product_id` is unique, so ties always break the same way." }],
        },
        { type: "callout", tone: "definition", title: "Ranking within groups", md: "Add `PARTITION BY` and each function **restarts at 1** for every group. Below: top two price levels per category." },
        {
          type: "code", lang: "sql",
          code: "SELECT category_id, product_name, unit_price, dense_rnk\nFROM (\n    SELECT category_id, product_name, unit_price,\n           DENSE_RANK() OVER (PARTITION BY category_id ORDER BY unit_price DESC) AS dense_rnk\n    FROM products\n) t\nWHERE dense_rnk <= 2\nORDER BY category_id, dense_rnk, product_name;",
          annotations: [
            { line: 4, note: "Rank inside each category." },
            { line: 7, note: "Filter outside: a window cannot be used in the same level's `WHERE`." },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["category_id", "product_name", "unit_price"], rows: [[1, "Cote de Blaye", "263.50"], [1, "Ipoh Coffee", "46.00"], [1, "Chang", "19.00"], [1, "Chai", "18.00"], [2, "Vegie-spread", "43.90"], [2, "Gula Malacca", "19.45"], [2, "Genen Shouyu", "15.50"], [2, "Aniseed Syrup", "10.00"]] }],
          op: "ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY unit_price DESC)",
          opLang: "sql",
          output: { type: "table", columns: ["category_id", "product_name", "unit_price", "row_num"], rows: [["1", "Cote de Blaye", "263.50", "1"], ["1", "Ipoh Coffee", "46.00", "2"], ["1", "Chang", "19.00", "3"], ["1", "Chai", "18.00", "4"], ["2", "Vegie-spread", "43.90", "1"], ["2", "Gula Malacca", "19.45", "2"], ["2", "Genen Shouyu", "15.50", "3"], ["2", "Aniseed Syrup", "10.00", "4"]], highlightRows: [0, 4], tone: "result" },
          caption: "Real result of the example below (PGlite). The numbering restarts at 1 where category 2 begins.",
        },
        {
          type: "example",
          example: {
            title: "Partitions restart the numbering",
            lang: "sql",
            setup: "CREATE TABLE products (product_name text, category_id int, unit_price numeric);\nINSERT INTO products VALUES\n  ('Cote de Blaye', 1, 263.50), ('Ipoh Coffee', 1, 46.00), ('Chang', 1, 19.00), ('Chai', 1, 18.00),\n  ('Vegie-spread', 2, 43.90), ('Gula Malacca', 2, 19.45), ('Genen Shouyu', 2, 15.50), ('Aniseed Syrup', 2, 10.00);",
            code: "SELECT category_id, product_name, unit_price,\n       ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY unit_price DESC) AS row_num\nFROM products\nORDER BY category_id, row_num;",
            run: "pglite",
            output: { kind: "table", columns: ["category_id", "product_name", "unit_price", "row_num"], rows: [["1", "Cote de Blaye", "263.50", "1"], ["1", "Ipoh Coffee", "46.00", "2"], ["1", "Chang", "19.00", "3"], ["1", "Chai", "18.00", "4"], ["2", "Vegie-spread", "43.90", "1"], ["2", "Gula Malacca", "19.45", "2"], ["2", "Genen Shouyu", "15.50", "3"], ["2", "Aniseed Syrup", "10.00", "4"]] },
            walkthrough: [{ lines: [2, 2], md: "Each category is numbered on its own, most expensive first." }],
          },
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
            title: "\"Top 3 prices\" with a tie at third place",
            lang: "sql",
            setup: "CREATE TABLE products (product_name text, unit_price numeric);\nINSERT INTO products VALUES ('A', 50), ('B', 40), ('C', 30), ('D', 30);",
            code: "SELECT 'ROW_NUMBER <= 3' AS filter, string_agg(product_name, ', ' ORDER BY product_name) AS kept\nFROM (SELECT product_name, ROW_NUMBER() OVER (ORDER BY unit_price DESC, product_name) AS r FROM products) t WHERE r <= 3\nUNION ALL\nSELECT 'RANK <= 3', string_agg(product_name, ', ' ORDER BY product_name)\nFROM (SELECT product_name, RANK() OVER (ORDER BY unit_price DESC) AS r FROM products) t WHERE r <= 3\nUNION ALL\nSELECT 'DENSE_RANK <= 3', string_agg(product_name, ', ' ORDER BY product_name)\nFROM (SELECT product_name, DENSE_RANK() OVER (ORDER BY unit_price DESC) AS r FROM products) t WHERE r <= 3;",
            run: "pglite",
            output: { kind: "table", columns: ["filter", "kept"], rows: [["ROW_NUMBER <= 3", "A, B, C"], ["RANK <= 3", "A, B, C, D"], ["DENSE_RANK <= 3", "A, B, C, D"]] },
            walkthrough: [
              { lines: [1, 2], md: "C and D tie at 30: `ROW_NUMBER` silently drops D." },
              { lines: [4, 8], md: "`RANK` and `DENSE_RANK` keep everyone tied at the cut-off." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "A NULL takes rank 1 in DESC order",
            lang: "sql",
            setup: "CREATE TABLE scores (player text, points int);\nINSERT INTO scores VALUES ('Ana', 90), ('Ben', NULL), ('Cal', 70);",
            code: "SELECT player, points,\n       RANK() OVER (ORDER BY points DESC)            AS rnk,\n       RANK() OVER (ORDER BY points DESC NULLS LAST) AS rnk_nulls_last\nFROM scores\nORDER BY player;",
            run: "pglite",
            output: { kind: "table", columns: ["player", "points", "rnk", "rnk_nulls_last"], rows: [["Ana", "90", "2", "1"], ["Ben", null, "1", "3"], ["Cal", "70", "3", "2"]] },
            walkthrough: [{ lines: [2, 3], md: "PostgreSQL sorts NULLs first in `DESC`: Ben (no points) ranks 1 unless `NULLS LAST`." }],
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**`RANK` for \"Nth distinct value\"**: after a tie, rank 2 may not exist (1, 1, 3). `DENSE_RANK` guarantees consecutive levels.",
            "**Assuming `ROW_NUMBER` is deterministic**: without a unique tiebreaker, reruns can swap tied rows.",
            "**Wrong sort direction**: `ORDER BY metric` ranks the smallest first. Highest-first needs `DESC`.",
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
          title: "Pick the function by the question",
          columns: [{ title: "Use", tone: "result" }],
          rows: [
            { label: "Exactly N rows per group", cells: ["`ROW_NUMBER`"] },
            { label: "Top N including everyone tied at the cut-off", cells: ["`RANK` (may return more than N rows)"] },
            { label: "Nth distinct value / top N distinct levels", cells: ["`DENSE_RANK`"] },
            { label: "Buckets such as quartiles", cells: ["`NTILE(4)`, as in [Customer Revenue Quartiles](/questions/q155-customer-revenue-quartiles)"] },
            { label: "Relative position 0–1", cells: ["`PERCENT_RANK()`, as in [Employee Revenue Percentile Rank](/questions/q157-employee-revenue-percentile-rank)"] },
          ],
          note: "Filtering by rank per group: [Top N per group](/concepts/top-n-per-group).",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What is the difference between RANK and DENSE_RANK?",
        "When would you use ROW_NUMBER instead of RANK?",
        "Which ranking function finds the second highest value?",
        "Can these functions be used without ORDER BY?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "RANK vs DENSE_RANK?", md: "Both give tied rows the same rank. `RANK` then jumps past the tied rows (1, 2, 2, 4); `DENSE_RANK` continues with the next integer (1, 2, 2, 3)." },
            { title: "ROW_NUMBER instead of RANK?", md: "When you need exactly one row per position: deduplicating, latest order per customer, pagination. It never duplicates, but breaks ties arbitrarily unless you add a tiebreaker." },
            { title: "Which finds the second highest value?", md: "`DENSE_RANK` filtered to 2: it counts distinct values, so a tie at the top cannot make rank 2 disappear as it can with `RANK`." },
            { title: "Without ORDER BY?", md: "PostgreSQL allows `ROW_NUMBER() OVER ()`, but the numbering is arbitrary. `RANK` and `DENSE_RANK` without `ORDER BY` give every row rank 1. Always specify an order." },
          ],
        },
        {
          type: "example",
          example: {
            title: "RANK and DENSE_RANK with an empty OVER ()",
            lang: "sql",
            setup: "CREATE TABLE scores (player text, points int);\nINSERT INTO scores VALUES ('Ana', 90), ('Ben', 80), ('Cal', 70);",
            code: "SELECT player,\n       RANK()       OVER () AS rnk_no_order,\n       DENSE_RANK() OVER () AS dense_no_order\nFROM scores\nORDER BY player;",
            run: "pglite",
            output: { kind: "table", columns: ["player", "rnk_no_order", "dense_no_order"], rows: [["Ana", "1", "1"], ["Ben", "1", "1"], ["Cal", "1", "1"]] },
            walkthrough: [{ lines: [2, 3], md: "With no `ORDER BY`, every row is a peer of every other: all rank 1." }],
          },
        },
      ],
    },
  ],
  takeaways: [
    "They differ only on ties: `ROW_NUMBER` 1 2 3 4 · `RANK` 1 2 2 4 · `DENSE_RANK` 1 2 2 3.",
    "`ROW_NUMBER` for exactly N rows; add a unique tiebreaker so it is repeatable.",
    "`RANK` for top N with everyone tied at the cut-off.",
    "`DENSE_RANK` for the Nth distinct value.",
    "`PARTITION BY` restarts numbering per group; filter the rank in an outer query.",
    "Always `ORDER BY` inside `OVER`, `DESC` for highest first, and mind NULLs in `DESC`.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
