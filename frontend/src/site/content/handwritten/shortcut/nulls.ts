import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten quick-reference version of content/shortcuts/nulls.json (/shortcuts#sc-nulls). */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "shortcut:nulls",
  "sourceHash": "c0b510a6d628",
  "title": "NULLs shortcuts, by hand",
  "summary": "Every NULLs shortcut grouped by task: testing and comparing safely, replacing values or creating NULLs, and counting, sorting and aggregating around NULLs, each with its exact syntax, the printed Northwind example and its real result.",
  "sections": [
    {
      "id": "what-null-means",
      "heading": "NULL means unknown",
      "kicker": "0",
      "layout": "wide",
      "covers": [],
      "blocks": [
        {
          "type": "callout",
          "tone": "definition",
          "title": "NULL in one line",
          "md": "NULL is not a value, it is **unknown**. Any comparison with it gives NULL, and `WHERE` keeps a row only when the condition is **true**. The 8 shortcuts below are grouped by what you do about that."
        },
        {
          "type": "callout",
          "tone": "tip",
          "title": "What kind of commands these are",
          "md": "All 8 shortcuts on this sheet are **SQL** (PostgreSQL syntax), run in a SQL client or the practice editor. None is a Git, terminal or editor command, and none depends on the operating system, so there are no Windows/macOS key differences to learn here."
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "WHERE keeps only TRUE",
            "desc": "A WHERE condition evaluates to true, false or NULL. Only true keeps the row; false and NULL both drop it.",
            "provenance": "conceptual",
            "direction": "right",
            "nodes": [
              {
                "id": "cond",
                "label": "WHERE condition",
                "sub": "3 possible answers",
                "shape": "diamond",
                "tone": "definition"
              },
              {
                "id": "t",
                "label": "TRUE",
                "sub": "row kept",
                "tone": "result"
              },
              {
                "id": "f",
                "label": "FALSE",
                "sub": "row dropped"
              },
              {
                "id": "n",
                "label": "NULL (unknown)",
                "sub": "row dropped too",
                "tone": "warning"
              }
            ],
            "edges": [
              {
                "from": "cond",
                "to": "t"
              },
              {
                "from": "cond",
                "to": "f"
              },
              {
                "from": "cond",
                "to": "n",
                "style": "dashed"
              }
            ]
          }
        },
        {
          "type": "example",
          "example": {
            "title": "Comparisons with NULL, run side by side",
            "lang": "sql",
            "code": "SELECT NULL = NULL AS eq,\n       NULL IS NULL AS is_null,\n       1 IS DISTINCT FROM NULL AS one_vs_null,\n       NULL IS DISTINCT FROM NULL AS null_vs_null,\n       1 IN (2, NULL) AS in_list,\n       1 NOT IN (2, NULL) AS not_in_list;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "eq",
                "is_null",
                "one_vs_null",
                "null_vs_null",
                "in_list",
                "not_in_list"
              ],
              "rows": [
                [
                  null,
                  "true",
                  "true",
                  "false",
                  null,
                  null
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  1
                ],
                "md": "`NULL = NULL` is NULL (unknown), not true: the output cell is empty."
              },
              {
                "lines": [
                  2,
                  2
                ],
                "md": "`IS NULL` is the only test that answers true or false."
              },
              {
                "lines": [
                  3,
                  4
                ],
                "md": "`IS DISTINCT FROM` treats NULL as a value: 1 vs NULL differs, NULL vs NULL does not."
              },
              {
                "lines": [
                  5,
                  6
                ],
                "md": "Against a list that holds a NULL, `IN` can never say false and `NOT IN` can never say true."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "test-compare",
      "heading": "Test and compare safely",
      "kicker": "1",
      "tone": "warning",
      "layout": "wide",
      "covers": [
        "Test for NULL",
        "NULL-safe comparison",
        "NOT IN with NULLs"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "col IS NULL / IS NOT NULL",
          "caption": "**Test for NULL**: Comparisons with NULL return NULL, never true. Use it for every NULL check: `= NULL` never matches. `IS NOT NULL` is the opposite test. Notes: [null-handling](/notes/null-handling)."
        },
        {
          "type": "example",
          "example": {
            "title": "Test for NULL: printed example",
            "lang": "sql",
            "code": "SELECT COUNT(*) FROM orders WHERE employee_id IS NULL;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** 1 (the order with no employee). **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 1 row (count). First: (1)"
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "a IS DISTINCT FROM b",
          "caption": "**NULL-safe comparison**: Treats two NULLs as equal and NULL vs value as different. Use it when two values may be NULL and you want NULL treated as an ordinary value. The printed query keeps the one order with no employee, which `employee_id <> 1` would silently drop. Notes: [null-handling](/notes/null-handling), [comparison-operators](/notes/comparison-operators)."
        },
        {
          "type": "example",
          "example": {
            "title": "NULL-safe comparison: printed example",
            "lang": "sql",
            "code": "SELECT order_id, employee_id FROM orders WHERE employee_id IS DISTINCT FROM 1 LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Orders not by employee 1, including the NULL one. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (order_id, employee_id). First: (10249, 2) (10250, 3) (10251, 4) ... (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "x NOT IN (SELECT col …)",
          "caption": "**NOT IN with NULLs**: One NULL in the list makes NOT IN return no rows; use NOT EXISTS. Avoid `NOT IN (subquery)` when the subquery column can be NULL; use `NOT EXISTS`. Notes: [in-not-in](/notes/in-not-in), [null-handling](/notes/null-handling)."
        },
        {
          "type": "example",
          "example": {
            "title": "NOT IN with NULLs: printed example",
            "lang": "sql",
            "code": "SELECT COUNT(*) AS rows_returned FROM employees WHERE employee_id NOT IN (SELECT employee_id FROM orders);",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** 0, because orders.employee_id contains a NULL. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 1 row (rows_returned). First: (0)"
          }
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Why NOT IN returns nothing",
            "desc": "If the list holds a NULL, comparing a value with it is unknown, so NOT IN can never be true for any row.",
            "provenance": "conceptual",
            "direction": "right",
            "nodes": [
              {
                "id": "list",
                "label": "list has a NULL",
                "sub": "orders.employee_id",
                "shape": "db"
              },
              {
                "id": "cmp",
                "label": "x <> NULL",
                "sub": "is unknown",
                "tone": "warning"
              },
              {
                "id": "none",
                "label": "no row is TRUE",
                "sub": "0 rows returned",
                "tone": "warning"
              },
              {
                "id": "fix",
                "label": "NOT EXISTS",
                "sub": "NULL never matches",
                "tone": "result",
                "shape": "pill"
              }
            ],
            "edges": [
              {
                "from": "list",
                "to": "cmp"
              },
              {
                "from": "cmp",
                "to": "none"
              },
              {
                "from": "none",
                "to": "fix",
                "label": "fix",
                "style": "dashed"
              }
            ]
          }
        },
        {
          "type": "example",
          "example": {
            "title": "NOT IN versus NOT EXISTS with one NULL",
            "lang": "sql",
            "setup": "CREATE TABLE employees (id int);\nCREATE TABLE orders (employee_id int);\nINSERT INTO employees VALUES (1), (2), (3);\nINSERT INTO orders VALUES (1), (NULL);",
            "code": "SELECT 'not_in' AS method, COUNT(*) AS rows_returned\nFROM employees\nWHERE id NOT IN (SELECT employee_id FROM orders)\nUNION ALL\nSELECT 'not_exists', COUNT(*)\nFROM employees e\nWHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.employee_id = e.id);",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "method",
                "rows_returned"
              ],
              "rows": [
                [
                  "not_in",
                  "0"
                ],
                [
                  "not_exists",
                  "2"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  3
                ],
                "md": "The subquery list is (1, NULL), so for employees 2 and 3 the test `id <> NULL` is unknown: no row passes."
              },
              {
                "lines": [
                  5,
                  7
                ],
                "md": "`NOT EXISTS` compares with `=` inside the subquery, so NULL simply never matches: employees 2 and 3 are returned."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "replace-create",
      "heading": "Replace values or create NULLs",
      "kicker": "2",
      "tone": "result",
      "layout": "wide",
      "covers": [
        "Default for NULL",
        "Turn a value into NULL"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "COALESCE(a, b, …)",
          "caption": "**Default for NULL**: Returns the first non-NULL argument. Use it to show a default instead of NULL. The printed query casts the date with `::text` so it can sit beside the text default. Notes: [null-handling](/notes/null-handling)."
        },
        {
          "type": "example",
          "example": {
            "title": "Default for NULL: printed example",
            "lang": "sql",
            "code": "SELECT order_id, COALESCE(shipped_date::text, 'not shipped') AS shipped FROM orders ORDER BY shipped_date NULLS FIRST LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Unshipped orders show 'not shipped'. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (order_id, shipped). First: (10276, not shipped) (10255, not shipped) (10248, not shipped) ..."
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "NULLIF(a, b)",
          "caption": "**Turn a value into NULL**: NULL when a = b; classic guard against division by zero. Divide by `NULLIF(x, 0)` so a zero gives NULL instead of an error. The first five products printed all have units_on_order = 0, so every ratio shown is NULL. Notes: [null-handling](/notes/null-handling)."
        },
        {
          "type": "example",
          "example": {
            "title": "Turn a value into NULL: printed example",
            "lang": "sql",
            "code": "SELECT product_name, ROUND(unit_price / NULLIF(units_on_order, 0), 2) AS ratio FROM products LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Ratio is NULL because units_on_order is 0. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (product_name, ratio). First: (Chai, NULL) (Chang, NULL) (Aniseed Syrup, NULL) ... (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        },
        {
          "type": "comparison",
          "title": "COALESCE and NULLIF are opposites",
          "rowHeader": "Function",
          "columns": [
            {
              "title": "Does",
              "tone": "definition"
            },
            {
              "title": "Typical use",
              "tone": "result"
            }
          ],
          "rows": [
            {
              "label": "COALESCE(a, b, ...)",
              "cells": [
                "NULL in, value out: first non-NULL argument",
                "default for a missing value"
              ]
            },
            {
              "label": "NULLIF(a, b)",
              "cells": [
                "value in, NULL out: NULL when a = b",
                "guard against division by zero"
              ]
            }
          ]
        },
        {
          "type": "example",
          "example": {
            "title": "COALESCE and NULLIF in one row",
            "lang": "sql",
            "code": "SELECT COALESCE(NULL, NULL, 'third') AS first_non_null,\n       10 / NULLIF(0, 0) AS safe_div,\n       NULLIF('a', 'b') AS differ,\n       NULLIF('a', 'a') AS same;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "first_non_null",
                "safe_div",
                "differ",
                "same"
              ],
              "rows": [
                [
                  "third",
                  null,
                  "a",
                  null
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  1
                ],
                "md": "`COALESCE` returns the first argument that is not NULL: `'third'`."
              },
              {
                "lines": [
                  2,
                  2
                ],
                "md": "`NULLIF(0, 0)` is NULL, so the division returns NULL instead of raising a division-by-zero error."
              },
              {
                "lines": [
                  3,
                  4
                ],
                "md": "`NULLIF(a, b)` returns `a` when they differ and NULL when they are equal."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "count-sort-aggregate",
      "heading": "Count, sort and aggregate around NULLs",
      "kicker": "3",
      "tone": "definition",
      "layout": "wide",
      "covers": [
        "COUNT(col) skips NULLs",
        "Sort NULLs",
        "Aggregates ignore NULLs"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "COUNT(*) vs COUNT(col)",
          "caption": "**COUNT(col) skips NULLs**: COUNT(*) counts rows; COUNT(col) counts non-NULL values. Pick `COUNT(*)` for rows and `COUNT(col)` for filled values; the difference is the number of NULLs. Notes: [count](/notes/count), [null-handling](/notes/null-handling)."
        },
        {
          "type": "example",
          "example": {
            "title": "COUNT(col) skips NULLs: printed example",
            "lang": "sql",
            "code": "SELECT COUNT(*) AS orders, COUNT(shipped_date) AS shipped, COUNT(employee_id) AS with_employee FROM orders;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Different counts where NULLs exist. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 1 row (orders, shipped, with_employee). First: (100, 85, 99)"
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "ORDER BY col DESC NULLS LAST",
          "caption": "**Sort NULLs**: PostgreSQL sorts NULLs as largest: last in ASC, first in DESC. Add `NULLS LAST` (or `NULLS FIRST`) whenever NULL position matters in a report. NULL sorts as the largest value, so DESC puts it first by default. Notes: [null-handling](/notes/null-handling), [order-by](/notes/order-by)."
        },
        {
          "type": "example",
          "example": {
            "title": "Sort NULLs: printed example",
            "lang": "sql",
            "code": "SELECT order_id, shipped_date FROM orders ORDER BY shipped_date DESC NULLS LAST LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Latest shipped orders, NULLs at the end. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (order_id, shipped_date). First: (10307, 1999-01-04) (10331, 1998-12-28) (10271, 1998-12-27) ..."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "Where NULLs sort",
            "lang": "sql",
            "setup": "CREATE TABLE t (x int);\nINSERT INTO t VALUES (2), (NULL), (1);",
            "code": "SELECT 'asc' AS how, STRING_AGG(COALESCE(x::text, 'NULL'), ', ' ORDER BY x) AS order_seen FROM t\nUNION ALL\nSELECT 'desc', STRING_AGG(COALESCE(x::text, 'NULL'), ', ' ORDER BY x DESC) FROM t\nUNION ALL\nSELECT 'desc nulls last', STRING_AGG(COALESCE(x::text, 'NULL'), ', ' ORDER BY x DESC NULLS LAST) FROM t;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "how",
                "order_seen"
              ],
              "rows": [
                [
                  "asc",
                  "1, 2, NULL"
                ],
                [
                  "desc",
                  "NULL, 2, 1"
                ],
                [
                  "desc nulls last",
                  "2, 1, NULL"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  1
                ],
                "md": "PostgreSQL treats NULL as the largest value: last in ASC."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "...so it comes first in DESC."
              },
              {
                "lines": [
                  5,
                  5
                ],
                "md": "`NULLS LAST` overrides the default and pushes NULL to the end."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "SUM/AVG/MIN/MAX skip NULLs",
          "caption": "**Aggregates ignore NULLs**: AVG divides by the count of non-NULL values; SUM of no rows is NULL. Wrap a possibly-empty SUM in `COALESCE(..., 0)` when you need a number. The printed query uses an impossible filter (`freight < 0`) on purpose to show the empty case. Notes: [null-handling](/notes/null-handling), [sum](/notes/sum)."
        },
        {
          "type": "example",
          "example": {
            "title": "Aggregates ignore NULLs: printed example",
            "lang": "sql",
            "code": "SELECT SUM(freight) FILTER (WHERE freight < 0) AS sum_none, COALESCE(SUM(freight) FILTER (WHERE freight < 0), 0) AS sum_zero FROM orders;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** NULL and 0. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 1 row (sum_none, sum_zero). First: (NULL, 0)"
          }
        },
        {
          "type": "comparison",
          "title": "How each aggregate treats NULLs",
          "rowHeader": "Aggregate",
          "columns": [
            {
              "title": "NULL values"
            },
            {
              "title": "No rows at all"
            }
          ],
          "rows": [
            {
              "label": "COUNT(*)",
              "cells": [
                "counted as a row",
                "0"
              ]
            },
            {
              "label": "COUNT(col)",
              "cells": [
                "skipped",
                "0"
              ]
            },
            {
              "label": "SUM / MIN / MAX",
              "cells": [
                "skipped",
                "NULL"
              ]
            },
            {
              "label": "AVG",
              "cells": [
                "skipped: divides by the non-NULL count",
                "NULL"
              ]
            }
          ],
          "note": "Run below with 10, 20 and one NULL: COUNT(*) 3, COUNT(x) 2, SUM 30, AVG 15.00."
        },
        {
          "type": "example",
          "example": {
            "title": "Aggregates around one NULL",
            "lang": "sql",
            "code": "SELECT COUNT(*) AS count_star,\n       COUNT(x) AS count_x,\n       SUM(x) AS sum_x,\n       ROUND(AVG(x), 2) AS avg_x,\n       SUM(x) FILTER (WHERE x > 100) AS sum_none,\n       COALESCE(SUM(x) FILTER (WHERE x > 100), 0) AS sum_zero\nFROM (VALUES (10), (20), (NULL)) AS t(x);",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "count_star",
                "count_x",
                "sum_x",
                "avg_x",
                "sum_none",
                "sum_zero"
              ],
              "rows": [
                [
                  "3",
                  "2",
                  "30",
                  "15.00",
                  null,
                  "0"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  2
                ],
                "md": "`COUNT(*)` counts the NULL row (3); `COUNT(x)` skips it (2)."
              },
              {
                "lines": [
                  3,
                  4
                ],
                "md": "`SUM` and `AVG` ignore the NULL: AVG is 30 / 2 = 15, not 30 / 3."
              },
              {
                "lines": [
                  5,
                  6
                ],
                "md": "No row passes the filter, so SUM is NULL; `COALESCE(..., 0)` turns it into 0."
              }
            ]
          }
        }
      ]
    }
  ],
  "takeaways": [
    "`= NULL` is never true; test with `IS NULL` / `IS NOT NULL`.",
    "`a IS DISTINCT FROM b` treats two NULLs as equal and NULL vs a value as different.",
    "One NULL in the list makes `NOT IN` return no rows; use `NOT EXISTS`.",
    "`COALESCE(a, b, ...)` gives the first non-NULL; `NULLIF(a, b)` gives NULL when they are equal.",
    "`COUNT(*)` counts rows, `COUNT(col)` skips NULLs; SUM, AVG, MIN and MAX skip them too.",
    "PostgreSQL sorts NULL as the largest value; `NULLS LAST` / `NULLS FIRST` overrides it."
  ],
  "author": "B",
  "status": "published",
  "review": {
    "content": "passed",
    "visual": "passed",
    "reviewer": "HC",
    "notes": [
      "Content: passed. Every printed example re-run on the Northwind seed in PGlite matches the stated results (1; not-shipped 10276/10255/10248; NULL ratios; 100/85/99; 10307 1999-01-04; 0; NULL/0), and the pglite examples are green in the gate. Observation only: the COALESCE example's first rows tie on NULL, so their order can differ.",
      "Visual: passed. e2e/dual-qa-c.spec.ts (C_KIND=shortcut) on preview dist-site-c at 390 and 1280 px, light and dark: no overflow, clipping, SVG overlap, contrast or console errors. PDF (src/test/dualQaPdfC.test.ts): 8 pages, every heading present, nothing outside the page, no overlaps, no blank pages."
    ]
  }
});
