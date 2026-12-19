import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Eight sample orders (one in 1996, one with no employee, one unshipped) so every example below shows a real edge case. */
const ORDERS_SETUP = `CREATE TABLE orders (order_id int, order_date date, shipped_date date, required_date date, ship_via int, employee_id int);
INSERT INTO orders VALUES
  (1, '1997-03-01', '1997-03-05', '1997-03-29', 1, 1),
  (2, '1998-01-10', '1998-01-20', '1998-02-07', 2, 1),
  (3, '1997-07-04', '1997-07-30', '1997-07-25', 1, 2),
  (4, '1998-04-02', NULL,         '1998-04-30', 2, 2),
  (5, '1997-11-11', '1997-11-12', '1997-12-09', 3, 3),
  (6, '1998-05-01', '1998-05-30', '1998-05-29', 3, 3),
  (7, '1996-12-20', '1996-12-22', '1997-01-17', 1, 1),
  (8, '1998-02-02', '1998-02-03', '1998-03-02', 2, NULL);`;

const ENTITIES_SETUP = `CREATE TABLE customers (country text);
CREATE TABLE suppliers (country text);
CREATE TABLE employees (country text);
INSERT INTO customers VALUES ('Germany'), ('Germany'), ('Germany'), ('UK'), ('USA'), ('USA'), ('France');
INSERT INTO suppliers VALUES ('Germany'), ('UK'), ('UK'), ('USA');
INSERT INTO employees VALUES ('UK'), ('UK'), ('USA');`;

const SAMPLE_NOTE = "Run in PGlite on the 8-row sample above, not on Northwind: the printed note shows no output for this query.";

