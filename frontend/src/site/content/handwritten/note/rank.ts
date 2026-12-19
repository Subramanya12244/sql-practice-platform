import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Four made-up products whose prices match the printed visual (50, 40, 40, 30). Not Northwind rows. */
const TIES = `DROP TABLE IF EXISTS products;
CREATE TABLE products (product_name text, unit_price int);
INSERT INTO products VALUES ('Alpha', 50), ('Bravo', 40), ('Charlie', 40), ('Delta', 30);`;
/** The same idea with a tie at the top. */
const TOP_TIE = `DROP TABLE IF EXISTS products;
CREATE TABLE products (product_name text, unit_price int);
INSERT INTO products VALUES ('Alpha', 50), ('Bravo', 50), ('Charlie', 40), ('Delta', 30);`;
/** Five made-up products with a tie at third place. */
const CUT_TIE = `DROP TABLE IF EXISTS products;
CREATE TABLE products (product_name text, unit_price int);
INSERT INTO products VALUES ('Alpha', 50), ('Bravo', 40), ('Charlie', 30), ('Delta', 30), ('Echo', 20);`;

const SAMPLE = "Run in PGlite on the labelled sample rows above (made-up product names), not on Northwind.";
const NW = "Re-run in PGlite on this site's Northwind data; the printed note shows no output.";

