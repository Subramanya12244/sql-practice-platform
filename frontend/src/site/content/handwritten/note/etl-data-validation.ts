import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/etl/etl-data-validation.md (/notes/etl-data-validation). Converter TD4. */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "note:etl-data-validation",
  "sourceHash": "515f4225b815",
  "title": "Data validation: catch bad data before anyone sees it",
  "summary": "The check types a pipeline runs (schema, completeness, uniqueness, range, referential, freshness, reconciliation), where they run, error versus warn severities, quarantine, and the same checks in SQL, dbt and pandas.",
  "sections": [
    {
      "id": "big-idea",
      "heading": "Green but wrong is worse than red",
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
          "title": "The point of validation",
          "md": "A pipeline that runs **green but loads wrong data** is worse than one that fails. Validation catches bad data **before consumers see it**."
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "One check, three outcomes",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "Each automated check has a severity. A failed error check stops the load. A failed warn check loads the data but raises an alert. Failing rows can optionally be moved to a quarantine table.",
            "nodes": [
              {
                "id": "chk",
                "label": "automated check",
                "sub": "on input or output",
                "shape": "diamond"
              },
              {
                "id": "err",
                "label": "error",
                "sub": "stop the load",
                "tone": "warning"
              },
              {
                "id": "warn",
                "label": "warn",
                "sub": "load, but alert",
                "tone": "highlight"
              },
              {
                "id": "q",
                "label": "quarantine",
                "sub": "failing rows (optional)",
                "shape": "db"
              }
            ],
            "edges": [
              {
                "from": "chk",
                "to": "err",
                "label": "fails, severity error"
              },
              {
                "from": "chk",
                "to": "warn",
                "label": "fails, severity warn"
              },
              {
                "from": "chk",
                "to": "q",
                "label": "failing rows",
                "style": "dashed"
              }
            ],
            "caption": "**Definition:** the set of automated checks a pipeline runs on incoming or produced data, each with a severity."
          }
        },
        {
          "type": "bullets",
          "style": "arrow",
          "items": [
            "**Source systems change** without warning.",
            "**Silent duplicates and nulls** corrupt metrics and erode trust.",
            "Interviewers expect a **concrete list of checks** and a **policy for failures**."
          ]
        }
      ]
    },
    {
      "id": "check-types",
      "heading": "How it works: seven check types, two checkpoints",
      "kicker": "2",
      "layout": "wide",
      "covers": [
        "How it works"
      ],
      "blocks": [
        {
          "type": "comparison",
          "title": "Common check types",
          "rowHeader": "Check",
          "columns": [
            {
              "title": "Example",
              "tone": "definition"
            }
          ],
          "rows": [
            {
              "label": "Schema",
              "cells": [
                "Expected columns and types exist"
              ]
            },
            {
              "label": "Completeness",
              "cells": [
                "Required columns not NULL; row count within expected range"
              ]
            },
            {
              "label": "Uniqueness",
              "cells": [
                "Primary/business key unique"
              ]
            },
            {
              "label": "Validity / range",
              "cells": [
                "`quantity > 0`, discount between 0 and 1"
              ]
            },
            {
              "label": "Referential integrity",
              "cells": [
                "Every `customer_id` exists in customers"
              ]
            },
            {
              "label": "Freshness",
              "cells": [
                "Latest `order_date` within N hours"
              ]
            },
            {
              "label": "Reconciliation",
              "cells": [
                "Source and target counts and sums match"
              ]
            }
          ]
        },
        {
          "type": "diagram",
          "spec": {
            "kind": "flow",
            "title": "Checks run at two points",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "Input checks run on the incoming data before the transform. Output checks run on the produced data before it is published.",
            "nodes": [
              {
                "id": "src",
                "label": "incoming data",
                "shape": "doc"
              },
              {
                "id": "in",
                "label": "input checks",
                "sub": "before transform",
                "tone": "definition",
                "shape": "diamond"
              },
              {
                "id": "t",
                "label": "transform"
              },
              {
                "id": "out",
                "label": "output checks",
                "sub": "before publish",
                "tone": "definition",
                "shape": "diamond"
              },
              {
                "id": "pub",
                "label": "publish",
                "tone": "result",
                "shape": "db"
              }
            ],
            "edges": [
              {
                "from": "src",
                "to": "in"
              },
              {
                "from": "in",
                "to": "t"
              },
              {
                "from": "t",
                "to": "out"
              },
              {
                "from": "out",
                "to": "pub"
              }
            ]
          }
        }
      ]
    },
    {
      "id": "syntax",
      "heading": "Syntax: a check is a query that returns failing rows",
      "kicker": "3",
      "covers": [
        "Syntax and configuration"
      ],
      "blocks": [
        {
          "type": "callout",
          "tone": "definition",
          "title": "Rule of the pattern",
          "md": "Write each check as SQL that **returns the failing rows**. **Zero rows = pass.**"
        },
        {
          "type": "code",
          "lang": "sql",
          "code": "-- uniqueness\nSELECT key, COUNT(*) FROM target GROUP BY key HAVING COUNT(*) > 1;\n-- referential integrity\nSELECT c.* FROM child c LEFT JOIN parent p ON p.id = c.parent_id WHERE p.id IS NULL;",
          "caption": "Two checks as printed (generic table names).",
          "annotations": [
            {
              "line": 2,
              "note": "Uniqueness: any `key` seen **more than once** is a failing row."
            },
            {
              "line": 4,
              "note": "Referential integrity: an **anti-join**. Children with no parent come back with `p.id` NULL.",
              "tone": "definition"
            }
          ]
        },
        {
          "type": "code",
          "lang": "text",
          "code": "models:\n  - name: fct_orders\n    columns:\n      - name: order_id\n        tests: [unique, not_null]\n      - name: customer_id\n        tests:\n          - relationships: {to: ref('dim_customer'), field: customer_id}",
          "caption": "The same checks declared in dbt (YAML), as printed. dbt cannot run here.",
          "annotations": [
            {
              "line": 5,
              "note": "`order_id`: **unique** and **not null**."
            },
            {
              "line": 8,
              "note": "`customer_id` must exist in `dim_customer`: a **relationships** test.",
              "tone": "definition"
            }
          ]
        },
        {
          "type": "margin",
          "tone": "advanced",
          "md": "Same idea in both: a dbt test **compiles to a query** that selects failing rows."
        }
      ]
    },
    {
      "id": "examples",
      "heading": "Examples: a check suite and a reconciliation",
      "kicker": "4",
      "layout": "wide",
      "covers": [
        "Examples"
      ],
      "blocks": [
        {
          "type": "prose",
          "md": "The printed note runs these queries on Northwind. Here they run **verbatim** on a tiny Northwind-shaped sample with planted defects, so every check has something to find."
        },
        {
          "type": "example",
          "example": {
            "title": "One query, one result row per check",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS fact_lines, order_details, orders, customers CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY);\nCREATE TABLE orders (order_id int, customer_id text, employee_id int);\nCREATE TABLE order_details (order_id int, product_id int, quantity int, discount numeric);\nINSERT INTO customers VALUES ('ALFKI'), ('BONAP');\nINSERT INTO orders VALUES (10248, 'ALFKI', 5), (10249, 'BONAP', NULL), (10250, 'ZZZZZ', 3), (10250, 'ZZZZZ', 3);\nINSERT INTO order_details VALUES (10248, 11, 12, 0), (10249, 42, 0, 0.05), (10250, 72, 5, 1.2);",
            "code": "SELECT 'orders.order_id unique' AS check_name,\n       COUNT(*) - COUNT(DISTINCT order_id) AS failures, 'error' AS severity FROM orders\nUNION ALL\nSELECT 'orders.employee_id not null', COUNT(*) FILTER (WHERE employee_id IS NULL), 'warn' FROM orders\nUNION ALL\nSELECT 'order_details.quantity > 0', COUNT(*) FILTER (WHERE quantity <= 0), 'error' FROM order_details\nUNION ALL\nSELECT 'order_details.discount in [0,1]', COUNT(*) FILTER (WHERE discount NOT BETWEEN 0 AND 1), 'error' FROM order_details\nUNION ALL\nSELECT 'orders.customer_id exists', COUNT(*), 'error'\nFROM orders o LEFT JOIN customers c ON c.customer_id = o.customer_id\nWHERE o.customer_id IS NOT NULL AND c.customer_id IS NULL",
            "output": {
              "kind": "table",
              "columns": [
                "check_name",
                "failures",
                "severity"
              ],
              "rows": [
                [
                  "orders.order_id unique",
                  "1",
                  "error"
                ],
                [
                  "orders.employee_id not null",
                  "1",
                  "warn"
                ],
                [
                  "order_details.quantity > 0",
                  "1",
                  "error"
                ],
                [
                  "order_details.discount in [0,1]",
                  "1",
                  "error"
                ],
                [
                  "orders.customer_id exists",
                  "2",
                  "error"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  2
                ],
                "md": "Uniqueness: total rows minus distinct ids. The sample has order 10250 **twice**, so 1 failure."
              },
              {
                "lines": [
                  4,
                  4
                ],
                "md": "`COUNT(*) FILTER (WHERE ...)` counts only failing rows. Order 10249 has no employee: severity **warn**."
              },
              {
                "lines": [
                  6,
                  8
                ],
                "md": "Range checks on `order_details`: quantity 0 and discount 1.2 each fail once."
              },
              {
                "lines": [
                  10,
                  12
                ],
                "md": "Referential check as an anti-join. Customer `ZZZZZ` does not exist; both copies of order 10250 fail, so **2**."
              }
            ]
          }
        },
        {
          "type": "example",
          "example": {
            "title": "Reconciliation: target built from source",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS fact_lines, order_details, orders, customers CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY);\nCREATE TABLE orders (order_id int, customer_id text, employee_id int);\nCREATE TABLE order_details (order_id int, product_id int, quantity int, discount numeric);\nINSERT INTO customers VALUES ('ALFKI'), ('BONAP');\nINSERT INTO orders VALUES (10248, 'ALFKI', 5), (10249, 'BONAP', NULL), (10250, 'ZZZZZ', 3), (10250, 'ZZZZZ', 3);\nINSERT INTO order_details VALUES (10248, 11, 12, 0), (10249, 42, 0, 0.05), (10250, 72, 5, 1.2);",
            "code": "CREATE TEMP TABLE fact_lines AS SELECT * FROM order_details;\n\nSELECT (SELECT COUNT(*) FROM order_details) AS source_rows,\n       (SELECT COUNT(*) FROM fact_lines)    AS target_rows,\n       (SELECT SUM(quantity) FROM order_details) = (SELECT SUM(quantity) FROM fact_lines) AS qty_matches",
            "output": {
              "kind": "table",
              "columns": [
                "source_rows",
                "target_rows",
                "qty_matches"
              ],
              "rows": [
                [
                  "3",
                  "3",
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
                "md": "A stand-in \"target\" copied from the source."
              },
              {
                "lines": [
                  3,
                  5
                ],
                "md": "Compare **row counts** and a **control total** (sum of quantity). A mismatch would fail the run."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "architecture",
      "heading": "Architecture: quarantine rows, stop batches",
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
            "title": "Validation around the transform",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "An incoming batch goes through input checks. Valid rows continue to the transform and failing rows go to a quarantine table. The transformed data goes through output checks: it is published, or the run fails and alerts.",
            "nodes": [
              {
                "id": "in",
                "label": "incoming batch",
                "shape": "doc"
              },
              {
                "id": "pre",
                "label": "input checks",
                "shape": "diamond",
                "tone": "definition"
              },
              {
                "id": "ok",
                "label": "valid rows"
              },
              {
                "id": "q",
                "label": "quarantine table",
                "shape": "db",
                "tone": "warning"
              },
              {
                "id": "trn",
                "label": "transform"
              },
              {
                "id": "post",
                "label": "output checks",
                "shape": "diamond",
                "tone": "definition"
              },
              {
                "id": "pub",
                "label": "publish",
                "tone": "result",
                "shape": "db"
              },
              {
                "id": "stop",
                "label": "fail run and alert",
                "tone": "warning",
                "shape": "pill"
              }
            ],
            "edges": [
              {
                "from": "in",
                "to": "pre"
              },
              {
                "from": "pre",
                "to": "ok"
              },
              {
                "from": "pre",
                "to": "q"
              },
              {
                "from": "ok",
                "to": "trn"
              },
              {
                "from": "trn",
                "to": "post"
              },
              {
                "from": "post",
                "to": "pub"
              },
              {
                "from": "post",
                "to": "stop"
              }
            ],
            "caption": "The printed note's Mermaid diagram, redrawn with the same nodes and edges."
          }
        },
        {
          "type": "compare",
          "left": {
            "title": "Row-level failure",
            "tone": "warning",
            "blocks": [
              {
                "type": "prose",
                "md": "One bad row: send it to **quarantine**, load the rest."
              }
            ]
          },
          "right": {
            "title": "Batch-level failure",
            "tone": "warning",
            "blocks": [
              {
                "type": "prose",
                "md": "Schema change, uniqueness, reconciliation: **stop the run** before publishing."
              }
            ]
          }
        }
      ]
    },
    {
      "id": "practical",
      "heading": "Practical example: a small framework in pandas",
      "kicker": "6",
      "layout": "wide",
      "covers": [
        "Practical example"
      ],
      "blocks": [
        {
          "type": "dataframe",
          "name": "batch",
          "columns": [
            "order_id",
            "customer_id",
            "quantity",
            "discount"
          ],
          "index": [
            0,
            1,
            2,
            3
          ],
          "rows": [
            [
              1,
              "ALFKI",
              5,
              0.1
            ],
            [
              2,
              "BONAP",
              0,
              0.0
            ],
            [
              3,
              null,
              2,
              0.0
            ],
            [
              3,
              "QUICK",
              1,
              1.5
            ]
          ],
          "highlight": {
            "rows": [
              1,
              2,
              3
            ],
            "tone": "warning"
          },
          "caption": "The printed batch. Row 1 fails `quantity > 0`, row 2 fails `customer_id not null`, row 3 fails `discount in [0,1]`. Rows 2 and 3 also share `order_id` 3 (a **warn** rule, so it does not quarantine)."
        },
        {
          "type": "example",
          "example": {
            "title": "Declarative rules, severities, quarantine, run status",
            "lang": "python",
            "run": "cpython",
            "code": "import io\nimport pandas as pd\n\nbatch = pd.read_csv(io.StringIO(\"\"\"order_id,customer_id,quantity,discount\n1,ALFKI,5,0.1\n2,BONAP,0,0.0\n3,,2,0.0\n3,QUICK,1,1.5\n\"\"\"))\ncustomers = {\"ALFKI\", \"BONAP\", \"QUICK\"}\nEXPECTED = {\"order_id\", \"customer_id\", \"quantity\", \"discount\"}\n\ndef validate(df):\n    if set(df.columns) != EXPECTED:\n        raise ValueError(f\"schema drift: {set(df.columns) ^ EXPECTED}\")\n    rules = {  # name: (severity, boolean mask of FAILING rows)\n        \"customer_id not null\": (\"error\", df[\"customer_id\"].isna()),\n        \"customer_id exists\":   (\"error\", df[\"customer_id\"].notna() & ~df[\"customer_id\"].isin(customers)),\n        \"quantity > 0\":         (\"error\", df[\"quantity\"] <= 0),\n        \"discount in [0,1]\":    (\"error\", ~df[\"discount\"].between(0, 1)),\n        \"order_id unique\":      (\"warn\",  df[\"order_id\"].duplicated(keep=False)),\n    }\n    report, bad = [], pd.Series(False, index=df.index)\n    for name, (sev, mask) in rules.items():\n        report.append({\"check\": name, \"severity\": sev, \"failures\": int(mask.sum())})\n        if sev == \"error\":\n            bad |= mask\n    return df[~bad], df[bad], pd.DataFrame(report)\n\ngood, quarantine, report = validate(batch)\nprint(report.to_string(index=False))\nprint(\"loaded:\", good[\"order_id\"].tolist(), \"quarantined:\", quarantine[\"order_id\"].tolist())\nfail_ratio = len(quarantine) / len(batch)\nprint(\"run status:\", \"failed\" if fail_ratio > 0.5 else \"success\")",
            "output": {
              "kind": "text",
              "text": "               check severity  failures\ncustomer_id not null    error         1\n  customer_id exists    error         0\n        quantity > 0    error         1\n   discount in [0,1]    error         1\n     order_id unique     warn         2\nloaded: [1] quarantined: [2, 3, 3]\nrun status: failed"
            },
            "walkthrough": [
              {
                "lines": [
                  13,
                  15
                ],
                "md": "**Schema check first**: any missing or extra column raises before other rules run."
              },
              {
                "lines": [
                  16,
                  22
                ],
                "md": "Each rule: name, severity, and a boolean mask of **failing** rows."
              },
              {
                "lines": [
                  23,
                  27
                ],
                "md": "Report every rule's failure count; only **error** rules mark rows bad."
              },
              {
                "lines": [
                  28,
                  28
                ],
                "md": "Return good rows, quarantined rows and the report."
              },
              {
                "lines": [
                  33,
                  34
                ],
                "md": "Quarantine ratio above 0.5 means a systemic problem: the run **fails**."
              }
            ],
            "outputNote": "The source code is printed without its output; the output shown is from running it unchanged."
          }
        },
        {
          "type": "margin",
          "tone": "warning",
          "md": "3 of 4 rows quarantined (0.75 > 0.5): loading the 1 survivor would publish a **misleadingly small** dataset."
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
              "title": "Which checks should stop the pipeline and which only warn?",
              "md": "**Stop** on schema drift, primary-key duplicates, failed reconciliation or empty batches. **Warn** on soft rules like unusual null rates or slightly late data."
            },
            {
              "title": "Find `order_details` rows whose `product_id` is not in `products`.",
              "md": "`SELECT od.* FROM order_details od LEFT JOIN products p ON p.product_id = od.product_id WHERE p.product_id IS NULL;`"
            },
            {
              "title": "Why add a maximum quarantine ratio?",
              "md": "If most rows fail, the problem is **systemic** (bad file, schema change); loading the few survivors would publish a misleadingly small dataset."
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
            "Validating **only the output**, so bad input wastes compute.",
            "**Dropping invalid rows silently** instead of quarantining them with a reason.",
            "**Hard-coded expected row counts** instead of ranges relative to history.",
            "Checks that **never fail** (always green) because they test the wrong column.",
            "**No freshness check**: stale data passes every other test."
          ]
        },
        {
          "type": "bullets",
          "style": "check",
          "items": [
            "Keep checks **set-based** (one aggregate query per table rather than per row).",
            "**Store check results per run** for trend monitoring.",
            "Quarantine with the **run id and failed rule name**.",
            "Enforce what you can with **database constraints** too.",
            "Review and **tune thresholds** as data evolves."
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
        "What data quality checks do you add to a pipeline?",
        "What is a quarantine (dead-letter) table?",
        "How do you reconcile source and target?"
      ],
      "blocks": [
        {
          "type": "steps",
          "items": [
            {
              "title": "What data quality checks do you add to a pipeline?",
              "md": "Schema, not-null on required columns, key uniqueness, valid ranges and enums, referential integrity, freshness, volume anomalies and source-to-target reconciliation."
            },
            {
              "title": "What is a quarantine (dead-letter) table?",
              "md": "A table where rows failing validation are stored **with the reason and run id**, so good rows can load and bad ones can be inspected and **replayed**."
            },
            {
              "title": "How do you reconcile source and target?",
              "md": "Compare **row counts and control totals** (sums of amounts, counts per day) between source extract and loaded target **for the same window**; mismatches fail the run."
            }
          ]
        }
      ]
    }
  ],
  "takeaways": [
    "Check schema, completeness, uniqueness, validity, referential integrity, freshness.",
    "Error stops the run; warn alerts only.",
    "Quarantine bad rows with reason and run id.",
    "Reconcile counts and sums source vs target.",
    "Validate input and output.",
    "Store results to spot trends."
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
      "Content: passed. All 7 check types, 2 checkpoints, error/warn severities, quarantine, exercises, mistakes, best practices and 3 interview answers match the source. Source code fences 0,1,2,3,5 verbatim; Mermaid (fence 4) redrawn with the same 8 nodes and 7 edges. PGlite suite and reconciliation outputs and the cpython report are real (gate 160/160); planted sample defects are stated in prose; walkthrough line ranges checked against the code.",
      "Visual: passed. Static: 4 diagrams, 0 broken refs, 0 long labels, 0 crowded. PDF: 10 pages, 0 missing headings or code lines, 0 out-of-page, 0 overlaps, 0 blank. DOM 390/1280 light/dark: 0 issues. Limitation: no screenshot review (round rule)."
    ]
  }
});
