import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/spark/spark-actions.md (/notes/spark-actions). Converter TD4. */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "note:spark-actions",
  "sourceHash": "6d62db3a2dbf",
  "title": "Spark actions: the calls that make Spark work",
  "summary": "Actions return a value to the driver or write to storage, and trigger the lazy plan: which calls are actions, how a job runs, why two actions read the source twice, and when cache, limit and foreachPartition help.",
  "sections": [
    {
      "id": "big-idea",
      "heading": "Transformations plan, actions execute",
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
          "md": "An **action** returns a value to the driver or writes data to external storage, and **triggers execution** of the plan. Every action starts **at least one job**: that is why a notebook cell suddenly takes minutes."
        },
        {
          "type": "comparison",
          "title": "Three families of actions",
          "rowHeader": "Family",
          "columns": [
            {
              "title": "Actions"
            },
            {
              "title": "Where the result goes"
            }
          ],
          "rows": [
            {
              "label": "Return data",
              "cells": [
                "`collect()`, `take(n)`, `head(n)`, `first()`, `show()`, `toPandas()`, `toLocalIterator()`",
                "Rows travel **to the driver**"
              ]
            },
            {
              "label": "Return a value",
              "cells": [
                "`count()`, `reduce()` (RDD)",
                "One value **to the driver**"
              ]
            },
            {
              "label": "Side effects",
              "cells": [
                "`write...save()/parquet()/saveAsTable()`, `foreach()`, `foreachPartition()`",
                "Executors write or call out **directly**"
              ]
            }
          ]
        },
        {
          "type": "bullets",
          "style": "arrow",
          "items": [
            "Each action **recomputes the plan from the source** unless data is cached.",
            "Driver-returning actions can cause **out-of-memory errors**.",
            "Spark UI jobs map **one-to-one (roughly)** to actions."
          ]
        }
      ]
    },
    {
      "id": "how",
      "heading": "How it works: from action to job",
      "kicker": "2",
      "layout": "wide",
      "covers": [
        "How it works"
      ],
      "blocks": [
        {
          "type": "diagram",
          "spec": {
            "kind": "sequence",
            "title": "What one action sets in motion",
            "provenance": "conceptual",
            "desc": "The action in driver code submits the plan to the DAGScheduler. The DAGScheduler runs stages and tasks on executors. For collect, results stream back to the driver. For write, executors write directly to storage, and the data does not pass through the driver.",
            "lanes": [
              {
                "id": "drv",
                "label": "driver code"
              },
              {
                "id": "dag",
                "label": "DAGScheduler"
              },
              {
                "id": "exe",
                "label": "executors"
              },
              {
                "id": "sto",
                "label": "storage"
              }
            ],
            "nodes": [
              {
                "id": "drv",
                "label": "driver code",
                "sub": "calls the action",
                "lane": "drv",
                "shape": "actor"
              },
              {
                "id": "dag",
                "label": "DAGScheduler",
                "lane": "dag",
                "shape": "service"
              },
              {
                "id": "exe",
                "label": "executors",
                "sub": "stages and tasks",
                "lane": "exe"
              },
              {
                "id": "sto",
                "label": "storage",
                "lane": "sto",
                "shape": "db"
              }
            ],
            "edges": [
              {
                "id": "m1",
                "from": "drv",
                "to": "dag",
                "label": "1. submit plan",
                "kind": "message"
              },
              {
                "id": "m2",
                "from": "dag",
                "to": "exe",
                "label": "2. run tasks",
                "kind": "message"
              },
              {
                "id": "m3",
                "from": "exe",
                "to": "drv",
                "label": "3a. collect: results",
                "kind": "return",
                "tone": "warning"
              },
              {
                "id": "m4",
                "from": "exe",
                "to": "sto",
                "label": "3b. write: direct",
                "kind": "message",
                "tone": "result"
              }
            ],
            "caption": "`collect` streams results **to the driver**; `write` is done **by the executors**, so the data never passes through the driver."
          }
        },
        {
          "type": "callout",
          "tone": "advanced",
          "title": "take(n) and show()",
          "md": "They scan **a few partitions first** and scan more only if needed, so they are cheap on simple plans. After a **wide transformation** they still need the **full upstream shuffle**."
        }
      ]
    },
    {
      "id": "syntax",
      "heading": "Syntax: the actions you will call",
      "kicker": "3",
      "layout": "wide",
      "covers": [
        "Syntax and configuration"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "python",
          "code": "df.count()                         # number of rows\ndf.show(20, truncate=False)        # prints first 20 rows\nrows = df.take(5)                  # list of Row\nfirst = df.first()\npdf = df.limit(1000).toPandas()    # bounded transfer to the driver\n\ndf.write.mode(\"overwrite\").parquet(\"/out/data\")\ndf.write.mode(\"append\").saveAsTable(\"analytics.events\")\n\ndef send(partition):\n    # open one connection per partition, not per row\n    for row in partition:\n        pass\n\ndf.foreachPartition(send)",
          "caption": "PySpark, as printed in the note. Not executed here: no Spark in this environment.",
          "annotations": [
            {
              "line": 1,
              "note": "Value to the driver: a row count."
            },
            {
              "line": 2,
              "note": "Prints 20 rows, full column width."
            },
            {
              "line": 3,
              "note": "A **list of Row** objects on the driver."
            },
            {
              "line": 5,
              "note": "**Bounded** transfer: `limit` first, then `toPandas`.",
              "tone": "result"
            },
            {
              "line": 7,
              "note": "Executors write Parquet, replacing old output."
            },
            {
              "line": 8,
              "note": "Append to a catalog table."
            },
            {
              "line": 10,
              "note": "Called **once per partition** with an iterator of rows.",
              "tone": "definition"
            },
            {
              "line": 15,
              "note": "`foreachPartition` is an action: it runs `send` on the executors."
            }
          ]
        }
      ]
    },
    {
      "id": "examples",
      "heading": "Examples: two actions, two reads",
      "kicker": "4",
      "layout": "wide",
      "covers": [
        "Examples"
      ],
      "blocks": [
        {
          "type": "compare",
          "left": {
            "title": "Uncached: the source is read twice",
            "tone": "warning",
            "blocks": [
              {
                "type": "code",
                "lang": "python",
                "code": "clean = spark.read.parquet(\"/data/events\").filter(\"event = 'purchase'\")\nn = clean.count()                         # job 1: read + filter\nclean.write.parquet(\"/out/purchases\")     # job 2: read + filter again",
                "caption": "PySpark, as printed in the note. Not executed here: no Spark in this environment.",
                "annotations": [
                  {
                    "line": 2,
                    "note": "Job 1: read + filter.",
                    "tone": "warning"
                  },
                  {
                    "line": 3,
                    "note": "Job 2: read + filter **again**.",
                    "tone": "warning"
                  }
                ]
              }
            ]
          },
          "right": {
            "title": "Cached: the second action reads memory",
            "tone": "result",
            "blocks": [
              {
                "type": "code",
                "lang": "python",
                "code": "clean = clean.cache()\nn = clean.count()                         # materialises the cache\nclean.write.parquet(\"/out/purchases\")     # reads from cache\nclean.unpersist()",
                "caption": "PySpark, as printed in the note. Not executed here: no Spark in this environment.",
                "annotations": [
                  {
                    "line": 1,
                    "note": "`cache()` is lazy: it only marks the DataFrame."
                  },
                  {
                    "line": 2,
                    "note": "The first action **materialises** the cache.",
                    "tone": "definition"
                  },
                  {
                    "line": 3,
                    "note": "Reads from the cache.",
                    "tone": "result"
                  },
                  {
                    "line": 4,
                    "note": "Free the memory when done."
                  }
                ]
              }
            ]
          },
          "verdict": "Cache only when the **same DataFrame feeds several actions**."
        },
        {
          "type": "example",
          "example": {
            "title": "The pandas analogy: everything runs at once",
            "lang": "python",
            "run": "cpython",
            "code": "import pandas as pd\n\ndf = pd.DataFrame({\"event\": [\"purchase\", \"view\", \"purchase\", \"purchase\"], \"amount\": [10, 0, 5, 7]})\nclean = df[df[\"event\"] == \"purchase\"]\nprint(clean.head(3).to_string(index=False))   # like take(3)\nprint(len(clean))                            # like count()",
            "output": {
              "kind": "text",
              "text": "   event  amount\npurchase      10\npurchase       5\npurchase       7\n3"
            },
            "walkthrough": [
              {
                "lines": [
                  3,
                  4
                ],
                "md": "pandas has **no lazy plan**: the filter runs immediately."
              },
              {
                "lines": [
                  5,
                  5
                ],
                "md": "Closest to `take(3)`: the first 3 rows."
              },
              {
                "lines": [
                  6,
                  6
                ],
                "md": "Closest to `count()`."
              }
            ],
            "outputNote": "The source code is printed without its output; the output shown is from running it unchanged."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "A toy lazy frame that counts source scans",
            "lang": "python",
            "run": "cpython",
            "code": "class ToyFrame:\n    \"\"\"Toy lazy frame: transformations record steps, actions run them.\"\"\"\n    def __init__(self, read, steps=()):\n        self.read, self.steps = read, steps\n        self.cached, self.memo = False, None\n\n    def filter(self, pred):          # transformation: records a step\n        return ToyFrame(self.read, self.steps + (pred,))\n\n    def cache(self):                 # only marks; filled by the next action\n        self.cached = True\n        return self\n\n    def _compute(self):\n        if self.memo is not None:\n            return self.memo\n        rows = self.read()\n        for pred in self.steps:\n            rows = [r for r in rows if pred(r)]\n        if self.cached:\n            self.memo = rows\n        return rows\n\n    def count(self):                 # action\n        return len(self._compute())\n\n    def write(self, sink):           # action\n        sink.extend(self._compute())\n\nscans = 0\ndef read_events():\n    global scans\n    scans += 1\n    return [(\"purchase\", 10), (\"view\", 0), (\"purchase\", 5), (\"purchase\", 7)]\n\nclean = ToyFrame(read_events).filter(lambda r: r[0] == \"purchase\")\nprint(\"after filter:\", scans, \"scans\")\nn = clean.count()\nclean.write([])\nprint(\"count + write, uncached:\", scans, \"scans\")\n\nscans = 0\nclean = clean.cache()\nn = clean.count()\nclean.write([])\nprint(\"count + write, cached:\", scans, \"scan, n =\", n)",
            "output": {
              "kind": "text",
              "text": "after filter: 0 scans\ncount + write, uncached: 2 scans\ncount + write, cached: 1 scan, n = 3"
            },
            "walkthrough": [
              {
                "lines": [
                  7,
                  8
                ],
                "md": "A **transformation** only returns a new plan with one more step."
              },
              {
                "lines": [
                  10,
                  12
                ],
                "md": "`cache()` only **marks** the frame, like Spark's."
              },
              {
                "lines": [
                  14,
                  22
                ],
                "md": "Every action runs the plan **from the source**, unless a cached result exists."
              },
              {
                "lines": [
                  30,
                  34
                ],
                "md": "The \"source\": every call counts one scan."
              },
              {
                "lines": [
                  36,
                  40
                ],
                "md": "No scan after `filter`; **two actions, two scans**."
              },
              {
                "lines": [
                  42,
                  46
                ],
                "md": "After `cache()`: the first action fills the cache, the second reuses it, so **one scan**."
              }
            ],
            "outputNote": "New example, not in the printed note: plain Python that mimics lazy evaluation; it is **not Spark**. Output from running it."
          }
        }
      ]
    },
    {
      "id": "architecture",
      "heading": "Architecture: small results up, big writes out",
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
            "title": "From plan to results",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "A plan of transformations waits until an action such as count, collect or write. The action submits a job to the DAGScheduler, which runs tasks on executors. Small results go to the driver; writes go straight to storage.",
            "nodes": [
              {
                "id": "plan",
                "label": "plan of",
                "sub": "transformations",
                "shape": "doc"
              },
              {
                "id": "action",
                "label": "action",
                "sub": "count, collect, write",
                "tone": "definition"
              },
              {
                "id": "job",
                "label": "job submitted",
                "sub": "to DAGScheduler",
                "shape": "service"
              },
              {
                "id": "tasks",
                "label": "tasks on executors"
              },
              {
                "id": "driver",
                "label": "small results",
                "sub": "to driver",
                "tone": "warning"
              },
              {
                "id": "storage",
                "label": "writes go straight",
                "sub": "to storage",
                "shape": "db",
                "tone": "result"
              }
            ],
            "edges": [
              {
                "from": "plan",
                "to": "action"
              },
              {
                "from": "action",
                "to": "job"
              },
              {
                "from": "job",
                "to": "tasks"
              },
              {
                "from": "tasks",
                "to": "driver"
              },
              {
                "from": "tasks",
                "to": "storage"
              }
            ],
            "caption": "The printed note's Mermaid diagram, redrawn. Nothing left of **action** runs until the action is called."
          }
        }
      ]
    },
    {
      "id": "practical",
      "heading": "Practical example: twelve debug counts",
      "kicker": "6",
      "layout": "two-col",
      "covers": [
        "Practical example"
      ],
      "blocks": [
        {
          "type": "compare",
          "left": {
            "title": "Before",
            "tone": "warning",
            "blocks": [
              {
                "type": "bullets",
                "style": "cross",
                "items": [
                  "`df.count()` after **every step** to \"check progress\".",
                  "One job became **twelve full scans** of a **500 GB** table.",
                  "Runtime: **40 minutes**."
                ]
              }
            ]
          },
          "right": {
            "title": "After",
            "tone": "result",
            "blocks": [
              {
                "type": "bullets",
                "style": "check",
                "items": [
                  "Debug counts **removed**.",
                  "**One final validation query** on the written output.",
                  "Runtime: **6 minutes**."
                ]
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
              "title": "Is df.write.parquet(path) an action?",
              "md": "**Yes.** It triggers a job, and executors write their partitions directly."
            },
            {
              "title": "Why is df.toPandas() risky?",
              "md": "It **collects all rows to the driver**. Large data causes driver out-of-memory or exceeds `spark.driver.maxResultSize`."
            },
            {
              "title": "foreach vs foreachPartition for writing to an API?",
              "md": "`foreachPartition` lets you open **one connection per partition** and batch calls; `foreach` runs **per row**."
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
            "`collect()` on **large data**.",
            "Debug `count()` and `show()` calls **left in production code**.",
            "**Multiple actions** on an expensive, **uncached** DataFrame.",
            "Assuming `show()` **order is meaningful** without `orderBy`."
          ]
        },
        {
          "type": "bullets",
          "style": "check",
          "items": [
            "**Write results to storage** instead of collecting them.",
            "Use **`limit()` before `toPandas()`**.",
            "**Cache only** when the same DataFrame feeds several actions.",
            "Enable **Arrow** (`spark.sql.execution.arrow.pyspark.enabled=true`) to speed up `toPandas()`."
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
        "What is the difference between a transformation and an action?",
        "Name some actions.",
        "Why might two actions on the same DataFrame be slow?",
        "Does data pass through the driver when writing to Parquet?"
      ],
      "blocks": [
        {
          "type": "steps",
          "items": [
            {
              "title": "What is the difference between a transformation and an action?",
              "md": "A transformation returns a **new DataFrame lazily**. An action **triggers execution** and returns a result to the driver or writes output."
            },
            {
              "title": "Name some actions.",
              "md": "`count`, `collect`, `take`, `first`, `show`, `toPandas`, `foreach`, `foreachPartition`, and `write` operations."
            },
            {
              "title": "Why might two actions on the same DataFrame be slow?",
              "md": "Each action **re-executes the whole plan from the source** unless the DataFrame is cached or persisted."
            },
            {
              "title": "Does data pass through the driver when writing to Parquet?",
              "md": "**No.** Each executor writes its own partitions; the driver only **coordinates the commit**."
            }
          ]
        }
      ]
    }
  ],
  "takeaways": [
    "Actions trigger jobs; transformations do not.",
    "`collect`/`toPandas` bring data to the driver: keep it small.",
    "Writes run on executors.",
    "Each action recomputes unless cached.",
    "Remove debug actions from production code."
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
      "Content: passed. Definition, the 3 action families (reduce marked RDD-only), why-it-matters, the action-to-job sequence (return edge 3a runs executors -> driver, write 3b executors -> storage: directions correct), take/show partial scans, syntax, cached vs uncached examples, pandas analogy, architecture (Mermaid fence 4 redrawn, 6 nodes, 5 edges), practical scenario, exercises, mistakes, best practices and 4 interview answers match the source. Spark claims checked against 3.5/4.x semantics: actions vs transformations, lazy cache() materialised by the first action, executors write output and the driver only commits, toPandas/maxResultSize, foreachPartition per partition, Arrow config key. Code fences 0-3 verbatim; PySpark blocks are code-only with 'Not executed here' captions and no output; the 40 -> 6 min figures are labelled 'not measured here'; pandas and the new ToyFrame cpython outputs real (gate 160/160), ToyFrame labelled 'not Spark'; walkthrough and annotation lines checked.",
      "Visual: passed. Static: 2 diagrams, 0 broken refs, 0 long labels, 0 crowded. PDF: 9 pages, 0 missing headings or code lines, 0 out-of-page, 0 overlaps, 0 blank. DOM 390/1280 light/dark: 0 issues. Limitation: no screenshot review (round rule)."
    ]
  }
});
