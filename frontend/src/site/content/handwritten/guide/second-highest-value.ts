import { defineHandwrittenNote } from "../../../lib/dual/types";

const TIE_SETUP = "CREATE TABLE t (name text, price numeric);\nINSERT INTO t VALUES ('A', 50), ('B', 50), ('C', 40), ('D', 30);";

/** Handwritten counterpart of content/concepts/second-highest-value.md (/concepts/second-highest-value). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:second-highest-value",
  sourceHash: "eb25bcdf3642",
  title: "Second highest value: 4 ways, one trap",
  summary: "Find the second highest price (or salary) with MAX below MAX, DISTINCT + OFFSET, or DENSE_RANK, per group with PARTITION BY, and return NULL rather than zero rows when no second value exists.",
  author: "C3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP2", notes: ["Content: passed. All 5 source SQL blocks verbatim; annotations and walkthrough line numbers checked. Every printed and added Northwind value re-run in PGlite against the whole of public/data/northwind.sql (H2 pattern 1 checked). 123.79 (both forms), the 263.50/123.79/97.00 ladder, all 8 per-category rows and the NULL case match. Tie examples verified by the gate.", "Visual: passed. Playwright scan (e2e/dual-qa-p2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, overlap, heading order, axe contrast and console checks clean (qa/p2-visual-*.json). PDF check (dualQaPdfP2.test.ts) passed: every heading present, no out-of-page text, overlaps or blank pages. Screenshots sampled; the only hit is engine defect 7 (mid-token word splits in phone table headers and sequence lanes), which does not fail a note."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Second highest = the next distinct value", md: "Northwind has no salary column, so the guide uses `products.unit_price`; the logic is identical. The trap is **ties**: if two rows share the top value, the \"second highest\" is usually the **next distinct value**, not a copy of the first." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Distinct price ladder in Northwind",
            desc: "The distinct unit prices sorted from the top: 263.50 is rank 1, 123.79 is rank 2, 97.00 is rank 3. The second highest price is the second step of this distinct ladder.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "p1", label: "263.50", sub: "rank 1 · the MAX", tone: "graphite", shape: "pill" },
              { id: "p2", label: "123.79", sub: "rank 2 · the answer", tone: "result", shape: "pill" },
              { id: "p3", label: "97.00", sub: "rank 3", tone: "graphite", shape: "pill" },
            ],
            edges: [
              { id: "e1", from: "p1", to: "p2", label: "next distinct" },
              { id: "e2", from: "p2", to: "p3", label: "next distinct" },
            ],
          },
        },
        { type: "margin", tone: "definition", md: "Top three prices, run on the site's Northwind data: 263.50, 123.79, 97.00. No tie at the top here, so ties are shown on a tiny table further down." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: three shapes",
      kicker: "2",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "-- 1. MAX below the MAX\nSELECT MAX(col) FROM t WHERE col < (SELECT MAX(col) FROM t);\n\n-- 2. Distinct values, skip one\nSELECT DISTINCT col FROM t ORDER BY col DESC OFFSET 1 LIMIT 1;\n\n-- 3. DENSE_RANK\nSELECT col FROM (\n    SELECT col, DENSE_RANK() OVER (ORDER BY col DESC) AS dr FROM t\n) x\nWHERE dr = 2;",
          annotations: [
            { line: 2, note: "Largest value **strictly below** the overall max." },
            { line: 5, note: "`DISTINCT` first, so `OFFSET 1` skips one **value**, not one row." },
            { line: 9, note: "Ties share a rank, no gaps: rank 2 = second distinct value." },
            { line: 11, note: "Filter the rank **outside** the subquery." },
          ],
        },
      ],
    },
    {
      id: "example",
      heading: "Example: second highest product price",
      kicker: "3",
      layout: "two-col",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** what is the second highest product price?" },
        {
          type: "code", lang: "sql",
          code: "SELECT MAX(unit_price) AS second_highest_price\nFROM products\nWHERE unit_price < (SELECT MAX(unit_price) FROM products);",
          annotations: [{ line: 3, note: "Inner `MAX` = 263.50; keep only prices below it." }],
        },
        { type: "table", columns: ["second_highest_price"], rows: [["123.79"]], caption: "Output shown in the guide; re-run on the site's Northwind data, same value." },
        { type: "prose", md: "The `OFFSET` version returns the same value:" },
        {
          type: "code", lang: "sql",
          code: "SELECT DISTINCT unit_price\nFROM products\nORDER BY unit_price DESC\nOFFSET 1 LIMIT 1;",
          annotations: [{ line: 4, note: "Skip the top distinct price, take the next one." }],
        },
        { type: "table", columns: ["unit_price"], rows: [["123.79"]], caption: "Output shown in the guide; re-run, same value." },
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
            title: "MAX below MAX, step by step",
            desc: "The inner subquery finds the top price, 263.50. The WHERE clause keeps only prices strictly below it. The outer MAX over those rows returns 123.79.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "inner", label: "inner MAX(unit_price)", sub: "= 263.50", tone: "definition" },
              { id: "filter", label: "WHERE price < 263.50", sub: "top price removed", tone: "warning", shape: "diamond" },
              { id: "outer", label: "outer MAX", sub: "= 123.79", tone: "result", shape: "pill" },
            ],
            edges: [
              { id: "e1", from: "inner", to: "filter", label: "threshold" },
              { id: "e2", from: "filter", to: "outer", label: "remaining rows" },
            ],
            steps: [
              { label: "Inner query finds the top price", show: ["inner"] },
              { label: "Rows at the top price are filtered out", show: ["filter", "e1"] },
              { label: "Outer MAX takes the largest that is left", show: ["outer", "e2"] },
            ],
          },
        },
        {
          type: "steps",
          items: [
            { title: "MAX below MAX", md: "The inner `MAX` finds the top price (263.50). The outer `MAX` takes the largest price strictly below it." },
            { title: "DISTINCT + OFFSET", md: "`DISTINCT` collapses ties first, so `OFFSET 1` skips one value, not one row." },
            { title: "DENSE_RANK", md: "Tied values get the same rank with no gaps, so rank 2 is always the second distinct value. It generalises to any N and to per-group questions.", tone: "result" },
          ],
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["name", "price"], rows: [["A", "50"], ["B", "50"], ["C", "40"], ["D", "30"]], caption: "tiny table with a tie at the top", highlightRows: [0, 1], tone: "warning" }],
          op: "ROW_NUMBER · RANK · DENSE_RANK over (ORDER BY price DESC)",
          opLang: "sql",
          output: { type: "table", columns: ["name", "price", "rn", "rk", "dr"], rows: [["A", "50", "1", "1", "1"], ["B", "50", "2", "1", "1"], ["C", "40", "3", "3", "2"], ["D", "30", "4", "4", "3"]], highlightRows: [2], tone: "result" },
          caption: "Real PGlite result of the example below. Only `dr = 2` lands on 40, the second distinct price. `rn = 2` is the tied 50; `rk` skips 2 entirely.",
        },
        {
          type: "example",
          example: {
            title: "Three ranking functions on a tie",
            lang: "sql",
            setup: TIE_SETUP,
            code: "SELECT name, price,\n       ROW_NUMBER() OVER (ORDER BY price DESC, name) AS rn,\n       RANK()       OVER (ORDER BY price DESC) AS rk,\n       DENSE_RANK() OVER (ORDER BY price DESC) AS dr\nFROM t\nORDER BY price DESC, name;",
            run: "pglite",
            output: { kind: "table", columns: ["name", "price", "rn", "rk", "dr"], rows: [["A", "50", "1", "1", "1"], ["B", "50", "2", "1", "1"], ["C", "40", "3", "3", "2"], ["D", "30", "4", "4", "3"]] },
            walkthrough: [
              { lines: [2, 2], md: "`ROW_NUMBER` splits the tie: B gets 2 even though it costs the same as A." },
              { lines: [3, 3], md: "`RANK` gives both 50s rank 1, then jumps to 3: there is no rank 2." },
              { lines: [4, 4], md: "`DENSE_RANK` gives 40 rank 2, the next distinct value." },
            ],
          },
        },
      ],
    },
    {
      id: "per-group",
      heading: "Second highest per group",
      kicker: "5",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "prose", md: "**Second highest per group** uses `DENSE_RANK` with `PARTITION BY`: the ranking restarts at 1 inside each category." },
        {
          type: "code", lang: "sql",
          code: "WITH r AS (\n    SELECT c.category_name,\n           p.product_name,\n           p.unit_price,\n           DENSE_RANK() OVER (PARTITION BY c.category_name ORDER BY p.unit_price DESC) AS dr\n    FROM products p\n    JOIN categories c ON c.category_id = p.category_id\n)\nSELECT category_name, product_name, unit_price\nFROM r\nWHERE dr = 2\nORDER BY category_name;",
          annotations: [
            { line: 5, note: "`PARTITION BY` = one ranking per category." },
            { line: 11, note: "The rank is filtered after the CTE has computed it." },
          ],
        },
        { type: "table", columns: ["category_name", "product_name", "unit_price"], rows: [["Beverages", "Ipoh Coffee", "46.00"], ["Condiments", "Northwoods Cranberry Sauce", "40.00"], ["Confections", "Tarte au sucre", "49.30"], ["Dairy Products", "Queso Manchego La Pastora", "38.00"], ["Grains/Cereals", "Wimmers gute Semmelknödel", "33.25"], ["Meat/Poultry", "Mishi Kobe Niku", "97.00"], ["Produce", "Rössle Sauerkraut", "45.60"], ["Seafood", "Ikura", "31.00"]], caption: "Output shown in the guide; re-run on the site's Northwind data, identical 8 rows." },
        { type: "margin", tone: "warning", md: "If two products tie for second place in a category, both rows come back. That is the usual meaning of \"second highest\"." },
      ],
    },
    {
      id: "null-case",
      heading: "No second value? Return NULL",
      kicker: "6",
      layout: "two-col",
      covers: [],
      blocks: [
        { type: "callout", tone: "warning", title: "NULL, not an empty result", md: "The classic LeetCode version requires a single `NULL` row, not zero rows. Wrap the `OFFSET` query in a **scalar subquery**." },
        {
          type: "code", lang: "sql",
          code: "SELECT (\n    SELECT DISTINCT unit_price\n    FROM products\n    WHERE category_id = 999\n    ORDER BY unit_price DESC\n    OFFSET 1 LIMIT 1\n) AS second_highest;",
          annotations: [
            { line: 4, note: "No such category: the inner query returns zero rows." },
            { line: 7, note: "A scalar subquery with no row evaluates to `NULL`, so the outer `SELECT` still returns one row." },
          ],
        },
        { type: "table", columns: ["second_highest"], rows: [[null]], caption: "Output shown in the guide (an empty cell = NULL); re-run, one NULL row." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Zero rows vs one NULL row",
            desc: "The bare OFFSET query on an empty set returns zero rows. Wrapped in a scalar subquery it returns one row whose value is NULL. MAX over zero rows also returns NULL.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "bare", label: "bare OFFSET query", sub: "0 rows", tone: "warning" },
              { id: "wrap", label: "SELECT ( ... ) AS x", sub: "scalar subquery", tone: "definition" },
              { id: "max", label: "MAX over 0 rows", tone: "definition" },
              { id: "null", label: "1 row: NULL", tone: "result", shape: "pill" },
            ],
            edges: [
              { id: "e1", from: "bare", to: "wrap", label: "wrap it" },
              { id: "e2", from: "wrap", to: "null" },
              { id: "e3", from: "max", to: "null", label: "already" },
            ],
          },
        },
        { type: "prose", md: "The `MAX` version already returns `NULL` in that case, because `MAX` over zero rows is `NULL` (re-run with `category_id = 999`: one NULL row)." },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "7",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong: OFFSET without DISTINCT", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT price FROM t ORDER BY price DESC OFFSET 1 LIMIT 1;" }] },
          right: { title: "Right: collapse ties first", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SELECT DISTINCT price FROM t ORDER BY price DESC OFFSET 1 LIMIT 1;" }] },
          verdict: "With two rows tied for first, the left query returns the top value again.",
        },
        {
          type: "example",
          example: {
            title: "Every approach on a tied top value",
            lang: "sql",
            setup: TIE_SETUP,
            code: "SELECT 'OFFSET 1, no DISTINCT' AS approach, (SELECT price FROM t ORDER BY price DESC OFFSET 1 LIMIT 1) AS second\nUNION ALL\nSELECT 'DISTINCT ... OFFSET 1', (SELECT DISTINCT price FROM t ORDER BY price DESC OFFSET 1 LIMIT 1)\nUNION ALL\nSELECT 'MAX below MAX', (SELECT MAX(price) FROM t WHERE price < (SELECT MAX(price) FROM t))\nUNION ALL\nSELECT 'ROW_NUMBER = 2', (SELECT price FROM (SELECT price, ROW_NUMBER() OVER (ORDER BY price DESC) AS rn FROM t) x WHERE rn = 2)\nUNION ALL\nSELECT 'RANK = 2', (SELECT price FROM (SELECT price, RANK() OVER (ORDER BY price DESC) AS rk FROM t) x WHERE rk = 2)\nUNION ALL\nSELECT 'DENSE_RANK = 2', (SELECT price FROM (SELECT price, DENSE_RANK() OVER (ORDER BY price DESC) AS dr FROM t) x WHERE dr = 2);",
            run: "pglite",
            output: { kind: "table", columns: ["approach", "second"], rows: [["OFFSET 1, no DISTINCT", "50"], ["DISTINCT ... OFFSET 1", "40"], ["MAX below MAX", "40"], ["ROW_NUMBER = 2", "50"], ["RANK = 2", null], ["DENSE_RANK = 2", "40"]] },
            walkthrough: [
              { lines: [1, 1], md: "Without `DISTINCT`, row 2 is the second 50: wrong." },
              { lines: [3, 5], md: "`DISTINCT ... OFFSET` and `MAX` below `MAX` both give 40." },
              { lines: [7, 9], md: "`ROW_NUMBER` repeats the tie (50); `RANK` has no rank 2, so NULL." },
              { lines: [11, 11], md: "`DENSE_RANK = 2` gives 40." },
            ],
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**`ORDER BY ... OFFSET 1 LIMIT 1` without `DISTINCT`.** If two rows tie for first, you return the top value again.",
            "**Using `ROW_NUMBER` for rank 2.** Same tie problem. Use `DENSE_RANK`.",
            "**Returning zero rows instead of `NULL`.** Many graders expect a single `NULL` row. Use a scalar subquery or `MAX`.",
            "**Filtering the window column in `WHERE`.** Compute `DENSE_RANK` in a subquery or CTE first: PostgreSQL rejects it with *window functions are not allowed in WHERE*.",
          ],
        },
      ],
    },
    {
      id: "when-to-use",
      heading: "When to use it vs alternatives",
      kicker: "8",
      covers: ["When to use it vs alternatives"],
      blocks: [
        {
          type: "comparison",
          title: "Three approaches",
          columns: [{ title: "Ties" }, { title: "Generalises to N" }, { title: "Per group" }],
          rows: [
            { label: "`MAX` below `MAX`", cells: ["Distinct", "Awkward", "With correlated subquery"], verdict: "neutral" },
            { label: "`DISTINCT ... OFFSET 1 LIMIT 1`", cells: ["Distinct", "Yes (`OFFSET N-1`)", "With `LATERAL`"], verdict: "neutral" },
            { label: "`DENSE_RANK() = 2`", cells: ["Distinct", "Yes", "Yes, with `PARTITION BY`"], verdict: "good" },
          ],
          note: "For the general case see [Nth highest value](/concepts/nth-highest-value).",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "9",
      covers: [
        "Interview questions",
        "How do you find the second highest salary in SQL?",
        "What if there is no second highest value?",
        "Why use DENSE_RANK instead of RANK or ROW_NUMBER?",
        "How do you get the second highest value per department or category?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Second highest salary?", md: "Take the `MAX` of salaries strictly below the overall `MAX`, or select distinct salaries ordered descending with `OFFSET 1 LIMIT 1`. Both treat tied top salaries as one value." },
            { title: "No second highest value?", md: "The `MAX` approach returns `NULL` automatically. The `OFFSET` approach returns no rows, so wrap it in a scalar subquery `SELECT (...) AS second_highest` to get a `NULL` row." },
            { title: "Why DENSE_RANK, not RANK or ROW_NUMBER?", md: "`DENSE_RANK` gives ties the same rank and leaves no gap, so rank 2 is always the second distinct value. `RANK` can skip 2 entirely after a tie, and `ROW_NUMBER` splits ties arbitrarily." },
            { title: "Second highest per department or category?", md: "Use `DENSE_RANK() OVER (PARTITION BY group ORDER BY value DESC)` in a CTE and keep rows where the rank equals 2." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "\"Second highest\" normally means the second **distinct** value: handle ties.",
    "`MAX(col) WHERE col < (SELECT MAX(col) ...)`: simple, and NULL when nothing is left.",
    "`DISTINCT ... ORDER BY DESC OFFSET 1 LIMIT 1`: `DISTINCT` is what makes it tie-safe.",
    "`DENSE_RANK() = 2` in a subquery or CTE: generalises to N and, with `PARTITION BY`, to groups.",
    "`ROW_NUMBER` and `RANK` break on ties; window functions cannot go in `WHERE`.",
    "Need a NULL row instead of no rows? Wrap the query in a scalar subquery.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
