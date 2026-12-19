import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Four customers (FISSA and PARIS have no orders), four orders (one without an employee), six order lines. */
const SETUP = `CREATE TABLE customers (customer_id text, country text);
CREATE TABLE orders (order_id int, customer_id text, employee_id int);
CREATE TABLE order_details (order_id int, product_id int);
INSERT INTO customers VALUES ('ALFKI', 'Germany'), ('BLAUS', 'Germany'), ('FISSA', 'Spain'), ('PARIS', 'France');
INSERT INTO orders VALUES (10248, 'ALFKI', 4), (10249, 'ALFKI', 4), (10250, 'BLAUS', NULL), (10251, 'BLAUS', 3);
INSERT INTO order_details VALUES (10248, 11), (10248, 42), (10248, 72), (10249, 14), (10249, 51), (10251, 22);`;

const SAMPLE_NOTE = "Run in PGlite on the small sample above, not on Northwind: the printed note shows no output for this query.";

/** Handwritten counterpart of content/notes/aggregations/count.md (/notes/count). Converter TS2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:count",
  sourceHash: "707299cbc13b",
  title: "COUNT: how many, and which rows count",
  summary: "COUNT(*) counts rows, COUNT(expr) counts non-NULL values and COUNT(DISTINCT expr) counts distinct non-NULL values; empty input gives 0, and LEFT JOINs and detail-table joins are where counts go silently wrong.",
  author: "TS2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS2", notes: ["Content: passed. COUNT(DISTINCT *) error `syntax error at or near \"*\"` re-run in PGlite; LEFT JOIN and fan-out transforms match the executed outputs. Checks: side-by-side read of the printed source; all printed fenced blocks verbatim (script check); every covers heading taught, Quick revision carried as takeaways; gate handwrittenNotes -t note:<ref> passed (PGlite outputs re-run and match); walkthrough and annotation line refs counted; prose error messages re-run in PGlite 0.5.10 (PG 18.6). Visual: static (0 broken/long/crowded), PDF (0 missing headings/code, 0 out-of-page/overlap/blank), DOM 390/1280 light/dark bad: []. Limitation: no screenshots by rule, so pixel-level rendering is unverified."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: three forms of COUNT",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "COUNT",
          md: "An aggregate that returns the number of input rows (or non-NULL values) in a group, as a **`bigint`**. It answers \"how many?\" and carries the most interview traps: **NULLs, DISTINCT and join fan-out**.",
        },
        {
          type: "glossary",
          items: [
            { term: "COUNT(*)", md: "Counts **rows**, NULLs or not." },
            { term: "COUNT(expr)", md: "Counts rows where `expr` is **not NULL**." },
            { term: "COUNT(DISTINCT expr)", md: "Counts **distinct non-NULL** values." },
          ],
        },
        {
          type: "margin",
          tone: "warning",
          md: "Order counts, customers per country, duplicate detection: all start with `COUNT`. The **wrong form gives silently wrong numbers**.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: tally per group, skip NULLs",
      kicker: "2",
      covers: ["How it works", "Visual explanation"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How COUNT tallies one group",
            desc: "The database collects the rows of each group, or the whole result if there is no GROUP BY. It evaluates the argument for each row. COUNT(*) counts every row; COUNT(expr) skips rows where the value is NULL. The tally is returned; with no rows at all it is 0, not NULL.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "grp", label: "rows of the group", sub: "or whole result" },
              { id: "eval", label: "evaluate argument", sub: "per row" },
              { id: "null", label: "value NULL?", shape: "diamond", tone: "definition" },
              { id: "skip", label: "skip", sub: "COUNT(expr) only", tone: "warning" },
              { id: "add", label: "tally + 1" },
              { id: "out", label: "bigint result", sub: "0 if no rows", tone: "result" },
            ],
            edges: [
              { from: "grp", to: "eval" },
              { from: "eval", to: "null" },
              { from: "null", to: "skip", label: "yes" },
              { from: "null", to: "add", label: "no, or *" },
              { from: "add", to: "out" },
            ],
          },
        },
        {
          type: "table",
          columns: ["employee_id", "counted by COUNT(*)", "counted by COUNT(employee_id)"],
          rows: [[4, "yes", "yes"], [4, "yes", "yes"], [null, "yes", "no"], ["total", "3", "2"]],
          highlightRows: [2],
          caption: "The printed note's visual explanation: the NULL row is the only difference.",
        },
        {
          type: "example",
          example: {
            title: "Empty input: COUNT gives 0, SUM gives NULL",
            lang: "sql",
            setup: SETUP,
            code: `SELECT COUNT(*)      AS count_rows,
       SUM(order_id) AS sum_ids
FROM orders
WHERE customer_id = 'FISSA';`,
            run: "pglite",
            output: { kind: "table", columns: ["count_rows", "sum_ids"], rows: [["0", null]] },
            walkthrough: [
              { lines: [4, 4], md: "FISSA has no orders, so no row reaches the aggregates." },
              { lines: [1, 2], md: "`COUNT` returns **0**; `SUM` of nothing is **NULL**." },
            ],
            outputNote: SAMPLE_NOTE,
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
          code: `SELECT COUNT(*)               FROM table_name;
SELECT COUNT(column_name)     FROM table_name;
SELECT COUNT(DISTINCT column) FROM table_name;
SELECT group_col, COUNT(*)    FROM table_name GROUP BY group_col;`,
          annotations: [
            { line: 1, note: "Rows." },
            { line: 2, note: "Non-NULL values of the column." },
            { line: 3, note: "Distinct non-NULL values." },
            { line: 4, note: "One count per group." },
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
        { type: "code", lang: "sql", code: "SELECT COUNT(*) AS total_orders FROM orders;", caption: "Total orders (printed example)." },
        {
          type: "example",
          example: {
            title: "COUNT(*) versus COUNT(column)",
            lang: "sql",
            setup: SETUP,
            code: `SELECT COUNT(*) AS all_orders,
       COUNT(employee_id) AS orders_with_employee
FROM orders;`,
            run: "pglite",
            output: { kind: "table", columns: ["all_orders", "orders_with_employee"], rows: [["4", "3"]] },
            walkthrough: [
              { lines: [1, 2], md: "Order 10250 has a NULL `employee_id`, so the two counts differ by one." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        { type: "code", lang: "sql", code: "SELECT COUNT(DISTINCT customer_id) AS ordering_customers FROM orders;", caption: "Distinct customers who ordered at least once (printed example)." },
        {
          type: "code",
          lang: "sql",
          code: `SELECT country, COUNT(*) AS customers
FROM customers
GROUP BY country
ORDER BY customers DESC, country
LIMIT 5;`,
          caption: "Customers per country, largest first (printed example).",
          annotations: [
            { line: 4, note: "Ties broken by country, so `LIMIT 5` is deterministic." },
          ],
        },
        {
          type: "example",
          example: {
            title: "Data-quality counts in one query",
            lang: "sql",
            setup: SETUP,
            code: `SELECT COUNT(*)                       AS all_rows,
       COUNT(employee_id)             AS with_employee,
       COUNT(*) - COUNT(employee_id)  AS null_employee,
       COUNT(DISTINCT employee_id)    AS distinct_employees
FROM orders;`,
            run: "pglite",
            output: { kind: "table", columns: ["all_rows", "with_employee", "null_employee", "distinct_employees"], rows: [["4", "3", "1", "2"]] },
            walkthrough: [
              { lines: [3, 3], md: "`COUNT(*) - COUNT(col)` = number of NULLs in `col`." },
              { lines: [4, 4], md: "Employees 3 and 4: the NULL is not a distinct value." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "advanced",
      heading: "Advanced: LEFT JOIN and join fan-out",
      kicker: "5",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["customer_id"], rows: [["ALFKI"], ["FISSA"], ["PARIS"]] },
            { type: "table", columns: ["order_id", "customer_id"], rows: [[10248, "ALFKI"], [10249, "ALFKI"]] },
          ],
          op: "customers LEFT JOIN orders",
          opLang: "sql",
          output: {
            type: "table",
            columns: ["customer_id", "o.order_id"],
            rows: [["ALFKI", 10248], ["ALFKI", 10249], ["FISSA", null], ["PARIS", null]],
            highlightRows: [2, 3],
            tone: "warning",
          },
          caption: "An unmatched customer still makes **one row**, with NULL order columns. `COUNT(*)` counts it as 1; `COUNT(o.order_id)` skips the NULL and gives 0.",
        },
        {
          type: "example",
          example: {
            title: "Orders per customer, including customers with zero orders",
            lang: "sql",
            setup: SETUP,
            code: `SELECT c.customer_id,
       COUNT(o.order_id) AS orders,
       COUNT(*)          AS wrong_count
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
WHERE c.customer_id IN ('FISSA', 'PARIS', 'ALFKI')
GROUP BY c.customer_id
ORDER BY c.customer_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "orders", "wrong_count"], rows: [["ALFKI", "2", "2"], ["FISSA", "0", "1"], ["PARIS", "0", "1"]] },
            walkthrough: [
              { lines: [2, 2], md: "Count the **right-side key**: NULL for unmatched customers, so 0." },
              { lines: [3, 3], md: "`COUNT(*)` counts the unmatched row: FISSA and PARIS show 1." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
        {
          type: "example",
          example: {
            title: "Join fan-out: order lines vs orders",
            lang: "sql",
            setup: SETUP,
            code: `SELECT o.employee_id,
       COUNT(*)                   AS order_lines,
       COUNT(DISTINCT o.order_id) AS orders
FROM orders o
JOIN order_details od ON od.order_id = o.order_id
WHERE o.employee_id IS NOT NULL
GROUP BY o.employee_id
ORDER BY o.employee_id;`,
            run: "pglite",
            output: { kind: "table", columns: ["employee_id", "order_lines", "orders"], rows: [["3", "1", "1"], ["4", "5", "2"]] },
            walkthrough: [
              { lines: [5, 5], md: "Each order appears once **per line item**: order 10248 becomes 3 rows." },
              { lines: [2, 3], md: "`COUNT(*)` counts lines (5); `COUNT(DISTINCT o.order_id)` counts orders (2)." },
            ],
            outputNote: SAMPLE_NOTE,
          },
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real-world uses",
      kicker: "6",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "bullets",
          style: "dot",
          items: [
            "`COUNT` returns **`bigint`** in PostgreSQL.",
            "Conditional counts: `COUNT(*) FILTER (WHERE ...)` (see the [FILTER clause](/notes/filter-clause) note).",
            "`COUNT(DISTINCT (a, b))` counts distinct **row values** in PostgreSQL; some databases use `COUNT(DISTINCT a, b)` instead.",
          ],
        },
        {
          type: "comparison",
          title: "Real-world counts",
          rowHeader: "Task",
          columns: [{ title: "Query shape" }],
          rows: [
            { label: "Active customers per month", cells: ["`COUNT(DISTINCT customer_id)` grouped by month"] },
            { label: "Duplicate detection", cells: ["`GROUP BY key HAVING COUNT(*) > 1`"] },
            { label: "Data quality", cells: ["`COUNT(*) - COUNT(col)` = NULLs in `col`"] },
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
          type: "bullets",
          style: "cross",
          items: [
            "`COUNT(*)` after a `LEFT JOIN`: unmatched rows count as **1**.",
            "Forgetting **fan-out**: counting orders after joining line items.",
            "Expecting `COUNT(col)` to **include NULLs**.",
            "Writing `COUNT(DISTINCT *)`: **not valid** (PostgreSQL: `syntax error at or near \"*\"`).",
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
            "`COUNT(*)` on a whole table is a **full scan** in PostgreSQL: MVCC means there is **no stored row count**. Use `pg_class.reltuples` for a fast **estimate**.",
            "`COUNT(DISTINCT)` **sorts or hashes**; slower than plain `COUNT` on large inputs.",
            "An **index-only scan** can speed up counts when the visibility map is up to date.",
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
        "What is the difference between COUNT(*) and COUNT(column)?",
        "What does COUNT return for an empty table?",
        "Why does a LEFT JOIN with COUNT(*) show 1 for customers without orders?",
        "How do you count unique values?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "COUNT(*) vs COUNT(column)?", md: "`COUNT(*)` counts every row. `COUNT(column)` counts only rows where the column is **not NULL**." },
            { title: "What does COUNT return for an empty table?", md: "**0**. Other aggregates such as `SUM` return NULL (section 2 runs it)." },
            { title: "Why does LEFT JOIN + COUNT(*) show 1 for customers without orders?", md: "The unmatched customer still produces **one row** with NULL order columns. Count `o.order_id` instead." },
            { title: "How do you count unique values?", md: "`COUNT(DISTINCT column)`. It **ignores NULLs**." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`COUNT(*)` counts rows; `COUNT(col)` skips NULLs.",
    "`COUNT(DISTINCT col)` counts unique non-NULL values.",
    "Empty input gives 0, never NULL.",
    "After a LEFT JOIN, count the right table's key.",
    "Joins to detail tables inflate counts; use DISTINCT.",
    "Result type is `bigint` in PostgreSQL.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
});
