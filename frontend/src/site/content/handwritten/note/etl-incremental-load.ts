import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/etl/etl-incremental-load.md (/notes/etl-incremental-load). Converter TD4. */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "note:etl-incremental-load",
  "sourceHash": "6933a8f4ca6e",
  "title": "Incremental load: only what changed, nothing missed",
  "summary": "How an incremental load reads rows above a stored high watermark, upserts them on the business key, and advances the watermark in the same transaction, with a lookback window for late-arriving rows and the usual traps: boundaries, clock skew and deletes.",
  "sections": [
    {
      "id": "big-idea",
      "heading": "Too big to reload: load the changes",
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
          "md": "Extract rows whose **change column** (`updated_at`, an increasing id, a date) is greater than a stored **high watermark**, **merge** them into the target, and **advance the watermark only after the load commits**."
        },
        {
          "type": "compare",
          "left": {
            "title": "Gains",
            "tone": "result",
            "blocks": [
              {
                "type": "bullets",
                "style": "check",
                "items": [
                  "Runs in **minutes instead of hours** on large tables.",
                  "**Lower load** on the source and lower warehouse cost."
                ]
              }
            ]
          },
          "right": {
            "title": "Risk",
            "tone": "warning",
            "blocks": [
              {
                "type": "bullets",
                "style": "cross",
                "items": [
                  "Easy to get **subtly wrong**: late-arriving rows, clock skew and deletes."
                ]
              }
            ]
          },
          "verdict": "The core skill: load only what changed **without missing or duplicating** rows."
        }
      ]
    },
    {
      "id": "how",
      "heading": "How it works: five steps and a lookback",
      "kicker": "2",
      "layout": "wide",
      "covers": [
        "How it works"
      ],
      "blocks": [
        {
          "type": "steps",
          "items": [
            {
              "title": "Read the last watermark",
              "md": "From a **control table**."
            },
            {
              "title": "Compute the new upper bound",
              "md": "e.g. `max(updated_at)` in the source, or `now() - safety lag`."
            },
            {
              "title": "Extract the window",
              "md": "`watermark - lookback < updated_at <= upper_bound`"
            },
            {
              "title": "Upsert into the target",
              "md": "On the **business key**."
            },
            {
              "title": "Save the new watermark",
              "md": "`upper_bound`, **in the same transaction**.",
              "tone": "result"
            }
          ]
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "timeline",
            "title": "The window, with its lookback",
            "provenance": "conceptual",
            "desc": "The run reads from the watermark minus the lookback (excluded) up to the upper bound (included). The overlap between watermark minus lookback and the watermark is read again on purpose to catch late commits; the upsert makes re-reading it harmless.",
            "nodes": [
              {
                "id": "lb",
                "label": "watermark - lookback",
                "sub": "excluded",
                "tone": "warning"
              },
              {
                "id": "wm",
                "label": "watermark",
                "sub": "last run's upper bound"
              },
              {
                "id": "ub",
                "label": "upper_bound",
                "sub": "included; new watermark",
                "tone": "result"
              }
            ],
            "edges": [
              {
                "from": "lb",
                "to": "wm",
                "label": "overlap, re-read"
              },
              {
                "from": "wm",
                "to": "ub",
                "label": "new rows"
              }
            ],
            "caption": "The **lookback** re-reads a small overlap to catch late commits; the **upsert** makes the overlap harmless."
          }
        }
      ]
    },
    {
      "id": "syntax",
      "heading": "Syntax: control table and one transactional run",
      "kicker": "3",
      "layout": "wide",
      "covers": [
        "Syntax and configuration"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "-- control table\nCREATE TABLE etl_watermark (\n  job_name   TEXT PRIMARY KEY,\n  high_water TIMESTAMPTZ NOT NULL\n);\n\n-- one run, in one transaction\nBEGIN;\nINSERT INTO target (...)\nSELECT ... FROM source\nWHERE updated_at >  (SELECT high_water FROM etl_watermark WHERE job_name = 'orders') - interval '10 minutes'\n  AND updated_at <= :upper_bound\nON CONFLICT (id) DO UPDATE SET ... = EXCLUDED....;\n\nUPDATE etl_watermark SET high_water = :upper_bound WHERE job_name = 'orders';\nCOMMIT;",
          "caption": "As printed (`...` stands for your columns; `:upper_bound` is a bind parameter).",
          "annotations": [
            {
              "line": 3,
              "note": "One **watermark per job**.",
              "tone": "definition"
            },
            {
              "line": 11,
              "note": "Lower bound: stored watermark **minus a 10-minute lookback**."
            },
            {
              "line": 12,
              "note": "Upper bound **inclusive**."
            },
            {
              "line": 13,
              "note": "**Upsert** on the key: rows read twice are just overwritten."
            },
            {
              "line": 15,
              "note": "Advance the watermark **inside the same transaction**.",
              "tone": "result"
            }
          ]
        }
      ]
    },
    {
      "id": "examples",
      "heading": "Example: load the next quarter, advance the watermark",
      "kicker": "4",
      "layout": "wide",
      "covers": [
        "Examples"
      ],
      "blocks": [
        {
          "type": "example",
          "example": {
            "title": "Watermark-driven load in one statement",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS etl_watermark, fact_orders, orders CASCADE;\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date, freight numeric);\nINSERT INTO orders VALUES\n  (10700, 'SAVEA', '1997-10-10', 65.10), (10807, 'FRANS', '1997-12-31', 1.36),\n  (10808, 'OLDWO', '1998-01-01', 45.53), (10900, 'WELLI', '1998-03-06', 1.66), (10990, 'ERNSH', '1998-03-31', 117.61),\n  (11000, 'RATTC', '1998-04-06', 55.12);",
            "code": "CREATE TEMP TABLE etl_watermark (job_name TEXT PRIMARY KEY, high_water DATE NOT NULL);\nINSERT INTO etl_watermark VALUES ('fact_orders', DATE '1997-12-31');\n\nCREATE TEMP TABLE fact_orders (order_id INT PRIMARY KEY, customer_id TEXT, order_date DATE, freight NUMERIC);\nINSERT INTO fact_orders\nSELECT order_id, customer_id, order_date, freight FROM orders WHERE order_date <= DATE '1997-12-31';\n\nWITH bounds AS (\n  SELECT w.high_water AS lo, DATE '1998-03-31' AS hi\n  FROM etl_watermark w WHERE w.job_name = 'fact_orders'\n), loaded AS (\n  INSERT INTO fact_orders (order_id, customer_id, order_date, freight)\n  SELECT o.order_id, o.customer_id, o.order_date, o.freight\n  FROM orders o, bounds b\n  WHERE o.order_date > b.lo AND o.order_date <= b.hi\n  ON CONFLICT (order_id) DO UPDATE\n    SET freight = EXCLUDED.freight, customer_id = EXCLUDED.customer_id\n  RETURNING order_id\n)\nUPDATE etl_watermark w\nSET high_water = (SELECT hi FROM bounds)\nWHERE w.job_name = 'fact_orders'\nRETURNING w.high_water, (SELECT COUNT(*) FROM loaded) AS rows_loaded",
            "output": {
              "kind": "table",
              "columns": [
                "high_water",
                "rows_loaded"
              ],
              "rows": [
                [
                  "1998-03-31",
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
                "md": "Control table: `fact_orders` is loaded up to 1997-12-31."
              },
              {
                "lines": [
                  4,
                  6
                ],
                "md": "The target already holds every order up to that date."
              },
              {
                "lines": [
                  8,
                  10
                ],
                "md": "`bounds`: low = stored watermark, high = 1998-03-31."
              },
              {
                "lines": [
                  11,
                  19
                ],
                "md": "`loaded`: upsert the orders **after** low and **up to** high, returning their ids."
              },
              {
                "lines": [
                  20,
                  23
                ],
                "md": "In the **same statement** (so the same transaction), move the watermark to high and report how many rows loaded."
              }
            ],
            "outputNote": "The printed note runs this on Northwind; here `orders` is a 6-row stand-in. Three of its orders fall in the 1998-01-01 to 1998-03-31 window; the April order is left for the next run."
          }
        }
      ]
    },
    {
      "id": "architecture",
      "heading": "Architecture: read, upsert, advance",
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
            "title": "The watermark closes the loop",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "The extract step reads the watermark table and the source, taking rows above the watermark. It upserts them into the target and advances the watermark, which is written back to the watermark table.",
            "nodes": [
              {
                "id": "ctl",
                "label": "watermark table",
                "shape": "db",
                "tone": "definition"
              },
              {
                "id": "src",
                "label": "source",
                "shape": "db"
              },
              {
                "id": "ext",
                "label": "extract rows",
                "sub": "above watermark"
              },
              {
                "id": "up",
                "label": "upsert into target"
              },
              {
                "id": "tgt",
                "label": "target",
                "shape": "db",
                "tone": "result"
              },
              {
                "id": "adv",
                "label": "advance watermark",
                "tone": "result"
              }
            ],
            "edges": [
              {
                "from": "ctl",
                "to": "ext"
              },
              {
                "from": "src",
                "to": "ext"
              },
              {
                "from": "ext",
                "to": "up"
              },
              {
                "from": "up",
                "to": "tgt"
              },
              {
                "from": "up",
                "to": "adv"
              },
              {
                "from": "adv",
                "to": "ctl",
                "style": "dashed"
              }
            ],
            "caption": "The printed note's Mermaid diagram, redrawn. The watermark is written **only after the upsert succeeds**, in the same transaction, so a failed run simply re-reads the same window."
          }
        }
      ]
    },
    {
      "id": "practical",
      "heading": "Practical example: a late row caught by the lookback",
      "kicker": "6",
      "layout": "wide",
      "covers": [
        "Practical example"
      ],
      "blocks": [
        {
          "type": "example",
          "example": {
            "title": "Watermark, lookback, upsert, atomic update",
            "lang": "python",
            "run": "cpython",
            "code": "import sqlite3\n\nsrc = sqlite3.connect(\":memory:\")\nsrc.execute(\"CREATE TABLE orders(order_id INT PRIMARY KEY, amount REAL, updated_at INT)\")\nwh = sqlite3.connect(\":memory:\")\nwh.executescript(\"\"\"\nCREATE TABLE fact_orders(order_id INT PRIMARY KEY, amount REAL, updated_at INT);\nCREATE TABLE etl_watermark(job TEXT PRIMARY KEY, high_water INT);\nINSERT INTO etl_watermark VALUES ('orders', 0);\n\"\"\")\nLOOKBACK = 5  # re-read this many time units to catch late commits\n\ndef run():\n    hw = wh.execute(\"SELECT high_water FROM etl_watermark WHERE job='orders'\").fetchone()[0]\n    upper = src.execute(\"SELECT COALESCE(MAX(updated_at), 0) FROM orders\").fetchone()[0]\n    rows = src.execute(\"SELECT order_id, amount, updated_at FROM orders WHERE updated_at > ? AND updated_at <= ?\",\n                       (hw - LOOKBACK, upper)).fetchall()\n    with wh:  # load + watermark commit together\n        wh.executemany(\"\"\"INSERT INTO fact_orders VALUES (?,?,?)\n                          ON CONFLICT(order_id) DO UPDATE SET amount=excluded.amount, updated_at=excluded.updated_at\"\"\", rows)\n        wh.execute(\"UPDATE etl_watermark SET high_water=? WHERE job='orders'\", (max(hw, upper),))\n    return len(rows)\n\nsrc.executemany(\"INSERT INTO orders VALUES (?,?,?)\", [(1, 10, 100), (2, 20, 101)])\nprint(\"run 1 rows:\", run())\nsrc.execute(\"INSERT INTO orders VALUES (3, 30, 99)\")      # late arrival with older timestamp\nsrc.execute(\"UPDATE orders SET amount=25, updated_at=103 WHERE order_id=2\")\nprint(\"run 2 rows:\", run())\nprint(\"run 3 rows:\", run())                               # rerun is harmless\nprint(wh.execute(\"SELECT * FROM fact_orders ORDER BY order_id\").fetchall())\nassert wh.execute(\"SELECT COUNT(*) FROM fact_orders\").fetchone()[0] == 3",
            "output": {
              "kind": "text",
              "text": "run 1 rows: 2\nrun 2 rows: 3\nrun 3 rows: 3\n[(1, 10.0, 100), (2, 25.0, 103), (3, 30.0, 99)]"
            },
            "walkthrough": [
              {
                "lines": [
                  3,
                  10
                ],
                "md": "Source `orders`; warehouse `fact_orders` and a watermark starting at 0."
              },
              {
                "lines": [
                  11,
                  11
                ],
                "md": "Lookback of 5 time units."
              },
              {
                "lines": [
                  14,
                  17
                ],
                "md": "Read the watermark, take `MAX(updated_at)` as the upper bound, extract the window with the lookback."
              },
              {
                "lines": [
                  18,
                  21
                ],
                "md": "Upsert and move the watermark in **one transaction** (`with wh:`)."
              },
              {
                "lines": [
                  24,
                  25
                ],
                "md": "Run 1 loads orders 1 and 2."
              },
              {
                "lines": [
                  26,
                  28
                ],
                "md": "Order 3 arrives **late** with timestamp 99, below the watermark 101; order 2 changes. Run 2 still reads 3 rows."
              },
              {
                "lines": [
                  29,
                  31
                ],
                "md": "Run 3 re-reads the same rows: the upsert makes it harmless. 3 orders, amount 25 for order 2."
              }
            ],
            "outputNote": "The source code is printed without its output; the output shown is from running it unchanged."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "The window each run reads",
            "lang": "python",
            "run": "cpython",
            "code": "LOOKBACK = 5\nhw = 0                                    # watermark before run 1\nfor run, upper in [(1, 101), (2, 103), (3, 103)]:   # MAX(updated_at) at each run\n    print(f\"run {run}: reads ({hw - LOOKBACK}, {upper}]  new watermark {max(hw, upper)}\")\n    hw = max(hw, upper)",
            "output": {
              "kind": "text",
              "text": "run 1: reads (-5, 101]  new watermark 101\nrun 2: reads (96, 103]  new watermark 103\nrun 3: reads (98, 103]  new watermark 103"
            },
            "walkthrough": [
              {
                "lines": [
                  3,
                  3
                ],
                "md": "Upper bounds are the source's `MAX(updated_at)` at each run above: 101, then 103 after order 2 is updated."
              },
              {
                "lines": [
                  4,
                  5
                ],
                "md": "Same window rule as `run()`: `(hw - LOOKBACK, upper]`, then the watermark moves up."
              }
            ]
          }
        },
        {
          "type": "margin",
          "tone": "result",
          "md": "Run 2's window starts at **96**, so order 3 at **99** is caught although the watermark was already 101."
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
              "title": "Why must the watermark update be in the same transaction as the load?",
              "md": "Load commits, watermark does not: the next run re-reads (**harmless** with upserts). Watermark commits, load does not: rows are **skipped forever**."
            },
            {
              "title": "Why use `max(updated_at)` as the new watermark instead of `now()`?",
              "md": "**Clocks differ** between servers and in-flight transactions may commit with earlier timestamps; the data's own maximum (plus a lookback) avoids gaps."
            },
            {
              "title": "Incremental loads on `updated_at` miss hard deletes. Give two fixes.",
              "md": "**Soft deletes** at the source (`deleted_at` updated with `updated_at`), or log-based **CDC**; a periodic key reconciliation also works."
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
            "Using `>=` **without an upsert**, duplicating boundary rows.",
            "**Advancing the watermark before** the load commits.",
            "Watermark on a column that is **not updated on every change**.",
            "**No lookback**, so late-committing transactions are skipped.",
            "Plain `INSERT` instead of upsert, so **reruns duplicate**."
          ]
        },
        {
          "type": "bullets",
          "style": "check",
          "items": [
            "**Index the watermark column** at the source.",
            "Keep a **lookback window** and make the load **idempotent**.",
            "Store watermarks **per job** (and per partition if parallel).",
            "Schedule periodic **full reconciliations** to catch drift.",
            "Support **backfills** by letting the job accept explicit `lo`/`hi` bounds."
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
        "What is a high watermark?",
        "How do you handle late-arriving data in an incremental load?",
        "How do you backfill an incremental table?",
        "Incremental load vs CDC?"
      ],
      "blocks": [
        {
          "type": "steps",
          "items": [
            {
              "title": "What is a high watermark?",
              "md": "The **largest change-column value already loaded**, stored in a control table. The next run extracts rows above it."
            },
            {
              "title": "How do you handle late-arriving data in an incremental load?",
              "md": "Re-read a **lookback window** below the watermark and **upsert**, so late rows are picked up and already-loaded rows are just overwritten."
            },
            {
              "title": "How do you backfill an incremental table?",
              "md": "Run the same job with **explicit historical bounds** (partition by partition); because it upserts, overlapping windows are safe."
            }
          ]
        },
        {
          "type": "comparison",
          "title": "Incremental load vs CDC?",
          "rowHeader": "Approach",
          "columns": [
            {
              "title": "How it reads"
            },
            {
              "title": "Misses",
              "tone": "warning"
            }
          ],
          "rows": [
            {
              "label": "Incremental query",
              "cells": [
                "**Polls** a change column",
                "Hard deletes and intermediate versions"
              ],
              "verdict": "neutral"
            },
            {
              "label": "CDC",
              "cells": [
                "Reads every insert, update and delete from the **database log**",
                "Nothing in the log"
              ],
              "verdict": "good"
            }
          ]
        }
      ]
    }
  ],
  "takeaways": [
    "Load rows where `watermark < change_col <= upper_bound`.",
    "Advance the watermark in the same transaction as the load.",
    "Lookback window plus upsert handles late data.",
    "Upsert makes reruns and overlaps safe.",
    "Hard deletes need soft deletes or CDC.",
    "Accept explicit bounds for backfills."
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
    "reviewer": "HTD4",
    "notes": [
      "Content: passed. Definition, gains and risks, 5 steps, lookback, control-table syntax, the one-statement watermark example, architecture (Mermaid fence 2 redrawn, 6 nodes, 6 edges), the late-row practical example, the new window-per-run cpython example, exercises, mistakes, best practices and 4 interview answers match the source. Code fences 0,1,3 verbatim; PGlite (high_water 1998-03-31, 3 rows) and both cpython outputs real (gate 160/160); 6-row stand-in stated; `with wh:` is atomic here because the statements are DML; walkthrough and annotation lines checked.",
      "Visual: passed. Static: 2 diagrams, 0 broken refs, 0 long labels, 0 crowded. PDF: 8 pages, 0 missing headings or code lines, 0 out-of-page, 0 overlaps, 0 blank. DOM 390/1280 light/dark: 0 issues. Limitation: no screenshot review (round rule)."
    ]
  }
});
