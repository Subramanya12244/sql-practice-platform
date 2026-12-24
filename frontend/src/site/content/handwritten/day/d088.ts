import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d088.md. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d088",
  sourceHash: "ffabf00906d3",
  title: "Day 88: Probability, conditional probability, the normal distribution and z-scores",
  summary: "Probability by counting equally likely outcomes, the complement, addition and multiplication rules, conditional probability from a table of counts, the normal distribution with cdf and ppf, and z-scores across scales.",
  author: "TC11",
  status: "published",
  review: {
    content: "passed",
    visual: "passed",
    reviewer: "HTC11",
    notes: [
      "Content passed. Checks: sourceHash matches the printed source; printed day read side by side with the note in full. Every printed `python run` block re-run with ./.venv-daily/bin/python -I (Python 3.14, pandas 2.3.3, NumPy 2.5.5, SciPy 1.18.1, statsmodels): outputs identical, and every printed output appears verbatim in the note. Every annotation and walkthrough line reference checked against its code line: all correct. Gate `handwrittenNotes.test.ts -t \"day:...\"` passed (68/68 for the batch). 1 new example re-run: identical (norm.cdf(85) 1.0 vs 0.9332 with loc/scale; 1016 hits of p = 0.001 in 1,000,000 seeded rows).",
      "Source issue handled correctly: the printed Example 5 says no student passes 1.5, but A's math_z is 1.75; the code checks only essay_z. The annotation (line 11) and the dataframe caption say so. The count table (20/80 = 0.25, 50/140 = 0.357, 20/50 = 0.4) and the probability timeline (0 < 1/6 < 0.25 < 3/6 < 1) are correct.",
      "Visual passed. Static check: 0 broken ids, 0 label lines over 24 chars, 0 crowded diagrams. PDF check: 12 pages, every heading and every code first/last line present, no out-of-page text, overlaps or blank pages. DOM scan (lead, qa/tn/daily-common-11-visual-{desktop,mobile}.json, light and dark): status 200, no overflow, switcher present, no empty or clipped SVG, no overlaps, one h1 and no heading skips, no contrast findings, no console errors."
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
            "Compute probabilities by counting equally likely outcomes; use the complement, addition and multiplication rules.",
            "Calculate a conditional probability from a table of counts; test whether two events are independent.",
            "Use the normal distribution: the 68-95-99.7 rule, areas with `scipy.stats.norm`, percentile cut-offs.",
            "Convert values to z-scores to compare scales and flag unusual values."
          ]
        }
      ],
      covers: [
        "Objectives"
      ]
    },
    {
      id: "probability",
      heading: "Probability as a number between 0 and 1",
      kicker: "2",
      layout: "two-col",
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "The probability scale",
            desc: "Probability runs from 0 (impossible) to 1 (certain). A 4 on a fair die is 1/6; 0.25 happens in about one quarter of many repeats; an even number on a die is 3/6.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "p0",
                label: "0",
                sub: "impossible",
                tone: "warning"
              },
              {
                id: "p16",
                label: "1/6",
                sub: "a 4 on a fair die"
              },
              {
                id: "p25",
                label: "0.25",
                sub: "1 in 4 repeats"
              },
              {
                id: "p50",
                label: "3/6",
                sub: "even number"
              },
              {
                id: "p1",
                label: "1",
                sub: "certain",
                tone: "result"
              }
            ],
            edges: [
              {
                from: "p0",
                to: "p16"
              },
              {
                from: "p16",
                to: "p25"
              },
              {
                from: "p25",
                to: "p50"
              },
              {
                from: "p50",
                to: "p1"
              }
            ],
            caption: "Equally likely outcomes: P(event) = favourable outcomes ÷ all outcomes."
          }
        },
        {
          type: "callout",
          tone: "definition",
          title: "Event",
          md: "A set of outcomes, e.g. \"the sum of two dice is 7\": 6 of the 36 equally likely pairs → 6/36 = **1/6**. Listing outcomes with a short program checks a probability found by reasoning."
        },
        {
          type: "callout",
          tone: "warning",
          title: "Gambler's fallacy",
          md: "A probability describes **many repeats**, not the next one. After five heads a fair coin is still 50-50; it is not \"due\" a tail."
        }
      ],
      covers: [
        "Understand",
        "Probability as a number between 0 and 1"
      ]
    },
    {
      id: "rules",
      heading: "The rules",
      kicker: "3",
      blocks: [
        {
          type: "comparison",
          title: "Three rules",
          columns: [
            {
              title: "Formula"
            },
            {
              title: "Example"
            }
          ],
          rows: [
            {
              label: "Complement",
              cells: [
                "P(not A) = 1 - P(A)",
                "at least one six in two dice: 1 - (5/6)(5/6) = 11/36"
              ]
            },
            {
              label: "Addition",
              cells: [
                "P(A or B) = P(A) + P(B) - P(A and B)",
                "subtract the overlap; mutually exclusive → overlap 0"
              ]
            },
            {
              label: "Multiplication (independent)",
              cells: [
                "P(A and B) = P(A) × P(B)",
                "two separate coin tosses: 1/4"
              ]
            }
          ]
        },
        {
          type: "callout",
          tone: "warning",
          title: "Independence is an assumption",
          md: "Check it, do not default to it: \"customer is in the UK\" and \"order is returned\" may be linked."
        }
      ],
      covers: [
        "The rules"
      ]
    },
    {
      id: "conditional",
      heading: "Conditional probability",
      kicker: "4",
      layout: "two-col",
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "P(A | B), \"A given B\"",
          md: "Restrict to the cases where B is true: **P(A | B) = P(A and B) / P(B)**. Rearranged: P(A and B) = P(B) × P(A | B). Independent exactly when P(A | B) = P(A)."
        },
        {
          type: "dataframe",
          columns: [
            "kept",
            "returned",
            "total"
          ],
          index: [
            "UK",
            "US",
            "all"
          ],
          rows: [
            [
              60,
              20,
              80
            ],
            [
              30,
              30,
              60
            ],
            [
              90,
              50,
              140
            ]
          ],
          highlight: {
            cells: [
              [
                0,
                1
              ]
            ],
            tone: "result"
          },
          caption: "Counts from Example 2. P(returned | UK) = 20 / 80 = **0.25**; P(returned) = 50 / 140 = **0.357**: not independent."
        },
        {
          type: "compare",
          left: {
            title: "P(returned | UK) = 20/80 = 0.25",
            tone: "definition",
            blocks: [
              {
                type: "prose",
                md: "Of all **UK** orders, which share is returned?"
              }
            ]
          },
          right: {
            title: "P(UK | returned) = 20/50 = 0.4",
            tone: "definition",
            blocks: [
              {
                type: "prose",
                md: "Of all **returned** orders, which share is UK?"
              }
            ]
          },
          verdict: "Same 20 orders, different denominators: never swap them."
        }
      ],
      covers: [
        "Conditional probability"
      ]
    },
    {
      id: "normal",
      heading: "The normal distribution",
      kicker: "5",
      layout: "two-col",
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "The 68-95-99.7 rule of the bell curve",
            desc: "A normal distribution is symmetric about its mean and fully described by the mean and standard deviation. About 68% of values lie within one standard deviation of the mean, 95% within two and 99.7% within three. Example 4 confirms 0.6827, 0.9545 and 0.9973 with norm.cdf.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "mu",
                label: "mean ± 1 SD",
                sub: "about 68%",
                tone: "result"
              },
              {
                id: "two",
                label: "mean ± 2 SD",
                sub: "about 95%",
                tone: "definition"
              },
              {
                id: "three",
                label: "mean ± 3 SD",
                sub: "about 99.7%",
                tone: "advanced"
              },
              {
                id: "bell",
                label: "normal curve",
                sub: "mean and SD say it all",
                shape: "pill"
              }
            ],
            edges: [
              {
                from: "bell",
                to: "mu"
              },
              {
                from: "bell",
                to: "two"
              },
              {
                from: "bell",
                to: "three"
              }
            ],
            caption: "Example 4 checks: 0.6827, 0.9545, 0.9973."
          }
        },
        {
          type: "glossary",
          items: [
            {
              term: "Area = probability",
              md: "For a continuous variable P(exactly one value) = 0."
            },
            {
              term: "`norm.cdf(x, loc=mean, scale=sd)`",
              md: "area to the **left** of `x`: P(X ≤ x)."
            },
            {
              term: "`norm.ppf(p)`",
              md: "percent point function, the inverse: the value below which a share `p` lies."
            }
          ]
        },
        {
          type: "callout",
          tone: "warning",
          title: "A model, not a fact",
          md: "Order amounts and waiting times are skewed (Day 87), not normal. Look at a histogram and the skewness first."
        }
      ],
      covers: [
        "The normal distribution"
      ]
    },
    {
      id: "z-scores",
      heading: "Z-scores",
      kicker: "6",
      layout: "two-col",
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "z = (x - mean) / sd",
          md: "Standard deviations above (+) or below (-) the mean. Units disappear, so scales compare."
        },
        {
          type: "comparison",
          title: "Who did better relative to the class?",
          columns: [
            {
              title: "Score"
            },
            {
              title: "Mean"
            },
            {
              title: "SD"
            },
            {
              title: "z"
            }
          ],
          rows: [
            {
              label: "Exam 1",
              cells: [
                "78",
                "70",
                "4",
                "**2**"
              ],
              verdict: "good"
            },
            {
              label: "Exam 2",
              cells: [
                "85",
                "75",
                "10",
                "1"
              ]
            }
          ],
          note: "The lower raw score is the stronger result."
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Roughly normal data: |z| > 2 for about 5% of values, |z| > 3 for about 0.3%: a common flag.",
            "Mean and SD are pulled by outliers: on skewed data the IQR rule (Day 87) is more robust."
          ]
        }
      ],
      covers: [
        "Z-scores"
      ]
    },
    {
      id: "misconception",
      heading: "Misconceptions and why it matters",
      kicker: "7",
      layout: "wide",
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
                  "Unlikely means impossible (or the reverse).",
                  "The normal curve fits any column; |z| = 3 is a law."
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
                  "P = 0.001 in a million independent rows: about a thousand times.",
                  "Only roughly symmetric, bell-shaped columns; 3 is a convention."
                ]
              }
            ]
          }
        },
        {
          type: "example",
          example: {
            title: "Two common mistakes, run",
            lang: "python",
            code: "import numpy as np\nfrom scipy.stats import norm\nprint(round(norm.cdf(85), 4), round(norm.cdf(85, loc=70, scale=10), 4))\nrng = np.random.default_rng(0)\nhits = (rng.random(1_000_000) < 0.001).sum()\nprint(int(hits))",
            run: "cpython",
            output: {
              kind: "text",
              text: "1.0 0.9332\n1016"
            },
            walkthrough: [
              {
                lines: [
                  3,
                  3
                ],
                md: "Without `loc` and `scale` the answer is for the standard normal: almost 1. With them: 0.9332."
              },
              {
                lines: [
                  4,
                  6
                ],
                md: "An event of probability 0.001 in a million independent rows: about a thousand hits (seeded run)."
              }
            ]
          }
        },
        {
          type: "callout",
          tone: "result",
          title: "Why it matters",
          md: "Fraud rules, quality limits and A/B tests are probability statements; Day 89's intervals and Day 90's tests build on the normal curve. Confusing P(positive test | disease) with P(disease | positive test) is one of the commonest errors."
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
          code: "from itertools import product\noutcomes = list(product(range(1, 7), repeat=2))      # all 36 pairs\nfrom fractions import Fraction\nFraction(6, 36)                                      # exact: 1/6\nfrom scipy.stats import norm\nnorm.cdf(x, loc=mean, scale=sd)                      # P(X <= x)\nnorm.ppf(0.975)                                      # value with 97.5% below it\nz = (s - s.mean()) / s.std()                         # z-scores in pandas",
          caption: "Reference card from the lesson (not a program: `x`, `mean`, `sd`, `s` are placeholders)."
        },
        {
          type: "comparison",
          title: "Ideas and calls",
          rowHeader: "Idea",
          columns: [
            {
              title: "Formula or call"
            }
          ],
          rows: [
            {
              label: "Complement",
              cells: [
                "`1 - P(A)`"
              ]
            },
            {
              label: "Addition",
              cells: [
                "`P(A) + P(B) - P(A and B)`"
              ]
            },
            {
              label: "Independent multiplication",
              cells: [
                "`P(A) * P(B)`"
              ]
            },
            {
              label: "Conditional",
              cells: [
                "`P(A and B) / P(B)`"
              ]
            },
            {
              label: "`norm.cdf(x, loc, scale)`",
              cells: [
                "area to the left of `x`"
              ]
            },
            {
              label: "`norm.ppf(p)`",
              cells: [
                "the value below which a share `p` lies"
              ]
            },
            {
              label: "z-score",
              cells: [
                "`(x - mean) / sd`"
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
      heading: "Example 1: counting outcomes of two dice",
      kicker: "9",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "from fractions import Fraction\nfrom itertools import product\nrolls = list(product(range(1, 7), repeat=2))\ndef p(event):\n    return Fraction(sum(1 for r in rolls if event(r)), len(rolls))\nseven = p(lambda r: r[0] + r[1] == 7)\nsome_six = p(lambda r: 6 in r)\nno_six = p(lambda r: 6 not in r)\nbig = p(lambda r: r[0] + r[1] >= 10)\nboth = p(lambda r: 6 in r and r[0] + r[1] >= 10)\neither = p(lambda r: 6 in r or r[0] + r[1] >= 10)\nprint(seven, some_six, no_six, some_six == 1 - no_six)\nprint(big, both, either, either == some_six + big - both)",
          annotations: [
            {
              line: 3,
              note: "All 36 (first, second) pairs."
            },
            {
              line: 5,
              note: "Exact fraction: favourable ÷ all."
            },
            {
              line: 10,
              note: "Overlap: a six **and** sum ≥ 10."
            },
            {
              line: 12,
              note: "Complement rule check."
            },
            {
              line: 13,
              note: "Addition rule check."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "1/6 11/36 25/36 True\n1/6 5/36 1/3 True",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5 and SciPy 1.18.1, identical."
        },
        {
          type: "margin",
          md: "11/36 + 6/36 - 5/36 = 12/36 = 1/3.",
          tone: "result"
        }
      ],
      covers: [
        "Learn by example",
        "Example 1: Counting outcomes of two dice"
      ]
    },
    {
      id: "example-2",
      heading: "Example 2: conditional probability and independence",
      kicker: "10",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\ncounts = {(\"UK\", \"returned\"): 20, (\"UK\", \"kept\"): 60, (\"US\", \"returned\"): 30, (\"US\", \"kept\"): 30}\ntotal = sum(counts.values())\nuk = counts[(\"UK\", \"returned\")] + counts[(\"UK\", \"kept\")]\nreturned = counts[(\"UK\", \"returned\")] + counts[(\"US\", \"returned\")]\np_ret = returned / total\np_ret_given_uk = counts[(\"UK\", \"returned\")] / uk\np_uk_given_ret = counts[(\"UK\", \"returned\")] / returned\nprint(round(p_ret, 3), round(p_ret_given_uk, 3), round(p_uk_given_ret, 3))\nprint(\"independent:\", abs(p_ret - p_ret_given_uk) < 1e-9)\nprint(round(uk / total * p_ret_given_uk, 3) == round(counts[(\"UK\", \"returned\")] / total, 3))\nrows = [c for c, n in counts.items() for _ in range(n)]\ndf = pd.DataFrame(rows, columns=[\"country\", \"status\"])\nprint(pd.crosstab(df[\"country\"], df[\"status\"], normalize=\"index\").round(3).to_string())",
          annotations: [
            {
              line: 2,
              note: "The table of counts."
            },
            {
              line: 7,
              note: "P(returned | UK): divide by UK orders."
            },
            {
              line: 8,
              note: "P(UK | returned): divide by returned orders."
            },
            {
              line: 11,
              note: "General multiplication rule check."
            },
            {
              line: 14,
              note: "Day 82's crosstab: row shares = conditionals."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "0.357 0.25 0.4\nindependent: False\nTrue\nstatus   kept  returned\ncountry                \nUK       0.75      0.25\nUS       0.50      0.50",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5 and SciPy 1.18.1, identical."
        }
      ],
      covers: [
        "Example 2: Conditional probability and independence"
      ]
    },
    {
      id: "example-3",
      heading: "Example 3: checking a probability by simulation",
      kicker: "11",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import numpy as np\nrng = np.random.default_rng(7)\ndice = rng.integers(1, 7, size=(100000, 2))\nest = (dice.sum(axis=1) == 7).mean()\nprint(round(est, 2), round(1 / 6, 2))\nprint(abs(est - 1 / 6) < 0.01)",
          annotations: [
            {
              line: 2,
              note: "Seeded: the run repeats exactly."
            },
            {
              line: 4,
              note: "Share of rolls summing to 7."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "0.17 0.17\nTrue",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5 and SciPy 1.18.1, identical."
        },
        {
          type: "margin",
          md: "Another seed gives a slightly different estimate: that is what \"estimate\" means. Exact value 1/6."
        }
      ],
      covers: [
        "Example 3: Checking a probability by simulation"
      ]
    },
    {
      id: "example-4",
      heading: "Example 4: the normal distribution",
      kicker: "12",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "from scipy.stats import norm\nfor k in (1, 2, 3):\n    print(k, round(norm.cdf(k) - norm.cdf(-k), 4))\nprint(round(norm.ppf(0.975), 3))\nprint(round(1 - norm.cdf(85, loc=70, scale=10), 4))\nprint(round(norm.ppf(0.9, loc=70, scale=10), 2))",
          annotations: [
            {
              line: 3,
              note: "Area between -k and +k SD."
            },
            {
              line: 4,
              note: "z with 97.5% below it: 1.96."
            },
            {
              line: 5,
              note: "Share above 85 when mean 70, SD 10."
            },
            {
              line: 6,
              note: "Score with 90% below it."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "1 0.6827\n2 0.9545\n3 0.9973\n1.96\n0.0668\n82.82",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5 and SciPy 1.18.1, identical."
        },
        {
          type: "margin",
          md: "85 is z = 1.5: about 6.7% score more. The top 10% score above about 82.8."
        }
      ],
      covers: [
        "Example 4: The normal distribution"
      ]
    },
    {
      id: "example-5",
      heading: "Example 5: z-scores across two scales",
      kicker: "13",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\nexams = pd.DataFrame({\n    \"student\": list(\"ABCDEF\"),\n    \"math\": [78, 70, 66, 72, 68, 66],\n    \"essay\": [85, 60, 72, 90, 55, 88],\n})\nfor col in (\"math\", \"essay\"):\n    exams[col + \"_z\"] = ((exams[col] - exams[col].mean()) / exams[col].std()).round(2)\nprint(exams[[\"student\", \"math_z\", \"essay_z\"]].to_string(index=False))\nbest_math = exams.loc[exams[\"math_z\"].idxmax(), \"student\"]\nprint(best_math, exams.loc[exams[\"essay_z\"].abs() > 1.5, \"student\"].tolist())",
          annotations: [
            {
              line: 8,
              note: "Same formula per column (pandas sample SD)."
            },
            {
              line: 10,
              note: "Highest math z."
            },
            {
              line: 11,
              note: "Flags only the **essay** column: no |essay_z| > 1.5."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "student  math_z  essay_z\n      A    1.75     0.67\n      B    0.00    -1.00\n      C   -0.88    -0.20\n      D    0.44     1.00\n      E   -0.44    -1.33\n      F   -0.88     0.87\nA []",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5 and SciPy 1.18.1, identical."
        },
        {
          type: "dataframe",
          columns: [
            "math_z",
            "essay_z"
          ],
          index: [
            "A",
            "B",
            "C",
            "D",
            "E",
            "F"
          ],
          rows: [
            [
              1.75,
              0.67
            ],
            [
              0.0,
              -1.0
            ],
            [
              -0.88,
              -0.2
            ],
            [
              0.44,
              1.0
            ],
            [
              -0.44,
              -1.33
            ],
            [
              -0.88,
              0.87
            ]
          ],
          highlight: {
            cells: [
              [
                0,
                0
              ]
            ],
            tone: "result"
          },
          caption: "From the output: A has the highest math z. The flag checks only `essay_z`, where no |z| exceeds 1.5, so the list is empty; A's math z of 1.75 is above 1.5 but is not checked."
        }
      ],
      covers: [
        "Example 5: Z-scores across two scales"
      ]
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      blocks: [
        {
          type: "comparison",
          title: "Probability at work",
          columns: [
            {
              title: "Tool"
            },
            {
              title: "Use"
            }
          ],
          rows: [
            {
              label: "Fraud and anomaly flags",
              cells: [
                "z-score within a customer's history > 3",
                "transaction goes to review"
              ]
            },
            {
              label: "Service targets",
              cells: [
                "`norm.ppf(0.95)` on roughly normal response times",
                "a limit 95% of tickets meet"
              ]
            },
            {
              label: "Conditional risks",
              cells: [
                "P(returned | UK) next to P(returned | US)",
                "instead of one overall return rate"
              ]
            },
            {
              label: "Fair comparison",
              cells: [
                "z-scores",
                "tests or branches ranked on one scale"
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
            "Multiplying probabilities of events that are not independent: check with a table of counts first.",
            "`norm.cdf(x)` without `loc` and `scale` for data not centred at 0 with spread 1: that is the standard normal.",
            "Reading P(A | B) as P(B | A). Say \"of all B, which share is A\".",
            "Expecting 95% within two SD on a skewed column: check histogram and skewness."
          ],
          tone: "warning"
        },
        {
          type: "glossary",
          items: [
            {
              term: "Complement / addition",
              md: "`1 - P`; `P(A) + P(B) - P(A and B)`."
            },
            {
              term: "Conditional",
              md: "`P(A and B) / P(B)`."
            },
            {
              term: "cdf / ppf",
              md: "`norm.cdf` area to the left; `norm.ppf` its inverse."
            },
            {
              term: "z",
              md: "(x - mean) / sd."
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
      heading: "Revision task and Day 89 preview",
      kicker: "16",
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "Dice",
              md: "On a later day, without the lesson: list the 36 outcomes; with `Fraction`, P(sum ≤ 4) and P(sum ≤ 4 | at least one die shows 1)."
            },
            {
              title: "Normal",
              md: "`norm.cdf`: share of a normal variable (mean 100, SD 15) below 85."
            },
            {
              title: "Check",
              md: "It matches the share below z = -1."
            }
          ]
        },
        {
          type: "callout",
          tone: "tip",
          title: "Before Day 89 (sampling and confidence intervals)",
          md: "How would you estimate the average of 1 million orders from only 100? What could go wrong with how you pick the 100? Coming: standard error, central limit theorem, intervals."
        }
      ],
      covers: [
        "Revision task",
        "Next-day preparation"
      ]
    }
  ],
  takeaways: [
    "Probability = favourable ÷ equally likely outcomes, between 0 and 1.",
    "Complement for \"at least one\"; addition minus the overlap; multiply only independent events.",
    "P(A | B) = P(A and B) / P(B); it is not P(B | A).",
    "Normal: mean and SD; 68% within 1, 95% within 2, 99.7% within 3.",
    "A z-score counts SDs from the mean and puts different scales on one footing."
  ]
});