/** Handwritten counterpart of content/notes/aggregations/conditional-aggregation.md (/notes/conditional-aggregation). Converter TS2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:conditional-aggregation",
  sourceHash: "0dd83f977c30",
  title: "Conditional aggregation: many filtered metrics in one pass",
  summary: "Wrap a condition inside an aggregate (SUM(CASE WHEN ...) or FILTER (WHERE ...)) so each output column counts or sums only its own rows, which is how PostgreSQL pivots rows into columns in a single scan.",
  author: "TS2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS2", notes: ["Content: passed. Union HAVING walkthrough (USA 2 vs 1+1, UK 1 vs 2+2), NULLIF ratio and zero-match NULL/0/COALESCE run checked. Checks: side-by-side read of the printed source; all printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; gate handwrittenNotes -t note:<ref> passed (PGlite outputs re-run and match); walkthrough and annotation line refs counted; prose error messages re-run in PGlite 0.5.10 (PG 18.6). Visual: static (0 broken/long/crowded), PDF (0 missing headings/code, 0 out-of-page/overlap/blank), DOM 390/1280 light/dark bad: []. Limitation: no screenshots by rule, so pixel-level rendering is unverified."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: one aggregate per condition",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Conditional aggregation",
          md: "Put a **condition inside an aggregate**: `SUM(CASE WHEN cond THEN x ELSE 0 END)` or `SUM(x) FILTER (WHERE cond)`. Each aggregate sees **only the rows that pass its own condition**. Plain `GROUP BY` gives one aggregate per group; this gives **several per group**.",
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              columns: ["order_id", "order_date"],
              rows: [[1, "1997-03-01"], [2, "1998-01-10"], [3, "1997-07-04"], [4, "1998-04-02"], [5, "1997-11-11"], [6, "1998-05-01"], [7, "1996-12-20"], [8, "1998-02-02"]],
              highlightRows: [0, 2, 4],
              caption: "orders: 8 sample rows (1997 highlighted)",
            },
          ],
          op: "SUM(CASE WHEN year = 1997 …) · SUM(CASE WHEN year = 1998 …)",
          opLang: "sql",
          output: { type: "table", columns: ["orders_1997", "orders_1998"], rows: [["3", "4"]], tone: "result" },
          caption: "Rows become columns: one CASE per output column. The 1996 order matches neither condition, so it is in no column. Real output of the executed example in section 4.",
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "**One scan** instead of several queries joined together.",
            "Turns \"status per row\" into **\"one column per status\"**.",
            "Common interview task: **show 1997 and 1998 revenue side by side**.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: CASE picks, the aggregate adds",
      kicker: "2",
      covers: ["How it works", "Visual explanation"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One row through two conditional sums",
            desc: "GROUP BY forms groups as usual. For each row, each CASE returns the value when its condition holds, otherwise 0 or NULL. Each SUM adds only the values that passed, giving one column per condition in the group's single output row.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "grp", label: "GROUP BY", sub: "groups as usual", shape: "pill" },
              { id: "row", label: "each row", sub: "of the group" },
              { id: "c97", label: "CASE year=1997", sub: "1 or 0", shape: "diamond", tone: "definition" },
              { id: "c98", label: "CASE year=1998", sub: "1 or 0", shape: "diamond", tone: "definition" },
              { id: "s97", label: "SUM → orders_1997", tone: "result" },
              { id: "s98", label: "SUM → orders_1998", tone: "result" },
            ],
            edges: [
              { from: "grp", to: "row" },
              { from: "row", to: "c97" },
              { from: "row", to: "c98" },
              { from: "c97", to: "s97", label: "value or 0" },
              { from: "c98", to: "s98", label: "value or 0" },
            ],
            caption: "Every row feeds every CASE; each SUM keeps only what its own CASE let through.",
          },
        },
        {
          type: "code",
          lang: "text",
          code: `order_id | year         CASE year=1997  CASE year=1998
---------+-----             1               0
   1     | 1997             0               1
   2     | 1998   ──▶       1               0      ──SUM──▶  orders_1997 | orders_1998
   3     | 1997                                                   2      |      1`,
          caption: "The printed note's visual explanation: three rows give 1/0 per CASE, and the sums give 2 and 1.",
        },
        {
          type: "margin",
          tone: "highlight",
          md: "Aggregates **skip NULLs**, so `CASE WHEN cond THEN x END` with **no `ELSE`** also works for `SUM`, `AVG`, `COUNT`, `MIN` and `MAX`.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: two ways to write it",
      kicker: "3",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: `SELECT group_col,
       SUM(CASE WHEN condition_a THEN value ELSE 0 END) AS a_total,
       COUNT(*) FILTER (WHERE condition_b)              AS b_count
FROM table_name
GROUP BY group_col;`,
          annotations: [
            { line: 2, note: "Portable form: `CASE` inside the aggregate. `ELSE 0` makes an empty match sum to 0." },
            { line: 3, note: "PostgreSQL form: `FILTER (WHERE ...)` after the aggregate." },
            { line: 5, note: "Groups form as usual; each aggregate then filters its own rows." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Simple and intermediate examples",
      kicker: "4",
      covers: ["Simple examples", "Intermediate examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Orders per year, as two columns",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: `SELECT SUM(CASE WHEN EXTRACT(YEAR FROM order_date) = 1997 THEN 1 ELSE 0 END) AS orders_1997,
       SUM(CASE WHEN EXTRACT(YEAR FROM order_date) = 1998 THEN 1 ELSE 0 END) AS orders_1998
FROM orders;`,
            run: "pglite",
            output: { kind: "table", columns: ["orders_1997", "orders_1998"], rows: [["3", "4"]] },
            walkthrough: [
              { lines: [1, 1], md: "Each 1997 row contributes 1, every other row 0: three 1997 orders." },
              { lines: [2, 2], md: "Same pattern for 1998: four orders. The 1996 order adds 0 to both." },
              { lines: [3, 3], md: "No `GROUP BY`: the whole table is one group, so one row comes back." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT category_id,
       SUM(CASE WHEN discontinued THEN 1 ELSE 0 END)     AS discontinued,
       SUM(CASE WHEN NOT discontinued THEN 1 ELSE 0 END) AS active
FROM products
GROUP BY category_id
ORDER BY category_id;`,
          caption: "Discontinued vs active products per category (printed example, Northwind).",
          annotations: [
            { line: 2, note: "`discontinued` is a boolean, so it is the condition itself." },
            { line: 3, note: "The opposite condition fills the second column." },
          ],
        },
        {
          type: "example",
          example: {
            title: "Shipped vs unshipped orders per employee",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: `SELECT employee_id,
       COUNT(*)                                             AS total,
       SUM(CASE WHEN shipped_date IS NOT NULL THEN 1 ELSE 0 END) AS shipped,
       SUM(CASE WHEN shipped_date IS NULL THEN 1 ELSE 0 END)     AS unshipped
FROM orders
WHERE employee_id IS NOT NULL
GROUP BY employee_id
ORDER BY employee_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["employee_id", "total", "shipped", "unshipped"], rows: [["1", "3", "3", "0"], ["2", "2", "1", "1"], ["3", "2", "2", "0"]] },
            walkthrough: [
              { lines: [2, 2], md: "`COUNT(*)` counts every row of the group." },
              { lines: [3, 4], md: "Two opposite conditions: `shipped + unshipped = total` in every row." },
              { lines: [6, 6], md: "`WHERE` applies to **all** columns: order 8 (no employee) is removed before grouping." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "code",
          lang: "sql",
          code: `SELECT c.category_name,
       ROUND(SUM(CASE WHEN EXTRACT(YEAR FROM o.order_date) = 1997
                      THEN od.unit_price * od.quantity * (1 - od.discount) ELSE 0 END)::numeric, 2) AS rev_1997,
       ROUND(SUM(CASE WHEN EXTRACT(YEAR FROM o.order_date) = 1998
                      THEN od.unit_price * od.quantity * (1 - od.discount) ELSE 0 END)::numeric, 2) AS rev_1998
FROM order_details od
JOIN orders o     ON o.order_id = od.order_id
JOIN products p   ON p.product_id = od.product_id
JOIN categories c ON c.category_id = p.category_id
GROUP BY c.category_name
ORDER BY c.category_name;`,
          caption: "Revenue by category, pivoted by year (printed example, Northwind).",
          annotations: [
            { line: 3, note: "The `THEN` value is the line revenue, not 1: this sums money instead of counting rows." },
            { line: 9, note: "Joins first, so each line item knows its order year and its category." },
            { line: 10, note: "One row per category, one column per year." },
          ],
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: pivot a union, then a safe ratio",
      kicker: "5",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Union, then pivot, then filter groups",
            desc: "Customers, suppliers and employees are stacked with UNION ALL into one entities list of country and kind. GROUP BY country with one SUM(CASE) per kind pivots it. HAVING keeps countries where customers outnumber suppliers and employees combined.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "cu", label: "customers", shape: "db" },
              { id: "su", label: "suppliers", shape: "db" },
              { id: "em", label: "employees", shape: "db" },
              { id: "ent", label: "entities CTE", sub: "UNION ALL + kind" },
              { id: "piv", label: "GROUP BY country", sub: "SUM(CASE) per kind", tone: "definition" },
              { id: "hav", label: "HAVING", sub: "customers > others", shape: "diamond", tone: "warning" },
              { id: "out", label: "result", tone: "result" },
            ],
            edges: [
              { from: "cu", to: "ent" },
              { from: "su", to: "ent" },
              { from: "em", to: "ent" },
              { from: "ent", to: "piv" },
              { from: "piv", to: "hav" },
              { from: "hav", to: "out" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Countries with more customers than suppliers and employees combined",
            lang: "sql",
            setup: ENTITIES_SETUP,
            code: `WITH entities AS (
  SELECT country, 'customer' AS kind FROM customers
  UNION ALL
  SELECT country, 'supplier' FROM suppliers
  UNION ALL
  SELECT country, 'employee' FROM employees
)
SELECT country,
       SUM(CASE WHEN kind = 'customer' THEN 1 ELSE 0 END) AS customers,
       SUM(CASE WHEN kind = 'supplier' THEN 1 ELSE 0 END) AS suppliers,
       SUM(CASE WHEN kind = 'employee' THEN 1 ELSE 0 END) AS employees
FROM entities
GROUP BY country
HAVING SUM(CASE WHEN kind = 'customer' THEN 1 ELSE 0 END) >
       SUM(CASE WHEN kind <> 'customer' THEN 1 ELSE 0 END)
ORDER BY customers DESC;`,
            run: "pglite",
            output: { kind: "table", columns: ["country", "customers", "suppliers", "employees"], rows: [["Germany", "3", "1", "0"], ["France", "1", "0", "0"]] },
            walkthrough: [
              { lines: [1, 7], md: "Stack three sources into one list, tagging each row with its `kind`." },
              { lines: [9, 11], md: "Pivot: one conditional count per kind." },
              { lines: [14, 15], md: "A conditional aggregate in `HAVING`: USA (2 vs 1 + 1) and UK (1 vs 2 + 2) drop out." },
            ],
            outputNote: "Run in PGlite on a small sample (7 customers, 4 suppliers, 3 employees), not on Northwind: the printed note shows no output.",
          },
        },
        {
          type: "example",
          example: {
            title: "Late-shipment percentage per shipper, with safe division",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: `SELECT ship_via,
       ROUND(100.0 * COUNT(*) FILTER (WHERE shipped_date > required_date)
             / NULLIF(COUNT(*) FILTER (WHERE shipped_date IS NOT NULL), 0), 1) AS pct_late
FROM orders
GROUP BY ship_via
ORDER BY ship_via;`,
            run: "pglite",
            output: { kind: "table", columns: ["ship_via", "pct_late"], rows: [["1", "33.3"], ["2", "0.0"], ["3", "50.0"]] },
            walkthrough: [
              { lines: [2, 2], md: "Numerator: late orders only. An unshipped order compares as NULL, so it is not counted." },
              { lines: [3, 3], md: "Denominator: shipped orders only. `NULLIF(…, 0)` turns a zero into NULL, so the ratio is NULL instead of a division error." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and where it is used",
      kicker: "6",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "comparison",
          title: "Three ways to pivot in PostgreSQL",
          rowHeader: "Aspect",
          columns: [{ title: "SUM(CASE …)" }, { title: "FILTER (WHERE …)", tone: "result" }, { title: "crosstab()" }],
          rows: [
            { label: "Where it works", cells: ["Every SQL database", "PostgreSQL (standard SQL); **not** MySQL or SQL Server", "Needs the `tablefunc` extension"] },
            { label: "Readability", cells: ["Longer", "Shorter and clearer", "Harder to read"] },
            { label: "Cost", cells: ["About the same as FILTER", "About the same as CASE", "Not compared in the printed note"] },
          ],
          note: "Booleans can be cast instead: `SUM(discontinued::int)`.",
        },
        {
          type: "example",
          example: {
            title: "Zero matching rows: NULL or 0?",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: `SELECT employee_id,
       SUM(CASE WHEN shipped_date IS NULL THEN 1 END)             AS no_else,
       SUM(CASE WHEN shipped_date IS NULL THEN 1 ELSE 0 END)      AS else_0,
       COALESCE(SUM(1) FILTER (WHERE shipped_date IS NULL), 0)    AS coalesced
FROM orders
WHERE employee_id IS NOT NULL
GROUP BY employee_id
ORDER BY employee_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["employee_id", "no_else", "else_0", "coalesced"], rows: [["1", null, "0", "0"], ["2", "1", "1", "1"], ["3", null, "0", "0"]] },
            walkthrough: [
              { lines: [2, 2], md: "No `ELSE`: employees 1 and 3 have no unshipped order, so `SUM` gets no values and returns **NULL**." },
              { lines: [3, 3], md: "`ELSE 0` gives the sum something to add: **0**." },
              { lines: [4, 4], md: "`SUM … FILTER` also returns NULL on zero rows; `COALESCE(…, 0)` turns it into 0." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Status dashboards**: open / shipped / cancelled counts per region.",
            "**Finance**: revenue per quarter as columns.",
            "**Funnels**: users who reached each step, per cohort.",
            "**This year vs last year** in one row.",
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "7",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Wrong: COUNT with ELSE 0",
            tone: "warning",
            blocks: [{ type: "prose", md: "`COUNT(CASE WHEN cond THEN 1 ELSE 0 END)` counts the **zeros too**: 0 is not NULL, so it returns the total row count." }],
          },
          right: {
            title: "Right: SUM, or no ELSE",
            tone: "result",
            blocks: [{ type: "prose", md: "`SUM(CASE WHEN cond THEN 1 ELSE 0 END)`, or `COUNT(CASE WHEN cond THEN 1 END)` with **no `ELSE`**." }],
          },
          verdict: "Proved by the run below: 8 rows, 3 of them from 1997.",
        },
        {
          type: "example",
          example: {
            title: "COUNT counts the zeros",
            lang: "sql",
            setup: ORDERS_SETUP,
            code: `SELECT COUNT(CASE WHEN EXTRACT(YEAR FROM order_date) = 1997 THEN 1 ELSE 0 END) AS count_else_0,
       SUM(CASE WHEN EXTRACT(YEAR FROM order_date) = 1997 THEN 1 ELSE 0 END)   AS sum_else_0,
       COUNT(CASE WHEN EXTRACT(YEAR FROM order_date) = 1997 THEN 1 END)        AS count_no_else
FROM orders;`,
            run: "pglite",
            output: { kind: "table", columns: ["count_else_0", "sum_else_0", "count_no_else"], rows: [["8", "3", "3"]] },
            walkthrough: [
              { lines: [1, 1], md: "Wrong: every row yields 1 or 0, both non-NULL, so `COUNT` returns 8." },
              { lines: [2, 3], md: "Right: `SUM` adds the 1s; `COUNT` without `ELSE` sees NULL for non-1997 rows." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "Forgetting `ELSE 0` and getting **NULL where you expected 0**.",
            "Hard-coding pivot columns: a **new value** (for example a new year) appears as new rows, **not new columns**.",
            "Filtering in `WHERE` when you meant to filter **one column only**: `WHERE` removes the row from **every** aggregate.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "8",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "**One pass** over the data, versus one pass per subquery for the join-of-aggregates approach.",
            "Push conditions that apply to **every column** into `WHERE`, so fewer rows are scanned.",
            "`FILTER` and `CASE` have **about the same cost** in PostgreSQL.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "9",
      covers: [
        "Interview questions",
        "How do you pivot rows into columns without PIVOT?",
        "Why is COUNT(CASE WHEN x THEN 1 ELSE 0 END) wrong?",
        "What is the difference between filtering in WHERE and inside the aggregate?",
        "Can you use conditional aggregates in HAVING?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "How do you pivot rows into columns without PIVOT?", md: "Group by the row key and write one `SUM(CASE WHEN pivot_col = 'X' THEN value END)` per output column. In PostgreSQL, `FILTER (WHERE ...)` does the same." },
            { title: "Why is COUNT(CASE WHEN x THEN 1 ELSE 0 END) wrong?", md: "`COUNT` counts every non-NULL value, and **0 is not NULL**: it returns the total row count. Use `SUM` or remove the `ELSE`." },
            { title: "WHERE vs inside the aggregate?", md: "`WHERE` removes rows from **every** aggregate. A conditional aggregate filters **only its own column**." },
            { title: "Conditional aggregates in HAVING?", md: "Yes. Repeat the expression, e.g. `HAVING SUM(CASE WHEN ... END) > 5` (the union example in section 5 does this)." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Pattern: `SUM(CASE WHEN cond THEN x ELSE 0 END)`.",
    "PostgreSQL: `SUM(x) FILTER (WHERE cond)`.",
    "Count with `SUM(CASE ... 1 ELSE 0)` or `COUNT(*) FILTER`, never `COUNT(... ELSE 0)`.",
    "One scan, many metrics.",
    "`WHERE` filters all columns; the condition filters one.",
    "Use `COALESCE` when an empty group should show 0.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
