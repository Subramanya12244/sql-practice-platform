import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/joins/full-outer-join.md (/notes/full-outer-join). Converter TS3. */
const AB = "CREATE TABLE a (k int, a_val text);\nCREATE TABLE b (k int, b_val text);\nINSERT INTO a VALUES (1, 'a1'), (2, 'a2');\nINSERT INTO b VALUES (2, 'b2'), (3, 'b3');";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:full-outer-join",
  sourceHash: "abdef25b16a2",
  title: "FULL OUTER JOIN: unmatched rows from both sides",
  summary: "How FULL OUTER JOIN returns matched pairs plus NULL-padded unmatched rows from both tables, why the output key needs COALESCE, how to classify and reconcile rows, and PostgreSQL's equality-only restriction.",
  author: "TS3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTS3", notes: ["Content: passed. Side-by-side read of the 164-line source. Printed fences 1-4 and 6 verbatim; fence 5 (ASCII Venn) redrawn as the three-region flow. Converter's correction verified: the first printed query's WHERE returns only unmatched rows (PARIS, FISSA on the full northwind.sql), and the caption says so instead of the printed \"including customers with no orders\". All 4 NW tables re-run by me and identical: PARIS/FISSA; (NULL, 10347) and (5, NULL); employee without orders 1, matched 99, order without employee 1; reconciliation first 8 (ALFKI 1/1 ... BOLID 0/2). Non-equality error text `FULL JOIN is only supported with merge-joinable or hash-joinable join conditions` reproduced. The WHERE-on-one-side example states the effect precisely (the other side's unmatched rows vanish), which is more exact than the printed wording. Transform, emulation and WHERE examples gate-checked. Annotations (syntax 1, 3; unmatched 4; classify 2, 3, 9; reconciliation 4, 12, 13, 16) match. PostgreSQL specifics, 4 Common mistakes, Performance, 4 interview answers present.","Visual: passed. Text evidence only: static JSON (3 drawn, 0 broken, 0 long labels, 0 crowded), PDF JSON (9 pages, nothing missing, no out-of-page text, no blank pages), lead's DOM JSON at 390/1280 light/dark (overflow 0, no clipped SVG text, no contrast or console errors). Limitation: SVG label wrapping and the 5-column transform output at 390 px are not screenshot-confirmed."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: all three regions",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Visual explanation"],
      blocks: [
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "flow",
            title: "FULL JOIN keeps three regions",
            desc: "Rows only in A come back with NULL B columns. Matched pairs come back as in an inner join. Rows only in B come back with NULL A columns. A FULL JOIN returns all three regions.",
            direction: "right",
            nodes: [
              { id: "onlyA", label: "only A", sub: "B columns NULL", tone: "warning" },
              { id: "both", label: "A ∩ B", sub: "matched pairs", tone: "result" },
              { id: "onlyB", label: "only B", sub: "A columns NULL", tone: "warning" },
              { id: "res", label: "FULL JOIN result", tone: "definition" },
            ],
            edges: [{ from: "onlyA", to: "res" }, { from: "both", to: "res" }, { from: "onlyB", to: "res" }],
            caption: "The printed Venn picture, redrawn. A left join keeps two of the regions; a full join keeps all three.",
          },
        },
        {
          type: "callout",
          tone: "definition",
          title: "Definition",
          md: "`A FULL [OUTER] JOIN B ON condition` returns every inner-join pair, every `A` row without a match (with **NULL `B` columns**), and every `B` row without a match (with **NULL `A` columns**). It combines left and right joins.",
        },
        {
          type: "transform",
          inputs: [
            { type: "table", caption: "a", columns: ["k", "a_val"], rows: [["1", "a1"], ["2", "a2"]] },
            { type: "table", caption: "b", columns: ["k", "b_val"], rows: [["2", "b2"], ["3", "b3"]] },
          ],
          op: "FULL JOIN b ON b.k = a.k",
          opLang: "sql",
          output: {
            type: "table",
            caption: "`a_k` is NULL for the B-only row; `COALESCE` fixes the key",
            columns: ["a_k", "b_k", "k", "a_val", "b_val"],
            rows: [["1", null, "1", "a1", null], ["2", "2", "2", "a2", "b2"], [null, "3", "3", null, "b3"]],
          },
          caption: "Re-run in PGlite on a 2 + 2 row sample: key 1 only in a, key 2 in both, key 3 only in b.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works, and its syntax",
      kicker: "2",
      layout: "two-col",
      covers: ["Why it matters", "How it works", "Syntax"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Inner join", md: "All matched pairs." },
            { title: "Add unmatched left rows", md: "NULL-padded on the right." },
            { title: "Add unmatched right rows", md: "NULL-padded on the left." },
          ],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT COALESCE(a.key, b.key) AS key, a.val, b.val\nFROM table_a a\nFULL [OUTER] JOIN table_b b ON b.key = a.key;",
          caption: "As printed.",
          annotations: [{ line: 1, note: "Either side's key can be NULL, so combine them.", tone: "result" }, { line: 3, note: "`OUTER` is optional." }],
        },
        {
          type: "callout",
          tone: "warning",
          title: "Why it matters",
          md: "It is the natural tool for **reconciliation**: \"what is in system X but not Y, and vice versa?\" Interviewers test whether you can tell **which side a NULL came from**.",
        },
      ],
    },
    {
      id: "unmatched",
      heading: "Finding and classifying unmatched rows",
      kicker: "3",
      layout: "two-col",
      covers: ["Simple examples", "Intermediate examples"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT c.customer_id, o.order_id\nFROM customers c\nFULL JOIN orders o ON o.customer_id = c.customer_id\nWHERE o.order_id IS NULL OR c.customer_id IS NULL;",
          caption: "Customers and orders. As printed. The `WHERE` keeps only the **unmatched** rows of both sides: customers with no orders and orders with no customer.",
          annotations: [{ line: 4, note: "NULL order id: customer-only row. NULL customer id: order-only row." }],
        },
        {
          type: "table",
          caption: "Re-run in PGlite on the site's Northwind data: two customers have no orders, and no order lacks a customer.",
          columns: ["customer_id", "order_id"],
          rows: [["PARIS", null], ["FISSA", null]],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT e.employee_id, o.order_id\nFROM employees e\nFULL JOIN orders o ON o.employee_id = e.employee_id\nWHERE e.employee_id IS NULL OR o.order_id IS NULL;",
          caption: "Employees and orders: catches the order with no employee and any employee with no order. As printed.",
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["employee_id", "order_id"],
          rows: [[null, "10347"], ["5", null]],
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT CASE\n         WHEN e.employee_id IS NULL THEN 'order without employee'\n         WHEN o.order_id IS NULL    THEN 'employee without orders'\n         ELSE 'matched'\n       END AS status,\n       COUNT(*) AS rows\nFROM employees e\nFULL JOIN orders o ON o.employee_id = e.employee_id\nGROUP BY 1\nORDER BY 1;",
          caption: "Classify every row by where it came from. As printed.",
          annotations: [
            { line: 2, note: "No employee side: the order had no match." },
            { line: 3, note: "No order side: the employee has no orders." },
            { line: 9, note: "`GROUP BY 1`: the first select item, `status`." },
          ],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["status", "rows"],
          rows: [["employee without orders", "1"], ["matched", "99"], ["order without employee", "1"]],
        },
      ],
    },
    {
      id: "reconcile",
      heading: "Reconciling two aggregated datasets",
      kicker: "4",
      layout: "wide",
      covers: ["Advanced examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            provenance: "conceptual",
            kind: "flow",
            title: "Aggregate first, then FULL JOIN",
            desc: "Each side is aggregated to one row per customer: early counts orders in the first year, late counts later orders. The two one-row-per-key results are full joined on customer_id, with COALESCE for the key and 0 for missing counts.",
            direction: "right",
            nodes: [
              { id: "o", label: "orders", shape: "db" },
              { id: "early", label: "early", sub: "1 row per customer" },
              { id: "late", label: "late", sub: "1 row per customer" },
              { id: "fj", label: "FULL JOIN", sub: "on customer_id", tone: "definition" },
              { id: "out", label: "COALESCE key, 0s", tone: "result" },
            ],
            edges: [
              { from: "o", to: "early", label: "first year" },
              { from: "o", to: "late", label: "after" },
              { from: "early", to: "fj" },
              { from: "late", to: "fj" },
              { from: "fj", to: "out" },
            ],
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "WITH early AS (\n  SELECT customer_id, COUNT(*) AS n\n  FROM orders\n  WHERE order_date < (SELECT MIN(order_date) + 365 FROM orders)\n  GROUP BY customer_id\n), late AS (\n  SELECT customer_id, COUNT(*) AS n\n  FROM orders\n  WHERE order_date >= (SELECT MIN(order_date) + 365 FROM orders)\n  GROUP BY customer_id\n)\nSELECT COALESCE(e.customer_id, l.customer_id) AS customer_id,\n       COALESCE(e.n, 0) AS first_year_orders,\n       COALESCE(l.n, 0) AS later_orders\nFROM early e\nFULL JOIN late l ON l.customer_id = e.customer_id\nORDER BY customer_id\nLIMIT 8;",
          caption: "First-year order counts versus later order counts per customer. As printed.",
          annotations: [
            { line: 4, note: "First 365 days after the earliest order." },
            { line: 12, note: "One output key, from whichever side exists.", tone: "result" },
            { line: 13, note: "A missing side becomes 0, not NULL (also line 14)." },
            { line: 16, note: "One row per key on both sides: no fan-out." },
          ],
        },
        {
          type: "table",
          caption: "Output of the printed query, re-run here in PGlite on the site's Northwind data (public/data/northwind.sql).",
          columns: ["customer_id", "first_year_orders", "later_orders"],
          rows: [
            ["ALFKI", "1", "1"],
            ["ANATR", "0", "2"],
            ["ANTON", "1", "1"],
            ["AROUT", "1", "1"],
            ["BERGS", "0", "2"],
            ["BLAUS", "1", "1"],
            ["BLONP", "1", "1"],
            ["BOLID", "0", "2"],
          ],
        },
        {
          type: "example",
          example: {
            title: "Emulating FULL JOIN with LEFT and RIGHT joins",
            lang: "sql",
            setup: AB,
            code: "SELECT a.k AS a_k, b.k AS b_k FROM a LEFT JOIN b ON b.k = a.k\nUNION\nSELECT a.k, b.k FROM a RIGHT JOIN b ON b.k = a.k\nORDER BY 1, 2;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "The left join gives key 1 (unmatched) and key 2 (matched)." },
              { lines: [3, 3], md: "The right join gives key 2 again and key 3 (unmatched); `UNION` removes the duplicate key-2 row." },
            ],
            output: { kind: "table", columns: ["a_k", "b_k"], rows: [["1", null], ["2", "2"], [null, "3"]] },
          },
        },
        {
          type: "margin",
          tone: "warning",
          md: "`UNION` also removes genuinely identical rows; the printed alternative is `UNION ALL` with an anti-join for the right side.",
        },
      ],
    },
    {
      id: "postgres",
      heading: "PostgreSQL specifics and real use",
      kicker: "5",
      layout: "two-col",
      covers: ["PostgreSQL specifics", "Real-world scenarios"],
      blocks: [
        {
          type: "glossary",
          items: [
            {
              term: "Equality-style ON only",
              md: "PostgreSQL supports `FULL JOIN` only with **merge-joinable or hash-joinable** conditions (typically equality). Otherwise: `FULL JOIN is only supported with merge-joinable or hash-joinable join conditions` (checked in PGlite).",
              tone: "warning",
            },
            { term: "MySQL", md: "No `FULL OUTER JOIN`; emulate it with `LEFT JOIN ... UNION ... RIGHT JOIN`." },
          ],
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Reconciling payments versus invoices, or source versus target in a migration.",
            "This period versus last period when entities appear in only one.",
            "Merging two partial lists into one master list.",
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and performance",
      kicker: "6",
      covers: ["Common mistakes", "Performance"],
      blocks: [
        {
          type: "example",
          example: {
            title: "A WHERE on one side removes the other side's unmatched rows",
            lang: "sql",
            setup: AB,
            code: "SELECT 'no filter' AS variant, COUNT(*) AS row_count FROM a FULL JOIN b ON b.k = a.k\nUNION ALL\nSELECT 'WHERE a.a_val IS NOT NULL', COUNT(*) FROM a FULL JOIN b ON b.k = a.k\nWHERE a.a_val IS NOT NULL;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "Keys 1, 2 and 3: three rows." },
              { lines: [3, 4], md: "The filter on `a` is NULL-unsafe: the B-only row (key 3) disappears." },
            ],
            output: { kind: "table", columns: ["variant", "row_count"], rows: [["no filter", "3"], ["WHERE a.a_val IS NOT NULL", "2"]] },
          },
        },
        {
          type: "bullets",
          style: "cross",
          tone: "warning",
          items: [
            "`a.key` as the output key: NULL for right-only rows. Use `COALESCE(a.key, b.key)`.",
            "Joining raw fact tables, which multiplies rows. Aggregate each side first.",
            "Grouping by one side's key, which lumps all unmatched rows into a NULL group.",
          ],
        },
        {
          type: "callout",
          tone: "advanced",
          title: "Performance",
          md: "Full joins run as **hash or merge joins** and must read **both inputs completely**. Reduce each side (filter, aggregate) before joining.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "When would you use FULL OUTER JOIN?",
        "How do you get only the unmatched rows from both sides?",
        "How do you emulate FULL OUTER JOIN without it?",
        "Why COALESCE the keys?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "When would you use FULL OUTER JOIN?",
              md: "When rows can be missing on **either** side and you need all of them: reconciliations and period comparisons.",
            },
            { title: "Only the unmatched rows from both sides?", md: "`WHERE a.key IS NULL OR b.key IS NULL`." },
            {
              title: "Emulate FULL OUTER JOIN?",
              md: "`A LEFT JOIN B` combined with `UNION` and `A RIGHT JOIN B` (or `UNION ALL` with an anti-join for the right side).",
            },
            { title: "Why COALESCE the keys?", md: "Either side's key can be NULL in the result; `COALESCE` gives one non-NULL key per row." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Keeps unmatched rows from both tables.",
    "Output key: `COALESCE(a.key, b.key)`.",
    "Unmatched only: `WHERE a.key IS NULL OR b.key IS NULL`.",
    "Aggregate each side before joining.",
    "PostgreSQL needs an equality-style join condition.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over as this sheet's takeaways card." }],
  omittedCode: [{ index: 5, reason: "Plain-text Venn picture; redrawn natively as the three-region diagram in section 1." }],
});
