import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/spark/spark-aggregations.md (/notes/spark-aggregations). Converter TD4. */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "note:spark-aggregations",
  "sourceHash": "f6534b2a5afc",
  "title": "Aggregations in Spark: summarise without moving everything",
  "summary": "groupBy and agg, window functions, pivot, rollup and cube in PySpark; how partial aggregation, the Exchange and the final HashAggregate keep shuffles small; and when approx_count_distinct and salting help.",
  "sections": [
    {
      "id": "big-idea",
      "heading": "Summaries that move data",
      "kicker": "1",
      "layout": "wide",
      "covers": [
        "Introduction",
        "Definition",
        "Why it matters"
      ],
      "blocks": [
        {
          "type": "prose",
          "md": "Aggregations turn many rows into summaries: revenue per day, users per country. In Spark they also **move data**, because every row with the same key must end up **in the same place**. Spark reduces that cost by **aggregating locally first**."
        },
        {
          "type": "glossary",
          "items": [
            {
              "term": "groupBy(cols).agg(...)",
              "tone": "definition",
              "md": "Groups rows and computes aggregates: `sum`, `count`, `avg`, `min`, `max`, `countDistinct`, `approx_count_distinct`, `collect_list`, `collect_set`, `percentile_approx`."
            },
            {
              "term": "Window functions",
              "md": "`F.row_number().over(Window.partitionBy(...).orderBy(...))`: per-row results over a group **without collapsing rows**."
            },
            {
              "term": "pivot(col, values)",
              "md": "`groupBy(...).pivot(col, values).agg(...)` turns values into **columns**."
            },
            {
              "term": "rollup and cube",
              "md": "Produce **subtotals**."
            }
          ]
        },
        {
          "type": "bullets",
          "style": "arrow",
          "items": [
            "Almost every **reporting job** ends in an aggregation.",
            "Choosing **`approx_count_distinct`** over `countDistinct` can save **huge shuffles**.",
            "Window functions over a **skewed partition key** can overload one task."
          ]
        }
      ]
    },
    {
      "id": "how",
      "heading": "How it works: partial, Exchange, final",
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
            "title": "Physical plan of groupBy(country).agg(sum)",
            "provenance": "conceptual",
            "direction": "down",
            "desc": "Each map task runs HashAggregate partial, producing one partial sum per country per partition. Exchange hashpartitioning(country, 200) shuffles only those partial results. HashAggregate final combines the partials per country.",
            "nodes": [
              {
                "id": "scan",
                "label": "map tasks",
                "sub": "rows per partition",
                "shape": "db"
              },
              {
                "id": "partial",
                "label": "HashAggregate",
                "sub": "(partial)",
                "tone": "definition"
              },
              {
                "id": "exchange",
                "label": "Exchange",
                "sub": "hashpartitioning",
                "shape": "queue",
                "tone": "warning"
              },
              {
                "id": "final",
                "label": "HashAggregate",
                "sub": "(final)",
                "tone": "result"
              }
            ],
            "edges": [
              {
                "from": "scan",
                "to": "partial"
              },
              {
                "from": "partial",
                "to": "exchange",
                "label": "partial sums only"
              },
              {
                "from": "exchange",
                "to": "final",
                "label": "one key, one task"
              }
            ],
            "caption": "`Exchange hashpartitioning(country, 200)`: 200 is the default number of shuffle partitions. This is the DataFrame version of the RDD **map-side combine**."
          }
        },
        {
          "type": "callout",
          "tone": "warning",
          "title": "Aggregates that combine badly",
          "md": "`collect_list` and exact `countDistinct` on many values **cannot be partially combined well**, so they shuffle much more data. When the hash map does not fit in memory, Spark **falls back to sort-based aggregation**."
        },
        {
          "type": "callout",
          "tone": "warning",
          "title": "Windows shuffle too",
          "md": "Window functions need an **`Exchange` on the `partitionBy` keys plus a sort**. A window with **no `partitionBy`** moves all data to a **single partition**."
        },
        {
          "type": "example",
          "example": {
            "title": "Partial aggregation, simulated in plain Python",
            "lang": "python",
            "run": "cpython",
            "code": "from collections import defaultdict\n\ncountries = [\"DE\", \"FR\", \"US\"]\nrows = [(countries[i % 3], float(i % 7)) for i in range(1000)]\npartitions = [rows[i::4] for i in range(4)]      # 4 map partitions\n\n# 1. HashAggregate (partial): one sum per country per partition\npartials = []\nfor part in partitions:\n    acc = defaultdict(float)\n    for country, amount in part:\n        acc[country] += amount\n    partials.append(acc)\n\n# 2. Exchange: ship partials to the task that owns each key\n# 3. HashAggregate (final): combine partials per country\nfinal = defaultdict(float)\nfor acc in partials:\n    for country, s in acc.items():\n        final[country] += s\n\nprint(\"final:\", dict(sorted(final.items())))\nprint(\"records shuffled with partial sums:\", sum(len(a) for a in partials))\nprint(\"records shuffled by collect_list:\", len(rows))",
            "output": {
              "kind": "text",
              "text": "final: {'DE': 1003.0, 'FR': 995.0, 'US': 999.0}\nrecords shuffled with partial sums: 12\nrecords shuffled by collect_list: 1000"
            },
            "walkthrough": [
              {
                "lines": [
                  3,
                  5
                ],
                "md": "1,000 rows over 3 countries, split into **4 partitions**."
              },
              {
                "lines": [
                  7,
                  13
                ],
                "md": "**Partial** step: each partition keeps one running sum per country."
              },
              {
                "lines": [
                  15,
                  20
                ],
                "md": "**Exchange and final** step: partials for the same country are added together."
              },
              {
                "lines": [
                  22,
                  24
                ],
                "md": "4 partitions × 3 countries = **12 records** cross the shuffle; a non-combinable aggregate such as `collect_list` would ship **all 1,000 values**."
              }
            ],
            "outputNote": "New example, not in the printed note: plain Python that mimics the partial/final plan; it is **not Spark**. Output from running it."
          }
        }
      ]
    },
    {
      "id": "syntax",
      "heading": "Syntax: groupBy, window, running total, pivot",
      "kicker": "3",
      "layout": "wide",
      "covers": [
        "Syntax and configuration"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "python",
          "code": "from pyspark.sql import functions as F, Window\n\nsummary = (\n    orders.groupBy(\"country\", \"order_date\")\n          .agg(F.count(\"*\").alias(\"orders\"),\n               F.sum(\"amount\").alias(\"revenue\"),\n               F.avg(\"amount\").alias(\"avg_amount\"),\n               F.approx_count_distinct(\"customer_id\").alias(\"customers\"))\n)\n\nw = Window.partitionBy(\"customer_id\").orderBy(F.col(\"order_date\").desc())\nlatest = (orders.withColumn(\"rn\", F.row_number().over(w))\n                .filter(\"rn = 1\").drop(\"rn\"))\n\nrunning = orders.withColumn(\n    \"running_total\",\n    F.sum(\"amount\").over(Window.partitionBy(\"customer_id\").orderBy(\"order_date\")\n                         .rowsBetween(Window.unboundedPreceding, Window.currentRow)))\n\npivoted = orders.groupBy(\"country\").pivot(\"status\", [\"shipped\", \"cancelled\"]).sum(\"amount\")",
          "caption": "PySpark, as printed in the note. Not executed here: no Spark in this environment.",
          "annotations": [
            {
              "line": 4,
              "note": "One group per (country, order_date)."
            },
            {
              "line": 8,
              "note": "**Approximate** distinct customers: cheap to shuffle.",
              "tone": "result"
            },
            {
              "line": 11,
              "note": "Window per customer, **newest first**."
            },
            {
              "line": 13,
              "note": "Keep the latest order per customer.",
              "tone": "definition"
            },
            {
              "line": 17,
              "note": "Running total per customer, by date."
            },
            {
              "line": 18,
              "note": "Frame: from the first row to the current row."
            },
            {
              "line": 20,
              "note": "Values **listed explicitly**: no extra job to find them.",
              "tone": "result"
            }
          ]
        },
        {
          "type": "example",
          "example": {
            "title": "The window results in SQL",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS sparkagg_orders CASCADE;\nCREATE TABLE sparkagg_orders (customer_id int, country text, order_date date, status text, amount numeric(10,2));\nINSERT INTO sparkagg_orders VALUES\n  (1, 'DE', '2024-01-01', 'shipped', 100), (1, 'DE', '2024-01-05', 'cancelled', 50),\n  (2, 'FR', '2024-01-02', 'shipped', 70), (2, 'FR', '2024-01-03', 'shipped', 30),\n  (3, 'DE', '2024-01-04', 'shipped', 20);",
            "code": "SELECT customer_id, order_date, amount,\n       SUM(amount) OVER (PARTITION BY customer_id ORDER BY order_date\n                         ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running_total,\n       ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY order_date DESC) AS rn\nFROM sparkagg_orders\nORDER BY customer_id, order_date",
            "output": {
              "kind": "table",
              "columns": [
                "customer_id",
                "order_date",
                "amount",
                "running_total",
                "rn"
              ],
              "rows": [
                [
                  "1",
                  "2024-01-01",
                  "100.00",
                  "100.00",
                  "2"
                ],
                [
                  "1",
                  "2024-01-05",
                  "50.00",
                  "150.00",
                  "1"
                ],
                [
                  "2",
                  "2024-01-02",
                  "70.00",
                  "70.00",
                  "2"
                ],
                [
                  "2",
                  "2024-01-03",
                  "30.00",
                  "100.00",
                  "1"
                ],
                [
                  "3",
                  "2024-01-04",
                  "20.00",
                  "20.00",
                  "1"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  3
                ],
                "md": "Same frame as `rowsBetween(Window.unboundedPreceding, Window.currentRow)`: a **running total** per customer."
              },
              {
                "lines": [
                  4,
                  4
                ],
                "md": "Same window as `w`: `rn = 1` marks each customer's **latest** order."
              }
            ],
            "outputNote": "New example, not in the printed note: the PySpark window syntax above, written as PostgreSQL SQL (Spark SQL accepts the same window clauses) and run on the five orders of the pandas example below. Every row is **kept**: windows add columns, they do not collapse groups."
          }
        }
      ]
    },
    {
      "id": "examples",
      "heading": "Examples: the same results in pandas",
      "kicker": "4",
      "layout": "wide",
      "covers": [
        "Examples"
      ],
      "blocks": [
        {
          "type": "example",
          "example": {
            "title": "groupby, latest per customer, pivot_table",
            "lang": "python",
            "run": "cpython",
            "code": "import pandas as pd\n\norders = pd.DataFrame({\n    \"customer_id\": [1, 1, 2, 2, 3],\n    \"country\": [\"DE\", \"DE\", \"FR\", \"FR\", \"DE\"],\n    \"order_date\": pd.to_datetime([\"2024-01-01\", \"2024-01-05\", \"2024-01-02\", \"2024-01-03\", \"2024-01-04\"]),\n    \"status\": [\"shipped\", \"cancelled\", \"shipped\", \"shipped\", \"shipped\"],\n    \"amount\": [100.0, 50.0, 70.0, 30.0, 20.0],\n})\n\nsummary = orders.groupby(\"country\").agg(orders=(\"amount\", \"size\"), revenue=(\"amount\", \"sum\"))\nprint(summary)\n\nlatest = (orders.sort_values(\"order_date\", ascending=False)\n                .groupby(\"customer_id\").head(1).sort_values(\"customer_id\"))\nprint(latest[[\"customer_id\", \"order_date\", \"amount\"]].to_string(index=False))\n\npivoted = orders.pivot_table(index=\"country\", columns=\"status\", values=\"amount\", aggfunc=\"sum\")\nprint(pivoted)",
            "output": {
              "kind": "text",
              "text": "         orders  revenue\ncountry                 \nDE            3    170.0\nFR            2    100.0\n customer_id order_date  amount\n           1 2024-01-05    50.0\n           2 2024-01-03    30.0\n           3 2024-01-04    20.0\nstatus   cancelled  shipped\ncountry                    \nDE            50.0    120.0\nFR             NaN    100.0"
            },
            "walkthrough": [
              {
                "lines": [
                  3,
                  9
                ],
                "md": "Five orders, three customers, two countries."
              },
              {
                "lines": [
                  11,
                  12
                ],
                "md": "**groupBy + agg**: order count and revenue per country."
              },
              {
                "lines": [
                  14,
                  16
                ],
                "md": "**Latest order per customer**: sort newest first, keep the first row of each group."
              },
              {
                "lines": [
                  18,
                  19
                ],
                "md": "**pivot**: one column per status; FR has no cancelled order, so `NaN`."
              }
            ],
            "outputNote": "The source code is printed without its output; the output shown is from running it unchanged. It groups by country only, where the PySpark `summary` above groups by country and date."
          }
        },
        {
          "type": "compare",
          "left": {
            "title": "groupBy collapses",
            "blocks": [
              {
                "type": "dataframe",
                "name": "summary",
                "columns": [
                  "country",
                  "orders",
                  "revenue"
                ],
                "rows": [
                  [
                    "DE",
                    3,
                    170.0
                  ],
                  [
                    "FR",
                    2,
                    100.0
                  ]
                ]
              }
            ]
          },
          "right": {
            "title": "A window keeps every row",
            "tone": "result",
            "blocks": [
              {
                "type": "dataframe",
                "name": "orders + rn",
                "columns": [
                  "customer_id",
                  "order_date",
                  "rn"
                ],
                "rows": [
                  [
                    1,
                    "2024-01-01",
                    2
                  ],
                  [
                    1,
                    "2024-01-05",
                    1
                  ],
                  [
                    2,
                    "2024-01-02",
                    2
                  ],
                  [
                    2,
                    "2024-01-03",
                    1
                  ],
                  [
                    3,
                    "2024-01-04",
                    1
                  ]
                ],
                "highlight": {
                  "rows": [
                    1,
                    3,
                    4
                  ],
                  "tone": "result"
                }
              }
            ]
          },
          "verdict": "Five rows in, **two** rows out of `groupBy`, **five** rows out of the window. Values from the two runs above."
        }
      ]
    },
    {
      "id": "architecture",
      "heading": "Architecture: shrink before the shuffle",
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
            "title": "Partial aggregation shrinks the data",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "Partition 1 rows and partition 2 rows each go to a partial sum per country. Both partial sums go to the exchange by country, which feeds the final sum per country.",
            "nodes": [
              {
                "id": "p1",
                "label": "partition 1 rows",
                "shape": "db"
              },
              {
                "id": "p2",
                "label": "partition 2 rows",
                "shape": "db"
              },
              {
                "id": "pa1",
                "label": "partial sum",
                "sub": "per country"
              },
              {
                "id": "pa2",
                "label": "partial sum",
                "sub": "per country"
              },
              {
                "id": "ex",
                "label": "Exchange",
                "sub": "by country",
                "shape": "queue",
                "tone": "warning"
              },
              {
                "id": "final",
                "label": "final sum",
                "sub": "per country",
                "tone": "result"
              }
            ],
            "edges": [
              {
                "from": "p1",
                "to": "pa1"
              },
              {
                "from": "p2",
                "to": "pa2"
              },
              {
                "from": "pa1",
                "to": "ex"
              },
              {
                "from": "pa2",
                "to": "ex"
              },
              {
                "from": "ex",
                "to": "final"
              }
            ],
            "caption": "The printed note's Mermaid diagram, redrawn. Only the **partial sums** cross the network."
          }
        }
      ]
    },
    {
      "id": "practical",
      "heading": "Practical example: a cheaper distinct count",
      "kicker": "6",
      "layout": "two-col",
      "covers": [
        "Practical example"
      ],
      "blocks": [
        {
          "type": "compare",
          "left": {
            "title": "countDistinct(\"user_id\")",
            "tone": "warning",
            "blocks": [
              {
                "type": "prose",
                "md": "Daily active users per country over **5 billion events**. Each partition ships its **distinct IDs**: shuffle of **hundreds of GB**."
              }
            ]
          },
          "right": {
            "title": "approx_count_distinct(..., rsd=0.01)",
            "tone": "result",
            "blocks": [
              {
                "type": "prose",
                "md": "**HyperLogLog++**, about **1% error**. Each partition ships a **small sketch**: shuffle of **MBs**."
              }
            ]
          },
          "verdict": "Figures as described in the note's scenario; not measured here."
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
              "title": "Why does groupBy().sum() shuffle less than collect_list?",
              "md": "Sums **combine into one value per key per partition** before the shuffle. `collect_list` must **ship every value**."
            },
            {
              "title": "Window.orderBy(\"ts\") with no partitionBy?",
              "md": "All rows move to **one partition**, processed by **one task**. Spark logs a warning; it **does not scale**."
            },
            {
              "title": "How do you get the latest order per customer?",
              "md": "`row_number()` over a window **partitioned by customer**, ordered by date **descending**, then keep `rn = 1`."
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
            "Windows with **no `partitionBy`** on large data.",
            "`pivot` **without listing values**: Spark runs an extra job to find distinct values.",
            "`collect_list` on **high-cardinality** groups causing out-of-memory.",
            "Assuming **`first()` in `agg`** is deterministic without an order."
          ]
        },
        {
          "type": "bullets",
          "style": "check",
          "items": [
            "Prefer aggregates that **combine partially** (`sum`, `count`, `min`, `max`, `approx_count_distinct`).",
            "**Filter before grouping.**",
            "Watch for **skewed grouping keys**; salt them with two-stage aggregation if needed.",
            "Pass **pivot values explicitly**."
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
        "How does Spark execute a groupBy aggregation?",
        "What is the difference between groupBy and a window function?",
        "How do you speed up a distinct count over billions of rows?",
        "How do you handle a skewed groupBy key?"
      ],
      "blocks": [
        {
          "type": "steps",
          "items": [
            {
              "title": "How does Spark execute a groupBy aggregation?",
              "md": "Partial aggregation in each partition, a shuffle of the partial results by key, then final aggregation: **two `HashAggregate` nodes around an `Exchange`**."
            },
            {
              "title": "What is the difference between groupBy and a window function?",
              "md": "`groupBy` **collapses** each group into one row. A window function **keeps every row** and adds a computed value per row."
            },
            {
              "title": "How do you speed up a distinct count over billions of rows?",
              "md": "Use **`approx_count_distinct`** (HyperLogLog++ sketches) when a small error is acceptable."
            },
            {
              "title": "How do you handle a skewed groupBy key?",
              "md": "**Two-stage aggregation**: add a random salt, aggregate by key and salt, then aggregate again by key alone. **AQE skew handling targets joins**, not aggregations."
            }
          ]
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Salting a hot key",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "Rows of the hot key DE get a random salt 0 to N-1. Stage 1 aggregates by key and salt, spreading DE over N tasks. Stage 2 aggregates the N partial results by key alone.",
            "nodes": [
              {
                "id": "hot",
                "label": "hot key DE",
                "sub": "millions of rows",
                "tone": "warning"
              },
              {
                "id": "salt",
                "label": "add salt",
                "sub": "random 0..N-1"
              },
              {
                "id": "s1",
                "label": "stage 1",
                "sub": "by (key, salt)"
              },
              {
                "id": "s2",
                "label": "stage 2",
                "sub": "by key",
                "tone": "result"
              }
            ],
            "edges": [
              {
                "from": "hot",
                "to": "salt"
              },
              {
                "from": "salt",
                "to": "s1",
                "label": "N tasks share DE"
              },
              {
                "from": "s1",
                "to": "s2",
                "label": "N partials"
              }
            ],
            "caption": "Works for aggregates that combine partially, like `sum` and `count`."
          }
        }
      ]
    }
  ],
  "takeaways": [
    "`groupBy().agg()` = partial agg → shuffle → final agg.",
    "Window functions shuffle by `partitionBy` keys and sort.",
    "No `partitionBy` = one partition.",
    "`approx_count_distinct` for cheap distinct counts.",
    "Salt skewed keys with two-stage aggregation."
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
      "Content: passed. Definitions (groupBy/agg functions, windows, pivot, rollup/cube), why-it-matters, the partial -> Exchange hashpartitioning(country, 200) -> final plan, combine-badly aggregates and sort-based fallback, window shuffle and the no-partitionBy single partition, syntax, pandas examples, architecture (Mermaid fence 2 redrawn, 6 nodes, 5 edges), HLL++ practical scenario, exercises, mistakes, best practices and 4 interview answers match the source. Spark claims checked against 3.5/4.x: two HashAggregate nodes around an Exchange, 200 default shuffle partitions, approx_count_distinct(col, rsd) uses HyperLogLog++, pivot without values runs an extra job, AQE skew handling is join-only. Code fences 0,1 verbatim; PySpark is code-only with 'Not executed here'; 'hundreds of GB -> MBs' labelled 'not measured here'; new partial-aggregation simulation labelled 'not Spark'; new PGlite window example uses note-unique table sparkagg_orders and is labelled new; all outputs real (gate 160/160); walkthrough and annotation lines checked.",
      "Visual: passed. Static: 5 diagrams, 0 broken refs, 0 long labels, 0 crowded. PDF: 10 pages, 0 missing headings or code lines, 0 out-of-page, 0 overlaps, 0 blank. DOM 390/1280 light/dark: 0 issues. Limitation: no screenshot review (round rule)."
    ]
  }
});
