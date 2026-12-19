import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/etl/etl-retries.md (/notes/etl-retries). Converter TD4. */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "note:etl-retries",
  "sourceHash": "77c7f430744a",
  "title": "Retries: turn transient failures into non-events",
  "summary": "A retry policy re-runs only retryable errors, waits with capped exponential backoff and jitter, honours Retry-After, stops at a budget and relies on idempotent operations; shown with Airflow task retries, a PostgreSQL serialization retry, a retry-safe upsert and a reusable decorator.",
  "sections": [
    {
      "id": "big-idea",
      "heading": "Many failures fix themselves",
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
          "md": "A retry mechanism re-executes a failed operation, **only for retryable errors**, waiting between attempts according to a **backoff** strategy, up to a **maximum** number of attempts or total time, then **failing or dead-lettering**."
        },
        {
          "type": "compare",
          "left": {
            "title": "Good policy",
            "tone": "result",
            "blocks": [
              {
                "type": "prose",
                "md": "The API was busy, a lock timed out, the network blinked: the retry turns it into a **non-event**. Most pipeline failures are **transient**."
              }
            ]
          },
          "right": {
            "title": "Bad policy",
            "tone": "warning",
            "blocks": [
              {
                "type": "prose",
                "md": "Immediate, unlimited retries **hammer a struggling service** (retry storm), and re-run side effects of **non-idempotent** operations: an **outage**."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "how",
      "heading": "How it works: what to retry, how long to wait",
      "kicker": "2",
      "layout": "wide",
      "covers": [
        "How it works"
      ],
      "blocks": [
        {
          "type": "comparison",
          "title": "Retryable or not",
          "rowHeader": "Kind",
          "columns": [
            {
              "title": "Examples"
            }
          ],
          "rows": [
            {
              "label": "Retryable",
              "cells": [
                "Timeouts, connection resets, HTTP 429/502/503/504, deadlocks, serialization failures (`40001`, `40P01` in PostgreSQL)"
              ],
              "verdict": "good"
            },
            {
              "label": "Not retryable",
              "cells": [
                "400, 401, 403, 404, constraint violations, parse errors"
              ],
              "verdict": "bad"
            }
          ]
        },
        {
          "type": "glossary",
          "items": [
            {
              "term": "Exponential backoff",
              "md": "Wait `base * 2^attempt`, **capped** at a maximum."
            },
            {
              "term": "Jitter",
              "md": "Randomise the wait (e.g. full jitter `uniform(0, backoff)`) so many clients **do not retry in sync**."
            },
            {
              "term": "Retry-After",
              "md": "Honour the **server's hint** when provided."
            },
            {
              "term": "Budget",
              "md": "**Max attempts or max elapsed time**, then give up.",
              "tone": "warning"
            }
          ]
        },
        {
          "type": "example",
          "example": {
            "title": "How the backoff ceiling grows, then caps",
            "lang": "python",
            "run": "cpython",
            "code": "base, cap = 0.5, 30.0\nfor attempt in range(1, 9):\n    ceiling = min(cap, base * 2 ** (attempt - 1))\n    print(f\"after failure {attempt}: wait uniform(0, {ceiling})\")",
            "output": {
              "kind": "text",
              "text": "after failure 1: wait uniform(0, 0.5)\nafter failure 2: wait uniform(0, 1.0)\nafter failure 3: wait uniform(0, 2.0)\nafter failure 4: wait uniform(0, 4.0)\nafter failure 5: wait uniform(0, 8.0)\nafter failure 6: wait uniform(0, 16.0)\nafter failure 7: wait uniform(0, 30.0)\nafter failure 8: wait uniform(0, 30.0)"
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  1
                ],
                "md": "The same `base` and `cap` defaults as the decorator in section 6."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "Ceiling doubles per failure, never above `cap`."
              },
              {
                "lines": [
                  4,
                  4
                ],
                "md": "Full jitter: the real wait is a random value **between 0 and the ceiling**."
              }
            ]
          }
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Retries exist at three levels",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "Retries can happen inside the client call, at the task level in the orchestrator, and at the pipeline level by rerunning a day. Stacked, they multiply: 5 attempts at each of three levels is 125 attempts.",
            "nodes": [
              {
                "id": "client",
                "label": "client call",
                "sub": "e.g. 5 attempts"
              },
              {
                "id": "task",
                "label": "task (orchestrator)",
                "sub": "e.g. 5 attempts"
              },
              {
                "id": "pipe",
                "label": "pipeline",
                "sub": "rerun a day; e.g. 5"
              },
              {
                "id": "total",
                "label": "5 x 5 x 5 = 125",
                "sub": "attempts on one call",
                "tone": "warning",
                "shape": "note"
              }
            ],
            "edges": [
              {
                "from": "client",
                "to": "task",
                "label": "wrapped by"
              },
              {
                "from": "task",
                "to": "pipe",
                "label": "wrapped by"
              },
              {
                "from": "pipe",
                "to": "total",
                "style": "dashed"
              }
            ],
            "caption": "Retry at **one layer** where possible; keep the others small."
          }
        }
      ]
    },
    {
      "id": "syntax",
      "heading": "Syntax: Airflow task retries, a PostgreSQL retry loop",
      "kicker": "3",
      "layout": "two-col",
      "covers": [
        "Syntax and configuration"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "python",
          "code": "PythonOperator(\n    task_id=\"extract_orders\",\n    python_callable=extract_orders,\n    retries=5,\n    retry_delay=timedelta(seconds=30),\n    retry_exponential_backoff=True,\n    max_retry_delay=timedelta(minutes=10),\n)",
          "caption": "Task-level retries in Airflow, as printed. Needs Airflow; not run here.",
          "annotations": [
            {
              "line": 4,
              "note": "Up to **5 retries** after the first try."
            },
            {
              "line": 5,
              "note": "**Base** delay: 30 seconds."
            },
            {
              "line": 6,
              "note": "Then the wait **grows exponentially**.",
              "tone": "definition"
            },
            {
              "line": 7,
              "note": "**Cap**: never more than 10 minutes."
            }
          ]
        },
        {
          "type": "code",
          "lang": "python",
          "code": "for attempt in range(5):\n    try:\n        with conn.transaction():\n            run_load(conn)\n        break\n    except psycopg.errors.SerializationFailure:\n        time.sleep(min(30, 0.5 * 2 ** attempt) * random.random())",
          "caption": "Retrying a PostgreSQL transaction on serialization failure, as printed (psycopg 3). Needs a database; not run here.",
          "annotations": [
            {
              "line": 1,
              "note": "**Budget**: at most 5 attempts."
            },
            {
              "line": 3,
              "note": "The whole transaction is the unit that is retried."
            },
            {
              "line": 5,
              "note": "Success: leave the loop."
            },
            {
              "line": 6,
              "note": "Retry **only** serialization failures (`40001`).",
              "tone": "definition"
            },
            {
              "line": 7,
              "note": "Capped exponential backoff with **full jitter**."
            }
          ]
        }
      ]
    },
    {
      "id": "examples",
      "heading": "Example: retry-safe SQL",
      "kicker": "4",
      "layout": "wide",
      "covers": [
        "Examples"
      ],
      "blocks": [
        {
          "type": "example",
          "example": {
            "title": "The same upsert, executed twice",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS daily_freight, orders CASCADE;\nCREATE TABLE orders (order_id int PRIMARY KEY, order_date date, freight numeric);\nINSERT INTO orders VALUES (10520, '1997-04-30', 13.37), (10521, '1997-05-01', 17.22), (10522, '1997-05-01', 45.33),\n  (10523, '1997-05-02', 77.63);",
            "code": "CREATE TEMP TABLE daily_freight (order_date DATE PRIMARY KEY, freight NUMERIC);\n\nINSERT INTO daily_freight\nSELECT order_date, SUM(freight) FROM orders WHERE order_date = DATE '1997-05-01' GROUP BY order_date\nON CONFLICT (order_date) DO UPDATE SET freight = EXCLUDED.freight;\n\n-- \"retry\" the same statement\nINSERT INTO daily_freight\nSELECT order_date, SUM(freight) FROM orders WHERE order_date = DATE '1997-05-01' GROUP BY order_date\nON CONFLICT (order_date) DO UPDATE SET freight = EXCLUDED.freight;\n\nSELECT order_date, freight, (SELECT COUNT(*) FROM daily_freight) AS rows FROM daily_freight",
            "output": {
              "kind": "table",
              "columns": [
                "order_date",
                "freight",
                "rows"
              ],
              "rows": [
                [
                  "1997-05-01",
                  "62.55",
                  "1"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  1
                ],
                "md": "One row per day, keyed on `order_date`."
              },
              {
                "lines": [
                  3,
                  5
                ],
                "md": "Upsert the freight total for 1997-05-01."
              },
              {
                "lines": [
                  7,
                  10
                ],
                "md": "A \"retry\" runs the identical statement: the conflict **updates** to the same value."
              },
              {
                "lines": [
                  12,
                  12
                ],
                "md": "Still **1 row** with the same total: retrying changed nothing."
              }
            ],
            "outputNote": "The printed note runs this on Northwind; here `orders` is a 4-row stand-in with two orders on 1997-05-01 (17.22 + 45.33)."
          }
        }
      ]
    },
    {
      "id": "architecture",
      "heading": "Architecture: only retryable errors loop",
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
            "title": "The retry decision loop",
            "provenance": "conceptual",
            "direction": "down",
            "desc": "Call the operation. On success, continue. On failure, check if the error is retryable: if not, fail or dead-letter. If it is, check if attempts are left: if not, fail or dead-letter; if yes, sleep for the backoff with jitter and call again.",
            "nodes": [
              {
                "id": "call",
                "label": "call operation"
              },
              {
                "id": "ok",
                "label": "success?",
                "shape": "diamond"
              },
              {
                "id": "done",
                "label": "continue",
                "shape": "pill",
                "tone": "result"
              },
              {
                "id": "kind",
                "label": "retryable?",
                "shape": "diamond",
                "tone": "definition"
              },
              {
                "id": "dlq",
                "label": "fail or dead-letter",
                "tone": "warning"
              },
              {
                "id": "budget",
                "label": "attempts left?",
                "shape": "diamond"
              },
              {
                "id": "wait",
                "label": "sleep backoff",
                "sub": "with jitter"
              }
            ],
            "edges": [
              {
                "from": "call",
                "to": "ok"
              },
              {
                "from": "ok",
                "to": "done",
                "label": "yes"
              },
              {
                "from": "ok",
                "to": "kind",
                "label": "no"
              },
              {
                "from": "kind",
                "to": "dlq",
                "label": "no"
              },
              {
                "from": "kind",
                "to": "budget",
                "label": "yes"
              },
              {
                "from": "budget",
                "to": "dlq",
                "label": "no"
              },
              {
                "from": "budget",
                "to": "wait",
                "label": "yes"
              },
              {
                "from": "wait",
                "to": "call",
                "style": "dashed"
              }
            ],
            "caption": "The printed note's Mermaid diagram, redrawn. Each loop **waits longer**, and the **budget guarantees the loop ends**."
          }
        }
      ]
    },
    {
      "id": "practical",
      "heading": "Practical example: a reusable retry decorator",
      "kicker": "6",
      "layout": "wide",
      "covers": [
        "Practical example"
      ],
      "blocks": [
        {
          "type": "example",
          "example": {
            "title": "Backoff, full jitter, whitelist, injectable sleep",
            "lang": "python",
            "run": "cpython",
            "code": "import functools\nimport random\n\nclass TransientError(Exception):\n    pass\n\nclass PermanentError(Exception):\n    pass\n\ndef retry(max_attempts=5, base=0.5, cap=30.0, retry_on=(TransientError, TimeoutError), sleep=None, log=print):\n    sleep = sleep or (lambda s: None)\n    def deco(fn):\n        @functools.wraps(fn)\n        def wrapper(*args, **kwargs):\n            for attempt in range(1, max_attempts + 1):\n                try:\n                    return fn(*args, **kwargs)\n                except retry_on as e:\n                    if attempt == max_attempts:\n                        raise\n                    delay = random.uniform(0, min(cap, base * 2 ** (attempt - 1)))  # full jitter\n                    log(f\"attempt {attempt} failed ({e}); retrying in {delay:.2f}s\")\n                    sleep(delay)\n        return wrapper\n    return deco\n\nrandom.seed(7)\nwaits = []\ncalls = {\"n\": 0}\n\n@retry(sleep=waits.append)\ndef flaky_extract():\n    calls[\"n\"] += 1\n    if calls[\"n\"] < 3:\n        raise TransientError(\"HTTP 503\")\n    return [{\"order_id\": 1}]\n\nprint(flaky_extract(), \"after\", calls[\"n\"], \"calls\")\n\n@retry(sleep=waits.append)\ndef bad_request():\n    raise PermanentError(\"HTTP 400: invalid parameter\")\n\ntry:\n    bad_request()\nexcept PermanentError as e:\n    print(\"not retried:\", e)\nassert calls[\"n\"] == 3 and len(waits) == 2",
            "output": {
              "kind": "text",
              "text": "attempt 1 failed (HTTP 503); retrying in 0.16s\nattempt 2 failed (HTTP 503); retrying in 0.15s\n[{'order_id': 1}] after 3 calls\nnot retried: HTTP 400: invalid parameter"
            },
            "walkthrough": [
              {
                "lines": [
                  4,
                  8
                ],
                "md": "Two error classes: only `TransientError` (and `TimeoutError`) are in the whitelist."
              },
              {
                "lines": [
                  10,
                  11
                ],
                "md": "Defaults: 5 attempts, base 0.5 s, cap 30 s. `sleep` is injectable, so the demo does not really wait."
              },
              {
                "lines": [
                  15,
                  17
                ],
                "md": "Try the call; success returns at once."
              },
              {
                "lines": [
                  18,
                  21
                ],
                "md": "A whitelisted error: re-raise on the **last** attempt, otherwise compute a fully jittered delay."
              },
              {
                "lines": [
                  22,
                  23
                ],
                "md": "Log the attempt and reason, then sleep."
              },
              {
                "lines": [
                  27,
                  38
                ],
                "md": "`flaky_extract` fails twice with HTTP 503, then succeeds on call 3; `sleep=waits.append` records the 2 delays."
              },
              {
                "lines": [
                  40,
                  47
                ],
                "md": "`PermanentError` is **not** whitelisted, so the 400 surfaces on the first call, with no retry."
              }
            ],
            "outputNote": "The source code is printed without its output; the output shown is from running it unchanged (`random.seed(7)` makes the delays repeatable)."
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
              "title": "Why add jitter to exponential backoff?",
              "md": "Without it, many clients that failed together **retry together**, creating synchronized load spikes (**thundering herd**)."
            },
            {
              "title": "A task inserts rows with plain `INSERT` and has `retries=3`. What can go wrong?",
              "md": "If it fails after a partial commit, the retry inserts the rows again: **duplicates**. Make it idempotent (upsert, overwrite partition) first."
            },
            {
              "title": "Should a 401 Unauthorized be retried?",
              "md": "**No.** Credentials will not fix themselves; fail fast and alert (an exception is refreshing an expired token once)."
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
            "Retrying **every exception**, including bugs and bad data.",
            "**No cap or budget**, so jobs retry for hours.",
            "**Fixed short delays** that overload the dependency.",
            "Retries at **three layers multiplying** (5 x 5 x 5 = 125 attempts).",
            "Retrying **non-idempotent writes**."
          ]
        },
        {
          "type": "bullets",
          "style": "check",
          "items": [
            "**Whitelist** retryable errors explicitly.",
            "Exponential backoff, **capped**, with **full jitter**.",
            "Honour `Retry-After` for 429/503.",
            "Retry at **one layer** where possible; keep others small.",
            "Log each attempt with the reason; **alert when retries succeed often** (it hides degradation).",
            "Combine with **circuit breakers** for chronically failing dependencies."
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
        "What is exponential backoff with jitter?",
        "Which errors should be retried?",
        "Why must retried operations be idempotent?",
        "How many retries would you configure?"
      ],
      "blocks": [
        {
          "type": "steps",
          "items": [
            {
              "title": "What is exponential backoff with jitter?",
              "md": "Delays that **grow exponentially** per attempt (`base * 2^n`, capped), **randomised** so clients spread out their retries."
            },
            {
              "title": "Which errors should be retried?",
              "md": "**Transient** ones: timeouts, connection errors, 429 and 5xx responses, deadlocks and serialization failures. **Not** client errors, validation failures or bugs."
            },
            {
              "title": "Why must retried operations be idempotent?",
              "md": "A failure can happen **after the side effect succeeded** (commit done, response lost), so the retry repeats it; idempotency makes the repeat harmless."
            },
            {
              "title": "How many retries would you configure?",
              "md": "Enough to outlast typical transient blips **within the SLA**, e.g. 3–5 attempts with backoff up to a few minutes, plus **alerting when the budget is exhausted**."
            }
          ]
        }
      ]
    }
  ],
  "takeaways": [
    "Retry only transient errors.",
    "Exponential backoff, capped, with jitter.",
    "Respect `Retry-After`.",
    "Set a max attempts or time budget.",
    "Retried operations must be idempotent.",
    "Avoid stacking retries across layers."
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
      "Content: passed. Definition, good vs bad policy, retryable vs not (40001/40P01), backoff, jitter, Retry-After, budget, the three retry levels (5 x 5 x 5 = 125), Airflow and psycopg syntax (honestly not run), retry-safe upsert example, architecture (Mermaid fence 3 redrawn, 7 nodes, 8 edges, same yes/no labels), decorator practical example, exercises, mistakes, best practices and 4 interview answers match the source. Code fences 0,1,2,4 verbatim. PGlite (62.55 = 17.22 + 45.33, 1 row) and both cpython outputs real (gate 160/160); stand-in stated; Airflow/psycopg API claims correct; walkthrough and annotation lines checked.",
      "Visual: passed. Static: 2 diagrams, 0 broken refs, 0 long labels, 0 crowded. PDF: 9 pages, 0 missing headings or code lines, 0 out-of-page, 0 overlaps, 0 blank. DOM 390/1280 light/dark: 0 issues. Limitation: no screenshot review (round rule)."
    ]
  }
});
