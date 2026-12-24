import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d083.md. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d083",
  sourceHash: "e34a9ace4adf",
  title: "Day 83: Rolling windows, expanding, shift, diff and pct_change",
  summary: "Neighbour calculations on ordered data: rolling windows of rows or of time, expanding running totals, shift, diff and pct_change, and why you sort first and shift inside groups.",
  author: "TC11",
  status: "published",
  review: {
    content: "passed",
    visual: "passed",
    reviewer: "HTC11",
    notes: [
      "Content passed. Checks: sourceHash matches the printed source; printed day read side by side with the note in full. Every printed `python run` block re-run with ./.venv-daily/bin/python -I (Python 3.14, pandas 2.3.3, NumPy 2.5.5, SciPy 1.18.1, statsmodels): outputs identical, and every printed output appears verbatim in the note. Every annotation and walkthrough line reference checked against its code line: all correct. Gate `handwrittenNotes.test.ts -t \"day:...\"` passed (68/68 for the batch). 0 new examples; all 11 source code blocks kept verbatim.",
      "Diagrams match the code: sort-first flow; rolling(3) transform = Example 1 (NaN, NaN, 20, 30, 30; min_periods=1 gives 10.0 and 15.0); \"3D\" timeline = Example 2 (Jan 5: 30, Jan 6: 70, rows3 60); shift/diff/pct_change flow = Example 4; grouped vs ungrouped diff compare = Example 5 (41 is B's first order minus A's last). Revision task hand check (4+8+6)/3 = 6 is correct.",
      "Visual passed. Static check: 0 broken ids, 0 label lines over 24 chars, 0 crowded diagrams. PDF check: 11 pages, every heading and every code first/last line present, no out-of-page text, overlaps or blank pages. DOM scan (lead, qa/tn/daily-common-11-visual-{desktop,mobile}.json, light and dark): status 200, no overflow, switcher present, no empty or clipped SVG, no overlaps, one h1 and no heading skips, no contrast findings, no console errors.",
      "Limitation (engine, not this note): the S6 \"window never looks ahead\" figure is kind flow with a `groups` frame \"window of 3\"; specToFlow (lib/vnotes/diagrams/spec.ts:129-135) drops groups, so the dashed frame is not drawn. The title and the dashed \"not in window\" edge still carry the meaning, and published days (a094, a108, d009, ...) use the same pattern."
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
            "Smooth an ordered series with `rolling(window).mean()`; say why the first rows are `NaN` unless `min_periods` is set.",
            "Use a time window such as `\"3D\"` on a datetime index, and how it differs from a window of rows.",
            "Build running totals and running maxima with `expanding`.",
            "Compare a row with an earlier one: `shift`, `diff`, `pct_change`, also within groups."
          ]
        }
      ],
      covers: [
        "Objectives"
      ]
    },
    {
      id: "looking-at-neighbours",
      heading: "Looking at neighbours",
      kicker: "2",
      layout: "wide",
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Neighbour calculations",
          md: "\"Change since last month?\", \"average of the last 7 days?\": the answer for a row depends on the **rows around it**, so it depends on **row order**."
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Sort by time first, then look at neighbours",
            desc: "Raw rows are sorted by time with sort_values, then the window or shift tools are applied, giving a correct trend. Applying the tools to unsorted rows gives wrong numbers and nothing warns you.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "raw",
                label: "raw rows",
                sub: "any order",
                shape: "doc"
              },
              {
                id: "sort",
                label: "sort_values(time)",
                sub: "Day 73",
                tone: "definition"
              },
              {
                id: "win",
                label: "rolling / expanding",
                sub: "shift / diff / pct",
                tone: "definition"
              },
              {
                id: "ok",
                label: "correct trend",
                tone: "result",
                shape: "pill"
              },
              {
                id: "bad",
                label: "wrong numbers",
                sub: "no warning",
                tone: "warning",
                shape: "pill"
              }
            ],
            edges: [
              {
                from: "raw",
                to: "sort",
                label: "1. sort"
              },
              {
                from: "sort",
                to: "win",
                label: "2. apply"
              },
              {
                from: "win",
                to: "ok"
              },
              {
                from: "raw",
                to: "bad",
                label: "skip sorting",
                style: "dashed",
                tone: "warning"
              }
            ]
          }
        }
      ],
      covers: [
        "Understand",
        "Looking at neighbours"
      ]
    },
    {
      id: "rolling-windows",
      heading: "Rolling windows",
      kicker: "3",
      layout: "wide",
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Rolling window",
          md: "A frame of the last `n` rows slides one step at a time; at each stop it records a summary (`mean`, `sum`, `min`, `max`, `std`...). `s.rolling(3).mean()` = mean of the value and the **two before it**."
        },
        {
          type: "transform",
          inputs: [
            {
              type: "dataframe",
              name: "sales",
              columns: [
                "sales"
              ],
              index: [
                "01-01",
                "01-02",
                "01-03",
                "01-04",
                "01-05"
              ],
              rows: [
                [
                  10
                ],
                [
                  20
                ],
                [
                  30
                ],
                [
                  40
                ],
                [
                  20
                ]
              ]
            }
          ],
          op: "sales.rolling(3).mean()",
          opLang: "python",
          output: {
            type: "dataframe",
            columns: [
              "roll3",
              "frame"
            ],
            index: [
              "01-01",
              "01-02",
              "01-03",
              "01-04",
              "01-05"
            ],
            rows: [
              [
                "NaN",
                "only 10"
              ],
              [
                "NaN",
                "10, 20"
              ],
              [
                20.0,
                "10, 20, 30"
              ],
              [
                30.0,
                "20, 30, 40"
              ],
              [
                30.0,
                "30, 40, 20"
              ]
            ],
            highlight: {
              rows: [
                0,
                1
              ],
              tone: "warning"
            }
          },
          caption: "Values from Example 1. Positions 0 and 1 cannot fill a 3-row window, so they are `NaN`; `min_periods=1` would give 10.0 and 15.0 (means of 1 and 2 values: fewer observations)."
        },
        {
          type: "comparison",
          title: "Window of rows or window of time",
          columns: [
            {
              title: "`rolling(7)`"
            },
            {
              title: "`rolling(\"7D\")`"
            }
          ],
          rows: [
            {
              label: "Covers",
              cells: [
                "the last 7 **rows**",
                "the last 7 **calendar days**, up to and including the row"
              ]
            },
            {
              label: "Days missing",
              cells: [
                "reaches further back than a week",
                "still exactly a week"
              ]
            },
            {
              label: "Needs",
              cells: [
                "rows in order",
                "a **sorted** (increasing) datetime index"
              ]
            }
          ]
        }
      ],
      covers: [
        "Rolling windows"
      ]
    },
    {
      id: "expanding",
      heading: "expanding: from the start to here",
      kicker: "4",
      layout: "two-col",
      blocks: [
        {
          type: "comparison",
          title: "Rolling forgets, expanding keeps",
          columns: [
            {
              title: "rolling(n)"
            },
            {
              title: "expanding()"
            }
          ],
          rows: [
            {
              label: "Window",
              cells: [
                "last `n` rows, slides",
                "row 0 to here, grows"
              ]
            },
            {
              label: ".sum()",
              cells: [
                "moving total",
                "running total = `cumsum`"
              ]
            },
            {
              label: ".max()",
              cells: [
                "peak of the last `n`",
                "best so far"
              ]
            },
            {
              label: ".mean()",
              cells: [
                "moving average",
                "average of everything so far"
              ]
            }
          ]
        },
        {
          type: "dataframe",
          columns: [
            "x",
            "total",
            "best"
          ],
          index: [
            0,
            1,
            2,
            3,
            4
          ],
          rows: [
            [
              5,
              5.0,
              5.0
            ],
            [
              3,
              8.0,
              5.0
            ],
            [
              9,
              17.0,
              9.0
            ],
            [
              4,
              21.0,
              9.0
            ],
            [
              12,
              33.0,
              12.0
            ]
          ],
          highlight: {
            cols: [
              1,
              2
            ],
            tone: "result"
          },
          caption: "From Example 3: `expanding().sum()` and `expanding().max()`."
        }
      ],
      covers: [
        "expanding: from the start to here"
      ]
    },
    {
      id: "shift-diff-pct",
      heading: "shift, diff and pct_change",
      kicker: "5",
      layout: "two-col",
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "shift(1) moves values down one row",
            desc: "The revenue series 100, 120, 90, 135 is shifted down by one, so each row holds the previous value and the first row is NaN. diff is rev minus the shifted series: NaN, 20, -30, 45. pct_change divides that difference by the previous value: NaN, 0.20, -0.25, 0.50.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "s",
                label: "rev",
                sub: "100, 120, 90, 135"
              },
              {
                id: "sh",
                label: "rev.shift(1)",
                sub: "NaN, 100, 120, 90",
                tone: "definition"
              },
              {
                id: "d",
                label: "diff()",
                sub: "NaN, 20, -30, 45",
                tone: "result"
              },
              {
                id: "p",
                label: "pct_change()",
                sub: "NaN, 0.20, -0.25, 0.50",
                tone: "result"
              }
            ],
            edges: [
              {
                from: "s",
                to: "sh",
                label: "move down 1"
              },
              {
                from: "sh",
                to: "d",
                label: "rev - prev"
              },
              {
                from: "d",
                to: "p",
                label: "÷ prev"
              }
            ],
            caption: "Values from Example 4. `shift(-1)` brings the **next** value up instead."
          }
        },
        {
          type: "glossary",
          items: [
            {
              term: "`s.diff()`",
              md: "`s - s.shift(1)`: change in absolute units."
            },
            {
              term: "`s.pct_change()`",
              md: "`(s - s.shift(1)) / s.shift(1)`: 0.25 means a 25% rise. Previous value 0 gives `inf`."
            },
            {
              term: "`fill_method=None`",
              md: "`pct_change` fills missing values forward by default; recent versions warn about it when the data has `NaN`. Pass `None` to leave gaps alone."
            }
          ]
        }
      ],
      covers: [
        "shift, diff and pct_change"
      ]
    },
    {
      id: "windows-inside-groups",
      heading: "Windows inside groups",
      kicker: "6",
      layout: "wide",
      blocks: [
        {
          type: "compare",
          left: {
            title: "o[\"amount\"].diff()",
            tone: "warning",
            blocks: [
              {
                type: "dataframe",
                columns: [
                  "customer",
                  "amount",
                  "diff"
                ],
                rows: [
                  [
                    "A",
                    10,
                    "NaN"
                  ],
                  [
                    "A",
                    14,
                    4.0
                  ],
                  [
                    "A",
                    9,
                    -5.0
                  ],
                  [
                    "B",
                    50,
                    41.0
                  ],
                  [
                    "B",
                    55,
                    5.0
                  ]
                ],
                highlight: {
                  cells: [
                    [
                      3,
                      2
                    ]
                  ],
                  tone: "warning"
                }
              }
            ]
          },
          right: {
            title: "groupby(\"customer\")[\"amount\"].diff()",
            tone: "result",
            blocks: [
              {
                type: "dataframe",
                columns: [
                  "customer",
                  "amount",
                  "change"
                ],
                rows: [
                  [
                    "A",
                    10,
                    "NaN"
                  ],
                  [
                    "A",
                    14,
                    4.0
                  ],
                  [
                    "A",
                    9,
                    -5.0
                  ],
                  [
                    "B",
                    50,
                    "NaN"
                  ],
                  [
                    "B",
                    55,
                    5.0
                  ]
                ],
                highlight: {
                  cells: [
                    [
                      3,
                      2
                    ]
                  ],
                  tone: "result"
                }
              }
            ]
          },
          verdict: "B's first order compared with A's last (41) is meaningless. Grouped `shift`/`diff`/`pct_change` restart at each group (Days 79-80). Values from Example 5."
        },
        {
          type: "callout",
          tone: "warning",
          title: "Grouped rolling adds an index level",
          md: "`df.groupby(\"store\")[\"sales\"].rolling(3).mean()` returns an extra index level; use `.reset_index(level=0, drop=True)` to align it with the table."
        }
      ],
      covers: [
        "Windows inside groups"
      ]
    },
    {
      id: "misconception",
      heading: "The window never looks ahead",
      kicker: "7",
      layout: "two-col",
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "rolling(3) at row t uses t-2, t-1 and t only",
            desc: "A rolling mean of 3 for row t averages rows t-2, t-1 and t. Row t+1 is never part of the window. It is not the next three rows and not the whole column.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              {
                id: "w",
                label: "window of 3",
                tone: "definition",
                style: "dashed"
              }
            ],
            nodes: [
              {
                id: "a",
                label: "row t-2",
                group: "w"
              },
              {
                id: "b",
                label: "row t-1",
                group: "w"
              },
              {
                id: "c",
                label: "row t",
                sub: "result here",
                tone: "result",
                group: "w"
              },
              {
                id: "d",
                label: "row t+1",
                sub: "never used",
                tone: "warning"
              }
            ],
            edges: [
              {
                from: "a",
                to: "b"
              },
              {
                from: "b",
                to: "c"
              },
              {
                from: "c",
                to: "d",
                label: "not in window",
                style: "dashed",
                tone: "warning"
              }
            ]
          }
        },
        {
          type: "callout",
          tone: "warning",
          title: "Data leakage",
          md: "To predict April, use only data available **before** April. A window that includes the row being predicted leaks the answer."
        },
        {
          type: "margin",
          md: "Why it matters: trend lines, growth rates, running balances, days since last order. On unsorted or mixed groups the result **looks reasonable and is wrong**: sorting first and grouping matter more than syntax.",
          tone: "warning"
        }
      ],
      covers: [
        "Common misconception",
        "Why it matters"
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
          code: "s.rolling(3).mean()                 # mean of current and two previous rows\ns.rolling(3, min_periods=1).sum()   # partial windows allowed\ns.rolling(\"7D\").sum()               # time window; needs a sorted datetime index\ns.expanding().max()                 # best so far\ns.shift(1)                          # previous value\ns.diff()                            # s - s.shift(1)\ns.pct_change(fill_method=None)      # fractional change\ndf.groupby(\"key\")[\"col\"].shift(1)   # previous value inside each group",
          caption: "Reference card from the lesson (not run as a program: `s` and `df` are placeholders)."
        },
        {
          type: "comparison",
          title: "What each call returns",
          rowHeader: "Call",
          columns: [
            {
              title: "Returns"
            }
          ],
          rows: [
            {
              label: "`rolling(n).f()`",
              cells: [
                "summary of the last `n` rows; `NaN` until the window is full"
              ]
            },
            {
              label: "`rolling(n, min_periods=k)`",
              cells: [
                "allows windows with at least `k` values"
              ]
            },
            {
              label: "`rolling(\"3D\")`",
              cells: [
                "summary over the last 3 calendar days"
              ]
            },
            {
              label: "`expanding().f()`",
              cells: [
                "summary from the first row to the current one"
              ]
            },
            {
              label: "`shift(k)`",
              cells: [
                "values moved down `k` rows (up if negative)"
              ]
            },
            {
              label: "`diff()`",
              cells: [
                "current minus previous"
              ]
            },
            {
              label: "`pct_change()`",
              cells: [
                "(current minus previous) divided by previous"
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
      heading: "Example 1: a rolling mean and its first rows",
      kicker: "9",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\nsales = pd.Series([10, 20, 30, 40, 20], index=pd.date_range(\"2024-01-01\", periods=5, freq=\"D\"))\nout = pd.DataFrame({\n    \"sales\": sales,\n    \"roll3\": sales.rolling(3).mean(),\n    \"roll3_partial\": sales.rolling(3, min_periods=1).mean(),\n})\nprint(out.round(2).to_string())",
          annotations: [
            {
              line: 5,
              note: "Strict: `NaN` until 3 values exist."
            },
            {
              line: 6,
              note: "Partial windows allowed."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "            sales  roll3  roll3_partial\n2024-01-01     10    NaN           10.0\n2024-01-02     20    NaN           15.0\n2024-01-03     30   20.0           20.0\n2024-01-04     40   30.0           30.0\n2024-01-05     20   30.0           30.0",
          caption: "Output shown in the lesson; re-run with Python 3.14 and pandas 2.3.3, identical."
        },
        {
          type: "margin",
          md: "Rows 1 and 2 of `roll3_partial` average 1 and 2 values only."
        }
      ],
      covers: [
        "Learn by example",
        "Example 1: A rolling mean and its first rows"
      ]
    },
    {
      id: "example-2",
      heading: "Example 2: a time window when days are missing",
      kicker: "10",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\ns = pd.Series([10, 20, 30, 40], index=pd.to_datetime([\"2024-01-01\", \"2024-01-02\", \"2024-01-05\", \"2024-01-06\"]))\nprint(pd.DataFrame({\"rows3\": s.rolling(3, min_periods=1).sum(), \"days3\": s.rolling(\"3D\").sum()}).to_string())",
          annotations: [
            {
              line: 2,
              note: "3 and 4 January are missing."
            },
            {
              line: 3,
              note: "`rows3` vs `days3`."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "            rows3  days3\n2024-01-01   10.0   10.0\n2024-01-02   30.0   30.0\n2024-01-05   60.0   30.0\n2024-01-06   90.0   70.0",
          caption: "Output shown in the lesson; re-run with Python 3.14 and pandas 2.3.3, identical."
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "On 5 January the \"3D\" window reaches back only to 3 January",
            desc: "Values on 1, 2, 5 and 6 January; 3 and 4 January have no rows. The 3-day window for 5 January covers 3 to 5 January and holds 30 alone; for 6 January it covers 4 to 6 January: 30 + 40 = 70. The 3-row window on 5 January still adds 10 and 20: 60.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "j1",
                label: "Jan 1: 10"
              },
              {
                id: "j2",
                label: "Jan 2: 20"
              },
              {
                id: "j3",
                label: "Jan 3-4",
                sub: "no rows",
                tone: "warning"
              },
              {
                id: "j5",
                label: "Jan 5: 30",
                sub: "days3 = 30",
                tone: "result"
              },
              {
                id: "j6",
                label: "Jan 6: 40",
                sub: "days3 = 70",
                tone: "result"
              }
            ],
            edges: [
              {
                from: "j1",
                to: "j2"
              },
              {
                from: "j2",
                to: "j3"
              },
              {
                from: "j3",
                to: "j5"
              },
              {
                from: "j5",
                to: "j6"
              }
            ],
            caption: "`rows3` on 5 January = 10 + 20 + 30 = 60; `days3` = 30."
          }
        }
      ],
      covers: [
        "Example 2: A time window when days are missing"
      ]
    },
    {
      id: "example-3",
      heading: "Example 3: running totals and best so far",
      kicker: "11",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\nx = pd.Series([5, 3, 9, 4, 12])\nprint(pd.DataFrame({\"x\": x, \"total\": x.expanding().sum(), \"best\": x.expanding().max(), \"mean\": x.expanding().mean()}).to_string())\nprint(x.expanding().sum().equals(x.cumsum().astype(float)))",
          annotations: [
            {
              line: 3,
              note: "Running total, best so far, mean so far."
            },
            {
              line: 4,
              note: "`expanding().sum()` gives floats, so `cumsum` is cast first."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "    x  total  best      mean\n0   5    5.0   5.0  5.000000\n1   3    8.0   5.0  4.000000\n2   9   17.0   9.0  5.666667\n3   4   21.0   9.0  5.250000\n4  12   33.0  12.0  6.600000\nTrue",
          caption: "Output shown in the lesson; re-run with Python 3.14 and pandas 2.3.3, identical."
        }
      ],
      covers: [
        "Example 3: Running totals and best so far"
      ]
    },
    {
      id: "example-4",
      heading: "Example 4: change from the previous month",
      kicker: "12",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\nrev = pd.Series([100.0, 120.0, 90.0, 135.0], index=[\"jan\", \"feb\", \"mar\", \"apr\"])\nt = pd.DataFrame({\"rev\": rev, \"prev\": rev.shift(1), \"diff\": rev.diff(), \"pct\": rev.pct_change(fill_method=None).round(3)})\nprint(t.to_string())",
          annotations: [
            {
              line: 3,
              note: "`fill_method=None`: no forward fill."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "       rev   prev  diff   pct\njan  100.0    NaN   NaN   NaN\nfeb  120.0  100.0  20.0  0.20\nmar   90.0  120.0 -30.0 -0.25\napr  135.0   90.0  45.0  0.50",
          caption: "Output shown in the lesson; re-run with Python 3.14 and pandas 2.3.3, identical."
        },
        {
          type: "margin",
          md: "Feb: +20 = 0.2 of Jan. Mar: -30 = -0.25.",
          tone: "result"
        }
      ],
      covers: [
        "Example 4: Change from the previous month"
      ]
    },
    {
      id: "example-5",
      heading: "Example 5: shift inside groups",
      kicker: "13",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\no = pd.DataFrame({\n    \"customer\": [\"A\", \"A\", \"A\", \"B\", \"B\"],\n    \"amount\": [10, 14, 9, 50, 55],\n})\ng = o.groupby(\"customer\")[\"amount\"]\no[\"prev\"] = g.shift(1)\no[\"change\"] = g.diff()\nprint(o.to_string())\nprint(\"wrong:\", o[\"amount\"].diff().tolist()[3])",
          annotations: [
            {
              line: 6,
              note: "Group once, reuse for `shift` and `diff`."
            },
            {
              line: 10,
              note: "Ungrouped: B's first order minus A's last."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "  customer  amount  prev  change\n0        A      10   NaN     NaN\n1        A      14  10.0     4.0\n2        A       9  14.0    -5.0\n3        B      50   NaN     NaN\n4        B      55  50.0     5.0\nwrong: 41.0",
          caption: "Output shown in the lesson; re-run with Python 3.14 and pandas 2.3.3, identical."
        }
      ],
      covers: [
        "Example 5: Shift inside groups"
      ]
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      blocks: [
        {
          type: "comparison",
          title: "Neighbour calculations at work",
          columns: [
            {
              title: "Tool"
            },
            {
              title: "Gives"
            }
          ],
          rows: [
            {
              label: "Dashboards",
              cells: [
                "7-day moving average of orders",
                "trend without weekday effects"
              ]
            },
            {
              label: "Growth reporting",
              cells: [
                "`pct_change` on monthly revenue",
                "month-on-month growth for a board report"
              ]
            },
            {
              label: "Customer behaviour",
              cells: [
                "`groupby(\"customer\")[\"order_date\"].shift(1)`",
                "previous order date, so days between orders"
              ]
            },
            {
              label: "Sensor monitoring",
              cells: [
                "`diff()` on a counter; rolling max",
                "consumption per interval; peak of the last hour"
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
          type: "bullets",
          style: "cross",
          items: [
            "`diff` on an unsorted table: changes between unrelated rows. Sort first.",
            "Shifting the whole column with many customers mixes them. Use `groupby(...).shift`.",
            "A row window of 7 when days are missing is not a week. Use a datetime index and `\"7D\"`.",
            "`pct_change` gives `inf` where the previous value is 0. Handle zeros first, for example filter them out."
          ],
          tone: "warning"
        },
        {
          type: "glossary",
          items: [
            {
              term: "rolling(3).mean()",
              md: "2 leading `NaN`; `min_periods=1` removes them."
            },
            {
              term: "diff()",
              md: "equals `s - s.shift(1)`."
            },
            {
              term: "pct_change",
              md: "100 to 120 is 0.2."
            },
            {
              term: "Window",
              md: "never looks ahead."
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
      heading: "Revision task and Day 84 preview",
      kicker: "16",
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "Build",
              md: "On a later day, without the lesson: the daily series 4, 8, 6, 10, 12, 9."
            },
            {
              title: "Print",
              md: "3-day rolling mean (with `NaN` at the start), day-over-day difference, running maximum."
            },
            {
              title: "Check by hand",
              md: "The rolling mean on the third day is 6."
            }
          ]
        },
        {
          type: "callout",
          tone: "tip",
          title: "Before Day 84 (memory, categoricals, chunks)",
          md: "A column of 1 million country names holds only 10 different values. How could you store it more compactly? Day 84 covers why some columns take more memory, the category dtype, and reading a large file in pieces."
        }
      ],
      covers: [
        "Revision task",
        "Next-day preparation"
      ]
    }
  ],
  takeaways: [
    "Sort by time before using rolling, expanding or shift.",
    "`rolling(n)` looks back over `n` rows, or a time span with `\"7D\"`; early rows are `NaN` unless `min_periods` is set.",
    "`expanding` is a window from the start; `shift`, `diff` and `pct_change` compare with earlier rows.",
    "With several entities, shift and diff inside groups.",
    "A window never looks ahead: using it to predict the same row leaks data."
  ],
  omitted: []
});
