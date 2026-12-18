import { defineHandwrittenNote } from "../../../lib/dual/types";

const AB_SETUP =
  "CREATE TABLE a (v text);\nCREATE TABLE b (v text);\nINSERT INTO a VALUES ('x'), ('x'), ('x'), ('y'), (NULL);\nINSERT INTO b VALUES ('x'), (NULL), ('z');";

/** Handwritten counterpart of content/concepts/intersect-except.md (/concepts/intersect-except). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:intersect-except",
  sourceHash: "2bf9fa280967",
  title: "INTERSECT and EXCEPT: rows in both, rows in one",
  summary: "INTERSECT keeps the rows found in both query results and EXCEPT keeps the rows of the first result that are missing from the second; both compare whole rows, treat NULLs as equal and deduplicate unless you add ALL.",
  author: "C2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H4r", notes: ["Content: passed. 'real' diagram re-run: INTERSECT 12 countries; customers EXCEPT suppliers 9; suppliers EXCEPT customers exactly Australia, Japan, Netherlands, Singapore; no NULL countries. Aggregate INTERSECT runs (19 rows); precedence, ALL and NULL demos pass the gate; code verbatim.", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 10 pages, title and all 9 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-D the suppliers edge runs through the set-region group labels."] },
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
            { term: "INTERSECT", md: "Rows that appear in the results of **both** queries.", tone: "result" },
            { term: "EXCEPT", md: "Rows from the **first** query that do **not** appear in the second. Oracle calls it `MINUS`.", tone: "warning" },
            { term: "Like UNION", md: "Both compare **entire rows**, need the same column count and compatible types, and **remove duplicates** unless you add `ALL`.", tone: "definition" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Countries of customers and suppliers as a Venn split",
            desc: "Customer countries only: Argentina, Austria and others, returned by customers EXCEPT suppliers. Countries in both: Brazil, Canada and others, returned by INTERSECT. Supplier countries only: Australia, Japan, Netherlands, Singapore, returned by suppliers EXCEPT customers.",
            provenance: "real",
            direction: "right",
            groups: [
              { id: "conly", label: "customers EXCEPT suppliers", tone: "warning", style: "dashed" },
              { id: "both", label: "customers INTERSECT suppliers", tone: "result" },
              { id: "sonly", label: "suppliers EXCEPT customers", tone: "definition", style: "dashed" },
            ],
            nodes: [
              { id: "cq", label: "SELECT country FROM customers", shape: "db" },
              { id: "c1", label: "Argentina, Austria, Belgium …", sub: "9 countries", tone: "warning", group: "conly" },
              { id: "b1", label: "Brazil, Canada, Denmark, Finland …", sub: "12 countries", tone: "result", group: "both" },
              { id: "s1", label: "Australia, Japan, Netherlands, Singapore", sub: "4 countries", tone: "definition", group: "sonly" },
              { id: "sq", label: "SELECT country FROM suppliers", shape: "db" },
            ],
            edges: [
              { from: "cq", to: "c1" },
              { from: "cq", to: "b1" },
              { from: "sq", to: "b1" },
              { from: "sq", to: "s1" },
            ],
            caption: "Country lists from a run on the site's Northwind data. `A EXCEPT B` and `B EXCEPT A` are the two **different** outer regions.",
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
          code: "SELECT cols FROM query_a\nINTERSECT [ALL]\nSELECT cols FROM query_b;\n\nSELECT cols FROM query_a\nEXCEPT [ALL]\nSELECT cols FROM query_b;",
          annotations: [
            { line: 2, note: "Rows in both." },
            { line: 6, note: "Rows in `query_a` only: order matters." },
          ],
        },
        { type: "callout", tone: "warning", title: "Precedence", md: "`INTERSECT` binds **tighter** than `UNION` and `EXCEPT`. Use parentheses when combining operators." },
        {
          type: "example",
          example: {
            title: "Same three queries, different parentheses",
            lang: "sql",
            code: "SELECT 'A UNION B INTERSECT C' AS written,\n       (SELECT array_agg(n ORDER BY n) FROM (SELECT 1 AS n UNION SELECT 2 INTERSECT SELECT 2) t)::text AS result\nUNION ALL\nSELECT '(A UNION B) INTERSECT C',\n       (SELECT array_agg(n ORDER BY n) FROM ((SELECT 1 AS n UNION SELECT 2) INTERSECT SELECT 2) t)::text;",
            run: "pglite",
            output: { kind: "table", columns: ["written", "result"], rows: [["A UNION B INTERSECT C", "{1,2}"], ["(A UNION B) INTERSECT C", "{2}"]] },
            walkthrough: [
              { lines: [2, 2], md: "Without parentheses it reads `A UNION (B INTERSECT C)` = {1} ∪ {2} = {1, 2}." },
              { lines: [5, 5], md: "With parentheses the union runs first: {1, 2} ∩ {2} = {2}." },
            ],
          },
        },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: countries with customers and suppliers",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** which countries have both customers and suppliers, and which have customers but no suppliers?" },
        {
          type: "code", lang: "sql",
          code: "-- Countries with both\nSELECT country FROM customers\nINTERSECT\nSELECT country FROM suppliers\nORDER BY country;",
          annotations: [{ line: 5, note: "`ORDER BY` sorts the combined result." }],
        },
        { type: "table", columns: ["country"], rows: [["Brazil"], ["Canada"], ["Denmark"], ["Finland"]], caption: "**Illustrative result**, first query (first rows as printed in the guide). A re-run on the site's Northwind data starts with the same rows; 12 countries in total.", tone: "result" },
        {
          type: "code", lang: "sql",
          code: "-- Countries with customers but no suppliers\nSELECT country FROM customers\nEXCEPT\nSELECT country FROM suppliers\nORDER BY country;",
          annotations: [{ line: 3, note: "customers first: their countries minus suppliers' countries." }],
        },
        { type: "table", columns: ["country"], rows: [["Argentina"], ["Austria"], ["Belgium"]], caption: "**Illustrative result**, second query (first rows as printed in the guide). A re-run starts with the same rows; 9 countries in total.", tone: "warning" },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        { type: "prose", md: "Both operators **evaluate each query first**, then compare **whole rows**:" },
        {
          type: "comparison",
          title: "The four rules",
          columns: [{ title: "Rule" }],
          rows: [
            { label: "`INTERSECT`", cells: ["Keeps a **distinct** row if it exists in both inputs."] },
            { label: "`EXCEPT`", cells: ["Keeps a distinct row of the first input if it is absent from the second. `A EXCEPT B` is not `B EXCEPT A`."] },
            { label: "NULLs", cells: ["**Treated as equal** in set comparisons: a NULL in both inputs survives `INTERSECT`. In an `=` join, `NULL = NULL` is not true."] },
            { label: "`ALL`", cells: ["Respects **multiplicity**: 3 copies in A, 1 in B → `INTERSECT ALL` returns 1, `EXCEPT ALL` returns 2."] },
          ],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["a.v"], rows: [["x"], ["x"], ["x"], ["y"], [null]], caption: "a: x three times" },
            { type: "table", columns: ["b.v"], rows: [["x"], [null], ["z"]], caption: "b: x once" },
          ],
          op: "INTERSECT · INTERSECT ALL · EXCEPT · EXCEPT ALL",
          opLang: "sql",
          output: { type: "table", columns: ["op", "v"], rows: [["EXCEPT", "y"], ["EXCEPT ALL", "x"], ["EXCEPT ALL", "x"], ["EXCEPT ALL", "y"], ["INTERSECT", "x"], ["INTERSECT", null], ["INTERSECT ALL", "x"], ["INTERSECT ALL", null]], highlightRows: [5, 7], tone: "result" },
          caption: "Real result of the example below (PGlite). Highlighted: the NULL **survives** `INTERSECT`. `EXCEPT ALL` keeps x twice (3 − 1).",
        },
        {
          type: "example",
          example: {
            title: "Multiplicity and NULLs in all four operators",
            lang: "sql",
            setup: AB_SETUP,
            code: "SELECT 'INTERSECT' AS op, v FROM (SELECT v FROM a INTERSECT SELECT v FROM b) t\nUNION ALL\nSELECT 'INTERSECT ALL', v FROM (SELECT v FROM a INTERSECT ALL SELECT v FROM b) t\nUNION ALL\nSELECT 'EXCEPT', v FROM (SELECT v FROM a EXCEPT SELECT v FROM b) t\nUNION ALL\nSELECT 'EXCEPT ALL', v FROM (SELECT v FROM a EXCEPT ALL SELECT v FROM b) t\nORDER BY op, v;",
            run: "pglite",
            output: { kind: "table", columns: ["op", "v"], rows: [["EXCEPT", "y"], ["EXCEPT ALL", "x"], ["EXCEPT ALL", "x"], ["EXCEPT ALL", "y"], ["INTERSECT", "x"], ["INTERSECT", null], ["INTERSECT ALL", "x"], ["INTERSECT ALL", null]] },
            walkthrough: [
              { lines: [1, 1], md: "Deduplicated: x once, and the NULL in both inputs counts as a match." },
              { lines: [3, 3], md: "`min(3, 1)` = one x." },
              { lines: [5, 5], md: "x is in b, so only y is left; the NULL is in b too." },
              { lines: [7, 7], md: "`3 − 1` = two x, plus y." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Contrast: an = join on the same tables",
            lang: "sql",
            setup: AB_SETUP,
            code: "SELECT a.v AS a_v, b.v AS b_v\nFROM a\nJOIN b ON b.v = a.v\nORDER BY a.v;",
            run: "pglite",
            output: { kind: "table", columns: ["a_v", "b_v"], rows: [["x", "x"], ["x", "x"], ["x", "x"]] },
            walkthrough: [{ lines: [3, 3], md: "The join repeats x once per copy in `a` and never pairs the NULLs: `NULL = NULL` is not true." }],
          },
        },
        { type: "callout", tone: "advanced", title: "Set operators with aggregates", md: "Countries with **more customers than suppliers and more customers than employees**: each branch answers one condition; `INTERSECT` keeps countries passing both." },
        {
          type: "flow",
          direction: "right",
          nodes: [
            { id: "cte", label: "cust · supp · emp", sub: "COUNT(*) per country", shape: "db" },
            { id: "b1", label: "branch 1", sub: "cust LEFT JOIN supp · n > COALESCE(s.n, 0)", tone: "definition" },
            { id: "b2", label: "branch 2", sub: "cust LEFT JOIN emp · n > COALESCE(e.n, 0)", tone: "definition" },
            { id: "x", label: "INTERSECT", sub: "passes both", tone: "result", shape: "diamond" },
          ],
          edges: [
            { from: "cte", to: "b1" },
            { from: "cte", to: "b2" },
            { from: "b1", to: "x" },
            { from: "b2", to: "x" },
          ],
          caption: "`LEFT JOIN` + `COALESCE(n, 0)` keeps countries with **zero** suppliers or employees in the comparison.",
        },
        {
          type: "code", lang: "sql",
          code: "WITH cust AS (SELECT country, COUNT(*) AS n FROM customers GROUP BY country),\nsupp AS (SELECT country, COUNT(*) AS n FROM suppliers GROUP BY country),\nemp  AS (SELECT country, COUNT(*) AS n FROM employees GROUP BY country)\nSELECT c.country FROM cust c\nLEFT JOIN supp s ON s.country = c.country\nWHERE c.n > COALESCE(s.n, 0)\nINTERSECT\nSELECT c.country FROM cust c\nLEFT JOIN emp e ON e.country = c.country\nWHERE c.n > COALESCE(e.n, 0)\nORDER BY country;",
          annotations: [
            { line: 6, note: "No supplier row → count 0, not dropped." },
            { line: 7, note: "Keep countries that pass both branches." },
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
          type: "compare",
          left: { title: "Wrong: two columns must match", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT country, city FROM customers INTERSECT ..." }] },
          right: { title: "Right: only the key", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SELECT country FROM customers INTERSECT ..." }] },
          verdict: "**Comparing more columns than intended**: whole rows are compared, so select only the key.",
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**Reversing `EXCEPT`**: \"customers' countries without suppliers\" is `customers EXCEPT suppliers`. Swapping the order answers a different question.",
            "**Expecting duplicates**: plain `INTERSECT` / `EXCEPT` deduplicate. Use `ALL` if counts matter.",
            "**Missing countries in comparisons**: inner-joining count CTEs drops countries with no suppliers. Use `LEFT JOIN` + `COALESCE(n, 0)`.",
            "**Inconsistent labels or casing**: `'Germany'` and `'germany'` are different rows. Normalize first.",
            "**Assuming MySQL parity**: MySQL added `INTERSECT` and `EXCEPT` only in 8.0.31; PostgreSQL has long supported both.",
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
          title: "Set operator or join / subquery?",
          columns: [{ title: "Set operator" }, { title: "Join / subquery alternative" }],
          rows: [
            { label: "Rows in both", cells: ["`INTERSECT`", "`INNER JOIN` + `DISTINCT`, or `EXISTS`"] },
            { label: "Rows in A not in B", cells: ["`EXCEPT`", "`NOT EXISTS`, or `LEFT JOIN ... IS NULL`"] },
            { label: "Need extra columns from A", cells: ["Awkward", "Join or `EXISTS` (keeps any A column)"], verdict: "bad" },
            { label: "NULL keys should match", cells: ["Works", "Needs `IS NOT DISTINCT FROM`"], verdict: "good" },
          ],
          note: "Set operators are concise for **one key list**. Need extra columns from one side? `EXISTS` / `NOT EXISTS` is usually clearer:",
        },
        {
          type: "code", lang: "sql",
          code: "SELECT c.customer_id, c.company_name, c.country\nFROM customers c\nWHERE NOT EXISTS (SELECT 1 FROM suppliers s WHERE s.country = c.country);",
          annotations: [{ line: 1, note: "Any customer column is available, unlike `EXCEPT` on `country` alone." }],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What is the difference between INTERSECT and INNER JOIN?",
        "What does EXCEPT do in SQL?",
        "How is EXCEPT different from NOT IN?",
        "What do INTERSECT ALL and EXCEPT ALL do?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "INTERSECT vs INNER JOIN?", md: "`INTERSECT` compares entire rows from two queries and returns distinct rows present in both, treating NULLs as equal. `INNER JOIN` combines columns on a condition, can duplicate rows and never matches NULL to NULL. Use `INTERSECT` for \"which values are in both lists\"." },
            { title: "What does EXCEPT do?", md: "Distinct rows of the first query absent from the second: set difference A minus B, so order matters. Oracle calls it `MINUS`." },
            { title: "EXCEPT vs NOT IN?", md: "`EXCEPT` compares whole rows and treats NULLs as equal, so it is predictable. `NOT IN` returns **no rows** if the subquery contains a NULL. `NOT EXISTS` is the safe row-by-row alternative when you need more columns." },
            { title: "INTERSECT ALL and EXCEPT ALL?", md: "They keep duplicates by multiplicity: `INTERSECT ALL` returns a row min(count in A, count in B) times; `EXCEPT ALL` returns it (count in A − count in B) times, if positive." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`INTERSECT` = in both; `EXCEPT` = in the first, not the second (Oracle: `MINUS`).",
    "Whole rows are compared: select only the key you mean.",
    "Results are distinct unless you write `ALL` (3 vs 1 copies → 1 and 2).",
    "NULLs count as equal in set operators, unlike `=` joins.",
    "`INTERSECT` binds tighter than `UNION` / `EXCEPT`: add parentheses.",
    "Need more columns from A? `EXISTS` / `NOT EXISTS`.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
