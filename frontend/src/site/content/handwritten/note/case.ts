import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Ten products (distinct prices; four with reorder_level 0), three shippers and seven customers (three in Mexico). */
const SETUP = `CREATE TABLE products (product_id int, product_name text, unit_price numeric(10, 2), units_in_stock int, reorder_level int);
CREATE TABLE shippers (shipper_id int, company_name text);
CREATE TABLE customers (company_name text, country text);
INSERT INTO products VALUES
  (1, 'Chai', 18.00, 39, 10),            (2, 'Chang', 19.00, 17, 25),
  (3, 'Aniseed Syrup', 10.00, 13, 25),   (4, 'Cajun Seasoning', 22.00, 53, 0),
  (5, 'Gumbo Mix', 21.35, 0, 0),         (6, 'Boysenberry Spread', 25.00, 120, 25),
  (7, 'Dried Pears', 30.00, 15, 10),     (8, 'Cranberry Sauce', 40.00, 6, 0),
  (9, 'Mishi Kobe Niku', 97.00, 29, 0),  (10, 'Ikura', 31.00, 31, 0);
INSERT INTO shippers VALUES (1, 'Speedy Express'), (2, 'United Package'), (3, 'Federal Shipping');
INSERT INTO customers VALUES
  ('Alfreds Futterkiste', 'Germany'), ('Ana Trujillo Emparedados', 'Mexico'), ('Antonio Moreno Taqueria', 'Mexico'),
  ('Around the Horn', 'UK'), ('Berglunds snabbkop', 'Sweden'), ('Blauer See Delikatessen', 'Germany'),
  ('Centro comercial Moctezuma', 'Mexico');`;

/** Ten orders: one unshipped per employee, plus on-time and late shipments. */
const ORDERS_SETUP = `CREATE TABLE orders (order_id int, customer_id text, employee_id int, order_date date, required_date date, shipped_date date, ship_country text, freight numeric);
INSERT INTO orders VALUES
  (1,  'ALFKI', 1,    '1997-01-02', '1997-01-30', '1997-01-05', 'Germany', 12.50),
  (2,  'ALFKI', 2,    '1997-02-10', '1997-03-10', NULL,         'Germany', 80.00),
  (3,  'BLAUS', 1,    '1997-03-15', '1997-04-12', '1997-04-20', 'Germany', 65.25),
  (4,  'BLAUS', 3,    '1998-01-08', '1998-02-05', '1998-01-10', 'Germany', 20.00),
  (5,  'QUICK', 2,    '1998-02-14', '1998-03-14', '1998-03-20', 'Germany', 140.00),
  (6,  'QUICK', 1,    '1998-03-01', '1998-03-29', NULL,         'Germany', 9.75),
  (7,  'BONAP', 3,    '1997-05-05', '1997-06-02', '1997-05-09', 'France',  55.00),
  (8,  'BONAP', NULL, '1997-06-06', '1997-07-04', '1997-06-10', 'France',  30.00),
  (9,  'QUICK', 2,    '1998-04-01', '1998-04-29', '1998-05-03', 'France',  75.00),
  (10, 'QUICK', 3,    '1998-04-20', '1998-05-18', NULL,         'France',  5.00);`;

const SAMPLE_NOTE = "Run in PGlite on the small sample above (made-up rows), not on Northwind: the printed note shows no output for this query.";

