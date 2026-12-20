import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Three made-up categories (Spice has no products) and seven products: a tie at 20 in Tea, a NULL price in Jam. */
const SHOP = `DROP TABLE IF EXISTS tn_products CASCADE;
DROP TABLE IF EXISTS tn_categories CASCADE;
CREATE TABLE tn_categories (category_id int PRIMARY KEY, category_name text);
INSERT INTO tn_categories VALUES (1, 'Tea'), (2, 'Jam'), (3, 'Spice');
CREATE TABLE tn_products (product_id int PRIMARY KEY, category_id int, product_name text, unit_price numeric(6,2));
INSERT INTO tn_products VALUES
  (1, 1, 'Assam', 30), (2, 1, 'Darjeeling', 20), (3, 1, 'Earl Grey', 20), (4, 1, 'Sencha', 10),
  (5, 2, 'Fig', 50), (6, 2, 'Plum', NULL), (7, 2, 'Quince', 40);`;

const SAMPLE = "Added example. Run in PGlite on the labelled sample rows above, not on Northwind.";
const NW = "Re-run in PGlite on this site's whole Northwind data (`northwind.sql`); the printed pattern shows no output.";

/** Handwritten counterpart of content/patterns/top-n-per-group.md (/patterns/top-n-per-group). Converter TP3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:top-n-per-group",
  sourceHash: "83f0630f71fd",
  title: "Top N per group",
  summary: "Return the top N rows of each group by numbering rows with ROW_NUMBER() OVER (PARTITION BY group ORDER BY metric DESC, tie-breaker) and keeping rn <= N in an outer query; DENSE_RANK keeps ties, and LATERAL ... LIMIT N reads few rows per group with the right index.",
  author: "TP3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTP3", notes: ["Content: passed. Re-run: 24 rows head/tail match; ROW_NUMBER, DENSE_RANK and LATERAL sets are identical (0 rows in each EXCEPT direction); no tie among positions 1-4 of any category; no NULL prices. Unordered DENSE_RANK ties and the LATERAL missing tie-breaker are flagged. CROSS vs LEFT JOIN LATERAL, NULLS LAST and missing PARTITION BY are correct.", "Visual: passed. 6-node partition/number/cut flow.", "Checks (HTP3): printed source read side by side; all 8 printed headings taught; owner-brief items present (problem/use case, PostgreSQL, sample tables, expected output, how it works, diagram, performance, mistakes/edge cases, when-to-use grid); printed code verbatim; gate handwrittenNotes -t pattern:(12 refs) 160/160 passed (every pglite sample output re-run); every Northwind-captioned table re-run by HTP3 in PGlite on the WHOLE public/data/northwind.sql (incl. the 719-722 UPDATEs), elided tables compared head and tail; prose site claims re-run; walkthrough and annotation line refs checked; static 0 broken/long/crowded; PDF 0 missing headings/code lines, 0 out-of-page/overlaps/blank; lead DOM scan 390/1280 light/dark bad: []. Limitation: no screenshots, so layout and edge routing are judged from the spec and JSON only."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: for each X, the top N Y",
      kicker: "1",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Top N per group",
          md: "Return the **top N rows of each group**, for example the three most expensive products in every category.",
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "**Best sellers per category**, top customers per employee, latest N orders per customer.",
            "Any **\"for each X, the top N Y\"** question.",
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Practice: [Highest-revenue product per category](/questions/q14-highest-revenue-product-per-category), [Top 3 products by revenue per category](/questions/q149-top-3-products-by-revenue-per-category), [Best customer per employee](/questions/q23-best-customer-per-employee), [Highest-revenue product per category (CTE + window)](/questions/q24-highest-revenue-product-per-category-cte-window-function).",
            "Notes: [ROW_NUMBER](/notes/row-number), [DENSE_RANK](/notes/dense-rank), [PARTITION BY](/notes/partition-by), [Ranking within groups](/notes/ranking-within-groups). Pattern: [Nth highest](/patterns/nth-highest).",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: ROW_NUMBER per partition, keep rn <= N",
      kicker: "2",
      layout: "wide",
      covers: ["Solution"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT category_id, product_name, unit_price
FROM (
  SELECT category_id, product_name, unit_price,
         ROW_NUMBER() OVER (PARTITION BY category_id
                            ORDER BY unit_price DESC, product_id) AS rn
  FROM products
) t
WHERE rn <= 3
ORDER BY category_id, rn;`,
          caption: "Printed solution: the three most expensive products in every category.",
          annotations: [
            { line: 4, note: "Numbering restarts at 1 for each category." },
            { line: 5, note: "Most expensive first; `product_id` breaks ties, so the result is fixed." },
            { line: 8, note: "Filter in the **outer** query: windows run after `WHERE`." },
          ],
        },
        {
          type: "table",
          columns: ["category_id", "product_name", "unit_price"],
          rows: [["1", "Côte de Blaye", "263.50"], ["1", "Ipoh Coffee", "46.00"], ["1", "Chang", "19.00"], ["2", "Vegie-spread", "43.90"], ["2", "Northwoods Cranberry Sauce", "40.00"], ["2", "Sirop d'érable", "28.50"], ["…", "…", "…"], ["8", "Gravad lax", "26.00"]],
          totalRows: 24,
          tone: "result",
          caption: `${NW} First 6 and last of 24 rows: 8 categories x 3. No category has a tie inside its top 3, and no price is NULL, so the DENSE_RANK and LATERAL alternatives return the same 24 products here.`,
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Partition, number, cut at N",
            desc: "Products are split into one partition per category. Inside each partition they are sorted by unit_price descending, with product_id as tie-breaker. ROW_NUMBER numbers them 1, 2, 3, 4 and starts again at 1 in the next partition. The outer query keeps the rows numbered up to N.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "part", label: "PARTITION BY category", sub: "one group each", tone: "definition" },
              { id: "sort", label: "ORDER BY price DESC", sub: "+ product_id" },
              { id: "num", label: "ROW_NUMBER()", sub: "1, 2, 3 … per group" },
              { id: "cut", label: "rn <= N ?", shape: "diamond" },
              { id: "keep", label: "keep", tone: "result" },
              { id: "drop", label: "drop", tone: "warning" },
            ],
            edges: [
              { from: "part", to: "sort" },
              { from: "sort", to: "num" },
              { from: "num", to: "cut" },
              { from: "cut", to: "keep", label: "yes" },
              { from: "cut", to: "drop", label: "no" },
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
            { title: "1. Sort", md: "PostgreSQL sorts products by `category_id`, then `unit_price DESC`." },
            { title: "2. Number", md: "`ROW_NUMBER` assigns 1, 2, 3, … and **restarts at 1** for each new category." },
            { title: "3. Cut", md: "The outer `WHERE rn <= 3` keeps the first three of each category." },
            { title: "4. Order", md: "The final `ORDER BY` lists them by category and rank." },
          ],
        },
        {
          type: "example",
          example: {
            title: "Three numberings on a tie and a NULL",
            lang: "sql",
            setup: SHOP,
            code: `SELECT category_id, product_name, unit_price,
       ROW_NUMBER() OVER (PARTITION BY category_id
                          ORDER BY unit_price DESC NULLS LAST, product_id) AS rn,
       RANK()       OVER w AS rnk,
       DENSE_RANK() OVER w AS dense_rnk
FROM tn_products
WINDOW w AS (PARTITION BY category_id ORDER BY unit_price DESC NULLS LAST)
ORDER BY category_id, unit_price DESC NULLS LAST, product_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["category_id", "product_name", "unit_price", "rn", "rnk", "dense_rnk"], rows: [["1", "Assam", "30.00", "1", "1", "1"], ["1", "Darjeeling", "20.00", "2", "2", "2"], ["1", "Earl Grey", "20.00", "3", "2", "2"], ["1", "Sencha", "10.00", "4", "4", "3"], ["2", "Fig", "50.00", "1", "1", "1"], ["2", "Quince", "40.00", "2", "2", "2"], ["2", "Plum", null, "3", "3", "3"]] },
            walkthrough: [
              { lines: [2, 3], md: "Top 2 by `rn`: exactly 2 rows per category, so only one of the tied teas; `product_id` decides which, on every run." },
              { lines: [4, 5], md: "Top 2 by `rnk` or `dense_rnk`: both tied teas (3 rows). For N = 3, `RANK` keeps 3 teas, `DENSE_RANK` keeps all 4." },
              { lines: [7, 7], md: "`NULLS LAST`: the unpriced Plum ranks last, not first." },
            ],
            outputNote: SAMPLE,
          },
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: keep ties, or LATERAL … LIMIT",
      kicker: "4",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT category_id, product_name, unit_price
FROM (
  SELECT category_id, product_name, unit_price,
         DENSE_RANK() OVER (PARTITION BY category_id ORDER BY unit_price DESC) AS rnk
  FROM products
) t
WHERE rnk <= 3
ORDER BY category_id, rnk;`,
          caption: "Printed: include ties with `DENSE_RANK` (a group can return more than N rows). Tied rows share an `rnk`, so their order within the output is not fixed.",
          annotations: [{ line: 7, note: "Top 3 **distinct prices**, every product at those prices." }],
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT c.category_name, p.product_name, p.unit_price
FROM categories c
CROSS JOIN LATERAL (
  SELECT product_name, unit_price
  FROM products p
  WHERE p.category_id = c.category_id
  ORDER BY unit_price DESC
  LIMIT 3
) p
ORDER BY c.category_name, p.unit_price DESC;`,
          caption: "Printed: `LATERAL` runs a small `LIMIT` query per group (PostgreSQL).",
          annotations: [
            { line: 3, note: "The subquery can see `c`: one run per category." },
            { line: 7, note: "No tie-breaker: on a tie at the 3rd place, which product is kept is not fixed." },
            { line: 8, note: "At most 3 rows per category." },
          ],
        },
        {
          type: "example",
          example: {
            title: "CROSS JOIN LATERAL drops an empty group, LEFT JOIN LATERAL keeps it",
            lang: "sql",
            setup: SHOP,
            code: `SELECT 'CROSS JOIN LATERAL' AS join_type, c.category_name, p.product_name, p.unit_price
FROM tn_categories c
CROSS JOIN LATERAL (
  SELECT product_name, unit_price FROM tn_products p
  WHERE p.category_id = c.category_id
  ORDER BY unit_price DESC NULLS LAST, product_id LIMIT 2
) p
UNION ALL
SELECT 'LEFT JOIN LATERAL', c.category_name, p.product_name, p.unit_price
FROM tn_categories c
LEFT JOIN LATERAL (
  SELECT product_name, unit_price FROM tn_products p
  WHERE p.category_id = c.category_id
  ORDER BY unit_price DESC NULLS LAST, product_id LIMIT 2
) p ON true
ORDER BY join_type, category_name, unit_price DESC NULLS LAST, product_name;`,
            run: "pglite",
            output: { kind: "table", columns: ["join_type", "category_name", "product_name", "unit_price"], rows: [["CROSS JOIN LATERAL", "Jam", "Fig", "50.00"], ["CROSS JOIN LATERAL", "Jam", "Quince", "40.00"], ["CROSS JOIN LATERAL", "Tea", "Assam", "30.00"], ["CROSS JOIN LATERAL", "Tea", "Darjeeling", "20.00"], ["LEFT JOIN LATERAL", "Jam", "Fig", "50.00"], ["LEFT JOIN LATERAL", "Jam", "Quince", "40.00"], ["LEFT JOIN LATERAL", "Spice", null, null], ["LEFT JOIN LATERAL", "Tea", "Assam", "30.00"], ["LEFT JOIN LATERAL", "Tea", "Darjeeling", "20.00"]] },
            walkthrough: [
              { lines: [3, 7], md: "Spice has no products, so its lateral query returns nothing and `CROSS JOIN` drops Spice." },
              { lines: [11, 15], md: "`LEFT JOIN LATERAL … ON true` keeps Spice with NULLs." },
              { lines: [6, 6], md: "`NULLS LAST` keeps the unpriced Plum out of Jam's top 2; `product_id` fixes the tie." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "comparison",
          title: "Which one when",
          rowHeader: "Method",
          columns: [{ title: "Returns" }, { title: "Best when" }],
          rows: [
            { label: "ROW_NUMBER <= N", cells: ["**exactly N** rows per group", "a fixed-size list; add a tie-breaker"], verdict: "good" },
            { label: "DENSE_RANK <= N", cells: ["**N distinct values**, maybe more rows", "ties must all appear"], verdict: "good" },
            { label: "LATERAL … LIMIT N", cells: ["at most N rows per group", "few groups and an index on `(category_id, unit_price)`"], verdict: "neutral" },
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
            title: "No NULLS LAST: an unpriced product ranks first",
            lang: "sql",
            setup: SHOP,
            code: `SELECT category_id, product_name, unit_price, rn
FROM (
  SELECT category_id, product_name, unit_price,
         ROW_NUMBER() OVER (PARTITION BY category_id
                            ORDER BY unit_price DESC, product_id) AS rn
  FROM tn_products
) t
WHERE rn <= 2
ORDER BY category_id, rn;`,
            run: "pglite",
            output: { kind: "table", columns: ["category_id", "product_name", "unit_price", "rn"], rows: [["1", "Assam", "30.00", "1"], ["1", "Darjeeling", "20.00", "2"], ["2", "Plum", null, "1"], ["2", "Fig", "50.00", "2"]] },
            walkthrough: [
              { lines: [5, 5], md: "The printed ordering. `DESC` puts NULL **first** in PostgreSQL, so Plum is Jam's \"top\" product. Use `unit_price DESC NULLS LAST` when the column can be NULL." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "Forgetting PARTITION BY ranks the whole table",
            lang: "sql",
            setup: SHOP,
            code: `SELECT product_name, category_id, unit_price, rn
FROM (SELECT product_name, category_id, unit_price,
             ROW_NUMBER() OVER (ORDER BY unit_price DESC NULLS LAST, product_id) AS rn
      FROM tn_products) t
WHERE rn <= 2
ORDER BY rn;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "category_id", "unit_price", "rn"], rows: [["Fig", "2", "50.00", "1"], ["Quince", "2", "40.00", "2"]] },
            walkthrough: [{ lines: [3, 3], md: "One numbering for all products: the top 2 **overall**, both Jam. Tea gets nothing." }],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Forgetting `PARTITION BY`:** ranks the whole table instead of each group.",
            "**Filtering the window result in the same `WHERE`:** not allowed. Wrap it in a subquery or CTE.",
            "**No tie-breaker** in `ORDER BY` with `ROW_NUMBER`: tied rows swap between runs.",
            "**NULLs first** (added): `DESC` sorts NULL to the top; add `NULLS LAST`.",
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
          type: "compare",
          left: {
            title: "Window version",
            blocks: [{ type: "prose", md: "Sorts the **whole table** by partition and order keys, then keeps N rows per group." }],
          },
          right: {
            title: "LATERAL version",
            tone: "result",
            blocks: [
              { type: "code", lang: "sql", code: "CREATE INDEX ON products (category_id, unit_price DESC);" },
              { type: "prose", md: "With this index, `LATERAL` reads only **N index entries per group**." },
            ],
          },
          verdict: "Many groups or no index: the window. Few groups, big table, matching index: `LATERAL`.",
        },
      ],
    },
  ],
  takeaways: [
    "`ROW_NUMBER() OVER (PARTITION BY g ORDER BY x DESC, id)`, then `rn <= N` outside.",
    "`ROW_NUMBER`: exactly N rows. `DENSE_RANK`: N distinct values, ties included.",
    "Add a unique tie-breaker, and `NULLS LAST` when the metric can be NULL.",
    "`LATERAL … LIMIT N` per group; `LEFT JOIN LATERAL … ON true` keeps empty groups.",
    "Index `(group, metric DESC)` for the LATERAL form.",
  ],
});
