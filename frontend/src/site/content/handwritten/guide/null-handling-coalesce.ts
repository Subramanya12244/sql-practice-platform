import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/concepts/null-handling-coalesce.md (/concepts/null-handling-coalesce). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:null-handling-coalesce",
  sourceHash: "2129b1b94b40",
  title: "NULL handling and COALESCE",
  summary: "NULL means unknown, so comparisons with it are neither true nor false and rows silently drop out of filters and joins; IS NULL, IS DISTINCT FROM, NULLIF and COALESCE are the tools that handle it on purpose.",
  author: "C2b",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H4r", notes: ["Content: passed. Re-run matches Suyama 32276.55, Peacock 22617.81, Buchanan 0 (no orders in site data); the PGlite error text 'invalid input syntax for type date: \"Not shipped\"' verified exactly; three-valued logic, COALESCE flow and ||/CONCAT/NULLIF table correct; code verbatim.", "Visual: passed. Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 9 pages, title and all 9 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-B headers wrap (distin/ct_fro/m_wa)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "NULL = unknown or missing", md: "Not zero, not an empty string. Any comparison with NULL, **including `NULL = NULL`**, yields **unknown** instead of true." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Three-valued logic: WHERE keeps only TRUE",
            desc: "A condition evaluates to true, false or unknown. WHERE and join conditions keep a row only when the result is true; false and unknown rows are both dropped, which is how NULLs vanish silently.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "cond", label: "condition", sub: "region = 'WA'", shape: "diamond" },
              { id: "t", label: "TRUE", sub: "row kept", tone: "result" },
              { id: "f", label: "FALSE", sub: "row dropped", tone: "graphite" },
              { id: "u", label: "UNKNOWN", sub: "NULL involved → dropped too", tone: "warning" },
            ],
            edges: [
              { from: "cond", to: "t", label: "'WA'" },
              { from: "cond", to: "f", label: "'OR'" },
              { from: "cond", to: "u", label: "NULL", tone: "warning" },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "COALESCE returns the first non-NULL argument",
            desc: "COALESCE checks its arguments left to right and returns the first that is not NULL; if every argument is NULL it returns NULL. A literal default at the end guarantees a value.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "a", label: "expr1 NULL?", shape: "diamond" },
              { id: "b", label: "expr2 NULL?", shape: "diamond" },
              { id: "d", label: "default", sub: "last argument", tone: "result" },
              { id: "ra", label: "return expr1", tone: "result", shape: "pill" },
              { id: "rb", label: "return expr2", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "a", to: "ra", label: "no" },
              { from: "a", to: "b", label: "yes" },
              { from: "b", to: "rb", label: "no" },
              { from: "b", to: "d", label: "yes" },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "2",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "COALESCE(expr1, expr2, ..., default)   -- first non-NULL value\nNULLIF(a, b)                           -- NULL if a = b, else a\ncol IS NULL / col IS NOT NULL          -- the only correct NULL tests\na IS DISTINCT FROM b                   -- NULL-safe inequality\nORDER BY col DESC NULLS LAST           -- control NULL sort position",
          annotations: [
            { line: 1, note: "Fill in a default." },
            { line: 2, note: "Turn a sentinel (or a zero divisor) into NULL." },
            { line: 4, note: "Treats NULL as a comparable value." },
          ],
        },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: revenue per employee, 0 instead of NULL",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** show total revenue for every employee, with 0 for anyone with no sales." },
        {
          type: "code", lang: "sql",
          code: "SELECT e.employee_id,\n       e.first_name || ' ' || e.last_name AS employee,\n       COALESCE(ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2), 0) AS revenue\nFROM employees e\nLEFT JOIN orders o         ON o.employee_id = e.employee_id\nLEFT JOIN order_details od ON od.order_id   = o.order_id\nGROUP BY e.employee_id, e.first_name, e.last_name\nORDER BY revenue DESC;",
          annotations: [
            { line: 3, note: "`SUM` over no non-NULL values is NULL; `COALESCE` turns it into 0." },
            { line: 5, note: "Both links `LEFT`, so an employee with no orders survives." },
          ],
        },
        { type: "prose", md: "**Result as printed in the guide** (first two and last rows; same rows when re-run on the site's Northwind data). Steven Buchanan has no orders:" },
        { type: "table", columns: ["employee_id", "employee", "revenue"], rows: [[6, "Michael Suyama", "32276.55"], [4, "Margaret Peacock", "22617.82"], [5, "Steven Buchanan", 0]], highlightRows: [2], tone: "result" },
        { type: "margin", tone: "warning", md: "Without `COALESCE` the last row would show NULL." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: logic, aggregates, joins, sorting, strings",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        { type: "callout", tone: "definition", title: "Three-valued logic", md: "`WHERE region = 'WA'` plus `WHERE region <> 'WA'` still miss rows where `region` is NULL. Use `region IS DISTINCT FROM 'WA'` or add `OR region IS NULL`." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["region"], rows: [["WA"], ["OR"], [null]] }],
          op: "= 'WA' · <> 'WA' · IS DISTINCT FROM 'WA' · IS NULL",
          opLang: "sql",
          output: { type: "table", columns: ["region", "eq_wa", "not_eq_wa", "distinct_from_wa", "is_null"], rows: [["WA", "true", "false", "false", "false"], ["OR", "false", "true", "true", "false"], [null, null, null, "true", "true"]], highlightRows: [2], tone: "warning" },
          caption: "Real result of the example below (PGlite). For the NULL row, `=` and `<>` give NULL (unknown); only `IS DISTINCT FROM` and `IS NULL` answer true or false.",
        },
        {
          type: "example",
          example: {
            title: "Every comparison against a NULL region",
            lang: "sql",
            code: "SELECT region,\n       region = 'WA'                AS eq_wa,\n       region <> 'WA'               AS not_eq_wa,\n       region IS DISTINCT FROM 'WA' AS distinct_from_wa,\n       region IS NULL               AS is_null\nFROM (VALUES ('WA'), ('OR'), (NULL)) AS v(region);",
            run: "pglite",
            output: { kind: "table", columns: ["region", "eq_wa", "not_eq_wa", "distinct_from_wa", "is_null"], rows: [["WA", "true", "false", "false", "false"], ["OR", "false", "true", "true", "false"], [null, null, null, "true", "true"]] },
            walkthrough: [
              { lines: [2, 3], md: "NULL in, NULL (unknown) out." },
              { lines: [4, 5], md: "The NULL-safe forms always return true or false." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Rows each filter keeps",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text, region text);\nINSERT INTO customers VALUES ('LAZYK', 'WA'), ('GREAL', 'OR'), ('ALFKI', NULL), ('BONAP', NULL);",
            code: "SELECT 'region = ''WA''' AS filter, COUNT(*) AS rows_kept FROM customers WHERE region = 'WA'\nUNION ALL\nSELECT 'region <> ''WA''', COUNT(*) FROM customers WHERE region <> 'WA'\nUNION ALL\nSELECT 'region IS DISTINCT FROM ''WA''', COUNT(*) FROM customers WHERE region IS DISTINCT FROM 'WA'\nUNION ALL\nSELECT 'region = NULL', COUNT(*) FROM customers WHERE region = NULL\nUNION ALL\nSELECT 'region IS NULL', COUNT(*) FROM customers WHERE region IS NULL;",
            run: "pglite",
            output: { kind: "table", columns: ["filter", "rows_kept"], rows: [["region = 'WA'", "1"], ["region <> 'WA'", "1"], ["region IS DISTINCT FROM 'WA'", "3"], ["region = NULL", "0"], ["region IS NULL", "2"]] },
            walkthrough: [
              { lines: [1, 3], md: "4 customers, but `=` and `<>` together find only 2: the NULL regions fall through." },
              { lines: [7, 9], md: "`= NULL` finds nothing; `IS NULL` finds both." },
            ],
          },
        },
        { type: "callout", tone: "definition", title: "Aggregates skip NULLs", md: "`AVG(x)` divides by the count of **non-NULL** values. If NULL should mean 0, use `AVG(COALESCE(x, 0))`, but only if that is the business meaning." },
        {
          type: "example",
          example: {
            title: "COUNT, SUM and AVG over a NULL",
            lang: "sql",
            setup: "CREATE TABLE scores (id int, x int);\nINSERT INTO scores VALUES (1, 10), (2, 20), (3, NULL);",
            code: "SELECT COUNT(*)                         AS count_star,\n       COUNT(x)                         AS count_x,\n       SUM(x)                           AS sum_x,\n       ROUND(AVG(x), 2)                 AS avg_x,\n       ROUND(AVG(COALESCE(x, 0)), 2)    AS avg_null_as_zero\nFROM scores;",
            run: "pglite",
            output: { kind: "table", columns: ["count_star", "count_x", "sum_x", "avg_x", "avg_null_as_zero"], rows: [["3", "2", "30", "15.00", "10.00"]] },
            walkthrough: [
              { lines: [4, 4], md: "30 / 2 non-NULL values = 15." },
              { lines: [5, 5], md: "Counting the NULL as 0: 30 / 3 = 10. Different answer, different business meaning." },
            ],
          },
        },
        {
          type: "bullets", style: "arrow",
          items: [
            "**Joins**: NULL never equals anything, so an order with a NULL `customer_id` matches no customer in an inner join.",
            "**Sorting**: PostgreSQL sorts NULLs as larger than any value: last in `ASC`, first in `DESC`.",
          ],
        },
        {
          type: "code", lang: "sql",
          code: "SELECT c.customer_id, MAX(o.order_date) AS last_order\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nGROUP BY c.customer_id\nORDER BY last_order DESC NULLS LAST;",
          annotations: [{ line: 5, note: "Without `NULLS LAST`, never-ordered customers (NULL `last_order`) come first." }],
        },
        {
          type: "comparison",
          title: "Strings and division",
          columns: [{ title: "Expression" }, { title: "Result (PGlite, example below)" }],
          rows: [
            { label: "`||` with a NULL", cells: ["`'Ann' || ' ' || NULL`", "NULL: any NULL operand makes the whole string NULL"] },
            { label: "`CONCAT` with a NULL", cells: ["`CONCAT('Ann', ' ', NULL)`", "`'Ann '`: NULL treated as empty"] },
            { label: "`CONCAT` of NULLs", cells: ["`CONCAT(NULL, ' ', NULL)`", "`' '`: a space, not NULL"] },
            { label: "Safe division", cells: ["`10 / NULLIF(0, 0)`", "NULL instead of a division-by-zero error"] },
          ],
          note: "The source's pattern: `SUM(x) / NULLIF(COUNT(*), 0)`.",
        },
        {
          type: "example",
          example: {
            title: "COALESCE, ||, CONCAT and NULLIF side by side",
            lang: "sql",
            code: "SELECT COALESCE(NULL, NULL, 'third')   AS first_non_null,\n       'Ann' || ' ' || NULL            AS pipes,\n       CONCAT('Ann', ' ', NULL)        AS concat_fn,\n       CONCAT(NULL, ' ', NULL)         AS concat_all_null,\n       NULLIF('', '')                  AS nullif_sentinel,\n       10 / NULLIF(0, 0)               AS safe_division;",
            run: "pglite",
            output: { kind: "table", columns: ["first_non_null", "pipes", "concat_fn", "concat_all_null", "nullif_sentinel", "safe_division"], rows: [["third", null, "Ann ", " ", null, null]] },
            walkthrough: [
              { lines: [1, 1], md: "Skips both NULLs, returns `'third'`." },
              { lines: [2, 4], md: "`||` propagates NULL; `CONCAT` ignores it." },
              { lines: [5, 6], md: "`NULLIF` turns a sentinel into NULL; dividing by NULL gives NULL, not an error." },
            ],
          },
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
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WHERE reports_to = NULL" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "sql", code: "WHERE reports_to IS NULL" }] },
          verdict: "`= NULL` is unknown for every row, so it returns no rows.",
        },
        { type: "callout", tone: "warning", title: "The NOT IN trap", md: "`WHERE customer_id NOT IN (SELECT customer_id FROM orders)` returns **zero rows** if any `orders.customer_id` is NULL, because `x <> NULL` is unknown. Use `NOT EXISTS`, or filter `WHERE customer_id IS NOT NULL` inside the subquery." },
        {
          type: "example",
          example: {
            title: "NOT IN with a NULL, and two fixes",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text);\nCREATE TABLE orders (order_id int, customer_id text);\nINSERT INTO customers VALUES ('ALFKI'), ('FISSA'), ('PARIS');\nINSERT INTO orders VALUES (10, 'ALFKI'), (11, NULL);",
            code: "SELECT 'NOT IN (subquery has a NULL)' AS approach, COUNT(*) AS never_ordered\nFROM customers WHERE customer_id NOT IN (SELECT customer_id FROM orders)\nUNION ALL\nSELECT 'NOT IN ... IS NOT NULL inside', COUNT(*)\nFROM customers WHERE customer_id NOT IN (SELECT customer_id FROM orders WHERE customer_id IS NOT NULL)\nUNION ALL\nSELECT 'NOT EXISTS', COUNT(*)\nFROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id);",
            run: "pglite",
            output: { kind: "table", columns: ["approach", "never_ordered"], rows: [["NOT IN (subquery has a NULL)", "0"], ["NOT IN ... IS NOT NULL inside", "2"], ["NOT EXISTS", "2"]] },
            walkthrough: [
              { lines: [1, 2], md: "FISSA and PARIS never ordered, yet the plain `NOT IN` finds 0." },
              { lines: [4, 8], md: "Both fixes find the 2 customers." },
            ],
          },
        },
        {
          type: "compare",
          left: { title: "Fails: date vs text", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "COALESCE(o.shipped_date, 'Not shipped')" }] },
          right: { title: "Cast first", tone: "result", blocks: [{ type: "code", lang: "sql", code: "COALESCE(o.shipped_date::text, 'Not shipped')" }] },
          verdict: "All `COALESCE` arguments must be type-compatible. In PGlite the left form fails with `invalid input syntax for type date: \"Not shipped\"`.",
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**`CONCAT` hiding a missing row** (recorded on this site, Q57): `CONCAT(e.first_name, ' ', e.last_name)` on an unmatched outer-join row produced `' '` when the expected output was NULL. Use `||` when NULL must propagate, `CONCAT` for a best-effort string.",
            "**Replacing NULL too early**: `COALESCE(od.discount, 0)` inside an aggregate changes averages. Decide whether \"missing\" should count as zero.",
            "**Forgetting `COALESCE` after `SUM`**: outer-join reports show NULL instead of 0 for entities with no activity.",
          ],
        },
      ],
    },
    {
      id: "when-to-use",
      heading: "When to use it vs alternatives",
      kicker: "6",
      covers: ["When to use it vs alternatives"],
      blocks: [
        {
          type: "comparison",
          title: "Pick the NULL tool",
          columns: [{ title: "Use", tone: "result" }],
          rows: [
            { label: "Default for a missing value", cells: ["`COALESCE(col, default)`"] },
            { label: "Convert a sentinel to NULL", cells: ["`NULLIF(col, '')`"] },
            { label: "Test for missing", cells: ["`IS NULL` / `IS NOT NULL`"] },
            { label: "Compare where NULLs should match", cells: ["`IS NOT DISTINCT FROM`"] },
            { label: "Multi-branch logic", cells: ["`CASE WHEN col IS NULL THEN ... END`"] },
            { label: "Anti join that is NULL-safe", cells: ["`NOT EXISTS`"] },
          ],
          note: "`COALESCE` is standard SQL and takes any number of arguments. `IFNULL` (MySQL) and `NVL` (Oracle) take two and are not available in PostgreSQL.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What does COALESCE do in SQL?",
        "Why does NOT IN return no rows when the subquery contains NULL?",
        "What is the difference between || and CONCAT in PostgreSQL?",
        "Is NULL equal to NULL in SQL?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What does COALESCE do?", md: "Returns the first non-NULL argument from left to right, or NULL if all are NULL. Common use: 0 instead of NULL for aggregates over outer joins. Arguments must be type-compatible." },
            { title: "Why does NOT IN return no rows with a NULL?", md: "`x NOT IN (a, b, NULL)` expands to `x <> a AND x <> b AND x <> NULL`. The last part is unknown, so the whole condition is never true. `NOT EXISTS` does not have this problem." },
            { title: "`||` vs `CONCAT`?", md: "`||` returns NULL if any operand is NULL; `CONCAT()` treats NULL arguments as empty strings. Choose by whether a missing name should give NULL or a partial string." },
            { title: "Is NULL equal to NULL?", md: "No: `NULL = NULL` is unknown, so not true in `WHERE` or `ON`. Use `IS NULL`, or `IS NOT DISTINCT FROM` when NULLs should match. Set operators and `GROUP BY` do treat NULLs as equal." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "NULL = unknown; any comparison with it is unknown, and `WHERE` keeps only true.",
    "Test with `IS NULL`; compare NULL-safely with `IS [NOT] DISTINCT FROM`.",
    "`COALESCE` returns the first non-NULL argument; wrap outer-join `SUM`s in it.",
    "Aggregates skip NULLs: `AVG(x)` and `AVG(COALESCE(x, 0))` answer different questions.",
    "`NOT IN` + a NULL in the subquery = no rows; use `NOT EXISTS`.",
    "`||` propagates NULL, `CONCAT` ignores it; NULLs sort first in `DESC` unless `NULLS LAST`.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
