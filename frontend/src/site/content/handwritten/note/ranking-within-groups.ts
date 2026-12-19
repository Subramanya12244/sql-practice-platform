import { defineHandwrittenNote } from "../../../lib/dual/types";

/** The printed visual's two illustrative groups: A (90, 70, 70, 20) and B (50, 40, 30), with made-up item names. */
const VISUAL = `DROP TABLE IF EXISTS items;
CREATE TABLE items (grp text, item text, price int);
INSERT INTO items VALUES ('A', 'a1', 90), ('A', 'a2', 70), ('A', 'a3', 70), ('A', 'a4', 20), ('B', 'b1', 50), ('B', 'b2', 40), ('B', 'b3', 30);`;
/** The same groups with a second item at B's top price. */
const TOP_TIE = `${VISUAL}
INSERT INTO items VALUES ('B', 'b0', 50);`;
/** Made-up sales lines: one product wins on a single line, another on total revenue. */
const LINES = `DROP TABLE IF EXISTS sales;
CREATE TABLE sales (category text, product text, amount int);
INSERT INTO sales VALUES ('Tea', 'Green', 30), ('Tea', 'Green', 30), ('Tea', 'Black', 50), ('Jam', 'Plum', 12), ('Jam', 'Fig', 8), ('Jam', 'Fig', 8);`;
/** Five made-up customer revenues. */
const BUCKETS = `DROP TABLE IF EXISTS rev;
CREATE TABLE rev (customer_id text, revenue int);
INSERT INTO rev VALUES ('c1', 100), ('c2', 80), ('c3', 60), ('c4', 40), ('c5', 20);`;

const SAMPLE = "Run in PGlite on the labelled sample rows above (made-up names), not on Northwind.";
const NW = "Re-run in PGlite on this site's Northwind data; the printed note shows no output.";

