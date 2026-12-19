import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Five made-up products in two categories; category 1 uses the prices of the printed visual (2.50, 4.50, 7.00). */
const PRODUCTS = `CREATE TABLE products (product_id int, category_id int, product_name text, unit_price numeric(10,2));
INSERT INTO products VALUES (1, 1, 'Tea', 7.00), (2, 1, 'Cola', 2.50), (3, 1, 'Juice', 4.50), (4, 2, 'Salt', 3.00), (5, 2, 'Pepper', 6.00);`;
/** Category 1 plus a product without a price. */
const WITH_NULL = `CREATE TABLE products (product_id int, category_id int, product_name text, unit_price numeric(10,2));
INSERT INTO products VALUES (1, 1, 'Tea', 7.00), (2, 1, 'Cola', 2.50), (3, 1, 'Juice', 4.50), (6, 1, 'Mystery', NULL);`;

const SAMPLE = "Run in PGlite on the labelled sample rows above (made-up products), not on Northwind.";
const NW = "Re-run in PGlite on this site's Northwind data; the printed note shows no output.";

/** Handwritten counterpart of content/notes/window-functions/first-value.md (/notes/first-value). Converter TS5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:first-value",
  sourceHash: "c40922352f54",
  title: "FIRST_VALUE: the group's first row on every row",
  summary: "FIRST_VALUE(expr) returns expr evaluated at the first row of the current row's window frame; because the default frame starts at the partition's first row, it attaches the group's starting value (first order date, cheapest product's name) to every row, and only a moved frame start changes that.",
  author: "TS5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX8", notes: ["lead: fixed: tie caption and interview tie-break per HTS5 [minor].", "Content: changes-requested [minor], 2 tie wordings. (1) examples / Simple Northwind table caption (first-value.ts:167) | \"8 rows, all category 1. Rows tied on price (14.00, 18.00) may list in either order: the outer `ORDER BY` has no tie-breaker.\" | \"8 rows, all category 1. The outer `ORDER BY` has no tie-breaker: the two 14.00 rows may swap, and four products cost 18.00 (Chai, Steeleye Stout, Chartreuse verte, Lakkalikööri) but only three fit under `LIMIT 8`, so which three appear, and in what order, is not guaranteed.\" (2) interview / step 'How do you get the first product per customer?' (first-value.ts:341) | \"`FIRST_VALUE(product_name) OVER (PARTITION BY customer_id ORDER BY order_date, order_id)` plus **`DISTINCT`**, or **`ROW_NUMBER() = 1`**.\" | \"`FIRST_VALUE(product_name) OVER (PARTITION BY customer_id ORDER BY order_date, order_id, product_id)` plus **`DISTINCT`**, or **`ROW_NUMBER() = 1`**. The printed answer stops at `order_id`; the lines of one order then tie, so add `product_id` (67 of the customers' first orders on Northwind have 2+ lines).\"","Otherwise correct: all 14 headings covered, 6/6 printed fences verbatim, 4 Northwind tables re-run in PGlite on the WHOLE northwind.sql and match (cheapest, first_order/days_since_first, first_product with product_id tie-break, sliding first_in_3); 2 sample examples match; PGlite 18.6 rejects IGNORE NULLS with a syntax error as stated; walkthrough/annotation line numbers checked.","Visual: passed. DOM scan 390/1280 light/dark clean; static 0 broken/long/crowded; PDF 9 pages, 0 missing/out-of-page/overlaps/blank; frame diagram edges (default start = partition row 1, 2 PRECEDING = row 2 back) match the semantics. Limitation: no screenshots.","HX8 re-check: diff vs pre-fix = caption (line 167), interview answer (line 341) plus review block; both match HTS5 text verbatim. PGlite on whole northwind.sql: four products at 18.00 = Chai(1), Steeleye Stout(35), Chartreuse verte(39), Lakkalikööri(76), all category 1; only three fit under LIMIT 8 (two 14.00 rows too); first orders (DISTINCT ON customer_id by order_date, order_id) with 2+ lines = 67 of 89. fix-static/fix-pdf clean. Gate 34/34 passed."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: read the first row of the frame",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "FIRST_VALUE(expr)",
          md: "Returns `expr` evaluated at the **first row of the window frame** for the current row. It attaches \"the first thing in the group\" to every row: first product a customer bought, cheapest product in a category, first order date.",
        },
        {
          type: "code",
          lang: "text",
          code: `partition (ordered by price)   frame for row 3 (default)
row1  2.50  <- FIRST_VALUE     [row1 .. row3]
row2  4.50
row3  7.00  current`,
          caption: "The printed note's visual explanation (illustrative prices).",
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              columns: ["category_id", "product_name", "unit_price"],
              rows: [["1", "Tea", "7.00"], ["1", "Cola", "2.50"], ["1", "Juice", "4.50"], ["2", "Salt", "3.00"], ["2", "Pepper", "6.00"]],
              caption: "products: 5 sample rows",
            },
          ],
          op: "FIRST_VALUE(product_name) OVER (PARTITION BY category_id ORDER BY unit_price, product_id)",
          opLang: "sql",
          output: {
            type: "table",
            columns: ["category_id", "product_name", "unit_price", "cheapest"],
            rows: [["1", "Cola", "2.50", "Cola"], ["1", "Juice", "4.50", "Cola"], ["1", "Tea", "7.00", "Cola"], ["2", "Salt", "3.00", "Salt"], ["2", "Pepper", "6.00", "Salt"]],
            highlightCols: [3],
            tone: "result",
          },
          caption: "Real output of the executed example in section 2: each row carries the **name** of its category's cheapest product.",
        },
      ],
    },
    {
      id: "why-how",
      heading: "Why it matters and how the frame works",
      kicker: "2",
      covers: ["Why it matters", "How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Where FIRST_VALUE reads from",
            desc: "With ORDER BY and no frame clause, the frame is RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW. It always starts at the partition's first row, so FIRST_VALUE returns that row's value. Only a custom frame start such as 2 PRECEDING moves the row it reads.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "part", label: "partition, ordered", shape: "db" },
              { id: "def", label: "default frame", sub: "UNBOUNDED PRECEDING", tone: "definition" },
              { id: "slide", label: "custom frame", sub: "2 PRECEDING", tone: "advanced" },
              { id: "first", label: "partition's row 1", tone: "result", shape: "pill" },
              { id: "back", label: "row 2 back", tone: "warning", shape: "pill" },
            ],
            edges: [
              { from: "part", to: "def" },
              { from: "part", to: "slide" },
              { from: "def", to: "first", label: "frame start" },
              { from: "slide", to: "back", label: "frame start" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "FIRST_VALUE vs MIN",
            lang: "sql",
            setup: PRODUCTS,
            code: `SELECT category_id, product_name, unit_price,
       MIN(unit_price) OVER (PARTITION BY category_id) AS min_price,
       FIRST_VALUE(product_name) OVER (PARTITION BY category_id
                                       ORDER BY unit_price, product_id) AS cheapest
FROM products
ORDER BY category_id, unit_price;`,
            run: "pglite",
            output: { kind: "table", columns: ["category_id", "product_name", "unit_price", "min_price", "cheapest"], rows: [["1", "Cola", "2.50", "2.50", "Cola"], ["1", "Juice", "4.50", "2.50", "Cola"], ["1", "Tea", "7.00", "2.50", "Cola"], ["2", "Salt", "3.00", "3.00", "Salt"], ["2", "Pepper", "6.00", "3.00", "Salt"]] },
            walkthrough: [
              { lines: [2, 2], md: "`MIN` can only return the smallest **price**." },
              { lines: [3, 4], md: "`FIRST_VALUE` returns **another column** (the name) from the row with the smallest price; `product_id` breaks ties." },
            ],
            outputNote: SAMPLE,
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Compare each row with the group's starting value:** price vs cheapest, revenue vs first month.",
            "**Unlike `MIN`**, it can return a column other than the sort key.",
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
          code: "FIRST_VALUE(expr) OVER ([PARTITION BY p] ORDER BY k [frame])",
          annotations: [{ line: 1, note: "`[frame]` is usually left out: the default frame already starts at the partition's first row." }],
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
          code: `SELECT category_id, product_name, unit_price,
       FIRST_VALUE(product_name) OVER (PARTITION BY category_id
                                       ORDER BY unit_price, product_id) AS cheapest
FROM products
ORDER BY category_id, unit_price
LIMIT 8;`,
          caption: "Simple: cheapest product name in each category on every row (printed).",
          annotations: [{ line: 3, note: "`product_id` is the tie-breaker: two products with the same lowest price still give one answer." }],
        },
        {
          type: "table",
          columns: ["category_id", "product_name", "unit_price", "cheapest"],
          rows: [["1", "Guaraná Fantástica", "4.50", "Guaraná Fantástica"], ["1", "Rhönbräu Klosterbier", "7.75", "Guaraná Fantástica"], ["1", "Sasquatch Ale", "14.00", "Guaraná Fantástica"], ["…", "…", "…", "…"], ["1", "Chartreuse verte", "18.00", "Guaraná Fantástica"]],
          tone: "result",
          caption: `${NW} 8 rows, all category 1. The outer \`ORDER BY\` has no tie-breaker: the two 14.00 rows may swap, and four products cost 18.00 (Chai, Steeleye Stout, Chartreuse verte, Lakkalikööri) but only three fit under \`LIMIT 8\`, so which three appear, and in what order, is not guaranteed.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT customer_id, order_id, order_date,
       FIRST_VALUE(order_date) OVER w AS first_order,
       order_date - FIRST_VALUE(order_date) OVER w AS days_since_first
FROM orders
WINDOW w AS (PARTITION BY customer_id ORDER BY order_date, order_id)
ORDER BY customer_id, order_date
LIMIT 8;`,
          caption: "Intermediate: first order date per customer and days since first order (printed).",
          annotations: [
            { line: 5, note: "A named `WINDOW` clause: define the window once, use it twice." },
            { line: 3, note: "date − date = whole days (an integer) in PostgreSQL." },
          ],
        },
        {
          type: "table",
          columns: ["customer_id", "order_id", "order_date", "first_order", "days_since_first"],
          rows: [["ALFKI", "10248", "1996-01-01", "1996-01-01", "0"], ["ALFKI", "10339", "1997-08-08", "1996-01-01", "585"], ["ANATR", "10249", "1997-02-02", "1997-02-02", "0"], ["ANATR", "10340", "1998-09-09", "1997-02-02", "584"], ["…", "…", "…", "…", "…"]],
          tone: "result",
          caption: `${NW} First 4 of 8 rows.`,
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT DISTINCT o.customer_id,
       FIRST_VALUE(p.product_name) OVER (PARTITION BY o.customer_id
                                         ORDER BY o.order_date, o.order_id, p.product_id) AS first_product
FROM orders o
JOIN order_details od ON od.order_id = o.order_id
JOIN products p ON p.product_id = od.product_id
ORDER BY o.customer_id
LIMIT 8;`,
          caption: "Advanced: first product each customer bought, one row per customer (printed). Related practice: [First and latest product per customer](/questions/q156-first-and-latest-product-per-customer).",
          annotations: [
            { line: 1, note: "Every line of a customer carries the same `first_product`; `DISTINCT` collapses them to one row." },
            { line: 3, note: "Three sort keys: date, then order, then product, so the \"first\" line is deterministic." },
          ],
        },
        {
          type: "table",
          columns: ["customer_id", "first_product"],
          rows: [["ALFKI", "Northwoods Cranberry Sauce"], ["ANATR", "Pavlova"], ["ANTON", "Guaraná Fantástica"], ["AROUT", "Queso Cabrales"], ["…", "…"]],
          tone: "result",
          caption: `${NW} First 4 of 8 rows.`,
        },
        { type: "prose", md: "**Sliding frame:** value from 2 rows back (frame start moved)." },
        {
          type: "code",
          lang: "sql",
          code: `SELECT order_id, freight,
       FIRST_VALUE(freight) OVER (ORDER BY order_id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS first_in_3
FROM orders
ORDER BY order_id
LIMIT 5;`,
          caption: "Advanced: sliding frame (printed).",
          annotations: [{ line: 2, note: "The frame is this row and the 2 before it, so its first row is **2 rows back** (or the partition start for the first rows)." }],
        },
        {
          type: "table",
          columns: ["order_id", "freight", "first_in_3"],
          rows: [["10248", "129.69", "129.69"], ["10249", "9.88", "129.69"], ["10250", "58.63", "129.69"], ["10251", "48.53", "9.88"], ["10252", "148.61", "58.63"]],
          highlightRows: [3, 4],
          tone: "result",
          caption: `${NW} From row 4 on, the frame no longer reaches row 1: 10251 reads 10249's freight.`,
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
          type: "example",
          example: {
            title: "No IGNORE NULLS: a NULL first row is returned as-is",
            lang: "sql",
            setup: WITH_NULL,
            code: `SELECT product_name, unit_price,
       FIRST_VALUE(product_name) OVER (ORDER BY unit_price DESC) AS top_default,
       FIRST_VALUE(product_name) OVER (ORDER BY unit_price DESC NULLS LAST) AS top_nulls_last
FROM products
ORDER BY unit_price DESC NULLS LAST;`,
            run: "pglite",
            output: { kind: "table", columns: ["product_name", "unit_price", "top_default", "top_nulls_last"], rows: [["Tea", "7.00", "Mystery", "Tea"], ["Juice", "4.50", "Mystery", "Tea"], ["Cola", "2.50", "Mystery", "Tea"], ["Mystery", null, "Mystery", "Tea"]] },
            walkthrough: [
              { lines: [2, 2], md: "NULL sorts first in `DESC`, so the frame's first row is the product **without** a price." },
              { lines: [3, 3], md: "`NULLS LAST` moves it to the end; the first row is now the most expensive product." },
            ],
            outputNote: `${SAMPLE} PGlite (PostgreSQL 18) also rejects \`FIRST_VALUE(x) IGNORE NULLS OVER (...)\` with a syntax error.`,
          },
        },
        {
          type: "bullets",
          style: "dot",
          items: [
            "PostgreSQL 16 has **no `IGNORE NULLS`**: filter the NULLs or use `ORDER BY x NULLS LAST`.",
            "**`DISTINCT ON`** is an alternative when you need one row per group.",
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Acquisition channel** of a user's first session.",
            "**Opening price** of the day.",
            "**Cohort month** (first purchase month) per customer.",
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
            title: "Sliding frame set",
            tone: "warning",
            blocks: [{ type: "prose", md: "`ROWS BETWEEN 2 PRECEDING AND CURRENT ROW`: `FIRST_VALUE` is the value **2 rows back**, not the partition's first row." }],
          },
          right: {
            title: "Default frame",
            tone: "result",
            blocks: [{ type: "prose", md: "No frame clause: the frame starts at the **partition start**, so every row gets the group's first value." }],
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Non-deterministic order with ties:** add a tie-breaker.",
            "Assuming `FIRST_VALUE` is the **frame-independent** partition first row when a sliding `ROWS n PRECEDING` frame is set.",
            "Forgetting **`DISTINCT`** or an outer filter when one row per group is wanted.",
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
            "**One sort per window.** A named `WINDOW` used twice is still one sort.",
            "For **top-1 per group with many columns**, `ROW_NUMBER` + filter or `DISTINCT ON` often reads clearer.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "8",
      covers: ["Interview questions", "FIRST_VALUE vs MIN?", "Does FIRST_VALUE need a custom frame?", "How do you get the first product per customer?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "FIRST_VALUE vs MIN?", md: "`MIN(x)` returns the smallest `x`. `FIRST_VALUE(y) ... ORDER BY x` returns **`y` from the row with the smallest `x`**." },
            { title: "Does FIRST_VALUE need a custom frame?", md: "Usually **no**. The default frame starts at the partition start. **`LAST_VALUE`** is the one that needs a custom frame." },
            { title: "How do you get the first product per customer?", md: "`FIRST_VALUE(product_name) OVER (PARTITION BY customer_id ORDER BY order_date, order_id, product_id)` plus **`DISTINCT`**, or **`ROW_NUMBER() = 1`**. The printed answer stops at `order_id`; the lines of one order then tie, so add `product_id` (67 of the customers' first orders on Northwind have 2+ lines)." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Value from the frame's first row.",
    "Default frame starts at partition start, so it just works.",
    "Returns any column, not just the sort key.",
    "Add tie-breakers.",
    "No `IGNORE NULLS` in PostgreSQL 16.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
});
