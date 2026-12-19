import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/etl/etl-pipeline-monitoring.md (/notes/etl-pipeline-monitoring). Converter TD4. */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "note:etl-pipeline-monitoring",
  "sourceHash": "0966c25bb55a",
  "title": "Pipeline monitoring: know it broke before your users do",
  "summary": "Monitoring both pipeline health (status, duration, retries, SLA misses) and data health (freshness, volume, nulls, duplicates, schema, reconciliation): structured logs, a run-log table, history-based robust thresholds, and actionable alerts.",
  "sections": [
    {
      "id": "big-idea",
      "heading": "A pipeline nobody watches fails silently",
      "kicker": "1",
      "covers": [
        "Introduction",
        "Definition",
        "Why it matters"
      ],
      "blocks": [
        {
          "type": "callout",
          "tone": "warning",
          "title": "The silent failure",
          "md": "The dashboard shows **yesterday's numbers** and nobody notices for a week. Monitoring tells you a pipeline is broken **before your users do**."
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Collect, compare, alert",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "Monitoring collects run metadata and data metrics, compares them to expectations such as SLAs, thresholds and history, and alerts when they deviate.",
            "nodes": [
              {
                "id": "col",
                "label": "collect",
                "sub": "run and data metrics"
              },
              {
                "id": "cmp",
                "label": "compare",
                "sub": "SLA, thresholds, history",
                "shape": "diamond",
                "tone": "definition"
              },
              {
                "id": "alert",
                "label": "alert",
                "sub": "when they deviate",
                "tone": "warning"
              }
            ],
            "edges": [
              {
                "from": "col",
                "to": "cmp"
              },
              {
                "from": "cmp",
                "to": "alert",
                "label": "deviates"
              }
            ],
            "caption": "**Definition** of pipeline monitoring in three steps. Metrics collected: **status, duration, rows, freshness, quality**."
          }
        },
        {
          "type": "bullets",
          "style": "arrow",
          "items": [
            "**Green runs** can still produce **empty or stale** data.",
            "SLAs (\"sales ready by 07:00\") need **measurable signals**.",
            "**Trends** (slowly growing duration) predict failures."
          ]
        }
      ]
    },
    {
      "id": "layers",
      "heading": "How it works: two layers, four steps",
      "kicker": "2",
      "layout": "wide",
      "covers": [
        "How it works"
      ],
      "blocks": [
        {
          "type": "comparison",
          "title": "Monitor two layers",
          "rowHeader": "Layer",
          "columns": [
            {
              "title": "Metrics"
            }
          ],
          "rows": [
            {
              "label": "Pipeline health",
              "cells": [
                "Run status, duration, retries, queue time, SLA misses"
              ]
            },
            {
              "label": "Data health",
              "cells": [
                "Freshness (max timestamp), volume (rows per run), null rates, duplicate rates, schema changes, reconciliation"
              ]
            }
          ]
        },
        {
          "type": "steps",
          "items": [
            {
              "title": "Every run writes a structured run-log row",
              "md": "And logs **JSON lines**."
            },
            {
              "title": "Compare metrics",
              "md": "To **static thresholds** or to **history** (e.g. z-score on row counts)."
            },
            {
              "title": "Alert the owning team",
              "md": "With **context and a runbook link**.",
              "tone": "warning"
            },
            {
              "title": "Dashboards show trends",
              "md": "Incidents are **reviewed**."
            }
          ]
        }
      ]
    },
    {
      "id": "syntax",
      "heading": "Syntax: a log line and a freshness check",
      "kicker": "3",
      "layout": "wide",
      "covers": [
        "Syntax and configuration"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "text",
          "code": "{\"ts\": \"2024-05-01T03:02:11Z\", \"job\": \"orders_daily\", \"run_id\": 4812, \"step\": \"load\",\n \"status\": \"success\", \"rows_in\": 10233, \"rows_out\": 10230, \"rejected\": 3, \"duration_s\": 41.2}",
          "caption": "One structured (JSON) log line per step, as printed.",
          "annotations": [
            {
              "line": 1,
              "note": "**Who and when**: timestamp, job, run id, step.",
              "tone": "definition"
            },
            {
              "line": 2,
              "note": "**What happened**: status, rows in/out, rejected, duration. 10233 in, 10230 out, 3 rejected."
            }
          ]
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "SELECT now() - MAX(loaded_at) > interval '2 hours' AS is_stale FROM fact_orders;",
          "caption": "Freshness check as SQL, as printed: stale if the newest load is over 2 hours old."
        }
      ]
    },
    {
      "id": "examples",
      "heading": "Examples: volume and freshness monitors",
      "kicker": "4",
      "layout": "wide",
      "covers": [
        "Examples"
      ],
      "blocks": [
        {
          "type": "example",
          "example": {
            "title": "Orders per month vs the trailing 3-month average",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS orders CASCADE;\nCREATE TABLE orders (order_id serial PRIMARY KEY, order_date date);\nINSERT INTO orders (order_date)\nSELECT v.d FROM (VALUES (DATE '1998-01-10', 20), (DATE '1998-02-10', 22), (DATE '1998-03-10', 24),\n                        (DATE '1998-04-10', 26), (DATE '1998-05-06', 6)) AS v(d, n),\n     generate_series(1, v.n);",
            "code": "WITH monthly AS (\n  SELECT date_trunc('month', order_date)::date AS month, COUNT(*) AS rows\n  FROM orders\n  GROUP BY 1\n)\nSELECT month,\n       rows,\n       ROUND(AVG(rows) OVER (ORDER BY month ROWS BETWEEN 3 PRECEDING AND 1 PRECEDING), 1) AS trailing_avg,\n       rows < 0.5 * AVG(rows) OVER (ORDER BY month ROWS BETWEEN 3 PRECEDING AND 1 PRECEDING) AS volume_alert\nFROM monthly\nORDER BY month\nLIMIT 8",
            "output": {
              "kind": "table",
              "columns": [
                "month",
                "rows",
                "trailing_avg",
                "volume_alert"
              ],
              "rows": [
                [
                  "1998-01-01",
                  "20",
                  null,
                  null
                ],
                [
                  "1998-02-01",
                  "22",
                  "20.0",
                  "false"
                ],
                [
                  "1998-03-01",
                  "24",
                  "21.0",
                  "false"
                ],
                [
                  "1998-04-01",
                  "26",
                  "22.0",
                  "false"
                ],
                [
                  "1998-05-01",
                  "6",
                  "24.0",
                  "true"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  5
                ],
                "md": "Count orders per month."
              },
              {
                "lines": [
                  8,
                  8
                ],
                "md": "Average of the **3 previous** months (the current month is excluded)."
              },
              {
                "lines": [
                  9,
                  9
                ],
                "md": "Alert when a month has **less than half** that average."
              }
            ],
            "outputNote": "The printed note runs this on Northwind; here `orders` is a stand-in with 20, 22, 24, 26 and 6 orders in January to May 1998. The first month has no history, so its average and alert are NULL."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "Freshness against a fixed \"now\"",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS orders CASCADE;\nCREATE TABLE orders (order_id serial PRIMARY KEY, order_date date);\nINSERT INTO orders (order_date)\nSELECT v.d FROM (VALUES (DATE '1998-01-10', 20), (DATE '1998-02-10', 22), (DATE '1998-03-10', 24),\n                        (DATE '1998-04-10', 26), (DATE '1998-05-06', 6)) AS v(d, n),\n     generate_series(1, v.n);",
            "code": "SELECT MAX(order_date)                          AS latest_order,\n       DATE '1998-12-31' - MAX(order_date)      AS days_behind,\n       DATE '1998-12-31' - MAX(order_date) > 2  AS freshness_alert\nFROM orders",
            "output": {
              "kind": "table",
              "columns": [
                "latest_order",
                "days_behind",
                "freshness_alert"
              ],
              "rows": [
                [
                  "1998-05-06",
                  "239",
                  "true"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  1
                ],
                "md": "Newest order in the data."
              },
              {
                "lines": [
                  2,
                  3
                ],
                "md": "The dataset is historical, so \"now\" is fixed at 1998-12-31. More than 2 days behind is an alert."
              }
            ],
            "outputNote": "Run on the same stand-in table, whose newest order is 1998-05-06."
          }
        }
      ]
    },
    {
      "id": "architecture",
      "heading": "Architecture: logs and run log feed metrics",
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
            "title": "Trends to dashboards, action to alerts",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "Pipeline runs emit structured logs and run-log rows; data checks also write to the run log. A metrics and thresholds layer reads both and feeds dashboards and alerts to owners.",
            "nodes": [
              {
                "id": "jobs",
                "label": "pipeline runs"
              },
              {
                "id": "checks",
                "label": "data checks"
              },
              {
                "id": "logs",
                "label": "structured logs",
                "shape": "doc"
              },
              {
                "id": "runlog",
                "label": "run log table",
                "shape": "db"
              },
              {
                "id": "metrics",
                "label": "metrics, thresholds",
                "shape": "diamond",
                "tone": "definition"
              },
              {
                "id": "dash",
                "label": "dashboards",
                "sub": "trends",
                "tone": "result"
              },
              {
                "id": "alert",
                "label": "alerts to owners",
                "sub": "action",
                "tone": "warning"
              }
            ],
            "edges": [
              {
                "from": "jobs",
                "to": "logs"
              },
              {
                "from": "jobs",
                "to": "runlog"
              },
              {
                "from": "checks",
                "to": "runlog"
              },
              {
                "from": "runlog",
                "to": "metrics"
              },
              {
                "from": "logs",
                "to": "metrics"
              },
              {
                "from": "metrics",
                "to": "dash"
              },
              {
                "from": "metrics",
                "to": "alert"
              }
            ],
            "caption": "The printed note's Mermaid diagram, redrawn with the same nodes and edges."
          }
        }
      ]
    },
    {
      "id": "practical",
      "heading": "Practical example: robust anomaly detection",
      "kicker": "6",
      "layout": "wide",
      "covers": [
        "Practical example"
      ],
      "blocks": [
        {
          "type": "example",
          "example": {
            "title": "Flag row-count, duration and SLA anomalies",
            "lang": "python",
            "run": "cpython",
            "code": "import numpy as np\nimport pandas as pd\n\nruns = pd.DataFrame({\n    \"run_date\": pd.date_range(\"2024-05-01\", periods=10),\n    \"status\": [\"success\"] * 9 + [\"success\"],\n    \"rows_loaded\": [10200, 10150, 10310, 9980, 10240, 10190, 10050, 10120, 10260, 1200],\n    \"duration_s\": [40, 42, 39, 44, 41, 43, 40, 95, 42, 12],\n    \"finished_at\": pd.Timestamp(\"2024-05-01 03:05\") + pd.to_timedelta(np.arange(10), unit=\"D\"),\n})\nruns.loc[7, \"finished_at\"] += pd.Timedelta(hours=5)  # one late run\n\ndef robust_z(s, window=5):\n    med = s.shift(1).rolling(window, min_periods=3).median()\n    mad = (s.shift(1) - med).abs().rolling(window, min_periods=3).median().replace(0, np.nan)\n    return (s - med) / (1.4826 * mad)\n\nruns[\"rows_z\"] = robust_z(runs[\"rows_loaded\"]).round(1)\nruns[\"dur_z\"] = robust_z(runs[\"duration_s\"]).round(1)\nsla = runs[\"run_date\"] + pd.Timedelta(hours=7)          # data due by 07:00\nruns[\"sla_miss\"] = runs[\"finished_at\"] > sla\nruns[\"alert\"] = (runs[\"rows_z\"].abs() > 4) | (runs[\"dur_z\"].abs() > 4) | runs[\"sla_miss\"]\n\nprint(runs.loc[runs[\"alert\"], [\"run_date\", \"rows_loaded\", \"duration_s\", \"rows_z\", \"dur_z\", \"sla_miss\"]].to_string(index=False))\nassert runs[\"alert\"].iloc[-1] and runs[\"sla_miss\"].iloc[7]",
            "output": {
              "kind": "text",
              "text": "  run_date  rows_loaded  duration_s  rows_z  dur_z  sla_miss\n2024-05-08        10120          95    -0.4   36.4      True\n2024-05-10         1200          12  -151.6  -20.2     False"
            },
            "walkthrough": [
              {
                "lines": [
                  4,
                  11
                ],
                "md": "10 daily runs, **all status success**. Run 10 loads 1,200 rows; run 8 takes 95 s and finishes 5 hours late."
              },
              {
                "lines": [
                  13,
                  16
                ],
                "md": "Robust z-score: distance from the **median of the previous 5 runs**, scaled by the MAD. `shift(1)` keeps a run out of its own baseline."
              },
              {
                "lines": [
                  18,
                  21
                ],
                "md": "z-scores for rows and duration; SLA miss when a run finishes after 07:00."
              },
              {
                "lines": [
                  22,
                  22
                ],
                "md": "Alert when either |z| > 4 or the SLA is missed."
              },
              {
                "lines": [
                  24,
                  25
                ],
                "md": "Two alerts, though every run **succeeded**: 2024-05-08 (95 s, |z| 36.4, and late) and 2024-05-10 (1,200 rows, z -151.6; its 12 s duration is also flagged)."
              }
            ],
            "outputNote": "The source code is printed without its output; the output shown is from running it unchanged."
          }
        },
        {
          "type": "margin",
          "tone": "definition",
          "md": "Median and MAD are **robust**: one bad run does not distort the baseline it is judged against."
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
              "title": "A job ran successfully but loaded 0 rows. Which monitor catches this?",
              "md": "A **volume** check (row count vs history or a minimum) and a **freshness** check on the target's max timestamp."
            },
            {
              "title": "Why median and MAD instead of mean and standard deviation?",
              "md": "They are **robust to the outliers** you are trying to detect, so one bad run does not distort the baseline."
            },
            {
              "title": "What makes an alert actionable?",
              "md": "It goes to the **owner**, says **what broke and how badly** (job, run id, metric vs expected), links to **logs and a runbook**, and fires **only when action is needed**."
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
            "Monitoring **only job status**, not the data.",
            "**Alerting on everything**, so alerts are ignored.",
            "**Static thresholds** that do not follow growth or seasonality.",
            "**No owner** per pipeline.",
            "**Unstructured logs** that cannot be queried."
          ]
        },
        {
          "type": "bullets",
          "style": "check",
          "items": [
            "One **run-log row per run and step**; keep it queryable.",
            "Track **freshness, volume, duration and quality** for every critical table.",
            "**History-based thresholds** with seasonality (compare to same weekday).",
            "Define **SLAs with consumers** and alert on predicted misses.",
            "**Route alerts by severity**: page for SLA breaches, ticket for warnings."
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
        "What would you monitor in a production ETL pipeline?",
        "How do you detect a silent failure?",
        "How do you avoid alert fatigue?"
      ],
      "blocks": [
        {
          "type": "steps",
          "items": [
            {
              "title": "What would you monitor in a production ETL pipeline?",
              "md": "Run status, duration, retries and SLA adherence; data freshness, row volume, null and duplicate rates, schema changes and source-target reconciliation."
            },
            {
              "title": "How do you detect a silent failure?",
              "md": "**Data-level monitors**: freshness on the target's max timestamp and volume anomalies vs history catch runs that succeed but load nothing or stale data."
            },
            {
              "title": "How do you avoid alert fatigue?",
              "md": "Alert only on **actionable** conditions, use **history-based** thresholds, **deduplicate and group** alerts, set **severities** and review noisy alerts regularly."
            }
          ]
        }
      ]
    }
  ],
  "takeaways": [
    "Monitor pipeline health and data health.",
    "Freshness and volume catch silent failures.",
    "Structured logs plus a run-log table.",
    "History-based, robust thresholds.",
    "SLAs agreed with consumers.",
    "Actionable alerts with owner, context and runbook."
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
      "Content: passed. Silent-failure framing, definition (collect, compare, alert), 2 layers, 4 steps, JSON log line, freshness SQL, volume and freshness examples, architecture (Mermaid fence 4 redrawn, 7 nodes, 7 edges), robust-z practical example, exercises, mistakes, best practices and 3 interview answers match the source. Code fences 0,1,2,3,5 verbatim. PGlite outputs (5 months, May alert true; 239 days behind, checked by hand) and cpython output real (gate 160/160); stand-in mirrors Northwind's last order date 1998-05-06 and is stated; walkthrough and annotation lines checked.",
      "Visual: passed. Static: 2 diagrams, 0 broken refs, 0 long labels, 0 crowded. PDF: 8 pages, 0 missing headings or code lines, 0 out-of-page, 0 overlaps, 0 blank. DOM 390/1280 light/dark: 0 issues. Limitation: no screenshot review (round rule)."
    ]
  }
});