/** Handwritten counterpart of content/notes/window-functions/ranking-within-groups.md (/notes/ranking-within-groups). Converter TS5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:ranking-within-groups",
  sourceHash: "a9c1a2a88075",
  title: "Ranking within groups: top N per group",
  summary: "Ranking within groups applies ROW_NUMBER, RANK or DENSE_RANK with PARTITION BY group ORDER BY metric so ranks restart per group; the recipe is aggregate, rank, then filter rnk <= N in an outer query, and the function choice decides how ties at the cut-off are handled. DISTINCT ON and LATERAL ... LIMIT are PostgreSQL alternatives.",
  author: "TS5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS5", notes: ["Content: passed. Printed source read side by side; all 16 headings covered (Quick revision = takeaways); 8/8 printed fences verbatim; printed 'Need | Function' table kept as a comparison; 6 Northwind tables re-run in PGlite on the WHOLE northwind.sql and match (top 2 per category 16 rows; best customer per employee, 8 rows, no ties; all-three rows 3-8 with the four 18.00 ties: rnk/drnk 4 and rn 4-7 correctly labelled arbitrary; NTILE/PERCENT_RANK/CUME_DIST first 4; DISTINCT ON; LATERAL 16 rows); NTILE(4) buckets 23/22/22/22 and 'no category ties at 2nd place' (2nd vs 3rd price differs in all 8 categories) verified; QUALIFY and 'column \"rnk\" does not exist' errors verified; stale printed question numbers (99, 106, 108) replaced by real practice links; 5 sample examples match; walkthrough/annotation lines checked.","Visual: passed. DOM scan 390/1280 light/dark clean; static 0 broken/long/crowded; PDF 13 pages, 0 missing/out-of-page/overlaps/blank; tie-choice decision diagram has labelled yes/no edges matching the printed table. Limitation: no screenshots."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: ranks restart in every group",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Ranking within groups",
          md: "Apply a ranking function with **`PARTITION BY group ORDER BY metric`** so ranks **restart for each group**. \"Top 3 products per category\", \"best customer per employee\", \"latest order per customer\": the recipe is always **aggregate, rank with `PARTITION BY`, filter in an outer query**.",
        },
        {
          type: "code",
          lang: "text",
          code: `group A (illustrative)   group B
price rn rnk drnk        price rn rnk drnk
 90   1  1   1            50   1  1   1   <- ranks restart
 70   2  2   2            40   2  2   2
 70   3  2   2            30   3  3   3
 20   4  4   3`,
          caption: "The printed note's visual explanation (illustrative values).",
        },
        {
          type: "example",
          example: {
            title: "The visual, executed",
            lang: "sql",
            setup: VISUAL,
            code: `SELECT grp, price,
       ROW_NUMBER() OVER (PARTITION BY grp ORDER BY price DESC, item) AS rn,
       RANK()       OVER (PARTITION BY grp ORDER BY price DESC) AS rnk,
       DENSE_RANK() OVER (PARTITION BY grp ORDER BY price DESC) AS drnk
FROM items
ORDER BY grp, price DESC, item;`,
            run: "pglite",
            output: { kind: "table", columns: ["grp", "price", "rn", "rnk", "drnk"], rows: [["A", "90", "1", "1", "1"], ["A", "70", "2", "2", "2"], ["A", "70", "3", "2", "2"], ["A", "20", "4", "4", "3"], ["B", "50", "1", "1", "1"], ["B", "40", "2", "2", "2"], ["B", "30", "3", "3", "3"]] },
            walkthrough: [
              { lines: [2, 2], md: "`item` is an **added** tie-breaker so the two 70s always get rn 2 and 3." },
              { lines: [3, 4], md: "All three functions restart at 1 in group B. In A, the tie at 70 makes `RANK` skip to 4 and `DENSE_RANK` continue with 3." },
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
            title: "The top-N-per-group recipe",
            desc: "A first CTE aggregates the source to one row per item. A second CTE ranks the aggregated rows with PARTITION BY group ORDER BY metric DESC. The outer query keeps rows with rank at most N.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "source rows", shape: "db" },
              { id: "agg", label: "1. CTE: aggregate", sub: "1 row per item", tone: "definition" },
              { id: "rank", label: "2. CTE: rank", sub: "PARTITION BY group", tone: "advanced" },
              { id: "filt", label: "3. WHERE rnk <= N", shape: "diamond" },
              { id: "out", label: "top N per group", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "src", to: "agg" },
              { from: "agg", to: "rank" },
              { from: "rank", to: "filt" },
              { from: "filt", to: "out", label: "keep" },
            ],
          },
        },
        {
          type: "comparison",
          title: "Which function? (the printed table)",
          rowHeader: "Need",
          columns: [{ title: "Function" }],
          rows: [
            { label: "Exactly N rows per group", cells: ["`ROW_NUMBER` + tiebreaker"] },
            { label: "All rows tied at the cut-off", cells: ["`RANK`"] },
            { label: "Top N distinct values", cells: ["`DENSE_RANK`"] },
            { label: "Buckets / quartiles", cells: ["`NTILE(n)`"] },
            { label: "Relative position 0..1", cells: ["`PERCENT_RANK`, `CUME_DIST`"] },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Choosing for ties at the cut-off",
            desc: "If you need exactly N rows per group, use ROW_NUMBER with a tiebreaker. Otherwise, if you need the top N distinct values, use DENSE_RANK. Otherwise use RANK, which keeps every row tied at the cut-off and leaves gaps.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "q1", label: "exactly N rows?", shape: "diamond" },
              { id: "rn", label: "ROW_NUMBER", sub: "+ tiebreaker", tone: "result" },
              { id: "q2", label: "N distinct values?", shape: "diamond" },
              { id: "dr", label: "DENSE_RANK", tone: "result" },
              { id: "rk", label: "RANK", sub: "keeps cut-off ties", tone: "result" },
            ],
            edges: [
              { from: "q1", to: "rn", label: "yes" },
              { from: "q1", to: "q2", label: "no" },
              { from: "q2", to: "dr", label: "yes" },
              { from: "q2", to: "rk", label: "no" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Top 2 per group: how many rows each function keeps",
            lang: "sql",
            setup: VISUAL,
            code: `WITH r AS (
  SELECT grp, item, price,
         ROW_NUMBER() OVER (PARTITION BY grp ORDER BY price DESC, item) AS rn,
         RANK()       OVER (PARTITION BY grp ORDER BY price DESC) AS rnk,
         DENSE_RANK() OVER (PARTITION BY grp ORDER BY price DESC) AS drnk
  FROM items
)
SELECT grp,
       COUNT(*) FILTER (WHERE rn <= 2)   AS row_number_top2,
       COUNT(*) FILTER (WHERE rnk <= 2)  AS rank_top2,
       COUNT(*) FILTER (WHERE drnk <= 2) AS dense_rank_top2
FROM r
GROUP BY grp
ORDER BY grp;`,
            run: "pglite",
            output: { kind: "table", columns: ["grp", "row_number_top2", "rank_top2", "dense_rank_top2"], rows: [["A", "2", "3", "3"], ["B", "2", "2", "2"]] },
            walkthrough: [
              { lines: [9, 9], md: "`ROW_NUMBER`: exactly 2 in A; one of the tied 70s is dropped." },
              { lines: [10, 11], md: "`RANK` and `DENSE_RANK` both keep both 70s: 3 rows in A. They differ further down (20 is rank 4 but dense rank 3)." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Top-N per group** is among the most asked SQL interview problems: [Top 3 products by revenue per category](/questions/q149-top-3-products-by-revenue-per-category), [Best customer per employee](/questions/q23-best-customer-per-employee), [Latest order per customer](/questions/q147-latest-order-per-customer).",
            "**Choosing the ranking function** decides how ties are handled.",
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
          code: `WITH ranked AS (
  SELECT g, item, metric,
         {ROW_NUMBER|RANK|DENSE_RANK}() OVER (PARTITION BY g ORDER BY metric DESC, item) AS rnk
  FROM source
)
SELECT * FROM ranked WHERE rnk <= N;`,
          annotations: [
            { line: 3, note: "Pick **one** function. `item` after the metric is the tiebreaker that `ROW_NUMBER` needs." },
            { line: 6, note: "The filter sits **outside** the CTE that computes the rank." },
          ],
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
          code: `WITH r AS (
  SELECT category_id, product_name, unit_price,
         ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY unit_price DESC, product_id) AS rn
  FROM products
)
SELECT category_id, rn, product_name, unit_price
FROM r
WHERE rn <= 2
ORDER BY category_id, rn;`,
          caption: "Simple: top 2 most expensive products per category (printed).",
          annotations: [{ line: 3, note: "`product_id` makes the pick repeatable if two prices tie." }],
        },
        {
          type: "table",
          columns: ["category_id", "rn", "product_name", "unit_price"],
          rows: [["1", "1", "Côte de Blaye", "263.50"], ["1", "2", "Ipoh Coffee", "46.00"], ["2", "1", "Vegie-spread", "43.90"], ["2", "2", "Northwoods Cranberry Sauce", "40.00"], ["…", "…", "…", "…"]],
          totalRows: 16,
          tone: "result",
          caption: `${NW} First 4 of 16 rows: 8 categories × 2.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH rev AS (
  SELECT o.employee_id, o.customer_id,
         SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue
  FROM orders o
  JOIN order_details od ON od.order_id = o.order_id
  WHERE o.employee_id IS NOT NULL
  GROUP BY o.employee_id, o.customer_id
), r AS (
  SELECT *, RANK() OVER (PARTITION BY employee_id ORDER BY revenue DESC) AS rnk
  FROM rev
)
SELECT employee_id, customer_id, ROUND(revenue::numeric, 2) AS revenue
FROM r
WHERE rnk = 1
ORDER BY employee_id;`,
          caption: "Intermediate: best customer per employee by revenue, ties kept (printed). Practice: [Best customer per employee](/questions/q23-best-customer-per-employee).",
          annotations: [
            { line: 7, note: "Step 1: aggregate to one row per employee and customer." },
            { line: 9, note: "Step 2: rank per employee; `RANK` keeps a tie for first." },
            { line: 14, note: "Step 3: filter outside." },
          ],
        },
        {
          type: "table",
          columns: ["employee_id", "customer_id", "revenue"],
          rows: [["1", "FURIB", "3221.80"], ["2", "ALFKI", "4379.69"], ["3", "LONEP", "2145.50"], ["4", "GOURL", "9578.85"], ["…", "…", "…"]],
          totalRows: 8,
          tone: "result",
          caption: `${NW} First 4 of 8 rows: no ties for first, so one customer per employee.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT category_id, product_name, unit_price,
       ROW_NUMBER() OVER w AS rn,
       RANK()       OVER w AS rnk,
       DENSE_RANK() OVER w AS drnk
FROM products
WINDOW w AS (PARTITION BY category_id ORDER BY unit_price DESC)
ORDER BY category_id, unit_price DESC
LIMIT 12;`,
          caption: "Advanced: all three ranking functions on the same partition (printed).",
          annotations: [{ line: 6, note: "One named window shared by all three; it has **no tiebreaker**." }],
        },
        {
          type: "table",
          columns: ["category_id", "product_name", "unit_price", "rn", "rnk", "drnk"],
          rows: [["1", "Chang", "19.00", "3", "3", "3"], ["1", "Chartreuse verte", "18.00", "4", "4", "4"], ["1", "Lakkalikööri", "18.00", "5", "4", "4"], ["1", "Chai", "18.00", "6", "4", "4"], ["1", "Steeleye Stout", "18.00", "7", "4", "4"], ["1", "Outback Lager", "15.00", "8", "8", "5"]],
          highlightRows: [1, 2, 3, 4],
          tone: "result",
          caption: `${NW} Rows 3 to 8 of 12, all category 1. Four products tie at 18.00: \`rnk\` and \`drnk\` agree on 4, while \`rn\` numbers them 4 to 7 in an **arbitrary** order (this run's order; another run or engine may differ).`,
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH rev AS (
  SELECT o.customer_id, SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric AS revenue
  FROM orders o
  JOIN order_details od ON od.order_id = o.order_id
  GROUP BY o.customer_id
)
SELECT customer_id, ROUND(revenue, 2) AS revenue,
       NTILE(4) OVER (ORDER BY revenue DESC) AS quartile,
       ROUND(PERCENT_RANK() OVER (ORDER BY revenue)::numeric, 3) AS pct_rank,
       ROUND(CUME_DIST() OVER (ORDER BY revenue)::numeric, 3) AS cume_dist
FROM rev
ORDER BY revenue DESC
LIMIT 10;`,
          caption: "Advanced: quartiles and percentile rank of customer revenue (printed). Practice: [Customer revenue quartiles](/questions/q155-customer-revenue-quartiles), [Employee revenue percentile rank](/questions/q157-employee-revenue-percentile-rank).",
          annotations: [
            { line: 8, note: "`NTILE(4)` over 89 customers: buckets of 23, 22, 22, 22 (re-run)." },
            { line: 9, note: "Ascending order here, so the top customer has `pct_rank` 1.000." },
          ],
        },
        {
          type: "table",
          columns: ["customer_id", "revenue", "quartile", "pct_rank", "cume_dist"],
          rows: [["FOLKO", "12905.32", "1", "1.000", "1.000"], ["GOURL", "9578.85", "1", "0.989", "0.989"], ["BOLID", "8095.04", "1", "0.977", "0.978"], ["ALFKI", "4703.69", "1", "0.966", "0.966"], ["…", "…", "…", "…", "…"]],
          totalRows: 10,
          tone: "result",
          caption: `${NW} First 4 of 10 rows.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT DISTINCT ON (customer_id) customer_id, order_id, order_date
FROM orders
ORDER BY customer_id, order_date DESC, order_id DESC
LIMIT 10;`,
          caption: "Advanced: the PostgreSQL alternative for top-1 per group, `DISTINCT ON` (printed).",
          annotations: [{ line: 3, note: "The first row of each `customer_id` in this order is kept: the latest order." }],
        },
        {
          type: "table",
          columns: ["customer_id", "order_id", "order_date"],
          rows: [["ALFKI", "10339", "1997-08-08"], ["ANATR", "10340", "1998-09-09"], ["ANTON", "10250", "1998-03-03"], ["…", "…", "…"]],
          totalRows: 10,
          tone: "result",
          caption: `${NW} First 3 of 10 rows.`,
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
  LIMIT 2
) p
ORDER BY c.category_name, p.unit_price DESC;`,
          caption: "Advanced: top-N with `LATERAL`, good with an index on the inner table (printed).",
          annotations: [
            { line: 6, note: "The subquery runs **once per category** and can see `c`." },
            { line: 8, note: "`LIMIT 2` per category; no tiebreaker, which is safe on Northwind because no category ties at 2nd place." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "LATERAL: one small query per group",
            desc: "For each category row, the LATERAL subquery reads that category's products ordered by price descending and stops after 2 rows. The pairs are joined back to the category.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "c", label: "categories", shape: "db" },
              { id: "sub", label: "inner query", sub: "WHERE category matches", tone: "definition" },
              { id: "lim", label: "ORDER BY price DESC", sub: "LIMIT 2", tone: "advanced" },
              { id: "out", label: "2 rows per category", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "c", to: "sub", label: "each row" },
              { from: "sub", to: "lim" },
              { from: "lim", to: "out" },
            ],
          },
        },
        {
          type: "table",
          columns: ["category_name", "product_name", "unit_price"],
          rows: [["Beverages", "Côte de Blaye", "263.50"], ["Beverages", "Ipoh Coffee", "46.00"], ["Condiments", "Vegie-spread", "43.90"], ["Condiments", "Northwoods Cranberry Sauce", "40.00"], ["…", "…", "…"]],
          totalRows: 16,
          tone: "result",
          caption: `${NW} First 4 of 16 rows: the same products as the \`ROW_NUMBER\` example above.`,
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
          title: "PostgreSQL details (checked in PGlite)",
          rowHeader: "Feature",
          columns: [{ title: "Behaviour" }],
          rows: [
            { label: "`DISTINCT ON`", cells: ["PostgreSQL-only; one row per key, so it **cannot keep ties** (example below)."] },
            { label: "`LATERAL`", cells: ["Supported since PostgreSQL 9.3."] },
            { label: "`QUALIFY`", cells: ["Not in PostgreSQL 16; PGlite (PostgreSQL 18) also gives `syntax error at or near \"ROW_NUMBER\"`. Filter in an outer query."] },
          ],
        },
        {
          type: "example",
          example: {
            title: "DISTINCT ON drops a tie that RANK keeps",
            lang: "sql",
            setup: TOP_TIE,
            code: `SELECT DISTINCT ON (grp) grp, item, price
FROM items
ORDER BY grp, price DESC, item;`,
            run: "pglite",
            output: { kind: "table", columns: ["grp", "item", "price"], rows: [["A", "a1", "90"], ["B", "b0", "50"]] },
            walkthrough: [{ lines: [1, 1], md: "b0 and b1 both cost 50, but only b0 comes back. `RANK() ... WHERE rnk = 1` on the same rows returns **3** rows: a1, b0 and b1 (also run in PGlite)." }],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: ["**Top sellers per region** on a dashboard.", "**Latest status** per entity.", "**Segmenting customers** into quartiles."],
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
          type: "compare",
          left: { title: "Same level", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT RANK() OVER (ORDER BY unit_price) AS rnk FROM products WHERE rnk <= 3;" }] },
          right: { title: "Outer query", tone: "result", blocks: [{ type: "prose", md: "Rank in a **CTE**, then `WHERE rnk <= 3` outside (section 3)." }] },
          verdict: "PGlite: `column \"rnk\" does not exist`, because `WHERE` runs before the `SELECT` list is computed.",
        },
        {
          type: "example",
          example: {
            title: "Rank after aggregating, not before",
            lang: "sql",
            setup: LINES,
            code: `WITH line_rank AS (
  SELECT category, product, amount,
         RANK() OVER (PARTITION BY category ORDER BY amount DESC) AS rnk
  FROM sales
), rev AS (
  SELECT category, product, SUM(amount) AS revenue
  FROM sales
  GROUP BY category, product
), rev_rank AS (
  SELECT *, RANK() OVER (PARTITION BY category ORDER BY revenue DESC) AS rnk
  FROM rev
)
SELECT l.category, l.product AS top_by_line, r.product AS top_by_revenue, r.revenue
FROM line_rank l
JOIN rev_rank r ON r.category = l.category AND r.rnk = 1
WHERE l.rnk = 1
ORDER BY l.category;`,
            run: "pglite",
            output: { kind: "table", columns: ["category", "top_by_line", "top_by_revenue", "revenue"], rows: [["Jam", "Plum", "Fig", "16"], ["Tea", "Black", "Green", "60"]] },
            walkthrough: [
              { lines: [3, 3], md: "Ranking raw lines: Black's single 50 line beats each 30 line of Green." },
              { lines: [6, 8], md: "Aggregating first: Green totals 60 and is the real top product." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Forgetting `PARTITION BY`:** ranks across all groups.",
            "**Filtering the rank in the same `SELECT`** (`WHERE rnk <= 3` on the same level is an error).",
            "**Wrong function for ties:** `ROW_NUMBER` silently drops tied rows (section 2).",
            "**Ranking before aggregation:** aggregate first, then rank.",
            "**`ORDER BY metric` without `DESC`** for \"top\".",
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
          type: "comparison",
          title: "Three ways to get top N per group",
          rowHeader: "Approach",
          columns: [{ title: "Cost" }, { title: "Best when" }],
          rows: [
            { label: "Rank + filter", cells: ["Scans and sorts **everything** once.", "Fine for most sizes."] },
            { label: "`LATERAL ... LIMIT N`", cells: ["With an index on `(group, metric DESC)`, reads only **N rows per group**.", "Few groups, large tables."] },
            { label: "`DISTINCT ON`", cells: ["Efficient with a matching index.", "Top-1 per group, ties not needed."] },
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
        "How do you get the top 3 products by revenue per category?",
        "Which ranking function should you use?",
        "Alternatives to window functions for top-N per group?",
        "What do NTILE and PERCENT_RANK do?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "How do you get the top 3 products by revenue per category?", md: "Aggregate revenue per product, rank with `DENSE_RANK() OVER (PARTITION BY category_id ORDER BY revenue DESC)` (or `ROW_NUMBER` for exactly 3), filter `<= 3` in an outer query." },
            { title: "Which ranking function should you use?", md: "`ROW_NUMBER` for **exactly N**, `RANK` to **keep ties at the cut-off** with gaps, `DENSE_RANK` for **N distinct values**." },
            { title: "Alternatives to window functions for top-N per group?", md: "`DISTINCT ON` (top-1, PostgreSQL), `LATERAL` with `LIMIT`, or a correlated subquery counting rows that beat the current one." },
            { title: "What do NTILE and PERCENT_RANK do?", md: "`NTILE(n)` splits ordered rows into n near-equal buckets. `PERCENT_RANK` = `(rank - 1) / (rows - 1)`, from 0 to 1 (example below)." },
          ],
        },
        {
          type: "example",
          example: {
            title: "NTILE, PERCENT_RANK and CUME_DIST on five values",
            lang: "sql",
            setup: BUCKETS,
            code: `SELECT customer_id, revenue,
       NTILE(2) OVER (ORDER BY revenue DESC) AS half,
       PERCENT_RANK() OVER (ORDER BY revenue) AS pct_rank,
       CUME_DIST() OVER (ORDER BY revenue) AS cume_dist
FROM rev
ORDER BY revenue DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "revenue", "half", "pct_rank", "cume_dist"], rows: [["c1", "100", "1", "1", "1"], ["c2", "80", "1", "0.75", "0.8"], ["c3", "60", "1", "0.5", "0.6"], ["c4", "40", "2", "0.25", "0.4"], ["c5", "20", "2", "0", "0.2"]] },
            walkthrough: [
              { lines: [2, 2], md: "5 rows into 2 buckets: the first bucket gets the extra row (3 + 2)." },
              { lines: [3, 3], md: "`(rank - 1) / (5 - 1)`: c3 has rank 3, so 2 / 4 = 0.5." },
              { lines: [4, 4], md: "Share of rows at or below the value: c3 gives 3 / 5 = 0.6." },
            ],
            outputNote: SAMPLE,
          },
        },
      ],
    },
  ],
  takeaways: [
    "Aggregate → rank with `PARTITION BY` → filter outside.",
    "`ROW_NUMBER` exact N; `RANK` ties with gaps; `DENSE_RANK` distinct values.",
    "Add a tiebreaker for deterministic `ROW_NUMBER`.",
    "`DISTINCT ON` and `LATERAL` are PostgreSQL alternatives.",
    "`NTILE`, `PERCENT_RANK`, `CUME_DIST` for buckets and percentiles.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
