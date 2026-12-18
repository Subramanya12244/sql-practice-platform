import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten quick-reference version of content/shortcuts/window-functions.json (/shortcuts#sc-window-functions). */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "shortcut:window-functions",
  "sourceHash": "bf9a50af80fd",
  "title": "Window functions shortcuts, by hand",
  "summary": "Every Window functions shortcut grouped by task: numbering, ranking and bucketing, restarting per group, running and moving totals, and looking at neighbouring rows or the whole set, each with its exact syntax, the printed Northwind example and its real result.",
  "sections": [
    {
      "id": "window-anatomy",
      "heading": "Anatomy of a window",
      "kicker": "0",
      "layout": "wide",
      "covers": [],
      "blocks": [
        {
          "type": "callout",
          "tone": "definition",
          "title": "A window function in one line",
          "md": "A window function computes a value **for every row** from a set of related rows (its window), without collapsing the rows the way `GROUP BY` does. The 10 shortcuts below are grouped by what the window does."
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
            "title": "The pieces of OVER (...)",
            "desc": "Rows are optionally split by PARTITION BY, ordered by ORDER BY, narrowed to a frame, and the function then produces one value for every row.",
            "provenance": "conceptual",
            "direction": "right",
            "nodes": [
              {
                "id": "rows",
                "label": "all rows",
                "shape": "db"
              },
              {
                "id": "part",
                "label": "PARTITION BY g",
                "sub": "restart per group (optional)",
                "tone": "definition"
              },
              {
                "id": "ord",
                "label": "ORDER BY col",
                "sub": "order inside the group",
                "tone": "advanced"
              },
              {
                "id": "frame",
                "label": "ROWS BETWEEN ...",
                "sub": "which rows count",
                "tone": "warning"
              },
              {
                "id": "fn",
                "label": "fn() value per row",
                "sub": "no rows are lost",
                "tone": "result",
                "shape": "pill"
              }
            ],
            "edges": [
              {
                "from": "rows",
                "to": "part"
              },
              {
                "from": "part",
                "to": "ord"
              },
              {
                "from": "ord",
                "to": "frame"
              },
              {
                "from": "frame",
                "to": "fn"
              }
            ]
          }
        },
        {
          "type": "comparison",
          "title": "GROUP BY versus a window",
          "rowHeader": "",
          "columns": [
            {
              "title": "GROUP BY",
              "tone": "warning"
            },
            {
              "title": "OVER (...)",
              "tone": "result"
            }
          ],
          "rows": [
            {
              "label": "Rows returned",
              "cells": [
                "one per group",
                "every input row"
              ]
            },
            {
              "label": "Other columns",
              "cells": [
                "only grouped or aggregated",
                "all stay available"
              ]
            },
            {
              "label": "Filter its result",
              "cells": [
                "`HAVING`",
                "an outer query: `WHERE` cannot see it"
              ]
            }
          ]
        }
      ]
    },
    {
      "id": "number-rank",
      "heading": "Number, rank and bucket",
      "kicker": "1",
      "tone": "definition",
      "layout": "wide",
      "covers": [
        "Number rows",
        "Rank with ties",
        "Split into buckets"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "ROW_NUMBER() OVER (ORDER BY col)",
          "caption": "**Number rows**: Unique sequential numbers; ties get different numbers. Use it for a unique position or to pick one row per group. Ties get different numbers in an arbitrary order unless you add a tie-breaker to ORDER BY. Notes: [row-number](/notes/row-number)."
        },
        {
          "type": "example",
          "example": {
            "title": "Number rows: printed example",
            "lang": "sql",
            "code": "SELECT product_name, unit_price, ROW_NUMBER() OVER (ORDER BY unit_price DESC) AS rn FROM products LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Top 5 products numbered 1 to 5. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (product_name, unit_price, rn). First: (Côte de Blaye, 263.50, 1) (Thüringer Rostbratwurst, 123.79, 2) (Mishi Kobe Niku, 97.00, 3) ..."
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "RANK() / DENSE_RANK() OVER (ORDER BY col)",
          "caption": "**Rank with ties**: RANK leaves gaps after ties, DENSE_RANK does not. Use RANK for competition-style positions and DENSE_RANK when you want no gaps. In the printed top-10 no prices tie, so both columns are identical; the PGlite example below has a tie. The printed query reuses the window with `WINDOW w AS (...)`. Notes: [rank](/notes/rank), [dense-rank](/notes/dense-rank)."
        },
        {
          "type": "example",
          "example": {
            "title": "Rank with ties: printed example",
            "lang": "sql",
            "code": "SELECT product_name, unit_price, RANK() OVER w AS rnk, DENSE_RANK() OVER w AS dense FROM products WINDOW w AS (ORDER BY unit_price DESC) LIMIT 10;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Top 10 products with both rankings. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 10 rows (product_name, unit_price, rnk, dense). First: (Côte de Blaye, 263.50, 1, 1) (Thüringer Rostbratwurst, 123.79, 2, 2) (Mishi Kobe Niku, 97.00, 3, 3) ..."
          }
        },
        {
          "type": "comparison",
          "title": "Scores 100, 90, 90, 80",
          "rowHeader": "Function",
          "columns": [
            {
              "title": "Ann (100)"
            },
            {
              "title": "Bo (90)"
            },
            {
              "title": "Cy (90)"
            },
            {
              "title": "Di (80)"
            }
          ],
          "rows": [
            {
              "label": "ROW_NUMBER()",
              "cells": [
                "1",
                "2",
                "3",
                "4"
              ]
            },
            {
              "label": "RANK()",
              "cells": [
                "1",
                "2",
                "2",
                "4: gap"
              ],
              "verdict": "neutral"
            },
            {
              "label": "DENSE_RANK()",
              "cells": [
                "1",
                "2",
                "2",
                "3: no gap"
              ],
              "verdict": "good"
            }
          ],
          "note": "Verified in PGlite below (Bo before Cy only because of the name tie-breaker)."
        },
        {
          "type": "example",
          "example": {
            "title": "ROW_NUMBER, RANK and DENSE_RANK with a tie",
            "lang": "sql",
            "setup": "CREATE TABLE scores (name text, pts int);\nINSERT INTO scores VALUES ('Ann', 100), ('Bo', 90), ('Cy', 90), ('Di', 80);",
            "code": "SELECT name, pts,\n       ROW_NUMBER() OVER (ORDER BY pts DESC, name) AS row_num,\n       RANK() OVER (ORDER BY pts DESC) AS rnk,\n       DENSE_RANK() OVER (ORDER BY pts DESC) AS dense\nFROM scores\nORDER BY row_num;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "name",
                "pts",
                "row_num",
                "rnk",
                "dense"
              ],
              "rows": [
                [
                  "Ann",
                  "100",
                  "1",
                  "1",
                  "1"
                ],
                [
                  "Bo",
                  "90",
                  "2",
                  "2",
                  "2"
                ],
                [
                  "Cy",
                  "90",
                  "3",
                  "2",
                  "2"
                ],
                [
                  "Di",
                  "80",
                  "4",
                  "4",
                  "3"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  2
                ],
                "md": "`ROW_NUMBER` never repeats: Bo and Cy are tied on points, so the extra `name` decides who is 2 and who is 3."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "`RANK` gives the tied rows the same rank (2, 2) and then skips: Di is 4."
              },
              {
                "lines": [
                  4,
                  4
                ],
                "md": "`DENSE_RANK` gives the tied rows the same rank and does not skip: Di is 3."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "NTILE(4) OVER (ORDER BY col)",
          "caption": "**Split into buckets**: Assigns quartiles (or any n buckets) of near-equal size. Use it for quartiles, deciles or any n equal-sized groups. When the rows do not divide evenly, the first buckets get one extra row. Notes: [over](/notes/over), [window-order-by](/notes/window-order-by)."
        },
        {
          "type": "example",
          "example": {
            "title": "Split into buckets: printed example",
            "lang": "sql",
            "code": "SELECT product_name, unit_price, NTILE(4) OVER (ORDER BY unit_price) AS quartile FROM products LIMIT 8;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** 8 cheapest products with their price quartile. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 8 rows (product_name, unit_price, quartile). First: (Geitost, 2.50, 1) (Guaraná Fantástica, 4.50, 1) (Konbu, 6.00, 1) ..."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "NTILE: near-equal buckets",
            "lang": "sql",
            "code": "SELECT id, NTILE(4) OVER (ORDER BY id) AS quartile\nFROM generate_series(1, 6) AS id\nORDER BY id;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "id",
                "quartile"
              ],
              "rows": [
                [
                  "1",
                  "1"
                ],
                [
                  "2",
                  "1"
                ],
                [
                  "3",
                  "2"
                ],
                [
                  "4",
                  "2"
                ],
                [
                  "5",
                  "3"
                ],
                [
                  "6",
                  "4"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  1
                ],
                "md": "6 rows cannot split evenly into 4 buckets, so the first two buckets get 2 rows and the last two get 1: 1, 1, 2, 2, 3, 4."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "per-group",
      "heading": "Restart per group",
      "kicker": "2",
      "tone": "result",
      "layout": "wide",
      "covers": [
        "Restart per group",
        "Top N per group"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "fn() OVER (PARTITION BY g ORDER BY col)",
          "caption": "**Restart per group**: Computes the window separately for each group, keeping every row. Use it to rank, number or total within each category, customer or region. In the printed top 10 of category 1, four products tie at 18.00 and all get rank 4; the next gets 8. Notes: [partition-by](/notes/partition-by), [ranking-within-groups](/notes/ranking-within-groups)."
        },
        {
          "type": "example",
          "example": {
            "title": "Restart per group: printed example",
            "lang": "sql",
            "code": "SELECT category_id, product_name, unit_price, RANK() OVER (PARTITION BY category_id ORDER BY unit_price DESC) AS rank_in_cat FROM products ORDER BY category_id, rank_in_cat LIMIT 10;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Products ranked within their category. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 10 rows (category_id, product_name, unit_price, rank_in_cat). First: (1, Côte de Blaye, 263.50, 1) (1, Ipoh Coffee, 46.00, 2) (1, Chang, 19.00, 3) ..."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "PARTITION BY restarts the ranking per group",
            "lang": "sql",
            "setup": "CREATE TABLE sales (region text, rep text, amt int);\nINSERT INTO sales VALUES ('N', 'a', 5), ('N', 'b', 3), ('N', 'c', 3), ('S', 'd', 7), ('S', 'e', 1);",
            "code": "SELECT region, rep, amt,\n       RANK() OVER (PARTITION BY region ORDER BY amt DESC) AS rank_in_region\nFROM sales\nORDER BY region, rank_in_region, rep;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "region",
                "rep",
                "amt",
                "rank_in_region"
              ],
              "rows": [
                [
                  "N",
                  "a",
                  "5",
                  "1"
                ],
                [
                  "N",
                  "b",
                  "3",
                  "2"
                ],
                [
                  "N",
                  "c",
                  "3",
                  "2"
                ],
                [
                  "S",
                  "d",
                  "7",
                  "1"
                ],
                [
                  "S",
                  "e",
                  "1",
                  "2"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  2
                ],
                "md": "Each region is ranked on its own, so both regions have a rank 1. Every input row is still in the output: a window function does not collapse rows."
              },
              {
                "lines": [
                  2,
                  2
                ],
                "md": "Within N, `b` and `c` tie on 3, so both get rank 2."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "WHERE rn <= N on ROW_NUMBER() OVER (PARTITION BY g ORDER BY …)",
          "caption": "**Top N per group**: Filter window results in an outer query; WHERE cannot see them directly. Rank inside a subquery, then filter the rank outside. Use `ROW_NUMBER` for exactly N rows, or `RANK` if ties may share a place. Notes: [row-number](/notes/row-number), [ranking-within-groups](/notes/ranking-within-groups)."
        },
        {
          "type": "example",
          "example": {
            "title": "Top N per group: printed example",
            "lang": "sql",
            "code": "SELECT * FROM (SELECT category_id, product_name, unit_price, ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY unit_price DESC) AS rn FROM products) t WHERE rn <= 2;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Two most expensive products per category. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 16 rows (category_id, product_name, unit_price, rn). First: (1, Côte de Blaye, 263.50, 1) (1, Ipoh Coffee, 46.00, 2) (2, Vegie-spread, 43.90, 1) ..."
          }
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Top N per group, in two steps",
            "desc": "The inner query numbers rows within each group with ROW_NUMBER and PARTITION BY; the outer query keeps only the rows whose number is at most N.",
            "provenance": "conceptual",
            "direction": "right",
            "nodes": [
              {
                "id": "t",
                "label": "products",
                "shape": "db"
              },
              {
                "id": "inner",
                "label": "inner: ROW_NUMBER()",
                "sub": "PARTITION BY category_id",
                "tone": "definition"
              },
              {
                "id": "outer",
                "label": "outer: WHERE rn <= N",
                "sub": "windows can't be in WHERE",
                "tone": "warning"
              },
              {
                "id": "out",
                "label": "top N per group",
                "tone": "result",
                "shape": "pill"
              }
            ],
            "edges": [
              {
                "from": "t",
                "to": "inner"
              },
              {
                "from": "inner",
                "to": "outer",
                "label": "rn column"
              },
              {
                "from": "outer",
                "to": "out"
              }
            ]
          }
        },
        {
          "type": "example",
          "example": {
            "title": "Top 2 per group: rank in a subquery, filter outside",
            "lang": "sql",
            "setup": "CREATE TABLE sales (region text, rep text, amt int);\nINSERT INTO sales VALUES ('N', 'a', 5), ('N', 'b', 3), ('N', 'c', 3), ('S', 'd', 7), ('S', 'e', 1);",
            "code": "SELECT *\nFROM (SELECT region, rep, amt,\n             ROW_NUMBER() OVER (PARTITION BY region ORDER BY amt DESC, rep) AS rn\n      FROM sales) t\nWHERE rn <= 2\nORDER BY region, rn;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "region",
                "rep",
                "amt",
                "rn"
              ],
              "rows": [
                [
                  "N",
                  "a",
                  "5",
                  "1"
                ],
                [
                  "N",
                  "b",
                  "3",
                  "2"
                ],
                [
                  "S",
                  "d",
                  "7",
                  "1"
                ],
                [
                  "S",
                  "e",
                  "1",
                  "2"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  4
                ],
                "md": "The inner query numbers the reps inside each region, best first; `rep` breaks the tie between `b` and `c`."
              },
              {
                "lines": [
                  5,
                  5
                ],
                "md": "The outer `WHERE rn <= 2` keeps two per region. Writing the window function directly in `WHERE` fails: PostgreSQL says \"window functions are not allowed in WHERE\"."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "running-moving",
      "heading": "Running and moving totals",
      "kicker": "3",
      "tone": "advanced",
      "layout": "wide",
      "covers": [
        "Running total",
        "Moving average"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "SUM(col) OVER (ORDER BY k ROWS UNBOUNDED PRECEDING)",
          "caption": "**Running total**: Cumulative sum up to the current row. Use it for cumulative totals such as year-to-date sales. Spell out `ROWS`: the default frame is `RANGE`, which treats rows with equal ORDER BY values as one step. Notes: [running-totals](/notes/running-totals)."
        },
        {
          "type": "example",
          "example": {
            "title": "Running total: printed example",
            "lang": "sql",
            "code": "SELECT order_id, freight, SUM(freight) OVER (ORDER BY order_id ROWS UNBOUNDED PRECEDING) AS running FROM orders LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** First 5 orders with cumulative freight. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (order_id, freight, running). First: (10248, 129.69, 129.69) (10249, 9.88, 139.57) (10250, 58.63, 198.20) ..."
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "AVG(col) OVER (ORDER BY k ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)",
          "caption": "**Moving average**: Average of the current and previous two rows. Use it to smooth a series: this row and the two before it. The first rows average fewer than 3 values. Notes: [moving-averages](/notes/moving-averages)."
        },
        {
          "type": "example",
          "example": {
            "title": "Moving average: printed example",
            "lang": "sql",
            "code": "SELECT order_id, freight, ROUND(AVG(freight) OVER (ORDER BY order_id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 2) AS avg3 FROM orders LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** First 5 orders with a 3-row moving average. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (order_id, freight, avg3). First: (10248, 129.69, 129.69) (10249, 9.88, 69.79) (10250, 58.63, 66.07) ..."
          }
        },
        {
          "type": "transform",
          "inputs": [
            {
              "type": "table",
              "columns": [
                "id",
                "v"
              ],
              "rows": [
                [
                  1,
                  10
                ],
                [
                  2,
                  20
                ],
                [
                  3,
                  30
                ],
                [
                  4,
                  40
                ]
              ],
              "highlightRows": [
                1,
                2,
                3
              ]
            }
          ],
          "op": "AVG(v) OVER (ORDER BY id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)",
          "opLang": "sql",
          "output": {
            "type": "table",
            "columns": [
              "id",
              "v",
              "avg3"
            ],
            "rows": [
              [
                1,
                10,
                "10.00"
              ],
              [
                2,
                20,
                "15.00"
              ],
              [
                3,
                30,
                "20.00"
              ],
              [
                4,
                40,
                "30.00"
              ]
            ],
            "highlightRows": [
              3
            ]
          },
          "caption": "For row 4 the frame is the highlighted rows 2, 3 and 4: (20 + 30 + 40) / 3 = 30. Same data as the PGlite example below, which was executed."
        },
        {
          "type": "example",
          "example": {
            "title": "Running total and 3-row moving average",
            "lang": "sql",
            "setup": "CREATE TABLE nums (id int, v int);\nINSERT INTO nums VALUES (1, 10), (2, 20), (3, 30), (4, 40);",
            "code": "SELECT id, v,\n       SUM(v) OVER (ORDER BY id ROWS UNBOUNDED PRECEDING) AS running,\n       ROUND(AVG(v) OVER (ORDER BY id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 2) AS avg3\nFROM nums\nORDER BY id;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "id",
                "v",
                "running",
                "avg3"
              ],
              "rows": [
                [
                  "1",
                  "10",
                  "10",
                  "10.00"
                ],
                [
                  "2",
                  "20",
                  "30",
                  "15.00"
                ],
                [
                  "3",
                  "30",
                  "60",
                  "20.00"
                ],
                [
                  "4",
                  "40",
                  "100",
                  "30.00"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  2
                ],
                "md": "Frame = from the first row up to the current row: 10, 30, 60, 100."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "Frame = the current row and the two before it. Row 1 and 2 have fewer rows available, so row 2 averages 10 and 20 (15.00); row 4 averages 20, 30, 40 (30.00)."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "look-around",
      "heading": "Look around the current row",
      "kicker": "4",
      "tone": "warning",
      "layout": "wide",
      "covers": [
        "Previous / next row",
        "First/last in window",
        "Share of total"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "LAG(col) OVER (ORDER BY k), LEAD(col) OVER (…)",
          "caption": "**Previous / next row**: Reads a neighbouring row; NULL (or a default) at the edges. Use it to compare a row with the one before or after it, such as day-over-day change. The first row's previous value is NULL. Notes: [lag](/notes/lag), [lead](/notes/lead)."
        },
        {
          "type": "example",
          "example": {
            "title": "Previous / next row: printed example",
            "lang": "sql",
            "code": "SELECT order_id, order_date, LAG(order_date) OVER (ORDER BY order_id) AS prev_date, LEAD(order_date) OVER (ORDER BY order_id) AS next_date FROM orders LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Orders with the previous and next order date. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (order_id, order_date, prev_date, next_date). First: (10248, 1996-01-01, NULL, 1997-02-02) (10249, 1997-02-02, 1996-01-01, 1998-03-03) (10250, 1998-03-03, 1997-02-02, 1996-04-04) ..."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "LAG and LEAD at the edges",
            "lang": "sql",
            "setup": "CREATE TABLE nums (id int, v int);\nINSERT INTO nums VALUES (1, 10), (2, 20), (3, 30), (4, 40);",
            "code": "SELECT id, v,\n       LAG(v) OVER (ORDER BY id) AS prev,\n       LEAD(v) OVER (ORDER BY id) AS next,\n       LAG(v, 1, 0) OVER (ORDER BY id) AS prev_or_0,\n       v - LAG(v) OVER (ORDER BY id) AS diff\nFROM nums\nORDER BY id;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "id",
                "v",
                "prev",
                "next",
                "prev_or_0",
                "diff"
              ],
              "rows": [
                [
                  "1",
                  "10",
                  null,
                  "20",
                  "0",
                  null
                ],
                [
                  "2",
                  "20",
                  "10",
                  "30",
                  "10",
                  "10"
                ],
                [
                  "3",
                  "30",
                  "20",
                  "40",
                  "20",
                  "10"
                ],
                [
                  "4",
                  "40",
                  "30",
                  null,
                  "30",
                  "10"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  3
                ],
                "md": "`LAG` reads the previous row, `LEAD` the next. The first row has no previous and the last has no next: NULL."
              },
              {
                "lines": [
                  4,
                  4
                ],
                "md": "The third argument is the default used at the edge: 0 instead of NULL."
              },
              {
                "lines": [
                  5,
                  5
                ],
                "md": "Subtracting the previous value gives the change per row; the first row has none (NULL)."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "FIRST_VALUE(col) OVER w, LAST_VALUE(col) OVER (… ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING)",
          "caption": "**First/last in window**: LAST_VALUE needs a full frame; the default frame ends at the current row. Use it to bring the first or last value of a partition onto every row. The printed query uses `SELECT DISTINCT` to collapse the repeated rows to one per category. Notes: [first-value](/notes/first-value), [last-value](/notes/last-value)."
        },
        {
          "type": "example",
          "example": {
            "title": "First/last in window: printed example",
            "lang": "sql",
            "code": "SELECT DISTINCT category_id, FIRST_VALUE(product_name) OVER w AS cheapest, LAST_VALUE(product_name) OVER w AS priciest FROM products WINDOW w AS (PARTITION BY category_id ORDER BY unit_price ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) ORDER BY category_id;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Cheapest and priciest product per category. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 8 rows (category_id, cheapest, priciest). First: (1, Guaraná Fantástica, Côte de Blaye) (2, Aniseed Syrup, Vegie-spread) (3, Teatime Chocolate Biscuits, Sir Rodney's Marmalade) ..."
          }
        },
        {
          "type": "compare",
          "left": {
            "title": "Default frame",
            "tone": "warning",
            "blocks": [
              {
                "type": "code",
                "lang": "sql",
                "code": "LAST_VALUE(x) OVER (ORDER BY k)"
              }
            ]
          },
          "right": {
            "title": "Full frame: add this frame clause",
            "tone": "result",
            "blocks": [
              {
                "type": "code",
                "lang": "sql",
                "code": "ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING"
              }
            ]
          },
          "verdict": "Run below: the default frame ends at the current row, so the first form returns each row's own name; the full frame returns the real last row on every row."
        },
        {
          "type": "example",
          "example": {
            "title": "LAST_VALUE needs a full frame",
            "lang": "sql",
            "setup": "CREATE TABLE items (name text, price int);\nINSERT INTO items VALUES ('a', 1), ('b', 2), ('c', 3);",
            "code": "SELECT name, price,\n       FIRST_VALUE(name) OVER (ORDER BY price) AS first_v,\n       LAST_VALUE(name) OVER (ORDER BY price) AS last_default,\n       LAST_VALUE(name) OVER (ORDER BY price\n         ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS last_full\nFROM items\nORDER BY price;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "name",
                "price",
                "first_v",
                "last_default",
                "last_full"
              ],
              "rows": [
                [
                  "a",
                  "1",
                  "a",
                  "a",
                  "c"
                ],
                [
                  "b",
                  "2",
                  "a",
                  "b",
                  "c"
                ],
                [
                  "c",
                  "3",
                  "a",
                  "c",
                  "c"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  2
                ],
                "md": "`FIRST_VALUE` works with the default frame: the frame starts at the first row."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "With the default frame, which ends at the current row, `LAST_VALUE` just returns the current row's own name."
              },
              {
                "lines": [
                  4,
                  5
                ],
                "md": "Widening the frame to `UNBOUNDED FOLLOWING` makes `LAST_VALUE` see the real last row: `c` on every row."
              }
            ]
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "col / SUM(col) OVER ()",
          "caption": "**Share of total**: An empty OVER () spans all rows. Use it for percentages: a group total divided by the grand total. `SUM(SUM(freight)) OVER ()` is an aggregate inside a window: the inner SUM runs per group, the outer one over the group rows. Notes: [over](/notes/over)."
        },
        {
          "type": "example",
          "example": {
            "title": "Share of total: printed example",
            "lang": "sql",
            "code": "SELECT ship_country, SUM(freight) AS f, ROUND(100 * SUM(freight) / SUM(SUM(freight)) OVER (), 1) AS pct FROM orders GROUP BY ship_country ORDER BY pct DESC LIMIT 5;",
            "run": "none",
            "walkthrough": [],
            "outputNote": "**Printed expected:** Top 5 countries by share of freight. **Real result:** run in PGlite on the Northwind seed (public/data/northwind.sql) while converting, not re-run by the test gate. 5 rows (ship_country, f, pct). First: (Germany, 1455.01, 14.8) (France, 1436.84, 14.6) (Brazil, 1247.26, 12.7) ..."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "Share of total with an empty OVER ()",
            "lang": "sql",
            "setup": "CREATE TABLE sales (region text, amt int);\nINSERT INTO sales VALUES ('N', 5), ('N', 3), ('N', 3), ('S', 7), ('S', 1);",
            "code": "SELECT region,\n       SUM(amt) AS total,\n       ROUND(100 * SUM(amt) / SUM(SUM(amt)) OVER (), 1) AS pct\nFROM sales\nGROUP BY region\nORDER BY region;",
            "run": "pglite",
            "output": {
              "kind": "table",
              "columns": [
                "region",
                "total",
                "pct"
              ],
              "rows": [
                [
                  "N",
                  "11",
                  "57.9"
                ],
                [
                  "S",
                  "8",
                  "42.1"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  2
                ],
                "md": "`GROUP BY region` first collapses the rows: N = 11, S = 8."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "`SUM(SUM(amt)) OVER ()` is a window over those group rows: the grand total 19. Each region's share is its total / 19 x 100: 57.9 and 42.1."
              }
            ]
          }
        }
      ]
    }
  ],
  "takeaways": [
    "A window function returns a value for every row; `GROUP BY` collapses rows.",
    "`ROW_NUMBER` is unique; `RANK` leaves gaps after ties; `DENSE_RANK` does not; `NTILE(n)` makes n buckets.",
    "`PARTITION BY` restarts the window per group; filter window results in an outer query, never in `WHERE`.",
    "Running total: `SUM(...) OVER (ORDER BY k ROWS UNBOUNDED PRECEDING)`; moving average: `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW`.",
    "`LAG` and `LEAD` read neighbouring rows (NULL or a default at the edges).",
    "`LAST_VALUE` needs `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`; an empty `OVER ()` spans all rows."
  ],
  "author": "B",
  "status": "published",
  "review": {
    "content": "passed",
    "visual": "passed",
    "reviewer": "HC",
    "notes": [
      "Content: passed. Printed examples re-run on Northwind match (row number and rank top 10 without ties; category 1 four-way tie at 18.00 gives rank 4 then 8; running 129.69/139.57/198.20; avg3 129.69/69.79/66.07; LAG/LEAD; FIRST/LAST per category; Germany 14.8; NTILE; 16 top-2 rows). The NTILE 6-into-4 and LAST_VALUE frame examples are correct.",
      "Visual: passed. e2e/dual-qa-c.spec.ts (C_KIND=shortcut) on preview dist-site-c at 390 and 1280 px, light and dark: no overflow, clipping, SVG overlap, contrast or console errors. PDF (src/test/dualQaPdfC.test.ts): 12 pages, every heading present, nothing outside the page, no overlaps, no blank pages."
    ]
  }
});
