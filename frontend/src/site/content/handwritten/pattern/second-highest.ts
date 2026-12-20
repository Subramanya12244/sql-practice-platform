import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Five made-up products: two tied at the top (50) and one NULL price. Second highest distinct price = 40. */
const PRODUCTS = `DROP TABLE IF EXISTS sh_products CASCADE;
CREATE TABLE sh_products (product_id int PRIMARY KEY, product_name text, unit_price numeric(8,2));
INSERT INTO sh_products VALUES
  (1, 'Caviar', 50), (2, 'Saffron', 50), (3, 'Truffle', 40),
  (4, 'Vanilla', 30), (5, 'Mystery box', NULL);`;
/** Three products at the same price: there is no second value. */
const FLAT = `DROP TABLE IF EXISTS sh_flat CASCADE;
CREATE TABLE sh_flat (product_id int PRIMARY KEY, unit_price numeric(8,2));
INSERT INTO sh_flat VALUES (1, 10), (2, 10), (3, 10);`;

const SAMPLE = "Added example. Run in PGlite on the labelled sample rows above, not on Northwind.";
const NW = "Re-run in PGlite on this site's whole Northwind data (`northwind.sql`); the printed pattern shows no output.";

/** Handwritten counterpart of content/patterns/second-highest.md (/patterns/second-highest). Converter TP3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:second-highest",
  sourceHash: "5de352ccf17d",
  title: "Second highest value",
  summary: "Return the second highest distinct value: MAX of the values strictly below the MAX (always one row, NULL if none), DENSE_RANK = 2 for every tied row with details, or DISTINCT ... OFFSET 1; ties at the top and NULLs sorting first are the traps.",
  author: "TP3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTP3", notes: ["Content: passed. Re-run: 123.79 (Thüringer Rostbratwurst) for the MAX, DENSE_RANK and DISTINCT OFFSET forms; 0 NULL prices. Tie at the top (RANK skips 2), OFFSET without DISTINCT, NULLs first, and MAX 1 NULL row vs OFFSET 0 rows are shown on sample data.", "Visual: passed. 4-node flow including the empty case.", "Checks (HTP3): printed source read side by side; all 8 printed headings taught; owner-brief items present (problem/use case, PostgreSQL, sample tables, expected output, how it works, diagram, performance, mistakes/edge cases, when-to-use grid); printed code verbatim; gate handwrittenNotes -t pattern:(12 refs) 160/160 passed (every pglite sample output re-run); every Northwind-captioned table re-run by HTP3 in PGlite on the WHOLE public/data/northwind.sql (incl. the 719-722 UPDATEs), elided tables compared head and tail; prose site claims re-run; walkthrough and annotation line refs checked; static 0 broken/long/crowded; PDF 0 missing headings/code lines, 0 out-of-page/overlaps/blank; lead DOM scan 390/1280 light/dark bad: []. Limitation: no screenshots, so layout and edge routing are judged from the spec and JSON only."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: the runner-up, ties excluded",
      kicker: "1",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Second highest value",
          md: "Return the **second highest distinct value** of a column. The classic interview version asks for the second highest **salary**. Northwind has no salary column, so the examples use `products.unit_price`.",
        },
        {
          type: "bullets",
          style: "check",
          items: ["**\"Second highest salary\"** interview questions.", "**Runner-up** product, customer or employee by a metric.", "Any case where **ties at the top** must not count as the second value."],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Practice: [RANK vs DENSE_RANK on product prices](/questions/q148-rank-vs-dense-rank-product-prices), [Top employee by revenue using 3 CTEs](/questions/q22-top-employee-by-revenue-using-3-ctes), [Top customer(s) by revenue, tie-safe](/questions/q50-top-customer-s-by-revenue-tie-safe-interview-level).",
            "Notes: [DENSE_RANK](/notes/dense-rank), [Scalar subqueries](/notes/scalar-subqueries), [LIMIT / OFFSET](/notes/limit-offset), [MIN / MAX](/notes/min-max). Pattern: [Nth highest](/patterns/nth-highest).",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: the MAX below the MAX",
      kicker: "2",
      covers: ["Solution"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT MAX(unit_price) AS second_highest_price
FROM products
WHERE unit_price < (SELECT MAX(unit_price) FROM products);`,
          caption: "Printed solution.",
          annotations: [
            { line: 3, note: "The scalar subquery runs once; `<` removes every product at the top price, ties included." },
            { line: 1, note: "The largest of what remains = the second distinct value." },
          ],
        },
        {
          type: "table",
          columns: ["second_highest_price"],
          rows: [["123.79"]],
          tone: "result",
          caption: `${NW} The top price is 263.50; 123.79 is Thüringer Rostbratwurst.`,
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Two MAX passes",
            desc: "The scalar subquery returns the highest price. The outer WHERE keeps only prices strictly below it, which removes all tied top rows; NULL prices fail the comparison and drop out too. MAX over the remaining rows is the second highest distinct price. If nothing remains, MAX returns one row containing NULL.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "top", label: "1. MAX(unit_price)", sub: "scalar subquery", tone: "definition" },
              { id: "flt", label: "2. keep price < top", sub: "ties and NULLs out", shape: "diamond" },
              { id: "max2", label: "3. MAX of the rest", sub: "2nd distinct value", tone: "result", shape: "pill" },
              { id: "none", label: "nothing left", sub: "one row: NULL", tone: "warning" },
            ],
            edges: [
              { from: "top", to: "flt" },
              { from: "flt", to: "max2", label: "rows remain" },
              { from: "flt", to: "none", label: "no rows" },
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
            { title: "1. Highest price", md: "The scalar subquery runs **once** and returns the highest `unit_price`." },
            { title: "2. Remove the top", md: "`WHERE unit_price < …` removes **every** product at that price, including ties." },
            { title: "3. MAX again", md: "`MAX` over the remaining rows returns the second highest price." },
            { title: "4. No second value", md: "If all products had the same price, no rows remain and `MAX` returns **NULL**." },
          ],
        },
        {
          type: "callout",
          tone: "definition",
          title: "DENSE_RANK view",
          md: "`DENSE_RANK` gives tied values the **same rank with no gaps**, so rank 2 is always the second distinct value.",
        },
        {
          type: "example",
          example: {
            title: "Tie at the top: RANK skips 2, DENSE_RANK does not",
            lang: "sql",
            setup: PRODUCTS,
            code: `SELECT product_name, unit_price,
       RANK()       OVER (ORDER BY unit_price DESC NULLS LAST) AS rnk,
       DENSE_RANK() OVER (ORDER BY unit_price DESC NULLS LAST) AS dense_rnk
FROM sh_products
ORDER BY unit_price DESC NULLS LAST, product_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price", "rnk", "dense_rnk"], rows: [["Caviar", "50.00", "1", "1"], ["Saffron", "50.00", "1", "1"], ["Truffle", "40.00", "3", "2"], ["Vanilla", "30.00", "4", "3"], ["Mystery box", null, "5", "4"]] },
            walkthrough: [
              { lines: [2, 2], md: "Two products share rank 1, so `RANK` jumps to **3**: `rnk = 2` returns nothing." },
              { lines: [3, 3], md: "`DENSE_RANK` = 2 is Truffle at **40**." },
            ],
            outputNote: SAMPLE,
          },
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: DENSE_RANK and OFFSET",
      kicker: "4",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT product_name, unit_price
FROM (
  SELECT product_name, unit_price,
         DENSE_RANK() OVER (ORDER BY unit_price DESC) AS rnk
  FROM products
) t
WHERE rnk = 2;`,
          caption: "Printed: `DENSE_RANK` returns every product at the second distinct price, with details.",
          annotations: [{ line: 4, note: "Northwind has no NULL prices; with NULLs, add `NULLS LAST` (section 5)." }],
        },
        {
          type: "table",
          columns: ["product_name", "unit_price"],
          rows: [["Thüringer Rostbratwurst", "123.79"]],
          tone: "result",
          caption: NW,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT DISTINCT unit_price
FROM products
ORDER BY unit_price DESC
LIMIT 1 OFFSET 1;`,
          caption: "Printed: `DISTINCT` with `OFFSET`. Northwind re-run: **123.79**.",
          annotations: [{ line: 1, note: "`DISTINCT` first, so a tied top value counts once." }],
        },
        {
          type: "example",
          example: {
            title: "No second value: one NULL row or no row",
            lang: "sql",
            setup: FLAT,
            code: `SELECT 'MAX form' AS method, COUNT(*) AS rows_returned, MAX(v) AS value
FROM (SELECT MAX(unit_price) AS v FROM sh_flat
      WHERE unit_price < (SELECT MAX(unit_price) FROM sh_flat)) m
UNION ALL
SELECT 'OFFSET form', COUNT(*), MAX(unit_price)
FROM (SELECT DISTINCT unit_price FROM sh_flat
      ORDER BY unit_price DESC LIMIT 1 OFFSET 1) o;`,
            run: "pglite",
            output: { kind: "table", columns: ["method", "rows_returned", "value"], rows: [["MAX form", "1", null], ["OFFSET form", "0", null]] },
            walkthrough: [
              { lines: [2, 3], md: "All prices are 10: nothing is below the max, yet `MAX` still returns **1 row** (NULL)." },
              { lines: [6, 7], md: "`OFFSET 1` over one distinct value returns **0 rows**." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "comparison",
          title: "Which one when",
          rowHeader: "Form",
          columns: [{ title: "No second value" }, { title: "Best for" }],
          rows: [
            { label: "MAX below MAX", cells: ["one row, **NULL** (the LeetCode requirement)", "one global value; index-friendly"], verdict: "good" },
            { label: "DENSE_RANK = 2", cells: ["no row", "details of every tied row; per-group and Nth-highest versions"], verdict: "good" },
            { label: "DISTINCT … OFFSET 1", cells: ["no row", "short queries; needs `DISTINCT` for ties"], verdict: "neutral" },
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
            title: "Ties and NULLs: four ways, one table",
            lang: "sql",
            setup: PRODUCTS,
            code: `SELECT 'MAX below MAX' AS method,
       (SELECT MAX(unit_price) FROM sh_products
        WHERE unit_price < (SELECT MAX(unit_price) FROM sh_products)) AS second_highest
UNION ALL
SELECT 'OFFSET 1, no DISTINCT',
       (SELECT unit_price FROM sh_products ORDER BY unit_price DESC NULLS LAST LIMIT 1 OFFSET 1)
UNION ALL
SELECT 'DISTINCT, OFFSET 1 (NULLs first)',
       (SELECT DISTINCT unit_price FROM sh_products ORDER BY unit_price DESC LIMIT 1 OFFSET 1)
UNION ALL
SELECT 'DISTINCT, OFFSET 1, NULLS LAST',
       (SELECT DISTINCT unit_price FROM sh_products ORDER BY unit_price DESC NULLS LAST LIMIT 1 OFFSET 1);`,
            run: "pglite",
            output: { kind: "table", columns: ["method", "second_highest"], rows: [["MAX below MAX", "40.00"], ["OFFSET 1, no DISTINCT", "50.00"], ["DISTINCT, OFFSET 1 (NULLs first)", "50.00"], ["DISTINCT, OFFSET 1, NULLS LAST", "40.00"]] },
            walkthrough: [
              { lines: [2, 3], md: "`MAX` ignores the NULL and the tie: **40**." },
              { lines: [6, 6], md: "Without `DISTINCT`, the second row is the tied **50**." },
              { lines: [9, 9], md: "`DESC` sorts NULL first: NULL, 50, 40, so OFFSET 1 gives **50**." },
              { lines: [12, 12], md: "`DISTINCT` + `NULLS LAST`: **40**." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**`ORDER BY … LIMIT 1 OFFSET 1` without `DISTINCT`:** a tie at the top returns the top value.",
            "**`RANK` instead of `DENSE_RANK`:** after a two-way tie for first, `RANK` skips 2, so `rnk = 2` returns nothing.",
            "**Forgetting NULLs:** `ORDER BY … DESC` puts NULLs first in PostgreSQL. Add `NULLS LAST` or filter them out.",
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
            "With a b-tree index on `unit_price`, both `MAX` lookups read the **end of the index** instead of the table.",
            "The **window version sorts the whole table**.",
            "One global value: prefer `MAX`. Per-group answers: use the window version ([Top N per group](/patterns/top-n-per-group)).",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`MAX(x) WHERE x < (SELECT MAX(x))`: always one row, NULL when there is no second value.",
    "`DENSE_RANK() = 2`: every tied row at the second distinct value.",
    "`OFFSET 1` needs `DISTINCT`, else a tied top value comes back.",
    "`RANK` skips 2 after a tie; `DENSE_RANK` does not.",
    "`DESC` puts NULLs first in PostgreSQL: `NULLS LAST`.",
  ],
});
