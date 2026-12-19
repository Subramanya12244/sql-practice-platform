import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/etl/etl-loading.md (/notes/etl-loading). Converter TD4. */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "note:etl-loading",
  "sourceHash": "b8a08e860e62",
  "title": "Loading: write the target safely and fast",
  "summary": "The load strategies (append, truncate and load, upsert or MERGE, delete and insert a window, partition swap), which ones are rerun-safe, PostgreSQL ON CONFLICT and MERGE syntax, bulk COPY, and how to keep readers from seeing a half-finished load.",
  "sections": [
    {
      "id": "big-idea",
      "heading": "The strategy decides safety and speed",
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
          "md": "Loading persists transformed rows into target tables using a strategy: **append** (insert only), **overwrite** (truncate and reload), **upsert/merge** (insert new, update changed), or **partition swap** (replace one partition atomically)."
        },
        {
          "type": "bullets",
          "style": "arrow",
          "items": [
            "The wrong strategy creates **duplicates on rerun** or **loses history**.",
            "Loading **row by row** can be **100x slower** than bulk loading.",
            "Readers should **never see a half-finished load**."
          ]
        }
      ]
    },
    {
      "id": "strategies",
      "heading": "How it works: five strategies",
      "kicker": "2",
      "layout": "wide",
      "covers": [
        "How it works"
      ],
      "blocks": [
        {
          "type": "comparison",
          "title": "Load strategies",
          "rowHeader": "Strategy",
          "columns": [
            {
              "title": "SQL"
            },
            {
              "title": "Rerun-safe?",
              "tone": "result"
            }
          ],
          "rows": [
            {
              "label": "Append",
              "cells": [
                "`INSERT`",
                "No, unless deduplicated by key"
              ],
              "verdict": "bad"
            },
            {
              "label": "Truncate + load",
              "cells": [
                "`TRUNCATE; INSERT` in one transaction",
                "Yes"
              ],
              "verdict": "good"
            },
            {
              "label": "Upsert",
              "cells": [
                "`INSERT ... ON CONFLICT DO UPDATE` / `MERGE`",
                "Yes"
              ],
              "verdict": "good"
            },
            {
              "label": "Delete + insert window",
              "cells": [
                "`DELETE WHERE date = d; INSERT`",
                "Yes"
              ],
              "verdict": "good"
            },
            {
              "label": "Partition swap",
              "cells": [
                "`ATTACH/DETACH PARTITION`",
                "Yes"
              ],
              "verdict": "good"
            }
          ]
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "What an upsert does with each row",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "For each incoming row the unique key is checked. If no row has that key, the row is inserted. If one does, and the values differ, it is updated; if the values are the same, the optional IS DISTINCT FROM filter skips the update.",
            "nodes": [
              {
                "id": "row",
                "label": "incoming row",
                "shape": "doc"
              },
              {
                "id": "key",
                "label": "key exists?",
                "sub": "needs unique index",
                "shape": "diamond",
                "tone": "definition"
              },
              {
                "id": "ins",
                "label": "INSERT",
                "tone": "result"
              },
              {
                "id": "diff",
                "label": "values differ?",
                "shape": "diamond"
              },
              {
                "id": "upd",
                "label": "UPDATE",
                "tone": "result"
              },
              {
                "id": "skip",
                "label": "skip (no-op)",
                "shape": "pill"
              }
            ],
            "edges": [
              {
                "from": "row",
                "to": "key"
              },
              {
                "from": "key",
                "to": "ins",
                "label": "no"
              },
              {
                "from": "key",
                "to": "diff",
                "label": "yes"
              },
              {
                "from": "diff",
                "to": "upd",
                "label": "yes"
              },
              {
                "from": "diff",
                "to": "skip",
                "label": "no"
              }
            ],
            "caption": "Upserts need a **unique key** (primary key or unique constraint) to detect conflicts. The \"values differ?\" test is the optional `WHERE ... IS DISTINCT FROM`."
          }
        }
      ]
    },
    {
      "id": "syntax",
      "heading": "Syntax: ON CONFLICT, MERGE and COPY",
      "kicker": "3",
      "layout": "wide",
      "covers": [
        "Syntax and configuration"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "INSERT INTO target (id, col1, col2)\nSELECT id, col1, col2 FROM staging\nON CONFLICT (id) DO UPDATE\nSET col1 = EXCLUDED.col1,\n    col2 = EXCLUDED.col2\nWHERE (target.col1, target.col2) IS DISTINCT FROM (EXCLUDED.col1, EXCLUDED.col2);",
          "caption": "PostgreSQL upsert, as printed. PostgreSQL-specific; needs a unique index on the conflict columns.",
          "annotations": [
            {
              "line": 3,
              "note": "Conflict on `id` turns the insert into an update.",
              "tone": "definition"
            },
            {
              "line": 4,
              "note": "`EXCLUDED` is the row that **tried** to insert."
            },
            {
              "line": 6,
              "note": "Skip **no-op updates** when nothing changed."
            }
          ]
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "MERGE INTO target t\nUSING staging s ON t.id = s.id\nWHEN MATCHED THEN UPDATE SET col1 = s.col1\nWHEN NOT MATCHED THEN INSERT (id, col1) VALUES (s.id, s.col1);",
          "caption": "Standard SQL `MERGE` (PostgreSQL 15+), as printed.",
          "annotations": [
            {
              "line": 2,
              "note": "Join source to target on the key."
            },
            {
              "line": 3,
              "note": "Matched: update."
            },
            {
              "line": 4,
              "note": "Not matched: insert."
            }
          ]
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "COPY staging_orders FROM '/data/orders.csv' WITH (FORMAT csv, HEADER true);",
          "caption": "Bulk load from a file, as printed. Not run here: it reads a server-side file."
        }
      ]
    },
    {
      "id": "examples",
      "heading": "Examples: upsert a dimension, then MERGE one",
      "kicker": "4",
      "layout": "wide",
      "covers": [
        "Examples"
      ],
      "blocks": [
        {
          "type": "example",
          "example": {
            "title": "Upsert a product dimension, then re-run after a price change",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS dim_product, products CASCADE;\nCREATE TABLE products (product_id int PRIMARY KEY, product_name text, unit_price numeric(10,2));\nINSERT INTO products VALUES (1, 'Chai', 18.00), (2, 'Chang', 19.00), (3, 'Aniseed Syrup', 10.00);",
            "code": "CREATE TEMP TABLE dim_product (\n  product_id   INT PRIMARY KEY,\n  product_name TEXT,\n  unit_price   NUMERIC(10,2),\n  updated_at   TIMESTAMPTZ DEFAULT now()\n);\n\nINSERT INTO dim_product (product_id, product_name, unit_price)\nSELECT product_id, product_name, unit_price FROM products;\n\nUPDATE products SET unit_price = unit_price + 1 WHERE product_id = 1;\n\nINSERT INTO dim_product AS d (product_id, product_name, unit_price)\nSELECT product_id, product_name, unit_price FROM products\nON CONFLICT (product_id) DO UPDATE\nSET product_name = EXCLUDED.product_name,\n    unit_price   = EXCLUDED.unit_price,\n    updated_at   = now()\nWHERE (d.product_name, d.unit_price) IS DISTINCT FROM (EXCLUDED.product_name, EXCLUDED.unit_price)\nRETURNING product_id, unit_price",
            "output": {
              "kind": "table",
              "columns": [
                "product_id",
                "unit_price"
              ],
              "rows": [
                [
                  "1",
                  "19.00"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  6
                ],
                "md": "Target dimension keyed on `product_id`."
              },
              {
                "lines": [
                  8,
                  9
                ],
                "md": "First load: every product."
              },
              {
                "lines": [
                  11,
                  11
                ],
                "md": "Simulate a source change: Chai costs 1 more."
              },
              {
                "lines": [
                  13,
                  18
                ],
                "md": "Re-run as an upsert: conflicts update name, price and `updated_at`."
              },
              {
                "lines": [
                  19,
                  20
                ],
                "md": "`IS DISTINCT FROM` skips unchanged rows, so `RETURNING` shows **only product 1**."
              }
            ],
            "outputNote": "The printed note runs this on Northwind; here `products` is a 3-row stand-in."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "The same kind of load with MERGE",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS dim_shipper, shippers CASCADE;\nCREATE TABLE shippers (shipper_id int PRIMARY KEY, company_name text);\nINSERT INTO shippers VALUES (1, 'Speedy Express'), (2, 'United Package'), (3, 'Federal Shipping');",
            "code": "CREATE TEMP TABLE dim_shipper (shipper_id INT PRIMARY KEY, company_name TEXT);\nINSERT INTO dim_shipper VALUES (1, 'old name');\n\nMERGE INTO dim_shipper t\nUSING shippers s ON t.shipper_id = s.shipper_id\nWHEN MATCHED AND t.company_name IS DISTINCT FROM s.company_name THEN\n  UPDATE SET company_name = s.company_name\nWHEN NOT MATCHED THEN\n  INSERT (shipper_id, company_name) VALUES (s.shipper_id, s.company_name);\n\nSELECT * FROM dim_shipper ORDER BY shipper_id",
            "output": {
              "kind": "table",
              "columns": [
                "shipper_id",
                "company_name"
              ],
              "rows": [
                [
                  "1",
                  "Speedy Express"
                ],
                [
                  "2",
                  "United Package"
                ],
                [
                  "3",
                  "Federal Shipping"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  2
                ],
                "md": "Target has shipper 1 under an **old name**."
              },
              {
                "lines": [
                  4,
                  7
                ],
                "md": "Matched **and** different: update the name."
              },
              {
                "lines": [
                  8,
                  9
                ],
                "md": "Not matched: insert shippers 2 and 3."
              },
              {
                "lines": [
                  11,
                  11
                ],
                "md": "All three shippers, with current names."
              }
            ],
            "outputNote": "The printed note shows this as syntax only (MERGE needs PostgreSQL 15+). PGlite here is PostgreSQL 18, so it runs, on a 3-row stand-in for Northwind's `shippers`."
          }
        }
      ]
    },
    {
      "id": "architecture",
      "heading": "Architecture: stage, check, merge once",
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
            "title": "Readers see old or new, never half",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "The transformed batch is bulk-loaded into a staging table, checked, then upserted in one transaction into the target table, which also writes a run log entry.",
            "nodes": [
              {
                "id": "t",
                "label": "transformed batch",
                "shape": "doc"
              },
              {
                "id": "stg",
                "label": "staging table",
                "shape": "db"
              },
              {
                "id": "chk",
                "label": "pre-load checks",
                "shape": "diamond",
                "tone": "definition"
              },
              {
                "id": "up",
                "label": "upsert",
                "sub": "one transaction",
                "tone": "advanced"
              },
              {
                "id": "tgt",
                "label": "target table",
                "shape": "db",
                "tone": "result"
              },
              {
                "id": "log",
                "label": "run log",
                "shape": "note"
              }
            ],
            "edges": [
              {
                "from": "t",
                "to": "stg"
              },
              {
                "from": "stg",
                "to": "chk"
              },
              {
                "from": "chk",
                "to": "up"
              },
              {
                "from": "up",
                "to": "tgt"
              },
              {
                "from": "up",
                "to": "log"
              }
            ],
            "caption": "The printed note's Mermaid diagram, redrawn with the same nodes and edges."
          }
        }
      ]
    },
    {
      "id": "practical",
      "heading": "Practical example: batched upsert, run twice",
      "kicker": "6",
      "layout": "wide",
      "covers": [
        "Practical example"
      ],
      "blocks": [
        {
          "type": "example",
          "example": {
            "title": "Batched upsert into SQLite",
            "lang": "python",
            "run": "cpython",
            "code": "import sqlite3\n\ntgt = sqlite3.connect(\":memory:\")\ntgt.execute(\"CREATE TABLE dim_customer(customer_id TEXT PRIMARY KEY, city TEXT, load_count INT DEFAULT 1)\")\n\nUPSERT = \"\"\"\nINSERT INTO dim_customer(customer_id, city) VALUES (?, ?)\nON CONFLICT(customer_id) DO UPDATE SET\n  city = excluded.city,\n  load_count = dim_customer.load_count + 1\nWHERE dim_customer.city IS NOT excluded.city\n\"\"\"\n\ndef load(rows, batch_size=2):\n    with tgt:  # single transaction: all or nothing\n        for i in range(0, len(rows), batch_size):\n            tgt.executemany(UPSERT, rows[i:i + batch_size])\n\nbatch = [(\"ALFKI\", \"Berlin\"), (\"BONAP\", \"Marseille\"), (\"QUICK\", \"Cunewalde\")]\nload(batch)\nload(batch)                                     # rerun: no change\nload([(\"ALFKI\", \"Hamburg\")])                    # real change: one update\nprint(tgt.execute(\"SELECT * FROM dim_customer ORDER BY customer_id\").fetchall())\nassert tgt.execute(\"SELECT COUNT(*) FROM dim_customer\").fetchone()[0] == 3",
            "output": {
              "kind": "text",
              "text": "[('ALFKI', 'Hamburg', 2), ('BONAP', 'Marseille', 1), ('QUICK', 'Cunewalde', 1)]"
            },
            "walkthrough": [
              {
                "lines": [
                  4,
                  4
                ],
                "md": "`load_count` starts at 1 and counts real updates."
              },
              {
                "lines": [
                  6,
                  12
                ],
                "md": "SQLite supports `ON CONFLICT ... DO UPDATE` like PostgreSQL. `IS NOT` is SQLite's null-safe \"distinct\"."
              },
              {
                "lines": [
                  14,
                  17
                ],
                "md": "Batches of 2 rows, all inside **one transaction**."
              },
              {
                "lines": [
                  19,
                  22
                ],
                "md": "Load, rerun (no change), then one real change: ALFKI moves to Hamburg."
              },
              {
                "lines": [
                  23,
                  24
                ],
                "md": "3 rows; only ALFKI's `load_count` went up, to 2."
              }
            ],
            "outputNote": "The source code is printed without its output; the output shown is from running it unchanged."
          }
        },
        {
          "type": "margin",
          "tone": "result",
          "md": "The rerun changed **nothing**: no duplicates and no counter bump, because the filter skipped the no-op updates."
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
              "title": "Why add `WHERE ... IS DISTINCT FROM` to the `DO UPDATE` clause?",
              "md": "It skips **no-op updates**, avoiding dead tuples, wasted WAL and misleading `updated_at` changes."
            },
            {
              "title": "A daily file is appended twice with plain `INSERT`. What happens?",
              "md": "Rows are **duplicated**. Use an upsert on a business key, delete-then-insert the file's date window, or record processed file names."
            },
            {
              "title": "When would you choose truncate-and-load over upsert?",
              "md": "For **small tables** or when the source **cannot tell you what changed**; one transaction keeps readers safe."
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
            "`ON CONFLICT` **without a matching unique index** (error: no unique or exclusion constraint).",
            "`TRUNCATE` and `INSERT` in **separate transactions**, leaving an empty table on failure.",
            "**Row-by-row inserts** with a commit per row.",
            "Upserting a batch that contains **the same key twice** (`ON CONFLICT DO UPDATE command cannot affect row a second time`). Deduplicate the batch first."
          ]
        },
        {
          "type": "bullets",
          "style": "check",
          "items": [
            "**Bulk-load with `COPY`** into an unlogged or temp staging table, then merge.",
            "**Batch inserts** (hundreds to thousands of rows per statement).",
            "**Drop or defer secondary indexes** for very large full reloads, then rebuild.",
            "Wrap each batch in **one transaction**.",
            "`ANALYZE` the target after big loads."
          ]
        }
      ]
    },
    {
      "id": "interview",
      "heading": "Interview questions",
      "kicker": "9",
      "layout": "wide",
      "covers": [
        "Interview questions",
        "How do you implement an upsert in PostgreSQL?",
        "What is the difference between ON CONFLICT and MERGE?",
        "How do you load without readers seeing partial data?",
        "Why is COPY faster than INSERT?"
      ],
      "blocks": [
        {
          "type": "steps",
          "items": [
            {
              "title": "How do you implement an upsert in PostgreSQL?",
              "md": "`INSERT ... ON CONFLICT (key) DO UPDATE SET col = EXCLUDED.col`, which needs a **unique constraint** on `key`. Since PostgreSQL 15, `MERGE` also works."
            },
            {
              "title": "How do you load without readers seeing partial data?",
              "md": "Load inside **one transaction**, or build a new table/partition and **swap it in atomically** (rename or `ATTACH PARTITION`)."
            },
            {
              "title": "Why is COPY faster than INSERT?",
              "md": "It **streams rows in one command** with minimal per-row parsing and round trips."
            }
          ]
        },
        {
          "type": "comparison",
          "title": "What is the difference between ON CONFLICT and MERGE?",
          "rowHeader": "Aspect",
          "columns": [
            {
              "title": "ON CONFLICT"
            },
            {
              "title": "MERGE"
            }
          ],
          "rows": [
            {
              "label": "Standard",
              "cells": [
                "PostgreSQL-specific",
                "Standard SQL (PostgreSQL 15+)"
              ]
            },
            {
              "label": "Concurrent inserts",
              "cells": [
                "**Atomic** against them",
                "Can raise **unique violations**"
              ]
            },
            {
              "label": "RETURNING",
              "cells": [
                "Supported",
                "Not in PostgreSQL 16 (added in 17)"
              ]
            },
            {
              "label": "Delete",
              "cells": [
                "No",
                "Can also **delete**"
              ]
            }
          ]
        }
      ]
    }
  ],
  "takeaways": [
    "Strategies: append, truncate+load, upsert, delete+insert window, partition swap.",
    "Upsert needs a unique key.",
    "`ON CONFLICT DO UPDATE` with `EXCLUDED`; `MERGE` in PostgreSQL 15+.",
    "Deduplicate the batch before upserting.",
    "One transaction per batch.",
    "`COPY` for bulk loads."
  ],
  "omitted": [
    {
      "heading": "Quick revision",
      "reason": "The printed Quick revision list is carried over verbatim as this sheet's takeaways card."
    }
  ],
  "omittedCode": [
    {
      "index": 5,
      "reason": "Mermaid flowchart source; redrawn natively as the architecture diagram in section 5 with the same nodes and edges."
    }
  ],
  "author": "TD4",
  "status": "published",
  "review": {
    "content": "passed",
    "visual": "passed",
    "reviewer": "HTD4",
    "notes": [
      "Content: passed. Definition, 5 strategies with rerun safety, the upsert decision diagram, ON CONFLICT/MERGE/COPY syntax, the upsert and MERGE examples, architecture (Mermaid fence 5 redrawn, 6 nodes, 5 edges), batched-upsert practical example, exercises, mistakes, best practices and the 4 interview answers (ON CONFLICT vs MERGE as a table) match the source. Code fences 0-4 and 6 verbatim; COPY honestly not run (server-side file). Printed syntax-only MERGE now runs: claim 'PGlite is PostgreSQL 18' verified (`select version()` = PostgreSQL 18.6, PGlite 0.5.10). PGlite and cpython outputs real (gate 160/160); stand-ins stated; walkthrough and annotation lines checked.",
      "Visual: passed. Static: 2 diagrams, 0 broken refs, 0 long labels, 0 crowded. PDF: 9 pages, 0 missing headings or code lines, 0 out-of-page, 0 overlaps, 0 blank. DOM 390/1280 light/dark: 0 issues. Limitation: no screenshot review (round rule)."
    ]
  }
});
