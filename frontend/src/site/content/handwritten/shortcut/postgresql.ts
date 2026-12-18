import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten quick-reference version of content/shortcuts/postgresql.json (/shortcuts#sc-postgresql). */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "shortcut:postgresql",
  "sourceHash": "4992f6539c7a",
  "title": "PostgreSQL shortcuts, by hand",
  "summary": "Every PostgreSQL shortcut grouped by task: converting and searching text, picking, changing and upserting rows, generating rows and correlating subqueries, and aggregating into arrays, JSON and filtered counts, each with its exact syntax, the printed Northwind example and its real result.",
  "sections": [
    {
      "id": "pg-only",
      "heading": "What is PostgreSQL-specific",
      "kicker": "0",
      "layout": "wide",
      "covers": [],
      "blocks": [
        {
          "type": "callout",
          "tone": "definition",
          "title": "PostgreSQL extras in one line",
          "md": "These 10 shortcuts are PostgreSQL features, or standard SQL features that PostgreSQL supports and many engines do not. Most have a portable alternative, shown in the table, but the PostgreSQL form is usually shorter."
        },
        {
          "type": "callout",
          "tone": "tip",
          "title": "What kind of commands these are",
          "md": "All 10 shortcuts on this sheet are **SQL** (PostgreSQL syntax), run in a SQL client or the practice editor. None is a Git, terminal or editor command, and none depends on the operating system, so there are no Windows/macOS key differences to learn here. Several examples change data (`UPDATE`, `INSERT ... ON CONFLICT`); the source marks them as rolled back, so run them inside `BEGIN; ... ROLLBACK;` on a real database."
        },
        {
          "type": "comparison",
          "title": "PostgreSQL form and its portable alternative",
          "rowHeader": "Task",
          "columns": [
            {
              "title": "PostgreSQL",
              "tone": "definition"
            },
            {
              "title": "Portable alternative",
              "tone": "result"
            }
          ],
          "rows": [
            {
              "label": "Cast",
              "cells": [
                "`expr::type`",
                "`CAST(expr AS type)`"
              ]
            },
            {
              "label": "Case-insensitive match",
              "cells": [
                "`col ILIKE 'p'`",
                "`LOWER(col) LIKE LOWER('p')`"
              ]
            },
            {
              "label": "Conditional aggregate",
              "cells": [
                "`COUNT(*) FILTER (WHERE c)`",
                "`SUM(CASE WHEN c THEN 1 ELSE 0 END)`"
              ]
            },
            {
              "label": "First row per group",
              "cells": [
                "`DISTINCT ON (k)`",
                "`ROW_NUMBER() OVER (PARTITION BY k ...)` and filter"
              ]
            }
          ],
          "note": "Cast, ILIKE and FILTER versus CASE are each run in PGlite in the sections below. For window functions see the Window functions sheet."
        },
        {
          "type": "example",
          "example": {
            "title": "Two spellings of the same cast",
            "lang": "sql",
            "code": "SELECT '42'::int + 1 AS shorthand,\n       CAST('42' AS int) + 1 AS standard,\n       DATE '2024-03-05'::text AS as_text;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "shorthand",
                "standard",
                "as_text"
              ],
              "rows": [
                [
                  "43",
                  "43",
                  "2024-03-05"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  1
                ],
                "md": "`expr::type` is the PostgreSQL shorthand: text `'42'` becomes the integer 42."
              },
              {
                "lines": [
                  2,
                  2
                ],
                "md": "`CAST(expr AS type)` is the standard spelling and gives the same value."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "`::text` turns a date into its text form, handy before `||` or `COALESCE` with text."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "text-and-search",
      "heading": "Convert and search text",
      "kicker": "1",
      "tone": "definition",
      "layout": "wide",
      "covers": [
        "Cast with ::",
        "Case-insensitive LIKE"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "expr::type",
          "caption": "**Cast with ::**: PostgreSQL shorthand for CAST(expr AS type). Use `::` anywhere an expression is allowed: `'42'::int`, `order_date::text`, `id::text`. Notes: [select](/notes/select)."
        },
        {
          "type": "example",
          "example": {
            "title": "Printed example: cast with ::",
            "lang": "sql",
            "code": "SELECT '42'::int + 1 AS n, order_date::text FROM orders LIMIT 1;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** One row: 43 and a date string. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 1 row (n, order_date). First: (43, 1996-01-01) (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "col ILIKE 'pattern'",
          "caption": "**Case-insensitive LIKE**: PostgreSQL-specific. Use it for case-insensitive search when you cannot normalise the data. Combine with `%` wildcards, as in the printed `'%ltd%'`. Notes: [string-functions](/notes/string-functions)."
        },
        {
          "type": "example",
          "example": {
            "title": "Case-insensitive LIKE: printed example",
            "lang": "sql",
            "code": "SELECT company_name FROM suppliers WHERE company_name ILIKE '%ltd%';",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Suppliers with 'ltd' in any case. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 3 rows (company_name). First: (Pavlova, Ltd.) (Specialty Biscuits, Ltd.) (Refrescos Americanas LTDA)"
          }
        },
        {
          "type": "example",
          "example": {
            "title": "LIKE versus ILIKE",
            "lang": "sql",
            "setup": "CREATE TABLE suppliers (name text);\nINSERT INTO suppliers VALUES ('Pavlova, Ltd.'), ('Acme LTD'), ('Beta ltd'), ('Zed Inc');",
            "code": "SELECT name,\n       name LIKE '%ltd%' AS like_match,\n       name ILIKE '%ltd%' AS ilike_match,\n       LOWER(name) LIKE LOWER('%ltd%') AS lower_form\nFROM suppliers\nORDER BY name;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "name",
                "like_match",
                "ilike_match",
                "lower_form"
              ],
              "rows": [
                [
                  "Acme LTD",
                  "false",
                  "true",
                  "true"
                ],
                [
                  "Beta ltd",
                  "true",
                  "true",
                  "true"
                ],
                [
                  "Pavlova, Ltd.",
                  "false",
                  "true",
                  "true"
                ],
                [
                  "Zed Inc",
                  "false",
                  "false",
                  "false"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  2
                ],
                "md": "`LIKE` is case-sensitive: only `'Beta ltd'` has a lower-case `ltd`."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "`ILIKE` ignores case, so `Ltd`, `LTD` and `ltd` all match."
              },
              {
                "lines": [
                  4,
                  4
                ],
                "md": "The portable spelling, `LOWER(col) LIKE LOWER(pattern)`, gives the same answer."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "rows",
      "heading": "Pick, change and upsert rows",
      "kicker": "2",
      "tone": "result",
      "layout": "wide",
      "covers": [
        "First row per group",
        "Get changed rows back",
        "Upsert"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "SELECT DISTINCT ON (k) … ORDER BY k, col DESC",
          "caption": "**First row per group**: Keeps the first row of each k after sorting (PostgreSQL-only). Use it for 'latest row per customer' without a window function. PostgreSQL-only. The first ORDER BY expressions must match the DISTINCT ON list. Notes: [row-number](/notes/row-number)."
        },
        {
          "type": "example",
          "example": {
            "title": "First row per group: printed example",
            "lang": "sql",
            "code": "SELECT DISTINCT ON (customer_id) customer_id, order_id, order_date FROM orders ORDER BY customer_id, order_date DESC;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Latest order per customer. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 89 rows (customer_id, order_id, order_date). First: (ALFKI, 10339, 1997-08-08) (ANATR, 10340, 1998-09-09) (ANTON, 10250, 1998-03-03) ..."
          }
        },
        {
          "type": "transform",
          "inputs": [
            {
              "type": "table",
              "columns": [
                "customer",
                "id",
                "order_date"
              ],
              "rows": [
                [
                  "A",
                  1,
                  "2024-01-05"
                ],
                [
                  "A",
                  2,
                  "2024-03-01"
                ],
                [
                  "B",
                  3,
                  "2024-02-10"
                ],
                [
                  "B",
                  4,
                  "2024-01-01"
                ],
                [
                  "C",
                  5,
                  "2024-05-05"
                ]
              ]
            }
          ],
          "op": "SELECT DISTINCT ON (customer) ... ORDER BY customer, order_date DESC",
          "opLang": "sql",
          "output": {
            "type": "table",
            "columns": [
              "customer",
              "id",
              "order_date"
            ],
            "rows": [
              [
                "A",
                2,
                "2024-03-01"
              ],
              [
                "B",
                3,
                "2024-02-10"
              ],
              [
                "C",
                5,
                "2024-05-05"
              ]
            ]
          },
          "caption": "Sort, then keep the first row of each customer. Same data as the PGlite example below, which was executed."
        },
        {
          "type": "example",
          "example": {
            "title": "DISTINCT ON: the latest order per customer",
            "lang": "sql",
            "setup": "CREATE TABLE orders (id int, customer text, order_date date);\nINSERT INTO orders VALUES (1, 'A', '2024-01-05'), (2, 'A', '2024-03-01'), (3, 'B', '2024-02-10'), (4, 'B', '2024-01-01'), (5, 'C', '2024-05-05');",
            "code": "SELECT DISTINCT ON (customer) customer, id, order_date\nFROM orders\nORDER BY customer, order_date DESC;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "customer",
                "id",
                "order_date"
              ],
              "rows": [
                [
                  "A",
                  "2",
                  "2024-03-01"
                ],
                [
                  "B",
                  "3",
                  "2024-02-10"
                ],
                [
                  "C",
                  "5",
                  "2024-05-05"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  1
                ],
                "md": "`DISTINCT ON (customer)` keeps one row per customer: the first one in the sort order."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "The `ORDER BY` must start with the same expression; `order_date DESC` makes the newest row come first, so it is the one kept."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "INSERT/UPDATE/DELETE … RETURNING cols",
          "caption": "**Get changed rows back**: Returns the affected rows without a second query. Use it to get generated keys or new values back from the statement that wrote them. It works on INSERT, UPDATE and DELETE. Notes: [transactions](/notes/transactions)."
        },
        {
          "type": "example",
          "example": {
            "title": "Get changed rows back: printed example",
            "lang": "sql",
            "code": "UPDATE products SET unit_price = unit_price * 1.1 WHERE category_id = 1 RETURNING product_id, unit_price;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Updated category-1 products (rolled back). **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 12 rows (product_id, unit_price). First: (1, 19.80) (2, 20.90) (24, 4.95) ..."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "UPDATE ... RETURNING",
            "lang": "sql",
            "setup": "CREATE TABLE products (id int, price numeric(8,2));\nINSERT INTO products VALUES (1, 10.00), (2, 20.00);",
            "code": "UPDATE products\nSET price = price * 1.1\nWHERE id = 1\nRETURNING id, price;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "id",
                "price"
              ],
              "rows": [
                [
                  "1",
                  "11.00"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  4,
                  4
                ],
                "md": "Only the changed row comes back, showing its new stored price (rounded to 2 decimals by the column type)."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "INSERT … ON CONFLICT (key) DO UPDATE SET col = EXCLUDED.col",
          "caption": "**Upsert**: Inserts or updates on unique-key conflict. Use it for idempotent loads: insert new keys, update existing ones. The conflict target must be a unique or primary key. Notes: [constraints](/notes/constraints), [primary-foreign-keys](/notes/primary-foreign-keys)."
        },
        {
          "type": "example",
          "example": {
            "title": "Upsert: printed example",
            "lang": "sql",
            "code": "INSERT INTO shippers (shipper_id, company_name) VALUES (1, 'Renamed') ON CONFLICT (shipper_id) DO UPDATE SET company_name = EXCLUDED.company_name RETURNING *;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Shipper 1 renamed (rolled back). **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 1 row (shipper_id, company_name, phone). First: (1, Renamed, (503) 555-9831)"
          }
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Upsert: what happens to each row",
            "desc": "Each proposed row is inserted unless its key already exists, in which case the existing row is updated from EXCLUDED. RETURNING then hands the affected rows back.",
            "provenance": "conceptual",
            "direction": "right",
            "nodes": [
              {
                "id": "row",
                "label": "INSERT row",
                "sub": "proposed values",
                "tone": "definition"
              },
              {
                "id": "q",
                "label": "Key exists?",
                "shape": "diamond"
              },
              {
                "id": "ins",
                "label": "New row inserted",
                "tone": "result"
              },
              {
                "id": "upd",
                "label": "DO UPDATE SET",
                "sub": "col = EXCLUDED.col",
                "tone": "warning"
              },
              {
                "id": "ret",
                "label": "RETURNING",
                "sub": "affected rows come back",
                "shape": "pill",
                "tone": "result"
              }
            ],
            "edges": [
              {
                "from": "row",
                "to": "q"
              },
              {
                "from": "q",
                "to": "ins",
                "label": "no"
              },
              {
                "from": "q",
                "to": "upd",
                "label": "yes"
              },
              {
                "from": "ins",
                "to": "ret"
              },
              {
                "from": "upd",
                "to": "ret"
              }
            ]
          }
        },
        {
          "type": "example",
          "example": {
            "title": "Upsert with RETURNING",
            "lang": "sql",
            "setup": "CREATE TABLE shippers (id int PRIMARY KEY, name text);\nINSERT INTO shippers VALUES (1, 'Speedy');",
            "code": "INSERT INTO shippers (id, name)\nVALUES (1, 'Renamed'), (2, 'Brand new')\nON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name\nRETURNING id, name;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "id",
                "name"
              ],
              "rows": [
                [
                  "1",
                  "Renamed"
                ],
                [
                  "2",
                  "Brand new"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  2
                ],
                "md": "Row 1 collides with the existing primary key; row 2 is new."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "On a conflict, `DO UPDATE` rewrites the existing row; `EXCLUDED.name` is the value that was proposed for insertion."
              },
              {
                "lines": [
                  4,
                  4
                ],
                "md": "`RETURNING` hands back both affected rows, the updated one and the inserted one, with no second query."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "generate-correlate",
      "heading": "Generate rows and correlate subqueries",
      "kicker": "3",
      "tone": "advanced",
      "layout": "wide",
      "covers": [
        "Number or date series",
        "Per-row subquery"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "generate_series(1, 10)",
          "caption": "**Number or date series**: Set-returning function for sequences and calendars. Use it for number lists and calendars, and join to it to fill gaps (days with no orders). It also takes a date range and an interval step. Notes: [date-time-functions](/notes/date-time-functions)."
        },
        {
          "type": "example",
          "example": {
            "title": "Number or date series: printed example",
            "lang": "sql",
            "code": "SELECT n FROM generate_series(1, 5) AS n;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Rows 1 to 5. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (n). First: (1) (2) (3) ..."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "generate_series as a calendar",
            "lang": "sql",
            "setup": "CREATE TABLE orders (id int, order_date date);\nINSERT INTO orders VALUES (1, '2024-01-01'), (2, '2024-01-01'), (3, '2024-01-03');",
            "code": "SELECT d::date AS day, COUNT(o.id) AS orders\nFROM generate_series(DATE '2024-01-01', DATE '2024-01-04', INTERVAL '1 day') AS d\nLEFT JOIN orders o ON o.order_date = d::date\nGROUP BY d\nORDER BY d;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "day",
                "orders"
              ],
              "rows": [
                [
                  "2024-01-01",
                  "2"
                ],
                [
                  "2024-01-02",
                  "0"
                ],
                [
                  "2024-01-03",
                  "1"
                ],
                [
                  "2024-01-04",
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
                "md": "`generate_series(start, stop, step)` produces one row per day, including days with no orders."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "The LEFT JOIN keeps every generated day; `COUNT(o.id)` gives 0 on empty days (Jan 2 and Jan 4)."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "FROM a CROSS JOIN LATERAL (SELECT … WHERE b.k = a.k LIMIT n)",
          "caption": "**Per-row subquery**: A LATERAL subquery can reference earlier FROM items. Use it for 'top N per row' lookups: the subquery can use `LIMIT` and refer to the outer row. The printed query picks the priciest product per category. Notes: [correlated-subqueries](/notes/correlated-subqueries)."
        },
        {
          "type": "example",
          "example": {
            "title": "Per-row subquery: printed example",
            "lang": "sql",
            "code": "SELECT c.category_name, p.product_name FROM categories c CROSS JOIN LATERAL (SELECT product_name FROM products p WHERE p.category_id = c.category_id ORDER BY unit_price DESC LIMIT 1) p;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Most expensive product per category. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 8 rows (category_name, product_name). First: (Beverages, Côte de Blaye) (Condiments, Vegie-spread) (Confections, Sir Rodney's Marmalade) ..."
          }
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "LATERAL runs per outer row",
            "desc": "For each categories row, the LATERAL subquery sees that row, sorts its products by price and keeps one, and the pair is returned.",
            "provenance": "conceptual",
            "direction": "right",
            "nodes": [
              {
                "id": "cat",
                "label": "categories row c",
                "shape": "db"
              },
              {
                "id": "sub",
                "label": "LATERAL subquery",
                "sub": "WHERE p.category_id = c.category_id",
                "tone": "definition"
              },
              {
                "id": "top",
                "label": "ORDER BY price DESC LIMIT 1",
                "tone": "warning"
              },
              {
                "id": "out",
                "label": "category + top product",
                "tone": "result",
                "shape": "pill"
              }
            ],
            "edges": [
              {
                "from": "cat",
                "to": "sub",
                "label": "c visible inside"
              },
              {
                "from": "sub",
                "to": "top"
              },
              {
                "from": "top",
                "to": "out"
              }
            ]
          }
        },
        {
          "type": "example",
          "example": {
            "title": "LATERAL: top earner per department",
            "lang": "sql",
            "setup": "CREATE TABLE dept (id int, name text);\nCREATE TABLE emp (name text, dept_id int, salary int);\nINSERT INTO dept VALUES (1, 'Sales'), (2, 'Tech');\nINSERT INTO emp VALUES ('Ann', 1, 50), ('Bob', 1, 70), ('Cy', 2, 90), ('Di', 2, 60);",
            "code": "SELECT d.name AS dept, e.name AS top_earner\nFROM dept d\nCROSS JOIN LATERAL (\n  SELECT name FROM emp\n  WHERE emp.dept_id = d.id\n  ORDER BY salary DESC\n  LIMIT 1\n) e\nORDER BY d.id;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "dept",
                "top_earner"
              ],
              "rows": [
                [
                  "Sales",
                  "Bob"
                ],
                [
                  "Tech",
                  "Cy"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  3,
                  3
                ],
                "md": "`LATERAL` lets the subquery that follows see the department row `d` to its left."
              },
              {
                "lines": [
                  5,
                  7
                ],
                "md": "For each department the subquery runs with that `d.id`, sorts by salary and keeps one row."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "aggregate-shapes",
      "heading": "Aggregate into new shapes",
      "kicker": "4",
      "tone": "warning",
      "layout": "wide",
      "covers": [
        "Aggregate into an array",
        "Build JSON",
        "Aggregate FILTER"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "ARRAY_AGG(col ORDER BY col)",
          "caption": "**Aggregate into an array**: Collects values into an array; unnest() reverses it. Use it to carry a group's values in one cell. The result is an array; the PGlite note shows it as text. Notes: [group-by](/notes/group-by)."
        },
        {
          "type": "example",
          "example": {
            "title": "Aggregate into an array: printed example",
            "lang": "sql",
            "code": "SELECT category_id, ARRAY_AGG(product_id ORDER BY product_id) AS ids FROM products GROUP BY category_id ORDER BY category_id;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Array of product ids per category. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 8 rows (category_id, ids). First: (1, [1,2,24,34,35,38,39,43,67,70,75,76]) (2, [3,4,5,6,8,15,44,61,63,65,66,77]) (3, [16,19,20,21,25,26,27,47,48,49,50,62,68]) ..."
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "jsonb_build_object('k', v), jsonb_agg(…)",
          "caption": "**Build JSON**: Produce JSON documents directly in SQL. Use it to return JSON documents straight from SQL, e.g. for an API. `jsonb_agg(...)` builds a JSON array the same way. Notes: [jsonb](/notes/jsonb)."
        },
        {
          "type": "example",
          "example": {
            "title": "Build JSON: printed example",
            "lang": "sql",
            "code": "SELECT jsonb_build_object('id', shipper_id, 'name', company_name) AS doc FROM shippers;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** One JSON object per shipper. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 3 rows (doc). First: ({\"id\":1,\"name\":\"Speedy Express\"}) ({\"id\":2,\"name\":\"United Package\"}) ({\"id\":3,\"name\":\"Federal Shipping\"})"
          }
        },
        {
          "type": "example",
          "example": {
            "title": "ARRAY_AGG and jsonb_agg, shown as text",
            "lang": "sql",
            "setup": "CREATE TABLE products (id int, category text);\nINSERT INTO products VALUES (1, 'x'), (2, 'x'), (3, 'y');",
            "code": "SELECT category,\n       ARRAY_AGG(id ORDER BY id)::text AS ids,\n       jsonb_agg(id ORDER BY id)::text AS ids_json,\n       jsonb_build_object('category', category, 'n', COUNT(*))::text AS doc\nFROM products\nGROUP BY category\nORDER BY category;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "category",
                "ids",
                "ids_json",
                "doc"
              ],
              "rows": [
                [
                  "x",
                  "{1,2}",
                  "[1, 2]",
                  "{\"n\": 2, \"category\": \"x\"}"
                ],
                [
                  "y",
                  "{3}",
                  "[3]",
                  "{\"n\": 1, \"category\": \"y\"}"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  2
                ],
                "md": "`ARRAY_AGG` collects each group's ids into an array; cast to `::text` it prints as `{1,2}`."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "`jsonb_agg` builds a JSON array instead."
              },
              {
                "lines": [
                  4,
                  4
                ],
                "md": "`jsonb_build_object` makes a JSON object from key/value pairs. Cast to `::text` for display; jsonb stores its keys in its own order (shorter keys first)."
              }
            ]
          }
        },
        {
          "type": "example",
          "example": {
            "title": "unnest reverses ARRAY_AGG",
            "lang": "sql",
            "setup": "CREATE TABLE products (id int, category text);\nINSERT INTO products VALUES (1, 'x'), (2, 'x'), (3, 'y');",
            "code": "SELECT UNNEST(ARRAY_AGG(id ORDER BY id)) AS id\nFROM products\nWHERE category = 'x';",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "id"
              ],
              "rows": [
                [
                  "1"
                ],
                [
                  "2"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  1
                ],
                "md": "The array of ids is expanded back into one row per element."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "agg(…) FILTER (WHERE cond)",
          "caption": "**Aggregate FILTER**: Cleaner conditional aggregation. Use it for several conditional totals in one pass. `discontinued` is a boolean column, so it can be the condition itself. Notes: [filter-clause](/notes/filter-clause)."
        },
        {
          "type": "example",
          "example": {
            "title": "Aggregate FILTER: printed example",
            "lang": "sql",
            "code": "SELECT COUNT(*) FILTER (WHERE discontinued) AS discontinued, COUNT(*) AS total FROM products;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** One row: discontinued and total products. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 1 row (discontinued, total). First: (8, 77)"
          }
        },
        {
          "type": "example",
          "example": {
            "title": "FILTER and the portable CASE give the same counts",
            "lang": "sql",
            "setup": "CREATE TABLE p (id int, discontinued boolean);\nINSERT INTO p VALUES (1, true), (2, false), (3, true);",
            "code": "SELECT COUNT(*) FILTER (WHERE discontinued) AS filter_form,\n       SUM(CASE WHEN discontinued THEN 1 ELSE 0 END) AS case_form,\n       COUNT(*) AS total\nFROM p;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "filter_form",
                "case_form",
                "total"
              ],
              "rows": [
                [
                  "2",
                  "2",
                  "3"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  1
                ],
                "md": "`FILTER (WHERE ...)` restricts one aggregate to the rows that pass."
              },
              {
                "lines": [
                  2,
                  2
                ],
                "md": "`SUM(CASE ...)` is the version that runs on every SQL engine, including those without FILTER (MySQL, SQL Server)."
              }
            ]
          }
        }
      ]
    }
  ],
  "takeaways": [
    "`expr::type` is PostgreSQL shorthand for `CAST(expr AS type)`; `ILIKE` is a case-insensitive `LIKE`.",
    "`SELECT DISTINCT ON (k) ... ORDER BY k, col DESC` keeps the first row of each k after sorting.",
    "`RETURNING` gives back the rows an INSERT, UPDATE or DELETE touched.",
    "`INSERT ... ON CONFLICT (key) DO UPDATE SET col = EXCLUDED.col` inserts or updates in one statement.",
    "`generate_series` builds number and date lists; a LATERAL subquery can refer to earlier FROM items.",
    "`ARRAY_AGG`, `jsonb_build_object`, `jsonb_agg` and `agg(...) FILTER (WHERE ...)` reshape groups."
  ],
  "author": "B",
  "status": "published",
  "review": {
    "content": "passed",
    "visual": "passed",
    "reviewer": "HRX",
    "notes": [
      "lead: fixed the 3 HC [minor] items (2026-12-18): callout wording on standard vs PostgreSQL-only features, the example title 'Printed example: cast with ::', and the walk line-2 wording on FILTER portability.",
      "Content: changes requested; the printed examples all re-run correctly on Northwind (43; DISTINCT ON 89 rows; RETURNING 12 rows; Renamed shipper; LATERAL 8; ARRAY_AGG; jsonb; 8/77; 3 ILIKE rows).",
      "[minor] pg-only / callout 'PostgreSQL extras in one line' (postgresql.ts:22) | 'These 10 shortcuts are PostgreSQL features on top of standard SQL' | LATERAL (SQL:1999) and FILTER (SQL:2003) are standard SQL that some engines lack; say e.g. 'PostgreSQL features, or standard features that PostgreSQL supports and many engines do not'.",
      "[minor] aggregate-shapes / example 'FILTER and the portable CASE give the same counts', walk line 2 (postgresql.ts:949) | '`SUM(CASE ...)` is the version that also runs outside PostgreSQL' | FILTER also runs outside PostgreSQL (for example SQLite and DuckDB); say 'the version that runs on every SQL engine, including those without FILTER (MySQL, SQL Server)'.",
      "[minor] text-and-search / example title (postgresql.ts:145) | 'Cast with ::: printed example' (three colons in a row) | 'Cast with `::`, printed example' or 'Printed example: cast with ::'.",
      "Visual: passed. e2e/dual-qa-c.spec.ts (C_KIND=shortcut) on preview dist-site-c at 390 and 1280 px, light and dark: no overflow, clipping, SVG overlap, contrast or console errors. PDF (src/test/dualQaPdfC.test.ts): 12 pages, every heading present, nothing outside the page, no overlaps, no blank pages.",
      "HRX re-check (2026-12-18): content and visual passed. Verified the 3 HC fixes: pg-only callout now 'PostgreSQL features, or standard SQL features that PostgreSQL supports and many engines do not'; example title 'Printed example: cast with ::'; FILTER vs CASE walk line 2 now 'the version that runs on every SQL engine, including those without FILTER (MySQL, SQL Server)'. Examples unchanged and gate green (36 tests, PGlite). Changed blocks render at 390 and 1280 px with no overflow (qa/screens/HRX/pg-*), scan clean, PDF 12 pages clean (qa/hrx-*.json)."
    ]
  }
});
