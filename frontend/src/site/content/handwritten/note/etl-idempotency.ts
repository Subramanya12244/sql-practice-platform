import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/etl/etl-idempotency.md (/notes/etl-idempotency). Converter TD4. */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "note:etl-idempotency",
  "sourceHash": "9dfa4a0d3a93",
  "title": "Idempotency: run it twice, get the same target",
  "summary": "Why retries, backfills, reruns and at-least-once delivery need idempotent loads, and the techniques that give them: upserts on natural keys, overwriting a window, full replace, a ledger of processed inputs, deterministic ids and dedup on read.",
  "sections": [
    {
      "id": "big-idea",
      "heading": "Your job will run more than once",
      "kicker": "1",
      "layout": "wide",
      "covers": [
        "Introduction",
        "Definition",
        "Why it matters"
      ],
      "blocks": [
        {
          "type": "callout",
          "tone": "definition",
          "title": "Definition: f(f(x)) = f(x)",
          "md": "An ETL operation is **idempotent** when running it **once or many times with the same input** leaves the target in the **same state**."
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Four reasons the same input runs again",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "Retries, backfills, manual reruns and at-least-once delivery all run the job again on the same input. An idempotent job leaves the same target state every time.",
            "nodes": [
              {
                "id": "retry",
                "label": "retry",
                "shape": "pill"
              },
              {
                "id": "backfill",
                "label": "backfill",
                "shape": "pill"
              },
              {
                "id": "rerun",
                "label": "manual rerun",
                "shape": "pill"
              },
              {
                "id": "alo",
                "label": "at-least-once delivery",
                "shape": "pill"
              },
              {
                "id": "job",
                "label": "idempotent job",
                "sub": "same input",
                "tone": "definition"
              },
              {
                "id": "tgt",
                "label": "same target state",
                "shape": "db",
                "tone": "result"
              }
            ],
            "edges": [
              {
                "from": "retry",
                "to": "job"
              },
              {
                "from": "backfill",
                "to": "job"
              },
              {
                "from": "rerun",
                "to": "job"
              },
              {
                "from": "alo",
                "to": "job"
              },
              {
                "from": "job",
                "to": "tgt"
              }
            ]
          }
        },
        {
          "type": "bullets",
          "style": "check",
          "items": [
            "Enables **automatic retries** without duplicates.",
            "Makes **backfills and reruns routine** instead of risky.",
            "**Required** for correctness with at-least-once messaging and CDC."
          ]
        }
      ]
    },
    {
      "id": "techniques",
      "heading": "How it works: six techniques, four traps",
      "kicker": "2",
      "layout": "wide",
      "covers": [
        "How it works"
      ],
      "blocks": [
        {
          "type": "comparison",
          "title": "Techniques, from most to least common",
          "rowHeader": "Technique",
          "columns": [
            {
              "title": "How",
              "tone": "result"
            }
          ],
          "rows": [
            {
              "label": "Upsert on a natural key",
              "cells": [
                "`INSERT ... ON CONFLICT (key) DO UPDATE`"
              ]
            },
            {
              "label": "Overwrite the window",
              "cells": [
                "`DELETE WHERE date = :d; INSERT ...` in one transaction, or partition replace"
              ]
            },
            {
              "label": "Full replace",
              "cells": [
                "Truncate and reload atomically"
              ]
            },
            {
              "label": "Ledger of processed inputs",
              "cells": [
                "Record file names / batch ids / offsets; skip already processed"
              ]
            },
            {
              "label": "Deterministic ids",
              "cells": [
                "Derive surrogate keys from content (hash) instead of sequences"
              ]
            },
            {
              "label": "Dedup on read",
              "cells": [
                "`ROW_NUMBER()` by key, keep one"
              ]
            }
          ]
        },
        {
          "type": "bullets",
          "style": "cross",
          "tone": "warning",
          "items": [
            "**Plain appends**",
            "`now()` in **business columns**",
            "**Sequences as keys** for re-inserted data",
            "**Increments** like `SET count = count + 1`"
          ]
        },
        {
          "type": "margin",
          "tone": "warning",
          "md": "Avoid these four in idempotent jobs: each changes the target **every time** the job runs."
        }
      ]
    },
    {
      "id": "syntax",
      "heading": "Syntax: delete-insert window and a batch ledger",
      "kicker": "3",
      "layout": "wide",
      "covers": [
        "Syntax and configuration"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "-- delete-insert window (idempotent per logical date)\nBEGIN;\nDELETE FROM fact_sales WHERE sales_date = :run_date;\nINSERT INTO fact_sales SELECT ... WHERE sales_date = :run_date;\nCOMMIT;\n\n-- processed-batch ledger\nCREATE TABLE etl_processed_batches (batch_id TEXT PRIMARY KEY, processed_at TIMESTAMPTZ DEFAULT now());\nINSERT INTO etl_processed_batches (batch_id) VALUES (:batch_id) ON CONFLICT DO NOTHING RETURNING batch_id;\n-- zero rows returned => already processed, skip",
          "caption": "Both patterns, as printed (`:run_date` and `:batch_id` are bind parameters).",
          "annotations": [
            {
              "line": 3,
              "note": "Remove **whatever any earlier run wrote** for this date."
            },
            {
              "line": 4,
              "note": "Rewrite the **same** window: delete and insert filters must match exactly.",
              "tone": "warning"
            },
            {
              "line": 2,
              "note": "One transaction: readers never see the window empty."
            },
            {
              "line": 9,
              "note": "Claim the batch: a duplicate key **does nothing** and `RETURNING` gives no row.",
              "tone": "definition"
            }
          ]
        },
        {
          "type": "example",
          "example": {
            "title": "Claiming the same batch twice",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS etl_processed_batches, idem_ledger CASCADE;",
            "code": "CREATE TABLE idem_ledger (batch_id TEXT PRIMARY KEY);\nINSERT INTO idem_ledger (batch_id) VALUES ('b1') ON CONFLICT DO NOTHING RETURNING batch_id;\n\n-- a retry claims the same batch again\nWITH claim AS (\n  INSERT INTO idem_ledger (batch_id) VALUES ('b1') ON CONFLICT DO NOTHING RETURNING batch_id\n)\nSELECT COUNT(*) AS rows_returned FROM claim;",
            "output": {
              "kind": "table",
              "columns": [
                "rows_returned"
              ],
              "rows": [
                [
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
                "md": "First claim: the row is inserted and returned, so the job runs."
              },
              {
                "lines": [
                  5,
                  8
                ],
                "md": "Second claim of `b1`: the conflict does nothing, `RETURNING` yields **zero rows**, so the job skips."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "examples",
      "heading": "Examples: the same window applied twice",
      "kicker": "4",
      "layout": "wide",
      "covers": [
        "Examples"
      ],
      "blocks": [
        {
          "type": "example",
          "example": {
            "title": "Delete-insert for March 1998, run twice",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS fact_lines, etl_processed_batches, order_details, orders CASCADE;\nCREATE TABLE orders (order_id int PRIMARY KEY, order_date date);\nCREATE TABLE order_details (order_id int REFERENCES orders, product_id int, unit_price numeric, quantity int, discount numeric);\nINSERT INTO orders VALUES (10880, '1998-02-27'), (10900, '1998-03-06'), (10920, '1998-03-12');\nINSERT INTO order_details VALUES (10880, 23, 9.00, 30, 0.2), (10900, 70, 15.00, 3, 0.25),\n  (10920, 50, 16.25, 24, 0), (10920, 2, 19.00, 10, 0);",
            "code": "CREATE TEMP TABLE fact_lines (order_id INT, product_id INT, order_date DATE, revenue NUMERIC,\n                              PRIMARY KEY (order_id, product_id));\n\nDELETE FROM fact_lines WHERE order_date BETWEEN DATE '1998-03-01' AND DATE '1998-03-31';\nINSERT INTO fact_lines\nSELECT od.order_id, od.product_id, o.order_date, od.unit_price * od.quantity * (1 - od.discount)\nFROM order_details od JOIN orders o ON o.order_id = od.order_id\nWHERE o.order_date BETWEEN DATE '1998-03-01' AND DATE '1998-03-31';\n\nDELETE FROM fact_lines WHERE order_date BETWEEN DATE '1998-03-01' AND DATE '1998-03-31';\nINSERT INTO fact_lines\nSELECT od.order_id, od.product_id, o.order_date, od.unit_price * od.quantity * (1 - od.discount)\nFROM order_details od JOIN orders o ON o.order_id = od.order_id\nWHERE o.order_date BETWEEN DATE '1998-03-01' AND DATE '1998-03-31';\n\nSELECT COUNT(*) AS rows, COUNT(DISTINCT (order_id, product_id)) AS distinct_keys FROM fact_lines",
            "output": {
              "kind": "table",
              "columns": [
                "rows",
                "distinct_keys"
              ],
              "rows": [
                [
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
                "md": "Target keyed on `(order_id, product_id)`."
              },
              {
                "lines": [
                  4,
                  8
                ],
                "md": "Run 1: clear March 1998, then insert March's order lines with revenue."
              },
              {
                "lines": [
                  10,
                  14
                ],
                "md": "Run 2: **identical** statements. Without the delete, the insert would hit the primary key."
              },
              {
                "lines": [
                  16,
                  16
                ],
                "md": "Rows equal distinct keys: one row per order line, however many runs."
              }
            ],
            "outputNote": "The printed note runs this on Northwind; here `orders` and `order_details` are a small stand-in (3 March lines, 1 February line that the window leaves out)."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "A processed-batch ledger",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS etl_processed_batches, idem_ledger CASCADE;",
            "code": "CREATE TEMP TABLE etl_processed_batches (batch_id TEXT PRIMARY KEY);\nINSERT INTO etl_processed_batches VALUES ('orders_1998-01-01') ON CONFLICT DO NOTHING;\n\nSELECT 'orders_1998-01-01' AS batch_id,\n       EXISTS (SELECT 1 FROM etl_processed_batches WHERE batch_id = 'orders_1998-01-01') AS already_processed",
            "output": {
              "kind": "table",
              "columns": [
                "batch_id",
                "already_processed"
              ],
              "rows": [
                [
                  "orders_1998-01-01",
                  "true"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  2
                ],
                "md": "Record the batch id; `ON CONFLICT DO NOTHING` makes a repeat claim harmless."
              },
              {
                "lines": [
                  4,
                  5
                ],
                "md": "This check runs **after** the claim on line 2, so it returns `true` even on the first run: here it only confirms the batch is recorded. To decide whether to skip, check **before** claiming, or use the `RETURNING` row count as in 'Claiming the same batch twice' above (0 rows = skip)."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "architecture",
      "heading": "Architecture: skip or rewrite, then commit both",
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
            "title": "Whatever the trigger, same outcome",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "A trigger (schedule, retry or backfill) starts the job for a batch id. If the batch is in the ledger, the job skips it. Otherwise it overwrites the window or upserts, then commits the data and the ledger entry together.",
            "nodes": [
              {
                "id": "trig",
                "label": "trigger",
                "sub": "run, retry or backfill",
                "shape": "pill"
              },
              {
                "id": "job",
                "label": "job for batch id"
              },
              {
                "id": "ledger",
                "label": "batch in ledger?",
                "shape": "diamond",
                "tone": "definition"
              },
              {
                "id": "skip",
                "label": "skip",
                "shape": "pill"
              },
              {
                "id": "work",
                "label": "overwrite window",
                "sub": "or upsert"
              },
              {
                "id": "commit",
                "label": "commit data + ledger",
                "sub": "one transaction",
                "tone": "result"
              }
            ],
            "edges": [
              {
                "from": "trig",
                "to": "job"
              },
              {
                "from": "job",
                "to": "ledger"
              },
              {
                "from": "ledger",
                "to": "skip",
                "label": "yes"
              },
              {
                "from": "ledger",
                "to": "work",
                "label": "no"
              },
              {
                "from": "work",
                "to": "commit"
              }
            ],
            "caption": "The printed note's Mermaid diagram, redrawn with the same nodes and edges."
          }
        }
      ]
    },
    {
      "id": "practical",
      "heading": "Practical example: naive append vs idempotent load",
      "kicker": "6",
      "layout": "wide",
      "covers": [
        "Practical example"
      ],
      "blocks": [
        {
          "type": "compare",
          "left": {
            "title": "naive_load",
            "tone": "warning",
            "blocks": [
              {
                "type": "bullets",
                "style": "cross",
                "items": [
                  "Appends every delivery.",
                  "A duplicate file **doubles** its rows.",
                  "**6 rows** for 3 orders: 1 and 2 repeat."
                ]
              }
            ]
          },
          "right": {
            "title": "idempotent_load",
            "tone": "result",
            "blocks": [
              {
                "type": "bullets",
                "style": "check",
                "items": [
                  "**Ledger** of file name + checksum: a repeat is skipped.",
                  "**Upsert** on `order_id`: a later file updates the amount.",
                  "Data and ledger in **one transaction**."
                ]
              }
            ]
          }
        },
        {
          "type": "example",
          "example": {
            "title": "Duplicate delivery plus a manual rerun",
            "lang": "python",
            "run": "cpython",
            "code": "import hashlib\nimport io\nimport sqlite3\nimport pandas as pd\n\nfiles = {\n    \"orders_2024-05-01.csv\": \"order_id,amount\\n1,10\\n2,20\\n\",\n    \"orders_2024-05-02.csv\": \"order_id,amount\\n2,25\\n3,30\\n\",\n}\ndeliveries = [\"orders_2024-05-01.csv\", \"orders_2024-05-02.csv\", \"orders_2024-05-01.csv\"]  # duplicate delivery\n\ndb = sqlite3.connect(\":memory:\")\ndb.executescript(\"\"\"\nCREATE TABLE naive(order_id INT, amount REAL);\nCREATE TABLE fact(order_id INT PRIMARY KEY, amount REAL, source_file TEXT);\nCREATE TABLE ledger(file_name TEXT PRIMARY KEY, checksum TEXT);\n\"\"\")\n\ndef naive_load(name):\n    pd.read_csv(io.StringIO(files[name])).to_sql(\"naive\", db, if_exists=\"append\", index=False)\n\ndef idempotent_load(name):\n    content = files[name]\n    checksum = hashlib.sha256(content.encode()).hexdigest()\n    if db.execute(\"SELECT 1 FROM ledger WHERE file_name=? AND checksum=?\", (name, checksum)).fetchone():\n        return \"skipped\"\n    df = pd.read_csv(io.StringIO(content))\n    with db:  # data + ledger in one transaction\n        db.executemany(\"\"\"INSERT INTO fact VALUES (?,?,?)\n                          ON CONFLICT(order_id) DO UPDATE SET amount=excluded.amount, source_file=excluded.source_file\"\"\",\n                       [(int(r.order_id), float(r.amount), name) for r in df.itertuples()])\n        db.execute(\"INSERT OR REPLACE INTO ledger VALUES (?,?)\", (name, checksum))\n    return \"loaded\"\n\nfor f in deliveries:\n    naive_load(f)\n    print(f, idempotent_load(f))\nidempotent_load(\"orders_2024-05-02.csv\")  # manual rerun\n\nprint(\"naive rows:\", db.execute(\"SELECT COUNT(*) FROM naive\").fetchone()[0])\nprint(\"fact:\", db.execute(\"SELECT order_id, amount FROM fact ORDER BY order_id\").fetchall())\nassert db.execute(\"SELECT COUNT(*) FROM fact\").fetchone()[0] == 3",
            "output": {
              "kind": "text",
              "text": "orders_2024-05-01.csv loaded\norders_2024-05-02.csv loaded\norders_2024-05-01.csv skipped\nnaive rows: 6\nfact: [(1, 10.0), (2, 25.0), (3, 30.0)]"
            },
            "walkthrough": [
              {
                "lines": [
                  6,
                  10
                ],
                "md": "Two files; the third delivery repeats the first."
              },
              {
                "lines": [
                  19,
                  20
                ],
                "md": "Naive: append whatever arrives."
              },
              {
                "lines": [
                  22,
                  26
                ],
                "md": "Checksum the content; skip if this **name and checksum** are already in the ledger."
              },
              {
                "lines": [
                  28,
                  32
                ],
                "md": "Upsert rows and record the file in the ledger **in one transaction** (`with db:`)."
              },
              {
                "lines": [
                  35,
                  38
                ],
                "md": "Deliver all three, then rerun day 2 by hand."
              },
              {
                "lines": [
                  40,
                  42
                ],
                "md": "Naive has 6 rows; `fact` has exactly 3 orders, with order 2 at its latest amount, 25."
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
              "title": "Is `UPDATE accounts SET balance = balance + 10 WHERE id = 1` idempotent?",
              "md": "**No**: each run adds 10 again. Store the transaction with a **unique id** (ignore duplicates) and derive the balance from transactions, or **set an absolute value**."
            },
            {
              "title": "Why does the ledger store a checksum and not only the file name?",
              "md": "A **corrected file re-sent under the same name** has a different checksum, so it is reprocessed instead of wrongly skipped."
            },
            {
              "title": "Why is `DELETE` + `INSERT` for a date window idempotent but `INSERT` alone is not?",
              "md": "The delete removes whatever any previous run wrote for that window, so the final state depends **only on the input**, not on how many times the job ran."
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
            "**Appending** in jobs that have retries enabled.",
            "**Sequence-generated ids** as the dedup key (each run gets new ids).",
            "Writing the **ledger and the data in separate transactions**.",
            "Delete window and insert window that **do not match exactly**.",
            "Business columns filled with `now()`, so **reruns change results**."
          ]
        },
        {
          "type": "bullets",
          "style": "check",
          "items": [
            "Choose a **natural/business key** for every target table.",
            "Prefer **partition overwrite** for large facts; **upsert** for dimensions.",
            "Commit **data and progress** (ledger, watermark, offset) atomically.",
            "Use **deterministic transforms** and hash-based keys when needed.",
            "**Test idempotency**: run the job twice in CI and compare outputs."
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
        "What does idempotent mean for a data pipeline?",
        "How do you make a daily load idempotent?",
        "How do you handle duplicate messages from an at-least-once source?",
        "Why are idempotency and retries usually discussed together?"
      ],
      "blocks": [
        {
          "type": "steps",
          "items": [
            {
              "title": "What does idempotent mean for a data pipeline?",
              "md": "Running it multiple times with the same input produces **the same target state** as running it once."
            },
            {
              "title": "How do you make a daily load idempotent?",
              "md": "**Overwrite that day's partition** (delete-insert in one transaction or partition replace), or **upsert on a natural key**, and record progress **in the same transaction**."
            },
            {
              "title": "How do you handle duplicate messages from an at-least-once source?",
              "md": "Deduplicate by a **unique event id** (ledger or primary key with `ON CONFLICT DO NOTHING`) or **upsert by entity key** with ordering by offset/version."
            },
            {
              "title": "Why are idempotency and retries usually discussed together?",
              "md": "Retries re-run operations that may have **partially or fully succeeded**; only idempotent operations can be retried without corrupting data."
            }
          ]
        }
      ]
    }
  ],
  "takeaways": [
    "Idempotent: same input, any number of runs, same result.",
    "Upsert on natural keys; overwrite windows/partitions.",
    "Ledger of processed batches with checksums.",
    "Commit data and progress together.",
    "Avoid appends, increments and `now()` in business data.",
    "Test by running twice."
  ],
  "omitted": [
    {
      "heading": "Quick revision",
      "reason": "The printed Quick revision list is carried over verbatim as this sheet's takeaways card."
    }
  ],
  "omittedCode": [
    {
      "index": 3,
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
      "lead: fixed ledger walkthrough step 2 per HTD4 [minor].",
      "Content: changes-requested, 1 [minor]. Otherwise definition, 3 reasons, 6 techniques, 4 traps, both syntax patterns, the new 'claiming the same batch twice' PGlite example (RETURNING gives 0 rows), the March-1998 delete-insert run twice, architecture (Mermaid fence 3 redrawn, 6 nodes, 5 edges), practical example, exercises, mistakes, best practices and 4 interview answers match the source; code fences 0,1,2,4 verbatim; PGlite and cpython outputs real (gate 160/160); stand-in data stated; walkthrough and annotation lines checked.",
      "[minor] examples / example 'A processed-batch ledger', walkthrough step 2 (lines 4-5, etl-idempotency.ts:352) | wrong: \"Before working, the job asks: is this batch already in the ledger? `true` means skip.\" | right: \"This check runs **after** the claim on line 2, so it returns `true` even on the first run: here it only confirms the batch is recorded. To decide whether to skip, check **before** claiming, or use the `RETURNING` row count as in 'Claiming the same batch twice' above (0 rows = skip).\" (The printed sentence 'the second claim of the same batch returns no row' does not match this printed code, which claims once; source issue for SOURCE_ISSUES.md.)",
      "Visual: passed. Static: 2 diagrams, 0 broken refs, 0 long labels, 0 crowded. PDF: 10 pages, 0 missing headings or code lines, 0 out-of-page, 0 overlaps, 0 blank. DOM 390/1280 light/dark: 0 issues. Limitation: no screenshot review (round rule).",
      "HX7 re-check: fix text matches HTD4 exactly (diff vs pre-fix: only step 2 line and review block). Ledger code line 2 is the INSERT claim, lines 4-5 the SELECT EXISTS, so the check does run after the claim and is true on the first run. Example 'Claiming the same batch twice' sits above it (line 219 vs 324) and uses RETURNING with a COUNT(*) of rows (0 on the retry). Lead static/PDF/DOM evidence clean; gate 34 passed."
    ]
  }
});
