import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Four sample products whose prices match the printed visual (50, 40, 40, 30). Not Northwind rows. */
const TIES = `CREATE TABLE products (product_name text, unit_price numeric(10,2));
INSERT INTO products VALUES ('Alpha', 50.00), ('Bravo', 40.00), ('Charlie', 40.00), ('Delta', 30.00);`;
/** The same sample with a tie at the top. */
const TIE_AT_ONE = `CREATE TABLE products (product_name text, unit_price numeric(10,2));
INSERT INTO products VALUES ('Alpha', 50.00), ('Bravo', 50.00), ('Charlie', 40.00), ('Delta', 30.00);`;
/** The first sample plus one product without a price. */
const WITH_NULL = `CREATE TABLE products (product_name text, unit_price numeric(10,2));
INSERT INTO products VALUES ('Alpha', 50.00), ('Bravo', 40.00), ('Charlie', 40.00), ('Delta', 30.00), ('Echo', NULL);`;

const SAMPLE = "Run in PGlite on the labelled sample rows above (made-up product names), not on Northwind.";
const NW = "Re-run in PGlite on this site's Northwind data; the printed note shows no output.";

/** Handwritten counterpart of content/notes/window-functions/dense-rank.md (/notes/dense-rank). Converter TS5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dense-rank",
  sourceHash: "07891e1cf693",
  title: "DENSE_RANK: ties share a place, no gaps",
  summary: "DENSE_RANK() ranks rows inside each partition so that peers (equal ORDER BY values) share a rank and the next distinct value gets exactly the next number, so rank N is the N-th distinct value: the tool for Nth-highest and top-N distinct values per group.",
  author: "TS5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX8", notes: ["lead: fixed: row 3 label shortened, full query moved to the cell start, per HTS5 [minor].", "Content: passed. Printed source read side by side; all 14 headings covered (Quick revision = takeaways); 5/5 printed code fences verbatim; Northwind figures re-run in PGlite on the WHOLE northwind.sql: top-10 table, first tie 43.90 (Schoggi Schokolade, Vegie-spread) at rank 11, 2nd highest 123.79 (DENSE_RANK, OFFSET 1, MAX<MAX), DENSE_RANK(30) WITHIN GROUP = 23, top-3 per category first 6 of 24 rows with no revenue ties; 3 sample examples re-run and match.","Visual: changes-requested [minor]. Lead DOM scan qa/tn/sql-note-05-visual-desktop.json flags 'horizontal overflow 10px' on this note at 1280 px light+dark (mobile clean). Only note in the batch with long unbreakable inline-code comparison row labels, the likely cause: postgres / comparison 'Ways to get the N-th distinct value' row 3 label (dense-rank.ts:251) | \"`SELECT DISTINCT unit_price ... ORDER BY unit_price DESC OFFSET n-1 LIMIT 1`\" | \"`DISTINCT` + `OFFSET n-1 LIMIT 1`\" with the cell starting \"`SELECT DISTINCT unit_price ... ORDER BY unit_price DESC OFFSET n-1 LIMIT 1`: sort distinct values, skip n-1. ...\". Lead to re-scan desktop to confirm; if overflow persists, shorten row 2 label (dense-rank.ts:250) to \"`DENSE_RANK(30) WITHIN GROUP`\".","Checks: gate handwrittenNotes (13-note filter) 168/168 passed; static 0 broken/long/crowded; PDF 9 pages, 0 missing headings/code lines/out-of-page/overlaps/blank. Limitation: no screenshots; the overflow element is inferred from the spec, not observed.","HX8 re-check: diff vs pre-fix = row 3 label + cell only (plus review block). Label now \"`DISTINCT` + `OFFSET n-1 LIMIT 1`\", full query leads the cell, text matches HTS5. Re-scan qa/tn/sql-note-05-fix-visual-desktop.json and -mobile.json: bad [], dense-rank overflow 0 light+dark; fix-static and fix-pdf clean (9 pages, nothing missing). Gate note:(dense-rank|first-value|row-number) 34/34 passed. No screenshots."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: rank N is the N-th distinct value",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "DENSE_RANK()",
          md: "Returns the **number of distinct `ORDER BY` values** up to and including the current row's value, **within its partition**. Ties share a rank and **no number is skipped**: 1, 1, 2.",
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              columns: ["product_name", "unit_price"],
              rows: [["Alpha", "50.00"], ["Bravo", "40.00"], ["Charlie", "40.00"], ["Delta", "30.00"]],
              caption: "4 sample rows, prices as in the printed visual",
            },
          ],
          op: "RANK() vs DENSE_RANK() OVER (ORDER BY unit_price DESC)",
          opLang: "sql",
          output: {
            type: "table",
            columns: ["unit_price", "rnk", "dense_rnk"],
            rows: [["50.00", "1", "1"], ["40.00", "2", "2"], ["40.00", "2", "2"], ["30.00", "4", "3"]],
            highlightRows: [3],
            tone: "result",
          },
          caption: "Real output of the executed example below. After the tie at 40, `RANK` jumps to 4; `DENSE_RANK` continues with 3.",
        },
        {
          type: "code",
          lang: "text",
          code: `values:     50  40  40  30
RANK:        1   2   2   4
DENSE_RANK:  1   2   2   3   <- no gap`,
          caption: "The printed note's visual explanation.",
        },
        {
          type: "example",
          example: {
            title: "RANK and DENSE_RANK side by side",
            lang: "sql",
            setup: TIES,
            code: `SELECT product_name, unit_price,
       RANK()       OVER (ORDER BY unit_price DESC) AS rnk,
       DENSE_RANK() OVER (ORDER BY unit_price DESC) AS dense_rnk
FROM products
ORDER BY unit_price DESC, product_name;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price", "rnk", "dense_rnk"], rows: [["Alpha", "50.00", "1", "1"], ["Bravo", "40.00", "2", "2"], ["Charlie", "40.00", "2", "2"], ["Delta", "30.00", "4", "3"]] },
            walkthrough: [
              { lines: [2, 2], md: "`RANK` = 1 + the number of rows **before** this row's peer group, so Delta gets 1 + 3 = 4." },
              { lines: [3, 3], md: "`DENSE_RANK` = the number of **distinct** prices so far: 50, 40, 30 makes Delta 3." },
              { lines: [5, 5], md: "`product_name` is an added tie-breaker for display only; it does not change any rank." },
            ],
            outputNote: SAMPLE,
          },
        },
      ],
    },
    {
      id: "why-how",
      heading: "Why it matters and how it works",
      kicker: "2",
      covers: ["Why it matters", "How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How DENSE_RANK numbers rows",
            desc: "Rows are split into partitions and sorted by the ORDER BY key. Rows with equal keys (peers) share one value. Each new distinct key adds exactly 1 to the rank.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "part", label: "1. partition + sort", sub: "PARTITION BY, ORDER BY", tone: "definition" },
              { id: "peers", label: "2. peers share", sub: "equal keys, same rank" },
              { id: "next", label: "3. next distinct key", sub: "rank + 1, never more", tone: "result" },
            ],
            edges: [
              { id: "e1", from: "part", to: "peers" },
              { id: "e2", from: "peers", to: "next", label: "new value" },
            ],
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Nth highest / second highest** is a classic interview question.",
            "**Top 3 products by revenue per category** when ties should share a place: see [the practice question](/questions/q149-top-3-products-by-revenue-per-category).",
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "3",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "DENSE_RANK() OVER ([PARTITION BY p] ORDER BY k [DESC])",
          annotations: [{ line: 1, note: "No argument. `PARTITION BY` is optional (ranks restart per group); `ORDER BY` decides what counts as a tie. A frame clause is ignored." }],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: top 10, second highest, top 3 per category",
      kicker: "4",
      layout: "wide",
      covers: ["Simple examples", "Intermediate examples", "Advanced examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT product_name, unit_price,
       RANK()       OVER (ORDER BY unit_price DESC) AS rnk,
       DENSE_RANK() OVER (ORDER BY unit_price DESC) AS dense_rnk
FROM products
ORDER BY unit_price DESC
LIMIT 10;`,
          caption: "Simple example (printed).",
          annotations: [{ line: 5, note: "Sorted by price only: tied rows could come back in any order. Add a tie-breaker such as `product_name` for a stable list." }],
        },
        {
          type: "table",
          columns: ["product_name", "unit_price", "rnk", "dense_rnk"],
          rows: [["Côte de Blaye", "263.50", "1", "1"], ["Thüringer Rostbratwurst", "123.79", "2", "2"], ["Mishi Kobe Niku", "97.00", "3", "3"], ["…", "…", "…", "…"], ["Ipoh Coffee", "46.00", "9", "9"], ["Rössle Sauerkraut", "45.60", "10", "10"]],
          tone: "result",
          caption: `${NW} The top 10 prices are all different, so both columns agree; the first tie (43.90, Schoggi Schokolade and Vegie-spread) is rank 11.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT DISTINCT unit_price
FROM (
  SELECT unit_price, DENSE_RANK() OVER (ORDER BY unit_price DESC) AS dr
  FROM products
) t
WHERE dr = 2;`,
          caption: "Intermediate: second highest unit price overall (printed). Northwind re-run: **123.79**.",
          annotations: [
            { line: 3, note: "Rank inside the subquery: a window function cannot appear in `WHERE`." },
            { line: 1, note: "`DISTINCT`: several products may share the 2nd price; return the value once." },
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH rev AS (
  SELECT p.category_id, p.product_name,
         SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue
  FROM order_details od
  JOIN products p ON p.product_id = od.product_id
  GROUP BY p.category_id, p.product_name
), r AS (
  SELECT *, DENSE_RANK() OVER (PARTITION BY category_id ORDER BY revenue DESC) AS dr
  FROM rev
)
SELECT category_id, dr, product_name, ROUND(revenue::numeric, 2) AS revenue
FROM r
WHERE dr <= 3
ORDER BY category_id, dr;`,
          caption: "Advanced: top 3 revenue values per category (printed).",
          annotations: [
            { line: 6, note: "Step 1: one revenue row per product." },
            { line: 8, note: "Step 2: rank inside each category; ranks restart at 1." },
            { line: 13, note: "Step 3: keep the top 3 **distinct** revenue values; a tie can return more than 3 rows." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Top 3 per category: the CTE chain",
            desc: "The rev CTE aggregates order lines to one revenue row per product. The r CTE adds a DENSE_RANK per category. The outer query keeps rows with dr up to 3.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "od", label: "order_details + products", shape: "db" },
              { id: "rev", label: "rev", sub: "SUM per product" },
              { id: "r", label: "r", sub: "DENSE_RANK per category", tone: "definition" },
              { id: "out", label: "WHERE dr <= 3", tone: "result" },
            ],
            edges: [
              { from: "od", to: "rev", label: "GROUP BY" },
              { from: "rev", to: "r" },
              { from: "r", to: "out", label: "filter" },
            ],
          },
        },
        {
          type: "table",
          columns: ["category_id", "dr", "product_name", "revenue"],
          rows: [["1", "1", "Côte de Blaye", "17509.57"], ["1", "2", "Ipoh Coffee", "2371.30"], ["1", "3", "Lakkalikööri", "1914.30"], ["2", "1", "Northwoods Cranberry Sauce", "3148.00"], ["2", "2", "Gula Malacca", "2396.24"], ["2", "3", "Chef Anton's Cajun Seasoning", "1397.00"], ["…", "…", "…", "…"]],
          tone: "result",
          totalRows: 24,
          caption: `${NW} First 6 of 24 rows: 8 categories × 3, no revenue ties on this data.`,
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real-world uses",
      kicker: "5",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "comparison",
          title: "Ways to get the N-th distinct value",
          rowHeader: "Form",
          columns: [{ title: "What it does", tone: "definition" }],
          rows: [
            { label: "`DENSE_RANK() OVER (...)` and filter `= N`", cells: ["Rank every row, keep rank N; works per partition."] },
            { label: "`DENSE_RANK(30) WITHIN GROUP (ORDER BY unit_price DESC)`", cells: ["Hypothetical-set aggregate: the dense rank a price of 30 **would** get. Northwind re-run: **23**."] },
            { label: "`DISTINCT` + `OFFSET n-1 LIMIT 1`", cells: ["`SELECT DISTINCT unit_price ... ORDER BY unit_price DESC OFFSET n-1 LIMIT 1`: sort distinct values, skip n-1. Northwind re-run with n = 2: **123.79**."] },
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Salary bands** and **Nth highest salary per department**.",
            "**Medal tables** where ties share a place and the next place is not skipped.",
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "6",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "example",
          example: {
            title: "A tie at 1: RANK has no rank 2",
            lang: "sql",
            setup: TIE_AT_ONE,
            code: `SELECT product_name, unit_price,
       RANK()       OVER (ORDER BY unit_price DESC) AS rnk,
       DENSE_RANK() OVER (ORDER BY unit_price DESC) AS dr
FROM products
ORDER BY unit_price DESC, product_name;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price", "rnk", "dr"], rows: [["Alpha", "50.00", "1", "1"], ["Bravo", "50.00", "1", "1"], ["Charlie", "40.00", "3", "2"], ["Delta", "30.00", "4", "3"]] },
            walkthrough: [
              { lines: [2, 2], md: "`RANK` goes 1, 1, 3: a filter `rnk = 2` returns **no row**." },
              { lines: [3, 3], md: "`DENSE_RANK` goes 1, 1, 2: `dr = 2` finds 40.00, the second highest price." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "NULLs come first in DESC",
            lang: "sql",
            setup: WITH_NULL,
            code: `SELECT product_name, unit_price,
       DENSE_RANK() OVER (ORDER BY unit_price DESC)            AS dr_default,
       DENSE_RANK() OVER (ORDER BY unit_price DESC NULLS LAST) AS dr_nulls_last
FROM products
ORDER BY dr_nulls_last, product_name;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price", "dr_default", "dr_nulls_last"], rows: [["Alpha", "50.00", "2", "1"], ["Bravo", "40.00", "3", "2"], ["Charlie", "40.00", "3", "2"], ["Delta", "30.00", "4", "3"], ["Echo", null, "1", "4"]] },
            walkthrough: [
              { lines: [2, 2], md: "PostgreSQL sorts NULL as larger than any value: last in `ASC`, **first in `DESC`**, so Echo takes rank 1." },
              { lines: [3, 3], md: "`NULLS LAST` (or filtering out NULLs) gives the real highest price rank 1." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "Returning **duplicate rows** for the Nth value when several rows share it: add `DISTINCT` if only the value is needed.",
            "Using **`RANK`** and getting **no row for rank 2** because of a tie at 1.",
            "Forgetting **NULLs**: they can take rank 1 with `DESC`. Use `NULLS LAST` or filter them.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "7",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "**One sort per window** (per distinct `PARTITION BY` + `ORDER BY`).",
            "For just the 2nd highest value on an **indexed** column, `ORDER BY ... DESC OFFSET 1 LIMIT 1` over `DISTINCT` values may be cheaper.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: [
        "Interview questions",
        "Find the second highest price.",
        "Why DENSE_RANK and not RANK for Nth highest?",
        "What is the max DENSE_RANK in a partition?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Find the second highest price.", md: "`DENSE_RANK() OVER (ORDER BY unit_price DESC)` and filter `= 2`, or `SELECT MAX(unit_price) FROM products WHERE unit_price < (SELECT MAX(unit_price) FROM products)`. Both return **123.79** on Northwind (re-run)." },
            { title: "Why DENSE_RANK and not RANK for Nth highest?", md: "`RANK` leaves **gaps after ties**, so rank N might not exist. `DENSE_RANK` maps rank N to the **N-th distinct value**." },
            { title: "What is the max DENSE_RANK in a partition?", md: "The **number of distinct sort values** in that partition." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Ties share rank, no gaps: 1, 1, 2.",
    "Rank N = N-th distinct value.",
    "Best for Nth highest and top-N distinct values.",
    "Watch NULLs with `DESC`: they rank first.",
    "The frame clause is ignored.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
