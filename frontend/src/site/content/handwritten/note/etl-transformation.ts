import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/etl/etl-transformation.md (/notes/etl-transformation). Converter TD4. */
export default defineHandwrittenNote({
  "version": 1,
  "sourceId": "note:etl-transformation",
  "sourceHash": "27fda1b9856c",
  "title": "Data transformation: from raw rows to trusted tables",
  "summary": "The transformation step between extract and load: cast, cleanse, standardise, deduplicate, enrich, derive and aggregate, in SQL and pandas, with rejected rows routed aside and the fan-out trap explained.",
  "sections": [
    {
      "id": "big-idea",
      "heading": "Raw data is never ready to use",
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
          "md": "Transformation is the set of operations applied **between extraction and loading**: type casting, cleansing, standardising, deduplicating, joining (enrichment), deriving columns and aggregating."
        },
        {
          "type": "prose",
          "md": "It turns **inconsistent source records** into **trustworthy, analysis-ready tables**."
        },
        {
          "type": "bullets",
          "style": "arrow",
          "items": [
            "**Business rules** live here: what counts as revenue, what is an active customer.",
            "Bugs here produce **wrong numbers that look right**.",
            "Interviewers test it with **deduplication**, **null handling** and **window functions**."
          ]
        }
      ]
    },
    {
      "id": "order",
      "heading": "How it works: a typical order of operations",
      "kicker": "2",
      "layout": "two-col",
      "covers": [
        "How it works"
      ],
      "blocks": [
        {
          "type": "steps",
          "items": [
            {
              "title": "Cast types",
              "md": "Strings to dates and numbers."
            },
            {
              "title": "Cleanse",
              "md": "Trim, fix case, replace sentinel values with NULL."
            },
            {
              "title": "Standardise",
              "md": "Country codes, units, time zones."
            },
            {
              "title": "Deduplicate",
              "md": "Keep the **latest record per key**."
            },
            {
              "title": "Enrich",
              "md": "Join reference data, lookups."
            },
            {
              "title": "Derive",
              "md": "Computed columns like revenue."
            },
            {
              "title": "Aggregate",
              "md": "Daily totals, per-customer metrics."
            }
          ]
        },
        {
          "type": "callout",
          "tone": "definition",
          "title": "Deterministic",
          "md": "Transforms should be **deterministic**: the same input always gives the same output. No `now()`, no random tie-breaks."
        }
      ]
    },
    {
      "id": "syntax",
      "heading": "Syntax: dedup in SQL, cleanse in pandas",
      "kicker": "3",
      "layout": "two-col",
      "covers": [
        "Syntax and configuration"
      ],
      "blocks": [
        {
          "type": "code",
          "lang": "sql",
          "code": "-- deduplicate: keep latest version of each key\nSELECT *\nFROM (\n  SELECT t.*, ROW_NUMBER() OVER (PARTITION BY business_key ORDER BY updated_at DESC) AS rn\n  FROM staging_table t\n) x\nWHERE rn = 1;",
          "caption": "Syntax pattern from the note; `staging_table` and `business_key` are placeholders.",
          "annotations": [
            {
              "line": 4,
              "note": "Number each key's versions, **newest first**: the latest gets `rn = 1`.",
              "tone": "definition"
            },
            {
              "line": 7,
              "note": "Keep only the latest version of each key.",
              "tone": "result"
            }
          ]
        },
        {
          "type": "code",
          "lang": "python",
          "code": "df[\"col\"] = df[\"col\"].str.strip().str.upper()\ndf[\"amount\"] = pd.to_numeric(df[\"amount\"], errors=\"coerce\")\ndf = df.drop_duplicates(subset=[\"key\"], keep=\"last\")",
          "caption": "Syntax pattern from the note; `df`, `col`, `amount` and `key` are placeholders.",
          "annotations": [
            {
              "line": 1,
              "note": "**Cleanse**: trim spaces, then upper-case."
            },
            {
              "line": 2,
              "note": "**Cast**: unparseable values become `NaN`, not an error."
            },
            {
              "line": 3,
              "note": "**Dedup**: keep the last row per key, in the frame's current order.",
              "tone": "warning"
            }
          ]
        }
      ]
    },
    {
      "id": "examples",
      "heading": "Examples: one SQL transform, one dedup",
      "kicker": "4",
      "layout": "wide",
      "covers": [
        "Examples"
      ],
      "blocks": [
        {
          "type": "example",
          "example": {
            "title": "Derive revenue, standardise country, bucket freight",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS order_details, orders, customers CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, country text);\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, employee_id int, order_date date, freight real);\nCREATE TABLE order_details (order_id int, product_id int, unit_price real, quantity smallint, discount real);\nINSERT INTO customers VALUES\n  ('VINET', 'France'), ('TOMSP', 'Germany'), ('HANAR', ' brazil '), ('VICTE', 'France'),\n  ('SUPRD', 'Belgium'), ('CHOPS', 'Switzerland'), ('RICSU', 'switzerland');\nINSERT INTO orders VALUES\n  (10248, 'VINET', 5, '1996-07-04', 32.38), (10249, 'TOMSP', 6, '1996-07-05', 11.61),\n  (10250, 'HANAR', 4, '1996-07-08', 65.83), (10251, 'VICTE', 3, '1996-07-08', 41.34),\n  (10252, 'SUPRD', 4, '1996-07-09', 51.30), (10253, 'HANAR', NULL, '1996-07-10', 58.17),\n  (10254, 'CHOPS', 5, '1996-07-11', 22.98), (10255, 'RICSU', 9, '1996-07-12', 148.33);\nINSERT INTO order_details VALUES\n  (10248, 11, 14.0, 12, 0), (10248, 42, 9.8, 10, 0), (10248, 72, 34.8, 5, 0),\n  (10249, 14, 18.6, 9, 0), (10249, 51, 42.4, 40, 0),\n  (10250, 41, 7.7, 10, 0), (10250, 51, 42.4, 35, 0.15), (10250, 65, 16.8, 15, 0.15),\n  (10251, 22, 16.8, 6, 0.05), (10251, 57, 15.6, 15, 0.05), (10251, 65, 16.8, 20, 0),\n  (10252, 20, 64.8, 40, 0.05), (10252, 33, 2.0, 25, 0.05), (10252, 60, 27.2, 40, 0),\n  (10253, 31, 10.0, 20, 0), (10253, 39, 14.4, 42, 0), (10253, 49, 16.0, 40, 0),\n  (10254, 24, 3.6, 15, 0.15), (10254, 55, 19.2, 21, 0.15), (10254, 74, 8.0, 21, 0),\n  (10255, 2, 15.2, 20, 0), (10255, 16, 13.9, 35, 0), (10255, 36, 15.2, 25, 0), (10255, 59, 44.0, 30, 0);",
            "code": "SELECT o.order_id,\n       UPPER(TRIM(c.country))                                   AS country,\n       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue,\n       CASE WHEN o.freight >= 100 THEN 'heavy' ELSE 'standard' END AS freight_band,\n       COALESCE(o.employee_id, -1)                              AS employee_key\nFROM orders o\nJOIN customers c      ON c.customer_id = o.customer_id\nJOIN order_details od ON od.order_id   = o.order_id\nGROUP BY o.order_id, c.country, o.freight, o.employee_id\nORDER BY revenue DESC\nLIMIT 5",
            "output": {
              "kind": "table",
              "columns": [
                "order_id",
                "country",
                "revenue",
                "freight_band",
                "employee_key"
              ],
              "rows": [
                [
                  "10252",
                  "BELGIUM",
                  "3597.90",
                  "standard",
                  "4"
                ],
                [
                  "10255",
                  "SWITZERLAND",
                  "2490.50",
                  "heavy",
                  "9"
                ],
                [
                  "10249",
                  "GERMANY",
                  "1863.40",
                  "standard",
                  "6"
                ],
                [
                  "10250",
                  "BRAZIL",
                  "1552.60",
                  "standard",
                  "4"
                ],
                [
                  "10253",
                  "BRAZIL",
                  "1444.80",
                  "standard",
                  "-1"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  2,
                  2
                ],
                "md": "**Standardise**: `' brazil '` becomes `BRAZIL` and `'switzerland'` becomes `SWITZERLAND`."
              },
              {
                "lines": [
                  3,
                  3
                ],
                "md": "**Derive** revenue from the order lines, after discount; `::numeric` lets `ROUND(…, 2)` work on a `real` or `double precision` sum."
              },
              {
                "lines": [
                  4,
                  4
                ],
                "md": "**Bucket**: freight of 100 or more is `heavy`."
              },
              {
                "lines": [
                  5,
                  5
                ],
                "md": "**Replace NULL** with a sentinel key `-1` (an \"unknown\" member), so joins to an employee dimension never drop the row."
              },
              {
                "lines": [
                  6,
                  8
                ],
                "md": "**Enrich** each order with its customer and its lines."
              },
              {
                "lines": [
                  9,
                  11
                ],
                "md": "One row per order; top 5 by revenue."
              }
            ],
            "outputNote": "The printed note runs this on Northwind. Here the tables are an 8-order Northwind stand-in (orders 10248 to 10255 with their real lines), with **dirt added on purpose**: HANAR's country is stored as `' brazil '`, RICSU's as `'switzerland'`, and order 10253 has no `employee_id`."
          }
        },
        {
          "type": "example",
          "example": {
            "title": "Keep only each customer's latest order",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS order_details, orders, customers CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, country text);\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, employee_id int, order_date date, freight real);\nCREATE TABLE order_details (order_id int, product_id int, unit_price real, quantity smallint, discount real);\nINSERT INTO customers VALUES\n  ('VINET', 'France'), ('TOMSP', 'Germany'), ('HANAR', ' brazil '), ('VICTE', 'France'),\n  ('SUPRD', 'Belgium'), ('CHOPS', 'Switzerland'), ('RICSU', 'switzerland');\nINSERT INTO orders VALUES\n  (10248, 'VINET', 5, '1996-07-04', 32.38), (10249, 'TOMSP', 6, '1996-07-05', 11.61),\n  (10250, 'HANAR', 4, '1996-07-08', 65.83), (10251, 'VICTE', 3, '1996-07-08', 41.34),\n  (10252, 'SUPRD', 4, '1996-07-09', 51.30), (10253, 'HANAR', NULL, '1996-07-10', 58.17),\n  (10254, 'CHOPS', 5, '1996-07-11', 22.98), (10255, 'RICSU', 9, '1996-07-12', 148.33);\nINSERT INTO order_details VALUES\n  (10248, 11, 14.0, 12, 0), (10248, 42, 9.8, 10, 0), (10248, 72, 34.8, 5, 0),\n  (10249, 14, 18.6, 9, 0), (10249, 51, 42.4, 40, 0),\n  (10250, 41, 7.7, 10, 0), (10250, 51, 42.4, 35, 0.15), (10250, 65, 16.8, 15, 0.15),\n  (10251, 22, 16.8, 6, 0.05), (10251, 57, 15.6, 15, 0.05), (10251, 65, 16.8, 20, 0),\n  (10252, 20, 64.8, 40, 0.05), (10252, 33, 2.0, 25, 0.05), (10252, 60, 27.2, 40, 0),\n  (10253, 31, 10.0, 20, 0), (10253, 39, 14.4, 42, 0), (10253, 49, 16.0, 40, 0),\n  (10254, 24, 3.6, 15, 0.15), (10254, 55, 19.2, 21, 0.15), (10254, 74, 8.0, 21, 0),\n  (10255, 2, 15.2, 20, 0), (10255, 16, 13.9, 35, 0), (10255, 36, 15.2, 25, 0), (10255, 59, 44.0, 30, 0);",
            "code": "SELECT customer_id, order_id, order_date\nFROM (\n  SELECT customer_id, order_id, order_date,\n         ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY order_date DESC, order_id DESC) AS rn\n  FROM orders\n) x\nWHERE rn = 1\nORDER BY customer_id\nLIMIT 5",
            "output": {
              "kind": "table",
              "columns": [
                "customer_id",
                "order_id",
                "order_date"
              ],
              "rows": [
                [
                  "CHOPS",
                  "10254",
                  "1996-07-11"
                ],
                [
                  "HANAR",
                  "10253",
                  "1996-07-10"
                ],
                [
                  "RICSU",
                  "10255",
                  "1996-07-12"
                ],
                [
                  "SUPRD",
                  "10252",
                  "1996-07-09"
                ],
                [
                  "TOMSP",
                  "10249",
                  "1996-07-05"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  4,
                  4
                ],
                "md": "Newest order per customer gets `rn = 1`; `order_id DESC` **breaks ties** so the winner is deterministic."
              },
              {
                "lines": [
                  7,
                  7
                ],
                "md": "Keep the winners only: HANAR's 10250 is dropped, its later 10253 is kept."
              },
              {
                "lines": [
                  8,
                  9
                ],
                "md": "First 5 customers alphabetically."
              }
            ],
            "outputNote": "Same 8-order stand-in as above. HANAR is the only customer with two orders in it."
          }
        }
      ]
    },
    {
      "id": "architecture",
      "heading": "Architecture: bad rows go aside, the batch goes on",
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
            "title": "Transform pipeline with a rejected-rows exit",
            "provenance": "conceptual",
            "direction": "right",
            "desc": "Staging rows are cast and cleansed. Rows that fail go to a rejected-rows table. The rest are deduplicated, enriched with lookups, derived and aggregated into a load-ready table.",
            "nodes": [
              {
                "id": "stg",
                "label": "staging rows",
                "shape": "db"
              },
              {
                "id": "cast",
                "label": "cast and cleanse"
              },
              {
                "id": "dedup",
                "label": "deduplicate"
              },
              {
                "id": "enrich",
                "label": "enrich with lookups"
              },
              {
                "id": "derive",
                "label": "derive and aggregate"
              },
              {
                "id": "out",
                "label": "load-ready table",
                "shape": "db",
                "tone": "result"
              },
              {
                "id": "rej",
                "label": "rejected rows",
                "sub": "logged with a reason",
                "shape": "db",
                "tone": "warning"
              }
            ],
            "edges": [
              {
                "from": "stg",
                "to": "cast"
              },
              {
                "from": "cast",
                "to": "dedup"
              },
              {
                "from": "dedup",
                "to": "enrich"
              },
              {
                "from": "enrich",
                "to": "derive"
              },
              {
                "from": "derive",
                "to": "out"
              },
              {
                "from": "cast",
                "to": "rej",
                "label": "cannot cast",
                "tone": "warning"
              }
            ],
            "caption": "The printed note's Mermaid diagram, redrawn. Rows that cannot be cast or cleansed are routed to a **rejected table** instead of **stopping the whole batch**."
          }
        }
      ]
    },
    {
      "id": "practical",
      "heading": "Practical example: the whole chain in pandas",
      "kicker": "6",
      "layout": "wide",
      "covers": [
        "Practical example"
      ],
      "blocks": [
        {
          "type": "example",
          "example": {
            "title": "Cast, cleanse, deduplicate, enrich and aggregate",
            "lang": "python",
            "run": "cpython",
            "code": "import io\nimport pandas as pd\n\nraw = io.StringIO(\"\"\"order_id,customer,country,amount,updated_at\n1, alfki ,germany,100.50,2024-01-01\n1,ALFKI,Germany,110.00,2024-01-03\n2,bonap,FR,20,2024-01-02\n3,quick,Germany,n/a,2024-01-02\n4,bonap,france,35.5,2024-01-04\n\"\"\")\ncountries = pd.DataFrame({\"raw\": [\"GERMANY\", \"FR\", \"FRANCE\"], \"iso\": [\"DE\", \"FR\", \"FR\"]})\n\ndf = pd.read_csv(raw, parse_dates=[\"updated_at\"])\ndf[\"customer\"] = df[\"customer\"].str.strip().str.upper()\ndf[\"country\"] = df[\"country\"].str.strip().str.upper()\ndf[\"amount\"] = pd.to_numeric(df[\"amount\"], errors=\"coerce\")\n\nrejected = df[df[\"amount\"].isna()]\ndf = df[df[\"amount\"].notna()]\n\ndf = df.sort_values(\"updated_at\").drop_duplicates(\"order_id\", keep=\"last\")\ndf = df.merge(countries, left_on=\"country\", right_on=\"raw\", how=\"left\").drop(columns=[\"raw\", \"country\"])\n\nsummary = df.groupby([\"customer\", \"iso\"], as_index=False)[\"amount\"].sum()\nprint(summary.to_string(index=False))\nprint(\"rejected:\", rejected[\"order_id\"].tolist())\nassert summary[\"amount\"].sum() == 110.0 + 20 + 35.5",
            "output": {
              "kind": "text",
              "text": "customer iso  amount\n   ALFKI  DE   110.0\n   BONAP  FR    55.5\nrejected: [3]"
            },
            "walkthrough": [
              {
                "lines": [
                  4,
                  10
                ],
                "md": "Five raw rows: order 1 arrives **twice**, names and countries are messy, order 3 has amount `n/a`."
              },
              {
                "lines": [
                  11,
                  11
                ],
                "md": "Lookup table mapping raw country spellings to ISO codes."
              },
              {
                "lines": [
                  13,
                  16
                ],
                "md": "**Cast and cleanse**: parse dates, trim and upper-case text, coerce `amount` to numbers."
              },
              {
                "lines": [
                  18,
                  19
                ],
                "md": "**Reject** rows without an amount instead of turning them into 0."
              },
              {
                "lines": [
                  21,
                  21
                ],
                "md": "**Dedup**: sort by `updated_at` first, so `keep=\"last\"` really keeps the newest version."
              },
              {
                "lines": [
                  22,
                  22
                ],
                "md": "**Enrich** with a **left** join, then drop the helper columns."
              },
              {
                "lines": [
                  24,
                  27
                ],
                "md": "**Aggregate** per customer and country; the assert proves the old 100.50 version was dropped."
              }
            ],
            "outputNote": "The source code is printed without its output; the output shown is from running it unchanged."
          }
        },
        {
          "type": "transform",
          "inputs": [
            {
              "type": "dataframe",
              "name": "after read_csv",
              "columns": [
                "order_id",
                "customer",
                "country",
                "amount",
                "updated_at"
              ],
              "rows": [
                [
                  1,
                  " alfki ",
                  "germany",
                  100.5,
                  "2024-01-01"
                ],
                [
                  1,
                  "ALFKI",
                  "Germany",
                  110.0,
                  "2024-01-03"
                ],
                [
                  2,
                  "bonap",
                  "FR",
                  20.0,
                  "2024-01-02"
                ],
                [
                  3,
                  "quick",
                  "Germany",
                  "NaN",
                  "2024-01-02"
                ],
                [
                  4,
                  "bonap",
                  "france",
                  35.5,
                  "2024-01-04"
                ]
              ]
            }
          ],
          "op": "strip + upper, reject NaN amount, sort by updated_at, drop_duplicates(keep=\"last\"), merge countries",
          "opLang": "text",
          "output": {
            "type": "dataframe",
            "name": "df before groupby",
            "columns": [
              "order_id",
              "customer",
              "amount",
              "updated_at",
              "iso"
            ],
            "rows": [
              [
                2,
                "BONAP",
                20.0,
                "2024-01-02",
                "FR"
              ],
              [
                1,
                "ALFKI",
                110.0,
                "2024-01-03",
                "DE"
              ],
              [
                4,
                "BONAP",
                35.5,
                "2024-01-04",
                "FR"
              ]
            ]
          },
          "caption": "Frames captured by printing `df` at both points while running the code above (the prints are not part of the printed code). `read_csv` already reads `n/a` as **NaN**, one of pandas' default missing-value markers; `to_numeric(errors=\"coerce\")` is the safety net for other junk strings. Order 3 lands in `rejected`; order 1 keeps only its 2024-01-03 version."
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
              "title": "Why sort by updated_at before drop_duplicates(keep=\"last\")?",
              "md": "`keep=\"last\"` keeps the last row **in the current order**. Without sorting, \"last\" is arbitrary file order, not the newest version."
            },
            {
              "title": "A lookup join to countries is how=\"inner\". What risk does that create?",
              "md": "Rows with **unmapped countries silently disappear**. Use a left join and flag or reject unmapped rows."
            },
            {
              "title": "Write the SQL to find order_ids that appear more than once in a staging table.",
              "md": "`SELECT order_id, COUNT(*) FROM stg GROUP BY order_id HAVING COUNT(*) > 1;`"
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
            "**Inner joins to lookups** that drop unmatched rows silently.",
            "Deduplicating **without a deterministic order** (ties give random winners).",
            "Converting bad values to **0** instead of NULL or rejecting them.",
            "**Joining before aggregating** and multiplying rows (fan-out).",
            "Non-deterministic logic like **`now()`** inside transforms."
          ]
        },
        {
          "type": "bullets",
          "style": "check",
          "items": [
            "Push **filters and projections** as early as possible.",
            "Prefer **set-based SQL** or **vectorised pandas** over Python loops.",
            "**Aggregate child tables** before joining to parents.",
            "Keep transforms **pure and testable**; separate I/O from logic.",
            "**Log rejected rows** with a reason."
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
        "How do you deduplicate records keeping the latest version?",
        "What is fan-out and how do you avoid it?",
        "Should bad values be fixed, nulled or rejected?"
      ],
      "blocks": [
        {
          "type": "steps",
          "items": [
            {
              "title": "How do you deduplicate records keeping the latest version?",
              "md": "`ROW_NUMBER() OVER (PARTITION BY key ORDER BY updated_at DESC)` and keep `rn = 1`; in pandas sort by timestamp and `drop_duplicates(key, keep=\"last\")`."
            },
            {
              "title": "What is fan-out and how do you avoid it?",
              "md": "Joining a parent to a child **multiplies parent rows**, so parent-level sums inflate. **Aggregate the child first** or sum only child-level columns. The example below shows it."
            },
            {
              "title": "Should bad values be fixed, nulled or rejected?",
              "md": "Depends on the rule: **fix** known formatting issues, **NULL** genuinely unknown values, and **reject** rows that violate critical rules, logging them for review."
            }
          ]
        },
        {
          "type": "example",
          "example": {
            "title": "Fan-out: freight summed before and after the join",
            "lang": "sql",
            "run": "pglite",
            "setup": "DROP TABLE IF EXISTS order_details, orders, customers CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, country text);\nCREATE TABLE orders (order_id int PRIMARY KEY, customer_id text, employee_id int, order_date date, freight real);\nCREATE TABLE order_details (order_id int, product_id int, unit_price real, quantity smallint, discount real);\nINSERT INTO customers VALUES\n  ('VINET', 'France'), ('TOMSP', 'Germany'), ('HANAR', ' brazil '), ('VICTE', 'France'),\n  ('SUPRD', 'Belgium'), ('CHOPS', 'Switzerland'), ('RICSU', 'switzerland');\nINSERT INTO orders VALUES\n  (10248, 'VINET', 5, '1996-07-04', 32.38), (10249, 'TOMSP', 6, '1996-07-05', 11.61),\n  (10250, 'HANAR', 4, '1996-07-08', 65.83), (10251, 'VICTE', 3, '1996-07-08', 41.34),\n  (10252, 'SUPRD', 4, '1996-07-09', 51.30), (10253, 'HANAR', NULL, '1996-07-10', 58.17),\n  (10254, 'CHOPS', 5, '1996-07-11', 22.98), (10255, 'RICSU', 9, '1996-07-12', 148.33);\nINSERT INTO order_details VALUES\n  (10248, 11, 14.0, 12, 0), (10248, 42, 9.8, 10, 0), (10248, 72, 34.8, 5, 0),\n  (10249, 14, 18.6, 9, 0), (10249, 51, 42.4, 40, 0),\n  (10250, 41, 7.7, 10, 0), (10250, 51, 42.4, 35, 0.15), (10250, 65, 16.8, 15, 0.15),\n  (10251, 22, 16.8, 6, 0.05), (10251, 57, 15.6, 15, 0.05), (10251, 65, 16.8, 20, 0),\n  (10252, 20, 64.8, 40, 0.05), (10252, 33, 2.0, 25, 0.05), (10252, 60, 27.2, 40, 0),\n  (10253, 31, 10.0, 20, 0), (10253, 39, 14.4, 42, 0), (10253, 49, 16.0, 40, 0),\n  (10254, 24, 3.6, 15, 0.15), (10254, 55, 19.2, 21, 0.15), (10254, 74, 8.0, 21, 0),\n  (10255, 2, 15.2, 20, 0), (10255, 16, 13.9, 35, 0), (10255, 36, 15.2, 25, 0), (10255, 59, 44.0, 30, 0);",
            "code": "SELECT 'orders only' AS source,\n       ROUND(SUM(o.freight)::numeric, 2) AS total_freight\nFROM orders o\nUNION ALL\nSELECT 'joined to order_details',\n       ROUND(SUM(o.freight)::numeric, 2)\nFROM orders o\nJOIN order_details od ON od.order_id = o.order_id",
            "output": {
              "kind": "table",
              "columns": [
                "source",
                "total_freight"
              ],
              "rows": [
                [
                  "orders only",
                  "431.94"
                ],
                [
                  "joined to order_details",
                  "1432.54"
                ]
              ]
            },
            "walkthrough": [
              {
                "lines": [
                  1,
                  3
                ],
                "md": "Freight is a **parent-level** column: one value per order."
              },
              {
                "lines": [
                  5,
                  8
                ],
                "md": "After joining to the lines, each order's freight repeats **once per line**, so the sum is inflated."
              }
            ],
            "outputNote": "New example, not in the printed note, run on the same 8-order stand-in (24 order lines)."
          }
        }
      ]
    }
  ],
  "takeaways": [
    "Order: cast, cleanse, standardise, dedup, enrich, derive, aggregate.",
    "Dedup with `ROW_NUMBER()` and a deterministic order.",
    "Use left joins to lookups and flag misses.",
    "Route bad rows to a rejected table.",
    "Aggregate before joining to avoid fan-out.",
    "Keep transforms deterministic."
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
      "Content: passed. Definition, why-it-matters, the 7-step order, determinism, dedup SQL and pandas syntax, the revenue/standardise/bucket example, latest-order dedup, architecture (Mermaid fence 4 redrawn, 7 nodes, 6 edges), pandas practical example, exercises, mistakes, best practices and 3 interview answers match the source. Code fences 0,1,2,3,5 verbatim. Converter QA points checked: the 8-order stand-in uses real Northwind lines (revenues 3597.90, 2490.50, 1863.40, 1552.60, 1444.80 match Northwind), the planted dirt (' brazil ', 'switzerland', NULL employee on 10253) is stated in the outputNote, setup drops with CASCADE; the n/a-is-already-NaN source quirk is explained in the transform caption; the new fan-out example (431.94 vs 1432.54, checked by hand) is labelled new. All PGlite and cpython outputs real (gate 160/160); captured frames labelled; walkthrough lines checked.",
      "Visual: passed. Static: 4 diagrams, 0 broken refs, 0 long labels, 0 crowded. PDF: 11 pages, 0 missing headings or code lines, 0 out-of-page, 0 overlaps, 0 blank. DOM 390/1280 light/dark: 0 issues. Limitation: no screenshot review (round rule)."
    ]
  }
});