/** Handwritten counterpart of content/notes/fundamentals/case.md (/notes/case). Converter TS2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:case",
  sourceHash: "3e75ed42e191",
  title: "CASE: SQL's if/else, as a value",
  summary: "CASE tests its WHEN branches top to bottom and returns the first match's value (or ELSE, or NULL), so it works anywhere an expression can: labels and bands in SELECT, buckets in GROUP BY, custom sorts in ORDER BY and conditional counts inside aggregates.",
  author: "TS2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS2", notes: ["Content: passed. Converter's correction verified in PGlite: `SELECT CASE WHEN false THEN 1/0 END` returns NULL; `SELECT CASE WHEN x > 5 THEN 1/0 END FROM t` fails with `division by zero` with no matching row. Mixed types give `invalid input syntax for type integer: \"none\"`. Checks: side-by-side read of the printed source; all printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; gate handwrittenNotes -t note:<ref> passed (PGlite outputs re-run and match); walkthrough and annotation line refs counted; prose error messages re-run in PGlite 0.5.10 (PG 18.6). Visual: static (0 broken/long/crowded), PDF (0 missing headings/code, 0 out-of-page/overlap/blank), DOM 390/1280 light/dark bad: []. Limitation: no screenshots by rule, so pixel-level rendering is unverified."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: an if/else that returns a value",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "CASE",
          md: "SQL's **if/else**. It **returns a value**, so it can appear anywhere an expression can: `SELECT`, `WHERE`, `ORDER BY`, `GROUP BY` and **inside aggregates**. The **first matching `WHEN` wins**; with no match and **no `ELSE`**, the result is **NULL**.",
        },
        {
          type: "comparison",
          title: "Two forms",
          rowHeader: "Form",
          columns: [{ title: "Shape" }, { title: "Compares with" }],
          rows: [
            { label: "Searched CASE", cells: ["`CASE WHEN condition THEN result ... ELSE default END`", "Any boolean condition: ranges, `IS NULL`"] },
            { label: "Simple CASE", cells: ["`CASE expr WHEN value THEN result ... END`", "`=` against each value, so `WHEN NULL` never matches"] },
          ],
        },
        {
          type: "margin",
          tone: "highlight",
          md: "**Why it matters:** bucketing, labelling, pivoting and custom sorts all use `CASE`; conditional aggregation (`SUM(CASE WHEN ...)`) is a top interview pattern.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: top to bottom, stop at the first TRUE",
      kicker: "2",
      covers: ["How it works", "Visual explanation"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "unit_price = 35 through the bands",
            desc: "The first WHEN, unit_price >= 50, is false for 35, so evaluation moves on. The second WHEN, unit_price >= 20, is true, so CASE returns 'Standard' and stops. The ELSE branch is never reached.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "in", label: "unit_price = 35", shape: "pill" },
              { id: "w1", label: "WHEN >= 50", shape: "diamond" },
              { id: "w2", label: "WHEN >= 20", shape: "diamond" },
              { id: "std", label: "'Standard'", sub: "stop", tone: "result" },
              { id: "else", label: "ELSE 'Budget'", sub: "not reached", tone: "graphite" },
            ],
            edges: [
              { from: "in", to: "w1" },
              { from: "w1", to: "w2", label: "false" },
              { from: "w2", to: "std", label: "true" },
              { from: "w2", to: "else", label: "false", style: "dashed" },
            ],
          },
        },
        {
          type: "code",
          lang: "text",
          code: `unit_price = 35
  WHEN >= 50  -> false
  WHEN >= 20  -> true  -> 'Standard'   (stop)
  ELSE        -> not reached`,
          caption: "The printed note's visual explanation.",
        },
        {
          type: "bullets",
          style: "dot",
          items: [
            "Branches are tested **top to bottom**; evaluation **stops at the first TRUE** condition.",
            "All `THEN` results must share a **compatible type**.",
            "A simple `CASE` uses **`=`**, so **`WHEN NULL` never matches** (run below).",
          ],
        },
        {
          type: "example",
          example: {
            title: "WHEN NULL, IS NULL and a missing ELSE",
            lang: "sql",
            code: `SELECT CASE NULL::int WHEN NULL THEN 'matched' ELSE 'no match' END AS simple_when_null,
       CASE WHEN NULL::int IS NULL THEN 'matched' ELSE 'no match' END AS searched_is_null,
       CASE WHEN 1 > 2 THEN 'yes' END AS no_else;`,
            run: "pglite",
            output: { kind: "table", columns: ["simple_when_null", "searched_is_null", "no_else"], rows: [["no match", "matched", null]] },
            walkthrough: [
              { lines: [1, 1], md: "Simple form: `NULL = NULL` is not TRUE, so the `ELSE` is taken." },
              { lines: [2, 2], md: "Searched form with `IS NULL` matches." },
              { lines: [3, 3], md: "No branch matches and there is no `ELSE`: NULL." },
            ],
          },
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
          code: `CASE
  WHEN condition1 THEN result1
  WHEN condition2 THEN result2
  ELSE default_result
END

CASE expression
  WHEN value1 THEN result1
  WHEN value2 THEN result2
  ELSE default_result
END`,
          annotations: [
            { line: 2, note: "Searched form: each `WHEN` is a full condition." },
            { line: 4, note: "Optional; without it, no match gives NULL." },
            { line: 7, note: "Simple form: `expression` is compared with `=` to each value." },
          ],
        },
      ],
    },
    {
      id: "simple",
      heading: "Simple examples: bands and labels",
      kicker: "4",
      covers: ["Simple examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Price bands (order of WHEN matters)",
            lang: "sql",
            setup: SETUP,
            code: `SELECT product_name, unit_price,
       CASE
         WHEN unit_price >= 50 THEN 'Premium'
         WHEN unit_price >= 20 THEN 'Standard'
         ELSE 'Budget'
       END AS price_band
FROM products
ORDER BY unit_price DESC
LIMIT 8;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["product_name", "unit_price", "price_band"],
              rows: [["Mishi Kobe Niku", "97.00", "Premium"], ["Cranberry Sauce", "40.00", "Standard"], ["Ikura", "31.00", "Standard"], ["Dried Pears", "30.00", "Standard"], ["Boysenberry Spread", "25.00", "Standard"], ["Cajun Seasoning", "22.00", "Standard"], ["Gumbo Mix", "21.35", "Standard"], ["Chang", "19.00", "Budget"]],
            },
            walkthrough: [
              { lines: [3, 4], md: "97 passes `>= 50` first and stops there, even though it is also `>= 20`." },
              { lines: [5, 5], md: "Everything under 20 falls through to `ELSE`." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "Simple form: map codes to labels",
            lang: "sql",
            setup: SETUP,
            code: `SELECT shipper_id, company_name,
       CASE shipper_id WHEN 1 THEN 'Express' WHEN 2 THEN 'Ground' ELSE 'Other' END AS service
FROM shippers;`,
            run: "pglite",
            output: { kind: "table", columns: ["shipper_id", "company_name", "service"], rows: [["1", "Speedy Express", "Express"], ["2", "United Package", "Ground"], ["3", "Federal Shipping", "Other"]] },
            walkthrough: [
              { lines: [2, 2], md: "`shipper_id` is compared with `=` to 1, then 2; shipper 3 matches neither and gets `ELSE`." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "intermediate",
      heading: "Intermediate: CASE in GROUP BY and ORDER BY",
      kicker: "5",
      covers: ["Intermediate examples"],
      blocks: [
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              columns: ["unit_price"],
              rows: [["97.00"], ["40.00"], ["31.00"], ["30.00"], ["25.00"], ["22.00"], ["21.35"], ["19.00"], ["18.00"], ["10.00"]],
              caption: "10 sample prices",
            },
          ],
          op: "GROUP BY CASE … END · COUNT(*) · AVG",
          opLang: "sql",
          output: { type: "table", columns: ["price_band", "products", "avg_price"], rows: [["Premium", "1", "97.00"], ["Standard", "6", "28.23"], ["Budget", "3", "15.67"]], tone: "result" },
          caption: "The CASE label becomes the grouping key: 10 rows, 3 bands. Real output of the next example.",
        },
        {
          type: "example",
          example: {
            title: "Group by a CASE bucket",
            lang: "sql",
            setup: SETUP,
            code: `SELECT CASE
         WHEN unit_price >= 50 THEN 'Premium'
         WHEN unit_price >= 20 THEN 'Standard'
         ELSE 'Budget'
       END AS price_band,
       COUNT(*) AS products,
       ROUND(AVG(unit_price), 2) AS avg_price
FROM products
GROUP BY 1
ORDER BY avg_price DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["price_band", "products", "avg_price"], rows: [["Premium", "1", "97.00"], ["Standard", "6", "28.23"], ["Budget", "3", "15.67"]] },
            walkthrough: [
              { lines: [9, 9], md: "`GROUP BY 1` groups by the first select item: the `CASE` band." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "Custom sort: Mexico first",
            lang: "sql",
            setup: SETUP,
            code: `SELECT company_name, country
FROM customers
ORDER BY CASE WHEN country = 'Mexico' THEN 0 ELSE 1 END, company_name
LIMIT 6;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["company_name", "country"],
              rows: [["Ana Trujillo Emparedados", "Mexico"], ["Antonio Moreno Taqueria", "Mexico"], ["Centro comercial Moctezuma", "Mexico"], ["Alfreds Futterkiste", "Germany"], ["Around the Horn", "UK"], ["Berglunds snabbkop", "Sweden"]],
            },
            walkthrough: [
              { lines: [3, 3], md: "Mexico rows sort key 0, the rest 1; ties are broken by name." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: conditional aggregation and guarded division",
      kicker: "6",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Shipping status per employee in one pass",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: `SELECT employee_id,
       SUM(CASE WHEN shipped_date IS NULL THEN 1 ELSE 0 END)            AS unshipped,
       SUM(CASE WHEN shipped_date > required_date THEN 1 ELSE 0 END)    AS late,
       SUM(CASE WHEN shipped_date <= required_date THEN 1 ELSE 0 END)   AS on_time
FROM orders
WHERE employee_id IS NOT NULL
GROUP BY employee_id
ORDER BY employee_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["employee_id", "unshipped", "late", "on_time"], rows: [["1", "1", "1", "1"], ["2", "1", "2", "0"], ["3", "1", "0", "2"]] },
            walkthrough: [
              { lines: [2, 4], md: "Each row gives 1 to at most one column; `SUM` adds them per employee." },
            ],
            outputNote: "Run in PGlite on the 10-order sample above, not on Northwind: the printed note shows no output for this query.",
          },
        },
        {
          type: "example",
          example: {
            title: "Guarded division",
            lang: "sql",
            setup: SETUP,
            code: `SELECT product_name, units_in_stock, reorder_level,
       CASE WHEN reorder_level = 0 THEN NULL
            ELSE ROUND(units_in_stock::numeric / reorder_level, 2)
       END AS stock_cover
FROM products
ORDER BY product_id
LIMIT 6;`,
            run: "pglite",
            output: {
              kind: "table",
              columns: ["product_name", "units_in_stock", "reorder_level", "stock_cover"],
              rows: [["Chai", "39", "10", "3.90"], ["Chang", "17", "25", "0.68"], ["Aniseed Syrup", "13", "25", "0.52"], ["Cajun Seasoning", "53", "0", null], ["Gumbo Mix", "0", "0", null], ["Boysenberry Spread", "120", "25", "4.80"]],
            },
            walkthrough: [
              { lines: [2, 2], md: "Rows with `reorder_level = 0` take this branch: NULL, no division." },
              { lines: [3, 3], md: "The division runs only for the other rows, because it depends on **row values**." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real-world uses",
      kicker: "7",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "callout",
          tone: "warning",
          title: "Constants can be folded before the CASE runs",
          md: "PostgreSQL may evaluate **constant** sub-expressions in every branch **at plan time**. Checked in PGlite: `SELECT CASE WHEN x > 5 THEN 1/0 END FROM t` fails with `division by zero` even though no row has `x > 5`. The printed example `CASE WHEN false THEN 1/0 END` returns **NULL** here, because a constant-false branch is dropped first. **Row-dependent** expressions, like the guarded division above, are safe.",
        },
        {
          type: "bullets",
          style: "dot",
          items: [
            "`COUNT(*) FILTER (WHERE ...)` is a PostgreSQL alternative to `SUM(CASE WHEN ...)`, often clearer.",
            "`GREATEST`/`LEAST`, `COALESCE` and `NULLIF` are **shortcuts** for common `CASE` forms.",
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Customer segmentation** (VIP / regular / new).",
            "**Pivot reports**: one column per year or status.",
            "**Mapping codes to labels.**",
            "**Business-priority sorting.**",
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "8",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Wrong order",
            tone: "warning",
            blocks: [{ type: "prose", md: "`WHEN unit_price >= 20` **before** `WHEN unit_price >= 50`: 97 stops at the first branch, so **Premium is unreachable**." }],
          },
          right: {
            title: "Right order",
            tone: "result",
            blocks: [{ type: "prose", md: "Test the **narrowest range first**: `>= 50`, then `>= 20`, then `ELSE`." }],
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "**Missing `ELSE`**: unmatched rows become NULL.",
            "**`CASE col WHEN NULL`** never matches: use `CASE WHEN col IS NULL`.",
            "**Mixed result types** (`THEN 1 ELSE 'none'`) cause a type error: PostgreSQL reports `invalid input syntax for type integer: \"none\"` (checked in PGlite).",
            "**`COUNT(CASE WHEN cond THEN 1 ELSE 0 END)`** counts every row: use `SUM`, or drop the `ELSE`.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "9",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "`CASE` itself is **cheap**.",
            "Conditional aggregation replaces several scans or self-joins with **one scan**: usually a big win.",
            "`CASE` in **`WHERE` usually cannot use an index**: rewrite as plain conditions if possible.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "10",
      covers: [
        "Interview questions",
        "What is the difference between simple and searched CASE?",
        "What does CASE return when nothing matches?",
        "How do you count rows meeting a condition per group?",
        "Why does COUNT(CASE WHEN x THEN 1 ELSE 0 END) give the wrong answer?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Simple vs searched CASE?", md: "Simple compares **one expression to values with `=`**. Searched evaluates **independent boolean conditions**, so it supports ranges and `IS NULL`." },
            { title: "What does CASE return when nothing matches?", md: "The `ELSE` value, or **NULL** when there is no `ELSE`." },
            { title: "Count rows meeting a condition per group?", md: "`SUM(CASE WHEN cond THEN 1 ELSE 0 END)`, `COUNT(CASE WHEN cond THEN 1 END)`, or in PostgreSQL `COUNT(*) FILTER (WHERE cond)`." },
            { title: "Why is COUNT(CASE WHEN x THEN 1 ELSE 0 END) wrong?", md: "`COUNT` counts non-NULL values, and **0 is not NULL**. Remove the `ELSE` or use `SUM`." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "First matching `WHEN` wins; order ranges carefully.",
    "No `ELSE` means NULL.",
    "Works in SELECT, WHERE, GROUP BY, ORDER BY and aggregates.",
    "`SUM(CASE ...)` / `COUNT(*) FILTER` for conditional aggregation.",
    "Use searched CASE for NULL tests.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
