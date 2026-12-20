import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/patterns/customers-without-orders.md (/patterns/customers-without-orders). Converter TP2. */
const CO =
  "DROP TABLE IF EXISTS orders CASCADE;\nDROP TABLE IF EXISTS customers CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text);\nINSERT INTO customers VALUES\n  ('ALFKI', 'Alfreds Futterkiste'), ('ANTON', 'Antonio Moreno Taquería'), ('BONAP', 'Bon app'''),\n  ('FISSA', 'FISSA Fabrica Inter. Salchichas'), ('PARIS', 'Paris spécialités'), ('VINET', 'Vins et alcools Chevalier');\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text REFERENCES customers, order_date date);\nINSERT INTO orders VALUES\n  (10248, 'ALFKI', '1996-01-01'), (10339, 'ALFKI', '1997-08-08'),\n  (10341, 'ANTON', '1996-10-10'), (10250, 'ANTON', '1998-03-03'),\n  (10347, 'BONAP', '1996-04-16'), (10304, 'BONAP', '1998-09-01'), (10256, 'BONAP', '1998-09-09'),\n  (10332, 'VINET', '1996-01-01');";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:customers-without-orders",
  sourceHash: "80a69e3dfc3c",
  title: "Customers without orders",
  summary: "How to list customers who never placed an order (FISSA and PARIS in Northwind) with NOT EXISTS, LEFT JOIN … IS NULL or a NULL-guarded NOT IN, and how to show every customer with a zero-safe order count.",
  author: "TP2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX9", notes: ["lead: fixed comparison cell and performance item 2 per HTP2 [minor].", "Content: changes-requested [minor]. Read side by side with patterns/customers-without-orders.md; 4/4 printed code verbatim; all brief items present. Sample (6 customers, 8 orders) checked row by row against northwind.sql. Whole-site re-run in PGlite 0.5.10 (PostgreSQL 18.6): 91 customers, 89 with orders, FISSA and PARIS from all four forms; 0 NULL orders.customer_id but the column is nullable; first five counts FISSA 0, PARIS 0, BOTTM 1, BSBEV 1, CACTU 1; 79 customers with one order. NOT EXISTS plan = Sort over Hash Anti Join (hash orders, scan customers), so the provenance-real diagram is right. Defect: the printed LEFT JOIN form tests `o.order_id IS NULL` (not the join column), and PostgreSQL 18 does NOT turn it into an anti-join: EXPLAIN gives Sort -> Hash Right Join, Filter: (o.order_id IS NULL). Only `WHERE o.customer_id IS NULL` gives Hash Anti Join. The printed Performance line \"Both main forms run as a hash anti-join\" is a source error that the note copies without a label.", "[minor] alternatives / comparison \"Which form?\" row `LEFT JOIN … IS NULL`, cell Best for | wrong: \"Same plan; easy to extend\" | right: \"Same rows; easy to extend (PGlite plans it as a hash join plus an IS NULL filter, not an anti-join)\"", "[minor] performance / bullets item 2 | wrong: \"Both main forms run as a **hash anti-join**.\" | right: \"As printed, both main forms run as a hash anti-join. On the site data PGlite (PostgreSQL 18) plans `NOT EXISTS` as a Hash Anti Join, but the printed `LEFT JOIN … WHERE o.order_id IS NULL` as a Hash Right Join with a filter, because `order_id` is not the join column. Testing `o.customer_id IS NULL` gives the anti-join. The rows are the same.\" (also add to SOURCE_ISSUES: customers-without-orders Performance claim false for the printed LEFT JOIN form.)", "Visual: passed. Static 0 broken/long/crowded; PDF 10 pages, 0 missing headings or code lines, 0 out-of-page/overlap/blank; DOM scan 390/1280 light/dark clean. Plan diagram edges (build from orders, probe from customers, sort, result) match the real plan. Limitation: no screenshot; layout judged from spec and DOM text.","HX9 re-check: passed. Diff vs pre-fix copy shows only the comparison cell, performance item 2 and the review block; text matches HTP2 right-text. EXPLAIN on whole northwind.sql: NOT EXISTS gives Hash Anti Join; printed LEFT JOIN with o.order_id IS NULL gives Hash Right Join + Filter; o.customer_id IS NULL gives Hash Anti Join. Nit (not blocking, optional): the opening words As printed, both main forms run as a hash anti-join read oddly before the correction, HTP2 wording kept verbatim. Lead evidence clean; gate 64/64."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: customers who never ordered",
      kicker: "1",
      layout: "wide",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Problem",
          md: "Find customers with **no orders at all**. In Northwind these are **FISSA and PARIS** (re-checked in PGlite on the whole site `northwind.sql`: 91 customers, 89 with orders). This is the anti-join pattern applied to `customers` and `orders`.",
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              caption: "customers (sample)",
              columns: ["customer_id"],
              rows: [["ALFKI"], ["ANTON"], ["BONAP"], ["FISSA"], ["PARIS"], ["VINET"]],
              highlightRows: [3, 4],
            },
            {
              type: "table",
              caption: "orders.customer_id",
              columns: ["order_id", "customer_id"],
              rows: [["10248", "ALFKI"], ["10339", "ALFKI"], ["10341", "ANTON"], ["10250", "ANTON"], ["10347", "BONAP"], ["10304", "BONAP"], ["10256", "BONAP"], ["10332", "VINET"]],
            },
          ],
          op: "LEFT JOIN … COUNT(o.order_id)",
          opLang: "sql",
          output: {
            type: "table",
            caption: "zeros first",
            columns: ["customer_id", "orders"],
            rows: [["FISSA", "0"], ["PARIS", "0"], ["VINET", "1"], ["ALFKI", "2"], ["ANTON", "2"], ["BONAP", "3"]],
            highlightRows: [0, 1],
            tone: "result",
          },
          caption: "Six real Northwind customers and their eight real orders, the sample for every example below. FISSA and PARIS have no order row, so their count is 0.",
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "Sign-ups who **never purchased** (activation campaigns).",
            "The classic \"customers who never order\" interview question.",
            "Reports that must show **every** customer, including those with zero orders.",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: NOT EXISTS",
      kicker: "2",
      layout: "wide",
      covers: ["Solution"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Customers with no order",
            lang: "sql",
            setup: CO,
            code: "SELECT c.customer_id, c.company_name\nFROM customers c\nWHERE NOT EXISTS (\n  SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id\n)\nORDER BY c.customer_id;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 4], md: "Keep a customer when **no** order row with the same `customer_id` exists." },
              { lines: [6, 6], md: "Sorted by the key, so the order is fixed." },
            ],
            outputNote: "Printed solution on the sample. On the whole site data it returns the same two rows.",
            output: { kind: "table", columns: ["customer_id", "company_name"], rows: [["FISSA", "FISSA Fabrica Inter. Salchichas"], ["PARIS", "Paris spécialités"]] },
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Hash anti-join on customers",
            provenance: "real",
            direction: "down",
            desc: "Plan PGlite chose on the whole Northwind data for the NOT EXISTS solution: hash orders.customer_id, scan customers and probe each one, keep the customers with no hash entry, then sort by customer_id.",
            nodes: [
              { id: "o", label: "orders (100)", sub: "hash customer_id", shape: "db" },
              { id: "c", label: "customers (91)", sub: "probe each row", shape: "db" },
              { id: "aj", label: "Hash Anti Join", tone: "definition" },
              { id: "s", label: "Sort by customer_id" },
              { id: "out", label: "FISSA, PARIS", tone: "result" },
            ],
            edges: [
              { from: "o", to: "aj", label: "build" },
              { from: "c", to: "aj", label: "probe" },
              { from: "aj", to: "s", label: "no match" },
              { from: "s", to: "out" },
            ],
            caption: "From `EXPLAIN` in PGlite on the whole site data; it matches the printed walkthrough.",
          },
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: LEFT JOIN, counts and NOT IN",
      kicker: "3",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "example",
          example: {
            title: "LEFT JOIN with an IS NULL check",
            lang: "sql",
            setup: CO,
            code: "SELECT c.customer_id, c.company_name\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nWHERE o.order_id IS NULL\nORDER BY c.customer_id;",
            run: "pglite",
            walkthrough: [{ lines: [4, 4], md: "`order_id` is the orders primary key, never NULL in a real row: NULL here means \"no match\"." }],
            output: { kind: "table", columns: ["customer_id", "company_name"], rows: [["FISSA", "FISSA Fabrica Inter. Salchichas"], ["PARIS", "Paris spécialités"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "Every customer with an order count, zeros first",
            lang: "sql",
            setup: CO,
            code: "SELECT c.customer_id, COUNT(o.order_id) AS orders\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nGROUP BY c.customer_id\nORDER BY orders, c.customer_id\nLIMIT 5;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 1], md: "`COUNT(o.order_id)` ignores the NULLs the `LEFT JOIN` produces: customers without orders get **0**." },
              { lines: [5, 6], md: "`c.customer_id` breaks ties, so `LIMIT 5` is deterministic." },
            ],
            outputNote: "Printed query on the sample. On the whole site data the first five are FISSA 0, PARIS 0, BOTTM 1, BSBEV 1, CACTU 1 (79 customers have exactly one order).",
            output: { kind: "table", columns: ["customer_id", "orders"], rows: [["FISSA", "0"], ["PARIS", "0"], ["VINET", "1"], ["ALFKI", "2"], ["ANTON", "2"]] },
          },
        },
        {
          type: "example",
          example: {
            title: "NOT IN with a NULL guard",
            lang: "sql",
            setup: CO,
            code: "SELECT customer_id\nFROM customers\nWHERE customer_id NOT IN (SELECT customer_id FROM orders WHERE customer_id IS NOT NULL);",
            run: "pglite",
            walkthrough: [{ lines: [3, 3], md: "Safe only because the guard removes NULLs. `orders.customer_id` is nullable in the schema, though no row is NULL in this data." }],
            outputNote: "Printed query on the sample; no `ORDER BY`, so the row order is not fixed.",
            output: { kind: "table", columns: ["customer_id"], rows: [["FISSA"], ["PARIS"]] },
          },
        },
        {
          type: "comparison",
          title: "Which form?",
          rowHeader: "Form",
          columns: [{ title: "Best for" }, { title: "Watch out" }],
          rows: [
            { label: "`NOT EXISTS`", cells: ["Clearest intent, NULL-safe", "Nothing"], verdict: "good" },
            { label: "`LEFT JOIN … IS NULL`", cells: ["Same rows; easy to extend (PGlite plans it as a hash join plus an IS NULL filter, not an anti-join)", "Test a NOT NULL column"], verdict: "good" },
            { label: "`LEFT JOIN` + `COUNT(col)`", cells: ["Reports with every customer", "Never `COUNT(*)`"], verdict: "good" },
            { label: "`NOT IN`", cells: ["Short", "Needs `IS NOT NULL` in the subquery"], verdict: "neutral" },
          ],
          note: "All four find FISSA and PARIS on the whole site data (checked in PGlite).",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works and the execution walkthrough",
      kicker: "4",
      layout: "two-col",
      covers: ["How it works", "Execution walkthrough"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "1. Hash", md: "PostgreSQL hashes `orders.customer_id`." },
            { title: "2. Probe", md: "Each customer is probed against the hash." },
            { title: "3. Return", md: "FISSA and PARIS have no entry and are returned.", tone: "result" },
          ],
        },
        {
          type: "prose",
          md: "See the anti-join pattern: keep each customer for whom **no** order row with the same `customer_id` exists. In the count version, `COUNT(o.order_id)` ignores the NULLs produced by the `LEFT JOIN`, so customers without orders get 0.",
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "5",
      tone: "warning",
      layout: "wide",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "example",
          example: {
            title: "COUNT(*) gives 1 to customers without orders",
            lang: "sql",
            setup: CO,
            code: "SELECT c.customer_id,\n       COUNT(*)          AS count_star,\n       COUNT(o.order_id) AS count_orders\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nGROUP BY c.customer_id\nORDER BY c.customer_id;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 2], md: "`COUNT(*)` counts the one NULL-padded row: FISSA and PARIS get **1**." },
              { lines: [3, 3], md: "`COUNT(o.order_id)` skips NULLs: **0**." },
            ],
            outputNote: "Added example (not in the source), on the sample.",
            output: {
              kind: "table",
              columns: ["customer_id", "count_star", "count_orders"],
              rows: [["ALFKI", "2", "2"], ["ANTON", "2", "2"], ["BONAP", "3", "3"], ["FISSA", "1", "0"], ["PARIS", "1", "0"], ["VINET", "1", "1"]],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "A date filter in WHERE drops the zero rows",
            lang: "sql",
            setup: CO,
            code: "SELECT\n  (SELECT COUNT(DISTINCT c.customer_id)\n     FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id\n     WHERE o.order_date >= DATE '1998-01-01') AS filter_in_where,\n  (SELECT COUNT(DISTINCT c.customer_id)\n     FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id\n                                     AND o.order_date >= DATE '1998-01-01') AS filter_in_on;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 4], md: "In `WHERE`, NULL-padded rows fail `order_date >= …`: only customers with a 1998 order survive." },
              { lines: [5, 7], md: "In `ON`, the filter only limits which orders match; every customer stays." },
            ],
            outputNote: "Added example (not in the source), on the sample: only ANTON and BONAP ordered in 1998.",
            output: { kind: "table", columns: ["filter_in_where", "filter_in_on"], rows: [["2", "6"]] },
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "`COUNT(*)` in the count version. It returns **1** for customers without orders.",
            "`WHERE o.order_date >= …` after a `LEFT JOIN`, which removes the customers without orders. Put date filters in `ON`.",
            "`INNER JOIN`, which drops exactly the rows you want.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance",
      kicker: "6",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "Index `orders.customer_id`.",
            "As printed, both main forms run as a hash anti-join. On the site data PGlite (PostgreSQL 18) plans `NOT EXISTS` as a Hash Anti Join, but the printed `LEFT JOIN … WHERE o.order_id IS NULL` as a Hash Right Join with a filter, because `order_id` is not the join column. Testing `o.customer_id IS NULL` gives the anti-join. The rows are the same.",
            "\"No orders **recently**\" is a different question: see the inactive-customers pattern.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`NOT EXISTS` states the intent most clearly and is NULL-safe.",
    "`LEFT JOIN … WHERE o.order_id IS NULL` finds the same rows.",
    "`COUNT(o.order_id)`, not `COUNT(*)`, for zero-safe counts.",
    "Filters on the right table go in `ON`, not `WHERE`.",
    "`NOT IN` needs `WHERE customer_id IS NOT NULL` in the subquery.",
  ],
});
