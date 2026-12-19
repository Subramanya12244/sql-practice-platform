import { defineHandwrittenNote } from "../../../lib/dual/types";

/** The printed visual's three orders: customer A (10, 20) and customer B (5). */
const VISUAL = `CREATE TABLE orders (order_id int, customer_id text, freight int);
INSERT INTO orders VALUES (1, 'A', 10), (2, 'A', 20), (3, 'B', 5);`;

const SAMPLE = "Run in PGlite on the three labelled sample orders above (the printed visual's data), not on Northwind.";
const NW = "Re-run in PGlite on this site's Northwind data; the printed note shows no output.";

/** Handwritten counterpart of content/notes/window-functions/over.md (/notes/over). Converter TS5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:over",
  sourceHash: "d6affa7b3b75",
  title: "OVER: an aggregate next to every row",
  summary: "OVER (...) turns a function call into a window function: it is evaluated for every row over a window of related rows (PARTITION BY, ORDER BY, frame) and attached to that row, so detail rows and aggregates sit side by side; it runs after WHERE, GROUP BY and HAVING, so filtering on it needs an outer query.",
  author: "TS5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS5", notes: ["Content: passed. Printed source read side by side; all 16 headings covered (Quick revision = takeaways); 7/7 printed fences verbatim; Northwind figures re-run in PGlite on the WHOLE northwind.sql: avg_price 28.87, total_orders 100, pct_of_total top 5 (FOLKO 9.33 ...), named-window running table, 25 products above the average, FILTER count 73; 'cannot override ORDER BY clause of window \"w\"' and the QUALIFY syntax error verified; 3 sample examples match; logical-order diagram matches the printed order; annotation lines checked.","Visual: passed. DOM scan 390/1280 light/dark clean; static 0 broken/long/crowded (8-node logical-order flow within the 12-node limit); PDF 10 pages, 0 missing/out-of-page/overlaps/blank. Limitation: no screenshots."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: rows kept, value attached",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "OVER (...)",
          md: "Marks a function call as a **window function**. The function is evaluated **for every input row** over a *window* of related rows, and the result is **attached to that row**. **Row count does not change.** `GROUP BY` collapses rows; `OVER` keeps the detail rows **and** puts the aggregate next to them.",
        },
        {
          type: "code",
          lang: "text",
          code: `GROUP BY customer_id          SUM(freight) OVER (PARTITION BY customer_id)
+----------+-------+          +-------+----------+---------+-------+
| customer | sum   |          | order | customer | freight | sum   |
+----------+-------+          +-------+----------+---------+-------+
| A        | 30    |          | 1     | A        | 10      | 30    |
| B        | 5     |          | 2     | A        | 20      | 30    |
+----------+-------+          | 3     | B        | 5       | 5     |
 rows collapse                 rows kept, total repeated per row`,
          caption: "The printed note's visual explanation.",
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["order_id", "customer_id", "freight"], rows: [["1", "A", "10"], ["2", "A", "20"], ["3", "B", "5"]], caption: "3 sample orders" }],
          op: "SUM(freight) OVER (PARTITION BY customer_id)",
          opLang: "sql",
          output: {
            type: "table",
            columns: ["order_id", "customer_id", "freight", "sum"],
            rows: [["1", "A", "10", "30"], ["2", "A", "20", "30"], ["3", "B", "5", "5"]],
            highlightCols: [3],
            tone: "result",
          },
          caption: "Real output of the executed example below: 3 rows in, 3 rows out. `GROUP BY customer_id` on the same rows returns 2 rows (A 30, B 5; also run in PGlite).",
        },
        {
          type: "example",
          example: {
            title: "The visual, executed",
            lang: "sql",
            setup: VISUAL,
            code: `SELECT order_id, customer_id, freight,
       SUM(freight) OVER (PARTITION BY customer_id) AS sum
FROM orders
ORDER BY order_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "customer_id", "freight", "sum"], rows: [["1", "A", "10", "30"], ["2", "A", "20", "30"], ["3", "B", "5", "5"]] },
            walkthrough: [{ lines: [2, 2], md: "Each row's window = the rows with its `customer_id`; the total is repeated on each of them." }],
            outputNote: SAMPLE,
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: three parts and the logical order",
      kicker: "2",
      covers: ["Why it matters", "How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The three optional parts of a window",
            desc: "PARTITION BY splits rows into independent groups. ORDER BY orders rows inside each partition. The frame picks which rows of the partition the function sees for the current row. OVER () with nothing inside is one partition of every row, no order, and a frame of the whole partition.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "rows", label: "input rows", shape: "db" },
              { id: "part", label: "PARTITION BY", sub: "independent groups", tone: "definition" },
              { id: "ord", label: "ORDER BY", sub: "order inside each" },
              { id: "frame", label: "frame", sub: "ROWS / RANGE / GROUPS", tone: "advanced" },
              { id: "val", label: "value on the row", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "rows", to: "part" },
              { from: "part", to: "ord" },
              { from: "ord", to: "frame" },
              { from: "frame", to: "val", label: "f(args)" },
            ],
          },
        },
        { type: "margin", tone: "highlight", md: "**`OVER ()`** = one partition containing every row, no order, frame = whole partition." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Logical order: windows after HAVING",
            desc: "FROM, then WHERE, GROUP BY and HAVING, then window functions, then the SELECT list, DISTINCT, ORDER BY and LIMIT. Window functions see rows after grouping and filtering, so they cannot be used in WHERE or HAVING.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "from", label: "FROM", shape: "db" },
              { id: "where", label: "WHERE" },
              { id: "group", label: "GROUP BY" },
              { id: "having", label: "HAVING" },
              { id: "win", label: "window functions", tone: "definition" },
              { id: "select", label: "SELECT list" },
              { id: "distinct", label: "DISTINCT" },
              { id: "order", label: "ORDER BY, LIMIT", tone: "result" },
            ],
            edges: [
              { from: "from", to: "where" },
              { from: "where", to: "group" },
              { from: "group", to: "having" },
              { from: "having", to: "win" },
              { from: "win", to: "select" },
              { from: "select", to: "distinct" },
              { from: "distinct", to: "order" },
            ],
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Percent of total, running totals, rankings, previous/next row** comparisons all need it.",
            "Interviewers use it to separate people who only know `GROUP BY` from people who can write **analytical SQL**.",
            "It **replaces many self-joins and correlated subqueries** with one pass.",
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
          code: `function_name(args) OVER (
    [PARTITION BY expr, ...]
    [ORDER BY expr [ASC|DESC] [NULLS FIRST|LAST], ...]
    [frame_clause]
)

-- named window
SELECT f(x) OVER w, g(x) OVER w
FROM t
WINDOW w AS (PARTITION BY a ORDER BY b);`,
          annotations: [
            { line: 2, note: "Optional: no `PARTITION BY` = one partition of all rows." },
            { line: 4, note: "Optional frame: `ROWS`/`RANGE`/`GROUPS BETWEEN ...`." },
            { line: 10, note: "Define the window once, use it by name." },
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
          code: `SELECT product_name,
       unit_price,
       ROUND(AVG(unit_price) OVER (), 2) AS avg_price
FROM products
ORDER BY product_id
LIMIT 5;`,
          caption: "Simple: every product with the overall average price (printed). Northwind re-run: `avg_price` = **28.87** on every row (Chai 18.00, Chang 19.00, ...).",
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT order_id, order_date, COUNT(*) OVER () AS total_orders
FROM orders
ORDER BY order_id
LIMIT 5;`,
          caption: "Simple: count of rows without collapsing them (printed). Northwind re-run: `total_orders` = **100** on each of the 5 rows; `LIMIT` runs after the window.",
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT o.customer_id,
       SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue,
       ROUND(100.0 * SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric
             / SUM(SUM(od.unit_price * od.quantity * (1 - od.discount))) OVER ()::numeric, 2) AS pct_of_total
FROM orders o
JOIN order_details od ON od.order_id = o.order_id
GROUP BY o.customer_id
ORDER BY revenue DESC
LIMIT 5;`,
          caption: "Intermediate: a window over a grouped result, each customer's share of total revenue (printed). Practice: [Customer share of total revenue](/questions/q154-customer-share-of-total-revenue).",
          annotations: [{ line: 4, note: "Inner `SUM` = the **aggregate** per customer; outer `SUM(...) OVER ()` = the **window** over all grouped rows." }],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "SUM(SUM(x)) OVER (): two levels",
            desc: "GROUP BY collapses order lines to one row per customer with the inner SUM. The window SUM over the empty OVER then adds up those per-customer sums across all grouped rows, giving the grand total on each row.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "lines", label: "order lines", shape: "db" },
              { id: "agg", label: "inner SUM(x)", sub: "1 row per customer", tone: "definition" },
              { id: "win", label: "SUM(...) OVER ()", sub: "grand total per row", tone: "advanced" },
              { id: "pct", label: "pct_of_total", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "lines", to: "agg", label: "GROUP BY" },
              { from: "agg", to: "win", label: "window" },
              { from: "win", to: "pct", label: "divide" },
            ],
          },
        },
        {
          type: "table",
          columns: ["customer_id", "revenue", "pct_of_total"],
          rows: [["FOLKO", "12905.31996944435", "9.33"], ["GOURL", "9578.849982421845", "6.93"], ["BOLID", "8095.038995417729", "5.85"], ["ALFKI", "4703.689996171892", "3.40"], ["BONAP", "4509.461489903778", "3.26"]],
          tone: "result",
          caption: `${NW} \`revenue\` is a floating-point sum, shown unrounded as the query returns it.`,
        },
        { type: "prose", md: "**Named window** reused by several functions:" },
        {
          type: "code",
          lang: "sql",
          code: `SELECT order_id, customer_id, order_date,
       ROW_NUMBER() OVER w AS nth_order,
       COUNT(*)     OVER w AS orders_so_far,
       SUM(freight) OVER w AS freight_so_far
FROM orders
WINDOW w AS (PARTITION BY customer_id ORDER BY order_date, order_id)
ORDER BY customer_id, order_date
LIMIT 8;`,
          caption: "Advanced (printed).",
          annotations: [{ line: 6, note: "`ORDER BY` in the window: `COUNT` and `SUM` become **running** values." }],
        },
        {
          type: "table",
          columns: ["order_id", "customer_id", "order_date", "nth_order", "orders_so_far", "freight_so_far"],
          rows: [["10248", "ALFKI", "1996-01-01", "1", "1", "129.69"], ["10339", "ALFKI", "1997-08-08", "2", "2", "257.04"], ["10249", "ANATR", "1997-02-02", "1", "1", "9.88"], ["10340", "ANATR", "1998-09-09", "2", "2", "169.34"], ["…", "…", "…", "…", "…", "…"]],
          tone: "result",
          caption: `${NW} First 4 of 8 rows.`,
        },
        { type: "prose", md: "**Filtering on a window result** needs a subquery or CTE:" },
        {
          type: "code",
          lang: "sql",
          code: `WITH t AS (
  SELECT product_name, unit_price, AVG(unit_price) OVER () AS avg_price
  FROM products
)
SELECT product_name, unit_price
FROM t
WHERE unit_price > avg_price
ORDER BY unit_price DESC;`,
          caption: "Advanced (printed). Northwind re-run: 25 products above the 28.87 average, from Côte de Blaye (263.50) down.",
          annotations: [{ line: 7, note: "In the outer query `avg_price` is an ordinary column, so `WHERE` may use it." }],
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
            { label: "Aggregates with `OVER`", cells: ["**Any** aggregate, built-in or user-defined."] },
            { label: "`WINDOW` clause", cells: ["Supported. `OVER (w ORDER BY x)` can extend a named window that has **no frame**; if `w` already has an `ORDER BY`, PGlite rejects it: `cannot override ORDER BY clause of window \"w\"`."] },
            { label: "`FILTER (WHERE ...)`", cells: ["Works on aggregate window calls: `COUNT(*) FILTER (WHERE freight > 50) OVER ()` gives **73** of 100 orders on Northwind."] },
            { label: "`QUALIFY`", cells: ["Not in PostgreSQL 16 (PGlite on PostgreSQL 18 also gives a syntax error): filter in an outer query."] },
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Percent of total** sales per region or customer.",
            "**Compare each row** to a group or global average.",
            "**Running balances**, cumulative signups.",
            "**Deduplicate** by keeping row number 1.",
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
          left: { title: "In WHERE", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT order_id FROM orders WHERE COUNT(*) OVER () > 1;" }] },
          right: { title: "Filter outside", tone: "result", blocks: [{ type: "prose", md: "Compute the window in a **CTE or subquery**, filter in the outer query (section 4)." }] },
          verdict: "PGlite: `window functions are not allowed in WHERE`.",
        },
        {
          type: "example",
          example: {
            title: "OVER () vs OVER (ORDER BY ...)",
            lang: "sql",
            setup: VISUAL,
            code: `SELECT order_id, freight,
       SUM(freight) OVER ()                 AS grand_total,
       SUM(freight) OVER (ORDER BY order_id) AS running_total
FROM orders
ORDER BY order_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "freight", "grand_total", "running_total"], rows: [["1", "10", "35", "10"], ["2", "20", "35", "30"], ["3", "5", "35", "35"]] },
            walkthrough: [
              { lines: [2, 2], md: "Empty `OVER ()`: the frame is every row, so each row gets the grand total." },
              { lines: [3, 3], md: "Adding `ORDER BY` changes the default frame to \"start through current row\": a **running** total." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "example",
          example: {
            title: "Integer division in a percentage",
            lang: "sql",
            setup: VISUAL,
            code: `SELECT order_id, freight,
       100 * freight / SUM(freight) OVER ()            AS pct_integer,
       ROUND(100.0 * freight / SUM(freight) OVER (), 2) AS pct_numeric
FROM orders
ORDER BY order_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["order_id", "freight", "pct_integer", "pct_numeric"], rows: [["1", "10", "28", "28.57"], ["2", "20", "57", "57.14"], ["3", "5", "14", "14.29"]] },
            walkthrough: [
              { lines: [2, 2], md: "`int` / `bigint` truncates: 1000 / 35 = 28." },
              { lines: [3, 3], md: "`100.0` makes the division `numeric`." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "Putting a window function **in `WHERE`**.",
            "Expecting **`OVER (ORDER BY x)`** to return a grand total.",
            "Mixing up **`SUM(SUM(x)) OVER ()`** levels in grouped queries.",
            "**Integer division** in percent calculations: cast to numeric.",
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
            "Each **distinct window definition** (partition + order) usually needs its **own sort**. Reuse one named window when you can.",
            "An **index matching `PARTITION BY ... ORDER BY ...`** can remove the sort.",
            "**`OVER ()`** is a single pass with no sort, but the whole result is buffered.",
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
        "What is the difference between GROUP BY and a window function?",
        "Can you use a window function in WHERE?",
        "What does OVER () with empty parentheses mean?",
        "Why does SUM(x) OVER (ORDER BY d) give a running total?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What is the difference between GROUP BY and a window function?", md: "`GROUP BY` returns **one row per group**. A window function **keeps every input row** and adds a computed value per row." },
            { title: "Can you use a window function in WHERE?", md: "**No.** Window functions run after `WHERE`, `GROUP BY` and `HAVING`. Wrap the query in a CTE or subquery and filter outside." },
            { title: "What does OVER () with empty parentheses mean?", md: "The whole result set is **one partition**, unordered, and the frame is every row. Aggregates return the **grand total** on each row." },
            { title: "Why does SUM(x) OVER (ORDER BY d) give a running total?", md: "With `ORDER BY` the default frame is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`, so each row sums from the partition start **up to itself and its peers**." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`OVER` = compute per row over related rows; no row collapse.",
    "Parts: `PARTITION BY`, `ORDER BY`, frame.",
    "`OVER ()` = whole result.",
    "Evaluated after `GROUP BY`/`HAVING`, before final `ORDER BY`/`LIMIT`.",
    "Not allowed in `WHERE`/`HAVING`; filter in an outer query.",
    "Use `WINDOW w AS (...)` to reuse definitions.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
