import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/spark/spark-architecture.md (/notes/spark-architecture). Converter TD4. */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "note:spark-architecture",
  "sourceHash": "cd0b430cead6",
  "title": "Spark architecture: one driver, many executors",
  "summary": "The shape of every Spark application: a driver that plans and schedules, a cluster manager that allocates resources, executors that run tasks and cache data; how an action becomes a job, stages and tasks; and client versus cluster deploy mode.",
  "sections": [
    {
      "id": "big-idea",
      "heading": "Who plans, who works, who hands out machines",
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
          "md": "Every Spark program has the same shape: **one driver that plans**, **many executors that do the work**, and a **cluster manager that hands out machines**. This layout explains most Spark behaviour, from why `collect()` can crash the driver to why a job is split into stages."
        },
        {
          "type": "glossary",
          "items": [
            {
              "term": "Driver",
              "tone": "definition",
              "md": "Runs your `main` code, holds the `SparkSession` and **schedules work**."
            },
            {
              "term": "Cluster manager",
              "md": "**Standalone, YARN or Kubernetes** (Mesos was deprecated in Spark 3.2 and removed in Spark 4.0): **allocates resources**."
            },
            {
              "term": "Executors",
              "md": "**JVM processes** on worker nodes that **run tasks** and **store cached data**."
            }
          ]
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "How work is split",
            "provenance": "conceptual",
            "direction": "down",
            "desc": "An action creates one job. The job is split into stages at shuffle boundaries. Each stage has one task per partition.",
            "nodes": [
              {
                "id": "action",
                "label": "action",
                "sub": "count, write, ...",
                "shape": "pill"
              },
              {
                "id": "job",
                "label": "job",
                "sub": "one per action",
                "tone": "definition"
              },
              {
                "id": "stages",
                "label": "stages",
                "sub": "split at shuffles"
              },
              {
                "id": "tasks",
                "label": "tasks",
                "sub": "one per partition",
                "tone": "result"
              }
            ],
            "edges": [
              {
                "from": "action",
                "to": "job"
              },
              {
                "from": "job",
                "to": "stages"
              },
              {
                "from": "stages",
                "to": "tasks"
              }
            ],
            "caption": "Jobs, stages and tasks are exactly what the **Spark UI** lists."
          }
        },
        {
          "type": "bullets",
          "style": "arrow",
          "items": [
            "Tuning (**memory, cores, partitions**) is configured **per component**.",
            "Reading the **Spark UI** requires knowing jobs, stages and tasks.",
            "Failures make sense once you know **where code runs**: driver out-of-memory versus executor out-of-memory."
          ]
        }
      ]
    },
    {
      "id": "how",
      "heading": "How it works: from action to tasks",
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
            "title": "One action, end to end",
            "provenance": "conceptual",
            "desc": "You call an action. The driver turns the logical plan into a physical plan and then a DAG of stages; the DAGScheduler cuts it at shuffles. The TaskScheduler sends one task per partition to executors with free cores. Executors report results and status; failed tasks are retried.",
            "lanes": [
              {
                "id": "code",
                "label": "your code"
              },
              {
                "id": "dag",
                "label": "DAGScheduler"
              },
              {
                "id": "ts",
                "label": "TaskScheduler"
              },
              {
                "id": "exe",
                "label": "executors"
              }
            ],
            "nodes": [
              {
                "id": "code",
                "label": "your code",
                "lane": "code",
                "shape": "actor"
              },
              {
                "id": "dag",
                "label": "DAGScheduler",
                "sub": "in the driver",
                "lane": "dag",
                "shape": "service"
              },
              {
                "id": "ts",
                "label": "TaskScheduler",
                "sub": "in the driver",
                "lane": "ts",
                "shape": "service"
              },
              {
                "id": "exe",
                "label": "executors",
                "sub": "free cores",
                "lane": "exe"
              }
            ],
            "edges": [
              {
                "id": "m1",
                "from": "code",
                "to": "dag",
                "label": "1. action: plan → DAG",
                "kind": "message"
              },
              {
                "id": "m2",
                "from": "dag",
                "to": "ts",
                "label": "2. stages (shuffle cuts)",
                "kind": "message"
              },
              {
                "id": "m3",
                "from": "ts",
                "to": "exe",
                "label": "3. 1 task per partition",
                "kind": "message",
                "tone": "definition"
              },
              {
                "id": "m4",
                "from": "exe",
                "to": "ts",
                "label": "4. results and status",
                "kind": "return",
                "tone": "result"
              },
              {
                "id": "m5",
                "from": "ts",
                "to": "exe",
                "label": "5. retry failed tasks",
                "kind": "message",
                "tone": "warning",
                "style": "dashed"
              }
            ],
            "caption": "Each stage is a **run of narrow transformations**. Failed tasks are retried; the job fails after `spark.task.maxFailures` failures of one task (default **4**)."
          }
        },
        {
          "type": "compare",
          "left": {
            "title": "ShuffleMapStage",
            "blocks": [
              {
                "type": "prose",
                "md": "A stage that **produces shuffle data** for the next stage."
              }
            ]
          },
          "right": {
            "title": "ResultStage",
            "tone": "result",
            "blocks": [
              {
                "type": "prose",
                "md": "The **final stage**: computes the action's result."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "syntax",
      "heading": "Syntax: submit a job, inspect the context",
      "kicker": "3",
      "layout": "two-col",
      "covers": [
        "Syntax and configuration"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "text",
          "code": "spark-submit \\\n  --master yarn \\\n  --deploy-mode cluster \\\n  --driver-memory 4g \\\n  --executor-memory 8g \\\n  --executor-cores 4 \\\n  --num-executors 10 \\\n  --conf spark.sql.shuffle.partitions=200 \\\n  etl_job.py",
          "caption": "Shell command as printed in the note. Not executed here.",
          "annotations": [
            {
              "line": 2,
              "note": "Cluster manager: **YARN**."
            },
            {
              "line": 3,
              "note": "Driver runs **inside the cluster**.",
              "tone": "definition"
            },
            {
              "line": 4,
              "note": "Driver memory."
            },
            {
              "line": 5,
              "note": "Memory **per executor**."
            },
            {
              "line": 6,
              "note": "Cores per executor = parallel tasks per executor."
            },
            {
              "line": 7,
              "note": "10 × 4 = **40 tasks** can run at once.",
              "tone": "result"
            },
            {
              "line": 8,
              "note": "Partitions after each shuffle."
            }
          ]
        },
        {
          "type": "code",
          "lang": "python",
          "code": "from pyspark.sql import SparkSession\n\nspark = SparkSession.builder.appName(\"arch-demo\").getOrCreate()\nsc = spark.sparkContext\nprint(sc.master, sc.applicationId, sc.defaultParallelism)",
          "caption": "PySpark, as printed in the note. Not executed here: no Spark in this environment.",
          "annotations": [
            {
              "line": 3,
              "note": "Created **in the driver**; reused if one exists."
            },
            {
              "line": 5,
              "note": "Cluster manager URL, application id, default task parallelism."
            }
          ]
        }
      ]
    },
    {
      "id": "examples",
      "heading": "Examples: one action, one job, two stages",
      "kicker": "4",
      "layout": "wide",
      "covers": [
        "Examples"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "python",
          "code": "from pyspark.sql import functions as F\n\norders = spark.read.parquet(\"s3://bucket/orders/\")      # stage 1 reads\nresult = (\n    orders.filter(F.col(\"status\") == \"shipped\")         # narrow: same stage\n          .groupBy(\"country\")                            # wide: stage boundary\n          .agg(F.sum(\"amount\").alias(\"revenue\"))\n)\nresult.write.mode(\"overwrite\").parquet(\"s3://bucket/revenue/\")  # action → job",
          "caption": "PySpark, as printed in the note. Not executed here: no Spark in this environment.",
          "annotations": [
            {
              "line": 3,
              "note": "Stage 1 reads."
            },
            {
              "line": 5,
              "note": "**Narrow**: same stage."
            },
            {
              "line": 6,
              "note": "**Wide**: stage boundary.",
              "tone": "warning"
            },
            {
              "line": 9,
              "note": "The only **action**: one job.",
              "tone": "result"
            }
          ]
        },
        {
          "type": "example",
          "example": {
            "title": "Cut a plan into stages and count tasks",
            "lang": "python",
            "run": "cpython",
            "code": "plan = [  # (operation, dependency) for the example job\n    (\"read parquet\", \"narrow\"),\n    (\"filter shipped\", \"narrow\"),\n    (\"partial agg\", \"narrow\"),\n    (\"shuffle by country\", \"wide\"),\n    (\"final agg\", \"narrow\"),\n    (\"write parquet\", \"narrow\"),\n]\ninput_partitions, shuffle_partitions = 300, 200\n\ndef cut_stages(plan):\n    stages, current = [], []\n    for op, dep in plan:\n        if dep == \"wide\":              # shuffle boundary: close the stage\n            stages.append(current)\n            current = []\n            continue\n        current.append(op)\n    stages.append(current)\n    return stages\n\nstages = cut_stages(plan)\ntotal = 0\nfor i, ops in enumerate(stages, 1):\n    tasks = input_partitions if i == 1 else shuffle_partitions\n    kind = \"ResultStage\" if i == len(stages) else \"ShuffleMapStage\"\n    total += tasks\n    print(f\"stage {i} {kind}: {tasks} tasks <- {', '.join(ops)}\")\nprint(\"1 action -> 1 job,\", len(stages), \"stages,\", total, \"tasks\")",
            "output": {
              "kind": "text",
              "text": "stage 1 ShuffleMapStage: 300 tasks <- read parquet, filter shipped, partial agg\nstage 2 ResultStage: 200 tasks <- final agg, write parquet\n1 action -> 1 job, 2 stages, 500 tasks"
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  8
                ],
                "md": "The example job as operations; the `groupBy` becomes a partial agg, a **shuffle** and a final agg."
              },
              {
                "lines": [
                  9,
                  9
                ],
                "md": "Assume the input has **300 partitions**; `spark.sql.shuffle.partitions` is 200."
              },
              {
                "lines": [
                  14,
                  17
                ],
                "md": "A **wide** dependency closes the current stage, like the DAGScheduler."
              },
              {
                "lines": [
                  24,
                  29
                ],
                "md": "**One task per partition**: 300 in stage 1, 200 after the shuffle."
              }
            ],
            "outputNote": "New example, not in the printed note: plain Python that models the stage cut; it is **not Spark**. Output from running it. With AQE on, Spark may **coalesce** the 200 shuffle partitions into fewer tasks."
          }
        }
      ]
    },
    {
      "id": "architecture",
      "heading": "Architecture: the cluster and the stages",
      "kicker": "5",
      "layout": "wide",
      "covers": [
        "Architecture"
      ],
      "blocks": [
        {
          "type": "diagram",
          "spec": {
            "kind": "architecture",
            "title": "Driver, cluster manager, executors",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "The driver, holding the SparkSession, DAGScheduler and TaskScheduler, asks the cluster manager (YARN, Kubernetes or Standalone) for executors. The cluster manager starts an executor on worker node 1 and on worker node 2. The driver then sends tasks directly to the executors.",
            "groups": [
              {
                "id": "w1",
                "label": "worker node 1",
                "style": "dashed"
              },
              {
                "id": "w2",
                "label": "worker node 2",
                "style": "dashed"
              }
            ],
            "nodes": [
              {
                "id": "driver",
                "label": "driver",
                "sub": "SparkSession, schedulers",
                "shape": "service",
                "tone": "definition"
              },
              {
                "id": "cm",
                "label": "cluster manager",
                "sub": "YARN, K8s, Standalone"
              },
              {
                "id": "e1",
                "label": "executor",
                "sub": "tasks and cache",
                "group": "w1",
                "tone": "result"
              },
              {
                "id": "e2",
                "label": "executor",
                "sub": "tasks and cache",
                "group": "w2",
                "tone": "result"
              }
            ],
            "edges": [
              {
                "from": "driver",
                "to": "cm",
                "label": "request executors"
              },
              {
                "from": "cm",
                "to": "e1",
                "label": "launch",
                "style": "dashed"
              },
              {
                "from": "cm",
                "to": "e2",
                "label": "launch",
                "style": "dashed"
              },
              {
                "from": "driver",
                "to": "e1",
                "label": "tasks",
                "tone": "definition"
              },
              {
                "from": "driver",
                "to": "e2",
                "label": "tasks",
                "tone": "definition"
              }
            ],
            "caption": "The printed note's first Mermaid diagram, redrawn; worker nodes are drawn as frames around their executors. The cluster manager **allocates**; it does **not schedule tasks**."
          }
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "A job with one shuffle: two stages",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "Stage 1 reads, filters and computes partial aggregates. Its output is shuffled by country. Stage 2 computes the final aggregate and writes.",
            "nodes": [
              {
                "id": "read",
                "label": "stage 1: read, filter",
                "sub": "+ partial agg"
              },
              {
                "id": "shuffle",
                "label": "shuffle",
                "sub": "by country",
                "shape": "queue",
                "tone": "warning"
              },
              {
                "id": "final",
                "label": "stage 2",
                "sub": "final agg, write",
                "tone": "result"
              }
            ],
            "edges": [
              {
                "from": "read",
                "to": "shuffle"
              },
              {
                "from": "shuffle",
                "to": "final"
              }
            ],
            "caption": "The printed note's second Mermaid diagram, redrawn: the plan of the example in section 4."
          }
        }
      ]
    },
    {
      "id": "practical",
      "heading": "Practical example: where does the driver live?",
      "kicker": "6",
      "layout": "two-col",
      "covers": [
        "Practical example"
      ],
      "blocks": [
        {
          "type": "compare",
          "left": {
            "title": "Cluster mode (YARN)",
            "tone": "result",
            "blocks": [
              {
                "type": "bullets",
                "style": "check",
                "items": [
                  "Driver runs inside the **YARN ApplicationMaster** container.",
                  "The job **survives** the client laptop disconnecting."
                ]
              }
            ]
          },
          "right": {
            "title": "Client mode",
            "tone": "warning",
            "blocks": [
              {
                "type": "bullets",
                "style": "dot",
                "items": [
                  "Driver runs on the machine that ran `spark-submit`.",
                  "Handy for **notebooks**, but the driver **dies with that session**."
                ]
              }
            ]
          },
          "verdict": "Cluster mode for **production**; client mode for **interactive** work."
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
              "title": "df.count() then df.write.parquet(...): how many jobs?",
              "md": "**At least two**, one per action. Some operations (for example schema inference or AQE) can add extra small jobs."
            },
            {
              "title": "A stage reads 300 partitions. How many tasks?",
              "md": "**300**, one task per partition."
            },
            {
              "title": "Where does a Python lambda passed to rdd.map run?",
              "md": "In **Python worker processes started by the executors**, not on the driver."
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
            "Thinking the **driver processes data**: it only plans, unless you `collect()`.",
            "Confusing **jobs, stages and tasks** in the Spark UI.",
            "Giving the driver **too little memory** while broadcasting or collecting large data.",
            "Running **production jobs in client mode** from a laptop."
          ]
        },
        {
          "type": "bullets",
          "style": "check",
          "items": [
            "Size executors **moderately** (for example 4–5 cores, 8–32 GB) rather than one huge executor per node.",
            "Use **dynamic allocation** (`spark.dynamicAllocation.enabled`) for shared clusters.",
            "**Fewer shuffles** means fewer stages and less I/O.",
            "Use the Spark UI's **Stages tab** to find slow or skewed stages."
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
        "What are jobs, stages and tasks?",
        "What does the cluster manager do?",
        "What is the difference between client and cluster deploy mode?",
        "What creates a new stage?"
      ],
      "blocks": [
        {
          "type": "steps",
          "items": [
            {
              "title": "What are jobs, stages and tasks?",
              "md": "A **job** is triggered by an action. It is split into **stages** at shuffle boundaries. Each stage has **one task per partition**, and tasks run in parallel on executor cores."
            },
            {
              "title": "What does the cluster manager do?",
              "md": "It **allocates resources** (containers or pods) for the driver and executors. It **does not schedule Spark tasks**; the driver does that."
            },
            {
              "title": "What is the difference between client and cluster deploy mode?",
              "md": "In **client** mode the driver runs where you submit the job. In **cluster** mode the driver runs on a node inside the cluster."
            },
            {
              "title": "What creates a new stage?",
              "md": "A **wide dependency**, meaning a shuffle, such as from `groupBy`, `join` (non-broadcast), `repartition` or `distinct`."
            }
          ]
        }
      ]
    }
  ],
  "takeaways": [
    "Driver plans and schedules; executors run tasks and cache data.",
    "Cluster manager allocates resources: Standalone, YARN, Kubernetes.",
    "Action → job → stages (cut at shuffles) → tasks (one per partition).",
    "DAGScheduler builds stages; TaskScheduler launches tasks.",
    "Cluster mode for production; client mode for interactive work."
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
      "reason": "Mermaid flowchart source; redrawn natively as the cluster diagram in section 5 with the same nodes and edges (worker nodes drawn as frames)."
    },
    {
      "index": 4,
      "reason": "Mermaid flowchart source; redrawn natively as the two-stage diagram in section 5."
    }
  ],
  "author": "TD4",
  "status": "published",
  "review": {
    "content": "passed",
    "visual": "passed",
    "reviewer": "HX7",
    "notes": [
      "lead: fixed Mesos status per HTD4 [minor].",
      "Content: changes-requested, 1 [minor]. Otherwise the driver/cluster-manager/executor roles, jobs/stages/tasks, the 6-step action-to-task flow (DAGScheduler cuts at shuffles, TaskScheduler sends one task per partition, spark.task.maxFailures default 4), ShuffleMapStage vs ResultStage, spark-submit and SparkSession syntax, the one-job/two-stage example, both Mermaid diagrams (fences 3,4; cm -> worker -> executor drawn as cm -> executor 'launch' inside worker frames, acceptable), client vs cluster mode, exercises, mistakes, best practices and 4 interview answers match the source and Spark 3.5/4.x semantics. Sequence edges checked: return 'results and status' runs executors -> TaskScheduler, dashed retry runs TaskScheduler -> executors (correct). Code fences 0,1,2 verbatim; spark-submit and PySpark are code-only, 'Not executed here', no output; the new stage-cut cpython example is labelled 'not Spark' with an AQE caveat and its output is real (gate 160/160); annotation and walkthrough lines checked.",
      "[minor] big-idea / glossary 'Cluster manager' (spark-architecture.ts:36) | wrong: \"**Standalone, YARN or Kubernetes** (Mesos is deprecated): **allocates resources**.\" | right: \"**Standalone, YARN or Kubernetes** (Mesos was deprecated in Spark 3.2 and removed in Spark 4.0): **allocates resources**.\" The printed 'deprecated' is outdated for Spark 4.x; add to SOURCE_ISSUES.md.",
      "Visual: passed. Static: 4 diagrams, 0 broken refs, 0 long labels, 0 crowded. PDF: 8 pages, 0 missing headings or code lines, 0 out-of-page, 0 overlaps, 0 blank. DOM 390/1280 light/dark: 0 issues. Limitation: no screenshot review (round rule); worker group frames in the architecture diagram are checked only by DOM clipping/overlap data.",
      "HX7 re-check: fix text matches HTD4 exactly (diff vs pre-fix: only the cluster-manager line and review block). Mesos deprecated in Spark 3.2 and removed in Spark 4.0 is correct. Lead static/PDF/DOM evidence clean; gate 34 passed."
    ]
  }
});
