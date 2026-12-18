import { defineHandwrittenNote } from "../../../lib/dual/types";

const EMP_SETUP = "CREATE TABLE emp (name text, salary int);\nINSERT INTO emp VALUES ('Ann', 300), ('Bob', 300), ('Cy', 200), ('Di', 100);";

/** Handwritten counterpart of content/concepts/nth-highest-value.md (/concepts/nth-highest-value). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:nth-highest-value",
  sourceHash: "ff49d844c413",
  title: "Second (Nth) highest value",
  summary: "The Nth highest value is the Nth largest distinct value; DENSE_RANK, DISTINCT with OFFSET and a MAX-below-MAX subquery all find it, and they differ on ties, any N, per-group use and what they return when there is no answer.",
  author: "C2b",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H4r", notes: ["Content: passed. Top 5 distinct prices 263.50, 123.79, 97.00, 81.00, 62.50; all three methods return Thüringer Rostbratwurst 123.79, as printed. '77 rows, some tied' true (62 distinct prices). ROW_NUMBER/RANK/DENSE_RANK and empty-vs-NULL demos correct. Optional: Method 1 result table (:87) has no provenance label of its own; the per-category setup (:148) changes Genen Shouyu's price (15.50 in Northwind) to force a tie; the source link to /concepts/rank-vs-dense-rank-vs-row-number (nth-highest-value.md:103) is dropped.", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 10 pages, title and all 9 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-B header dense_r/nk."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "\"Second highest salary\"", md: "Return the Nth largest **distinct** value of a column, and handle **ties** and **missing values** correctly. The guide uses `products.unit_price` as the salary stand-in." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["name", "salary"], rows: [["Ann", 300], ["Bob", 300], ["Cy", 200], ["Di", 100]], caption: "a tie at the top" }],
          op: "ROW_NUMBER · RANK · DENSE_RANK  OVER (ORDER BY salary DESC)",
          opLang: "sql",
          output: { type: "table", columns: ["name", "salary", "row_num", "rnk", "dense_rnk"], rows: [["Ann", "300", "1", "1", "1"], ["Bob", "300", "2", "1", "1"], ["Cy", "200", "3", "3", "2"], ["Di", "100", "4", "4", "3"]], highlightRows: [2], tone: "result" },
          caption: "Real result of the example below (PGlite). The second highest **value** is 200: only `dense_rnk = 2` points at it.",
        },
        {
          type: "example",
          example: {
            title: "Three numberings of a tied top",
            lang: "sql",
            setup: EMP_SETUP,
            code: "SELECT name, salary,\n       ROW_NUMBER() OVER (ORDER BY salary DESC, name) AS row_num,\n       RANK()       OVER (ORDER BY salary DESC)       AS rnk,\n       DENSE_RANK() OVER (ORDER BY salary DESC)       AS dense_rnk\nFROM emp\nORDER BY salary DESC, name;",
            run: "pglite",
            output: { kind: "table", columns: ["name", "salary", "row_num", "rnk", "dense_rnk"], rows: [["Ann", "300", "1", "1", "1"], ["Bob", "300", "2", "1", "1"], ["Cy", "200", "3", "3", "2"], ["Di", "100", "4", "4", "3"]] },
            walkthrough: [
              { lines: [2, 2], md: "Position: Bob is row 2 although he ties Ann." },
              { lines: [3, 4], md: "`RANK` jumps 1, 1, 3; `DENSE_RANK` gives consecutive value levels 1, 1, 2." },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: three methods",
      kicker: "2",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "-- 1. DENSE_RANK (any N, returns all tied rows)\nSELECT *\nFROM (\n    SELECT t.*, DENSE_RANK() OVER (ORDER BY value_col DESC) AS dr\n    FROM some_table t\n) ranked\nWHERE dr = N;\n\n-- 2. DISTINCT + OFFSET (any N, returns the value)\nSELECT DISTINCT value_col\nFROM some_table\nORDER BY value_col DESC\nOFFSET N - 1 LIMIT 1;\n\n-- 3. MAX below MAX (N = 2 only)\nSELECT MAX(value_col)\nFROM some_table\nWHERE value_col < (SELECT MAX(value_col) FROM some_table);",
          annotations: [
            { line: 4, note: "Rank in a subquery: a window cannot be filtered in the same `WHERE`." },
            { line: 10, note: "`DISTINCT` makes it the Nth **value**, not the Nth row." },
            { line: 13, note: "Skip N − 1, take 1." },
            { line: 18, note: "Largest value strictly below the top." },
          ],
        },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: second highest unit price",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** which product has the second highest unit price? First, the top distinct prices for reference:" },
        {
          type: "code", lang: "sql",
          code: "SELECT DISTINCT unit_price\nFROM products\nORDER BY unit_price DESC\nLIMIT 5;",
        },
        { type: "prose", md: "**Results as printed in the guide** (same rows when re-run on the site's Northwind data):" },
        { type: "array", name: "distinct unit_price, highest first", values: [263.5, 123.79, 97, 81, 62.5], highlight: { cells: [[1]], tone: "result" }, caption: "263.50 · **123.79** · 97.00 · 81.00 · 62.50: the second value is the answer." },
        { type: "prose", md: "**Method 1: DENSE_RANK**" },
        {
          type: "code", lang: "sql",
          code: "SELECT product_name, unit_price\nFROM (\n    SELECT product_name, unit_price,\n           DENSE_RANK() OVER (ORDER BY unit_price DESC) AS dr\n    FROM products\n) t\nWHERE dr = 2;",
          annotations: [{ line: 7, note: "Every product on the second price level (ties included)." }],
        },
        { type: "table", columns: ["product_name", "unit_price"], rows: [["Thüringer Rostbratwurst", "123.79"]], tone: "result" },
        { type: "prose", md: "**Method 2: DISTINCT with OFFSET**, returns `123.79`:" },
        {
          type: "code", lang: "sql",
          code: "SELECT DISTINCT unit_price\nFROM products\nORDER BY unit_price DESC\nOFFSET 1 LIMIT 1;",
        },
        { type: "prose", md: "**Method 3: MAX subquery**, returns `second_highest = 123.79`:" },
        {
          type: "code", lang: "sql",
          code: "SELECT MAX(unit_price) AS second_highest\nFROM products\nWHERE unit_price < (SELECT MAX(unit_price) FROM products);",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: three routes to the same value",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Nth highest: three approaches compared",
            desc: "DENSE_RANK labels each distinct price level and keeps level N, returning full rows including ties. DISTINCT plus OFFSET sorts distinct values, skips N minus 1 and takes one value. MAX below MAX takes the largest value under the top value, which only works for N equals 2 without nesting.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "src", label: "products.unit_price", sub: "77 rows, some tied", shape: "db" },
              { id: "dr", label: "DENSE_RANK", sub: "level 1, 2, 3 … per distinct price", tone: "result" },
              { id: "off", label: "DISTINCT + OFFSET N − 1", sub: "sorted distinct list, skip, take 1", tone: "definition" },
              { id: "mx", label: "MAX below MAX", sub: "largest value < top value", tone: "advanced" },
              { id: "r1", label: "full rows at level N", sub: "all ties · any N · per group", tone: "result", shape: "pill" },
              { id: "r2", label: "one value", sub: "any N · not per group", tone: "definition", shape: "pill" },
              { id: "r3", label: "one value", sub: "N = 2 only (nest to go further)", tone: "advanced", shape: "pill" },
            ],
            edges: [
              { from: "src", to: "dr" },
              { from: "src", to: "off" },
              { from: "src", to: "mx" },
              { from: "dr", to: "r1", label: "WHERE dr = N" },
              { from: "off", to: "r2" },
              { from: "mx", to: "r3" },
            ],
          },
        },
        {
          type: "bullets", style: "arrow",
          items: [
            "**DENSE_RANK** gives every distinct price a consecutive level; `dr = 2` returns every product on the second level, so ties are all included. Change `2` to any N.",
            "**OFFSET** skips N − 1 rows of the sorted **distinct** list and takes one. `DISTINCT` is what makes it \"second highest value\" rather than \"second row\".",
            "**MAX below MAX** is portable and easy to explain, but generalising it to N means nesting subqueries.",
          ],
        },
        { type: "callout", tone: "advanced", title: "Nth highest per group", md: "Add `PARTITION BY category_id` to the `DENSE_RANK` window. See [top N per group](/concepts/top-n-per-group)." },
        {
          type: "example",
          example: {
            title: "Second price level in each category",
            lang: "sql",
            setup: "CREATE TABLE products (product_name text, category_id int, unit_price numeric);\nINSERT INTO products VALUES\n  ('Cote de Blaye', 1, 263.50), ('Ipoh Coffee', 1, 46.00), ('Chai', 1, 18.00),\n  ('Vegie-spread', 2, 43.90), ('Gula Malacca', 2, 19.45), ('Aniseed Syrup', 2, 10.00), ('Genen Shouyu', 2, 19.45);",
            code: "SELECT category_id, product_name, unit_price\nFROM (\n    SELECT category_id, product_name, unit_price,\n           DENSE_RANK() OVER (PARTITION BY category_id ORDER BY unit_price DESC) AS dr\n    FROM products\n) t\nWHERE dr = 2\nORDER BY category_id, product_name;",
            run: "pglite",
            output: { kind: "table", columns: ["category_id", "product_name", "unit_price"], rows: [["1", "Ipoh Coffee", "46.00"], ["2", "Genen Shouyu", "19.45"], ["2", "Gula Malacca", "19.45"]] },
            walkthrough: [
              { lines: [4, 4], md: "Levels restart at 1 in every category." },
              { lines: [7, 7], md: "Category 2 has a tie on its second level: both products come back." },
            ],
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
            title: "\"= 2\" with each ranking function",
            lang: "sql",
            setup: EMP_SETUP,
            code: "WITH r AS (\n    SELECT name, salary,\n           ROW_NUMBER() OVER (ORDER BY salary DESC, name) AS row_num,\n           RANK()       OVER (ORDER BY salary DESC)       AS rnk,\n           DENSE_RANK() OVER (ORDER BY salary DESC)       AS dense_rnk\n    FROM emp\n)\nSELECT 'ROW_NUMBER = 2' AS filter, string_agg(name || ' ' || salary, ', ') AS returns FROM r WHERE row_num = 2\nUNION ALL\nSELECT 'RANK = 2', string_agg(name || ' ' || salary, ', ') FROM r WHERE rnk = 2\nUNION ALL\nSELECT 'DENSE_RANK = 2', string_agg(name || ' ' || salary, ', ') FROM r WHERE dense_rnk = 2;",
            run: "pglite",
            output: { kind: "table", columns: ["filter", "returns"], rows: [["ROW_NUMBER = 2", "Bob 300"], ["RANK = 2", null], ["DENSE_RANK = 2", "Cy 200"]] },
            walkthrough: [
              { lines: [8, 8], md: "`ROW_NUMBER = 2` returns the tied duplicate of the top value." },
              { lines: [10, 10], md: "`RANK = 2` matches nothing (ranks go 1, 1, 3): NULL aggregate." },
              { lines: [12, 12], md: "Only `DENSE_RANK = 2` finds the real second value." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "OFFSET with and without DISTINCT",
            lang: "sql",
            setup: EMP_SETUP,
            code: "SELECT 'OFFSET without DISTINCT' AS method,\n       (SELECT salary FROM emp ORDER BY salary DESC OFFSET 1 LIMIT 1) AS second_highest\nUNION ALL\nSELECT 'OFFSET with DISTINCT',\n       (SELECT DISTINCT salary FROM emp ORDER BY salary DESC OFFSET 1 LIMIT 1);",
            run: "pglite",
            output: { kind: "table", columns: ["method", "second_highest"], rows: [["OFFSET without DISTINCT", "300"], ["OFFSET with DISTINCT", "200"]] },
            walkthrough: [{ lines: [2, 2], md: "With a tie at the top, `OFFSET 1` lands on the highest value again." }],
          },
        },
        {
          type: "example",
          example: {
            title: "NULL sorts first in DESC",
            lang: "sql",
            setup: "CREATE TABLE emp (name text, salary int);\nINSERT INTO emp VALUES ('Ann', 300), ('Bob', NULL), ('Cy', 200);",
            code: "SELECT 'DESC' AS sort, (SELECT salary FROM emp ORDER BY salary DESC LIMIT 1) AS top_value\nUNION ALL\nSELECT 'DESC NULLS LAST', (SELECT salary FROM emp ORDER BY salary DESC NULLS LAST LIMIT 1);",
            run: "pglite",
            output: { kind: "table", columns: ["sort", "top_value"], rows: [["DESC", null], ["DESC NULLS LAST", "300"]] },
            walkthrough: [{ lines: [1, 3], md: "A NULL becomes \"the highest\" unless you add `NULLS LAST` or `WHERE value_col IS NOT NULL`." }],
          },
        },
        { type: "callout", tone: "warning", title: "Empty result vs NULL", md: "With no second value, the `OFFSET` and `DENSE_RANK` methods return **zero rows**, while the `MAX` method returns **one row with NULL**. Prompts that require NULL (the LeetCode version): wrap it as `SELECT (subquery) AS second_highest`." },
        {
          type: "example",
          example: {
            title: "Only one distinct salary: scalar wrapping gives NULL",
            lang: "sql",
            setup: "CREATE TABLE emp (name text, salary int);\nINSERT INTO emp VALUES ('Ann', 300), ('Bob', 300);",
            code: "SELECT 'MAX below MAX' AS method,\n       (SELECT MAX(salary) FROM emp WHERE salary < (SELECT MAX(salary) FROM emp)) AS second_highest\nUNION ALL\nSELECT 'OFFSET, wrapped as a scalar',\n       (SELECT DISTINCT salary FROM emp ORDER BY salary DESC OFFSET 1 LIMIT 1);",
            run: "pglite",
            output: { kind: "table", columns: ["method", "second_highest"], rows: [["MAX below MAX", null], ["OFFSET, wrapped as a scalar", null]] },
            walkthrough: [
              { lines: [2, 2], md: "`MAX` over no rows is NULL." },
              { lines: [5, 5], md: "Run alone, this `OFFSET` query returns 0 rows; as a scalar subquery it yields NULL." },
            ],
          },
        },
        { type: "bullets", style: "cross", items: ["**Hard-coding N into nested `MAX` subqueries**: it does not scale beyond 2 or 3."] },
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
          title: "Nth highest methods",
          columns: [{ title: "Any N" }, { title: "Ties" }, { title: "Returns" }, { title: "Notes" }],
          rows: [
            { label: "`DENSE_RANK`", cells: ["Yes", "All tied rows", "Full rows", "Best general answer; works per group"], verdict: "good" },
            { label: "`DISTINCT ... OFFSET`", cells: ["Yes", "Value only", "One value", "Short; not per group"], verdict: "neutral" },
            { label: "`MAX < MAX`", cells: ["Only 2", "Value only", "One value", "Portable, no window functions"], verdict: "neutral" },
            { label: "Correlated `COUNT(DISTINCT)`", cells: ["Yes", "All tied rows", "Full rows", "`WHERE N-1 = (SELECT COUNT(DISTINCT ...) WHERE x > outer.x)`; slow"], verdict: "bad" },
          ],
        },
        {
          type: "example",
          example: {
            title: "The correlated COUNT(DISTINCT) form, N = 2",
            lang: "sql",
            setup: EMP_SETUP,
            code: "SELECT name, salary\nFROM emp e\nWHERE 2 - 1 = (SELECT COUNT(DISTINCT salary) FROM emp x WHERE x.salary > e.salary);",
            run: "pglite",
            output: { kind: "table", columns: ["name", "salary"], rows: [["Cy", "200"]] },
            walkthrough: [{ lines: [3, 3], md: "Keep rows with exactly N − 1 distinct values above them. Re-counted for every row, hence slow." }],
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "How do you find the second highest salary in SQL?",
        "How do you find the Nth highest value?",
        "Why DENSE_RANK and not RANK?",
        "What should the query return if there is no second highest value?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Second highest salary?", md: "`DENSE_RANK() OVER (ORDER BY salary DESC)` in a subquery filtered to 2, or `SELECT MAX(salary) WHERE salary < (SELECT MAX(salary) ...)`. Both handle duplicate top salaries." },
            { title: "Nth highest value?", md: "`DENSE_RANK` filtered to N, or `SELECT DISTINCT value ORDER BY value DESC OFFSET N-1 LIMIT 1`. `DENSE_RANK` also returns full rows and works per group with `PARTITION BY`." },
            { title: "Why DENSE_RANK and not RANK?", md: "`RANK` skips numbers after ties: two rows at the top make the next value rank 3, so `rank = 2` finds nothing. `DENSE_RANK` never skips." },
            { title: "No second highest value?", md: "Depends on the spec. Many prompts expect NULL: the scalar `MAX` subquery returns it naturally; the window and `OFFSET` versions return no rows unless wrapped as a scalar subquery." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Nth highest = Nth largest **distinct** value.",
    "`DENSE_RANK() ... WHERE dr = N`: any N, all ties, full rows, per group with `PARTITION BY`.",
    "`DISTINCT ... OFFSET N - 1 LIMIT 1`: one value; without `DISTINCT` a top tie breaks it.",
    "`MAX(x) WHERE x < (SELECT MAX(x))`: N = 2 only, returns NULL when there is no answer.",
    "`ROW_NUMBER = 2` returns a tied duplicate; `RANK = 2` can return nothing.",
    "NULLs sort first in `DESC`: add `NULLS LAST` or filter them.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
