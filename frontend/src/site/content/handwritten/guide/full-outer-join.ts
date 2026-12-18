import { defineHandwrittenNote } from "../../../lib/dual/types";

const YEARS_SETUP =
  "CREATE TABLE y1997 (customer_id text, rev numeric);\nCREATE TABLE y1998 (customer_id text, rev numeric);\nINSERT INTO y1997 VALUES ('ALFKI', 100), ('BONAP', 50);\nINSERT INTO y1998 VALUES ('BONAP', 70), ('CACTU', 30);";

/** Handwritten counterpart of content/concepts/full-outer-join.md (/concepts/full-outer-join). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:full-outer-join",
  sourceHash: "53ffe07cff1d",
  title: "FULL OUTER JOIN: keep every row from both sides",
  summary: "A FULL OUTER JOIN returns all rows from both tables: matches are combined and unmatched rows from either side appear with NULLs, which makes it the standard tool for reconciling two datasets.",
  author: "C1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H2", notes: ["Content: passed. All source code blocks verbatim; three row kinds, COALESCE/CASE habits, reconciliation CTE, each mistake (WHERE filter, Q57 || vs CONCAT, fan-out, MySQL), use table and interview answers match. Printed result re-run on northwind.sql: the shown rows (6 Michael 22, 4 Margaret 11, 8 Laura 11, NULL group 1) are real, plus Steven 0 as the source says; the table is a labelled illustrative subset as in the source. 5 new pglite examples verified by test.", "Visual: passed. Playwright scan (e2e/dual-qa-h2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, heading order and console checks clean; the only hits are engine-wide (E1 .vn-ic contrast 4.41:1, edge-label overlaps), which are reported to the lead and do not fail notes. PDF check (dualQaPdfH2.test.ts) passed; screenshots sampled."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "FULL OUTER JOIN", md: "All rows from **both** tables. Matching rows are combined; a row without a partner still appears, with **NULLs** in the other table's columns. It is the union of a `LEFT JOIN` and a `RIGHT JOIN` on the same condition." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Three kinds of rows in a full outer join",
            desc: "Rows of table A without a partner become left-only rows with B columns NULL. Rows that match on the key become matched rows with both sides filled. Rows of table B without a partner become right-only rows with A columns NULL. All three kinds are kept.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "in", label: "inputs", style: "dashed" },
              { id: "out", label: "result: every row kept", tone: "result" },
            ],
            nodes: [
              { id: "a", label: "table A", sub: "e.g. employees", shape: "db", group: "in" },
              { id: "b", label: "table B", sub: "e.g. orders", shape: "db", group: "in" },
              { id: "left", label: "left-only", sub: "B columns NULL · employee with no orders", tone: "warning", group: "out" },
              { id: "match", label: "matched", sub: "both sides filled", tone: "result", group: "out" },
              { id: "right", label: "right-only", sub: "A columns NULL · order with no employee", tone: "warning", group: "out" },
            ],
            edges: [
              { from: "a", to: "left", label: "no partner" },
              { from: "a", to: "match", label: "ON key =" },
              { from: "b", to: "match", label: "ON key =" },
              { from: "b", to: "right", label: "no partner" },
            ],
            caption: "LEFT JOIN keeps matched + left-only; RIGHT JOIN keeps matched + right-only; FULL keeps all three.",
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
          code: "SELECT COALESCE(a.key, b.key) AS key, a.col, b.col\nFROM table_a a\nFULL [OUTER] JOIN table_b b\n  ON b.key = a.key;",
          annotations: [
            { line: 1, note: "One non-null key for every row, whichever side it came from.", tone: "result" },
            { line: 3, note: "`OUTER` is optional: `FULL JOIN` is the same." },
          ],
        },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: orders per employee, gaps on both sides",
      kicker: "3",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** show every employee with their total orders, and also any orders with no assigned employee." },
        {
          type: "code", lang: "sql",
          code: "SELECT e.employee_id,\n       e.first_name || ' ' || e.last_name AS employee_name,\n       COUNT(o.order_id) AS total_orders\nFROM employees e\nFULL OUTER JOIN orders o ON o.employee_id = e.employee_id\nGROUP BY e.employee_id, e.first_name, e.last_name\nORDER BY total_orders DESC;",
          annotations: [
            { line: 3, note: "`COUNT(o.order_id)`: an employee with no orders counts 0." },
            { line: 5, note: "Keeps employees without orders **and** orders without employees." },
            { line: 6, note: "Orders with a NULL `employee_id` all fall into one NULL group." },
          ],
        },
        { type: "prose", md: "**Illustrative result** (as printed in the guide, not re-run here):", tone: "warning" },
        { type: "table", columns: ["employee_id", "employee_name", "total_orders"], rows: [[6, "Michael Suyama", 22], [4, "Margaret Peacock", 11], [8, "Laura Callahan", 11], [null, null, 1]], highlightRows: [3] },
        { type: "margin", tone: "result", md: "One order has a NULL `employee_id` → the NULL group. Steven Buchanan (employee 5) appears with 0 orders. Still correct: the query is built to surface data-quality gaps on **either** side." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: three row kinds, two habits",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "comparison",
          title: "Row kinds and how to recognise them",
          columns: [{ title: "Looks like" }, { title: "Test" }],
          rows: [
            { label: "Matched", cells: ["Both sides filled", "both keys present"], verdict: "good" },
            { label: "Left-only", cells: ["Right-side columns NULL (employee with no orders)", "`b.key IS NULL`"], verdict: "neutral" },
            { label: "Right-only", cells: ["Left-side columns NULL (order with no employee)", "`a.key IS NULL`"], verdict: "neutral" },
          ],
          note: "Two habits: **merge keys with `COALESCE`** (`COALESCE(a.customer_id, b.customer_id)`) and **label the match status with `CASE`**.",
        },
        { type: "prose", md: "**Reconciliation:** compare 1997 and 1998 revenue per customer, keeping customers active in only one year." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Aggregate each year to the customer grain, then full join",
            desc: "orders joined to order_details filtered to 1997 and grouped by customer form y1997; the same for 1998 forms y1998. y1997 full outer join y1998 on customer_id keeps customers from either year; COALESCE merges the key and zero-fills revenue; CASE labels the status.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "orders ⋈ order_details", shape: "db" },
              { id: "a", label: "y1997", sub: "SUM rev per customer, 1997", tone: "definition" },
              { id: "b", label: "y1998", sub: "SUM rev per customer, 1998", tone: "definition" },
              { id: "fj", label: "y1997 FULL OUTER JOIN y1998", sub: "ON customer_id", tone: "advanced" },
              { id: "out", label: "COALESCE key · revenue → 0 · CASE status", sub: "Both years / Lost in 1998 / New in 1998", tone: "result" },
            ],
            edges: [
              { from: "src", to: "a", label: "filter + GROUP BY" },
              { from: "src", to: "b", label: "filter + GROUP BY" },
              { from: "a", to: "fj" },
              { from: "b", to: "fj" },
              { from: "fj", to: "out" },
            ],
          },
        },
        {
          type: "code", lang: "sql",
          code: "WITH y1997 AS (\n    SELECT o.customer_id, SUM(od.unit_price * od.quantity * (1 - od.discount)) AS rev\n    FROM orders o JOIN order_details od ON od.order_id = o.order_id\n    WHERE o.order_date >= DATE '1997-01-01' AND o.order_date < DATE '1998-01-01'\n    GROUP BY o.customer_id\n),\ny1998 AS (\n    SELECT o.customer_id, SUM(od.unit_price * od.quantity * (1 - od.discount)) AS rev\n    FROM orders o JOIN order_details od ON od.order_id = o.order_id\n    WHERE o.order_date >= DATE '1998-01-01' AND o.order_date < DATE '1999-01-01'\n    GROUP BY o.customer_id\n)\nSELECT COALESCE(a.customer_id, b.customer_id) AS customer_id,\n       ROUND(COALESCE(a.rev, 0)::numeric, 2) AS rev_1997,\n       ROUND(COALESCE(b.rev, 0)::numeric, 2) AS rev_1998,\n       CASE WHEN a.customer_id IS NULL THEN 'New in 1998'\n            WHEN b.customer_id IS NULL THEN 'Lost in 1998'\n            ELSE 'Both years' END AS status\nFROM y1997 a\nFULL OUTER JOIN y1998 b ON b.customer_id = a.customer_id\nORDER BY status, customer_id;",
          annotations: [
            { line: 4, note: "Year filter **inside** the CTE, before the join." },
            { line: 5, note: "One row per customer: no fan-out into the full join." },
            { line: 13, note: "Merged key." },
            { line: 16, note: "Left key NULL → right-only → new." },
            { line: 17, note: "Right key NULL → left-only → lost." },
          ],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["customer_id", "rev"], rows: [["ALFKI", 100], ["BONAP", 50]], caption: "y1997" },
            { type: "table", columns: ["customer_id", "rev"], rows: [["BONAP", 70], ["CACTU", 30]], caption: "y1998" },
          ],
          op: "FULL OUTER JOIN ON customer_id + COALESCE + CASE",
          opLang: "sql",
          output: { type: "table", columns: ["customer_id", "rev_1997", "rev_1998", "status"], rows: [["BONAP", "50", "70", "Both years"], ["ALFKI", "100", "0", "Lost in 1998"], ["CACTU", "0", "30", "New in 1998"]], tone: "result" },
          caption: "Real result of the example below (PGlite): one matched, one left-only, one right-only customer.",
        },
        {
          type: "example",
          example: {
            title: "Reconciling two yearly lists",
            lang: "sql",
            setup: YEARS_SETUP,
            code: "SELECT COALESCE(a.customer_id, b.customer_id) AS customer_id,\n       COALESCE(a.rev, 0) AS rev_1997,\n       COALESCE(b.rev, 0) AS rev_1998,\n       CASE WHEN a.customer_id IS NULL THEN 'New in 1998'\n            WHEN b.customer_id IS NULL THEN 'Lost in 1998'\n            ELSE 'Both years' END AS status\nFROM y1997 a\nFULL OUTER JOIN y1998 b ON b.customer_id = a.customer_id\nORDER BY status, customer_id;",
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "rev_1997", "rev_1998", "status"], rows: [["BONAP", "50", "70", "Both years"], ["ALFKI", "100", "0", "Lost in 1998"], ["CACTU", "0", "30", "New in 1998"]] },
            walkthrough: [
              { lines: [7, 8], md: "Tiny pre-aggregated yearly tables stand in for the two CTEs." },
              { lines: [1, 3], md: "Merge the key; missing revenue becomes 0." },
              { lines: [4, 6], md: "Which key is NULL tells you the side." },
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
          left: { title: "NULL for right-only rows", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT a.customer_id" }] },
          right: { title: "Always a key", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SELECT COALESCE(a.key, b.key)" }] },
          verdict: "Selecting the key from one side only loses it on the other side's unmatched rows.",
        },
        { type: "callout", tone: "warning", title: "Filtering in WHERE", md: "A condition on either table's column removes the NULL-padded rows and silently degrades the join. Filter inside CTEs before joining, or in `ON`." },
        {
          type: "example",
          example: {
            title: "WHERE on one side turns FULL into LEFT",
            lang: "sql",
            setup: YEARS_SETUP,
            code: "SELECT a.customer_id AS a_key, b.customer_id AS b_key,\n       COALESCE(a.customer_id, b.customer_id) AS merged_key\nFROM y1997 a\nFULL OUTER JOIN y1998 b ON b.customer_id = a.customer_id\nWHERE a.rev > 0\nORDER BY merged_key;",
            run: "pglite",
            output: { kind: "table", columns: ["a_key", "b_key", "merged_key"], rows: [["ALFKI", null, "ALFKI"], ["BONAP", "BONAP", "BONAP"]] },
            walkthrough: [{ lines: [5, 5], md: "For CACTU `a.rev` is NULL, `NULL > 0` is not TRUE, so the right-only row vanishes." }],
          },
        },
        {
          type: "compare",
          left: { title: "`CONCAT`: NULL → ''", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "CONCAT(e.first_name, ' ', e.last_name)  -- ' '" }] },
          right: { title: "`||`: NULL propagates", tone: "result", blocks: [{ type: "code", lang: "sql", code: "e.first_name || ' ' || e.last_name  -- NULL" }] },
          verdict: "A recorded mistake on this site (Q57): the unmatched row needed NULL, `CONCAT` returned a single space.",
        },
        {
          type: "example",
          example: {
            title: "|| vs CONCAT on missing names",
            lang: "sql",
            code: "SELECT NULL::text || ' ' || NULL::text IS NULL AS pipes_is_null,\n       '[' || CONCAT(NULL::text, ' ', NULL::text) || ']' AS concat_result;",
            run: "pglite",
            output: { kind: "table", columns: ["pipes_is_null", "concat_result"], rows: [["true", "[ ]"]] },
            walkthrough: [
              { lines: [1, 1], md: "`||` with a NULL operand gives NULL." },
              { lines: [2, 2], md: "`CONCAT` treats NULL as '' and returns one space (brackets added to make it visible)." },
            ],
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "**Fan-out before the full join**: joining raw detail tables on both sides multiplies rows. Aggregate each side to the key's grain first, as in the CTE example.",
            "**Expecting MySQL support**: MySQL has no `FULL OUTER JOIN`; it is emulated with `LEFT JOIN ... UNION ... RIGHT JOIN`. PostgreSQL supports it natively.",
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
          title: "Need → use",
          columns: [{ title: "Use", tone: "result" }],
          rows: [
            { label: "All rows of A, optional B", cells: ["`LEFT JOIN`"] },
            { label: "All rows of both, side by side", cells: ["`FULL OUTER JOIN`"] },
            { label: "Stack rows from both, same columns", cells: ["`UNION ALL`"] },
            { label: "Keys in A but not B", cells: ["`EXCEPT` or anti join"] },
            { label: "Keys in both", cells: ["`INTERSECT` or `INNER JOIN`"] },
          ],
        },
        {
          type: "compare",
          left: { title: "FULL OUTER JOIN: side by side", tone: "definition", blocks: [{ type: "table", columns: ["key", "a.rev", "b.rev"], rows: [["BONAP", 50, 70]] }, { type: "prose", md: "Separate columns per source: suits **comparisons**." }] },
          right: { title: "UNION: stacked", tone: "definition", blocks: [{ type: "table", columns: ["key", "rev"], rows: [["BONAP", 50], ["BONAP", 70]] }, { type: "prose", md: "Same columns, more rows: suits **directories**." }] },
          verdict: "Join to compare sources; `UNION` to combine lists.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What does a FULL OUTER JOIN return?",
        "How is FULL OUTER JOIN different from UNION?",
        "How do you identify which side a row came from in a FULL OUTER JOIN?",
        "How do you emulate FULL OUTER JOIN in a database that lacks it?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What does it return?", md: "Every row from both tables: matches combined into one row, unmatched rows once with NULLs on the other side. On a unique key the row count is at least the larger table's count." },
            { title: "Different from UNION?", md: "The join puts matching rows side by side in one wider row. `UNION` stacks rows vertically and needs the same number and types of columns." },
            { title: "Which side did a row come from?", md: "Left key NULL → right-only; right key NULL → left-only; both present → matched. A `CASE` on those checks makes a status column." },
            { title: "Emulate it without FULL JOIN?", md: "`LEFT JOIN` plus the unmatched rows of a `RIGHT JOIN` (filtered to left key `IS NULL`) with `UNION ALL`, or a `UNION` of a left and a right join. PostgreSQL supports full joins directly." },
          ],
        },
        {
          type: "example",
          example: {
            title: "Emulating FULL OUTER JOIN with LEFT + RIGHT anti part",
            lang: "sql",
            setup: YEARS_SETUP,
            code: "SELECT a.customer_id AS a_key, b.customer_id AS b_key\nFROM y1997 a LEFT JOIN y1998 b ON b.customer_id = a.customer_id\nUNION ALL\nSELECT a.customer_id, b.customer_id\nFROM y1997 a RIGHT JOIN y1998 b ON b.customer_id = a.customer_id\nWHERE a.customer_id IS NULL\nORDER BY a_key NULLS LAST;",
            run: "pglite",
            output: { kind: "table", columns: ["a_key", "b_key"], rows: [["ALFKI", null], ["BONAP", "BONAP"], [null, "CACTU"]] },
            walkthrough: [
              { lines: [1, 2], md: "Matched + left-only rows." },
              { lines: [4, 6], md: "Only the right-only rows, so matches are not repeated." },
              { lines: [3, 3], md: "`UNION ALL` stacks them: the same three rows a full join returns." },
            ],
          },
        },
      ],
    },
  ],
  takeaways: [
    "FULL OUTER JOIN = matched + left-only + right-only rows.",
    "Merge keys with `COALESCE(a.key, b.key)`; label sides with `CASE` on which key is NULL.",
    "Filter inside CTEs or in `ON`, not in `WHERE`, or the NULL-padded rows disappear.",
    "Aggregate each side to the key's grain before joining to avoid fan-out.",
    "`||` propagates NULL; `CONCAT` turns it into ''.",
    "Join to compare sources side by side; `UNION` to stack lists.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
