import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Five made-up products in two categories (not Northwind rows). */
const CAT = `DROP TABLE IF EXISTS products;
CREATE TABLE products (product_name text, category_id int, unit_price int);
INSERT INTO products VALUES ('Tea', 1, 10), ('Coffee', 1, 20), ('Cocoa', 1, 30), ('Jam', 2, 6), ('Honey', 2, 8);`;
/** Two products in category 1 and two without a category. */
const NULLS = `DROP TABLE IF EXISTS products;
CREATE TABLE products (product_name text, category_id int, unit_price int);
INSERT INTO products VALUES ('Tea', 1, 10), ('Coffee', 1, 20), ('Salt', NULL, 4), ('Pepper', NULL, 5);`;
/** Three made-up orders: two customers, two employees. */
const ORD = `DROP TABLE IF EXISTS orders;
CREATE TABLE orders (order_id int, customer_id text, employee_id int, freight numeric(10,2));
INSERT INTO orders VALUES (1, 'A', 1, 10.00), (2, 'A', 2, 20.00), (3, 'B', 1, 5.00);`;

const SAMPLE = "Run in PGlite on the labelled sample rows above (made-up names), not on Northwind.";
const NW = "Re-run in PGlite on this site's Northwind data; the printed note shows no output.";

/** Handwritten counterpart of content/notes/window-functions/partition-by.md (/notes/partition-by). Converter TS5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:partition-by",
  sourceHash: "8232e175bc70",
  title: "PARTITION BY: a window per group, rows kept",
  summary: "PARTITION BY inside OVER (...) splits the rows into independent groups that share the key values; the window function runs separately inside each group (rankings restart, sums reset, LAG never crosses a boundary) and every input row is still returned, unlike GROUP BY.",
  author: "TS5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS5", notes: ["Content: passed. Printed source read side by side; all 14 headings covered (Quick revision = takeaways); 7/7 printed fences verbatim; 5 Northwind tables re-run in PGlite on the WHOLE northwind.sql and match; the simple table's four 18.00 ties (Chai, Chartreuse verte, Lakkalikööri, Steeleye Stout) are sorted by an added product_name key and the caption says so (PGlite's raw order differs, as expected); 27 rows above category average; nth_in_month all 8 rows in January 1996; order 10347 is the only NULL employee_id (partition COUNT = 1); 5 sample examples incl. the EXPLAIN two-sort plan match; walkthrough/annotation lines checked.","Visual: passed. DOM scan 390/1280 light/dark clean, incl. the architecture diagram with 3 group frames (svg non-empty, no clipping/overlaps); static 0 broken/long/crowded; PDF 14 pages, 0 missing headings/code lines/out-of-page/blank. Limitation: PDF read-back records one overlap on p1, '\"BY\" × \".\"', most likely glyph spacing in the title/callout 'PARTITION BY ...' text; it cannot be confirmed without a screenshot and is not attributed to this note's content."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: one window per group",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "PARTITION BY expr, ...",
          md: "Inside `OVER (...)`, divides the rows into **partitions** that share the same values of the expressions. The window function **only sees rows of the current row's partition**: rankings restart, sums reset, `LAG` never looks into another partition. Without it, the whole result is **one partition**.",
        },
        {
          type: "code",
          lang: "text",
          code: `PARTITION BY category_id
+-----------+-----------+-----------+
| cat 1     | cat 2     | cat 3 ... |
| rows...   | rows...   | rows...   |
| f() runs  | f() runs  | f() runs  |
| here only | here only | here only |
+-----------+-----------+-----------+`,
          caption: "The printed note's visual explanation.",
        },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Each partition is computed on its own",
            desc: "PARTITION BY category_id puts the rows of each category in their own frame. The function runs inside each frame separately and writes its result back onto every row of that frame. No value flows between frames.",
            provenance: "conceptual",
            direction: "down",
            groups: [
              { id: "c1", label: "cat 1", tone: "definition" },
              { id: "c2", label: "cat 2", tone: "definition" },
              { id: "c3", label: "cat 3 ...", tone: "definition", style: "dashed" },
            ],
            nodes: [
              { id: "r1", label: "cat 1 rows", shape: "db", group: "c1" },
              { id: "f1", label: "f() runs here only", tone: "result", group: "c1" },
              { id: "r2", label: "cat 2 rows", shape: "db", group: "c2" },
              { id: "f2", label: "f() runs here only", tone: "result", group: "c2" },
              { id: "r3", label: "cat 3 rows", shape: "db", group: "c3" },
              { id: "f3", label: "f() runs here only", tone: "result", group: "c3" },
            ],
            edges: [
              { from: "r1", to: "f1" },
              { from: "r2", to: "f2" },
              { from: "r3", to: "f3" },
            ],
            caption: "The printed text box, redrawn: one frame per category, no arrow between frames.",
          },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["product_name", "category_id", "unit_price"], rows: [["Tea", "1", "10"], ["Coffee", "1", "20"], ["Cocoa", "1", "30"], ["Jam", "2", "6"], ["Honey", "2", "8"]], caption: "5 sample products" }],
          op: "AVG(...) and ROW_NUMBER() OVER (PARTITION BY category_id ...)",
          opLang: "sql",
          output: {
            type: "table",
            columns: ["product_name", "category_id", "unit_price", "cat_avg", "rn_in_cat"],
            rows: [["Cocoa", "1", "30", "20.0", "1"], ["Coffee", "1", "20", "20.0", "2"], ["Tea", "1", "10", "20.0", "3"], ["Honey", "2", "8", "7.0", "1"], ["Jam", "2", "6", "7.0", "2"]],
            highlightCols: [3, 4],
            tone: "result",
          },
          caption: "Real output of the executed example below: 5 rows in, 5 rows out. The average is per category, and the row number **restarts at 1** in category 2.",
        },
        {
          type: "example",
          example: {
            title: "Average and numbering per category",
            lang: "sql",
            setup: CAT,
            code: `SELECT product_name, category_id, unit_price,
       ROUND(AVG(unit_price) OVER (PARTITION BY category_id), 1) AS cat_avg,
       ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY unit_price DESC) AS rn_in_cat
FROM products
ORDER BY category_id, unit_price DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "category_id", "unit_price", "cat_avg", "rn_in_cat"], rows: [["Cocoa", "1", "30", "20.0", "1"], ["Coffee", "1", "20", "20.0", "2"], ["Tea", "1", "10", "20.0", "3"], ["Honey", "2", "8", "7.0", "1"], ["Jam", "2", "6", "7.0", "2"]] },
            walkthrough: [
              { lines: [2, 2], md: "Category 1 averages (10 + 20 + 30) / 3 = 20.0; category 2 averages (6 + 8) / 2 = 7.0." },
              { lines: [3, 3], md: "Same partition key, plus an order: the numbering restarts at each category boundary." },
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
            title: "How PARTITION BY is evaluated",
            desc: "Rows are grouped by the partition key, with all NULL keys in one partition. Within each partition, rows are ordered if the window has an ORDER BY. The function runs separately per partition. Every input row is returned with its value.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "rows", label: "input rows", shape: "db" },
              { id: "grp", label: "1. group by key", sub: "NULL keys: one group", tone: "definition" },
              { id: "ord", label: "2. sort each group", sub: "if ORDER BY given" },
              { id: "run", label: "3. f() per partition", tone: "advanced" },
              { id: "out", label: "4. every row back", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "rows", to: "grp" },
              { from: "grp", to: "ord" },
              { from: "ord", to: "run" },
              { from: "run", to: "out" },
            ],
          },
        },
        { type: "margin", tone: "highlight", md: "**No `PARTITION BY`** = the whole result is one partition." },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**\"Per customer\", \"per category\", \"per employee\"** questions are partition questions.",
            "**Top-N per group**, **latest record per group** and **per-group comparisons** all rely on it. Practice: [Latest order per customer](/questions/q147-latest-order-per-customer), [Best customer per employee](/questions/q23-best-customer-per-employee).",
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
          code: "f(args) OVER (PARTITION BY col1 [, col2 ...] [ORDER BY ...] [frame])",
          annotations: [{ line: 1, note: "One or more keys (columns or expressions). `ORDER BY` and the frame then apply **inside** each partition." }],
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
          code: `SELECT product_name, category_id, unit_price,
       ROUND(AVG(unit_price) OVER (PARTITION BY category_id), 2) AS cat_avg
FROM products
ORDER BY category_id, unit_price DESC
LIMIT 8;`,
          caption: "Simple: category average next to each product (printed).",
          annotations: [{ line: 2, note: "No `ORDER BY` in the window: the average covers the **whole category**." }],
        },
        {
          type: "table",
          columns: ["product_name", "category_id", "unit_price", "cat_avg"],
          rows: [["Côte de Blaye", "1", "263.50", "37.98"], ["Ipoh Coffee", "1", "46.00", "37.98"], ["Chang", "1", "19.00", "37.98"], ["Chai", "1", "18.00", "37.98"], ["Chartreuse verte", "1", "18.00", "37.98"], ["Lakkalikööri", "1", "18.00", "37.98"], ["Steeleye Stout", "1", "18.00", "37.98"], ["Outback Lager", "1", "15.00", "37.98"]],
          highlightRows: [3, 4, 5, 6],
          tone: "result",
          caption: `${NW} Four products tie at 18.00, and the printed \`ORDER BY\` leaves their order open, so this re-run added \`product_name\` as a final sort key (display only; no value changes).`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT order_id, customer_id,
       COUNT(*) OVER (PARTITION BY customer_id) AS customer_orders
FROM orders
ORDER BY customer_id, order_id
LIMIT 8;`,
          caption: "Simple: number of orders per customer on every order row (printed).",
        },
        {
          type: "table",
          columns: ["order_id", "customer_id", "customer_orders"],
          rows: [["10248", "ALFKI", "2"], ["10339", "ALFKI", "2"], ["10249", "ANATR", "2"], ["10340", "ANATR", "2"], ["…", "…", "…"]],
          tone: "result",
          caption: `${NW} First 4 of 8 rows. Both ALFKI rows carry the same count 2: the aggregate is **repeated**, not collapsed.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `WITH p AS (
  SELECT product_name, category_id, unit_price,
         AVG(unit_price) OVER (PARTITION BY category_id) AS cat_avg
  FROM products
)
SELECT product_name, category_id, unit_price, ROUND(cat_avg, 2) AS cat_avg
FROM p
WHERE unit_price > cat_avg
ORDER BY category_id, unit_price DESC;`,
          caption: "Intermediate: products priced above their category average (printed).",
          annotations: [
            { line: 3, note: "Window computed in the CTE, one value per row." },
            { line: 8, note: "Filter in the **outer** query: a window function cannot appear in `WHERE`." },
          ],
        },
        {
          type: "table",
          columns: ["product_name", "category_id", "unit_price", "cat_avg"],
          rows: [["Côte de Blaye", "1", "263.50", "37.98"], ["Ipoh Coffee", "1", "46.00", "37.98"], ["Vegie-spread", "2", "43.90", "23.06"], ["Northwoods Cranberry Sauce", "2", "40.00", "23.06"], ["Sirop d'érable", "2", "28.50", "23.06"], ["…", "…", "…", "…"]],
          totalRows: 27,
          tone: "result",
          caption: `${NW} First 5 of 27 rows; every category keeps its own threshold.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT order_id, order_date,
       ROW_NUMBER() OVER (PARTITION BY DATE_TRUNC('month', order_date)
                          ORDER BY order_date, order_id) AS nth_in_month
FROM orders
ORDER BY order_date, order_id
LIMIT 8;`,
          caption: "Advanced: partition by an expression, numbering orders inside each year and month (printed).",
          annotations: [
            { line: 2, note: "The key is an **expression**: one partition per calendar month." },
            { line: 3, note: "`order_id` breaks ties between orders on the same date." },
          ],
        },
        {
          type: "table",
          columns: ["order_id", "order_date", "nth_in_month"],
          rows: [["10248", "1996-01-01", "1"], ["10332", "1996-01-01", "2"], ["10308", "1996-01-05", "3"], ["10284", "1996-01-09", "4"], ["10260", "1996-01-13", "5"], ["10344", "1996-01-13", "6"], ["…", "…", "…"]],
          tone: "result",
          caption: `${NW} First 6 of 8 rows, all in January 1996.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT order_id, customer_id, employee_id, freight,
       SUM(freight) OVER (PARTITION BY customer_id) AS cust_freight,
       SUM(freight) OVER (PARTITION BY employee_id) AS emp_freight,
       SUM(freight) OVER ()                         AS all_freight
FROM orders
ORDER BY order_id
LIMIT 5;`,
          caption: "Advanced: different partitions in one query (printed).",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Three windows over the same rows",
            desc: "The same order rows feed three window definitions. PARTITION BY customer_id gives the customer's total freight, PARTITION BY employee_id gives the employee's total, and the empty OVER gives the total over all orders. All three land on each row.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "rows", label: "order rows", shape: "db" },
              { id: "c", label: "PARTITION BY customer", tone: "definition" },
              { id: "e", label: "PARTITION BY employee", tone: "definition" },
              { id: "a", label: "OVER ()", sub: "one partition", tone: "advanced" },
              { id: "cv", label: "cust_freight", tone: "result", shape: "pill" },
              { id: "ev", label: "emp_freight", tone: "result", shape: "pill" },
              { id: "av", label: "all_freight", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "rows", to: "c" },
              { from: "rows", to: "e" },
              { from: "rows", to: "a" },
              { from: "c", to: "cv", label: "SUM" },
              { from: "e", to: "ev", label: "SUM" },
              { from: "a", to: "av", label: "SUM" },
            ],
          },
        },
        {
          type: "table",
          columns: ["order_id", "customer_id", "employee_id", "freight", "cust_freight", "emp_freight", "all_freight"],
          rows: [["10248", "ALFKI", "1", "129.69", "257.04", "1072.69", "9851.61"], ["10249", "ANATR", "2", "9.88", "169.34", "990.19", "9851.61"], ["10250", "ANTON", "3", "58.63", "145.95", "1346.30", "9851.61"], ["10251", "AROUT", "4", "48.53", "65.92", "1057.96", "9851.61"], ["10252", "BERGS", "6", "148.61", "228.03", "1949.80", "9851.61"]],
          tone: "result",
          caption: `${NW} Each column uses its own partition; \`all_freight\` is the same on every row.`,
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
          rowHeader: "Point",
          columns: [{ title: "Behaviour" }],
          rows: [
            { label: "Expression keys", cells: ["Any expression is allowed, including `DATE_TRUNC(...)` (section 4)."] },
            { label: "NULL keys", cells: ["All NULL keys form **one** partition, as with `GROUP BY`. On Northwind, order 10347 is the only order with a NULL `employee_id`, so it forms its own partition (`COUNT(*)` = 1)."] },
          ],
        },
        {
          type: "example",
          example: {
            title: "NULL keys share one partition",
            lang: "sql",
            setup: NULLS,
            code: `SELECT product_name, category_id,
       COUNT(*) OVER (PARTITION BY category_id) AS rows_in_partition,
       SUM(unit_price) OVER (PARTITION BY category_id) AS partition_total
FROM products
ORDER BY category_id NULLS LAST, product_name;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "category_id", "rows_in_partition", "partition_total"], rows: [["Coffee", "1", "2", "30"], ["Tea", "1", "2", "30"], ["Pepper", null, "2", "9"], ["Salt", null, "2", "9"]] },
            walkthrough: [{ lines: [2, 3], md: "Salt and Pepper have no category, yet they share **one** partition: 2 rows, total 4 + 5 = 9." }],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Best-selling product per category.**",
            "**Each employee's sales vs the team average.**",
            "**Days between consecutive orders per customer** (`LAG` partitioned by customer).",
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
          type: "compare",
          left: {
            title: "GROUP BY category_id",
            tone: "warning",
            blocks: [{ type: "table", columns: ["category_id", "cat_avg"], rows: [["1", "20.0"], ["2", "7.0"]], caption: "2 rows: the products are gone." }],
          },
          right: {
            title: "AVG(...) OVER (PARTITION BY category_id)",
            tone: "result",
            blocks: [{ type: "table", columns: ["product_name", "cat_avg"], rows: [["Cocoa", "20.0"], ["Coffee", "20.0"], ["Tea", "20.0"], ["Honey", "7.0"], ["Jam", "7.0"]], caption: "5 rows: detail kept." }],
          },
          verdict: "Same averages, run in PGlite on the 5 sample products. Use `GROUP BY` for one row per group, `PARTITION BY` when the detail rows are needed.",
        },
        {
          type: "example",
          example: {
            title: "GROUP BY collapses the detail rows",
            lang: "sql",
            setup: CAT,
            code: `SELECT category_id, ROUND(AVG(unit_price), 1) AS cat_avg
FROM products
GROUP BY category_id
ORDER BY category_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["category_id", "cat_avg"], rows: [["1", "20.0"], ["2", "7.0"]] },
            walkthrough: [{ lines: [3, 3], md: "One output row per category: the left side of the comparison above." }],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "Missing partition, and a key that is too fine",
            lang: "sql",
            setup: CAT,
            code: `SELECT product_name, category_id, unit_price,
       ROW_NUMBER() OVER (ORDER BY unit_price DESC) AS rn_no_partition,
       ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY unit_price DESC) AS rn_per_cat,
       ROUND(AVG(unit_price) OVER (PARTITION BY product_name), 1) AS avg_by_name
FROM products
ORDER BY category_id, unit_price DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "category_id", "unit_price", "rn_no_partition", "rn_per_cat", "avg_by_name"], rows: [["Cocoa", "1", "30", "1", "1", "30.0"], ["Coffee", "1", "20", "2", "2", "20.0"], ["Tea", "1", "10", "3", "3", "10.0"], ["Honey", "2", "8", "4", "1", "8.0"], ["Jam", "2", "6", "5", "2", "6.0"]] },
            walkthrough: [
              { lines: [2, 2], md: "No `PARTITION BY`: numbering runs across the whole table, so Honey is 4, not 1." },
              { lines: [3, 3], md: "Partitioned: the numbering restarts per category." },
              { lines: [4, 4], md: "Partitioning by a unique key makes every partition **one row**: each \"average\" is just the row's own price." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Using `GROUP BY` when detail rows are needed.**",
            "**Forgetting `PARTITION BY`**, so rankings run across the whole table.",
            "**Partitioning by a too-fine key** (for example the primary key), making each partition one row.",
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
            "**Partitioning needs a sort** by the partition key (plus any `ORDER BY`). An index on `(partition_key, order_key)` can provide that order.",
            "**Several different partitions** in one query mean several sorts: look for multiple `WindowAgg` / `Sort` nodes in `EXPLAIN`.",
          ],
        },
        {
          type: "example",
          example: {
            title: "Two partitions, two sorts",
            lang: "sql",
            setup: ORD,
            code: `EXPLAIN (COSTS OFF)
SELECT order_id,
       SUM(freight) OVER (PARTITION BY customer_id) AS cust_freight,
       SUM(freight) OVER (PARTITION BY employee_id) AS emp_freight
FROM orders;`,
            run: "pglite",
            output: { kind: "table", columns: ["QUERY PLAN"], rows: [["WindowAgg"], ["  Window: w2 AS (PARTITION BY customer_id)"], ["  ->  Sort"], ["        Sort Key: customer_id"], ["        ->  WindowAgg"], ["              Window: w1 AS (PARTITION BY employee_id)"], ["              ->  Sort"], ["                    Sort Key: employee_id"], ["                    ->  Seq Scan on orders"]] },
            walkthrough: [{ lines: [3, 4], md: "Two different keys: the plan sorts by `employee_id`, computes one window, then **sorts again** by `customer_id` for the other." }],
            outputNote: "Plan from PGlite on the three labelled sample orders above; costs switched off so the plan shape is stable.",
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: ["Interview questions", "How is PARTITION BY different from GROUP BY?", "Can you partition by more than one column?", "What happens with NULL partition keys?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "How is PARTITION BY different from GROUP BY?", md: "Both group rows by a key. `GROUP BY` returns **one row per group**; `PARTITION BY` returns **all rows** and computes the function per group." },
            { title: "Can you partition by more than one column?", md: "**Yes.** `PARTITION BY customer_id, DATE_TRUNC('year', order_date)` gives one partition per customer per year." },
            { title: "What happens with NULL partition keys?", md: "All NULL keys fall into the **same** partition (section 5)." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`PARTITION BY` = per-group window, rows kept.",
    "Functions reset at each partition boundary.",
    "No `PARTITION BY` = one partition.",
    "Expressions allowed as keys.",
    "NULLs share one partition.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
