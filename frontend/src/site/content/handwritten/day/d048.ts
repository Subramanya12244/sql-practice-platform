import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d048.md (Daily day 48). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d048",
  sourceHash: "ae4eacd5d831",
  title: "Day 48: EXISTS, NOT EXISTS and anti-joins",
  summary: "EXISTS (subquery) is true when a correlated subquery returns at least one row and NOT EXISTS when it returns none, giving semi-joins that never repeat outer rows and NULL-safe anti-joins; NOT IN is false-or-unknown for every row as soon as its list contains a NULL, so it silently returns nothing (order 10347's NULL employee hides Buchanan), and NOT EXISTS or LEFT JOIN ... IS NULL is the safe way to ask who has no matching row.",
  author: "TC06",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC06", notes: ["Content: passed. Read side by side with d048.md in full. All 14 printed fences found verbatim in the note; every ##/### heading in covers. The note's own pglite examples re-run in fresh PGlite 0.5.10 (PostgreSQL 18): all match the stored output exactly. Verified: BONAP's two 1998 orders (10256, 10304); Example 6 has 28 matches; orders.customer_id has no NULLs; revision summary q1 the 7 listed employees, q2 9 Mishi Kobe Niku and 17 Alice Mutton, q3 safe NOT IN returns 5 Buchanan. Semi-vs-join dataframes are labelled \"Sketch of the shape\" and only their counts (33/32) and BONAP are real: honest. NOT IN diagram follows the expansion (5 NOT IN (1, 2, NULL) -> unknown -> dropped).", "Visual (text evidence only): passed. Diagram specs read for edge direction, labels and tones; annotation and walkthrough line numbers checked mechanically. dualQaPdfTn (daily-common-06): PDF renders and reads back, every heading present, 0 code lines missing, 0 out-of-page, 0 overlaps, 0 blank pages. dualQaStaticTn: 0 broken ids, 0 long labels, 0 crowded.", "Limitation: the lead's DOM scan (qa/tn or qa/dl daily-common-06-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast, heading order and console errors were not checked from DOM evidence. No screenshots taken (round rule)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "Test whether related rows exist with `EXISTS`, and whether they do not with `NOT EXISTS`.",
            "Explain why `NOT IN` returns no rows when its list contains a NULL, and why `NOT EXISTS` does not.",
            "Write semi-joins and anti-joins three ways (`EXISTS`/`NOT EXISTS`, `IN`/`NOT IN`, `LEFT JOIN ... IS NULL`) and choose.",
            "Explain why `EXISTS` never repeats outer rows, unlike a join.",
            "Combine several `EXISTS` and `NOT EXISTS` conditions to describe a customer's history.",
          ],
        },
      ],
    },
    {
      id: "existence",
      heading: "Existence as a question",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Existence as a question"],
      blocks: [
        {
          type: "prose",
          md: "\"Customers who have placed an order.\" \"Products nobody has bought.\" Each is a yes-or-no question about related rows. `EXISTS (subquery)` is true when the subquery returns **at least one row**, false when it returns none. It is almost always correlated (day 43).",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT c.customer_id\nFROM customers c\nWHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)",
          caption: "From the lesson.",
          annotations: [{ line: 3, note: "one question per customer row" }],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "EXISTS, one customer at a time",
            desc: "For each customer row c the database asks whether at least one order exists with this customer's id. As soon as one matching row is found it can stop and keep the customer. If no row is found, the customer is dropped. The select list of the subquery is ignored.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "c", label: "customer row c", shape: "db" },
              { id: "q", label: "any order with", sub: "o.customer_id = c...", tone: "definition" },
              { id: "d", label: "row found?", shape: "diamond" },
              { id: "k", label: "keep c", sub: "stop at first match", tone: "result" },
              { id: "x", label: "drop c", sub: "no row", tone: "warning" },
            ],
            edges: [{ from: "c", to: "q" }, { from: "q", to: "d" }, { from: "d", to: "k", label: "yes" }, { from: "d", to: "x", label: "no" }],
            caption: "`SELECT 1` is a convention: `EXISTS` checks only whether a row comes back, so `SELECT *` or `SELECT NULL` behave identically. Stopping at the first match keeps it efficient even for thousands of orders.",
          },
        },
      ],
    },
    {
      id: "semi-anti",
      heading: "Semi-join and anti-join",
      kicker: "3",
      layout: "wide",
      covers: ["Semi-join and anti-join"],
      blocks: [
        {
          type: "comparison",
          title: "Two kinds of existence filter",
          columns: [{ title: "Keeps outer rows that" }, { title: "Written as" }],
          rows: [
            { label: "Semi-join", cells: ["**have** a match; never returns the other table's columns", "`EXISTS (...)`"] },
            { label: "Anti-join", cells: ["have **no** match", "`NOT EXISTS (...)`"] },
          ],
        },
        {
          type: "comparison",
          title: "Customers without orders: three spellings, one meaning",
          columns: [{ title: "Spelling" }, { title: "Result" }],
          rows: [
            { label: "day 48", cells: ["`WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id)`", "FISSA, PARIS"] },
            { label: "day 41", cells: ["`LEFT JOIN orders o ... WHERE o.order_id IS NULL`", "FISSA, PARIS"] },
            { label: "day 47", cells: ["`SELECT customer_id FROM customers EXCEPT SELECT customer_id FROM orders`", "FISSA, PARIS"] },
          ],
          note: "All three re-checked in PGlite on the course's Northwind copy.",
        },
      ],
    },
    {
      id: "semi-vs-join",
      heading: "Semi-join compared with a join",
      kicker: "4",
      layout: "wide",
      covers: ["Semi-join compared with a join"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "`customers JOIN orders` (1998 on)",
            tone: "warning",
            blocks: [
              {
                type: "dataframe",
                name: "join rows",
                columns: ["customer_id", "order"],
                rows: [["BONAP", "1st 1998 order"], ["BONAP", "2nd 1998 order"], ["...", "..."]],
                highlight: { rows: [0, 1], tone: "warning" },
                caption: "Sketch of the shape: BONAP appears twice; 33 rows in all.",
              },
            ],
          },
          right: {
            title: "`WHERE EXISTS (...)`",
            tone: "result",
            blocks: [
              {
                type: "dataframe",
                name: "semi-join rows",
                columns: ["customer_id"],
                rows: [["BONAP"], ["..."]],
                highlight: { rows: [0], tone: "result" },
                caption: "Sketch of the shape: BONAP once; 32 rows, one per customer.",
              },
            ],
          },
        },
        {
          type: "margin",
          md: "When the question is \"which customers\", `EXISTS` is safer than a join followed by `DISTINCT`. Counts from Example 2; BONAP's two 1998 orders checked in PGlite.",
        },
      ],
    },
    {
      id: "not-in-trap",
      heading: "The NOT IN trap",
      kicker: "5",
      layout: "wide",
      covers: ["The NOT IN trap"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Why one NULL empties NOT IN",
            desc: "x NOT IN (1, 2, NULL) means x <> 1 AND x <> 2 AND x <> NULL. The last comparison is unknown. With AND, one unknown among trues makes the whole result unknown, and WHERE keeps only true rows. So for every x the row is dropped, with no error. In Northwind order 10347 has a NULL employee_id, so employees whose id is NOT IN the order list returns nothing, though Buchanan, employee 5, has no orders.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "q", label: "5 NOT IN (1, 2, NULL)", shape: "pill" },
              { id: "a", label: "5<>1 AND 5<>2", sub: "both true", tone: "result" },
              { id: "b", label: "AND 5 <> NULL", sub: "unknown", tone: "warning" },
              { id: "r", label: "whole result", sub: "unknown", tone: "warning" },
              { id: "w", label: "WHERE", sub: "keeps only true", shape: "diamond" },
              { id: "x", label: "row dropped", sub: "no error", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "q", to: "a", label: "expands to" },
              { from: "a", to: "b" },
              { from: "b", to: "r", label: "AND" },
              { from: "r", to: "w" },
              { from: "w", to: "x" },
            ],
            caption: "Order 10347's NULL `employee_id` makes Example 4 empty (checked in PGlite). `NOT EXISTS` has no such problem: a NULL never matches `o.employee_id = e.employee_id`.",
          },
        },
        {
          type: "example",
          example: {
            title: "The predicate itself is unknown",
            lang: "sql",
            code: "SELECT 5 NOT IN (1, 2) AS no_null_in_list,\n       5 NOT IN (1, 2, NULL) AS null_in_list,\n       1 NOT IN (1, 2, NULL) AS value_in_list;",
            run: "pglite",
            output: { kind: "table", columns: ["no_null_in_list", "null_in_list", "value_in_list"], rows: [["true", null, "false"]] },
            walkthrough: [
              { lines: [1, 1], md: "No NULL in the list: 5 differs from every value, true." },
              { lines: [2, 2], md: "With a NULL: `5 <> NULL` is unknown, so the whole test is NULL, never true." },
              { lines: [3, 3], md: "A value that **is** in the list is still false: the NULL only spoils the \"not found\" case." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Four anti-joins, one NULL in the list",
            lang: "sql",
            setup: "CREATE TABLE employees (employee_id INTEGER PRIMARY KEY, last_name TEXT);\nCREATE TABLE orders (order_id INTEGER PRIMARY KEY, employee_id INTEGER);\nINSERT INTO employees VALUES (1, 'Davolio'), (2, 'Fuller'), (5, 'Buchanan');\nINSERT INTO orders VALUES (10, 1), (11, 2), (12, NULL);",
            code: "SELECT 'NOT IN' AS test, COUNT(*) AS employees_found\nFROM employees WHERE employee_id NOT IN (SELECT employee_id FROM orders)\nUNION ALL\nSELECT 'NOT IN, NULLs filtered', COUNT(*)\nFROM employees WHERE employee_id NOT IN (SELECT employee_id FROM orders WHERE employee_id IS NOT NULL)\nUNION ALL\nSELECT 'NOT EXISTS', COUNT(*)\nFROM employees e WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.employee_id = e.employee_id)\nUNION ALL\nSELECT 'LEFT JOIN ... IS NULL', COUNT(*)\nFROM employees e LEFT JOIN orders o ON o.employee_id = e.employee_id WHERE o.order_id IS NULL;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["test", "employees_found"],
              rows: [["NOT IN", "0"], ["NOT IN, NULLs filtered", "1"], ["NOT EXISTS", "1"], ["LEFT JOIN ... IS NULL", "1"]],
            },
            walkthrough: [
              { lines: [1, 2], md: "`NOT IN` over a list containing NULL: 0 employees, though Buchanan has no order." },
              { lines: [4, 5], md: "Filtering NULLs in the subquery repairs it: 1." },
              { lines: [7, 11], md: "`NOT EXISTS` and `LEFT JOIN ... IS NULL` are NULL-safe: 1 each." },
            ],
          },
        },
        {
          type: "callout",
          tone: "tip",
          title: "Rule of thumb",
          md: "Use `NOT EXISTS` for \"has no matching row\". Use `NOT IN` only with a literal list or a column declared `NOT NULL`; the `IS NOT NULL` repair works, but you must remember it every time.",
        },
      ],
    },
    {
      id: "which-to-choose",
      heading: "IN, EXISTS and joins: which to choose?",
      kicker: "6",
      covers: ["IN, EXISTS and joins: which to choose?"],
      blocks: [
        {
          type: "comparison",
          title: "Positive and negative cases",
          columns: [{ title: "Prefer" }, { title: "Why" }],
          rows: [
            {
              label: "has a match",
              cells: [
                "`IN`, `EXISTS` or join + `DISTINCT`: same rows",
                "PostgreSQL usually plans them identically; `EXISTS` is the most flexible (any conditions, several tables)",
              ],
              verdict: "good",
            },
            {
              label: "has no match",
              cells: ["`NOT EXISTS` or `LEFT JOIN ... IS NULL`", "NULL-safe; planned as an efficient anti-join"],
              verdict: "good",
            },
            { label: "has no match, nullable column", cells: ["not `NOT IN`", "one NULL empties the result"], verdict: "bad" },
          ],
        },
      ],
    },
    {
      id: "combining",
      heading: "Combining conditions",
      kicker: "7",
      layout: "wide",
      covers: ["Combining conditions"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Two questions about the same customer",
            desc: "EXISTS and NOT EXISTS are ordinary predicates. Customers who ordered in 1998 but not in 1996 combine an EXISTS with its own correlated subquery for 1998 and a NOT EXISTS with its own subquery for 1996, joined by AND.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "c", label: "customer c", shape: "db" },
              { id: "e", label: "EXISTS", sub: "order from 1998 on", tone: "result" },
              { id: "n", label: "NOT EXISTS", sub: "order in 1996", tone: "warning" },
              { id: "and", label: "AND", shape: "diamond" },
              { id: "r", label: "kept", sub: "new or won back", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "c", to: "e" },
              { from: "c", to: "n" },
              { from: "e", to: "and", label: "true" },
              { from: "n", to: "and", label: "true" },
              { from: "and", to: "r" },
            ],
            caption: "Example 6 writes this; 28 customers match (PGlite re-run on the course's Northwind copy; the lesson shows the first five).",
          },
        },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "8",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "\"NOT IN and NOT EXISTS are interchangeable\"",
            tone: "warning",
            blocks: [
              {
                type: "prose",
                md: "They agree only when the list has no NULLs. When NULLs are possible, `NOT IN` can silently return nothing. And the `EXISTS` select list need not match anything in the outer query: only the existence of a row matters.",
              },
            ],
          },
          right: {
            title: "Why it matters",
            tone: "result",
            blocks: [
              {
                type: "prose",
                md: "\"Who has not done X\" (inactive customers, unsold products, employees without a manager) is among the most common analysis questions, and the silent empty `NOT IN` is a classic bug. `EXISTS` is the readable, safe way to ask.",
              },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "-- semi-join: keep rows that have a match\nSELECT c.column\nFROM outer_table c\nWHERE EXISTS (SELECT 1 FROM inner_table i WHERE i.key = c.key AND i.other > value);\n\n-- anti-join: keep rows that have no match\nSELECT c.column\nFROM outer_table c\nWHERE NOT EXISTS (SELECT 1 FROM inner_table i WHERE i.key = c.key);\n\n-- equivalent spellings of the anti-join\nLEFT JOIN inner_table i ON i.key = c.key WHERE i.primary_key IS NULL\nWHERE c.key NOT IN (SELECT key FROM inner_table WHERE key IS NOT NULL)",
          caption: "As printed in the lesson.",
          annotations: [
            { line: 4, note: "semi-join: correlated + extra condition" },
            { line: 9, note: "anti-join" },
            { line: 12, note: "anti-join by outer join" },
            { line: 13, note: "`NOT IN`, made NULL-safe" },
          ],
        },
        {
          type: "comparison",
          title: "Forms and NULLs",
          columns: [{ title: "True when" }, { title: "NULL in the inner column" }],
          rows: [
            { label: "`EXISTS (subquery)`", cells: ["the subquery returns at least one row", "never matches, harmless"], verdict: "good" },
            { label: "`NOT EXISTS (subquery)`", cells: ["the subquery returns no row", "never matches, harmless"], verdict: "good" },
            { label: "`x IN (subquery)`", cells: ["`x` equals some value of the list", "NULL values are ignored"] },
            {
              label: "`x NOT IN (subquery)`",
              cells: ["`x` differs from every value of the list", "one NULL in the list makes the result empty"],
              verdict: "bad",
            },
            { label: "`LEFT JOIN ... WHERE i.pk IS NULL`", cells: ["no matching row on the right", "harmless"], verdict: "good" },
          ],
        },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: customers who ordered in 1998, a semi-join does not repeat",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Customers who ordered in 1998", "Example 2: A semi-join does not repeat rows"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT c.customer_id, c.company_name\nFROM customers c\nWHERE EXISTS (SELECT 1\n              FROM orders o\n              WHERE o.customer_id = c.customer_id\n                AND o.order_date >= '1998-01-01')\nORDER BY c.customer_id\nLIMIT 5;",
          caption: "Example 1",
          annotations: [
            { line: 3, note: "`SELECT 1`: only a placeholder" },
            { line: 5, note: "the correlation" },
            { line: 6, note: "narrows the orders considered" },
          ],
        },
        {
          type: "code",
          lang: "text",
          code: "customer_id | company_name\nANATR | Ana Trujillo Emparedados\nANTON | Antonio Moreno Taquería\nBERGS | Berglunds snabbköp\nBLAUS | Blauer See Delikatessen\nBOLID | Bólido Comidas preparadas",
          caption: "Output shown in the lesson (re-run in PGlite on the course's Northwind copy: same).",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT (SELECT COUNT(*)\n        FROM customers c\n        JOIN orders o ON o.customer_id = c.customer_id\n        WHERE o.order_date >= '1998-01-01') AS join_rows,\n       (SELECT COUNT(*)\n        FROM customers c\n        WHERE EXISTS (SELECT 1\n                      FROM orders o\n                      WHERE o.customer_id = c.customer_id\n                        AND o.order_date >= '1998-01-01')) AS customers_with_1998_order;",
          caption: "Example 2: the same question counted two ways.",
          annotations: [{ line: 3, note: "join: one row per pair" }, { line: 7, note: "semi-join: one row per customer" }],
        },
        {
          type: "code",
          lang: "text",
          code: "join_rows | customers_with_1998_order\n33 | 32",
          caption: "Output shown in the lesson (re-run: same). BONAP's two 1998 orders make the difference.",
        },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: NOT EXISTS, the NOT IN trap",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: NOT EXISTS, customers without orders", "Example 4: The NOT IN trap"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT c.customer_id, c.company_name\nFROM customers c\nWHERE NOT EXISTS (SELECT 1\n                  FROM orders o\n                  WHERE o.customer_id = c.customer_id)\nORDER BY c.customer_id;",
          caption: "Example 3: the anti-join.",
          annotations: [{ line: 3, note: "true when no order is found" }, { line: 5, note: "correlated on the key" }],
        },
        {
          type: "code",
          lang: "text",
          code: "customer_id | company_name\nFISSA | FISSA Fabrica Inter. Salchichas\nPARIS | Paris spécialités",
          caption: "Output shown in the lesson (re-run: same). `orders.customer_id` has no NULLs, so `NOT IN` would work here too.",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT employee_id, last_name\nFROM employees\nWHERE employee_id NOT IN (SELECT employee_id FROM orders)\nORDER BY employee_id;",
          caption: "Example 4: we expect Buchanan.",
          annotations: [{ line: 3, note: "the list includes order 10347's NULL" }],
        },
        {
          type: "code",
          lang: "text",
          code: "employee_id | last_name",
          caption: "Output shown in the lesson (re-run: same): only the header line, no rows, no error.",
        },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: NOT EXISTS gets it right, several conditions",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 5: NOT EXISTS gives the right answer", "Example 6: Several existence conditions together"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT e.employee_id, e.last_name\nFROM employees e\nWHERE NOT EXISTS (SELECT 1\n                  FROM orders o\n                  WHERE o.employee_id = e.employee_id)\nORDER BY e.employee_id;",
          caption: "Example 5: only the form of the test changed.",
          annotations: [{ line: 5, note: "a NULL never equals `e.employee_id`" }],
        },
        { type: "code", lang: "text", code: "employee_id | last_name\n5 | Buchanan", caption: "Output shown in the lesson (re-run: same)." },
        {
          type: "code",
          lang: "sql",
          code: "SELECT c.customer_id, c.company_name\nFROM customers c\nWHERE EXISTS (SELECT 1\n              FROM orders o\n              WHERE o.customer_id = c.customer_id\n                AND o.order_date >= '1998-01-01')\n  AND NOT EXISTS (SELECT 1\n                  FROM orders o\n                  WHERE o.customer_id = c.customer_id\n                    AND o.order_date >= '1996-01-01' AND o.order_date < '1997-01-01')\nORDER BY c.customer_id\nLIMIT 5;",
          caption: "Example 6: one `EXISTS`, one `NOT EXISTS`, joined with `AND`.",
          annotations: [{ line: 6, note: "ordered from 1998 on" }, { line: 7, note: "and nothing ..." }, { line: 10, note: "... in 1996" }],
        },
        {
          type: "code",
          lang: "text",
          code: "customer_id | company_name\nANATR | Ana Trujillo Emparedados\nBERGS | Berglunds snabbköp\nBOLID | Bólido Comidas preparadas\nCACTU | Cactus Comidas para llevar\nCOMMI | Comércio Mineiro",
          caption: "Output shown in the lesson (re-run: same). First five of 28 matches (PGlite).",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        {
          type: "comparison",
          title: "Where existence tests appear",
          columns: [{ title: "Form" }, { title: "Use" }],
          rows: [
            {
              label: "Inactive customers, unsold products",
              cells: ["`NOT EXISTS` (Example 3)", "lists for marketing and purchasing; correct with NULLs"],
            },
            { label: "Audit and data quality", cells: ["anti-join", "orders without a customer, lines without a product; no silent empty result"] },
            {
              label: "Customer history and cohorts",
              cells: ["`EXISTS` + `NOT EXISTS` (Example 6)", "bought this year not last year; A but never B; no row multiplication"],
            },
            { label: "Counting entities", cells: ["semi-join (Example 2)", "\"how many customers\" without double counting"] },
          ],
        },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "14",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Wrong",
            tone: "warning",
            blocks: [
              {
                type: "bullets",
                style: "cross",
                items: [
                  "`NOT IN (SELECT col FROM t)` where `col` can be NULL: empty result.",
                  "No correlation (`WHERE o.customer_id IS NOT NULL` only): `EXISTS` true for all rows or none.",
                  "Joining and counting rows when the question is about distinct entities.",
                  "Believing `SELECT 1` matters.",
                  "`NOT EXISTS` with a condition on the wrong columns: every outer row returned.",
                  "`LEFT JOIN ... WHERE i.some_nullable IS NULL` instead of the key (day 41).",
                ],
              },
            ],
          },
          right: {
            title: "Right",
            tone: "result",
            blocks: [
              {
                type: "bullets",
                style: "check",
                items: [
                  "`NOT EXISTS`, or `IS NOT NULL` in the subquery.",
                  "Correlate on the key: `o.customer_id = c.customer_id`.",
                  "A semi-join counts each entity once.",
                  "Any select list works.",
                  "Check the correlation columns.",
                  "Test the right table's key.",
                ],
              },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "`EXISTS` / `NOT EXISTS`", md: "at least one row / no rows; correlated on the key" },
            { term: "Trap", md: "`x NOT IN (..., NULL)` is never true" },
            { term: "Semi-join vs join", md: "semi-join: no duplicates; join: duplicates" },
            { term: "Safe anti-join", md: "`NOT EXISTS`" },
          ],
        },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 49 preview",
      kicker: "15",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "Query 1",
              md: "Employees who handled at least one order with freight above 150, with `EXISTS` (`employee_id`, `last_name`, by `employee_id`).",
            },
            { title: "Query 2", md: "Products never ordered, with `NOT EXISTS` (`product_id`, `product_name`)." },
            { title: "Query 3", md: "Example 4 again, then a `NOT IN` made safe by filtering NULLs in the subquery." },
            { title: "Check", md: "Query 2 returns products 9 and 17; the safe `NOT IN` returns Buchanan, the unsafe one no row." },
          ],
        },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "-- (1)\nSELECT e.employee_id, e.last_name\nFROM employees e\nWHERE EXISTS (SELECT 1 FROM orders o\n              WHERE o.employee_id = e.employee_id AND o.freight > 150)\nORDER BY e.employee_id;\n\n-- (2)\nSELECT p.product_id, p.product_name\nFROM products p\nWHERE NOT EXISTS (SELECT 1 FROM order_details od WHERE od.product_id = p.product_id)\nORDER BY p.product_id;\n\n-- (3) the safe NOT IN\nSELECT employee_id, last_name\nFROM employees\nWHERE employee_id NOT IN (SELECT employee_id FROM orders WHERE employee_id IS NOT NULL)\nORDER BY employee_id;",
            run: "none",
            output: {
              kind: "text",
              text: "query 1: 7 employees: 1 Davolio, 2 Fuller, 3 Leverling, 4 Peacock, 6 Suyama, 7 King, 9 Dodsworth\nquery 2: 9 Mishi Kobe Niku, 17 Alice Mutton\nquery 3: 5 Buchanan (the unsafe version: no row)",
            },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Summary of a PGlite run against the course's Northwind copy.",
            walkthrough: [
              { lines: [1, 6], md: "Correlate on the employee, plus the freight condition." },
              { lines: [8, 12], md: "Anti-join on `order_details`." },
              { lines: [14, 18], md: "`IS NOT NULL` removes order 10347's NULL from the list." },
            ],
          },
        },
        {
          type: "callout",
          tone: "tip",
          title: "Before Day 49 (window functions)",
          md: "Write \"orders per customer\" with `GROUP BY`, then think how to show each order next to its customer's total on the same row.",
        },
      ],
    },
  ],
  takeaways: [
    "`EXISTS (subquery)` is true if the subquery returns a row; `NOT EXISTS` if it returns none. The select list does not matter.",
    "A semi-join keeps rows with a match and never repeats them; an anti-join keeps rows without a match.",
    "`NOT IN` returns nothing at all if the list contains a NULL. Use `NOT EXISTS`.",
    "Three anti-join spellings: `NOT EXISTS`, `LEFT JOIN ... IS NULL`, `EXCEPT`/`NOT IN` on NOT NULL data.",
    "`EXISTS` conditions combine with `AND`/`OR` like any predicate.",
  ],
});
