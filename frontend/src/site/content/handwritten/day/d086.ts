import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d086.md. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d086",
  sourceHash: "1349d0835cea",
  title: "Day 86: Mean, median, mode, percentiles and outliers",
  summary: "Descriptive statistics for the centre of a dataset: mean, median and mode by hand and in Python, percentiles by linear interpolation, what skew does to the mean, and how to treat outliers.",
  author: "TC11",
  status: "published",
  review: {
    content: "passed",
    visual: "passed",
    reviewer: "HTC11",
    notes: [
      "Content passed. Checks: sourceHash matches the printed source; printed day read side by side with the note in full. Every printed `python run` block re-run with ./.venv-daily/bin/python -I (Python 3.14, pandas 2.3.3, NumPy 2.5.5, SciPy 1.18.1, statsmodels): outputs identical, and every printed output appears verbatim in the note. Every annotation and walkthrough line reference checked against its code line: all correct. Gate `handwrittenNotes.test.ts -t \"day:...\"` passed (68/68 for the batch). 1 new example re-run: identical ([1, 2] 1 / KeyError / IndexError / 10.36 76.0).",
      "Source issue handled correctly: the printed Common mistakes says `s.mode()[0]` fails on a tied case; pandas 2.3.3 returns the smallest mode on a tie and fails only on an empty series (both `[0]` and `.iloc[0]`). The note states and runs the verified behaviour. Percentile steps (position 3.6 -> 40 + 0.6 x 60 = 76), the 5000-order comparison (trimmed cell for the 9 orders marked \"not run\", not invented) and the Example 5 transform match the printed outputs.",
      "Visual passed. Static check: 0 broken ids, 0 label lines over 24 chars, 0 crowded diagrams. PDF check: 13 pages, every heading and every code first/last line present, no out-of-page text, overlaps or blank pages. DOM scan (lead, qa/tn/daily-common-11-visual-{desktop,mobile}.json, light and dark): status 200, no overflow, switcher present, no empty or clipped SVG, no overlaps, one h1 and no heading skips, no contrast findings, no console errors."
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
            "Compute mean, median and mode by hand and with Python; say what each answers.",
            "Calculate percentiles by hand with linear interpolation; confirm with `numpy` and pandas.",
            "Choose between mean and median; explain what skew does to the mean.",
            "Spot outliers, test how much they move each summary, decide what to do."
          ]
        }
      ],
      covers: [
        "Objectives"
      ]
    },
    {
      id: "descriptive-statistics",
      heading: "What descriptive statistics does",
      kicker: "2",
      layout: "two-col",
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Descriptive statistics",
          md: "A few numbers instead of every value: \"the typical order is about 60, and 1 in 10 orders is above 250\". A summary **throws information away**, so pick the one that keeps what you care about."
        },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Three centres and a ruler",
            desc: "From one column of values: the mean is the sum divided by the count, the share each item would get if the total were split equally; the median is the middle item after sorting; the mode is the most frequent value; percentiles sort the data and locate a position, describing shape without assuming symmetry.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "data",
                label: "a column of values",
                shape: "db"
              },
              {
                id: "mean",
                label: "mean",
                sub: "shared equally",
                tone: "definition"
              },
              {
                id: "med",
                label: "median",
                sub: "the middle item",
                tone: "definition"
              },
              {
                id: "mode",
                label: "mode",
                sub: "most frequent",
                tone: "definition"
              },
              {
                id: "pct",
                label: "percentiles",
                sub: "shape, no symmetry",
                tone: "advanced"
              }
            ],
            edges: [
              {
                from: "data",
                to: "mean",
                label: "sum ÷ count"
              },
              {
                from: "data",
                to: "med",
                label: "sort, take middle"
              },
              {
                from: "data",
                to: "mode",
                label: "count values"
              },
              {
                from: "data",
                to: "pct",
                label: "sort, locate"
              }
            ],
            caption: "Day 70's `describe()` prints several of these at once; today: what each means and when it misleads."
          }
        }
      ],
      covers: [
        "Understand",
        "What descriptive statistics does"
      ]
    },
    {
      id: "mean-and-median",
      heading: "The mean and the median",
      kicker: "3",
      layout: "wide",
      blocks: [
        {
          type: "compare",
          left: {
            title: "Mean: 2, 3, 4, 11",
            tone: "definition",
            blocks: [
              {
                type: "prose",
                md: "(2 + 3 + 4 + 11) / 4 = **5**. Uses every value: mean × count gives the total back. A **see-saw balance point**: one heavy weight far out moves it a long way."
              }
            ]
          },
          right: {
            title: "Median: 2, 3, 4, 11",
            tone: "definition",
            blocks: [
              {
                type: "prose",
                md: "Even count: average of the middle two, (3 + 4) / 2 = **3.5**. Odd count: the middle value. Only **positions** matter: 11 → 11,000 does not move it."
              }
            ]
          },
          verdict: "Mean answers \"what if the total were shared equally?\"; median answers \"what does the middle item look like?\". Neither is wrong."
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Mean much larger than median: a long right tail",
            desc: "In right-skewed data most values sit close together and a few huge values form a long tail. The tail drags the mean to the right; the median stays with the bulk. A mean much larger than the median is the diagnostic for a long right tail.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "bulk",
                label: "most values",
                sub: "close together"
              },
              {
                id: "tail",
                label: "a few huge values",
                sub: "incomes, house prices",
                tone: "warning"
              },
              {
                id: "mean",
                label: "mean",
                sub: "pulled right",
                tone: "warning"
              },
              {
                id: "med",
                label: "median",
                sub: "stays with the bulk",
                tone: "result"
              }
            ],
            edges: [
              {
                from: "tail",
                to: "mean",
                label: "drags"
              },
              {
                from: "bulk",
                to: "med",
                label: "decides"
              }
            ],
            caption: "Skewed = long tail on one side. Incomes, house prices, order values and waiting times are usually right-skewed."
          }
        }
      ],
      covers: [
        "The mean",
        "The median"
      ]
    },
    {
      id: "mode",
      heading: "The mode",
      kicker: "4",
      blocks: [
        {
          type: "comparison",
          title: "When the mode is useful",
          columns: [
            {
              title: "Mode"
            },
            {
              title: "Verdict"
            }
          ],
          rows: [
            {
              label: "Text, categories",
              cells: [
                "most common country, payment method",
                "the **only** one of the three that works"
              ],
              verdict: "good"
            },
            {
              label: "Whole numbers",
              cells: [
                "ratings 1-5",
                "useful"
              ],
              verdict: "good"
            },
            {
              label: "Continuous amounts",
              cells: [
                "few values repeat",
                "usually meaningless"
              ],
              verdict: "bad"
            }
          ],
          note: "Ties give **several** modes."
        }
      ],
      covers: [
        "The mode"
      ]
    },
    {
      id: "percentiles",
      heading: "Percentiles",
      kicker: "5",
      layout: "two-col",
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "p-th percentile",
          md: "The value below which about p% of the data falls. 50th = median, 25th = lower quarter point, 90th = the value 90% of items do not exceed."
        },
        {
          type: "steps",
          items: [
            {
              title: "Sort",
              md: "10, 20, 30, 40, 100 (n = 5)."
            },
            {
              title: "Position",
              md: "`(n - 1) * p / 100` from 0: (5 - 1) × 90 / 100 = **3.6**."
            },
            {
              title: "Neighbours",
              md: "position 3 = 40, position 4 = 100."
            },
            {
              title: "Interpolate",
              md: "40 + 0.6 × (100 - 40) = **76**."
            }
          ]
        },
        {
          type: "array",
          name: "sorted x (positions 0-4)",
          values: [
            10,
            20,
            30,
            40,
            100
          ],
          highlight: {
            cells: [
              [
                3
              ],
              [
                4
              ]
            ],
            tone: "result"
          },
          caption: "Position 3.6 lies between index 3 (40) and index 4 (100): 76."
        },
        {
          type: "margin",
          md: "This **linear** rule is the NumPy and pandas default. Other tools use other rules for small data: say which rule you used.",
          tone: "warning"
        },
        {
          type: "margin",
          md: "The 10th-to-90th gap shows how spread out the middle 80% is."
        }
      ],
      covers: [
        "Percentiles"
      ]
    },
    {
      id: "outliers",
      heading: "Outliers",
      kicker: "6",
      layout: "two-col",
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "An outlier: look, ask why, then decide",
            desc: "First look at the data: sort it, compare mean with median, check the top percentiles. Then ask why the value is there. A recording error is corrected or the row rejected, and the decision logged as on Day 85. A real but rare value is kept, with a summary it does not distort such as the median, or the figure reported with and without it.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              {
                id: "look",
                label: "look",
                sub: "sort; mean vs median",
                tone: "definition"
              },
              {
                id: "why",
                label: "why is it there?",
                shape: "diamond"
              },
              {
                id: "err",
                label: "recording error",
                sub: "extra zero typed",
                tone: "warning"
              },
              {
                id: "real",
                label: "real, rare event",
                sub: "a genuine big order",
                tone: "definition"
              },
              {
                id: "fix",
                label: "correct or reject",
                sub: "log it (Day 85)",
                tone: "result"
              },
              {
                id: "keep",
                label: "keep it",
                sub: "median, or report both",
                tone: "result"
              }
            ],
            edges: [
              {
                from: "look",
                to: "why"
              },
              {
                from: "why",
                to: "err",
                label: "error"
              },
              {
                from: "why",
                to: "real",
                label: "real"
              },
              {
                from: "err",
                to: "fix"
              },
              {
                from: "real",
                to: "keep"
              }
            ]
          }
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Above the 95th percentile is **not** automatically an outlier: 5% of any dataset sits there. Far beyond it deserves a look.",
            "**Trimmed mean**: cut a fixed share of the smallest and largest values, then average. Sits between mean and median.",
            "Deleting values because they are inconvenient changes the story: not acceptable."
          ]
        }
      ],
      covers: [
        "Outliers"
      ]
    },
    {
      id: "misconception",
      heading: "Misconceptions and why it matters",
      kicker: "7",
      blocks: [
        {
          type: "compare",
          left: {
            title: "Habit to drop",
            tone: "warning",
            blocks: [
              {
                type: "bullets",
                style: "cross",
                items: [
                  "Report the mean automatically: a town's mean income with one billionaire describes nobody.",
                  "An outlier must be removed."
                ]
              }
            ]
          },
          right: {
            title: "Habit to keep",
            tone: "result",
            blocks: [
              {
                type: "bullets",
                style: "check",
                items: [
                  "Look at mean and median together; say which one you report and why.",
                  "Understand the outlier first."
                ]
              }
            ]
          }
        },
        {
          type: "callout",
          tone: "warning",
          title: "Wrong summary, wrong decision",
          md: "Delivery capacity planned from a mean delay inflated by a few extreme delays; a target set from the average order when most customers order a third of it."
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
          code: "s.mean(); s.median(); s.mode()          # pandas\nstatistics.mean(x); statistics.median(x); statistics.multimode(x)\nnp.percentile(x, 90)                    # linear interpolation by default\ns.quantile(0.9)                         # same rule, as a fraction\ns.describe()                            # count, mean, std, min, quartiles, max\nscipy.stats.trim_mean(x, 0.1)           # cuts 10% from each end",
          caption: "Reference card from the lesson (not a program: `s` and `x` are placeholders)."
        },
        {
          type: "comparison",
          title: "What each call returns",
          rowHeader: "Function",
          columns: [
            {
              title: "Returns"
            }
          ],
          rows: [
            {
              label: "`s.mean()`",
              cells: [
                "sum divided by count, skipping `NaN`"
              ]
            },
            {
              label: "`s.median()`",
              cells: [
                "middle value of the sorted data"
              ]
            },
            {
              label: "`s.mode()`",
              cells: [
                "series of the most frequent value(s)"
              ]
            },
            {
              label: "`np.percentile(x, p)`",
              cells: [
                "p-th percentile, p from 0 to 100"
              ]
            },
            {
              label: "`s.quantile(q)`",
              cells: [
                "the q-quantile, q from 0 to 1"
              ]
            },
            {
              label: "`scipy.stats.trim_mean(x, k)`",
              cells: [
                "mean after cutting a share `k` from each end"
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
      heading: "Example 1: mean, median and mode by hand",
      kicker: "9",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import statistics\nimport pandas as pd\nx = [2, 3, 3, 4, 8, 11]\nmean = sum(x) / len(x)\ns = sorted(x)\nmid = len(s) // 2\nmedian = (s[mid - 1] + s[mid]) / 2 if len(s) % 2 == 0 else s[mid]\ncounts = {v: x.count(v) for v in set(x)}\ntop = max(counts.values())\nmodes = sorted(v for v, c in counts.items() if c == top)\nprint(mean, median, modes)\nprint(statistics.mean(x), statistics.median(x), statistics.multimode(x))\nps = pd.Series(x)\nprint(ps.mean(), ps.median(), ps.mode().tolist())",
          annotations: [
            {
              line: 4,
              note: "Sum ÷ count."
            },
            {
              line: 7,
              note: "Even count: average the two middle values."
            },
            {
              line: 8,
              note: "Count each value."
            },
            {
              line: 10,
              note: "Every value with the top count (ties kept)."
            },
            {
              line: 12,
              note: "Standard library."
            },
            {
              line: 14,
              note: "pandas."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "5.166666666666667 3.5 [3]\n5.166666666666667 3.5 [3]\n5.166666666666667 3.5 [3]",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5 and SciPy 1.18.1, identical."
        },
        {
          type: "margin",
          md: "Three ways agree. Mean 5.17 > median 3.5: 8 and 11 pull it up."
        }
      ],
      covers: [
        "Learn by example",
        "Example 1: Mean, median and mode by hand"
      ]
    },
    {
      id: "example-2",
      heading: "Example 2: one big value",
      kicker: "10",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import numpy as np\nfrom scipy import stats\norders = np.array([40, 45, 50, 55, 60, 65, 70, 75, 80, 5000])\nprint(\"mean\", orders.mean(), \"median\", np.median(orders))\nprint(\"trimmed\", round(stats.trim_mean(orders, 0.1), 2))\nclean = orders[orders < 1000]\nprint(\"without the big one:\", round(clean.mean(), 2), np.median(clean))",
          annotations: [
            {
              line: 3,
              note: "Nine orders 40-80 and one of 5000."
            },
            {
              line: 5,
              note: "Cut 10% from each end: 1 value each."
            },
            {
              line: 6,
              note: "Report without the big one."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "mean 554.0 median 62.5\ntrimmed 62.5\nwithout the big one: 60.0 60.0",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5 and SciPy 1.18.1, identical."
        },
        {
          type: "comparison",
          title: "What the 5000 order does",
          columns: [
            {
              title: "All 10"
            },
            {
              title: "Without 5000"
            }
          ],
          rows: [
            {
              label: "mean",
              cells: [
                "554.0",
                "60.0"
              ],
              verdict: "bad"
            },
            {
              label: "median",
              cells: [
                "62.5",
                "60.0"
              ],
              verdict: "good"
            },
            {
              label: "trimmed mean (10%)",
              cells: [
                "62.5",
                "not run"
              ],
              verdict: "good"
            }
          ],
          note: "Values from the lesson's output; the trimmed mean drops 40 and 5000 and averages the middle eight."
        }
      ],
      covers: [
        "Example 2: One big value"
      ]
    },
    {
      id: "example-3",
      heading: "Example 3: percentiles by hand",
      kicker: "11",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import numpy as np\nimport pandas as pd\n\ndef percentile(values, p):\n    s = sorted(values)\n    pos = (len(s) - 1) * p / 100\n    lo = int(pos)\n    if lo + 1 >= len(s):\n        return s[-1]\n    return s[lo] + (pos - lo) * (s[lo + 1] - s[lo])\n\nx = [10, 20, 30, 40, 100]\nprint(percentile(x, 90), percentile(x, 50), percentile(x, 25))\nprint(np.percentile(x, [90, 50, 25]).tolist())\nprint(pd.Series(x).quantile([0.9, 0.5, 0.25]).tolist())\nprint(pd.Series(x).describe().round(1).to_dict())",
          annotations: [
            {
              line: 6,
              note: "Position rule `(n - 1) * p / 100`."
            },
            {
              line: 8,
              note: "At the last value there is no right neighbour."
            },
            {
              line: 10,
              note: "Interpolate between neighbours."
            },
            {
              line: 14,
              note: "NumPy: p from 0 to 100."
            },
            {
              line: 15,
              note: "pandas: q from 0 to 1."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "76.0 30.0 20.0\n[76.0, 30.0, 20.0]\n[76.0, 30.0, 20.0]\n{'count': 5.0, 'mean': 40.0, 'std': 35.4, 'min': 10.0, '25%': 20.0, '50%': 30.0, '75%': 40.0, 'max': 100.0}",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5 and SciPy 1.18.1, identical."
        },
        {
          type: "margin",
          md: "`describe` shows the quartiles as the 25% and 75% entries."
        }
      ],
      covers: [
        "Example 3: Percentiles by hand"
      ]
    },
    {
      id: "example-4",
      heading: "Example 4: looking for outliers",
      kicker: "12",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\ndays = pd.Series([2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 11, 12, 14, 90])\nprint(\"mean\", days.mean(), \"median\", days.median())\ncut = days.quantile(0.95)\nprint(\"95th percentile\", round(cut, 2))\nprint(\"above it:\", days[days > cut].tolist())\nprint(\"mean without:\", round(days[days <= cut].mean(), 2))",
          annotations: [
            {
              line: 3,
              note: "Compare centre measures first."
            },
            {
              line: 4,
              note: "95th percentile as the cut."
            },
            {
              line: 6,
              note: "Values above it."
            },
            {
              line: 7,
              note: "Mean without them."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "mean 11.15 median 7.0\n95th percentile 17.8\nabove it: [90]\nmean without: 7.0",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5 and SciPy 1.18.1, identical."
        },
        {
          type: "array",
          name: "delivery days, sorted",
          values: [
            2,
            3,
            3,
            4,
            4,
            5,
            5,
            6,
            6,
            7,
            7,
            8,
            8,
            9,
            9,
            10,
            11,
            12,
            14,
            90
          ],
          highlight: {
            cells: [
              [
                19
              ]
            ],
            tone: "warning"
          },
          caption: "Mean 11.15, median 7.0. Only 90 is above the 95th percentile (17.8). Next: find out **why** (a stuck parcel, or a typing error)."
        }
      ],
      covers: [
        "Example 4: Looking for outliers"
      ]
    },
    {
      id: "example-5",
      heading: "Example 5: choosing the summary per group",
      kicker: "13",
      layout: "wide",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\no = pd.DataFrame({\n    \"region\": [\"N\", \"N\", \"N\", \"N\", \"S\", \"S\", \"S\", \"S\"],\n    \"amount\": [50, 55, 60, 900, 40, 45, 50, 55],\n    \"pay\": [\"card\", \"card\", \"cash\", \"card\", \"cash\", \"cash\", \"card\", \"cash\"],\n})\nprint(o.groupby(\"region\")[\"amount\"].agg([\"mean\", \"median\"]).to_string())\nprint(o.groupby(\"region\")[\"pay\"].agg(lambda s: s.mode().iloc[0]).to_string())",
          annotations: [
            {
              line: 4,
              note: "North has one order of 900."
            },
            {
              line: 7,
              note: "Mean and median side by side."
            },
            {
              line: 8,
              note: "Mode for the text column."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "          mean  median\nregion                \nN       266.25    57.5\nS        47.50    47.5\nregion\nN    card\nS    cash",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5 and SciPy 1.18.1, identical."
        },
        {
          type: "transform",
          inputs: [
            {
              type: "dataframe",
              columns: [
                "region",
                "amount"
              ],
              rows: [
                [
                  "N",
                  50
                ],
                [
                  "N",
                  55
                ],
                [
                  "N",
                  60
                ],
                [
                  "N",
                  900
                ],
                [
                  "S",
                  40
                ],
                [
                  "S",
                  45
                ],
                [
                  "S",
                  50
                ],
                [
                  "S",
                  55
                ]
              ],
              highlight: {
                rows: [
                  3
                ],
                tone: "warning"
              }
            }
          ],
          op: "o.groupby(\"region\")[\"amount\"].agg([\"mean\", \"median\"])",
          opLang: "python",
          output: {
            type: "dataframe",
            columns: [
              "mean",
              "median"
            ],
            index: [
              "N",
              "S"
            ],
            rows: [
              [
                266.25,
                57.5
              ],
              [
                47.5,
                47.5
              ]
            ],
            highlight: {
              cells: [
                [
                  0,
                  0
                ]
              ],
              tone: "warning"
            }
          },
          caption: "Values from the lesson's output: North looks far richer by the mean; the medians are close. One order explains the gap."
        }
      ],
      covers: [
        "Example 5: Choosing the summary per group"
      ]
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      blocks: [
        {
          type: "comparison",
          title: "Summaries at work",
          columns: [
            {
              title: "Summary used"
            },
            {
              title: "Why"
            }
          ],
          rows: [
            {
              label: "Typical customer value",
              cells: [
                "median + mean + 90th percentile",
                "readers see typical and large orders"
              ]
            },
            {
              label: "Service levels",
              cells: [
                "95th percentile of response time",
                "the mean hides slow cases"
              ]
            },
            {
              label: "Data checks after a load",
              cells: [
                "mean vs median gap",
                "a sudden gap points to an error in new data"
              ]
            },
            {
              label: "Filling missing categories",
              cells: [
                "mode",
                "natural fill (Day 74 strategies)"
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
            "Only the mean of a skewed column (order amounts): describes almost no real order. Show the median too.",
            "`np.percentile(x, 0.9)` is the 0.9th percentile: NumPy expects 0 to 100. Use `90` or `quantile(0.9)`.",
            "`s.mode()` is a series, not a number. On a tie `s.mode()[0]` silently takes the smallest mode; on an empty column `[0]` and `.iloc[0]` both fail. Pick deliberately or print the whole list.",
            "Removing every value above a cut-off without asking why: deletes real customers and changes totals."
          ],
          tone: "warning"
        },
        {
          type: "example",
          example: {
            title: "mode() with a tie, and on an empty column",
            lang: "python",
            code: "import numpy as np\nimport pandas as pd\ntied = pd.Series([1, 1, 2, 2, 3])\nprint(tied.mode().tolist(), tied.mode()[0])\nempty = pd.Series([], dtype=float)\nfor pick in (lambda m: m[0], lambda m: m.iloc[0]):\n    try:\n        pick(empty.mode())\n    except (KeyError, IndexError) as e:\n        print(type(e).__name__)\nprint(np.percentile([10, 20, 30, 40, 100], 0.9), np.percentile([10, 20, 30, 40, 100], 90))",
            run: "cpython",
            output: {
              kind: "text",
              text: "[1, 2] 1\nKeyError\nIndexError\n10.36 76.0"
            },
            walkthrough: [
              {
                lines: [
                  4,
                  4
                ],
                md: "A tie: `mode()` lists both; `[0]` silently picks the smallest, it does not fail."
              },
              {
                lines: [
                  6,
                  10
                ],
                md: "Empty column: both `[0]` and `.iloc[0]` fail."
              },
              {
                lines: [
                  11,
                  11
                ],
                md: "0.9 means the 0.9th percentile; 90 means the 90th."
              }
            ]
          }
        },
        {
          type: "glossary",
          items: [
            {
              term: "Even count",
              md: "median = average of the two middle values."
            },
            {
              term: "Position",
              md: "`(n - 1) * p / 100`."
            },
            {
              term: "Scales",
              md: "`np.percentile` 0 to 100; `quantile` 0 to 1."
            },
            {
              term: "Mean ≫ median",
              md: "right-skewed tail."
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
      heading: "Revision task and Day 87 preview",
      kicker: "16",
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "By hand",
              md: "On a later day, without the lesson: mean, median and mode of 12, 15, 15, 18, 20, 22, 25, 400."
            },
            {
              title: "pandas",
              md: "Compute the same and check your hand values."
            },
            {
              title: "One sentence",
              md: "Which summary would you report, and why?"
            }
          ]
        },
        {
          type: "callout",
          tone: "tip",
          title: "Before Day 87 (spread and distributions)",
          md: "49, 50, 51 and 0, 50, 100 both have mean 50. How would you describe the difference in words? Coming: variance, standard deviation, IQR, skewness, histograms."
        }
      ],
      covers: [
        "Revision task",
        "Next-day preparation"
      ]
    }
  ],
  takeaways: [
    "Mean uses every value but is pulled by extremes; median resists them; mode is the most frequent value and works for categories.",
    "A percentile: sort, locate position `(n - 1) * p / 100`, interpolate.",
    "A mean far above the median signals a long right tail.",
    "Understand outliers before deciding: correct, keep, report both ways, or use a robust summary.",
    "`np.percentile` takes 0 to 100; `quantile` takes 0 to 1."
  ]
});
