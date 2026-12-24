import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d087.md. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d087",
  sourceHash: "86dfd95dad3b",
  title: "Day 87: Spread and shape: variance, standard deviation, IQR, skewness and histograms",
  summary: "Why a centre needs a spread: range, variance and standard deviation (population and sample), quartiles with IQR fences, skewness for shape, and histograms whose picture depends on the bins.",
  author: "TC11",
  status: "published",
  review: {
    content: "passed",
    visual: "passed",
    reviewer: "HTC11",
    notes: [
      "Content passed. Checks: sourceHash matches the printed source; printed day read side by side with the note in full. Every printed `python run` block re-run with ./.venv-daily/bin/python -I (Python 3.14, pandas 2.3.3, NumPy 2.5.5, SciPy 1.18.1, statsmodels): outputs identical, and every printed output appears verbatim in the note. Every annotation and walkthrough line reference checked against its code line: all correct. Gate `handwrittenNotes.test.ts -t \"day:...\"` passed (68/68 for the batch). 1 new example re-run: identical (deviations sum 0.0; mean abs distance 1.5 <= population SD 1.7078).",
      "IQR timeline values = Example 3 (Q1 15.0, Q3 20.25, fences 7.125 and 28.125, 60 flagged), in number-line order. Histogram tables = Example 5 counts for 4 and 8 bins. Population/sample table matches pandas ddof=1, NumPy ddof=0 and the statistics module names.",
      "Visual passed. Static check: 0 broken ids, 0 label lines over 24 chars, 0 crowded diagrams. PDF check: 11 pages, every heading and every code first/last line present, no out-of-page text, overlaps or blank pages. DOM scan (lead, qa/tn/daily-common-11-visual-{desktop,mobile}.json, light and dark): status 200, no overflow, switcher present, no empty or clipped SVG, no overlaps, one h1 and no heading skips, no contrast findings, no console errors."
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
            "Calculate range, variance and standard deviation by hand; explain why a sample uses `n - 1`.",
            "Compute the IQR and use the 1.5 × IQR fences to flag unusual values.",
            "Describe shape with skewness; relate it to the mean-median gap.",
            "Build a histogram with `numpy.histogram`, read the bin counts, see how the number of bins changes the picture."
          ]
        }
      ],
      covers: [
        "Objectives"
      ]
    },
    {
      id: "centre-is-not-enough",
      heading: "Centre is not enough",
      kicker: "2",
      layout: "wide",
      blocks: [
        {
          type: "compare",
          left: {
            title: "49, 50, 51",
            tone: "result",
            blocks: [
              {
                type: "array",
                values: [
                  49,
                  50,
                  51
                ]
              },
              {
                type: "prose",
                md: "mean 50, median 50: every value close to 50."
              }
            ]
          },
          right: {
            title: "0, 50, 100",
            tone: "warning",
            blocks: [
              {
                type: "array",
                values: [
                  0,
                  50,
                  100
                ]
              },
              {
                type: "prose",
                md: "mean 50, median 50: values across the whole scale."
              }
            ]
          },
          verdict: "Same centre, different data. A 50-minute average delivery is a different service at 49-51 minutes than at 0-100."
        },
        {
          type: "callout",
          tone: "definition",
          title: "Spread (dispersion, variability)",
          md: "How far values are from each other and from the centre. A summary needs **one number for the centre and one for the spread**."
        }
      ],
      covers: [
        "Understand",
        "Centre is not enough"
      ]
    },
    {
      id: "range",
      heading: "Range",
      kicker: "3",
      blocks: [
        {
          type: "prose",
          md: "**Range** = largest - smallest. 49, 50, 51 → **2**; 0, 50, 100 → **100**."
        },
        {
          type: "callout",
          tone: "warning",
          title: "Two values only",
          md: "One wild value added to 49, 50, 51 would make its range huge."
        }
      ],
      covers: [
        "Range"
      ]
    },
    {
      id: "variance-and-sd",
      heading: "Variance and standard deviation",
      kicker: "4",
      layout: "wide",
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From deviations to the standard deviation",
            desc: "Each value's deviation is the value minus the mean. Deviations always sum to zero, so their average says nothing. Squaring makes them all positive and weights far values more. The variance averages the squares (divide by n or n - 1) and is in squared units; its square root, the standard deviation, is back in the original unit.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              {
                id: "dev",
                label: "deviation",
                sub: "value - mean",
                tone: "definition"
              },
              {
                id: "zero",
                label: "sum of deviations = 0",
                sub: "so averaging them fails",
                tone: "warning"
              },
              {
                id: "sq",
                label: "square each one",
                sub: "positive; far = heavier",
                tone: "definition"
              },
              {
                id: "var",
                label: "variance",
                sub: "average of squares",
                tone: "definition"
              },
              {
                id: "sd",
                label: "standard deviation",
                sub: "√variance, original unit",
                tone: "result"
              }
            ],
            edges: [
              {
                from: "dev",
                to: "zero",
                label: "plain sum"
              },
              {
                from: "dev",
                to: "sq"
              },
              {
                from: "sq",
                to: "var",
                label: "÷ n or ÷ (n - 1)"
              },
              {
                from: "var",
                to: "sd",
                label: "square root"
              }
            ],
            caption: "Variance is in squared units (minutes squared); the SD is back in minutes: roughly how far a typical value lies from the mean."
          }
        },
        {
          type: "comparison",
          title: "Population or sample",
          columns: [
            {
              title: "Divide by"
            },
            {
              title: "Tools"
            }
          ],
          rows: [
            {
              label: "Population (all you care about)",
              cells: [
                "`n`",
                "`np.var`, `np.std` (default `ddof=0`); `statistics.pvariance`, `pstdev`"
              ]
            },
            {
              label: "Sample (part of a population)",
              cells: [
                "`n - 1`",
                "pandas `var()`, `std()` (default); `np.var(x, ddof=1)`; `statistics.variance`, `stdev`"
              ]
            }
          ],
          note: "Why `n - 1`: the sample mean comes from the same values, so they sit slightly **closer to it** than to the true mean; dividing by `n` would make the variance too small on average. Small data: visible difference; large data: negligible."
        },
        {
          type: "example",
          example: {
            title: "Deviations sum to zero; SD is at least the mean absolute distance",
            lang: "python",
            code: "x = [4, 8, 6, 5, 3, 7]\nmean = sum(x) / len(x)\ndev = [v - mean for v in x]\nprint(dev, sum(dev))\nmad = sum(abs(d) for d in dev) / len(x)\nsd = (sum(d * d for d in dev) / len(x)) ** 0.5\nprint(round(mad, 4), round(sd, 4), sd >= mad)",
            run: "cpython",
            output: {
              kind: "text",
              text: "[-1.5, 2.5, 0.5, -0.5, -2.5, 1.5] 0.0\n1.5 1.7078 True"
            },
            walkthrough: [
              {
                lines: [
                  3,
                  4
                ],
                md: "Deviations from the mean 5.5 cancel out: averaging them says nothing."
              },
              {
                lines: [
                  5,
                  7
                ],
                md: "Mean absolute distance vs population SD on Example 1's data: the squaring makes SD larger."
              }
            ]
          }
        }
      ],
      covers: [
        "Variance and standard deviation"
      ]
    },
    {
      id: "quartiles-iqr",
      heading: "Quartiles and the IQR",
      kicker: "5",
      layout: "two-col",
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "IQR fences on Example 3's data",
            desc: "Quartiles of 12, 14, 15, 15, 16, 17, 18, 19, 20, 21, 22, 60: Q1 = 15.0 and Q3 = 20.25, so IQR = 5.25. Fences at Q1 - 1.5 IQR = 7.125 and Q3 + 1.5 IQR = 28.125. Only 60 lies beyond the high fence.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "lf",
                label: "low fence 7.125",
                sub: "Q1 - 1.5 IQR",
                tone: "warning"
              },
              {
                id: "q1",
                label: "Q1 = 15.0",
                tone: "definition"
              },
              {
                id: "q3",
                label: "Q3 = 20.25",
                sub: "IQR = 5.25",
                tone: "definition"
              },
              {
                id: "hf",
                label: "high fence 28.125",
                sub: "Q3 + 1.5 IQR",
                tone: "warning"
              },
              {
                id: "out",
                label: "60",
                sub: "flagged: look at it",
                tone: "warning",
                shape: "pill"
              }
            ],
            edges: [
              {
                from: "lf",
                to: "q1"
              },
              {
                from: "q1",
                to: "q3",
                label: "middle half"
              },
              {
                from: "q3",
                to: "hf"
              },
              {
                from: "hf",
                to: "out"
              }
            ],
            caption: "Values from Example 3. Q1, Q2 (median), Q3 = 25th, 50th, 75th percentiles; IQR = Q3 - Q1, the width of the middle half."
          }
        },
        {
          type: "callout",
          tone: "warning",
          title: "A convention, not a law",
          md: "The fences **flag** values worth looking at (understand them first, Day 86). Unlike the SD, the IQR is not pulled by extremes."
        }
      ],
      covers: [
        "Quartiles and the IQR"
      ]
    },
    {
      id: "shape-skewness",
      heading: "Shape and skewness",
      kicker: "6",
      layout: "two-col",
      blocks: [
        {
          type: "comparison",
          title: "Skewness: a number for lopsidedness",
          columns: [
            {
              title: "Tail"
            },
            {
              title: "Mean vs median"
            },
            {
              title: "Typical data"
            }
          ],
          rows: [
            {
              label: "0",
              cells: [
                "symmetric",
                "equal",
                "the 1-9 list of Example 4"
              ]
            },
            {
              label: "positive",
              cells: [
                "longer on the right",
                "mean > median",
                "order amounts, salaries, waiting times"
              ]
            },
            {
              label: "negative",
              cells: [
                "longer on the left",
                "mean < median",
                "exam scores most people did well on"
              ]
            }
          ]
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Rough guide: |skew| > 1 strong, 0.5 to 1 moderate. Small samples are noisy: a prompt to **look at a picture**.",
            "pandas `Series.skew()` is sample-corrected; `scipy.stats.skew` defaults to `bias=True` (no correction). With `bias=False` they agree."
          ]
        }
      ],
      covers: [
        "Shape and skewness"
      ]
    },
    {
      id: "histograms",
      heading: "Histograms",
      kicker: "7",
      layout: "wide",
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Histogram",
          md: "Cut the range into **equal-width bins**, count values per bin. Tall bars = dense data. `np.histogram(x, bins=5)` returns **counts, then edges**."
        },
        {
          type: "compare",
          left: {
            title: "bins = 4",
            tone: "definition",
            blocks: [
              {
                type: "table",
                columns: [
                  "bin",
                  "count"
                ],
                rows: [
                  [
                    "2.0-6.8",
                    13
                  ],
                  [
                    "6.8-11.5",
                    4
                  ],
                  [
                    "11.5-16.2",
                    2
                  ],
                  [
                    "16.2-21.0",
                    1
                  ]
                ]
              }
            ]
          },
          right: {
            title: "bins = 8",
            tone: "definition",
            blocks: [
              {
                type: "table",
                columns: [
                  "bin",
                  "count"
                ],
                rows: [
                  [
                    "2.0-4.4",
                    6
                  ],
                  [
                    "4.4-6.8",
                    7
                  ],
                  [
                    "6.8-9.1",
                    4
                  ],
                  [
                    "9.1-11.5",
                    0
                  ],
                  [
                    "11.5-13.9",
                    0
                  ],
                  [
                    "13.9-16.2",
                    2
                  ],
                  [
                    "16.2-18.6",
                    0
                  ],
                  [
                    "18.6-21.0",
                    1
                  ]
                ]
              }
            ]
          },
          verdict: "Counts from Example 5. Too few bins hide the shape, too many make it jagged. Try two or three and look for a **stable** shape."
        }
      ],
      covers: [
        "Histograms"
      ]
    },
    {
      id: "misconception",
      heading: "Misconceptions and why it matters",
      kicker: "8",
      blocks: [
        {
          type: "compare",
          left: {
            title: "Belief",
            tone: "warning",
            blocks: [
              {
                type: "bullets",
                style: "cross",
                items: [
                  "A large SD means bad data.",
                  "SD = average distance from the mean.",
                  "More bins = more accurate."
                ]
              }
            ]
          },
          right: {
            title: "Fact",
            tone: "result",
            blocks: [
              {
                type: "bullets",
                style: "check",
                items: [
                  "It means values differ (product prices should).",
                  "Squaring makes it **at least** the average absolute distance.",
                  "More detailed only; detail can be noise."
                ]
              }
            ]
          }
        },
        {
          type: "callout",
          tone: "result",
          title: "Why it matters",
          md: "Average 50 minutes with SD 1 allows a firm promise; with SD 30 it does not. Quality checks, outlier rules and Day 89's confidence intervals rely on spread."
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
      kicker: "9",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "s.var(); s.std()                  # pandas: ddof=1 (sample)\nnp.var(x, ddof=1); np.std(x, ddof=1)   # NumPy default is ddof=0 (population)\nq1, q3 = s.quantile([0.25, 0.75]); iqr = q3 - q1\ns.skew()                          # sample-corrected skewness\nscipy.stats.skew(x, bias=False)   # same value\ncounts, edges = np.histogram(x, bins=5)",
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
              label: "`s.max() - s.min()`",
              cells: [
                "range"
              ]
            },
            {
              label: "`s.var()`, `s.std()`",
              cells: [
                "sample variance and SD (`n - 1`)"
              ]
            },
            {
              label: "`np.var(x)`, `np.std(x)`",
              cells: [
                "population version (`n`) unless `ddof=1`"
              ]
            },
            {
              label: "`statistics.pvariance`, `variance`",
              cells: [
                "population and sample variance"
              ]
            },
            {
              label: "`s.quantile([0.25, 0.75])`",
              cells: [
                "Q1 and Q3"
              ]
            },
            {
              label: "`s.skew()`",
              cells: [
                "skewness: positive for a long right tail"
              ]
            },
            {
              label: "`np.histogram(x, bins=k)`",
              cells: [
                "counts per bin and the bin edges"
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
      heading: "Example 1: variance and SD by hand",
      kicker: "10",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import statistics\nimport numpy as np\nimport pandas as pd\nx = [4, 8, 6, 5, 3, 7]\nmean = sum(x) / len(x)\nsq = [(v - mean) ** 2 for v in x]\npop_var = sum(sq) / len(x)\nsamp_var = sum(sq) / (len(x) - 1)\nprint(mean, sum(sq), round(pop_var, 4), round(samp_var, 4))\nprint(round(samp_var ** 0.5, 4))\nprint(round(statistics.pvariance(x), 4), round(statistics.variance(x), 4))\nprint(round(float(np.var(x)), 4), round(float(np.var(x, ddof=1)), 4))\nprint(round(pd.Series(x).var(), 4), round(pd.Series(x).std(), 4))",
          annotations: [
            {
              line: 6,
              note: "Squared deviations."
            },
            {
              line: 7,
              note: "Population: ÷ n = 6."
            },
            {
              line: 8,
              note: "Sample: ÷ (n - 1) = 5."
            },
            {
              line: 12,
              note: "NumPy default `ddof=0`, then `ddof=1`."
            },
            {
              line: 13,
              note: "pandas: sample by default."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "5.5 17.5 2.9167 3.5\n1.8708\n2.9167 3.5\n2.9167 3.5\n3.5 1.8708",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5 and SciPy 1.18.1, identical."
        },
        {
          type: "margin",
          md: "17.5 / 6 = 2.9167; 17.5 / 5 = 3.5; √3.5 = 1.8708."
        }
      ],
      covers: [
        "Learn by example",
        "Example 1: Variance and standard deviation by hand"
      ]
    },
    {
      id: "example-2",
      heading: "Example 2: same centre, different spread",
      kicker: "11",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\na = pd.Series([49, 50, 51])\nb = pd.Series([0, 50, 100])\nfor name, s in ((\"a\", a), (\"b\", b)):\n    print(name, s.mean(), s.median(), s.max() - s.min(), round(s.std(), 2))",
          annotations: [
            {
              line: 5,
              note: "mean, median, range, sample SD."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "a 50.0 50.0 2 1.0\nb 50.0 50.0 100 50.0",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5 and SciPy 1.18.1, identical."
        }
      ],
      covers: [
        "Example 2: Same centre, different spread"
      ]
    },
    {
      id: "example-3",
      heading: "Example 3: IQR and fences",
      kicker: "12",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\ns = pd.Series([12, 14, 15, 15, 16, 17, 18, 19, 20, 21, 22, 60])\nq1, q3 = s.quantile([0.25, 0.75])\niqr = q3 - q1\nlow, high = q1 - 1.5 * iqr, q3 + 1.5 * iqr\nprint(q1, q3, iqr)\nprint(low, high)\nprint(s[(s < low) | (s > high)].tolist())\nprint(round(s.std(), 2), round(s[s <= high].std(), 2))",
          annotations: [
            {
              line: 3,
              note: "Q1 and Q3 (linear rule, Day 86)."
            },
            {
              line: 5,
              note: "The two fences."
            },
            {
              line: 8,
              note: "Values outside the fences."
            },
            {
              line: 9,
              note: "SD with and without 60."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "15.0 20.25 5.25\n7.125 28.125\n[60]\n12.71 3.12",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5 and SciPy 1.18.1, identical."
        },
        {
          type: "margin",
          md: "Without 60 the SD drops from 12.71 to 3.12: one value drives the SD. The IQR does not depend on how large 60 is.",
          tone: "warning"
        }
      ],
      covers: [
        "Example 3: IQR and fences"
      ]
    },
    {
      id: "example-4",
      heading: "Example 4: skewness and the mean-median gap",
      kicker: "13",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\nfrom scipy import stats\nright = pd.Series([1, 2, 2, 3, 3, 3, 4, 4, 5, 6, 9, 15])\nsym = pd.Series([1, 2, 3, 4, 5, 6, 7, 8, 9])\nfor name, s in ((\"right\", right), (\"sym\", sym)):\n    print(name, round(s.mean(), 2), s.median(), round(s.skew(), 3))\nprint(round(float(stats.skew(right, bias=False)), 3), round(float(stats.skew(right)), 3))",
          annotations: [
            {
              line: 3,
              note: "Right-skewed list."
            },
            {
              line: 6,
              note: "pandas: sample-corrected."
            },
            {
              line: 7,
              note: "SciPy with `bias=False`, then its default."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "right 4.75 3.5 1.975\nsym 5.0 5.0 0.0\n1.975 1.719",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5 and SciPy 1.18.1, identical."
        },
        {
          type: "dataframe",
          columns: [
            "mean",
            "median",
            "skew"
          ],
          index: [
            "right",
            "sym"
          ],
          rows: [
            [
              4.75,
              3.5,
              1.975
            ],
            [
              5.0,
              5.0,
              0.0
            ]
          ],
          highlight: {
            rows: [
              0
            ],
            tone: "warning"
          },
          caption: "From the output: positive skew and mean > median for the right-skewed list; SciPy's uncorrected default gives 1.719."
        }
      ],
      covers: [
        "Example 4: Skewness and the mean-median gap"
      ]
    },
    {
      id: "example-5",
      heading: "Example 5: a text histogram and the effect of bins",
      kicker: "14",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import numpy as np\nx = [2, 3, 3, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 7, 7, 8, 9, 14, 15, 21]\nfor bins in (4, 8):\n    counts, edges = np.histogram(x, bins=bins)\n    print(\"bins =\", bins)\n    for c, lo, hi in zip(counts, edges[:-1], edges[1:]):\n        print(f\"{lo:5.1f} to {hi:5.1f} | {'#' * int(c)} {int(c)}\")",
          annotations: [
            {
              line: 3,
              note: "Same data, two bin counts."
            },
            {
              line: 4,
              note: "Counts, then edges."
            },
            {
              line: 7,
              note: "One `#` per value."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "bins = 4\n  2.0 to   6.8 | ############# 13\n  6.8 to  11.5 | #### 4\n 11.5 to  16.2 | ## 2\n 16.2 to  21.0 | # 1\nbins = 8\n  2.0 to   4.4 | ###### 6\n  4.4 to   6.8 | ####### 7\n  6.8 to   9.1 | #### 4\n  9.1 to  11.5 |  0\n 11.5 to  13.9 |  0\n 13.9 to  16.2 | ## 2\n 16.2 to  18.6 |  0\n 18.6 to  21.0 | # 1",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5 and SciPy 1.18.1, identical."
        },
        {
          type: "margin",
          md: "4 bins: the first bar holds most data. 8 bins: the peak near 5 and the long right tail show."
        }
      ],
      covers: [
        "Example 5: A text histogram and the effect of bins"
      ]
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "15",
      blocks: [
        {
          type: "comparison",
          title: "Spread at work",
          columns: [
            {
              title: "Measure"
            },
            {
              title: "Signal"
            }
          ],
          rows: [
            {
              label: "Quality control",
              cells: [
                "SD of part lengths per machine",
                "rising SD warns of wear before parts fail"
              ]
            },
            {
              label: "Outlier screening",
              cells: [
                "IQR fences per column after a load",
                "rows outside go to review"
              ]
            },
            {
              label: "Choosing summaries",
              cells: [
                "skewness of order values",
                "report medians and percentiles for skewed columns"
              ]
            },
            {
              label: "Risk (finance)",
              cells: [
                "SD of daily returns",
                "how volatile an asset is"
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
      kicker: "16",
      tone: "result",
      blocks: [
        {
          type: "bullets",
          style: "cross",
          items: [
            "`np.std(x)` vs `df[\"x\"].std()` disagree: NumPy ÷ n, pandas ÷ (n - 1). Pass `ddof=1` to NumPy.",
            "The SD of a very skewed column reported as a typical gap. Add the IQR or percentiles.",
            "Deleting everything outside the fences automatically: fences flag, they do not prove an error.",
            "One histogram, one conclusion: check two bin counts first."
          ],
          tone: "warning"
        },
        {
          type: "glossary",
          items: [
            {
              term: "Sample variance",
              md: "sum of squared deviations ÷ (n - 1)."
            },
            {
              term: "IQR",
              md: "Q3 - Q1; fences at Q1 - 1.5 IQR and Q3 + 1.5 IQR."
            },
            {
              term: "Skew > 0",
              md: "right tail; mean > median."
            },
            {
              term: "`np.histogram`",
              md: "returns counts, then edges."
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
      heading: "Revision task and Day 88 preview",
      kicker: "17",
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "By hand",
              md: "On a later day, without the lesson: 3, 5, 7, 9, 31. Mean, sample SD, IQR (linear rule, Day 86)."
            },
            {
              title: "pandas",
              md: "Confirm each value."
            },
            {
              title: "One sentence",
              md: "Which spread measure would you report, and why?"
            }
          ]
        },
        {
          type: "callout",
          tone: "tip",
          title: "Before Day 88 (probability and the normal distribution)",
          md: "Roll two dice in your head: how many of the 36 outcomes sum to 7? Write the fraction. Coming: probability rules, conditional probability, the bell curve, z-scores."
        }
      ],
      covers: [
        "Revision task",
        "Next-day preparation"
      ]
    }
  ],
  takeaways: [
    "Report a centre and a spread; the same mean can hide very different data.",
    "Variance averages squared deviations; the sample version divides by `n - 1`; the SD is its square root.",
    "pandas `std()` uses `n - 1`; NumPy uses `n` unless `ddof=1`.",
    "IQR = Q3 - Q1 resists extremes; 1.5 × IQR fences flag values to examine.",
    "Skewness is positive for a long right tail, and the mean is then above the median.",
    "Histogram bins are a choice; try more than one."
  ]
});
