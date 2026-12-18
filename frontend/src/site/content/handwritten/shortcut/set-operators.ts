import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten quick-reference version of content/shortcuts/set-operators.json (/shortcuts#sc-set-operators). */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "shortcut:set-operators",
  "sourceHash": "59bb31959952",
  "title": "Set operators shortcuts, by hand",
  "summary": "Every Set operators shortcut grouped by task: stacking results with UNION and UNION ALL, sorting and counting a combined result, and comparing results with INTERSECT and EXCEPT, each with its exact syntax, the printed Northwind example and its real result.",
  "sections": [
    {
      "id": "stack-or-compare",
      "heading": "Two queries, one result",
      "kicker": "0",
      "layout": "wide",
      "covers": [],
      "blocks": [
        {
          "type": "callout",
          "tone": "definition",
          "title": "Set operators in one line",
          "md": "A set operator combines the **rows** of two `SELECT`s. Both must return the same number of columns with compatible types; the column names come from the first query. The 7 shortcuts below are grouped into stacking and comparing."
        },
        {
          "type": "callout",
          "tone": "tip",
          "title": "What kind of commands these are",
          "md": "All 7 shortcuts on this sheet are **SQL** (PostgreSQL syntax), run in a SQL client or the practice editor. None is a Git, terminal or editor command, and none depends on the operating system, so there are no Windows/macOS key differences to learn here."
        },
        {
          "type": "transform",
          "inputs": [
            {
              "type": "table",
              "columns": [
                "a.x"
              ],
              "rows": [
                [
                  1
                ],
                [
                  2
                ],
                [
                  2
                ],
                [
                  3
                ]
              ]
            },
            {
              "type": "table",
              "columns": [
                "b.x"
              ],
              "rows": [
                [
                  2
                ],
                [
                  3
                ],
                [
                  3
                ],
                [
                  4
                ]
              ]
            }
          ],
          "op": "SELECT x FROM a UNION SELECT x FROM b",
          "opLang": "sql",
          "output": {
            "type": "table",
            "columns": [
              "x"
            ],
            "rows": [
              [
                1
              ],
              [
                2
              ],
              [
                3
              ],
              [
                4
              ]
            ]
          },
          "caption": "UNION: stack both lists, duplicates collapse. Same lists as the PGlite example below, which was executed."
        },
        {
          "type": "transform",
          "inputs": [
            {
              "type": "table",
              "columns": [
                "a.x"
              ],
              "rows": [
                [
                  1
                ],
                [
                  2
                ],
                [
                  2
                ],
                [
                  3
                ]
              ]
            },
            {
              "type": "table",
              "columns": [
                "b.x"
              ],
              "rows": [
                [
                  2
                ],
                [
                  3
                ],
                [
                  3
                ],
                [
                  4
                ]
              ]
            }
          ],
          "op": "SELECT x FROM a UNION ALL SELECT x FROM b",
          "opLang": "sql",
          "output": {
            "type": "table",
            "columns": [
              "x"
            ],
            "rows": [
              [
                1
              ],
              [
                2
              ],
              [
                2
              ],
              [
                3
              ],
              [
                2
              ],
              [
                3
              ],
              [
                3
              ],
              [
                4
              ]
            ]
          },
          "caption": "UNION ALL: every row of a, then every row of b (8 rows). Row order here is a then b; a real result has no guaranteed order."
        },
        {
          "type": "transform",
          "inputs": [
            {
              "type": "table",
              "columns": [
                "a.x"
              ],
              "rows": [
                [
                  1
                ],
                [
                  2
                ],
                [
                  2
                ],
                [
                  3
                ]
              ]
            },
            {
              "type": "table",
              "columns": [
                "b.x"
              ],
              "rows": [
                [
                  2
                ],
                [
                  3
                ],
                [
                  3
                ],
                [
                  4
                ]
              ]
            }
          ],
          "op": "SELECT x FROM a INTERSECT SELECT x FROM b",
          "opLang": "sql",
          "output": {
            "type": "table",
            "columns": [
              "x"
            ],
            "rows": [
              [
                2
              ],
              [
                3
              ]
            ]
          },
          "caption": "INTERSECT: only the distinct values present in both."
        },
        {
          "type": "transform",
          "inputs": [
            {
              "type": "table",
              "columns": [
                "a.x"
              ],
              "rows": [
                [
                  1
                ],
                [
                  2
                ],
                [
                  2
                ],
                [
                  3
                ]
              ]
            },
            {
              "type": "table",
              "columns": [
                "b.x"
              ],
              "rows": [
                [
                  2
                ],
                [
                  3
                ],
                [
                  3
                ],
                [
                  4
                ]
              ]
            }
          ],
          "op": "SELECT x FROM a EXCEPT SELECT x FROM b",
          "opLang": "sql",
          "output": {
            "type": "table",
            "columns": [
              "x"
            ],
            "rows": [
              [
                1
              ]
            ]
          },
          "caption": "EXCEPT: distinct values of a that b does not have; 4 is not returned because it is only in b."
        },
        {
          "type": "comparison",
          "title": "The four operators on a = (1, 2, 2, 3) and b = (2, 3, 3, 4)",
          "rowHeader": "Operator",
          "columns": [
            {
              "title": "Duplicates"
            },
            {
              "title": "Rows returned"
            },
            {
              "title": "Result"
            }
          ],
          "rows": [
            {
              "label": "UNION",
              "cells": [
                "removed",
                "in a or b",
                "1, 2, 3, 4"
              ]
            },
            {
              "label": "UNION ALL",
              "cells": [
                "kept",
                "every row of both",
                "8 rows"
              ]
            },
            {
              "label": "INTERSECT",
              "cells": [
                "removed",
                "in both",
                "2, 3"
              ]
            },
            {
              "label": "EXCEPT",
              "cells": [
                "removed",
                "in a, not in b",
                "1"
              ]
            }
          ],
          "note": "Verified in PGlite below."
        },
        {
          "type": "example",
          "example": {
            "title": "The four set operators on the same two lists",
            "lang": "sql",
            "setup": "CREATE TABLE a (x int);\nCREATE TABLE b (x int);\nINSERT INTO a VALUES (1), (2), (2), (3);\nINSERT INTO b VALUES (2), (3), (3), (4);",
            "code": "SELECT 'UNION' AS op, STRING_AGG(x::text, ', ' ORDER BY x) AS result\nFROM (SELECT x FROM a UNION SELECT x FROM b) r\nUNION ALL\nSELECT 'UNION ALL', STRING_AGG(x::text, ', ' ORDER BY x)\nFROM (SELECT x FROM a UNION ALL SELECT x FROM b) r\nUNION ALL\nSELECT 'INTERSECT', STRING_AGG(x::text, ', ' ORDER BY x)\nFROM (SELECT x FROM a INTERSECT SELECT x FROM b) r\nUNION ALL\nSELECT 'EXCEPT', STRING_AGG(x::text, ', ' ORDER BY x)\nFROM (SELECT x FROM a EXCEPT SELECT x FROM b) r;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "op",
                "result"
              ],
              "rows": [
                [
                  "UNION",
                  "1, 2, 3, 4"
                ],
                [
                  "UNION ALL",
                  "1, 2, 2, 2, 3, 3, 3, 4"
                ],
                [
                  "INTERSECT",
                  "2, 3"
                ],
                [
                  "EXCEPT",
                  "1"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  2
                ],
                "md": "`UNION` stacks both lists and removes duplicates: 1, 2, 3, 4."
              },
              {
                "lines": [
                  4,
                  5
                ],
                "md": "`UNION ALL` keeps every row: 4 + 4 = 8 rows, with 2 and 3 repeated."
              },
              {
                "lines": [
                  7,
                  8
                ],
                "md": "`INTERSECT` keeps the distinct rows present in both: 2 and 3."
              },
              {
                "lines": [
                  10,
                  11
                ],
                "md": "`EXCEPT` keeps the distinct rows of `a` that are not in `b`: only 1."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "stack",
      "heading": "Stack results",
      "kicker": "1",
      "tone": "definition",
      "layout": "wide",
      "covers": [
        "Combine and dedupe",
        "Combine and keep duplicates",
        "Sort a combined result",
        "Count per source"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "SELECT … UNION SELECT …",
          "caption": "**Combine and dedupe**: Stacks results and removes duplicate rows. Column counts and types must match. Use it to build one list from several tables, such as every country that has a customer or a supplier. Removing duplicates is extra work for the database. Notes: [union](/notes/union)."
        },
        {
          "type": "example",
          "example": {
            "title": "Combine and dedupe: printed example",
            "lang": "sql",
            "code": "SELECT country FROM customers UNION SELECT country FROM suppliers ORDER BY country;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Every country of a customer or supplier, once. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 25 rows (country). First: (Argentina) (Australia) (Austria) ..."
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "SELECT … UNION ALL SELECT …",
          "caption": "**Combine and keep duplicates**: No deduplication, so faster. Prefer it whenever duplicates are impossible or wanted: it skips the dedupe. The printed query adds a literal `'customer'` column to label the source. Notes: [union-all](/notes/union-all)."
        },
        {
          "type": "example",
          "example": {
            "title": "Combine and keep duplicates: printed example",
            "lang": "sql",
            "code": "SELECT 'customer' AS type, city FROM customers UNION ALL SELECT 'supplier', city FROM suppliers LIMIT 10;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Cities labelled by source. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 10 rows (type, city). First: (customer, Berlin) (customer, México D.F.) (customer, México D.F.) ... (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "(SELECT …) UNION (SELECT …) ORDER BY col",
          "caption": "**Sort a combined result**: ORDER BY and LIMIT after the last query apply to the whole result. Put one ORDER BY and LIMIT after the last query to sort or cut the whole result. Notes: [union](/notes/union), [order-by](/notes/order-by)."
        },
        {
          "type": "example",
          "example": {
            "title": "Sort a combined result: printed example",
            "lang": "sql",
            "code": "SELECT company_name FROM customers UNION SELECT company_name FROM suppliers ORDER BY company_name LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** First 5 company names alphabetically. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (company_name). First: (Alfreds Futterkiste) (Ana Trujillo Emparedados) (Antonio Moreno Taquería) ..."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "ORDER BY and LIMIT apply to the whole combined result",
            "lang": "sql",
            "setup": "CREATE TABLE a (name text);\nCREATE TABLE b (name text);\nINSERT INTO a VALUES ('b'), ('d');\nINSERT INTO b VALUES ('a'), ('c');",
            "code": "(SELECT name FROM a)\nUNION\n(SELECT name FROM b)\nORDER BY name\nLIMIT 3;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "name"
              ],
              "rows": [
                [
                  "a"
                ],
                [
                  "b"
                ],
                [
                  "c"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  4,
                  5
                ],
                "md": "`ORDER BY` and `LIMIT` after the last query sort and cut the stacked result: a, b, c."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "WITH combined AS (… UNION ALL …) SELECT type, COUNT(*) …",
          "caption": "**Count per source**: UNION ALL then GROUP BY to summarise several tables. The printed syntax names the CTE `all`, but ALL is a reserved word in PostgreSQL (`WITH all AS ...` is a syntax error), so the CTE is called `combined` here; the printed example uses `e`. Notes: [union-all](/notes/union-all), [group-by](/notes/group-by)."
        },
        {
          "type": "example",
          "example": {
            "title": "Count per source: printed example",
            "lang": "sql",
            "code": "WITH e AS (SELECT 'customer' AS type, country FROM customers UNION ALL SELECT 'supplier', country FROM suppliers) SELECT type, COUNT(*) FROM e GROUP BY type;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Row count per entity type. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 2 rows (type, count). First: (customer, 91) (supplier, 29)"
          }
        },
        {
          "type": "example",
          "example": {
            "title": "UNION ALL then GROUP BY",
            "lang": "sql",
            "setup": "CREATE TABLE customers (country text);\nCREATE TABLE suppliers (country text);\nINSERT INTO customers VALUES ('UK'), ('UK'), ('Spain');\nINSERT INTO suppliers VALUES ('UK'), ('Japan');",
            "code": "WITH combined AS (\n  SELECT 'customer' AS type, country FROM customers\n  UNION ALL\n  SELECT 'supplier', country FROM suppliers\n)\nSELECT type, COUNT(*) AS n\nFROM combined\nGROUP BY type\nORDER BY type;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "type",
                "n"
              ],
              "rows": [
                [
                  "customer",
                  "3"
                ],
                [
                  "supplier",
                  "2"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  5
                ],
                "md": "Stack the two tables with a label column. `UNION ALL`, not `UNION`, so no rows are merged away before counting."
              },
              {
                "lines": [
                  6,
                  9
                ],
                "md": "Group the stacked rows by the label: 3 customers and 2 suppliers."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "compare",
      "heading": "Compare results",
      "kicker": "2",
      "tone": "warning",
      "layout": "wide",
      "covers": [
        "Rows in both",
        "Rows in first only",
        "Find missing keys"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "SELECT … INTERSECT SELECT …",
          "caption": "**Rows in both**: Distinct rows present in both results. Use it to find what two lists share. Notes: [intersect](/notes/intersect)."
        },
        {
          "type": "example",
          "example": {
            "title": "Rows in both: printed example",
            "lang": "sql",
            "code": "SELECT country FROM customers INTERSECT SELECT country FROM suppliers ORDER BY country;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Countries with both customers and suppliers. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 12 rows (country). First: (Brazil) (Canada) (Denmark) ..."
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "SELECT … EXCEPT SELECT …",
          "caption": "**Rows in first only**: Distinct rows of the first result not in the second (Oracle: MINUS). Use it for 'in the first list but not the second'. Oracle spells it MINUS. Order matters: `b EXCEPT a` is a different question. Notes: [except](/notes/except)."
        },
        {
          "type": "example",
          "example": {
            "title": "Rows in first only: printed example",
            "lang": "sql",
            "code": "SELECT country FROM customers EXCEPT SELECT country FROM suppliers ORDER BY country;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Customer countries without suppliers. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 9 rows (country). First: (Argentina) (Austria) (Belgium) ..."
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "SELECT id FROM a EXCEPT SELECT id FROM b",
          "caption": "**Find missing keys**: Anti-join on whole rows; treats NULLs as equal. Use it to find missing keys, such as products that were never ordered. Because NULLs count as equal here, it does not suffer from the `NOT IN` NULL trap. Notes: [except](/notes/except), [exists-not-exists](/notes/exists-not-exists)."
        },
        {
          "type": "example",
          "example": {
            "title": "Find missing keys: printed example",
            "lang": "sql",
            "code": "SELECT product_id FROM products EXCEPT SELECT product_id FROM order_details ORDER BY product_id;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Products 9 and 17. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 2 rows (product_id). First: (9) (17)"
          }
        },
        {
          "type": "example",
          "example": {
            "title": "EXCEPT treats NULLs as equal",
            "lang": "sql",
            "setup": "CREATE TABLE a (id int);\nCREATE TABLE b (id int);\nINSERT INTO a VALUES (1), (NULL);\nINSERT INTO b VALUES (NULL);",
            "code": "SELECT id FROM a\nEXCEPT\nSELECT id FROM b;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "id"
              ],
              "rows": [
                [
                  "1"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  3
                ],
                "md": "The NULL in `a` finds a NULL partner in `b` and is removed, so only 1 is left. `NOT IN` would have returned nothing here."
              }
            ]
          }
        },
        {
          "type": "comparison",
          "title": "Finding missing keys",
          "rowHeader": "Method",
          "columns": [
            {
              "title": "Returns"
            },
            {
              "title": "With a NULL in the second list",
              "tone": "warning"
            }
          ],
          "rows": [
            {
              "label": "`SELECT id FROM a EXCEPT SELECT id FROM b`",
              "cells": [
                "distinct ids of a missing from b",
                "NULL matches NULL: works"
              ],
              "verdict": "good"
            },
            {
              "label": "`WHERE id NOT IN (SELECT ...)`",
              "cells": [
                "the same, in principle",
                "returns no rows"
              ],
              "verdict": "bad"
            }
          ]
        }
      ]
    }
  ],
  "omittedCode": [
    {
      "index": 6,
      "reason": "The printed syntax `WITH all AS (...)` is rejected by PostgreSQL because ALL is a reserved word; the sheet shows the same shape with the CTE named `combined` (verified in PGlite) and reports the source issue."
    }
  ],
  "takeaways": [
    "`UNION` stacks results and removes duplicates; `UNION ALL` keeps them and is faster.",
    "Both queries need the same number of columns with compatible types.",
    "`INTERSECT` returns rows in both; `EXCEPT` returns rows of the first only (Oracle: MINUS).",
    "`EXCEPT` is an anti-join on whole rows and treats NULLs as equal, so it finds missing keys safely.",
    "`ORDER BY` and `LIMIT` after the last query apply to the whole combined result.",
    "`UNION ALL` inside a CTE, then `GROUP BY`, counts rows per source (name the CTE anything but `all`)."
  ],
  "author": "B",
  "status": "published",
  "review": {
    "content": "passed",
    "visual": "passed",
    "reviewer": "HC",
    "notes": [
      "Content: passed. Printed examples re-run on Northwind match (25 countries; 12; 9; 9 and 17; 91/29); `WITH all AS` confirmed as a syntax error. Observation only: the UNION ALL ... LIMIT 10 shows customer rows only.",
      "Visual: passed. e2e/dual-qa-c.spec.ts (C_KIND=shortcut) on preview dist-site-c at 390 and 1280 px, light and dark: no overflow, clipping, SVG overlap, contrast or console errors. PDF (src/test/dualQaPdfC.test.ts): 8 pages, every heading present, nothing outside the page, no overlaps, no blank pages."
    ]
  }
});
