import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a170.md. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a170",
  sourceHash: "c70f53a1308a",
  title: "Day 170: Python and pandas interview practice",
  summary: "The pandas interview routine: clean in order with row counts, aggregate and rank within groups, merge with checks and anti-joins, plain Python warm-ups, and reading code for the classic traps.",
  author: "TC11",
  status: "published",
  review: {
    content: "passed",
    visual: "passed",
    reviewer: "HX2",
    notes: [
      "lead: fixed SQL-to-pandas row 4 (RANK = method=\"min\", DENSE_RANK = method=\"dense\") per HTC11 [minor].",
      "HX2 re-check: row 4 label and cell equal HTC11's right text. Re-ran pandas: rank(method=\"min\", ascending=False) gives 1, 2, 2, 4 and method=\"dense\" gives 1, 2, 2, 3 on 300, 120, 120, 90, so the RANK / DENSE_RANK pairing is correct. Gate day:a170 passed; static/PDF dl-fix-2 clean; DOM dl-fix-2 bad:[] for a170.",
      "Content: Checks: sourceHash matches the printed source; printed day read side by side with the note in full. Every printed `python run` block re-run with ./.venv-daily/bin/python -I (Python 3.14, pandas 2.3.3, NumPy 2.5.5, SciPy 1.18.1, statsmodels): outputs identical, and every printed output appears verbatim in the note. Every annotation and walkthrough line reference checked against its code line: all correct. Gate `handwrittenNotes.test.ts -t \"day:...\"` passed (68/68 for the batch). 1 new example re-run: identical ([0, 0, 0] SettingWithCopyWarning / [0, 1, 1] / True False / False True 3). Every heading covered; the duplicates-order contradiction between Understand and Common mistakes is reconciled correctly (S2 callout, S14 fix \"normalise, then deduplicate (again)\"). The first_unique trace and the 8 -> 11 rows validate example match the code.",
      "[minor] S3 groupby-ranks / B1 comparison \"SQL to pandas\", row 4 | label \"`RANK` (dense)\", cell \"`groupby(...)[\\\"col\\\"].rank(method=\\\"dense\\\", ascending=False)`\" | label \"`RANK` / `DENSE_RANK`\", cell \"`rank(method=\\\"min\\\", ascending=False)` matches `RANK` (1, 2, 2, 4); `method=\\\"dense\\\"` matches `DENSE_RANK` (1, 2, 2, 3). The lesson pairs `RANK` with `dense`.\" The note copies a printed error: verified with PGlite (rank 1,2,2,4; dense_rank 1,2,2,3 on 300,120,120,90) and pandas 2.3.3 (method=\"min\" 1,2,2,4; method=\"dense\" 1,2,2,3). Lead: add to SOURCE_ISSUES (Round DL).",
      "Visual passed. Static check: 0 broken ids, 0 label lines over 24 chars, 0 crowded diagrams. PDF check: 18 pages, every heading and every code first/last line present, no out-of-page text, overlaps or blank pages. DOM scan (lead, qa/tn/daily-common-11-visual-{desktop,mobile}.json, light and dark): status 200, no overflow, switcher present, no empty or clipped SVG, no overlaps, one h1 and no heading skips, no contrast findings, no console errors."
    ]
  },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "Solve the standard pandas interview tasks in order: clean, aggregate, rank within groups, merge and check.",
            "Say what each step does to the number of rows, and verify it before moving on.",
            "Write the Python warm-ups (counting, first unique, grouping) with dictionaries and `collections`.",
            "Read unfamiliar code, predict its output, name the bug in the classic traps."
          ]
        }
      ],
      covers: [
        "Objectives"
      ]
    },
    {
      id: "interview-shape",
      heading: "What the interview looks like",
      kicker: "2",
      layout: "two-col",
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "An analyst Python interview: a small DataFrame, four kinds of task",
            desc: "The interview is usually a notebook or shared editor with a small DataFrame and three or four tasks: cleaning (duplicates, text case and whitespace, numbers as text, missing values), groupby (totals, ranks, top N, shares), merge (joining and noticing what went wrong) and reading code (what it prints, where the bug is). Sometimes a fifth, plain Python question: counting words or the first value that does not repeat.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "nb",
                label: "notebook, small table",
                shape: "doc"
              },
              {
                id: "clean",
                label: "cleaning",
                sub: "duplicates, text, types",
                tone: "definition"
              },
              {
                id: "grp",
                label: "groupby",
                sub: "totals, ranks, top N",
                tone: "definition"
              },
              {
                id: "mrg",
                label: "merge",
                sub: "join, spot what broke",
                tone: "definition"
              },
              {
                id: "read",
                label: "reading code",
                sub: "output? bug?",
                tone: "definition"
              },
              {
                id: "py",
                label: "plain Python",
                sub: "word count, first unique",
                tone: "advanced"
              }
            ],
            edges: [
              {
                from: "nb",
                to: "clean"
              },
              {
                from: "nb",
                to: "grp"
              },
              {
                from: "nb",
                to: "mrg"
              },
              {
                from: "nb",
                to: "read"
              },
              {
                from: "nb",
                to: "py",
                label: "sometimes",
                style: "dashed"
              }
            ]
          }
        },
        {
          type: "steps",
          items: [
            {
              title: "Restate",
              md: "the task, and the grain of the output."
            },
            {
              title: "Small pieces",
              md: "write one step at a time."
            },
            {
              title: "Print",
              md: "shape and first rows after each piece."
            },
            {
              title: "Edge case",
              md: "test one."
            },
            {
              title: "Explain",
              md: "the routine from the SQL day, unchanged."
            }
          ]
        }
      ],
      covers: [
        "Understand",
        "What a Python and pandas interview looks like"
      ]
    },
    {
      id: "cleaning-order",
      heading: "Cleaning in a sensible order",
      kicker: "3",
      layout: "two-col",
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Cleaning order, with a row count after every step",
            desc: "Remove exact duplicates first, then normalise text with strip and lower, convert numbers with to_numeric and errors coerce (count the resulting NaN), parse dates with an explicit format, and finally decide about missing values: drop, fill with a stated value, or keep and report. Print the row count after each step.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "dup",
                label: "1. exact duplicates",
                sub: "they inflate counts"
              },
              {
                id: "txt",
                label: "2. text",
                sub: "strip(), lower()"
              },
              {
                id: "num",
                label: "3. types",
                sub: "to_numeric(coerce)"
              },
              {
                id: "dt",
                label: "4. dates",
                sub: "explicit format="
              },
              {
                id: "na",
                label: "5. missing values",
                sub: "drop / fill / report",
                tone: "result"
              }
            ],
            edges: [
              {
                from: "dup",
                to: "txt",
                label: "len(df)"
              },
              {
                from: "txt",
                to: "num",
                label: "len(df)"
              },
              {
                from: "num",
                to: "dt",
                label: "count NaN"
              },
              {
                from: "dt",
                to: "na",
                label: "len(df)"
              }
            ],
            caption: "`pd.to_numeric(col, errors=\"coerce\")`: `\"n/a\"` and `\"\"` become `NaN`, counted not hidden. `format=\"%Y-%m-%d\"`: day and month never guessed."
          }
        },
        {
          type: "callout",
          tone: "warning",
          title: "Duplicates hidden by messy text",
          md: "`\" ana \"` and `\"Ana\"` are one customer, but a duplicate check before normalising misses them. Drop exact duplicates first, then **check again after normalising text**, and say which counts you report."
        }
      ],
      covers: [
        "Cleaning in a sensible order"
      ]
    },
    {
      id: "groupby-ranks",
      heading: "Groupby, ranks and top N",
      kicker: "4",
      layout: "wide",
      blocks: [
        {
          type: "compare",
          left: {
            title: "Aggregation: one row per group",
            tone: "definition",
            blocks: [
              {
                type: "dataframe",
                columns: [
                  "orders",
                  "total"
                ],
                index: [
                  "ana",
                  "ben",
                  "cho",
                  "dev"
                ],
                rows: [
                  [
                    3,
                    256.5
                  ],
                  [
                    2,
                    140.0
                  ],
                  [
                    2,
                    300.0
                  ],
                  [
                    1,
                    0.0
                  ]
                ]
              }
            ]
          },
          right: {
            title: "transform: every row kept",
            tone: "result",
            blocks: [
              {
                type: "dataframe",
                columns: [
                  "customer",
                  "amount",
                  "share %"
                ],
                rows: [
                  [
                    "ana",
                    120.5,
                    47.0
                  ],
                  [
                    "ana",
                    90.75,
                    35.4
                  ],
                  [
                    "ana",
                    45.25,
                    17.6
                  ]
                ]
              }
            ]
          },
          verdict: "Values from Example 2 (ana's third share, 17.6, is 45.25 / 256.5). `transform(\"sum\")` attaches the group total to each row, so `amount / group_total` is the share."
        },
        {
          type: "comparison",
          title: "SQL to pandas",
          rowHeader: "SQL idea",
          columns: [
            {
              title: "pandas"
            }
          ],
          rows: [
            {
              label: "`GROUP BY` totals",
              cells: [
                "`groupby(\"customer\").agg(orders=(\"order_id\", \"count\"), total=(\"amount\", \"sum\"))`"
              ]
            },
            {
              label: "Top N per group",
              cells: [
                "`sort_values(\"amount\", ascending=False).groupby(\"customer\").head(2)`: explain ties"
              ]
            },
            {
              label: "`ROW_NUMBER`",
              cells: [
                "`groupby(...).cumcount()` after sorting"
              ]
            },
            {
              label: "`RANK` / `DENSE_RANK`",
              cells: [
                "`rank(method=\"min\", ascending=False)` matches `RANK` (1, 2, 2, 4); `method=\"dense\"` matches `DENSE_RANK` (1, 2, 2, 3). The lesson pairs `RANK` with `dense`."
              ]
            }
          ]
        }
      ],
      covers: [
        "Groupby, ranks and top N"
      ]
    },
    {
      id: "merges",
      heading: "Merges and how to check them",
      kicker: "5",
      layout: "two-col",
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Check every merge before trusting it",
            desc: "After a left merge, compare the row counts before and after (a many-to-many match multiplies rows), count unmatched rows (NaN in the right columns), and look for duplicate keys on the side that should be unique. validate with m:1 enforces this: duplicate right keys raise a MergeError instead of silently multiplying rows.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              {
                id: "m",
                label: "left merge",
                sub: "how=\"left\"",
                tone: "definition"
              },
              {
                id: "rows",
                label: "rows before = after?",
                sub: "more: many-to-many",
                shape: "diamond"
              },
              {
                id: "nan",
                label: "count unmatched",
                sub: "NaN in right columns"
              },
              {
                id: "dupk",
                label: "duplicate keys?",
                sub: "on the 'unique' side"
              },
              {
                id: "val",
                label: "validate=\"m:1\"",
                sub: "MergeError, not silent",
                tone: "result"
              }
            ],
            edges: [
              {
                from: "m",
                to: "rows"
              },
              {
                from: "rows",
                to: "nan"
              },
              {
                from: "nan",
                to: "dupk"
              },
              {
                from: "dupk",
                to: "val",
                label: "enforce"
              }
            ]
          }
        },
        {
          type: "compare",
          left: {
            title: "Anti-join with indicator",
            tone: "definition",
            blocks: [
              {
                type: "prose",
                md: "`merge(..., how=\"left\", indicator=True)` then keep `_merge == \"left_only\"`."
              }
            ]
          },
          right: {
            title: "Anti-join with isin",
            tone: "definition",
            blocks: [
              {
                type: "prose",
                md: "`left[~left[\"key\"].isin(right[\"key\"])]`"
              }
            ]
          },
          verdict: "Rows in the left table with no match in the right. Say which join type you chose and why."
        }
      ],
      covers: [
        "Merges and how to check them"
      ]
    },
    {
      id: "reading-code",
      heading: "Reading code and common traps",
      kicker: "6",
      layout: "wide",
      blocks: [
        {
          type: "comparison",
          title: "Classic traps",
          columns: [
            {
              title: "What happens"
            },
            {
              title: "Fix"
            }
          ],
          rows: [
            {
              label: "Mutable default `items=[]`",
              cells: [
                "list made once at definition; calls share it",
                "`items=None`, new list inside"
              ],
              verdict: "bad"
            },
            {
              label: "Shallow copy `list(a)`",
              cells: [
                "outer list copied, inner lists shared",
                "copy the inner lists too"
              ],
              verdict: "bad"
            },
            {
              label: "Unassigned `df.sort_values(...)`",
              cells: [
                "returns a new object; df unchanged",
                "`df = df.sort_values(...)`"
              ],
              verdict: "bad"
            },
            {
              label: "Chained `df[df.x > 0][\"y\"] = 1`",
              cells: [
                "may not modify df; warned",
                "`df.loc[mask, \"y\"] = 1`"
              ],
              verdict: "bad"
            },
            {
              label: "`is`",
              cells: [
                "identity, not equality",
                "`==`"
              ],
              verdict: "bad"
            },
            {
              label: "`0.1 + 0.2 == 0.3`",
              cells: [
                "`False`: float rounding",
                "compare rounded or with a tolerance"
              ],
              verdict: "bad"
            }
          ]
        },
        {
          type: "example",
          example: {
            title: "Three more traps: chained assignment, is, floats",
            lang: "python",
            code: "import warnings\nimport pandas as pd\ndf = pd.DataFrame({\"x\": [-1, 2, 3], \"y\": [0, 0, 0]})\nwith warnings.catch_warnings(record=True) as caught:\n    warnings.simplefilter(\"always\")\n    df[df.x > 0][\"y\"] = 1\nprint(df[\"y\"].tolist(), [type(w.message).__name__ for w in caught])\ndf.loc[df.x > 0, \"y\"] = 1\nprint(df[\"y\"].tolist())\na, b = [1, 2], [1, 2]\nprint(a == b, a is b)\nprint(0.1 + 0.2 == 0.3, round(0.1 + 0.2, 10) == 0.3, 7 // 2)",
            run: "cpython",
            output: {
              kind: "text",
              text: "[0, 0, 0] ['SettingWithCopyWarning']\n[0, 1, 1]\nTrue False\nFalse True 3"
            },
            walkthrough: [
              {
                lines: [
                  4,
                  7
                ],
                md: "Chained assignment writes into a temporary copy: the original stays `[0, 0, 0]` and pandas warns."
              },
              {
                lines: [
                  8,
                  9
                ],
                md: "`.loc[mask, col]` changes the original."
              },
              {
                lines: [
                  10,
                  11
                ],
                md: "Equal lists, different objects: `==` is True, `is` is False."
              },
              {
                lines: [
                  12,
                  12
                ],
                md: "Floating-point rounding; `//` is integer division."
              }
            ]
          }
        },
        {
          type: "margin",
          md: "Read code by tracing one small example by hand, line by line, writing each variable's value."
        }
      ],
      covers: [
        "Reading code and common traps"
      ]
    },
    {
      id: "why-it-matters",
      heading: "Why it matters, and the misconception",
      kicker: "7",
      blocks: [
        {
          type: "compare",
          left: {
            title: "Misconception",
            tone: "warning",
            blocks: [
              {
                type: "prose",
                md: "Interviewers want the **shortest** code."
              }
            ]
          },
          right: {
            title: "Reality",
            tone: "result",
            blocks: [
              {
                type: "prose",
                md: "They want **correct, readable** code and evidence you check it: row counts and an example row after each step."
              }
            ]
          },
          verdict: "That cheap habit is what protects real analyses from silent errors."
        }
      ],
      covers: [
        "Why it matters, and the misconception"
      ]
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "df = df.drop_duplicates()\ndf[\"name\"] = df[\"name\"].str.strip().str.lower()\ndf[\"amount\"] = pd.to_numeric(df[\"amount\"], errors=\"coerce\")\ndf[\"date\"] = pd.to_datetime(df[\"date\"], format=\"%Y-%m-%d\")\ndf.groupby(\"customer\").agg(orders=(\"order_id\", \"count\"), total=(\"amount\", \"sum\"))\ndf[\"share\"] = df[\"amount\"] / df.groupby(\"customer\")[\"amount\"].transform(\"sum\")\ndf.sort_values(\"amount\", ascending=False).groupby(\"customer\").head(2)\nleft.merge(right, on=\"customer\", how=\"left\", indicator=True, validate=\"m:1\")",
          caption: "Reference lines from the lesson (not a full program: `df`, `left`, `right` are placeholders).",
          annotations: [
            {
              line: 1,
              note: "Exact duplicates."
            },
            {
              line: 2,
              note: "Normalise text."
            },
            {
              line: 6,
              note: "Share of the group total, all rows kept."
            },
            {
              line: 8,
              note: "Left merge, anti-join flag, key guard."
            }
          ]
        },
        {
          type: "comparison",
          title: "Task to tool",
          rowHeader: "Task",
          columns: [
            {
              title: "Tool"
            }
          ],
          rows: [
            {
              label: "Text fix",
              cells: [
                "`str.strip()`, `str.lower()`"
              ]
            },
            {
              label: "Text to number",
              cells: [
                "`pd.to_numeric(errors=\"coerce\")`"
              ]
            },
            {
              label: "Count missing",
              cells: [
                "`df[\"col\"].isna().sum()`"
              ]
            },
            {
              label: "Group total, keep rows",
              cells: [
                "`groupby().transform(\"sum\")`"
              ]
            },
            {
              label: "Top N per group",
              cells: [
                "`sort_values` then `groupby().head(n)`"
              ]
            },
            {
              label: "Anti-join",
              cells: [
                "`merge(indicator=True)` and `_merge == \"left_only\"`"
              ]
            },
            {
              label: "Guard a merge",
              cells: [
                "`validate=\"m:1\"`"
              ]
            },
            {
              label: "Count items",
              cells: [
                "`collections.Counter`"
              ]
            }
          ]
        }
      ],
      covers: [
        "Syntax and key functions"
      ]
    },
    {
      id: "example-1",
      heading: "Example 1: clean in order and count rows",
      kicker: "9",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\n\norders = pd.DataFrame({\n    \"order_id\": [1, 2, 3, 3, 4, 5, 6, 7, 8],\n    \"customer\": [\" ana \", \"BEN\", \"cho\", \"cho\", \"Ana\", \"ben \", \"Dev\", \"cho\", \"Ana\"],\n    \"amount\": [\"120.5\", \"80\", \"n/a\", \"n/a\", \"45.25\", \"60\", \"\", \"300\", \"90.75\"],\n    \"order_date\": [\"2025-01-05\", \"2025-01-09\", \"2025-02-11\", \"2025-02-11\", \"2025-02-14\", \"2025-03-01\", \"2025-03-03\", \"2025-03-09\", \"2025-03-20\"],\n})\ncustomers = pd.DataFrame({\"customer\": [\"ana\", \"ben\", \"cho\", \"eli\"], \"city\": [\"Leeds\", \"York\", \"Hull\", \"Bath\"]})\n\nprint(\"raw rows:\", len(orders))\ndf = orders.drop_duplicates().copy()\nprint(\"after drop_duplicates:\", len(df))\ndf[\"customer\"] = df[\"customer\"].str.strip().str.lower()\ndf[\"amount\"] = pd.to_numeric(df[\"amount\"], errors=\"coerce\")\nprint(\"amounts missing after conversion:\", int(df[\"amount\"].isna().sum()))\ndf[\"order_date\"] = pd.to_datetime(df[\"order_date\"], format=\"%Y-%m-%d\")\nprint(\"customers:\", sorted(df[\"customer\"].unique()))\nprint(\"date range:\", df[\"order_date\"].min().date(), \"to\", df[\"order_date\"].max().date())",
          annotations: [
            {
              line: 4,
              note: "Order 3 appears twice."
            },
            {
              line: 5,
              note: "Messy case and spaces."
            },
            {
              line: 6,
              note: "Amounts as text, with `n/a` and `\"\"`."
            },
            {
              line: 12,
              note: "Exact duplicates first."
            },
            {
              line: 14,
              note: "Normalise text."
            },
            {
              line: 15,
              note: "Text to number; bad values become `NaN`."
            },
            {
              line: 16,
              note: "Count, do not hide."
            },
            {
              line: 17,
              note: "Explicit date format."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "raw rows: 9\nafter drop_duplicates: 8\namounts missing after conversion: 2\ncustomers: ['ana', 'ben', 'cho', 'dev']\ndate range: 2025-01-05 to 2025-03-20",
          caption: "Output shown in the lesson; re-run with Python 3.14 and pandas 2.3.3, identical."
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              columns: [
                "step"
              ],
              rows: [
                [
                  "raw"
                ],
                [
                  "drop_duplicates"
                ],
                [
                  "to_numeric"
                ]
              ]
            }
          ],
          op: "print after each step",
          opLang: "text",
          output: {
            type: "table",
            columns: [
              "result"
            ],
            rows: [
              [
                "9 rows"
              ],
              [
                "8 rows"
              ],
              [
                "2 amounts missing"
              ]
            ]
          },
          caption: "From the output. Customers after normalising: ana, ben, cho, dev; dates 2025-01-05 to 2025-03-20."
        }
      ],
      covers: [
        "Learn by example",
        "Example 1: Clean in order and count rows"
      ]
    },
    {
      id: "example-2",
      heading: "Example 2: groupby, share and top two per group",
      kicker: "10",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\n\norders = pd.DataFrame({\n    \"order_id\": [1, 2, 3, 3, 4, 5, 6, 7, 8],\n    \"customer\": [\" ana \", \"BEN\", \"cho\", \"cho\", \"Ana\", \"ben \", \"Dev\", \"cho\", \"Ana\"],\n    \"amount\": [\"120.5\", \"80\", \"n/a\", \"n/a\", \"45.25\", \"60\", \"\", \"300\", \"90.75\"],\n    \"order_date\": [\"2025-01-05\", \"2025-01-09\", \"2025-02-11\", \"2025-02-11\", \"2025-02-14\", \"2025-03-01\", \"2025-03-03\", \"2025-03-09\", \"2025-03-20\"],\n})\ncustomers = pd.DataFrame({\"customer\": [\"ana\", \"ben\", \"cho\", \"eli\"], \"city\": [\"Leeds\", \"York\", \"Hull\", \"Bath\"]})\n\ndef clean(df):\n    out = df.drop_duplicates().copy()\n    out[\"customer\"] = out[\"customer\"].str.strip().str.lower()\n    out[\"amount\"] = pd.to_numeric(out[\"amount\"], errors=\"coerce\")\n    out[\"order_date\"] = pd.to_datetime(out[\"order_date\"], format=\"%Y-%m-%d\")\n    return out.reset_index(drop=True)\n\ndf = clean(orders)\nsummary = df.groupby(\"customer\").agg(orders=(\"order_id\", \"count\"), total=(\"amount\", \"sum\"))\nprint(summary.to_string())\ndf[\"share\"] = (df[\"amount\"] / df.groupby(\"customer\")[\"amount\"].transform(\"sum\") * 100).round(1)\nprint(\"rows kept by transform:\", len(df))\ntop2 = df.sort_values([\"customer\", \"amount\"], ascending=[True, False]).groupby(\"customer\").head(2)\nprint(top2[[\"customer\", \"order_id\", \"amount\", \"share\"]].to_string(index=False))",
          annotations: [
            {
              line: 11,
              note: "The cleaning steps as one function."
            },
            {
              line: 19,
              note: "Several named aggregates at once."
            },
            {
              line: 21,
              note: "`transform`: group total on every row."
            },
            {
              line: 23,
              note: "Top 2: sort, then head per group."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "          orders  total\ncustomer               \nana            3  256.5\nben            2  140.0\ncho            2  300.0\ndev            1    0.0\nrows kept by transform: 8\ncustomer  order_id  amount  share\n     ana         1  120.50   47.0\n     ana         8   90.75   35.4\n     ben         2   80.00   57.1\n     ben         5   60.00   42.9\n     cho         7  300.00  100.0\n     cho         3     NaN    NaN\n     dev         6     NaN    NaN",
          caption: "Output shown in the lesson; re-run with Python 3.14 and pandas 2.3.3, identical."
        },
        {
          type: "margin",
          md: "`sum` skips `NaN`: dev's total is 0.0 and cho's order 3 has no share. Say so in the report.",
          tone: "warning"
        }
      ],
      covers: [
        "Example 2: Groupby, share and top two per group"
      ]
    },
    {
      id: "example-3",
      heading: "Example 3: merge, anti-join and a guard",
      kicker: "11",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\n\norders = pd.DataFrame({\n    \"order_id\": [1, 2, 3, 3, 4, 5, 6, 7, 8],\n    \"customer\": [\" ana \", \"BEN\", \"cho\", \"cho\", \"Ana\", \"ben \", \"Dev\", \"cho\", \"Ana\"],\n    \"amount\": [\"120.5\", \"80\", \"n/a\", \"n/a\", \"45.25\", \"60\", \"\", \"300\", \"90.75\"],\n    \"order_date\": [\"2025-01-05\", \"2025-01-09\", \"2025-02-11\", \"2025-02-11\", \"2025-02-14\", \"2025-03-01\", \"2025-03-03\", \"2025-03-09\", \"2025-03-20\"],\n})\ncustomers = pd.DataFrame({\"customer\": [\"ana\", \"ben\", \"cho\", \"eli\"], \"city\": [\"Leeds\", \"York\", \"Hull\", \"Bath\"]})\n\ndef clean(df):\n    out = df.drop_duplicates().copy()\n    out[\"customer\"] = out[\"customer\"].str.strip().str.lower()\n    out[\"amount\"] = pd.to_numeric(out[\"amount\"], errors=\"coerce\")\n    out[\"order_date\"] = pd.to_datetime(out[\"order_date\"], format=\"%Y-%m-%d\")\n    return out.reset_index(drop=True)\n\ndf = clean(orders)\nmerged = df.merge(customers, on=\"customer\", how=\"left\")\nprint(\"rows before/after:\", len(df), len(merged), \"| orders with no city:\", int(merged[\"city\"].isna().sum()))\nprint(\"no match:\", sorted(merged.loc[merged[\"city\"].isna(), \"customer\"].unique()))\nanti = customers.merge(df[[\"customer\"]].drop_duplicates(), on=\"customer\", how=\"left\", indicator=True)\nprint(\"customers with no orders:\", anti.loc[anti[\"_merge\"] == \"left_only\", \"customer\"].tolist())\n\ndup = pd.concat([customers, customers.iloc[[0]]], ignore_index=True)\nprint(\"without validate:\", len(df.merge(dup, on=\"customer\", how=\"left\")), \"rows\")\ntry:\n    df.merge(dup, on=\"customer\", how=\"left\", validate=\"m:1\")\nexcept pd.errors.MergeError:\n    print(\"validate m:1 caught the duplicate key\")",
          annotations: [
            {
              line: 19,
              note: "Left merge: all orders kept."
            },
            {
              line: 21,
              note: "dev has no city."
            },
            {
              line: 22,
              note: "Anti-join from the customer side."
            },
            {
              line: 25,
              note: "Right table with `ana` twice."
            },
            {
              line: 26,
              note: "Rows multiply silently: 11."
            },
            {
              line: 28,
              note: "`validate` raises instead."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "rows before/after: 8 8 | orders with no city: 1\nno match: ['dev']\ncustomers with no orders: ['eli']\nwithout validate: 11 rows\nvalidate m:1 caught the duplicate key",
          caption: "Output shown in the lesson; re-run with Python 3.14 and pandas 2.3.3, identical."
        },
        {
          type: "compare",
          left: {
            title: "Right table, ana twice",
            tone: "warning",
            blocks: [
              {
                type: "table",
                columns: [
                  "merge",
                  "rows"
                ],
                rows: [
                  [
                    "without validate",
                    11
                  ],
                  [
                    "validate=\"m:1\"",
                    "MergeError"
                  ]
                ]
              }
            ]
          },
          right: {
            title: "Anti-join",
            tone: "definition",
            blocks: [
              {
                type: "table",
                columns: [
                  "customer",
                  "_merge"
                ],
                rows: [
                  [
                    "eli",
                    "left_only"
                  ]
                ]
              }
            ]
          },
          verdict: "From the output: 8 orders become 11 rows (ana's 3 orders each matched twice); eli has no orders."
        }
      ],
      covers: [
        "Example 3: Merge, anti-join and a guard"
      ]
    },
    {
      id: "example-4",
      heading: "Example 4: plain Python warm-ups",
      kicker: "12",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "from collections import Counter\n\ntext = \"the cat saw the dog and the cat ran\"\ncounts = {}\nfor word in text.split():\n    counts[word] = counts.get(word, 0) + 1\nprint(\"plain dict:\", sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:3])\nprint(\"Counter:\", sorted(Counter(text.split()).items(), key=lambda kv: (-kv[1], kv[0]))[:3])\n\n\ndef first_unique(s):\n    seen = Counter(s)\n    for ch in s:\n        if seen[ch] == 1:\n            return ch\n    return None\n\n\nprint(first_unique(\"swiss\"), first_unique(\"aabb\"))",
          annotations: [
            {
              line: 6,
              note: "`get(word, 0) + 1`: the plain-dict count."
            },
            {
              line: 8,
              note: "`Counter` does the same."
            },
            {
              line: 12,
              note: "Count once, then scan in order."
            },
            {
              line: 14,
              note: "First character seen exactly once."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "plain dict: [('the', 3), ('cat', 2), ('and', 1)]\nCounter: [('the', 3), ('cat', 2), ('and', 1)]\nw None",
          caption: "Output shown in the lesson; re-run with Python 3.14 and pandas 2.3.3, identical."
        },
        {
          type: "trace",
          code: "seen = Counter(\"swiss\")\nfor ch in \"swiss\":\n    if seen[ch] == 1:\n        return ch",
          steps: [
            {
              line: 1,
              vars: {
                seen: "{s: 3, w: 1, i: 1}"
              }
            },
            {
              line: 3,
              vars: {
                ch: "'s'",
                "seen[ch]": "3"
              },
              note: "repeats: skip"
            },
            {
              line: 4,
              vars: {
                ch: "'w'",
                "seen[ch]": "1"
              },
              note: "first unique: return 'w'"
            }
          ],
          caption: "Tracing `first_unique(\"swiss\")`. Both warm-ups are linear in the input length: say so aloud."
        }
      ],
      covers: [
        "Example 4: Plain Python warm-ups"
      ]
    },
    {
      id: "example-5",
      heading: "Example 5: reading code, three traps",
      kicker: "13",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\n\n\ndef add(x, items=[]):\n    items.append(x)\n    return items\n\n\nprint(add(1), add(2))\n\n\ndef add_safe(x, items=None):\n    items = [] if items is None else items\n    items.append(x)\n    return items\n\n\nprint(add_safe(1), add_safe(2))\n\na = [[1], [2]]\nb = list(a)\nb[0].append(99)\nprint(\"shallow copy shares inner lists:\", a)\n\ndf = pd.DataFrame({\"x\": [3, 1, 2]})\ndf.sort_values(\"x\")\nprint(\"unassigned sort:\", df[\"x\"].tolist())\ndf = df.sort_values(\"x\")\nprint(\"assigned sort:\", df[\"x\"].tolist())",
          annotations: [
            {
              line: 4,
              note: "The default list is created once."
            },
            {
              line: 9,
              note: "Both calls print the same shared list."
            },
            {
              line: 13,
              note: "`None` default, fresh list per call."
            },
            {
              line: 21,
              note: "Shallow copy: inner lists shared."
            },
            {
              line: 26,
              note: "Result not assigned: df unchanged."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "[1, 2] [1, 2]\n[1] [2]\nshallow copy shares inner lists: [[1, 99], [2]]\nunassigned sort: [3, 1, 2]\nassigned sort: [1, 2, 3]",
          caption: "Output shown in the lesson; re-run with Python 3.14 and pandas 2.3.3, identical."
        },
        {
          type: "margin",
          md: "Predict each line **before** reading the output: that is the exercise."
        }
      ],
      covers: [
        "Example 5: Reading code, three traps"
      ]
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      blocks: [
        {
          type: "comparison",
          title: "Where these skills show up",
          columns: [
            {
              title: "Skill (example)"
            },
            {
              title: "Use"
            }
          ],
          rows: [
            {
              label: "Take-home cleaning tasks",
              cells: [
                "ordered cleaning + row counts (Ex. 1)",
                "what a reviewer reads first"
              ]
            },
            {
              label: "Reports with rankings",
              cells: [
                "top N per group, shares (Ex. 2)",
                "best product per region, customer concentration"
              ]
            },
            {
              label: "Data integration checks",
              cells: [
                "merge checks, anti-joins (Ex. 3)",
                "records missing from a reference table"
              ]
            },
            {
              label: "Code review",
              cells: [
                "shared mutable state, unassigned results (Ex. 5)",
                "bugs caught before a report"
              ]
            }
          ]
        }
      ],
      covers: [
        "Real-world applications"
      ]
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "15",
      tone: "result",
      blocks: [
        {
          type: "comparison",
          title: "Common mistakes",
          columns: [
            {
              title: "Symptom"
            },
            {
              title: "Fix"
            }
          ],
          rows: [
            {
              label: "Deduplicating before normalising text",
              cells: [
                "`Ana` and `ana ` counted as two customers",
                "normalise, then deduplicate (again)"
              ]
            },
            {
              label: "`to_datetime` guessing the format",
              cells: [
                "day and month swapped, no error",
                "pass `format=`"
              ]
            },
            {
              label: "Merging without checking keys",
              cells: [
                "more rows, inflated totals",
                "`validate=\"m:1\"` and a row count"
              ]
            },
            {
              label: "Unassigned `sort_values` / `drop_duplicates`",
              cells: [
                "nothing changes",
                "assign it back"
              ]
            }
          ]
        },
        {
          type: "glossary",
          items: [
            {
              term: "Clean",
              md: "`drop_duplicates`, `str.strip().str.lower()`, `to_numeric(errors=\"coerce\")`, `to_datetime(format=...)`."
            },
            {
              term: "Group",
              md: "`agg(name=(col, func))`, `transform(\"sum\")`, `sort_values().groupby().head(n)`."
            },
            {
              term: "Merge",
              md: "`merge(how, indicator, validate)`; `_merge == \"left_only\"`."
            },
            {
              term: "Traps",
              md: "mutable default, shallow copy, unassigned result, chained assignment."
            }
          ]
        }
      ],
      covers: [
        "Daily review",
        "Key takeaways",
        "Common mistakes",
        "Revision notes"
      ]
    },
    {
      id: "revision-and-next",
      heading: "Revision task and Day 171 preview",
      kicker: "16",
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "30-minute timer",
              md: "On a later day, without the lesson, on a fresh messy table."
            },
            {
              title: "Clean",
              md: "with row counts."
            },
            {
              title: "Rank",
              md: "top two rows per group."
            },
            {
              title: "Merge",
              md: "validated join to a reference table, plus an anti-join."
            },
            {
              title: "Reading code",
              md: "write one question of your own, with its answer."
            },
            {
              title: "Check",
              md: "totals before and after each step; note any unexpected row-count change."
            }
          ]
        },
        {
          type: "callout",
          tone: "tip",
          title: "Before tomorrow (mock interview and portfolio review)",
          md: "A checkpoint day: timed mock, scoring rubric, portfolio checklist. Pick two projects from this course to present; write one sentence each on the question they answered."
        }
      ],
      covers: [
        "Revision task",
        "Next-day preparation"
      ]
    }
  ],
  takeaways: [
    "Clean in order: duplicates, text, types, dates, missing; print row counts at each step.",
    "Aggregation reduces rows; `transform` keeps them; top N is sort then `groupby().head(n)`.",
    "Check every merge: rows before and after, unmatched keys, duplicate keys, `validate`.",
    "Anti-join with `indicator=True` or `isin`.",
    "Read code by tracing a small example; know the mutable default, shallow copy and unassigned-result traps."
  ]
});
