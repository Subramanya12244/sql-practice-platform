import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/etl/etl-full-load.md (/notes/etl-full-load). Converter TD4. */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "note:etl-full-load",
  "sourceHash": "8cd31f53688b",
  "title": "Full load: rebuild the whole target every run",
  "summary": "A full load extracts every source row and replaces the entire target each run: why it is simple, idempotent and captures deletes, how to replace the target atomically (truncate and insert in one transaction, or build and swap), and how to guard it with validation.",
  "sections": [
    {
      "id": "big-idea",
      "heading": "Throw the target away, rebuild it",
      "kicker": "1",
      "covers": [
        "Introduction",
        "Definition",
        "Why it matters"
      ],
      "blocks": [
        {
          "type": "callout",
          "tone": "definition",
          "title": "Definition",
          "md": "A full load extracts **all** rows from the source and replaces the **entire** target table on every run, rather than applying only changes. It is often the **right first version** of a pipeline."
        },
        {
          "type": "comparison",
          "title": "Why it matters",
          "rowHeader": "Property",
          "columns": [
            {
              "title": "Full load"
            }
          ],
          "rows": [
            {
              "label": "Simple and idempotent",
              "cells": [
                "Every run produces the **same target** from the same source."
              ],
              "verdict": "good"
            },
            {
              "label": "Deletes",
              "cells": [
                "Captured **for free**: a deleted source row is simply not reloaded."
              ],
              "verdict": "good"
            },
            {
              "label": "Cost",
              "cells": [
                "Grows with the table: **slow and expensive** at scale, which is why incremental loads exist."
              ],
              "verdict": "bad"
            }
          ]
        }
      ]
    },
    {
      "id": "how",
      "heading": "How it works: four steps",
      "kicker": "2",
      "layout": "wide",
      "covers": [
        "How it works"
      ],
      "blocks": [
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Extract, stage, validate, replace",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "Extract every source row, load it into a fresh staging table, validate row counts and key uniqueness, then replace the target atomically.",
            "nodes": [
              {
                "id": "e",
                "label": "1. extract every row",
                "shape": "doc"
              },
              {
                "id": "s",
                "label": "2. fresh staging table",
                "shape": "db"
              },
              {
                "id": "v",
                "label": "3. validate",
                "sub": "row counts, unique keys",
                "shape": "diamond",
                "tone": "definition"
              },
              {
                "id": "r",
                "label": "4. replace atomically",
                "sub": "one transaction or swap",
                "tone": "result"
              }
            ],
            "edges": [
              {
                "from": "e",
                "to": "s"
              },
              {
                "from": "s",
                "to": "v"
              },
              {
                "from": "v",
                "to": "r",
                "label": "passes"
              }
            ]
          }
        }
      ]
    },
    {
      "id": "syntax",
      "heading": "Syntax: two ways to replace atomically",
      "kicker": "3",
      "layout": "wide",
      "covers": [
        "Syntax and configuration"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "-- Option 1: truncate and reload in one transaction\nBEGIN;\nTRUNCATE target_table;\nINSERT INTO target_table SELECT ... FROM staging_table;\nCOMMIT;\n\n-- Option 2: build new, then swap (readers blocked only during rename)\nCREATE TABLE target_new AS SELECT ... FROM staging_table;\nBEGIN;\nALTER TABLE target_table RENAME TO target_old;\nALTER TABLE target_new   RENAME TO target_table;\nCOMMIT;\nDROP TABLE target_old;",
          "caption": "Both options, as printed (`...` stands for your column list).",
          "annotations": [
            {
              "line": 2,
              "note": "Option 1: **one transaction**, so readers never see an empty table.",
              "tone": "result"
            },
            {
              "line": 3,
              "note": "Keeps the table itself: grants, indexes and views survive."
            },
            {
              "line": 8,
              "note": "Option 2: build the new copy **outside** any lock."
            },
            {
              "line": 10,
              "note": "Two renames in one short transaction: readers blocked **only during the rename**.",
              "tone": "result"
            },
            {
              "line": 13,
              "note": "Drop the old copy afterwards."
            }
          ]
        },
        {
          "type": "callout",
          "tone": "warning",
          "title": "Database-specific",
          "md": "In PostgreSQL `TRUNCATE` is **transactional**: a rollback restores the data. Some other databases **commit `TRUNCATE` implicitly**."
        },
        {
          "type": "example",
          "example": {
            "title": "TRUNCATE rolls back in PostgreSQL",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS dim_customer, customers CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, country text);\nINSERT INTO customers VALUES ('ALFKI', 'Alfreds Futterkiste', 'Germany'), ('ANATR', 'Ana Trujillo', 'Mexico'),\n  ('BONAP', 'Bon app''', 'France'), ('QUICK', 'QUICK-Stop', 'Germany');",
            "code": "BEGIN;\nTRUNCATE customers;\nROLLBACK;\n\nSELECT COUNT(*) AS rows_after_rollback FROM customers;",
            "output": {
              "kind": "table",
              "columns": [
                "rows_after_rollback"
              ],
              "rows": [
                [
                  "4"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  3
                ],
                "md": "Truncate inside a transaction, then roll back."
              },
              {
                "lines": [
                  5,
                  5
                ],
                "md": "All 4 rows are back: the truncate was undone."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "examples",
      "heading": "Example: reload twice, same result",
      "kicker": "4",
      "layout": "wide",
      "covers": [
        "Examples"
      ],
      "blocks": [
        {
          "type": "example",
          "example": {
            "title": "Full reload of a customer dimension, run twice",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS dim_customer, customers CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text, country text);\nINSERT INTO customers VALUES ('ALFKI', 'Alfreds Futterkiste', 'Germany'), ('ANATR', 'Ana Trujillo', 'Mexico'),\n  ('BONAP', 'Bon app''', 'France'), ('QUICK', 'QUICK-Stop', 'Germany');",
            "code": "CREATE TEMP TABLE dim_customer AS\nSELECT customer_id, company_name, country FROM customers WHERE false;\n\nTRUNCATE dim_customer;\nINSERT INTO dim_customer SELECT customer_id, company_name, country FROM customers;\n\nTRUNCATE dim_customer;\nINSERT INTO dim_customer SELECT customer_id, company_name, country FROM customers;\n\nSELECT COUNT(*) AS rows_in_target,\n       (SELECT COUNT(*) FROM customers) AS rows_in_source\nFROM dim_customer",
            "output": {
              "kind": "table",
              "columns": [
                "rows_in_target",
                "rows_in_source"
              ],
              "rows": [
                [
                  "4",
                  "4"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  2
                ],
                "md": "`WHERE false` copies the **columns** but no rows: an empty target."
              },
              {
                "lines": [
                  4,
                  5
                ],
                "md": "First full load: truncate, insert everything."
              },
              {
                "lines": [
                  7,
                  8
                ],
                "md": "Second run, same statements: **no duplicates**, because the table is emptied first."
              },
              {
                "lines": [
                  10,
                  12
                ],
                "md": "Target and source counts match: the load is **idempotent**."
              }
            ],
            "outputNote": "The printed note runs this on Northwind (91 customers); here `customers` is a 4-row stand-in, so the counts are 4."
          }
        }
      ]
    },
    {
      "id": "architecture",
      "heading": "Architecture: build off to the side, swap in",
      "kicker": "5",
      "layout": "wide",
      "covers": [
        "Architecture"
      ],
      "blocks": [
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Only a passing build is swapped in",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "All rows are extracted from the source table into target_new. Counts and keys are validated. Only then does an atomic swap make it the target.",
            "nodes": [
              {
                "id": "src",
                "label": "source table",
                "shape": "db"
              },
              {
                "id": "ext",
                "label": "extract all rows"
              },
              {
                "id": "new",
                "label": "target_new",
                "shape": "db"
              },
              {
                "id": "val",
                "label": "validate counts, keys",
                "shape": "diamond",
                "tone": "definition"
              },
              {
                "id": "swap",
                "label": "atomic swap",
                "tone": "advanced"
              },
              {
                "id": "tgt",
                "label": "target",
                "shape": "db",
                "tone": "result"
              }
            ],
            "edges": [
              {
                "from": "src",
                "to": "ext"
              },
              {
                "from": "ext",
                "to": "new"
              },
              {
                "from": "new",
                "to": "val"
              },
              {
                "from": "val",
                "to": "swap"
              },
              {
                "from": "swap",
                "to": "tgt"
              }
            ],
            "caption": "The printed note's Mermaid diagram, redrawn with the same nodes and edges."
          }
        }
      ]
    },
    {
      "id": "practical",
      "heading": "Practical example: validation gate and swap",
      "kicker": "6",
      "layout": "wide",
      "covers": [
        "Practical example"
      ],
      "blocks": [
        {
          "type": "transform",
          "inputs": [
            {
              "type": "table",
              "columns": [
                "product_id",
                "name",
                "price"
              ],
              "rows": [
                [
                  1,
                  "Chai",
                  17.0
                ],
                [
                  99,
                  "Deleted at source",
                  1.0
                ]
              ],
              "caption": "dim_product before",
              "highlightRows": [
                1
              ],
              "tone": "warning"
            },
            {
              "type": "table",
              "columns": [
                "product_id",
                "name",
                "price"
              ],
              "rows": [
                [
                  1,
                  "Chai",
                  18.0
                ],
                [
                  2,
                  "Chang",
                  19.0
                ],
                [
                  3,
                  "Syrup",
                  10.0
                ]
              ],
              "caption": "source"
            }
          ],
          "op": "full_load(source, wh, \"dim_product\")",
          "opLang": "python",
          "output": {
            "type": "table",
            "columns": [
              "product_id",
              "name",
              "price"
            ],
            "rows": [
              [
                1,
                "Chai",
                18.0
              ],
              [
                2,
                "Chang",
                19.0
              ],
              [
                3,
                "Syrup",
                10.0
              ]
            ],
            "caption": "dim_product after",
            "tone": "result"
          },
          "caption": "Product 99 is gone and Chai's price is updated: the target is exactly the source."
        },
        {
          "type": "example",
          "example": {
            "title": "Full load with a validation gate, pandas and SQLite",
            "lang": "python",
            "run": "cpython",
            "code": "import sqlite3\nimport pandas as pd\n\nsource = pd.DataFrame({\"product_id\": [1, 2, 3], \"name\": [\"Chai\", \"Chang\", \"Syrup\"], \"price\": [18.0, 19.0, 10.0]})\nwh = sqlite3.connect(\":memory:\")\npd.DataFrame({\"product_id\": [1, 99], \"name\": [\"Chai\", \"Deleted at source\"], \"price\": [17.0, 1.0]}).to_sql(\"dim_product\", wh, index=False)\n\ndef full_load(df, conn, table):\n    df.to_sql(f\"{table}_new\", conn, index=False, if_exists=\"replace\")\n    n = conn.execute(f\"SELECT COUNT(*), COUNT(DISTINCT product_id) FROM {table}_new\").fetchone()\n    if n[0] != len(df) or n[0] != n[1]:\n        conn.execute(f\"DROP TABLE {table}_new\")\n        raise ValueError(\"validation failed, target untouched\")\n    with conn:\n        conn.execute(f\"DROP TABLE IF EXISTS {table}\")\n        conn.execute(f\"ALTER TABLE {table}_new RENAME TO {table}\")\n\nfull_load(source, wh, \"dim_product\")\nprint(pd.read_sql(\"SELECT * FROM dim_product ORDER BY product_id\", wh).to_string(index=False))\nassert 99 not in pd.read_sql(\"SELECT product_id FROM dim_product\", wh)[\"product_id\"].tolist()  # delete captured",
            "output": {
              "kind": "text",
              "text": " product_id  name  price\n          1  Chai   18.0\n          2 Chang   19.0\n          3 Syrup   10.0"
            },
            "walkthrough": [
              {
                "lines": [
                  4,
                  6
                ],
                "md": "Source has products 1-3; the warehouse still holds product 99, deleted at source."
              },
              {
                "lines": [
                  9,
                  9
                ],
                "md": "Load into `dim_product_new`, off to the side."
              },
              {
                "lines": [
                  10,
                  13
                ],
                "md": "**Gate**: row count must equal the source and ids must be unique, or the new table is dropped and the target stays untouched."
              },
              {
                "lines": [
                  14,
                  16
                ],
                "md": "Swap: drop the old target, then rename the new copy into place. Caution: Python's `sqlite3` does not open a transaction before DDL, so `with conn:` does **not** make these two statements atomic here; in PostgreSQL wrap them in `BEGIN ... COMMIT`, as in Option 2."
              },
              {
                "lines": [
                  18,
                  20
                ],
                "md": "The target now matches the source; the assert proves the **delete was captured**."
              }
            ],
            "outputNote": "The source code is printed without its output; the output shown is from running it unchanged."
          }
        }
      ]
    },
    {
      "id": "exercises",
      "heading": "Exercises",
      "kicker": "7",
      "covers": [
        "Exercises"
      ],
      "blocks": [
        {
          "type": "steps",
          "items": [
            {
              "title": "Why does a full load capture source deletes automatically?",
              "md": "The target is rebuilt **only from rows that currently exist** in the source, so removed rows vanish."
            },
            {
              "title": "A full load of a 2-billion-row table takes 6 hours. Name two alternatives.",
              "md": "**Incremental load** with a watermark, or **CDC**; alternatively full-reload only **recent partitions**."
            },
            {
              "title": "What goes wrong if `TRUNCATE` and `INSERT` auto-commit separately?",
              "md": "If the insert fails, the target **stays empty**; readers also see an **empty table** between the two statements."
            }
          ]
        }
      ]
    },
    {
      "id": "mistakes",
      "heading": "Common mistakes and best practices",
      "kicker": "8",
      "tone": "warning",
      "layout": "two-col",
      "covers": [
        "Common mistakes",
        "Performance and best practices"
      ],
      "blocks": [
        {
          "type": "bullets",
          "style": "cross",
          "items": [
            "**Truncating outside a transaction.**",
            "**No validation before the swap**, so an empty extract wipes the target.",
            "Full-loading **large fact tables daily** out of habit.",
            "Losing **grants, indexes or views** when dropping and recreating tables."
          ]
        },
        {
          "type": "bullets",
          "style": "check",
          "items": [
            "Use full loads for **small dimensions and reference data**.",
            "Guard with a **minimum-row-count** check (e.g. at least 90% of the previous run).",
            "Load into an **unindexed** table, then create indexes **before the swap**.",
            "Re-apply grants and dependent views after swaps, or use `TRUNCATE` + `INSERT` to keep them."
          ]
        }
      ]
    },
    {
      "id": "interview",
      "heading": "Interview questions",
      "kicker": "9",
      "covers": [
        "Interview questions",
        "When is a full load better than an incremental load?",
        "How do you make a full load safe for readers?",
        "What protects a full load from an empty or broken extract?"
      ],
      "blocks": [
        {
          "type": "steps",
          "items": [
            {
              "title": "When is a full load better than an incremental load?",
              "md": "When the table is **small**, the source has **no reliable change column**, **deletes** must be captured simply, or **correctness matters more than cost**."
            },
            {
              "title": "How do you make a full load safe for readers?",
              "md": "Truncate and insert in **one transaction**, or build a new table and **rename it in a short transaction**."
            },
            {
              "title": "What protects a full load from an empty or broken extract?",
              "md": "A **validation gate**: compare row counts to the source and to the previous run, check key uniqueness, and **abort before replacing** the target."
            }
          ]
        }
      ]
    }
  ],
  "takeaways": [
    "Full load: reload everything, every run.",
    "Idempotent and captures deletes.",
    "Cost grows with table size.",
    "Replace atomically: one transaction or table swap.",
    "Validate before replacing.",
    "Best for small dimensions and reference data."
  ],
  "omitted": [
    {
      "heading": "Quick revision",
      "reason": "The printed Quick revision list is carried over verbatim as this sheet's takeaways card."
    }
  ],
  "omittedCode": [
    {
      "index": 2,
      "reason": "Mermaid flowchart source; redrawn natively as the architecture diagram in section 5 with the same nodes and edges."
    }
  ],
  "author": "TD4",
  "status": "published",
  "review": {
    "content": "passed",
    "visual": "passed",
    "reviewer": "HX7",
    "notes": [
      "lead: fixed walkthrough step 4 (sqlite3 DDL not atomic) per HTD4 [minor].",
      "Content: changes-requested, 1 [minor]. Otherwise the definition, why-it-matters, 4 steps, both replace options, the PostgreSQL TRUNCATE caveat, examples, architecture (Mermaid fence 2 redrawn with the same 6 nodes and 5 edges), practical example, exercises, mistakes, best practices and interview answers match the source; code fences 0,1,3 verbatim; PGlite (incl. the new TRUNCATE-rollback example) and cpython outputs real (gate 160/160); 4-row stand-in stated; walkthrough lines checked.",
      "[minor] practical / example 'Full load with a validation gate, pandas and SQLite', walkthrough step 4 (lines 14-16, etl-full-load.ts:482) | wrong: \"`with conn:` commits the drop and rename together, or rolls both back.\" | right: \"Swap: drop the old target, then rename the new copy into place. Caution: Python's `sqlite3` does not open a transaction before DDL, so `with conn:` does **not** make these two statements atomic here; in PostgreSQL wrap them in `BEGIN ... COMMIT`, as in Option 2.\" Verified on .venv-daily Python 3.14.6: inside `with conn:` after `DROP TABLE`, `conn.in_transaction` is False and an exception before the rename leaves the old table dropped. (The printed intro's 'atomic swap' claim for this Python code is a source issue for SOURCE_ISSUES.md.)",
      "Visual: passed. Static: 3 diagrams, 0 broken refs, 0 long labels, 0 crowded. PDF: 9 pages, 0 missing headings or code lines, 0 out-of-page, 0 overlaps, 0 blank. DOM 390/1280 light/dark: 0 issues. Limitation: no screenshot review (round rule).",
      "HX7 re-check: fix text matches HTD4 exactly (diff vs pre-fix: only step 4 line and review block). Verified on .venv-daily Python 3.14.6: conn.in_transaction is False after DROP TABLE inside `with conn:`, and an exception before the rename leaves the old table dropped. Option 2 exists and wraps the two renames in BEGIN ... COMMIT. Lead static/PDF/DOM desktop+mobile evidence clean; gate 34 passed."
    ]
  }
});
