import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten quick-reference version of content/shortcuts/joins.json (/shortcuts#sc-joins). */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "shortcut:joins",
  "sourceHash": "6f0141529e4b",
  "title": "JOINs shortcuts, by hand",
  "summary": "Every JOINs shortcut grouped by the rows you need: matching and unmatched rows, pairing tables in other ways, and filtering the optional side, each with its exact syntax, the printed Northwind example and its real result.",
  "sections": [
    {
      "id": "choose-a-join",
      "heading": "Choose a join by the rows you need",
      "kicker": "0",
      "layout": "wide",
      "covers": [],
      "blocks": [
        {
          "type": "callout",
          "tone": "definition",
          "title": "A join in one line",
          "md": "A join pairs rows of two tables by a condition. Which join you write decides what happens to rows that find **no partner**. The 10 shortcuts below are grouped by that decision."
        },
        {
          "type": "callout",
          "tone": "tip",
          "title": "What kind of commands these are",
          "md": "All 10 shortcuts on this sheet are **SQL** (PostgreSQL syntax), run in a SQL client or the practice editor. None is a Git, terminal or editor command, and none depends on the operating system, so there are no Windows/macOS key differences to learn here."
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Which rows must survive?",
            "desc": "Start from the rows you need: only matches use JOIN, every left row uses LEFT JOIN, only unmatched left rows use LEFT JOIN with IS NULL, both sides use FULL JOIN, every pairing uses CROSS JOIN.",
            "provenance": "conceptual",
            "direction": "right",
            "nodes": [
              {
                "id": "q",
                "label": "Which rows survive?",
                "shape": "diamond",
                "tone": "definition"
              },
              {
                "id": "inner",
                "label": "JOIN",
                "sub": "matched pairs only",
                "tone": "result"
              },
              {
                "id": "left",
                "label": "LEFT JOIN",
                "sub": "every row of a",
                "tone": "result"
              },
              {
                "id": "anti",
                "label": "LEFT JOIN + IS NULL",
                "sub": "a rows with no b",
                "tone": "warning"
              },
              {
                "id": "full",
                "label": "FULL JOIN",
                "sub": "unmatched on both sides",
                "tone": "advanced"
              },
              {
                "id": "cross",
                "label": "CROSS JOIN",
                "sub": "every pairing"
              }
            ],
            "edges": [
              {
                "from": "q",
                "to": "inner",
                "label": "matches"
              },
              {
                "from": "q",
                "to": "left",
                "label": "all of a"
              },
              {
                "from": "q",
                "to": "anti",
                "label": "a without b"
              },
              {
                "from": "q",
                "to": "full",
                "label": "all of both"
              },
              {
                "from": "q",
                "to": "cross",
                "label": "all pairs"
              }
            ]
          }
        },
        {
          "type": "example",
          "example": {
            "title": "The same two tables through four joins",
            "lang": "sql",
            "setup": "CREATE TABLE a (k int);\nCREATE TABLE b (k int);\nINSERT INTO a VALUES (1), (2), (3);\nINSERT INTO b VALUES (2), (3), (4);",
            "code": "SELECT 'inner' AS kind, a.k AS a_k, b.k AS b_k\nFROM a JOIN b ON b.k = a.k\nUNION ALL\nSELECT 'left', a.k, b.k\nFROM a LEFT JOIN b ON b.k = a.k\nUNION ALL\nSELECT 'anti', a.k, b.k\nFROM a LEFT JOIN b ON b.k = a.k\nWHERE b.k IS NULL\nUNION ALL\nSELECT 'full', a.k, b.k\nFROM a FULL JOIN b ON b.k = a.k\nORDER BY kind, a_k, b_k;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "kind",
                "a_k",
                "b_k"
              ],
              "rows": [
                [
                  "anti",
                  "1",
                  null
                ],
                [
                  "full",
                  "1",
                  null
                ],
                [
                  "full",
                  "2",
                  "2"
                ],
                [
                  "full",
                  "3",
                  "3"
                ],
                [
                  "full",
                  null,
                  "4"
                ],
                [
                  "inner",
                  "2",
                  "2"
                ],
                [
                  "inner",
                  "3",
                  "3"
                ],
                [
                  "left",
                  "1",
                  null
                ],
                [
                  "left",
                  "2",
                  "2"
                ],
                [
                  "left",
                  "3",
                  "3"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  2
                ],
                "md": "`JOIN` keeps only the pairs that match: keys 2 and 3."
              },
              {
                "lines": [
                  4,
                  5
                ],
                "md": "`LEFT JOIN` keeps all of `a`; key 1 has no partner so `b.k` is NULL."
              },
              {
                "lines": [
                  7,
                  9
                ],
                "md": "The anti-join is the LEFT JOIN plus `WHERE b.k IS NULL`: only key 1 survives."
              },
              {
                "lines": [
                  11,
                  12
                ],
                "md": "`FULL JOIN` adds the unmatched row of each side: `a` key 1 and `b` key 4."
              }
            ]
          }
        },
        {
          "type": "margin",
          "tone": "definition",
          "md": "RIGHT JOIN is the mirror of LEFT JOIN: swap the tables and write LEFT JOIN instead."
        }
      ]
    },
    {
      "id": "which-rows",
      "heading": "Which rows survive",
      "kicker": "1",
      "tone": "definition",
      "layout": "wide",
      "covers": [
        "Only matching rows",
        "Keep every left row",
        "Rows with no match",
        "Keep every right row",
        "Keep both sides"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "SELECT … FROM a JOIN b ON b.key = a.key",
          "caption": "**Only matching rows**: Returns pairs that match; rows without a partner disappear. Use it when only rows that have a partner matter, such as orders with their customer name. Notes: [inner-join](/notes/inner-join)."
        },
        {
          "type": "example",
          "example": {
            "title": "Only matching rows: printed example",
            "lang": "sql",
            "code": "SELECT o.order_id, c.company_name FROM orders o JOIN customers c ON c.customer_id = o.customer_id LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** 5 orders with their customer name. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (order_id, company_name). First: (10248, Alfreds Futterkiste) (10339, Alfreds Futterkiste) (10249, Ana Trujillo Emparedados) ... (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "SELECT … FROM a LEFT JOIN b ON b.key = a.key",
          "caption": "**Keep every left row**: Rows from a without a match get NULLs for b's columns. Use it to list every row of the main table even when the other side is empty, such as all customers including those who never ordered. The printed query sorts `o.order_id NULLS FIRST`, so the customers without orders come first. Notes: [left-join](/notes/left-join)."
        },
        {
          "type": "example",
          "example": {
            "title": "Keep every left row: printed example",
            "lang": "sql",
            "code": "SELECT c.customer_id, o.order_id FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id ORDER BY o.order_id NULLS FIRST LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Customers with their orders; FISSA and PARIS first with NULL order_id. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (customer_id, order_id). First: (FISSA, NULL) (PARIS, NULL) (ALFKI, 10248) ..."
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "LEFT JOIN b ON … WHERE b.key IS NULL",
          "caption": "**Rows with no match**: Anti-join: keeps left rows that found no partner. Use it to find what is missing: products never ordered, customers without orders. Test a column of `b` that can never be NULL otherwise, such as its key. `NOT EXISTS` and `EXCEPT` give the same answer. Notes: [left-join](/notes/left-join), [exists-not-exists](/notes/exists-not-exists)."
        },
        {
          "type": "example",
          "example": {
            "title": "Rows with no match: printed example",
            "lang": "sql",
            "code": "SELECT p.product_id, p.product_name FROM products p LEFT JOIN order_details od ON od.product_id = p.product_id WHERE od.product_id IS NULL;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Products 9 and 17. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 2 rows (product_id, product_name). First: (17, Alice Mutton) (9, Mishi Kobe Niku)"
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "FROM a RIGHT JOIN b ON …",
          "caption": "**Keep every right row**: Mirror of LEFT JOIN; usually rewritten as LEFT JOIN with tables swapped. Rarely written: swap the two tables and use LEFT JOIN so every query reads the same way. Notes: [right-join](/notes/right-join)."
        },
        {
          "type": "example",
          "example": {
            "title": "Keep every right row: printed example",
            "lang": "sql",
            "code": "SELECT o.order_id, e.first_name FROM orders o RIGHT JOIN employees e ON e.employee_id = o.employee_id LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Employees with their orders. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (order_id, first_name). First: (10248, Nancy) (10257, Nancy) (10266, Nancy) ... (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "FROM a FULL JOIN b ON …",
          "caption": "**Keep both sides**: Matched pairs plus unmatched rows from each side, padded with NULLs. Use it to reconcile two tables and see what is unique to each side. The printed query filters the result to the unmatched rows only. Notes: [full-outer-join](/notes/full-outer-join)."
        },
        {
          "type": "example",
          "example": {
            "title": "Keep both sides: printed example",
            "lang": "sql",
            "code": "SELECT e.employee_id, o.order_id FROM employees e FULL JOIN orders o ON o.employee_id = e.employee_id WHERE e.employee_id IS NULL OR o.order_id IS NULL;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** The order with no employee (and any employee with no orders). **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 2 rows (employee_id, order_id). First: (NULL, 10347) (5, NULL)"
          }
        },
        {
          "type": "comparison",
          "title": "Which rows each join keeps",
          "rowHeader": "Join",
          "columns": [
            {
              "title": "Matched pairs",
              "tone": "result"
            },
            {
              "title": "Unmatched a rows"
            },
            {
              "title": "Unmatched b rows"
            }
          ],
          "rows": [
            {
              "label": "JOIN",
              "cells": [
                "kept",
                "dropped",
                "dropped"
              ]
            },
            {
              "label": "LEFT JOIN",
              "cells": [
                "kept",
                "kept, b columns NULL",
                "dropped"
              ]
            },
            {
              "label": "RIGHT JOIN",
              "cells": [
                "kept",
                "dropped",
                "kept, a columns NULL"
              ]
            },
            {
              "label": "FULL JOIN",
              "cells": [
                "kept",
                "kept, b columns NULL",
                "kept, a columns NULL"
              ]
            }
          ],
          "note": "Checked in PGlite above: with a = {1,2,3} and b = {2,3,4}, JOIN gives 2 rows, LEFT 3, FULL 4."
        }
      ]
    },
    {
      "id": "other-pairings",
      "heading": "Pair tables in other ways",
      "kicker": "2",
      "tone": "advanced",
      "layout": "wide",
      "covers": [
        "Every combination",
        "Join a table to itself",
        "Chain several tables",
        "Join on same-named column"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "FROM a CROSS JOIN b",
          "caption": "**Every combination**: Cartesian product: rows(a) × rows(b). No ON clause. Use it to build every combination, such as a calendar crossed with a list of products. It has no ON clause and returns rows(a) x rows(b), so check both sizes first. Shippers (3) x categories (8) is 24 rows here. Notes: [cross-join](/notes/cross-join)."
        },
        {
          "type": "example",
          "example": {
            "title": "Every combination: printed example",
            "lang": "sql",
            "code": "SELECT s.company_name AS shipper, c.category_name FROM shippers s CROSS JOIN categories c LIMIT 6;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Shipper/category pairs. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 6 rows (shipper, category_name). First: (Speedy Express, Beverages) (United Package, Beverages) (Federal Shipping, Beverages) ... (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        },
        {
          "type": "example",
          "example": {
            "title": "CROSS JOIN: rows(a) x rows(b)",
            "lang": "sql",
            "setup": "CREATE TABLE a (n int);\nCREATE TABLE b (s text);\nINSERT INTO a VALUES (1), (2);\nINSERT INTO b VALUES ('x'), ('y'), ('z');",
            "code": "SELECT a.n, b.s\nFROM a CROSS JOIN b\nORDER BY a.n, b.s;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "n",
                "s"
              ],
              "rows": [
                [
                  "1",
                  "x"
                ],
                [
                  "1",
                  "y"
                ],
                [
                  "1",
                  "z"
                ],
                [
                  "2",
                  "x"
                ],
                [
                  "2",
                  "y"
                ],
                [
                  "2",
                  "z"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  2
                ],
                "md": "2 rows x 3 rows = 6 pairs, with no `ON` clause."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "FROM t a JOIN t b ON b.parent = a.id",
          "caption": "**Join a table to itself**: Two aliases give the table two roles, e.g. employee and manager. Use it for hierarchies stored in one table: employee and manager, or category and parent. LEFT JOIN keeps the employee at the top, who has no manager. Notes: [self-join](/notes/self-join)."
        },
        {
          "type": "example",
          "example": {
            "title": "Join a table to itself: printed example",
            "lang": "sql",
            "code": "SELECT e.first_name AS employee, m.first_name AS manager FROM employees e LEFT JOIN employees m ON m.employee_id = e.reports_to;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Each employee with their manager's first name. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 9 rows (employee, manager). First: (Nancy, Andrew) (Andrew, NULL) (Janet, Andrew) ..."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "Self join: employee and manager",
            "lang": "sql",
            "setup": "CREATE TABLE emp (id int, name text, reports_to int);\nINSERT INTO emp VALUES (1, 'Ada', NULL), (2, 'Bo', 1), (3, 'Cy', 1), (4, 'Di', 2);",
            "code": "SELECT e.name AS employee, m.name AS manager\nFROM emp e\nLEFT JOIN emp m ON m.id = e.reports_to\nORDER BY e.id;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "employee",
                "manager"
              ],
              "rows": [
                [
                  "Ada",
                  null
                ],
                [
                  "Bo",
                  "Ada"
                ],
                [
                  "Cy",
                  "Ada"
                ],
                [
                  "Di",
                  "Bo"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  2
                ],
                "md": "`e` plays the employee role."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "`m` plays the manager role; LEFT JOIN keeps Ada, who has no manager (NULL)."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "FROM a JOIN b ON … JOIN c ON …",
          "caption": "**Chain several tables**: Each JOIN adds one table; follow foreign keys step by step. Follow the foreign keys: order line, then product, then category. Add one JOIN at a time and check the row count after each. Notes: [multiple-joins](/notes/multiple-joins)."
        },
        {
          "type": "example",
          "example": {
            "title": "Chain several tables: printed example",
            "lang": "sql",
            "code": "SELECT c.category_name, p.product_name, od.quantity FROM order_details od JOIN products p ON p.product_id = od.product_id JOIN categories c ON c.category_id = p.category_id LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** 5 order lines with product and category names. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (category_name, product_name, quantity). First: (Beverages, Chai, 33) (Beverages, Chai, 39) (Beverages, Chang, 40) ... (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Chain: order line to category",
            "desc": "order_details joins products on product_id, then products joins categories on category_id.",
            "provenance": "conceptual",
            "direction": "right",
            "nodes": [
              {
                "id": "od",
                "label": "order_details",
                "sub": "quantity",
                "shape": "db"
              },
              {
                "id": "p",
                "label": "products",
                "sub": "product_name",
                "shape": "db"
              },
              {
                "id": "c",
                "label": "categories",
                "sub": "category_name",
                "shape": "db"
              },
              {
                "id": "out",
                "label": "5 rows",
                "sub": "category, product, quantity",
                "tone": "result",
                "shape": "pill"
              }
            ],
            "edges": [
              {
                "from": "od",
                "to": "p",
                "label": "product_id"
              },
              {
                "from": "p",
                "to": "c",
                "label": "category_id"
              },
              {
                "from": "c",
                "to": "out"
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "FROM a JOIN b USING (key)",
          "caption": "**Join on same-named column**: USING merges the key into one output column. Use it when both tables name the key identically; it shortens the ON clause. The key appears once in `SELECT *`; with ON it appears twice. Notes: [inner-join](/notes/inner-join)."
        },
        {
          "type": "example",
          "example": {
            "title": "Join on same-named column: printed example",
            "lang": "sql",
            "code": "SELECT order_id, product_id, quantity, product_name FROM order_details JOIN products USING (product_id) LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** 5 order lines with product names. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (order_id, product_id, quantity, product_name). First: (10311, 1, 33, Chai) (10318, 1, 39, Chai) (10319, 2, 40, Chang) ... (No ORDER BY: row order is not guaranteed, so your first rows may differ.)"
          }
        },
        {
          "type": "example",
          "example": {
            "title": "USING merges the key column",
            "lang": "sql",
            "setup": "CREATE TABLE a (k int, x text);\nCREATE TABLE b (k int, y text);\nINSERT INTO a VALUES (1, 'a1'), (2, 'a2');\nINSERT INTO b VALUES (2, 'b2'), (3, 'b3');",
            "code": "SELECT * FROM a JOIN b USING (k);",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "k",
                "x",
                "y"
              ],
              "rows": [
                [
                  "2",
                  "a2",
                  "b2"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  1
                ],
                "md": "The output has one `k` column, then `x`, then `y`. With `ON b.k = a.k` you would get two separate `k` columns."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "optional-side",
      "heading": "Filter the optional side",
      "kicker": "3",
      "tone": "warning",
      "layout": "wide",
      "covers": [
        "Filter the optional side"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "LEFT JOIN b ON b.key = a.key AND b.col = x",
          "caption": "**Filter the optional side**: Conditions on the right table belong in ON; in WHERE they turn the LEFT JOIN into an inner join. Use it to count or list only the matching rows of the optional table while keeping every row of the main one. Zero counts survive only because the condition is in ON. Notes: [left-join](/notes/left-join), [join-cardinality](/notes/join-cardinality)."
        },
        {
          "type": "example",
          "example": {
            "title": "Filter the optional side: printed example",
            "lang": "sql",
            "code": "SELECT c.customer_id, COUNT(o.order_id) AS heavy_orders FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id AND o.freight > 100 GROUP BY c.customer_id ORDER BY heavy_orders LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Customers with their count of high-freight orders, zeros included. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (customer_id, heavy_orders). First: (MORGK, 0) (LONEP, 0) (TOMSP, 0) ..."
          }
        },
        {
          "type": "compare",
          "left": {
            "title": "In ON: keeps every customer",
            "tone": "result",
            "blocks": [
              {
                "type": "code",
                "lang": "sql",
                "code": "LEFT JOIN b ON b.key = a.key AND b.col = x"
              }
            ]
          },
          "right": {
            "title": "In WHERE: inner join in disguise",
            "tone": "warning",
            "blocks": [
              {
                "type": "code",
                "lang": "sql",
                "code": "LEFT JOIN b ON b.key = a.key WHERE b.col = x"
              }
            ]
          },
          "verdict": "Verified below in PGlite: ON gives Ann 1, Bob 0, Cy 0; WHERE gives only Ann. The WHERE test is never true for a NULL row, so unmatched left rows vanish."
        },
        {
          "type": "example",
          "example": {
            "title": "Right-table condition in ON versus WHERE",
            "lang": "sql",
            "setup": "CREATE TABLE customers (id int, name text);\nCREATE TABLE orders (id int, customer_id int, freight int);\nINSERT INTO customers VALUES (1, 'Ann'), (2, 'Bob'), (3, 'Cy');\nINSERT INTO orders VALUES (1, 1, 150), (2, 1, 20), (3, 2, 30);",
            "code": "SELECT 'on' AS filter, c.name, COUNT(o.id) AS heavy\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.id AND o.freight > 100\nGROUP BY c.name\nUNION ALL\nSELECT 'where', c.name, COUNT(o.id)\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.id\nWHERE o.freight > 100\nGROUP BY c.name\nORDER BY filter, name;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "filter",
                "name",
                "heavy"
              ],
              "rows": [
                [
                  "on",
                  "Ann",
                  "1"
                ],
                [
                  "on",
                  "Bob",
                  "0"
                ],
                [
                  "on",
                  "Cy",
                  "0"
                ],
                [
                  "where",
                  "Ann",
                  "1"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  3,
                  3
                ],
                "md": "Condition in `ON`: it only decides which orders match, so Bob and Cy stay with a count of 0."
              },
              {
                "lines": [
                  9,
                  9
                ],
                "md": "Condition in `WHERE`: it runs after the join and drops every row whose `o.freight` is NULL or small, so the LEFT JOIN behaves like an inner join."
              }
            ]
          }
        }
      ]
    }
  ],
  "takeaways": [
    "JOIN keeps matched pairs only; LEFT JOIN keeps every left row, padding b with NULLs.",
    "Anti-join: `LEFT JOIN b ON ... WHERE b.key IS NULL` returns the left rows with no partner.",
    "RIGHT JOIN is LEFT JOIN with the tables swapped; FULL JOIN keeps unmatched rows of both sides.",
    "CROSS JOIN has no ON clause and returns rows(a) x rows(b).",
    "Self join: one table, two aliases. USING (key) merges the key into one output column.",
    "A condition on the optional table belongs in ON; in WHERE it turns the LEFT JOIN into an inner join."
  ],
  "author": "B",
  "status": "published",
  "review": {
    "content": "passed",
    "visual": "passed",
    "reviewer": "HC",
    "notes": [
      "Content: passed. All 10 printed examples re-run on Northwind match (10248 Alfreds; FISSA/PARIS NULL first; products 17 and 9; Nancy 10248/10257; NULL 10347 and employee 5; 3 shippers x 8 categories; self join 9 rows; USING 10311 Chai). The ON-versus-WHERE and four-join examples are correct. Observation only: the heavy_orders query sorts on many tied zeros, so its first rows can differ.",
      "Visual: passed. e2e/dual-qa-c.spec.ts (C_KIND=shortcut) on preview dist-site-c at 390 and 1280 px, light and dark: no overflow, clipping, SVG overlap, contrast or console errors. PDF (src/test/dualQaPdfC.test.ts): 10 pages, every heading present, nothing outside the page, no overlaps, no blank pages. Engine-wide only: at 390 px the 5-branch 'Which rows survive?' flow wraps, and the 'all pairs' edge runs past FULL JOIN into CROSS JOIN, so it reads less clearly than at 1280 px (layout engine, not this note)."
    ]
  }
});
