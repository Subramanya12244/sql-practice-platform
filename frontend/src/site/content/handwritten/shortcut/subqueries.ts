import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten quick-reference version of content/shortcuts/subqueries.json (/shortcuts#sc-subqueries). */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "shortcut:subqueries",
  "sourceHash": "774cf6f6c80f",
  "title": "Subqueries shortcuts, by hand",
  "summary": "Every Subqueries shortcut grouped by what the subquery returns: one value, a list or a yes/no answer, or a table, each with its exact syntax, the printed Northwind example and its real result.",
  "sections": [
    {
      "id": "subquery-shapes",
      "heading": "Pick a subquery by what it returns",
      "kicker": "0",
      "layout": "wide",
      "covers": [],
      "blocks": [
        {
          "type": "callout",
          "tone": "definition",
          "title": "A subquery in one line",
          "md": "A subquery is a `SELECT` inside another statement, in parentheses. What it **returns** (one value, a list, a yes/no, a table) decides where it can go. The 8 shortcuts below are grouped that way."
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
            "title": "What does the subquery return?",
            "desc": "One value goes after a comparison operator or in the SELECT list; a list goes after IN, ANY or ALL; existence is tested with EXISTS or NOT EXISTS; a whole table goes in FROM with an alias.",
            "provenance": "conceptual",
            "direction": "right",
            "nodes": [
              {
                "id": "sq",
                "label": "(SELECT ...)",
                "shape": "pill",
                "tone": "definition"
              },
              {
                "id": "one",
                "label": "One value",
                "sub": "col > (SELECT AVG ...)",
                "tone": "result"
              },
              {
                "id": "list",
                "label": "A list",
                "sub": "IN / ANY / ALL",
                "tone": "advanced"
              },
              {
                "id": "yn",
                "label": "Any row at all?",
                "sub": "EXISTS / NOT EXISTS",
                "tone": "warning"
              },
              {
                "id": "tab",
                "label": "A table",
                "sub": "FROM (...) AS t"
              }
            ],
            "edges": [
              {
                "from": "sq",
                "to": "one",
                "label": "1 row, 1 column"
              },
              {
                "from": "sq",
                "to": "list",
                "label": "1 column"
              },
              {
                "from": "sq",
                "to": "yn",
                "label": "any columns"
              },
              {
                "from": "sq",
                "to": "tab",
                "label": "rows and columns"
              }
            ]
          }
        }
      ]
    },
    {
      "id": "one-value",
      "heading": "A subquery that returns one value",
      "kicker": "1",
      "tone": "definition",
      "layout": "wide",
      "covers": [
        "Compare with one value",
        "Per-row comparison",
        "Value per row in SELECT"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "WHERE col > (SELECT AVG(col) FROM t)",
          "caption": "**Compare with one value**: A scalar subquery returns one row and one column. Use it to compare each row with a single computed number, such as the overall average. If it returns more than one row, PostgreSQL raises an error. Notes: [scalar-subqueries](/notes/scalar-subqueries)."
        },
        {
          "type": "example",
          "example": {
            "title": "Compare with one value: printed example",
            "lang": "sql",
            "code": "SELECT product_name, unit_price FROM products WHERE unit_price > (SELECT AVG(unit_price) FROM products) ORDER BY unit_price DESC;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Products priced above average. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 25 rows (product_name, unit_price). First: (Côte de Blaye, 263.50) (Thüringer Rostbratwurst, 123.79) (Mishi Kobe Niku, 97.00) ..."
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "WHERE col > (SELECT AVG(col) FROM t2 WHERE t2.g = t1.g)",
          "caption": "**Per-row comparison**: The inner query refers to the outer row and runs per row (logically). Use it to compare each row with a value computed from its own group. Logically it re-runs for every outer row. Notes: [correlated-subqueries](/notes/correlated-subqueries)."
        },
        {
          "type": "example",
          "example": {
            "title": "Per-row comparison: printed example",
            "lang": "sql",
            "code": "SELECT p.product_name, p.category_id, p.unit_price FROM products p WHERE p.unit_price > (SELECT AVG(p2.unit_price) FROM products p2 WHERE p2.category_id = p.category_id) ORDER BY p.category_id;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Products priced above their category average. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 27 rows (product_name, category_id, unit_price). First: (Ipoh Coffee, 1, 46.00) (Côte de Blaye, 1, 263.50) (Grandma's Boysenberry Spread, 2, 25.00) ..."
          }
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Correlated: the inner query sees the outer row",
            "desc": "For each product p, the inner query averages the prices of p's own category, and the product is kept only if its price is above that average.",
            "provenance": "conceptual",
            "direction": "right",
            "nodes": [
              {
                "id": "p",
                "label": "outer row p",
                "sub": "one product",
                "shape": "db"
              },
              {
                "id": "inner",
                "label": "inner query",
                "sub": "AVG price, p2.category_id = p.category_id",
                "tone": "definition"
              },
              {
                "id": "avg",
                "label": "category average",
                "sub": "one number per p",
                "tone": "result"
              },
              {
                "id": "keep",
                "label": "p.unit_price > average?",
                "shape": "diamond",
                "tone": "warning"
              }
            ],
            "edges": [
              {
                "from": "p",
                "to": "inner",
                "label": "p.category_id"
              },
              {
                "from": "inner",
                "to": "avg"
              },
              {
                "from": "avg",
                "to": "keep"
              },
              {
                "from": "p",
                "to": "keep",
                "style": "dashed",
                "label": "p.unit_price"
              }
            ]
          }
        },
        {
          "type": "example",
          "example": {
            "title": "Scalar versus correlated: above which average?",
            "lang": "sql",
            "setup": "CREATE TABLE products (name text, category int, price int);\nINSERT INTO products VALUES ('A', 1, 10), ('B', 1, 20), ('C', 2, 30), ('D', 2, 50);",
            "code": "SELECT p.name, p.category, p.price,\n       p.price > (SELECT AVG(price) FROM products) AS above_overall,\n       p.price > (SELECT AVG(p2.price) FROM products p2\n                  WHERE p2.category = p.category) AS above_own_category\nFROM products p\nORDER BY p.name;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "name",
                "category",
                "price",
                "above_overall",
                "above_own_category"
              ],
              "rows": [
                [
                  "A",
                  "1",
                  "10",
                  "false",
                  "false"
                ],
                [
                  "B",
                  "1",
                  "20",
                  "false",
                  "true"
                ],
                [
                  "C",
                  "2",
                  "30",
                  "true",
                  "false"
                ],
                [
                  "D",
                  "2",
                  "50",
                  "true",
                  "true"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  2
                ],
                "md": "The scalar subquery returns one number, the overall average 27.5, and is computed once. C and D beat it."
              },
              {
                "lines": [
                  3,
                  4
                ],
                "md": "The correlated subquery refers to `p.category`, so it gives each row its own category average: 15 for category 1, 40 for category 2. B and D beat their own category."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "SELECT a, (SELECT … WHERE b.k = a.k) FROM a",
          "caption": "**Value per row in SELECT**: Correlated scalar subquery as a column; returns NULL when nothing matches. Use it to add a per-row lookup column without a join. It returns NULL when nothing matches; the row is not lost. Notes: [scalar-subqueries](/notes/scalar-subqueries), [correlated-subqueries](/notes/correlated-subqueries)."
        },
        {
          "type": "example",
          "example": {
            "title": "Value per row in SELECT: printed example",
            "lang": "sql",
            "code": "SELECT c.customer_id, (SELECT MAX(o.order_date) FROM orders o WHERE o.customer_id = c.customer_id) AS last_order FROM customers c LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** 5 customers with their last order date. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (customer_id, last_order). First: (ALFKI, 1997-08-08) (ANATR, 1998-09-09) (ANTON, 1998-03-03) ... (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        },
        {
          "type": "example",
          "example": {
            "title": "A subquery as a column returns NULL when nothing matches",
            "lang": "sql",
            "setup": "CREATE TABLE customers (id int);\nCREATE TABLE orders (customer_id int, order_date date);\nINSERT INTO customers VALUES (1), (2), (3);\nINSERT INTO orders VALUES (1, '2024-01-05'), (1, '2024-03-01'), (2, '2024-02-10');",
            "code": "SELECT c.id,\n       (SELECT MAX(o.order_date)\n        FROM orders o\n        WHERE o.customer_id = c.id) AS last_order\nFROM customers c\nORDER BY c.id;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "id",
                "last_order"
              ],
              "rows": [
                [
                  "1",
                  "2024-03-01"
                ],
                [
                  "2",
                  "2024-02-10"
                ],
                [
                  "3",
                  null
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  4
                ],
                "md": "A correlated scalar subquery: for each customer it returns the newest order date."
              },
              {
                "lines": [
                  1,
                  6
                ],
                "md": "Customer 3 has no orders, so `MAX` over no rows gives NULL: the row stays, with an empty `last_order`."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "list-or-exists",
      "heading": "A list or a yes/no answer",
      "kicker": "2",
      "tone": "warning",
      "layout": "wide",
      "covers": [
        "Match a list from a query",
        "Compare with every value",
        "Has at least one match",
        "Has no match"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "WHERE col IN (SELECT …)",
          "caption": "**Match a list from a query**: Semi-join: keeps rows whose value appears in the subquery. Use it to keep rows whose value appears in another table's column. It is a semi-join: each row appears once, never duplicated. Notes: [in-not-in](/notes/in-not-in)."
        },
        {
          "type": "example",
          "example": {
            "title": "Match a list from a query: printed example",
            "lang": "sql",
            "code": "SELECT company_name FROM customers WHERE customer_id IN (SELECT customer_id FROM orders WHERE freight > 150);",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Customers with at least one order over 150 freight. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 22 rows (company_name). First: (Ana Trujillo Emparedados) (Blauer See Delikatessen) (Blondesddsl père et fils) ..."
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "col > ALL (SELECT …)",
          "caption": "**Compare with every value**: ALL: true for every value; ANY: true for at least one. `ALL` beats every value, `ANY` beats at least one. The printed query keeps products more expensive than the whole of category 2. Notes: [scalar-subqueries](/notes/scalar-subqueries)."
        },
        {
          "type": "example",
          "example": {
            "title": "Compare with every value: printed example",
            "lang": "sql",
            "code": "SELECT product_name, unit_price FROM products WHERE unit_price > ALL (SELECT unit_price FROM products WHERE category_id = 2);",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Products more expensive than every category-2 product. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 10 rows (product_name, unit_price). First: (Mishi Kobe Niku, 97.00) (Carnarvon Tigers, 62.50) (Sir Rodney's Marmalade, 81.00) ..."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "ANY and ALL",
            "lang": "sql",
            "setup": "CREATE TABLE v (x int);\nINSERT INTO v VALUES (10), (20);",
            "code": "SELECT 25 > ALL (SELECT x FROM v) AS gt_all_25,\n       15 > ALL (SELECT x FROM v) AS gt_all_15,\n       15 > ANY (SELECT x FROM v) AS gt_any_15,\n       5 > ANY (SELECT x FROM v) AS gt_any_5;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "gt_all_25",
                "gt_all_15",
                "gt_any_15",
                "gt_any_5"
              ],
              "rows": [
                [
                  "true",
                  "false",
                  "true",
                  "false"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  2
                ],
                "md": "`> ALL` must beat every value: 25 beats 10 and 20 (true); 15 does not beat 20 (false)."
              },
              {
                "lines": [
                  3,
                  4
                ],
                "md": "`> ANY` must beat at least one value: 15 beats 10 (true); 5 beats neither (false)."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "WHERE EXISTS (SELECT 1 FROM … WHERE …)",
          "caption": "**Has at least one match**: Stops at the first match; the select list is irrelevant. Use it to ask 'is there at least one related row?', such as suppliers with an expensive product. The select list is irrelevant, so `SELECT 1` is the habit. Notes: [exists-not-exists](/notes/exists-not-exists)."
        },
        {
          "type": "example",
          "example": {
            "title": "Has at least one match: printed example",
            "lang": "sql",
            "code": "SELECT s.company_name FROM suppliers s WHERE EXISTS (SELECT 1 FROM products p WHERE p.supplier_id = s.supplier_id AND p.unit_price > 50);",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Suppliers of at least one product over 50. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 6 rows (company_name). First: (PB Knäckebröd AB) (Aux joyeux ecclésiastiques) (Leka Trading) ..."
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "WHERE NOT EXISTS (…)",
          "caption": "**Has no match**: NULL-safe anti-join; prefer it to NOT IN. Use it for 'has no related row': customers who never ordered. Prefer it to `NOT IN`, which breaks when the list contains a NULL. Notes: [exists-not-exists](/notes/exists-not-exists)."
        },
        {
          "type": "example",
          "example": {
            "title": "Has no match: printed example",
            "lang": "sql",
            "code": "SELECT customer_id FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id);",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** FISSA and PARIS. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 2 rows (customer_id). First: (FISSA) (PARIS)"
          }
        },
        {
          "type": "comparison",
          "title": "With orders = (1, NULL): customers 1, 2 and 3",
          "rowHeader": "Test",
          "columns": [
            {
              "title": "Customer 1"
            },
            {
              "title": "Customers 2 and 3"
            }
          ],
          "rows": [
            {
              "label": "id IN (list)",
              "cells": [
                "true",
                "NULL: not kept"
              ]
            },
            {
              "label": "EXISTS (...)",
              "cells": [
                "true",
                "false"
              ],
              "verdict": "good"
            },
            {
              "label": "id NOT IN (list)",
              "cells": [
                "false",
                "NULL: not kept"
              ],
              "verdict": "bad"
            },
            {
              "label": "NOT EXISTS (...)",
              "cells": [
                "false",
                "true: kept"
              ],
              "verdict": "good"
            }
          ],
          "note": "Run below in PGlite. Only the EXISTS forms always answer true or false."
        },
        {
          "type": "example",
          "example": {
            "title": "IN, EXISTS, NOT IN, NOT EXISTS with a NULL in the list",
            "lang": "sql",
            "setup": "CREATE TABLE customers (id int);\nCREATE TABLE orders (customer_id int);\nINSERT INTO customers VALUES (1), (2), (3);\nINSERT INTO orders VALUES (1), (NULL);",
            "code": "SELECT c.id,\n       c.id IN (SELECT customer_id FROM orders) AS in_result,\n       EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id) AS exists_result,\n       c.id NOT IN (SELECT customer_id FROM orders) AS not_in_result,\n       NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id) AS not_exists_result\nFROM customers c\nORDER BY c.id;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "id",
                "in_result",
                "exists_result",
                "not_in_result",
                "not_exists_result"
              ],
              "rows": [
                [
                  "1",
                  "true",
                  "true",
                  "false",
                  "false"
                ],
                [
                  "2",
                  null,
                  "false",
                  null,
                  "true"
                ],
                [
                  "3",
                  null,
                  "false",
                  null,
                  "true"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  2
                ],
                "md": "`IN` is true for customer 1, but for 2 and 3 it is NULL (unknown), not false, because the list holds a NULL."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "`EXISTS` is always a plain true or false."
              },
              {
                "lines": [
                  4,
                  4
                ],
                "md": "`NOT IN` is false for customer 1 but NULL for 2 and 3, so `WHERE ... NOT IN` keeps none of them."
              },
              {
                "lines": [
                  5,
                  5
                ],
                "md": "`NOT EXISTS` is true for 2 and 3: the NULL-safe anti-join."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "as-a-table",
      "heading": "A subquery used as a table",
      "kicker": "3",
      "tone": "result",
      "layout": "wide",
      "covers": [
        "Subquery in FROM"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "SELECT … FROM (SELECT …) AS t",
          "caption": "**Subquery in FROM**: A derived table needs an alias; use it to filter on aggregates or window results. Use it to filter on an aggregate or a window result, which `WHERE` cannot see directly. Give it an alias (`t`): PostgreSQL before 16 and most other databases require one, and PGlite (PostgreSQL 18.6) was checked to accept a missing alias. Notes: [scalar-subqueries](/notes/scalar-subqueries), [cte-vs-subquery](/notes/cte-vs-subquery)."
        },
        {
          "type": "example",
          "example": {
            "title": "Subquery in FROM: printed example",
            "lang": "sql",
            "code": "SELECT * FROM (SELECT customer_id, COUNT(*) AS n FROM orders GROUP BY customer_id) t WHERE n > 2 ORDER BY n DESC;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Customers with more than 2 orders. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 1 row (customer_id, n). First: (BONAP, 3)"
          }
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Derived table: build, then filter",
            "desc": "The inner SELECT groups orders into one row per customer, then the outer WHERE filters on the computed count.",
            "provenance": "conceptual",
            "direction": "right",
            "nodes": [
              {
                "id": "orders",
                "label": "orders",
                "shape": "db"
              },
              {
                "id": "inner",
                "label": "inner SELECT",
                "sub": "GROUP BY customer_id",
                "tone": "definition"
              },
              {
                "id": "t",
                "label": "t (n per customer)",
                "shape": "db",
                "tone": "result"
              },
              {
                "id": "outer",
                "label": "outer WHERE n > 2",
                "tone": "warning"
              }
            ],
            "edges": [
              {
                "from": "orders",
                "to": "inner"
              },
              {
                "from": "inner",
                "to": "t"
              },
              {
                "from": "t",
                "to": "outer"
              }
            ]
          }
        },
        {
          "type": "example",
          "example": {
            "title": "A derived table lets WHERE filter an aggregate",
            "lang": "sql",
            "setup": "CREATE TABLE orders (customer_id int);\nINSERT INTO orders VALUES (1), (1), (1), (2), (2), (3);",
            "code": "SELECT *\nFROM (SELECT customer_id, COUNT(*) AS n\n      FROM orders\n      GROUP BY customer_id) t\nWHERE n > 2\nORDER BY n DESC;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "customer_id",
                "n"
              ],
              "rows": [
                [
                  "1",
                  "3"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  4
                ],
                "md": "The inner query builds a temporary table `t` with one row per customer and its count. Name it with an alias."
              },
              {
                "lines": [
                  5,
                  5
                ],
                "md": "The outer `WHERE` can now filter the count: only customer 1 has more than 2 orders."
              }
            ]
          }
        }
      ]
    }
  ],
  "takeaways": [
    "A scalar subquery returns one row and one column; use it after a comparison operator.",
    "`IN (SELECT ...)` is a semi-join; `ANY` and `ALL` compare with some or every value.",
    "`EXISTS` stops at the first match and the select list does not matter.",
    "`NOT EXISTS` is the NULL-safe anti-join; `NOT IN` returns nothing if the list has a NULL.",
    "A correlated subquery refers to the outer row and, logically, runs per row.",
    "Give a derived table an alias (older PostgreSQL and other databases require one); use it to filter on aggregates or window results."
  ],
  "author": "B",
  "status": "published",
  "review": {
    "content": "passed",
    "visual": "passed",
    "reviewer": "HC",
    "notes": [
      "Content: passed. Printed examples re-run on Northwind match (25 rows above the average, top Côte de Blaye; 27 per-category; 22 IN; 6 EXISTS; FISSA/PARIS; BONAP 3; ALFKI 1997-08-08; 10 rows for > ALL). The NULL-in-list truth table is correct, and so is the alias note (optional since PostgreSQL 16).",
      "Visual: passed. e2e/dual-qa-c.spec.ts (C_KIND=shortcut) on preview dist-site-c at 390 and 1280 px, light and dark: no overflow, clipping, SVG overlap, contrast or console errors. PDF (src/test/dualQaPdfC.test.ts): 9 pages, every heading present, nothing outside the page, no overlaps, no blank pages."
    ]
  }
});
