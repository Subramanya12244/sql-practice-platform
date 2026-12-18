import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten quick-reference version of content/shortcuts/optimization.json (/shortcuts#sc-optimization). */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "shortcut:optimization",
  "sourceHash": "4ed8f70f7fa1",
  "title": "Optimization shortcuts, by hand",
  "summary": "Every Optimization shortcut grouped by task: reading query plans, helping the planner with indexes and index-friendly predicates, and writing cheaper queries, each with its exact syntax, the printed Northwind example and its real result.",
  "sections": [
    {
      "id": "tuning-loop",
      "heading": "Measure, change, measure again",
      "kicker": "0",
      "layout": "wide",
      "covers": [],
      "blocks": [
        {
          "type": "callout",
          "tone": "definition",
          "title": "Optimization in one line",
          "md": "Do not guess: read the plan, change **one** thing, and measure again. The 10 shortcuts below are grouped into reading plans, helping the planner and writing cheaper queries."
        },
        {
          "type": "callout",
          "tone": "tip",
          "title": "What kind of commands these are",
          "md": "All 10 shortcuts on this sheet are **SQL** (PostgreSQL syntax), run in a SQL client or the practice editor. None is a Git, terminal or editor command, and none depends on the operating system, so there are no Windows/macOS key differences to learn here. `EXPLAIN` output is plain text returned as rows, so it also appears in the result grid."
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Tuning steps, repeated until fast enough",
            "desc": "Take a slow query, read its plan with EXPLAIN, change one thing (an index, a rewrite or fresh statistics), then measure again and repeat from the plan until it is fast enough.",
            "provenance": "conceptual",
            "direction": "right",
            "nodes": [
              {
                "id": "slow",
                "label": "Slow query",
                "tone": "warning"
              },
              {
                "id": "plan",
                "label": "EXPLAIN (ANALYZE, BUFFERS)",
                "sub": "read the plan",
                "tone": "definition"
              },
              {
                "id": "fix",
                "label": "Change one thing",
                "sub": "index, rewrite, ANALYZE",
                "tone": "result"
              },
              {
                "id": "again",
                "label": "Measure again",
                "sub": "back to EXPLAIN until fast enough",
                "tone": "advanced",
                "shape": "pill"
              }
            ],
            "edges": [
              {
                "from": "slow",
                "to": "plan"
              },
              {
                "from": "plan",
                "to": "fix"
              },
              {
                "from": "fix",
                "to": "again"
              }
            ]
          }
        }
      ]
    },
    {
      "id": "read-the-plan",
      "heading": "Read the plan",
      "kicker": "1",
      "tone": "definition",
      "layout": "wide",
      "covers": [
        "See the plan",
        "Measure real execution",
        "Refresh statistics"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "EXPLAIN SELECT …",
          "caption": "**See the plan**: Shows the planner's chosen plan and estimated costs without running. Use it first: it costs nothing because the query is not executed. Notes: [query-optimization](/notes/query-optimization)."
        },
        {
          "type": "example",
          "example": {
            "title": "See the plan: printed example",
            "lang": "sql",
            "code": "EXPLAIN SELECT * FROM orders WHERE customer_id = 'ALFKI';",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Plan lines (e.g. Seq Scan or Index Scan). **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. Plan text, as run in PGlite at conversion (costs and node choice depend on table statistics and will differ on your database): Index Scan using idx_orders_customer on orders (cost=0.14..8.16 rows=1 width=926) | Index Cond: ((customer_id)::text = 'ALFKI'::text)"
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "EXPLAIN (ANALYZE, BUFFERS) SELECT …",
          "caption": "**Measure real execution**: Runs the query and reports actual rows and timing; wrap writes in a transaction. Use it to compare estimated rows with actual rows and to see real timing. It really runs the query, so wrap an INSERT, UPDATE or DELETE in `BEGIN; ... ROLLBACK;` first. Notes: [query-optimization](/notes/query-optimization)."
        },
        {
          "type": "example",
          "example": {
            "title": "Measure real execution: printed example",
            "lang": "sql",
            "code": "EXPLAIN (ANALYZE, BUFFERS) SELECT COUNT(*) FROM order_details WHERE quantity > 10;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Plan lines with actual time and rows. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. Plan text, as run in PGlite at conversion (costs and node choice depend on table statistics and will differ on your database): Aggregate (cost=28.13..28.14 rows=1 width=8) (actual time=0.595..0.600 rows=1.00 loops=1) | Buffers: shared hit=2 | -> Seq Scan on order_details (cost=0.00..27.00 rows=453 width=0) (actual time=0.103..0.368 rows=198.00 loops=1) | ..."
          }
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Reading the real plan: estimate vs actual",
            "desc": "In the PGlite run of the printed query, the planner estimated 453 rows for the sequential scan of order_details but 198 rows passed the quantity filter and 52 were removed. One aggregate row came out.",
            "provenance": "real",
            "direction": "right",
            "nodes": [
              {
                "id": "scan",
                "label": "Seq Scan order_details",
                "sub": "estimated 453 rows",
                "shape": "db",
                "tone": "warning"
              },
              {
                "id": "filter",
                "label": "Filter: quantity > 10",
                "sub": "198 kept, 52 removed",
                "tone": "definition"
              },
              {
                "id": "agg",
                "label": "Aggregate",
                "sub": "COUNT(*): 1 row",
                "tone": "result",
                "shape": "pill"
              }
            ],
            "edges": [
              {
                "from": "scan",
                "to": "filter"
              },
              {
                "from": "filter",
                "to": "agg",
                "label": "198 rows"
              }
            ],
            "caption": "From the printed query run in PGlite on the Northwind seed. Numbers differ on another database."
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "ANALYZE table",
          "caption": "**Refresh statistics**: Updates planner statistics after big data changes. Run it after a large load or delete so the planner's row estimates are fresh. Here `n_live_tup` reports 100 orders. Notes: [query-optimization](/notes/query-optimization)."
        },
        {
          "type": "example",
          "example": {
            "title": "Refresh statistics: printed example",
            "lang": "sql",
            "code": "ANALYZE orders; SELECT relname, n_live_tup FROM pg_stat_user_tables WHERE relname = 'orders';",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Row with live tuple count for orders. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 1 row (relname, n_live_tup). First: (orders, 100)"
          }
        },
        {
          "type": "comparison",
          "title": "EXPLAIN variants",
          "rowHeader": "Command",
          "columns": [
            {
              "title": "Runs the query?"
            },
            {
              "title": "Shows"
            }
          ],
          "rows": [
            {
              "label": "EXPLAIN SELECT ...",
              "cells": [
                "no",
                "chosen plan and estimated costs"
              ]
            },
            {
              "label": "EXPLAIN (ANALYZE, BUFFERS) SELECT ...",
              "cells": [
                "yes",
                "actual rows, timing and buffer use"
              ]
            }
          ],
          "note": "ANALYZE inside EXPLAIN means 'execute it'. The separate `ANALYZE table` command only refreshes statistics."
        }
      ]
    },
    {
      "id": "help-planner",
      "heading": "Help the planner",
      "kicker": "2",
      "tone": "result",
      "layout": "wide",
      "covers": [
        "Index a filter column",
        "Multi-column index",
        "Keep predicates index-friendly"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "CREATE INDEX name ON t (col)",
          "caption": "**Index a filter column**: Speeds up selective WHERE, JOIN and ORDER BY on col; costs space and write time. Index columns that selective WHERE, JOIN or ORDER BY clauses use often. Each index costs disk space and slows writes, and the printed example only lists the index (the source marks it rolled back). Notes: [indexes](/notes/indexes)."
        },
        {
          "type": "example",
          "example": {
            "title": "Index a filter column: printed example",
            "lang": "sql",
            "code": "CREATE INDEX tmp_orders_customer ON orders (customer_id); SELECT indexname FROM pg_indexes WHERE tablename = 'orders';",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Index list for orders including tmp_orders_customer (rolled back). **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 4 rows (indexname). First: (orders_pkey) (idx_orders_customer) (idx_orders_employee) ..."
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "CREATE INDEX ON t (a, b)",
          "caption": "**Multi-column index**: Usable for filters on a, or a and b; leading column matters. Index the columns you filter together, with the most-used filter column first. On a tiny table the planner may still choose a sequential scan; the real plan in PGlite did. Notes: [indexes](/notes/indexes)."
        },
        {
          "type": "example",
          "example": {
            "title": "Multi-column index: printed example",
            "lang": "sql",
            "code": "CREATE INDEX tmp_od_prod_qty ON order_details (product_id, quantity); EXPLAIN SELECT * FROM order_details WHERE product_id = 11 AND quantity > 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Plan for the query (may still choose a seq scan on tiny tables). **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. Plan text, as run in PGlite at conversion (costs and node choice depend on table statistics and will differ on your database): Seq Scan on order_details (cost=0.00..5.75 rows=1 width=32) | Filter: ((quantity > 5) AND (product_id = 11))"
          }
        },
        {
          "type": "comparison",
          "title": "A composite index on (a, b)",
          "rowHeader": "Filter on",
          "columns": [
            {
              "title": "How well the index helps"
            }
          ],
          "rows": [
            {
              "label": "a only",
              "cells": [
                "good: the leading column"
              ],
              "verdict": "good"
            },
            {
              "label": "a and b",
              "cells": [
                "best: both columns narrow the search"
              ],
              "verdict": "good"
            },
            {
              "label": "b only",
              "cells": [
                "weak: no leading column to start from"
              ],
              "verdict": "bad"
            }
          ],
          "note": "PostgreSQL can use any subset of the columns, but the index is most efficient when the leading (leftmost) column is constrained."
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "WHERE d >= x AND d < y  (not WHERE f(d) = …)",
          "caption": "**Keep predicates index-friendly**: Functions on the column block plain indexes; rewrite as a range or use an expression index. Compare the bare column with a range or constant; never wrap it in a function. If you must filter on a function, create an expression index on that function instead. Notes: [indexes](/notes/indexes), [query-optimization](/notes/query-optimization)."
        },
        {
          "type": "example",
          "example": {
            "title": "Keep predicates index-friendly: printed example",
            "lang": "sql",
            "code": "SELECT COUNT(*) FROM orders WHERE order_date >= (SELECT MIN(order_date) FROM orders) AND order_date < (SELECT MIN(order_date) FROM orders) + interval '1 year';",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** One row: orders in the first year of data. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 1 row (count). First: (34)"
          }
        },
        {
          "type": "compare",
          "left": {
            "title": "Not index-friendly",
            "tone": "warning",
            "blocks": [
              {
                "type": "code",
                "lang": "sql",
                "code": "WHERE f(d) = ..."
              }
            ]
          },
          "right": {
            "title": "Sargable range",
            "tone": "result",
            "blocks": [
              {
                "type": "code",
                "lang": "sql",
                "code": "WHERE d >= x AND d < y"
              }
            ]
          },
          "verdict": "Both ask the same question. Only the second leaves the column bare, so a plain index on it can be used."
        },
        {
          "type": "example",
          "example": {
            "title": "Function on the column versus a range: same answer",
            "lang": "sql",
            "setup": "CREATE TABLE orders (id int, order_date date);\nINSERT INTO orders SELECT g, DATE '2024-01-01' + g FROM generate_series(0, 799) AS g;",
            "code": "SELECT 'function on column' AS form, COUNT(*) AS n\nFROM orders\nWHERE EXTRACT(year FROM order_date) = 2024\nUNION ALL\nSELECT 'range', COUNT(*)\nFROM orders\nWHERE order_date >= DATE '2024-01-01' AND order_date < DATE '2025-01-01';",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "form",
                "n"
              ],
              "rows": [
                [
                  "function on column",
                  "366"
                ],
                [
                  "range",
                  "366"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  3
                ],
                "md": "`EXTRACT(year FROM order_date)` wraps the column in a function: a plain index on `order_date` cannot be used to find the rows."
              },
              {
                "lines": [
                  5,
                  7
                ],
                "md": "The half-open range `>= start AND < end` asks the same question about the bare column, so an index can seek straight to it. Both count 366 rows (2024 is a leap year)."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "cheaper-queries",
      "heading": "Write cheaper queries",
      "kicker": "3",
      "tone": "advanced",
      "layout": "wide",
      "covers": [
        "EXISTS instead of COUNT",
        "Select only needed columns",
        "Aggregate before joining",
        "Paginate by key"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "WHERE EXISTS (…) not WHERE (SELECT COUNT(*) …) > 0",
          "caption": "**EXISTS instead of COUNT**: EXISTS stops at the first match. Use it for yes/no questions such as 'has at least one high-freight order'. Notes: [exists-not-exists](/notes/exists-not-exists), [query-optimization](/notes/query-optimization)."
        },
        {
          "type": "example",
          "example": {
            "title": "EXISTS instead of COUNT: printed example",
            "lang": "sql",
            "code": "SELECT c.customer_id FROM customers c WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id AND o.freight > 100) LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Customers with at least one high-freight order. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (customer_id). First: (ALFKI) (ANATR) (BERGS) ... (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        },
        {
          "type": "example",
          "example": {
            "title": "EXISTS answers yes/no, COUNT counts everything",
            "lang": "sql",
            "setup": "CREATE TABLE customers (id int);\nCREATE TABLE orders (customer_id int, freight int);\nINSERT INTO customers VALUES (1), (2), (3);\nINSERT INTO orders VALUES (1, 150), (1, 200), (2, 10);",
            "code": "SELECT c.id,\n       EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id AND o.freight > 100) AS has_heavy,\n       (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id AND o.freight > 100) AS heavy_count\nFROM customers c\nORDER BY c.id;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "id",
                "has_heavy",
                "heavy_count"
              ],
              "rows": [
                [
                  "1",
                  "true",
                  "2"
                ],
                [
                  "2",
                  "false",
                  "0"
                ],
                [
                  "3",
                  "false",
                  "0"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  2
                ],
                "md": "`EXISTS` only needs a yes or no, so it can stop at the first match (customer 1 has two, but one is enough)."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "`COUNT(*)` has to look at every matching row just to compare the total with 0."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "SELECT a, b instead of SELECT *",
          "caption": "**Select only needed columns**: Less I/O, enables index-only scans. Name the columns you need; avoid `SELECT *` in application queries. Fewer columns means less data read, and an index that holds them all can answer the query without touching the table. Notes: [select](/notes/select), [query-optimization](/notes/query-optimization)."
        },
        {
          "type": "example",
          "example": {
            "title": "Select only needed columns: printed example",
            "lang": "sql",
            "code": "SELECT order_id, order_date FROM orders ORDER BY order_date DESC LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** 5 latest orders, two columns. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (order_id, order_date). First: (10331, 1998-12-28) (10271, 1998-12-24) (10295, 1998-12-20) ..."
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "JOIN (SELECT k, SUM(x) … GROUP BY k) t",
          "caption": "**Aggregate before joining**: Shrinks rows before an expensive join and avoids fan-out. Collapse the many side to one row per key before you join it. The same pattern avoids inflated totals from one-to-many joins. Notes: [join-cardinality](/notes/join-cardinality), [query-optimization](/notes/query-optimization)."
        },
        {
          "type": "example",
          "example": {
            "title": "Aggregate before joining: printed example",
            "lang": "sql",
            "code": "SELECT c.company_name, t.orders FROM customers c JOIN (SELECT customer_id, COUNT(*) AS orders FROM orders GROUP BY customer_id) t USING (customer_id) ORDER BY t.orders DESC LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Top 5 customers by order count. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (company_name, orders). First: (Bon app', 3) (Around the Horn, 2) (Antonio Moreno Taquería, 2) ..."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "Aggregate before joining avoids fan-out",
            "lang": "sql",
            "setup": "CREATE TABLE customers (id int, name text, credit int);\nCREATE TABLE orders (customer_id int, amount int);\nINSERT INTO customers VALUES (1, 'Ann', 100), (2, 'Bob', 50);\nINSERT INTO orders VALUES (1, 10), (1, 20), (2, 5);",
            "code": "SELECT 'join first' AS method, SUM(c.credit) AS total_credit\nFROM customers c\nJOIN orders o ON o.customer_id = c.id\nUNION ALL\nSELECT 'aggregate first', SUM(c.credit)\nFROM customers c\nJOIN (SELECT customer_id, COUNT(*) AS n FROM orders GROUP BY customer_id) t ON t.customer_id = c.id;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "method",
                "total_credit"
              ],
              "rows": [
                [
                  "join first",
                  "250"
                ],
                [
                  "aggregate first",
                  "150"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  3
                ],
                "md": "Ann has 2 orders, so her row is repeated: 100 + 100 + 50 = 250. The credit total is inflated."
              },
              {
                "lines": [
                  5,
                  7
                ],
                "md": "Collapsing orders to one row per customer first keeps the join one-to-one: 100 + 50 = 150, and the join touches fewer rows."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "WHERE id > :last_id ORDER BY id LIMIT n",
          "caption": "**Paginate by key**: Avoids scanning skipped rows that OFFSET still reads. Pass the last key you returned as the next `:last_id` parameter. In this seed order ids start at 10248, so the printed `> 50` matches every order; use the last id of the previous page. Notes: [limit-offset](/notes/limit-offset), [indexes](/notes/indexes)."
        },
        {
          "type": "example",
          "example": {
            "title": "Paginate by key: printed example",
            "lang": "sql",
            "code": "SELECT order_id, order_date FROM orders WHERE order_id > 50 ORDER BY order_id LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** 5 orders after id 50. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (order_id, order_date). First: (10248, 1996-01-01) (10249, 1997-02-02) (10250, 1998-03-03) ..."
          }
        },
        {
          "type": "comparison",
          "title": "OFFSET versus keyset pagination",
          "rowHeader": "",
          "columns": [
            {
              "title": "OFFSET n LIMIT k",
              "tone": "warning"
            },
            {
              "title": "WHERE id > :last ORDER BY id LIMIT k",
              "tone": "result"
            }
          ],
          "rows": [
            {
              "label": "Skipped rows",
              "cells": [
                "still read, then discarded",
                "never read: the index starts after the last key"
              ]
            },
            {
              "label": "Cost of a late page",
              "cells": [
                "grows with the offset",
                "about the same as page 1"
              ]
            },
            {
              "label": "Needs",
              "cells": [
                "any ORDER BY",
                "a unique, ordered key to continue from"
              ]
            }
          ]
        },
        {
          "type": "example",
          "example": {
            "title": "OFFSET and keyset return the same page",
            "lang": "sql",
            "setup": "CREATE TABLE t (id int PRIMARY KEY);\nINSERT INTO t SELECT generate_series(1, 20);",
            "code": "SELECT 'offset 10' AS method, STRING_AGG(id::text, ', ' ORDER BY id) AS page\nFROM (SELECT id FROM t ORDER BY id OFFSET 10 LIMIT 5) p\nUNION ALL\nSELECT 'id > 10', STRING_AGG(id::text, ', ' ORDER BY id)\nFROM (SELECT id FROM t WHERE id > 10 ORDER BY id LIMIT 5) p;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "method",
                "page"
              ],
              "rows": [
                [
                  "offset 10",
                  "11, 12, 13, 14, 15"
                ],
                [
                  "id > 10",
                  "11, 12, 13, 14, 15"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  2
                ],
                "md": "`OFFSET 10` still reads and discards the first 10 rows before returning page 3."
              },
              {
                "lines": [
                  4,
                  5
                ],
                "md": "`WHERE id > 10` (the last id of the previous page) lets an index start at row 11: same rows, no skipped rows read."
              }
            ]
          }
        }
      ]
    }
  ],
  "takeaways": [
    "`EXPLAIN` shows the plan without running; `EXPLAIN (ANALYZE, BUFFERS)` runs the query, so wrap writes in a transaction.",
    "Compare estimated rows with actual rows; `ANALYZE table` refreshes the statistics.",
    "`CREATE INDEX` speeds selective filters, joins and sorts but costs space and write time; put the leading filter column first.",
    "Keep predicates sargable: `d >= x AND d < y`, not `f(d) = ...`.",
    "`EXISTS` stops at the first match; select only the columns you need.",
    "Aggregate before joining one-to-many tables, and page by key instead of OFFSET."
  ],
  "author": "B",
  "status": "published",
  "review": {
    "content": "passed",
    "visual": "passed",
    "reviewer": "HC",
    "notes": [
      "Content: passed. Printed examples re-run on Northwind match (Index Scan on idx_orders_customer; Seq Scan with 453 estimated vs 198 actual and 52 removed; n_live_tup 100; 4 indexes; composite plan is a Seq Scan; count 34; Bon app' 3). The 366-row leap-year and fan-out (250 vs 150) examples are correct. Observations only: the 'Aggregate before joining' list ties at 2, so its order can differ. In the composite-index comparison, 'b only: weak' is fair, but PostgreSQL 18 can skip-scan when the leading column has few distinct values.",
      "Visual: passed. e2e/dual-qa-c.spec.ts (C_KIND=shortcut) on preview dist-site-c at 390 and 1280 px, light and dark: no overflow, clipping, SVG overlap, contrast or console errors. PDF (src/test/dualQaPdfC.test.ts): 9 pages, every heading present, nothing outside the page, no overlaps, no blank pages."
    ]
  }
});
