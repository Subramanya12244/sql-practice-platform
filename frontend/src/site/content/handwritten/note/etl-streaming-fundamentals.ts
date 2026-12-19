import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/etl/etl-streaming-fundamentals.md (/notes/etl-streaming-fundamentals). Converter TD4. */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "note:etl-streaming-fundamentals",
  "sourceHash": "b2b88023d32e",
  "title": "Streaming fundamentals: unbounded data, finite windows",
  "summary": "Stream processing over an unbounded log of events: topics, partitions and offsets, event time versus processing time, tumbling, sliding and session windows, watermarks and late data, delivery guarantees, and a pure-Python windowed aggregator.",
  "sections": [
    {
      "id": "big-idea",
      "heading": "Some data cannot wait for tonight",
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
          "md": "Stream processing consumes an **unbounded** sequence of events, typically from a log such as **Kafka**, and **updates results incrementally**, using **windows** to turn the infinite stream into finite groups."
        },
        {
          "type": "compare",
          "left": {
            "title": "Batch",
            "blocks": [
              {
                "type": "prose",
                "md": "Waits for **tonight's run**: latency of **hours**."
              }
            ]
          },
          "right": {
            "title": "Streaming",
            "tone": "result",
            "blocks": [
              {
                "type": "prose",
                "md": "Processes events **as they arrive**: latency of **seconds**. Payments, clicks, sensor readings."
              }
            ]
          }
        },
        {
          "type": "bullets",
          "style": "arrow",
          "items": [
            "Natural fit for **CDC, IoT and user activity**.",
            "Interviews probe **event time vs processing time**, **late data** and **exactly-once**."
          ]
        }
      ]
    },
    {
      "id": "concepts",
      "heading": "How it works: the key concepts",
      "kicker": "2",
      "layout": "wide",
      "covers": [
        "How it works"
      ],
      "blocks": [
        {
          "type": "glossary",
          "items": [
            {
              "term": "Event, topic, partition, offset",
              "md": "Events are **appended** to partitioned topics; each **consumer group** tracks its **offset per partition**."
            },
            {
              "term": "Event time vs processing time",
              "md": "**When it happened** vs **when you saw it**."
            },
            {
              "term": "Watermark",
              "md": "\"No events older than T are expected any more\". Windows **close** when the watermark passes their end.",
              "tone": "definition"
            },
            {
              "term": "Late data",
              "md": "Events behind the watermark are **dropped**, sent to a **side output**, or used to update results within an **allowed lateness**.",
              "tone": "warning"
            },
            {
              "term": "Delivery guarantees",
              "md": "**At-most-once**, **at-least-once** (default in practice), **exactly-once** (transactions or idempotent sinks)."
            }
          ]
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "lanes",
            "title": "Three kinds of window",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "Tumbling windows are fixed and do not overlap: 0-10, 10-20, 20-30. Sliding or hopping windows are fixed and overlap: 0-10, 5-15, 10-20. Session windows have no fixed size: a window closes after a gap of inactivity.",
            "lanes": [
              {
                "id": "tum",
                "label": "tumbling"
              },
              {
                "id": "sli",
                "label": "sliding / hopping"
              },
              {
                "id": "ses",
                "label": "session"
              }
            ],
            "nodes": [
              {
                "id": "t1",
                "label": "[0, 10)",
                "lane": "tum"
              },
              {
                "id": "t2",
                "label": "[10, 20)",
                "lane": "tum"
              },
              {
                "id": "t3",
                "label": "[20, 30)",
                "lane": "tum"
              },
              {
                "id": "s1",
                "label": "[0, 10)",
                "lane": "sli"
              },
              {
                "id": "s2",
                "label": "[5, 15)",
                "lane": "sli"
              },
              {
                "id": "s3",
                "label": "[10, 20)",
                "lane": "sli"
              },
              {
                "id": "e1",
                "label": "session 1",
                "sub": "events close together",
                "lane": "ses"
              },
              {
                "id": "gap",
                "label": "gap of inactivity",
                "shape": "note",
                "lane": "ses",
                "tone": "warning"
              },
              {
                "id": "e2",
                "label": "session 2",
                "lane": "ses"
              }
            ],
            "edges": [
              {
                "from": "t1",
                "to": "t2",
                "label": "no overlap"
              },
              {
                "from": "t2",
                "to": "t3"
              },
              {
                "from": "s1",
                "to": "s2",
                "label": "overlap"
              },
              {
                "from": "s2",
                "to": "s3"
              },
              {
                "from": "e1",
                "to": "gap"
              },
              {
                "from": "gap",
                "to": "e2",
                "label": "new session"
              }
            ],
            "caption": "**Tumbling**: fixed, non-overlapping. **Sliding/hopping**: fixed, overlapping. **Session**: gap-based, per key."
          }
        }
      ]
    },
    {
      "id": "syntax",
      "heading": "Syntax: a Spark Structured Streaming job",
      "kicker": "3",
      "layout": "wide",
      "covers": [
        "Syntax and configuration"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "python",
          "code": "events = (spark.readStream.format(\"kafka\")\n          .option(\"kafka.bootstrap.servers\", \"broker:9092\")\n          .option(\"subscribe\", \"orders\").load())\nagg = (parse(events)\n       .withWatermark(\"event_time\", \"10 minutes\")\n       .groupBy(window(\"event_time\", \"5 minutes\"), \"country\")\n       .sum(\"amount\"))\nagg.writeStream.outputMode(\"update\").option(\"checkpointLocation\", \"/chk/orders\").start()",
          "caption": "As printed. Not executed: it needs Spark and a Kafka broker (no PySpark here). `parse` stands for your own parsing step.",
          "annotations": [
            {
              "line": 1,
              "note": "Read an **unbounded** stream from Kafka."
            },
            {
              "line": 3,
              "note": "Subscribe to the `orders` topic."
            },
            {
              "line": 5,
              "note": "**Watermark**: accept events up to 10 minutes late by event time.",
              "tone": "definition"
            },
            {
              "line": 6,
              "note": "5-minute **tumbling** windows per country."
            },
            {
              "line": 8,
              "note": "Emit updated rows; **checkpoint** state and offsets for recovery.",
              "tone": "result"
            }
          ]
        }
      ]
    },
    {
      "id": "examples",
      "heading": "Example: a tumbling window in SQL",
      "kicker": "4",
      "layout": "wide",
      "covers": [
        "Examples"
      ],
      "blocks": [
        {
          "type": "example",
          "example": {
            "title": "30-day windows by event time, the batch way",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS orders CASCADE;\nCREATE TABLE orders (order_id int PRIMARY KEY, order_date date, freight numeric);\nINSERT INTO orders VALUES\n  (10248, '1996-07-04', 32.38), (10249, '1996-07-05', 11.61), (10250, '1996-07-08', 65.83),\n  (10251, '1996-07-30', 41.34), (10252, '1996-08-02', 51.30), (10270, '1996-08-01', 136.54),\n  (10300, '1996-09-09', 17.68), (10330, '1996-10-16', 12.75), (10331, '1996-10-16', 10.19);",
            "code": "SELECT date_bin(interval '30 days', order_date::timestamp, TIMESTAMP '1996-01-01') AS window_start,\n       COUNT(*)                                                                  AS orders,\n       SUM(freight)                                                              AS freight\nFROM orders\nGROUP BY 1\nORDER BY 1\nLIMIT 5",
            "output": {
              "kind": "table",
              "columns": [
                "window_start",
                "orders",
                "freight"
              ],
              "rows": [
                [
                  "1996-06-29 00:00:00",
                  "3",
                  "109.82"
                ],
                [
                  "1996-07-29 00:00:00",
                  "3",
                  "229.18"
                ],
                [
                  "1996-08-28 00:00:00",
                  "1",
                  "17.68"
                ],
                [
                  "1996-09-27 00:00:00",
                  "2",
                  "22.94"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  1
                ],
                "md": "`date_bin` maps each order to the start of its **30-day bin**, counted from 1996-01-01 (PostgreSQL 14+)."
              },
              {
                "lines": [
                  2,
                  3
                ],
                "md": "One count and freight total per window."
              },
              {
                "lines": [
                  5,
                  6
                ],
                "md": "Group by window, oldest first."
              }
            ],
            "outputNote": "The printed note runs this on Northwind; here `orders` is a 9-row stand-in from July to October 1996. Grouping is by **event time** (`order_date`), not by id or arrival order: order 10270 has a higher id than 10252 but an earlier date."
          }
        }
      ]
    },
    {
      "id": "architecture",
      "heading": "Architecture: state, checkpoints, idempotent sink",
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
            "title": "Resume from the last checkpoint",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "Producers append to topic partitions. The stream processor reads them, keeps window state and offsets in a state store with checkpoints, writes results to an idempotent sink, and sends late events to a side output.",
            "nodes": [
              {
                "id": "prod",
                "label": "producers",
                "shape": "actor"
              },
              {
                "id": "topic",
                "label": "topic partitions",
                "shape": "queue"
              },
              {
                "id": "proc",
                "label": "stream processor",
                "tone": "definition"
              },
              {
                "id": "state",
                "label": "state store",
                "sub": "and checkpoints",
                "shape": "db"
              },
              {
                "id": "sink",
                "label": "idempotent sink",
                "shape": "db",
                "tone": "result"
              },
              {
                "id": "late",
                "label": "late events",
                "sub": "side output",
                "tone": "warning"
              }
            ],
            "edges": [
              {
                "from": "prod",
                "to": "topic"
              },
              {
                "from": "topic",
                "to": "proc"
              },
              {
                "from": "proc",
                "to": "state"
              },
              {
                "from": "state",
                "to": "proc",
                "style": "dashed"
              },
              {
                "from": "proc",
                "to": "sink"
              },
              {
                "from": "proc",
                "to": "late"
              }
            ],
            "caption": "The printed note's Mermaid diagram, redrawn. After a crash the processor **resumes from the last checkpoint** and **replays** events since then into the idempotent sink."
          }
        }
      ]
    },
    {
      "id": "practical",
      "heading": "Practical example: watermark and late data in Python",
      "kicker": "6",
      "layout": "wide",
      "covers": [
        "Practical example"
      ],
      "blocks": [
        {
          "type": "example",
          "example": {
            "title": "Tumbling windows, event-time watermark, side output",
            "lang": "python",
            "run": "cpython",
            "code": "from collections import defaultdict\n\nWINDOW, ALLOWED_LATENESS = 10, 5\nevents = [  # (event_time, amount) in arrival order\n    (1, 5), (3, 7), (12, 1), (8, 2),   # 8 is out of order but within lateness\n    (25, 4), (4, 9),                   # 4 arrives after watermark passed window [0,10)\n    (31, 3),\n]\n\nopen_windows = defaultdict(int)\nclosed, late = {}, []\nmax_event_time = 0\n\nfor ts, amount in events:\n    max_event_time = max(max_event_time, ts)\n    watermark = max_event_time - ALLOWED_LATENESS\n    start = ts // WINDOW * WINDOW\n    if start + WINDOW <= watermark and start not in open_windows:\n        late.append((ts, amount))          # too late: side output\n        continue\n    open_windows[start] += amount\n    for w in [w for w in open_windows if w + WINDOW <= watermark]:\n        closed[w] = open_windows.pop(w)    # emit final result\n\nprint(\"closed:\", closed)\nprint(\"still open:\", dict(open_windows))\nprint(\"late:\", late)\nassert closed[0] == 14 and late == [(4, 9)]",
            "output": {
              "kind": "text",
              "text": "closed: {0: 14, 10: 1}\nstill open: {20: 4, 30: 3}\nlate: [(4, 9)]"
            },
            "walkthrough": [
              {
                "lines": [
                  3,
                  8
                ],
                "md": "Windows of 10 time units, 5 units of allowed lateness; events listed **in arrival order**."
              },
              {
                "lines": [
                  15,
                  17
                ],
                "md": "Watermark = highest event time seen minus the allowed lateness; `start` is the event's window."
              },
              {
                "lines": [
                  18,
                  20
                ],
                "md": "Window already past the watermark and closed: the event goes to `late`."
              },
              {
                "lines": [
                  21,
                  23
                ],
                "md": "Otherwise add it, then **close** every window whose end is at or below the watermark."
              },
              {
                "lines": [
                  25,
                  28
                ],
                "md": "Windows 0 and 10 closed; 20 and 30 still open; event 4 was late."
              }
            ],
            "outputNote": "The source code is printed without its output; the output shown is from running it unchanged."
          }
        },
        {
          "type": "dataframe",
          "name": "state after each event",
          "columns": [
            "event (ts, amount)",
            "watermark",
            "window",
            "action",
            "open windows",
            "closed"
          ],
          "rows": [
            [
              "(1, 5)",
              -4,
              0,
              "add",
              "{0: 5}",
              "{}"
            ],
            [
              "(3, 7)",
              -2,
              0,
              "add",
              "{0: 12}",
              "{}"
            ],
            [
              "(12, 1)",
              7,
              10,
              "add",
              "{0: 12, 10: 1}",
              "{}"
            ],
            [
              "(8, 2)",
              7,
              0,
              "add",
              "{0: 14, 10: 1}",
              "{}"
            ],
            [
              "(25, 4)",
              20,
              20,
              "add, close 0 and 10",
              "{20: 4}",
              "{0: 14, 10: 1}"
            ],
            [
              "(4, 9)",
              20,
              0,
              "late",
              "{20: 4}",
              "{0: 14, 10: 1}"
            ],
            [
              "(31, 3)",
              26,
              30,
              "add",
              "{20: 4, 30: 3}",
              "{0: 14, 10: 1}"
            ]
          ],
          "highlight": {
            "rows": [
              3,
              5
            ],
            "tone": "warning"
          },
          "caption": "Captured by running the code above with a print after each event (the print is not part of the printed code). Event 8 is **out of order but within lateness**; event 4 arrives after window [0, 10) closed."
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
              "title": "Explain event time vs processing time with an example.",
              "md": "A phone records a purchase at **10:00** (event time) but is offline and sends it at **10:20** (processing time). Windows by event time put it in the 10:00 window."
            },
            {
              "title": "What does a watermark of \"10 minutes\" trade off?",
              "md": "Larger lateness tolerance means **more complete** results but **later output** and **more state** held in memory."
            },
            {
              "title": "Your consumer is at-least-once. How do you avoid double counting?",
              "md": "Write **idempotently**: upsert by event id or by (window, key), or use **transactional writes tied to offsets**."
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
            "Windowing by **processing time** when the business means event time.",
            "**No watermark**, so state grows forever.",
            "**Committing offsets before** the sink write succeeds.",
            "Assuming **global ordering**; ordering exists **only within a partition**.",
            "Treating \"exactly-once\" as **free**; it requires transactional or idempotent sinks."
          ]
        },
        {
          "type": "bullets",
          "style": "check",
          "items": [
            "**Partition topics** by the key you aggregate on.",
            "Set watermarks from **measured lateness**, not guesses.",
            "Checkpoint **state and offsets together**.",
            "Use **idempotent sinks** (upsert by key).",
            "Monitor **consumer lag** per partition."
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
        "What is a watermark in stream processing?",
        "Compare tumbling, sliding and session windows.",
        "What delivery guarantees exist and which is most common?",
        "What is consumer lag?"
      ],
      "blocks": [
        {
          "type": "steps",
          "items": [
            {
              "title": "What is a watermark in stream processing?",
              "md": "A **moving threshold on event time** asserting that older events are no longer expected; it decides when windows can be **finalised** and state **dropped**."
            },
            {
              "title": "Compare tumbling, sliding and session windows.",
              "md": "**Tumbling**: fixed size, no overlap. **Sliding**: fixed size, overlapping by a slide interval. **Session**: dynamic, closed after a **gap of inactivity** per key."
            },
            {
              "title": "What delivery guarantees exist and which is most common?",
              "md": "At-most-once, at-least-once and exactly-once. **At-least-once plus an idempotent sink** is the common practical approach."
            }
          ]
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "What is consumer lag?",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "Consumer lag is the latest offset in a partition minus the consumer's committed offset. Growing lag means the consumer cannot keep up.",
            "nodes": [
              {
                "id": "committed",
                "label": "committed offset",
                "sub": "consumer is here"
              },
              {
                "id": "latest",
                "label": "latest offset",
                "sub": "producers are here",
                "tone": "definition"
              }
            ],
            "edges": [
              {
                "from": "committed",
                "to": "latest",
                "label": "lag",
                "tone": "warning"
              }
            ],
            "caption": "Lag = latest offset in a partition minus the consumer's committed offset. **Growing lag**: the consumer cannot keep up."
          }
        }
      ]
    }
  ],
  "takeaways": [
    "Streams are unbounded; windows make them finite.",
    "Event time over processing time for business logic.",
    "Watermarks close windows and bound state.",
    "Late events: drop, side output or allowed lateness.",
    "At-least-once plus idempotent sink is the norm.",
    "Ordering only within a partition; watch consumer lag."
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
      "Content: passed. Definition, batch vs streaming, the key concepts (offsets, event vs processing time, 3 window kinds, watermark, late data, delivery guarantees), the Spark Structured Streaming job (run none: caption says not executed, no PySpark/Kafka; annotations correct for withWatermark, window, outputMode update, checkpointLocation), date_bin example, architecture (Mermaid fence 2 redrawn, 6 nodes, 6 edges), watermark practical example, exercises, mistakes, best practices and 4 interview answers match the source. Code fences 0,1,3 verbatim. PGlite bins (checked by hand: 109.82, 229.18, 17.68, 22.94) and cpython output real (gate 160/160); per-event state table matches a hand trace and is labelled as captured; 10270/10252 date claim correct; walkthrough lines checked.",
      "Visual: passed. Static: 4 diagrams, 0 broken refs, 0 long labels, 0 crowded. PDF: 8 pages, 0 missing headings or code lines, 0 out-of-page, 0 overlaps, 0 blank. DOM 390/1280 light/dark: 0 issues. Limitation: no screenshot review (round rule), e.g. the 9-node lanes diagram at 390 px is checked only by DOM overflow/clipping data."
    ]
  }
});
