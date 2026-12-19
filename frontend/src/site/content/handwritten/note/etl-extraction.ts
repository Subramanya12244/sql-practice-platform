import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/etl/etl-extraction.md (/notes/etl-extraction). Converter TD4. */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "note:etl-extraction",
  "sourceHash": "723eb26151be",
  "title": "Data extraction: the first, most fragile step",
  "summary": "How a pipeline reads from databases, files, APIs and streams into a staging area with metadata: full, incremental, CDC, file and API methods, bounded watermark windows, keyset pagination, and how to avoid hurting the source.",
  "sections": [
    {
      "id": "big-idea",
      "heading": "Read the source, land it, record how",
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
          "title": "Definition",
          "md": "Extraction **reads records from a source system** (database, file, API, event stream) and **lands them in a staging area**, together with **metadata** about when and how they were read."
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Four kinds of source, one staging area",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "Records are read from a database, files, an API or an event stream and land in a staging area together with metadata about when and how they were read.",
            "nodes": [
              {
                "id": "db",
                "label": "database",
                "shape": "db"
              },
              {
                "id": "file",
                "label": "file",
                "shape": "doc"
              },
              {
                "id": "api",
                "label": "API"
              },
              {
                "id": "stream",
                "label": "event stream",
                "shape": "queue"
              },
              {
                "id": "stg",
                "label": "staging area",
                "sub": "raw rows + metadata",
                "shape": "db",
                "tone": "result"
              }
            ],
            "edges": [
              {
                "from": "db",
                "to": "stg"
              },
              {
                "from": "file",
                "to": "stg"
              },
              {
                "from": "api",
                "to": "stg"
              },
              {
                "from": "stream",
                "to": "stg"
              }
            ]
          }
        },
        {
          "type": "bullets",
          "style": "arrow",
          "items": [
            "Sources are **owned by other teams**, change without notice and **must not be slowed down** by your pipeline.",
            "A heavy extract query can **lock or slow a production database**.",
            "**Missed rows** at extraction can never be recovered downstream.",
            "The method (full, incremental, CDC) decides **cost, latency and correctness** of the whole pipeline."
          ]
        }
      ]
    },
    {
      "id": "methods",
      "heading": "How it works: five extraction methods",
      "kicker": "2",
      "layout": "wide",
      "covers": [
        "How it works"
      ],
      "blocks": [
        {
          "type": "comparison",
          "title": "Common extraction methods",
          "rowHeader": "Method",
          "columns": [
            {
              "title": "How"
            },
            {
              "title": "Good for",
              "tone": "result"
            }
          ],
          "rows": [
            {
              "label": "Full extract",
              "cells": [
                "`SELECT *` every run",
                "Small or reference tables"
              ]
            },
            {
              "label": "Incremental query",
              "cells": [
                "`WHERE updated_at > :watermark`",
                "Tables with a reliable change column"
              ]
            },
            {
              "label": "CDC",
              "cells": [
                "Read the database log",
                "Large, busy tables; deletes needed"
              ]
            },
            {
              "label": "File drop",
              "cells": [
                "Read new CSV/JSON files",
                "Partners, legacy systems"
              ]
            },
            {
              "label": "API",
              "cells": [
                "Paginated HTTP calls",
                "SaaS sources"
              ]
            }
          ]
        },
        {
          "type": "glossary",
          "items": [
            {
              "term": "source",
              "md": "Which system and table was read."
            },
            {
              "term": "extract time",
              "md": "When it was read."
            },
            {
              "term": "range read",
              "md": "The watermark window or page."
            },
            {
              "term": "row count",
              "md": "How many rows came back."
            }
          ]
        },
        {
          "type": "margin",
          "tone": "definition",
          "md": "Every extract should record these **four facts**."
        }
      ]
    },
    {
      "id": "syntax",
      "heading": "Syntax: a bounded window and a paginated API",
      "kicker": "3",
      "layout": "wide",
      "covers": [
        "Syntax and configuration"
      ],
      "blocks": [
        {
          "type": "diagram",
          "spec": {
            "kind": "timeline",
            "title": "One bounded extract window",
            "provenance": "conceptual",
            "desc": "The window starts just after the last watermark, which is excluded because the previous run already read it, and ends at the current high watermark, which is included. The next run starts from this high watermark.",
            "nodes": [
              {
                "id": "lo",
                "label": ":last_watermark",
                "sub": "excluded (>)"
              },
              {
                "id": "hi",
                "label": ":current_high_watermark",
                "sub": "included (<=)",
                "tone": "result"
              },
              {
                "id": "next",
                "label": "next run",
                "sub": "starts from this high"
              }
            ],
            "edges": [
              {
                "from": "lo",
                "to": "hi",
                "label": "rows read this run"
              },
              {
                "from": "hi",
                "to": "next",
                "label": "saved as new low"
              }
            ],
            "caption": "Both ends bound the read: no row is read twice, none is skipped."
          }
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "SELECT order_id, customer_id, order_date, freight\nFROM orders\nWHERE order_date >  :last_watermark\n  AND order_date <= :current_high_watermark\nORDER BY order_date, order_id;",
          "caption": "Incremental database extract with bound parameters, as printed.",
          "annotations": [
            {
              "line": 3,
              "note": "Lower bound **exclusive**: the previous run already took it."
            },
            {
              "line": 4,
              "note": "Upper bound **inclusive** and fixed for this run.",
              "tone": "result"
            },
            {
              "line": 5,
              "note": "A stable order (date, then id) for chunked reads."
            }
          ]
        },
        {
          "type": "code",
          "lang": "python",
          "code": "import requests\npage, rows = 1, []\nwhile True:\n    r = requests.get(\"https://api.example.com/orders\", params={\"page\": page, \"per_page\": 500}, timeout=30)\n    r.raise_for_status()\n    batch = r.json()[\"data\"]\n    if not batch:\n        break\n    rows.extend(batch)\n    page += 1",
          "caption": "Paginated API extraction, as printed. Not executed: it needs network.",
          "annotations": [
            {
              "line": 4,
              "note": "Fixed page size and a **timeout** on every call.",
              "tone": "definition"
            },
            {
              "line": 5,
              "note": "HTTP errors raise instead of passing silently."
            },
            {
              "line": 7,
              "note": "An **empty page** ends the loop."
            },
            {
              "line": 10,
              "note": "Next page."
            }
          ]
        }
      ]
    },
    {
      "id": "examples",
      "heading": "Examples: a window with metadata, and size first",
      "kicker": "4",
      "layout": "wide",
      "covers": [
        "Examples"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "SELECT order_id,\n       customer_id,\n       order_date,\n       freight,\n       now()          AS _extracted_at,\n       'northwind.orders' AS _source\nFROM orders\nWHERE order_date >  DATE '1997-12-31'\n  AND order_date <= DATE '1998-03-31'\nORDER BY order_date, order_id\nLIMIT 5",
          "caption": "Extract one bounded window of Northwind orders with metadata columns, as printed. Not re-run here: `now()` differs on every run.",
          "annotations": [
            {
              "line": 5,
              "note": "`_extracted_at`: when this row was read.",
              "tone": "definition"
            },
            {
              "line": 6,
              "note": "`_source`: where it came from.",
              "tone": "definition"
            },
            {
              "line": 8,
              "note": "Window: after 1997-12-31, up to and including 1998-03-31."
            }
          ]
        },
        {
          "type": "example",
          "example": {
            "title": "How many rows per year before you pull",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS orders CASCADE;\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, order_date date, freight numeric);\nINSERT INTO orders VALUES\n  (10248, 'VINET', '1996-07-04', 32.38), (10249, 'TOMSP', '1996-07-05', 11.61), (10250, 'HANAR', '1996-07-08', 65.83),\n  (10400, 'EASTC', '1997-01-01', 83.93), (10700, 'SAVEA', '1997-10-10', 65.10),\n  (10808, 'OLDWO', '1998-01-01', 45.53), (10900, 'WELLI', '1998-03-06', 1.66), (11077, 'RATTC', '1998-05-06', 8.53);",
            "code": "SELECT date_trunc('year', order_date)::date AS year, COUNT(*) AS rows\nFROM orders\nGROUP BY 1\nORDER BY 1",
            "output": {
              "kind": "table",
              "columns": [
                "year",
                "rows"
              ],
              "rows": [
                [
                  "1996-01-01",
                  "3"
                ],
                [
                  "1997-01-01",
                  "2"
                ],
                [
                  "1998-01-01",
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
                "md": "`date_trunc('year', ...)` maps each order to 1 January of its year."
              },
              {
                "lines": [
                  3,
                  4
                ],
                "md": "One count per year, oldest first: a cheap way to size the extract."
              }
            ],
            "outputNote": "Run on an 8-order Northwind-shaped sample, not the full Northwind table the printed note uses."
          }
        }
      ]
    },
    {
      "id": "architecture",
      "heading": "Architecture: one landing area, one extract log",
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
            "title": "Three extractors, one landing area",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "An OLTP database is read by an incremental query, a REST API by a paginator, and a file drop by a file reader. All three write into one landing area, which records what was read in an extract log.",
            "nodes": [
              {
                "id": "db",
                "label": "OLTP database",
                "shape": "db"
              },
              {
                "id": "api",
                "label": "REST API"
              },
              {
                "id": "files",
                "label": "file drop",
                "shape": "doc"
              },
              {
                "id": "q",
                "label": "incremental query"
              },
              {
                "id": "pg",
                "label": "paginator"
              },
              {
                "id": "rd",
                "label": "file reader"
              },
              {
                "id": "land",
                "label": "landing area",
                "shape": "db",
                "tone": "result"
              },
              {
                "id": "meta",
                "label": "extract log",
                "shape": "note",
                "tone": "definition"
              }
            ],
            "edges": [
              {
                "from": "db",
                "to": "q"
              },
              {
                "from": "api",
                "to": "pg"
              },
              {
                "from": "files",
                "to": "rd"
              },
              {
                "from": "q",
                "to": "land"
              },
              {
                "from": "pg",
                "to": "land"
              },
              {
                "from": "rd",
                "to": "land"
              },
              {
                "from": "land",
                "to": "meta"
              }
            ],
            "caption": "The printed note's Mermaid diagram, redrawn. Downstream steps **do not care where data came from**."
          }
        }
      ]
    },
    {
      "id": "practical",
      "heading": "Practical example: keyset pagination in chunks",
      "kicker": "6",
      "layout": "wide",
      "covers": [
        "Practical example"
      ],
      "blocks": [
        {
          "type": "compare",
          "left": {
            "title": "OFFSET",
            "tone": "warning",
            "blocks": [
              {
                "type": "code",
                "lang": "sql",
                "code": "... ORDER BY order_id LIMIT 250 OFFSET 750"
              },
              {
                "type": "prose",
                "md": "**Rescans** skipped rows, and **shifts** if rows change during the extract: missed or duplicate rows."
              }
            ]
          },
          "right": {
            "title": "Keyset",
            "tone": "result",
            "blocks": [
              {
                "type": "code",
                "lang": "sql",
                "code": "... WHERE order_id > 750 ORDER BY order_id LIMIT 250"
              },
              {
                "type": "prose",
                "md": "Starts **after the last id seen**: an index seek, stable while the source changes."
              }
            ]
          }
        },
        {
          "type": "example",
          "example": {
            "title": "Extract 1,000 rows in chunks of 250",
            "lang": "python",
            "run": "cpython",
            "code": "import sqlite3\nfrom datetime import datetime, timezone\n\nsrc = sqlite3.connect(\":memory:\")\nsrc.execute(\"CREATE TABLE orders(order_id INTEGER PRIMARY KEY, amount REAL)\")\nsrc.executemany(\"INSERT INTO orders VALUES (?,?)\", [(i, i * 1.5) for i in range(1, 1001)])\n\ndef extract_chunks(conn, chunk=250):\n    last_id = 0\n    while True:\n        rows = conn.execute(\n            \"SELECT order_id, amount FROM orders WHERE order_id > ? ORDER BY order_id LIMIT ?\",\n            (last_id, chunk)).fetchall()\n        if not rows:\n            return\n        last_id = rows[-1][0]\n        yield rows\n\nextracted_at = datetime.now(timezone.utc).isoformat()\nlanding = []\nfor batch_no, rows in enumerate(extract_chunks(src), start=1):\n    landing.extend((oid, amt, batch_no, extracted_at) for oid, amt in rows)\n\nprint(len(landing), \"rows in\", landing[-1][2], \"batches\")\nassert len({r[0] for r in landing}) == 1000  # nothing missed, nothing doubled",
            "output": {
              "kind": "text",
              "text": "1000 rows in 4 batches"
            },
            "walkthrough": [
              {
                "lines": [
                  4,
                  6
                ],
                "md": "An in-memory \"source\" with 1,000 orders."
              },
              {
                "lines": [
                  8,
                  17
                ],
                "md": "A generator: each query starts **after `last_id`**, then remembers the last id it returned. An empty result ends it."
              },
              {
                "lines": [
                  19,
                  22
                ],
                "md": "Every landed row carries **batch number and extraction time**."
              },
              {
                "lines": [
                  24,
                  25
                ],
                "md": "4 batches of 250; the assert proves nothing was missed or doubled."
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
              "title": "Why is keyset pagination (`WHERE id > last_id`) safer than `OFFSET`?",
              "md": "`OFFSET` **rescans** skipped rows (slow) and **shifts** if rows are inserted or deleted during the extract, causing missed or duplicate rows."
            },
            {
              "title": "`updated_at > last_watermark` never sees rows deleted at the source. Fix?",
              "md": "**Soft deletes** (`is_deleted` with `updated_at`), **CDC** from the log, or a periodic **full key comparison**."
            },
            {
              "title": "What metadata should every landed row or batch carry?",
              "md": "Source name, extraction timestamp, batch/run id and the range (watermark or page) that was read."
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
            "`SELECT *` on a **huge table every hour**.",
            "Using `now()` as the upper bound **without a lag**, missing transactions still committing.",
            "Extracting from the **primary** instead of a read replica.",
            "**No timeout or pagination** on API calls.",
            "Assuming the **source schema never changes**."
          ]
        },
        {
          "type": "bullets",
          "style": "check",
          "items": [
            "Extract from **replicas or exports**, not the primary, when possible.",
            "Bound each extract with a **lower and upper watermark**.",
            "**Index the incremental column** at the source.",
            "Use **keyset pagination** and fixed chunk sizes.",
            "**Land raw data unchanged**; transform later."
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
        "What extraction methods do you know?",
        "How do you avoid impacting the source database?",
        "How do you handle an API that rate-limits you?"
      ],
      "blocks": [
        {
          "type": "steps",
          "items": [
            {
              "title": "What extraction methods do you know?",
              "md": "Full extract, incremental query on a change column, log-based CDC, file drops and paginated APIs. Choice depends on **volume, latency and whether deletes must be captured**."
            },
            {
              "title": "How do you avoid impacting the source database?",
              "md": "Read from a **replica**, extract incrementally with **indexed predicates**, run **off-peak**, use **chunking** and **limit parallelism**."
            },
            {
              "title": "How do you handle an API that rate-limits you?",
              "md": "Respect `Retry-After`, back off **exponentially with jitter**, cap concurrency and **resume from the last successful page or cursor**."
            }
          ]
        }
      ]
    }
  ],
  "takeaways": [
    "Extraction lands raw data plus metadata.",
    "Full for small tables, incremental or CDC for large ones.",
    "Bound extracts with low and high watermarks.",
    "Keyset pagination over `OFFSET`.",
    "Read replicas protect production.",
    "Deletes need soft-delete flags or CDC."
  ],
  "omitted": [
    {
      "heading": "Quick revision",
      "reason": "The printed Quick revision list is carried over verbatim as this sheet's takeaways card."
    }
  ],
  "omittedCode": [
    {
      "index": 4,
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
      "Content: passed. Definition, 5 extraction methods, the 4 extract-log facts, bounded-window and paginated-API syntax, both examples, architecture, keyset practical example, 3 exercises, mistakes, best practices and 3 interview answers match the source. Code fences 0,1,2,3,5 verbatim; Mermaid (fence 4) redrawn with the same 7 nodes and 7 edges. Fence 2 is shown without output and says why (now() differs per run); the per-year PGlite count runs on an 8-order sample whose rows are real Northwind values and is labelled as a sample; cpython output real (gate 160/160); walkthrough and annotation line numbers checked.",
      "Visual: passed. Static: 3 diagrams, 0 broken refs, 0 long labels, 0 crowded. PDF: 8 pages, 0 missing headings or code lines, 0 out-of-page, 0 overlaps, 0 blank. DOM 390/1280 light/dark: 0 issues. Limitation: no screenshot review (round rule)."
    ]
  }
});