/** Handwritten counterpart of content/notes/window-functions/rank.md (/notes/rank). Converter TS5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:rank",
  sourceHash: "cd72a2650965",
  title: "RANK: ties share a place, gaps follow",
  summary: "RANK() is competition ranking: it returns 1 + the number of rows that sort strictly before the current row in its partition, so peers share a rank and the next rank jumps by the size of the tie (1, 1, 3); the tool for tie-safe top-1 per group.",
  author: "TS5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS5", notes: ["Content: passed. Printed source read side by side; all 14 headings covered (Quick revision = takeaways); 5/5 printed fences verbatim; printed Markdown-table visual redrawn as a transform and confirmed by an executed example with an added, labelled product_name tie-break for ROW_NUMBER; 4 Northwind tables re-run in PGlite on the WHOLE northwind.sql and match (top-10 distinct prices; rnk = 1 per category, 8 rows, no top ties; q14 revenue, 8 rows; employee counts with seven-way tie at 2 and NULL employee at 9, sorted by an added, labelled employee_id key, PGlite's raw order differs as expected); RANK(50) WITHIN GROUP = 8 with 7 dearer products; 6 sample examples match; walkthrough/annotation lines checked.","Visual: passed. DOM scan 390/1280 light/dark clean; static 0 broken/long/crowded; PDF 11 pages, 0 missing/out-of-page/overlaps/blank. Limitation: no screenshots."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: competition ranking",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "RANK()",
          md: "Returns **1 + the number of rows that sort strictly before** the current row in its partition. Peers (equal `ORDER BY` values) get the **same rank**; **gaps follow ties**. Two people tie for 1st, the next is 3rd.",
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["product_name", "unit_price"], rows: [["Alpha", "50"], ["Bravo", "40"], ["Charlie", "40"], ["Delta", "30"]], caption: "4 sample rows, prices as in the printed visual" }],
          op: "ROW_NUMBER / RANK / DENSE_RANK OVER (ORDER BY unit_price DESC)",
          opLang: "sql",
          output: {
            type: "table",
            columns: ["price", "ROW_NUMBER", "RANK", "DENSE_RANK"],
            rows: [["50", "1", "1", "1"], ["40", "2", "2", "2"], ["40", "3", "2", "2"], ["30", "4", "4", "3"]],
            highlightCols: [2],
            tone: "result",
          },
          caption: "The printed note's visual explanation (a table of prices 50, 40, 40, 30), confirmed by the executed example below. After the tie at 40, `RANK` jumps to **4**: 3 rows sort before 30.",
        },
        {
          type: "example",
          example: {
            title: "The visual, executed",
            lang: "sql",
            setup: TIES,
            code: `SELECT product_name, unit_price,
       ROW_NUMBER() OVER (ORDER BY unit_price DESC, product_name) AS row_number,
       RANK()       OVER (ORDER BY unit_price DESC) AS rank,
       DENSE_RANK() OVER (ORDER BY unit_price DESC) AS dense_rank
FROM products
ORDER BY unit_price DESC, product_name;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price", "row_number", "rank", "dense_rank"], rows: [["Alpha", "50", "1", "1", "1"], ["Bravo", "40", "2", "2", "2"], ["Charlie", "40", "3", "2", "2"], ["Delta", "30", "4", "4", "3"]] },
            walkthrough: [
              { lines: [2, 2], md: "`product_name` is an **added** tie-breaker so `ROW_NUMBER` gives Bravo 2 and Charlie 3 on every run." },
              { lines: [3, 3], md: "Bravo and Charlie are peers: both rank 2. Delta has 3 rows before it, so 1 + 3 = **4**." },
              { lines: [4, 4], md: "For contrast: `DENSE_RANK` gives Delta 3, no gap." },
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
            title: "How RANK numbers rows",
            desc: "Rows are partitioned and sorted. Rows equal on all ORDER BY keys are peers and share a rank r. After a peer group of size k with rank r, the next rank is r plus k. Without ORDER BY all rows are peers and get rank 1.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "sort", label: "1. partition + sort", tone: "definition" },
              { id: "peer", label: "2. peers share rank r", sub: "equal on all keys" },
              { id: "next", label: "3. next rank = r + k", sub: "k = size of the tie", tone: "result" },
            ],
            edges: [
              { from: "sort", to: "peer" },
              { from: "peer", to: "next", label: "new value" },
            ],
          },
        },
        { type: "margin", tone: "highlight", md: "**No `ORDER BY`:** every row is a peer, so every row gets rank 1." },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Tie-safe \"top 1 per group\"** questions: [Highest-revenue product per category](/questions/q14-highest-revenue-product-per-category), [Best customer per employee](/questions/q23-best-customer-per-employee), [the CTE + window version](/questions/q24-highest-revenue-product-per-category-cte-window-function).",
            "Interviewers almost always ask **RANK vs DENSE_RANK vs ROW_NUMBER**: practise with [RANK vs DENSE_RANK on product prices](/questions/q148-rank-vs-dense-rank-product-prices).",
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
          code: "RANK() OVER ([PARTITION BY p] ORDER BY k [DESC])",
          annotations: [{ line: 1, note: "No argument. `ORDER BY` decides what counts as a tie; `DESC` for \"highest first\". A frame clause is ignored." }],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples on Northwind",
      kicker: "4",
      layout: "wide",
      covers: ["Simple examples", "Intermediate examples", "Advanced examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT product_name, unit_price,
       RANK() OVER (ORDER BY unit_price DESC) AS price_rank
FROM products
ORDER BY price_rank, product_name
LIMIT 10;`,
          caption: "Simple: price rank over all products (printed).",
          annotations: [{ line: 4, note: "`product_name` makes the display order fixed when ranks tie." }],
        },
        {
          type: "table",
          columns: ["product_name", "unit_price", "price_rank"],
          rows: [["Côte de Blaye", "263.50", "1"], ["Thüringer Rostbratwurst", "123.79", "2"], ["Mishi Kobe Niku", "97.00", "3"], ["Sir Rodney's Marmalade", "81.00", "4"], ["Carnarvon Tigers", "62.50", "5"], ["…", "…", "…"]],
          tone: "result",
          caption: `${NW} First 5 of 10 rows; the top 10 prices are all distinct, so no rank repeats here.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH r AS (
  SELECT category_id, product_name, unit_price,
         RANK() OVER (PARTITION BY category_id ORDER BY unit_price DESC) AS rnk
  FROM products
)
SELECT category_id, product_name, unit_price
FROM r
WHERE rnk = 1
ORDER BY category_id;`,
          caption: "Intermediate: most expensive product(s) per category, keeping ties (printed).",
          annotations: [
            { line: 3, note: "Ranks restart in every category." },
            { line: 8, note: "Every product tied for the top price has `rnk = 1`, so all of them are kept." },
          ],
        },
        {
          type: "table",
          columns: ["category_id", "product_name", "unit_price"],
          rows: [["1", "Côte de Blaye", "263.50"], ["2", "Vegie-spread", "43.90"], ["3", "Sir Rodney's Marmalade", "81.00"], ["4", "Raclette Courdavault", "55.00"], ["…", "…", "…"]],
          totalRows: 8,
          tone: "result",
          caption: `${NW} First 4 of 8 rows: no category has a tie at the top, so one row each.`,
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
  SELECT *, RANK() OVER (PARTITION BY category_id ORDER BY revenue DESC) AS rnk
  FROM rev
)
SELECT category_id, product_name, ROUND(revenue::numeric, 2) AS revenue
FROM r
WHERE rnk = 1
ORDER BY category_id;`,
          caption: "Advanced: highest-revenue product per category, [question 14](/questions/q14-highest-revenue-product-per-category) (printed).",
          annotations: [
            { line: 6, note: "Aggregate first: one revenue per product." },
            { line: 8, note: "Then rank the aggregated rows per category." },
          ],
        },
        {
          type: "table",
          columns: ["category_id", "product_name", "revenue"],
          rows: [["1", "Côte de Blaye", "17509.57"], ["2", "Northwoods Cranberry Sauce", "3148.00"], ["3", "Sir Rodney's Marmalade", "5576.85"], ["4", "Mascarpone Fabioli", "4185.60"], ["…", "…", "…"]],
          totalRows: 8,
          tone: "result",
          caption: `${NW} First 4 of 8 rows.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT o.employee_id,
       COUNT(*) AS orders,
       RANK() OVER (ORDER BY COUNT(*) DESC) AS rnk
FROM orders o
GROUP BY o.employee_id
ORDER BY rnk;`,
          caption: "Advanced: window over an aggregate directly, in one level (printed).",
          annotations: [{ line: 3, note: "`COUNT(*)` is computed by `GROUP BY` first; the window then ranks the grouped rows." }],
        },
        {
          type: "table",
          columns: ["employee_id", "orders", "rnk"],
          rows: [["6", "22", "1"], ["1", "11", "2"], ["2", "11", "2"], ["3", "11", "2"], ["4", "11", "2"], ["7", "11", "2"], ["8", "11", "2"], ["9", "11", "2"], [null, "1", "9"]],
          highlightRows: [8],
          tone: "result",
          caption: `${NW} Seven employees tie at rank 2, so the next rank is **2 + 7 = 9** (the one order without an employee). The printed \`ORDER BY rnk\` leaves the tied rows in any order; this re-run added \`employee_id\` as a final sort key for display.`,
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
          title: "Related PostgreSQL functions (checked in PGlite)",
          rowHeader: "Function",
          columns: [{ title: "What it returns" }],
          rows: [
            { label: "`RANK(value) WITHIN GROUP (ORDER BY col)`", cells: ["Hypothetical-set **aggregate**: the rank `value` **would** have. On Northwind, `RANK(50) WITHIN GROUP (ORDER BY unit_price DESC)` = **8** (7 products cost more)."] },
            { label: "`PERCENT_RANK()`", cells: ["`(rank - 1) / (rows - 1)`, from 0 to 1."] },
          ],
        },
        {
          type: "example",
          example: {
            title: "PERCENT_RANK from RANK",
            lang: "sql",
            setup: TIES,
            code: `SELECT product_name, unit_price,
       RANK()         OVER (ORDER BY unit_price DESC) AS rnk,
       PERCENT_RANK() OVER (ORDER BY unit_price DESC) AS pct_rank
FROM products
ORDER BY unit_price DESC, product_name;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price", "rnk", "pct_rank"], rows: [["Alpha", "50", "1", "0"], ["Bravo", "40", "2", "0.3333333333333333"], ["Charlie", "40", "2", "0.3333333333333333"], ["Delta", "30", "4", "1"]] },
            walkthrough: [{ lines: [3, 3], md: "4 rows: Bravo gives (2 − 1) / (4 − 1) = 1/3; Delta gives (4 − 1) / 3 = 1." }],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "Hypothetical rank of a new price",
            lang: "sql",
            setup: TIES,
            code: `SELECT RANK(45) WITHIN GROUP (ORDER BY unit_price DESC) AS rank_of_45,
       RANK(40) WITHIN GROUP (ORDER BY unit_price DESC) AS rank_of_40
FROM products;`,
            run: "pglite",
            output: { kind: "table", columns: ["rank_of_45", "rank_of_40"], rows: [["2", "2"]] },
            walkthrough: [{ lines: [1, 2], md: "One row, not one per product: it is an aggregate. 45 would follow 50, so rank 2; 40 would tie with Bravo and Charlie, also rank 2." }],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: ["**Leaderboards** and sales contests.", "**Best seller per region**, ties included.", "**\"Who placed in the top 3\"**, where ties expand the list."],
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
            title: "rnk = 2 can be missing",
            lang: "sql",
            setup: TOP_TIE,
            code: `SELECT product_name, unit_price,
       RANK()       OVER (ORDER BY unit_price DESC) AS rnk,
       DENSE_RANK() OVER (ORDER BY unit_price DESC) AS drnk
FROM products
ORDER BY unit_price DESC, product_name;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price", "rnk", "drnk"], rows: [["Alpha", "50", "1", "1"], ["Bravo", "50", "1", "1"], ["Charlie", "40", "3", "2"], ["Delta", "30", "4", "3"]] },
            walkthrough: [
              { lines: [2, 2], md: "Two rows tie for 1st, so no row has rank 2: `WHERE rnk = 2` returns nothing." },
              { lines: [3, 3], md: "For the \"2nd distinct price\" use `DENSE_RANK`: Charlie is 2." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "rnk <= 3 can return more than 3 rows",
            lang: "sql",
            setup: CUT_TIE,
            code: `WITH r AS (
  SELECT product_name, unit_price,
         RANK() OVER (ORDER BY unit_price DESC) AS rnk
  FROM products
)
SELECT product_name, unit_price, rnk
FROM r
WHERE rnk <= 3
ORDER BY rnk, product_name;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price", "rnk"], rows: [["Alpha", "50", "1"], ["Bravo", "40", "2"], ["Charlie", "30", "3"], ["Delta", "30", "3"]] },
            walkthrough: [{ lines: [8, 8], md: "Charlie and Delta tie for 3rd: **4 rows** come back." }],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "Forgetting DESC ranks the cheapest first",
            lang: "sql",
            setup: TIES,
            code: `SELECT product_name, unit_price,
       RANK() OVER (ORDER BY unit_price)      AS rank_asc,
       RANK() OVER (ORDER BY unit_price DESC) AS rank_desc
FROM products
ORDER BY unit_price DESC, product_name;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price", "rank_asc", "rank_desc"], rows: [["Alpha", "50", "4", "1"], ["Bravo", "40", "2", "2"], ["Charlie", "40", "2", "2"], ["Delta", "30", "1", "4"]] },
            walkthrough: [{ lines: [2, 2], md: "Ascending by default: the **cheapest** product gets rank 1." }],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Using `RANK` for \"Nth distinct value\":** gaps can make `rnk = 3` missing. Use `DENSE_RANK`.",
            "**Expecting `WHERE rnk <= 3` to return exactly 3 rows:** ties can return more.",
            "**Forgetting `DESC`** for \"highest\".",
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
            "**One sort per window definition**, as for the other ranking functions.",
            "**Filter the rank in an outer query** after computing it (CTE or subquery).",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: ["Interview questions", "What does RANK return for ties?", "When would RANK be preferred over ROW_NUMBER?", "Can rnk = 2 be missing with RANK?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What does RANK return for ties?", md: "The **same rank** for all peers, then it skips: **1, 1, 3**." },
            { title: "When would RANK be preferred over ROW_NUMBER?", md: "When **all tied rows must be returned**, such as every product sharing the top revenue." },
            { title: "Can rnk = 2 be missing with RANK?", md: "**Yes**: if two rows tie for rank 1, the next rank is 3 (section 6)." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Ties share rank; gaps after ties.",
    "Rank = 1 + count of rows strictly ahead.",
    "Tie-safe top-1: `WHERE rnk = 1`.",
    "For Nth distinct value use `DENSE_RANK`.",
    "Frame ignored.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
