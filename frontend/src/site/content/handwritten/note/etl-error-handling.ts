import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/etl/etl-error-handling.md (/notes/etl-error-handling). Converter TD4. */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "note:etl-error-handling",
  "sourceHash": "d0bb400a97d4",
  "title": "ETL error handling: retry, set aside, or stop",
  "summary": "How a pipeline classifies failures (transient, row-level data, batch-level data, logic, infrastructure), answers each with retry, dead-letter or fail, keeps the target consistent with transactions and savepoints, and reports enough context to fix the problem.",
  "sections": [
    {
      "id": "big-idea",
      "heading": "Pipelines fail: decide how",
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
          "md": "The **policy and code** that **classifies** failures (transient, data, logic, infrastructure), **responds** to each (retry, quarantine, fail), keeps the **target consistent** and **reports enough context** to fix the problem."
        },
        {
          "type": "prose",
          "md": "Networks drop, files arrive malformed, schemas change. Good error handling decides **which failures to retry**, **which rows to set aside** and **when to stop and wake someone up**."
        },
        {
          "type": "bullets",
          "style": "arrow",
          "items": [
            "**One bad row** should not block millions of good ones.",
            "A **crash half-way** must not leave the target half-loaded.",
            "**Swallowed exceptions** hide data loss."
          ]
        }
      ]
    },
    {
      "id": "classify",
      "heading": "How it works: five error types, three responses",
      "kicker": "2",
      "layout": "wide",
      "covers": [
        "How it works"
      ],
      "blocks": [
        {
          "type": "comparison",
          "title": "Classify, then respond",
          "rowHeader": "Error type",
          "columns": [
            {
              "title": "Example"
            },
            {
              "title": "Response",
              "tone": "result"
            }
          ],
          "rows": [
            {
              "label": "Transient",
              "cells": [
                "Timeout, 503, deadlock, connection reset",
                "**Retry** with backoff"
              ]
            },
            {
              "label": "Row-level data",
              "cells": [
                "Unparseable date, FK missing",
                "Send row to **dead-letter** table, continue"
              ]
            },
            {
              "label": "Batch-level data",
              "cells": [
                "Schema drift, empty file, reconciliation failure",
                "**Fail** the run, alert"
              ]
            },
            {
              "label": "Logic / bug",
              "cells": [
                "`KeyError` in transform",
                "**Fail fast**, alert, fix, rerun"
              ]
            },
            {
              "label": "Infrastructure",
              "cells": [
                "Disk full, permission denied",
                "**Fail**, alert on-call"
              ]
            }
          ]
        },
        {
          "type": "callout",
          "tone": "result",
          "title": "Keep the target consistent",
          "md": "Use transactions: **commit only complete batches**, and use **savepoints** to isolate a bad sub-batch."
        }
      ]
    },
    {
      "id": "syntax",
      "heading": "Syntax: custom error types and a dead-letter table",
      "kicker": "3",
      "layout": "two-col",
      "covers": [
        "Syntax and configuration"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "python",
          "code": "class TransientError(Exception): ...\nclass DataError(Exception): ...\n\ntry:\n    rows = extract()\nexcept (TimeoutError, ConnectionError) as e:\n    raise TransientError(str(e)) from e      # orchestrator will retry",
          "caption": "Separate transient from permanent errors (structure, as printed).",
          "annotations": [
            {
              "line": 1,
              "note": "A **small set of custom types** the orchestrator can act on."
            },
            {
              "line": 6,
              "note": "Only **network** errors are caught here."
            },
            {
              "line": 7,
              "note": "Re-raised as **TransientError** (`from e` keeps the cause): the orchestrator will **retry** it.",
              "tone": "definition"
            }
          ]
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "CREATE TABLE etl_dead_letter (\n  id         BIGSERIAL PRIMARY KEY,\n  run_id     BIGINT NOT NULL,\n  source     TEXT NOT NULL,\n  payload    JSONB NOT NULL,\n  error      TEXT NOT NULL,\n  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),\n  replayed   BOOLEAN NOT NULL DEFAULT false\n);",
          "caption": "A dead-letter table, as printed.",
          "annotations": [
            {
              "line": 3,
              "note": "`run_id`: which run produced the failure."
            },
            {
              "line": 5,
              "note": "The **whole row** as JSONB, so it can be replayed."
            },
            {
              "line": 6,
              "note": "The reason it failed."
            },
            {
              "line": 8,
              "note": "`replayed` marks rows already fixed and re-run.",
              "tone": "result"
            }
          ]
        }
      ]
    },
    {
      "id": "examples",
      "heading": "Example: route FK violations instead of failing",
      "kicker": "4",
      "layout": "wide",
      "covers": [
        "Examples"
      ],
      "blocks": [
        {
          "type": "example",
          "example": {
            "title": "Unknown customers go to the dead-letter table",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS etl_dead_letter, stg_orders, orders, customers CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, company_name text);\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text REFERENCES customers, freight numeric);\nINSERT INTO customers VALUES ('ALFKI', 'Alfreds Futterkiste'), ('BONAP', 'Bon app''');",
            "code": "CREATE TEMP TABLE stg_orders (order_id INT, customer_id TEXT, freight NUMERIC);\nINSERT INTO stg_orders VALUES (90001, 'ALFKI', 10), (90002, 'NOPE1', 5), (90003, 'BONAP', 7);\n\nCREATE TEMP TABLE etl_dead_letter (run_id INT, payload JSONB, error TEXT);\n\nINSERT INTO etl_dead_letter (run_id, payload, error)\nSELECT 1, to_jsonb(s), 'unknown customer_id'\nFROM stg_orders s\nWHERE NOT EXISTS (SELECT 1 FROM customers c WHERE c.customer_id = s.customer_id);\n\nINSERT INTO orders (order_id, customer_id, freight)\nSELECT s.order_id, s.customer_id, s.freight\nFROM stg_orders s\nWHERE EXISTS (SELECT 1 FROM customers c WHERE c.customer_id = s.customer_id);\n\nSELECT 'loaded' AS outcome, COUNT(*) AS n FROM orders WHERE order_id >= 90001\nUNION ALL\nSELECT 'dead_letter', COUNT(*) FROM etl_dead_letter",
            "output": {
              "kind": "table",
              "columns": [
                "outcome",
                "n"
              ],
              "rows": [
                [
                  "loaded",
                  "2"
                ],
                [
                  "dead_letter",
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
                "md": "Staging batch: `NOPE1` is not a known customer."
              },
              {
                "lines": [
                  6,
                  9
                ],
                "md": "Rows **without** a matching customer go to the dead-letter table, the whole row as `to_jsonb(s)`."
              },
              {
                "lines": [
                  11,
                  14
                ],
                "md": "Only rows **with** a matching customer are inserted, so the FK never fires."
              },
              {
                "lines": [
                  16,
                  18
                ],
                "md": "2 rows loaded, 1 dead letter: one bad row did not block the others."
              }
            ],
            "outputNote": "The printed note runs this on Northwind; here `customers` and `orders` are a two-customer stand-in with the same columns and foreign key."
          }
        }
      ]
    },
    {
      "id": "architecture",
      "heading": "Architecture: every error is classified",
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
            "title": "Classify, then retry, park or fail",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "A batch is processed row by row. Successes go to the target, committed per batch. Errors are classified: transient errors retry with backoff and go back to processing; bad rows go to the dead-letter table, are fixed and replayed back into processing; systemic problems fail the run and alert.",
            "nodes": [
              {
                "id": "batch",
                "label": "batch",
                "shape": "doc"
              },
              {
                "id": "proc",
                "label": "process row"
              },
              {
                "id": "ok",
                "label": "target",
                "sub": "committed per batch",
                "shape": "db",
                "tone": "result"
              },
              {
                "id": "classify",
                "label": "classify error",
                "shape": "diamond",
                "tone": "definition"
              },
              {
                "id": "retry",
                "label": "retry with backoff"
              },
              {
                "id": "dlq",
                "label": "dead-letter table",
                "shape": "db",
                "tone": "warning"
              },
              {
                "id": "fail",
                "label": "fail run and alert",
                "shape": "pill",
                "tone": "warning"
              },
              {
                "id": "replay",
                "label": "fix and replay"
              }
            ],
            "edges": [
              {
                "from": "batch",
                "to": "proc"
              },
              {
                "from": "proc",
                "to": "ok"
              },
              {
                "from": "proc",
                "to": "classify"
              },
              {
                "from": "classify",
                "to": "retry",
                "label": "transient"
              },
              {
                "from": "classify",
                "to": "dlq",
                "label": "bad row"
              },
              {
                "from": "classify",
                "to": "fail",
                "label": "systemic"
              },
              {
                "from": "retry",
                "to": "proc",
                "style": "dashed"
              },
              {
                "from": "dlq",
                "to": "replay"
              },
              {
                "from": "replay",
                "to": "proc",
                "style": "dashed"
              }
            ],
            "caption": "The printed note's Mermaid diagram, redrawn with the same nodes and edges; edge labels come from the note's explanation under it."
          }
        }
      ]
    },
    {
      "id": "practical",
      "heading": "Practical example: savepoints and an error-rate cap",
      "kicker": "6",
      "layout": "wide",
      "covers": [
        "Practical example"
      ],
      "blocks": [
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "One batch = one transaction",
            "provenance": "conceptual",
            "direction": "down",
            "desc": "BEGIN opens the batch transaction. For each row a savepoint is set and the insert is tried. On success the savepoint is released. On failure the transaction rolls back to the savepoint, which undoes only that row, and the row is written to the dead-letter table. After all rows, if the error rate is above the cap the whole transaction rolls back; otherwise it commits.",
            "nodes": [
              {
                "id": "begin",
                "label": "BEGIN",
                "shape": "pill"
              },
              {
                "id": "sp",
                "label": "SAVEPOINT row_sp",
                "sub": "per row"
              },
              {
                "id": "ins",
                "label": "INSERT row",
                "shape": "diamond"
              },
              {
                "id": "rel",
                "label": "RELEASE row_sp",
                "tone": "result"
              },
              {
                "id": "rb",
                "label": "ROLLBACK TO row_sp",
                "sub": "+ dead letter",
                "tone": "warning"
              },
              {
                "id": "rate",
                "label": "error rate > 0.4?",
                "shape": "diamond"
              },
              {
                "id": "commit",
                "label": "COMMIT",
                "shape": "pill",
                "tone": "result"
              },
              {
                "id": "abort",
                "label": "ROLLBACK + raise",
                "shape": "pill",
                "tone": "warning"
              }
            ],
            "edges": [
              {
                "from": "begin",
                "to": "sp"
              },
              {
                "from": "sp",
                "to": "ins"
              },
              {
                "from": "ins",
                "to": "rel",
                "label": "ok"
              },
              {
                "from": "ins",
                "to": "rb",
                "label": "error"
              },
              {
                "from": "rel",
                "to": "rate",
                "label": "after last row"
              },
              {
                "from": "rb",
                "to": "rate",
                "label": "after last row"
              },
              {
                "from": "rate",
                "to": "commit",
                "label": "no"
              },
              {
                "from": "rate",
                "to": "abort",
                "label": "yes"
              }
            ],
            "caption": "Not shown: after each row that is not the last, the loop goes back to `SAVEPOINT`."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "Dead letters per row, abort on a systemic error rate (SQLite)",
            "lang": "python",
            "run": "cpython",
            "code": "import json\nimport sqlite3\n\ndb = sqlite3.connect(\":memory:\", isolation_level=None)  # manage transactions explicitly\ndb.executescript(\"\"\"\nCREATE TABLE fact_orders(order_id INT PRIMARY KEY, amount REAL NOT NULL CHECK (amount >= 0));\nCREATE TABLE dead_letter(payload TEXT, error TEXT);\n\"\"\")\nMAX_ERROR_RATE = 0.4\n\ndef load(batch):\n    errors = 0\n    db.execute(\"BEGIN\")\n    for row in batch:\n        db.execute(\"SAVEPOINT row_sp\")\n        try:\n            db.execute(\"INSERT INTO fact_orders VALUES (?, ?)\", (int(row[\"id\"]), float(row[\"amount\"])))\n            db.execute(\"RELEASE row_sp\")\n        except (ValueError, KeyError, sqlite3.IntegrityError) as e:\n            db.execute(\"ROLLBACK TO row_sp\")\n            db.execute(\"RELEASE row_sp\")\n            db.execute(\"INSERT INTO dead_letter VALUES (?, ?)\", (json.dumps(row), f\"{type(e).__name__}: {e}\"))\n            errors += 1\n    if errors / len(batch) > MAX_ERROR_RATE:\n        db.execute(\"ROLLBACK\")\n        raise RuntimeError(f\"{errors}/{len(batch)} rows failed - batch rejected\")\n    db.execute(\"COMMIT\")\n    return errors\n\nbatch = [{\"id\": \"1\", \"amount\": \"10\"}, {\"id\": \"2\", \"amount\": \"-5\"}, {\"id\": \"x\", \"amount\": \"1\"},\n         {\"id\": \"3\", \"amount\": \"7\"}, {\"id\": \"1\", \"amount\": \"9\"}, {\"id\": \"4\", \"amount\": \"3\"}]\ntry:\n    load(batch)\nexcept RuntimeError as e:\n    print(\"aborted:\", e)\nprint(\"loaded:\", db.execute(\"SELECT * FROM fact_orders\").fetchall())\nprint(\"dead letters:\", db.execute(\"SELECT error FROM dead_letter\").fetchall())\n\nprint(\"second batch errors:\", load([{\"id\": \"5\", \"amount\": \"1\"}, {\"id\": \"6\", \"amount\": \"2\"}, {\"id\": \"7\"}]))\nprint(\"dead letters:\", db.execute(\"SELECT COUNT(*) FROM dead_letter\").fetchone()[0])",
            "output": {
              "kind": "text",
              "text": "aborted: 3/6 rows failed - batch rejected\nloaded: []\ndead letters: []\nsecond batch errors: 1\ndead letters: 1"
            },
            "walkthrough": [
              {
                "lines": [
                  4,
                  4
                ],
                "md": "`isolation_level=None`: Python does not open transactions for you; the code issues `BEGIN` itself."
              },
              {
                "lines": [
                  14,
                  18
                ],
                "md": "Each row gets a savepoint; a good insert releases it."
              },
              {
                "lines": [
                  19,
                  23
                ],
                "md": "A bad row (`ValueError`, `KeyError`, `IntegrityError`) rolls back **only to its savepoint** and goes to `dead_letter`."
              },
              {
                "lines": [
                  24,
                  26
                ],
                "md": "Above 40% errors the **whole batch** is rolled back and rejected."
              },
              {
                "lines": [
                  30,
                  31
                ],
                "md": "First batch: amount -5 breaks the CHECK, `x` is not an int, id 1 repeats. 3 of 6 fail (0.5 > 0.4)."
              },
              {
                "lines": [
                  39,
                  40
                ],
                "md": "Second batch: the row without `amount` raises `KeyError`. 1 of 3 (0.33) is under the cap, so it commits."
              }
            ],
            "outputNote": "The source code is printed without its output; the output shown is from running it unchanged."
          }
        },
        {
          "type": "callout",
          "tone": "warning",
          "title": "Why are the first dead letters gone?",
          "md": "They were written **inside the transaction that was rolled back**. Write dead letters on a **separate connection** or **after the decision** to keep them for aborted batches."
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
              "title": "Classify: (a) HTTP 503, (b) \"2024-13-45\" in a date column, (c) a new column appeared in the source file.",
              "md": "(a) **transient**, retry; (b) **row-level**, dead-letter; (c) **batch-level** schema drift, fail and alert (or handle via a schema evolution policy)."
            },
            {
              "title": "Why did the first batch's dead-letter rows also disappear in the practical example?",
              "md": "They were written inside the same transaction that was rolled back. Write dead letters on a separate connection or after the decision if you want to keep them."
            },
            {
              "title": "What context should an alert include?",
              "md": "Job, run id, logical date, step, error class and message, row counts so far, and a link to logs or the dead-letter rows."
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
          "type": "compare",
          "left": {
            "title": "Wrong",
            "tone": "warning",
            "blocks": [
              {
                "type": "code",
                "lang": "python",
                "code": "except Exception: pass"
              },
              {
                "type": "prose",
                "md": "Loses data **silently**."
              }
            ]
          },
          "right": {
            "title": "Right",
            "tone": "result",
            "blocks": [
              {
                "type": "prose",
                "md": "Catch **specific** errors, dead-letter the row **with the reason and run id**, and count failures."
              }
            ]
          }
        },
        {
          "type": "bullets",
          "style": "cross",
          "items": [
            "**Retrying permanent errors** (bad data) forever.",
            "**Committing row by row**, leaving partial batches after a crash.",
            "Dead-letter tables **nobody monitors or replays**.",
            "Alerts **without run id or context**."
          ]
        },
        {
          "type": "bullets",
          "style": "check",
          "items": [
            "**Validate in bulk** first; row-by-row savepoints only for the failing subset.",
            "Classify exceptions into a **small set of custom types**.",
            "**Cap the dead-letter ratio** per batch.",
            "Make **replays idempotent** and mark replayed rows.",
            "Log **structured errors** (JSON) with run id."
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
        "How do you handle bad records without stopping the pipeline?",
        "What is the difference between transient and permanent errors?",
        "How do you keep the target consistent if a job crashes mid-load?",
        "What is a dead-letter queue?"
      ],
      "blocks": [
        {
          "type": "steps",
          "items": [
            {
              "title": "How do you handle bad records without stopping the pipeline?",
              "md": "Validate and route failing rows to a dead-letter table with the error and run id, load the rest, **alert if the failure rate passes a threshold**, and replay fixed rows later."
            },
            {
              "title": "What is the difference between transient and permanent errors?",
              "md": "**Transient** (timeouts, throttling, deadlocks) may succeed on retry. **Permanent** (bad data, bugs, auth failures) will fail again and need quarantine or a fix."
            },
            {
              "title": "How do you keep the target consistent if a job crashes mid-load?",
              "md": "Load each batch in **one transaction** (or into a staging table, then swap), and make steps **idempotent** so the rerun produces the correct final state."
            },
            {
              "title": "What is a dead-letter queue?",
              "md": "A holding place (**topic or table**) for messages or rows that cannot be processed, kept with failure details for inspection and replay."
            }
          ]
        }
      ]
    }
  ],
  "takeaways": [
    "Classify: transient, row-level data, batch-level data, bug, infrastructure.",
    "Retry only transient errors.",
    "Bad rows go to a dead-letter table with reason and run id.",
    "Fail the batch when the error rate is too high.",
    "Transactions and savepoints keep the target consistent.",
    "Alerts need context; dead letters need replay."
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
    "reviewer": "HTD4",
    "notes": [
      "Content: passed. Five error types with responses, transactions/savepoints, custom error types, dead-letter DDL, FK routing example, architecture, practical example, 3 exercises, mistakes, best practices and 4 interview answers match the source. Code fences 0,1,2,4 verbatim; Mermaid (fence 3) redrawn with the same 8 nodes and 9 edges, edge labels taken from the printed explanation. PGlite (2 loaded, 1 dead letter) and cpython outputs are real (gate 160/160); the two-customer stand-in is stated in the outputNote; all walkthrough line ranges checked.",
      "Visual: passed. Static: 2 diagrams, 0 broken refs, 0 long labels, 0 crowded. PDF: 8 pages, 0 missing headings or code lines, 0 out-of-page, 0 overlaps, 0 blank. DOM 390/1280 light/dark: 0 issues. Limitation: no screenshot review (round rule)."
    ]
  }
});
