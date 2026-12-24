import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d090.md. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d090",
  sourceHash: "a172a3d558eb",
  title: "Day 90: Hypothesis testing, p-values, errors, and choosing your path",
  summary: "How a hypothesis test works (H0 and H1, test statistic, p-value, significance level), what a p-value is not, Type I and II errors, effect size next to p, four tests run by hand and in SciPy, then the common-core review and the Analyst and Engineer paths.",
  author: "TC11",
  status: "published",
  review: {
    content: "passed",
    visual: "passed",
    reviewer: "HX2",
    notes: [
      "lead: fixed common-core compare left tone (warning -> result) per HTC11 [minor].",
      "HX2 re-check: common-core compare left tone is now result, equal to HTC11's right text; one-line change. Gate day:d090 passed; static/PDF dl-fix-2 clean. DOM: dl-fix-2 desktop+mobile scan has bad:[] and overflow 0 for this day in light and dark.",
      "Content passed. Checks: sourceHash matches the printed source; printed day read side by side with the note in full. Every printed `python run` block re-run with ./.venv-daily/bin/python -I (Python 3.14, pandas 2.3.3, NumPy 2.5.5, SciPy 1.18.1, statsmodels): outputs identical, and every printed output appears verbatim in the note. Every annotation and walkthrough line reference checked against its code line: all correct. Gate `handwrittenNotes.test.ts -t \"day:...\"` passed (68/68 for the batch). 1 new example re-run: identical (gap 0.139, significant; interval for b - a 0.083 to 0.194).",
      "Source issue handled correctly: the printed Example 6 says the merge drops order 99; a left merge keeps it with a missing region and dropna removes it. The S15 flow caption says so. Example flows match the code order (clean before merge). Permutation flow and the CI timeline (0 outside 2.86 to 11.89) match the outputs.",
      "Visual: Static check: 0 broken ids, 0 label lines over 24 chars, 0 crowded diagrams. PDF check: 15 pages, every heading and every code first/last line present, no out-of-page text, overlaps or blank pages. DOM scan (lead, qa/tn/daily-common-11-visual-{desktop,mobile}.json, light and dark): status 200, no overflow, switcher present, no empty or clipped SVG, no overlaps, one h1 and no heading skips, no contrast findings, no console errors.",
      "[minor] S7 common-core / B1 compare, left side (\"You can now\") | tone: \"warning\" | tone: \"result\". The left panel lists what the learner can now do, with check bullets, but has the same warning tone as the \"Not yet\" panel, so the colour contradicts the content."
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
            "State H0 and H1 for a two-group question; say what a p-value is and is not.",
            "Run a permutation test, a one-sample t-test, a Welch two-sample t-test and a two-proportion z-test, by hand and with SciPy or statsmodels.",
            "Explain Type I and Type II errors, the significance level, and statistical vs practical significance.",
            "Review the common core and choose between the Data Analyst and Data Engineer paths."
          ]
        }
      ],
      covers: [
        "Objectives"
      ]
    },
    {
      id: "the-question",
      heading: "The question a test answers",
      kicker: "2",
      layout: "two-col",
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Hypothesis test",
          md: "North spends 52 on average, south 47. Real, or chance when the groups are really the same? A test judges whether the data are **surprising enough under \"nothing is going on\"** to give that assumption up (sample means vary: Day 89)."
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The logic of a hypothesis test",
            desc: "Write the null hypothesis H0 and the alternative H1 before looking at results. Assume H0 is true. Turn the data into a test statistic, the gap relative to the noise. The p-value is the probability, under H0, of a result at least this extreme. If p is below alpha, reject H0; otherwise fail to reject H0, which is not proof that H0 is true.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              {
                id: "h",
                label: "write H0 and H1",
                sub: "before seeing results",
                tone: "definition"
              },
              {
                id: "a",
                label: "assume H0 is true",
                sub: "no-effect world"
              },
              {
                id: "t",
                label: "test statistic",
                sub: "gap ÷ noise",
                tone: "definition"
              },
              {
                id: "p",
                label: "p-value",
                sub: "P(this extreme | H0)",
                tone: "definition"
              },
              {
                id: "d",
                label: "p < alpha?",
                shape: "diamond"
              },
              {
                id: "r",
                label: "reject H0",
                tone: "result",
                shape: "pill"
              },
              {
                id: "f",
                label: "fail to reject H0",
                sub: "not proof of H0",
                tone: "warning",
                shape: "pill"
              }
            ],
            edges: [
              {
                from: "h",
                to: "a"
              },
              {
                from: "a",
                to: "t",
                label: "compute"
              },
              {
                from: "t",
                to: "p"
              },
              {
                from: "p",
                to: "d"
              },
              {
                from: "d",
                to: "r",
                label: "yes"
              },
              {
                from: "d",
                to: "f",
                label: "no"
              }
            ]
          }
        },
        {
          type: "comparison",
          title: "Null and alternative",
          columns: [
            {
              title: "Says"
            },
            {
              title: "Example"
            }
          ],
          rows: [
            {
              label: "H0 (null)",
              cells: [
                "no effect",
                "same mean spend; new page converts at the old rate"
              ]
            },
            {
              label: "H1, two-sided",
              cells: [
                "a difference either way",
                "the means differ"
              ]
            },
            {
              label: "H1, one-sided",
              cells: [
                "a difference in one direction",
                "the new page converts better"
              ]
            }
          ]
        }
      ],
      covers: [
        "Understand",
        "The question a hypothesis test answers",
        "Null and alternative"
      ]
    },
    {
      id: "p-value",
      heading: "The test statistic and the p-value",
      kicker: "3",
      layout: "wide",
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "p-value",
          md: "The probability, **calculated assuming H0 is true**, of a result at least as extreme as the one observed. For two means the t statistic = difference in means ÷ its standard error; large |t| = gap large compared with chance."
        },
        {
          type: "compare",
          left: {
            title: "A p-value is",
            tone: "result",
            blocks: [
              {
                type: "bullets",
                style: "check",
                items: [
                  "P(data this extreme or more | H0)",
                  "p = 0.03: with truly no difference, a gap this large or larger in about 3% of repeated samples"
                ]
              }
            ]
          },
          right: {
            title: "A p-value is not",
            tone: "warning",
            blocks: [
              {
                type: "bullets",
                style: "cross",
                items: [
                  "P(H0 is true)",
                  "P(the result was \"due to chance\")",
                  "the size or importance of the effect",
                  "a verdict on the study design"
                ]
              }
            ]
          }
        }
      ],
      covers: [
        "The test statistic and the p-value"
      ]
    },
    {
      id: "significance-level",
      heading: "Deciding: the significance level",
      kicker: "4",
      blocks: [
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Pick **alpha** before the test, commonly 0.05.",
            "p < alpha → **reject H0**; otherwise **fail to reject H0** (not proof that H0 is true).",
            "0.05 is a convention: p = 0.049 and p = 0.051 carry almost the same evidence."
          ]
        }
      ],
      covers: [
        "Deciding: the significance level"
      ]
    },
    {
      id: "two-errors",
      heading: "Two kinds of error",
      kicker: "5",
      layout: "two-col",
      blocks: [
        {
          type: "comparison",
          title: "Decision against truth",
          rowHeader: "Decision",
          columns: [
            {
              title: "H0 true"
            },
            {
              title: "H0 false"
            }
          ],
          rows: [
            {
              label: "Reject H0",
              cells: [
                "**Type I** error: false alarm (rate alpha)",
                "correct: power"
              ]
            },
            {
              label: "Fail to reject",
              cells: [
                "correct",
                "**Type II** error: a miss"
              ]
            }
          ]
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Power = 1 - Type II rate; grows with a larger sample and a bigger real effect.",
            "At alpha 0.05 a true null is rejected in about 5% of tests (Example 5: 0.05).",
            "Twenty tests of true nulls give on average **one** false positive: reporting only the significant ones misleads."
          ]
        }
      ],
      covers: [
        "Two kinds of error"
      ]
    },
    {
      id: "practical-significance",
      heading: "Statistical versus practical significance",
      kicker: "6",
      layout: "two-col",
      blocks: [
        {
          type: "callout",
          tone: "warning",
          title: "Significant is not important",
          md: "With enough data a tiny gap becomes significant: 0.10 in average spend with a million customers may be worthless. Report the **effect size with an interval** next to p, then judge."
        },
        {
          type: "example",
          example: {
            title: "A tiny gap, a million customers each",
            lang: "python",
            code: "import numpy as np\nfrom scipy import stats\nrng = np.random.default_rng(1)\na = rng.normal(50.00, 20, size=1_000_000)\nb = rng.normal(50.10, 20, size=1_000_000)\nres = stats.ttest_ind(a, b, equal_var=False)\nci = res.confidence_interval(0.95)\nprint(round(float(b.mean() - a.mean()), 3), res.pvalue < 0.05)\nprint(round(float(-ci.high), 3), round(float(-ci.low), 3))",
            run: "cpython",
            output: {
              kind: "text",
              text: "0.139 True\n0.083 0.194"
            },
            walkthrough: [
              {
                lines: [
                  3,
                  5
                ],
                md: "Simulated spend: true means 50.00 and 50.10, SD 20, a million customers per group (seeded)."
              },
              {
                lines: [
                  8,
                  8
                ],
                md: "The observed gap, 0.139 (true gap 0.10), is statistically significant..."
              },
              {
                lines: [
                  9,
                  9
                ],
                md: "...and the interval for b - a shows how small it is. Judge whether that matters."
              }
            ]
          }
        }
      ],
      covers: [
        "Statistical versus practical significance"
      ]
    },
    {
      id: "which-test",
      heading: "Which test, and its assumptions",
      kicker: "7",
      blocks: [
        {
          type: "comparison",
          title: "Three tests",
          columns: [
            {
              title: "Compares"
            },
            {
              title: "Assumes"
            }
          ],
          rows: [
            {
              label: "Welch two-sample t-test",
              cells: [
                "two means",
                "independent observations, roughly normal means (CLT); **not** equal variances"
              ]
            },
            {
              label: "Permutation test",
              cells: [
                "a gap between groups",
                "less: shuffle labels many times, count shuffled gaps ≥ the real one"
              ]
            },
            {
              label: "z-test for proportions",
              cells: [
                "two rates, e.g. conversion",
                "large enough counts"
              ]
            }
          ]
        },
        {
          type: "callout",
          tone: "warning",
          title: "No test repairs a biased sample",
          md: "Bias like Day 89's cannot be removed by any p-value."
        }
      ],
      covers: [
        "Which test, and its assumptions"
      ]
    },
    {
      id: "common-core",
      heading: "Review of the common core",
      kicker: "8",
      layout: "wide",
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "Days 1 to 90: six blocks of skill",
            desc: "Python fundamentals and intermediate Python, Days 1 to 30: values, control flow, functions, files, errors, modules and Git. SQL, Days 31 to 60: SELECT, filters, joins, aggregation, subqueries, CTEs, window functions and query plans. Testing, Days 61 and 62: pytest. NumPy and pandas, Days 63 to 85: arrays, selecting, cleaning, groupby, merge, reshaping, time series and a cleaning project. Statistics, Days 86 to 90: summaries, spread, probability, sampling and testing.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "py",
                label: "Days 1-30",
                sub: "Python, Git"
              },
              {
                id: "sql",
                label: "Days 31-60",
                sub: "SQL to query plans"
              },
              {
                id: "test",
                label: "Days 61-62",
                sub: "pytest"
              },
              {
                id: "pd",
                label: "Days 63-85",
                sub: "NumPy and pandas"
              },
              {
                id: "st",
                label: "Days 86-90",
                sub: "statistics",
                tone: "result"
              }
            ],
            edges: [
              {
                from: "py",
                to: "sql"
              },
              {
                from: "sql",
                to: "test"
              },
              {
                from: "test",
                to: "pd"
              },
              {
                from: "pd",
                to: "st"
              }
            ],
            caption: "The lesson counts six blocks: Python fundamentals and intermediate Python are two."
          }
        },
        {
          type: "compare",
          left: {
            title: "You can now",
            tone: "result",
            blocks: [
              {
                type: "bullets",
                style: "check",
                items: [
                  "load a messy table, clean it",
                  "summarise it, test a difference"
                ]
              }
            ]
          },
          right: {
            title: "Not yet",
            tone: "warning",
            blocks: [
              {
                type: "bullets",
                style: "cross",
                items: [
                  "visualisations, models",
                  "production pipelines, real servers"
                ]
              }
            ]
          },
          verdict: "A foundation, not a finished skill set."
        }
      ],
      covers: [
        "Review of the common core"
      ]
    },
    {
      id: "paths",
      heading: "The two paths (Days 91 to 180)",
      kicker: "9",
      layout: "wide",
      blocks: [
        {
          type: "compare",
          left: {
            title: "Data Analyst: data into decisions",
            tone: "definition",
            blocks: [
              {
                type: "bullets",
                style: "arrow",
                items: [
                  "Excel: workbooks, formulas, lookups, PivotTables, Power Query",
                  "statistics for analysts, EDA",
                  "Matplotlib, Seaborn, Plotly",
                  "Power BI: models, DAX, dashboards",
                  "storytelling, business analytics",
                  "SQL + Python prep, interviews, capstone"
                ]
              }
            ]
          },
          right: {
            title: "Data Engineer: data that can be trusted",
            tone: "advanced",
            blocks: [
              {
                type: "bullets",
                style: "arrow",
                items: [
                  "Python + PostgreSQL, CSV/Excel ingestion",
                  "REST APIs: auth, pagination, rate limits, retries",
                  "ETL, incremental loads, upserts, idempotency",
                  "data quality, warehousing (star schemas)",
                  "Linux, containers, Airflow, Spark",
                  "interviews, end-to-end pipeline capstone"
                ]
              }
            ]
          },
          verdict: "Neither is better. Both use the same SQL and Python, and both end with a capstone you can show."
        },
        {
          type: "comparison",
          title: "What each path feels like",
          columns: [
            {
              title: "Analyst"
            },
            {
              title: "Engineer"
            }
          ],
          rows: [
            {
              label: "More of",
              cells: [
                "communication, domain questions, does the analysis answer the question",
                "unattended code, failure handling, reading logs"
              ]
            },
            {
              label: "Not in the browser",
              cells: [
                "Excel, Power Query, DAX, Power BI: formulas taught, graded pandas/SQL versions, exercises in the real tool",
                "PostgreSQL servers, Airflow, Spark, Docker: code shown, stand-ins (SQLite, plain Python) run, install notes"
              ]
            },
            {
              label: "Choose if you like",
              cells: [
                "explaining findings, charts, business meaning",
                "systems that run correctly every night, errors, table design"
              ]
            }
          ]
        }
      ],
      covers: [
        "The Data Analyst path (Days 91 to 180)",
        "The Data Engineer path (Days 91 to 180)",
        "How to choose"
      ]
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "10",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "from scipy import stats\nstats.ttest_1samp(x, popmean=mu0)              # one sample against a value\nstats.ttest_ind(a, b, equal_var=False)         # Welch two-sample t-test\nstats.t.sf(abs(t), df) * 2                     # two-sided p-value from t\nfrom statsmodels.stats.proportion import proportions_ztest\nproportions_ztest([k1, k2], [n1, n2])          # two-proportion z-test",
          caption: "Reference card from the lesson (not a program: `x`, `a`, `b`, `mu0`, `k1`... are placeholders)."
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
              label: "`stats.ttest_1samp(x, mu0)`",
              cells: [
                "t statistic and two-sided p-value"
              ]
            },
            {
              label: "`stats.ttest_ind(a, b, equal_var=False)`",
              cells: [
                "Welch t statistic and p-value"
              ]
            },
            {
              label: "`stats.t.sf(t, df)`",
              cells: [
                "upper tail probability of the t distribution"
              ]
            },
            {
              label: "`proportions_ztest(counts, nobs)`",
              cells: [
                "z statistic and two-sided p-value"
              ]
            },
            {
              label: "`alpha`",
              cells: [
                "the significance level chosen before the test"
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
      heading: "Example 1: a permutation test",
      kicker: "11",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import numpy as np\nfrom scipy import stats\na = np.array([52, 55, 61, 58, 49, 63, 57, 60], dtype=float)\nb = np.array([47, 50, 53, 45, 52, 48, 55, 46], dtype=float)\nobs = a.mean() - b.mean()\npooled = np.concatenate([a, b])\nrng = np.random.default_rng(7)\ncount = 0\nruns = 5000\nfor _ in range(runs):\n    order = np.argsort(rng.random(len(pooled)))\n    diff = pooled[order[:8]].mean() - pooled[order[8:]].mean()\n    if abs(diff) >= abs(obs):\n        count += 1\np_perm = count / runs\nt, p = stats.ttest_ind(a, b, equal_var=False)\nprint(round(float(obs), 2), round(p_perm, 3), round(float(p), 3))\nprint(abs(p_perm - p) < 0.02)",
          annotations: [
            {
              line: 5,
              note: "Observed gap of the means."
            },
            {
              line: 6,
              note: "Pool both groups: labels no longer matter under H0."
            },
            {
              line: 11,
              note: "Shuffle: random order of the 16 values."
            },
            {
              line: 12,
              note: "First 8 vs last 8 = relabelled groups."
            },
            {
              line: 15,
              note: "Share of shuffles at least as extreme."
            },
            {
              line: 16,
              note: "Welch test for comparison."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "7.38 0.005 0.004\nTrue",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5, SciPy 1.18.1 and statsmodels, identical."
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Permutation test: shuffle the labels, count extreme gaps",
            desc: "The observed gap between the group means is 7.38. Under H0 the labels do not matter, so the 16 values are pooled, shuffled and split into two groups of 8, 5,000 times. The p-value is the share of shuffles whose absolute gap is at least 7.38: about 0.005, close to the Welch test's 0.004.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "obs",
                label: "observed gap 7.38",
                tone: "definition"
              },
              {
                id: "pool",
                label: "pool 16 values",
                sub: "labels removed"
              },
              {
                id: "shuf",
                label: "shuffle, split 8 / 8",
                sub: "5,000 times"
              },
              {
                id: "cmp",
                label: "|shuffled| ≥ 7.38?",
                shape: "diamond"
              },
              {
                id: "p",
                label: "p ≈ 0.005",
                sub: "Welch: 0.004",
                tone: "result",
                shape: "pill"
              }
            ],
            edges: [
              {
                from: "obs",
                to: "pool"
              },
              {
                from: "pool",
                to: "shuf"
              },
              {
                from: "shuf",
                to: "cmp",
                label: "each run"
              },
              {
                from: "cmp",
                to: "p",
                label: "share of yes"
              }
            ],
            caption: "Values from the lesson's output."
          }
        }
      ],
      covers: [
        "Learn by example",
        "Example 1: A permutation test"
      ]
    },
    {
      id: "example-2",
      heading: "Example 2: one-sample t-test",
      kicker: "12",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import numpy as np\nfrom scipy import stats\nx = np.array([498.0, 502.5, 497.0, 499.5, 496.5, 498.5, 500.5, 497.5, 499.0, 496.0])\nn = len(x)\nt = (x.mean() - 500) / (x.std(ddof=1) / np.sqrt(n))\np = 2 * stats.t.sf(abs(t), n - 1)\nprint(round(float(t), 3), round(float(p), 4))\nr = stats.ttest_1samp(x, popmean=500)\nprint(round(float(r.statistic), 3), round(float(r.pvalue), 4))\nprint(\"reject H0\" if p < 0.05 else \"fail to reject H0\")",
          annotations: [
            {
              line: 5,
              note: "t = (mean - 500) / (s / sqrt(n))."
            },
            {
              line: 6,
              note: "Two-sided p from the t tail, n - 1 df."
            },
            {
              line: 8,
              note: "SciPy's one-call version."
            },
            {
              line: 10,
              note: "Decide at alpha 0.05."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "-2.405 0.0395\n-2.405 0.0395\nreject H0",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5, SciPy 1.18.1 and statsmodels, identical."
        },
        {
          type: "margin",
          md: "Target 500 ml. t = -2.405, p = 0.0395 < 0.05: the mean fill is below 500 by an unusual amount: reject H0."
        }
      ],
      covers: [
        "Example 2: One-sample t-test, by hand and with SciPy"
      ]
    },
    {
      id: "example-3",
      heading: "Example 3: Welch test with an effect size",
      kicker: "13",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\nfrom scipy import stats\nd = pd.DataFrame({\n    \"region\": [\"N\"] * 8 + [\"S\"] * 8,\n    \"spend\": [52, 55, 61, 58, 49, 63, 57, 60, 47, 50, 53, 45, 52, 48, 55, 46],\n})\na = d.loc[d[\"region\"] == \"N\", \"spend\"]\nb = d.loc[d[\"region\"] == \"S\", \"spend\"]\nres = stats.ttest_ind(a, b, equal_var=False)\nci = res.confidence_interval(0.95)\nprint(round(a.mean() - b.mean(), 2))\nprint(round(float(res.statistic), 3), round(float(res.pvalue), 4), res.pvalue < 0.05)\nprint(round(float(ci.low), 2), round(float(ci.high), 2))",
          annotations: [
            {
              line: 9,
              note: "Welch: no equal-variance assumption."
            },
            {
              line: 10,
              note: "95% CI for the difference from the result."
            },
            {
              line: 11,
              note: "Effect size: the gap itself."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "7.38\n3.527 0.0037 True\n2.86 11.89",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5, SciPy 1.18.1 and statsmodels, identical."
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "95% interval for N - S excludes 0",
            desc: "The 95% confidence interval for the difference in mean spend between north and south runs from 2.86 to 11.89, around the observed gap of 7.38. It does not contain 0, consistent with p = 0.0037, and it shows the size of the plausible gap.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "z",
                label: "0",
                sub: "no difference",
                tone: "warning"
              },
              {
                id: "lo",
                label: "2.86"
              },
              {
                id: "gap",
                label: "7.38",
                sub: "observed gap",
                tone: "result"
              },
              {
                id: "hi",
                label: "11.89"
              }
            ],
            edges: [
              {
                from: "z",
                to: "lo",
                label: "0 is outside",
                style: "dashed"
              },
              {
                from: "lo",
                to: "gap"
              },
              {
                from: "gap",
                to: "hi"
              }
            ],
            caption: "Values from the lesson's output: p = 0.0037."
          }
        }
      ],
      covers: [
        "Example 3: Welch test with an effect size"
      ]
    },
    {
      id: "example-4",
      heading: "Example 4: comparing two proportions",
      kicker: "14",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import math\nfrom scipy import stats\nfrom statsmodels.stats.proportion import proportions_ztest\nk = [90, 120]\nn = [1000, 1000]\np1, p2 = k[0] / n[0], k[1] / n[1]\npool = sum(k) / sum(n)\nse = math.sqrt(pool * (1 - pool) * (1 / n[0] + 1 / n[1]))\nz = (p1 - p2) / se\np = 2 * stats.norm.sf(abs(z))\nprint(round(z, 3), round(p, 4))\nz2, p2v = proportions_ztest(k, n)\nprint(round(float(z2), 3), round(float(p2v), 4))",
          annotations: [
            {
              line: 7,
              note: "Pooled rate under H0: 210 / 2000."
            },
            {
              line: 8,
              note: "SE of the difference from the pooled rate."
            },
            {
              line: 10,
              note: "Two-sided p from the normal tail."
            },
            {
              line: 12,
              note: "statsmodels agrees."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "-2.188 0.0287\n-2.188 0.0287",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5, SciPy 1.18.1 and statsmodels, identical."
        },
        {
          type: "margin",
          md: "9% vs 12%: p = 0.0287 < 0.05, so a gap this size would be unusual if the pages converted equally."
        }
      ],
      covers: [
        "Example 4: Comparing two proportions"
      ]
    },
    {
      id: "example-5",
      heading: "Example 5: how often a true null is rejected",
      kicker: "15",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import numpy as np\nfrom scipy import stats\npop = ((np.arange(10000) % 100) + 1) ** 2 / 100\nrng = np.random.default_rng(7)\nrejects = 0\ntests = 1000\nfor _ in range(tests):\n    a = pop[rng.integers(0, len(pop), size=30)]\n    b = pop[rng.integers(0, len(pop), size=30)]\n    if stats.ttest_ind(a, b, equal_var=False).pvalue < 0.05:\n        rejects += 1\nprint(rejects / tests)\nprint(0.03 < rejects / tests < 0.07)",
          annotations: [
            {
              line: 8,
              note: "Both samples from the same population: H0 true."
            },
            {
              line: 10,
              note: "A \"significant\" result is a false alarm."
            },
            {
              line: 12,
              note: "Type I rate."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "0.05\nTrue",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5, SciPy 1.18.1 and statsmodels, identical."
        },
        {
          type: "margin",
          md: "About 5%: report only the 1 significant test of 20 and you report noise.",
          tone: "warning"
        }
      ],
      covers: [
        "Example 5: How often does a true null get rejected?"
      ]
    },
    {
      id: "example-6",
      heading: "Example 6: a small end-to-end check of the core",
      kicker: "16",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\nfrom scipy import stats\ncustomers = pd.DataFrame({\"customer_id\": list(range(1, 13)), \"region\": [\"N\", \"S\"] * 6})\norders = pd.DataFrame({\n    \"customer_id\": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 99],\n    \"amount\": [\"52\", \"47\", \"61\", \"50\", \"49\", \"45\", \"57\", \"52\", \"63\", \"48\", \"58\", \"46\", \"55\", \"$55\", \"70\"],\n})\norders[\"amount\"] = pd.to_numeric(orders[\"amount\"].str.replace(\"$\", \"\", regex=False), errors=\"coerce\")\nm = orders.merge(customers, on=\"customer_id\", how=\"left\", validate=\"many_to_one\")\nprint(\"unmatched orders:\", m[\"region\"].isna().sum())\nm = m.dropna(subset=[\"region\"])\nsummary = m.groupby(\"region\").agg(orders=(\"amount\", \"size\"), mean=(\"amount\", \"mean\")).round(2)\nprint(summary.to_string())\nres = stats.ttest_ind(m.loc[m[\"region\"] == \"N\", \"amount\"], m.loc[m[\"region\"] == \"S\", \"amount\"], equal_var=False)\nprint(round(float(res.statistic), 3), round(float(res.pvalue), 4))",
          annotations: [
            {
              line: 5,
              note: "Customer 99 does not exist."
            },
            {
              line: 6,
              note: "Amounts as text, one with `$`."
            },
            {
              line: 8,
              note: "Clean: strip `$`, convert."
            },
            {
              line: 9,
              note: "Left merge, guard: many orders to one customer."
            },
            {
              line: 10,
              note: "Report unmatched before dropping."
            },
            {
              line: 11,
              note: "Drop the unmatched order."
            },
            {
              line: 12,
              note: "Named aggregation per region."
            },
            {
              line: 14,
              note: "Welch test N vs S."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "unmatched orders: 1\n        orders   mean\nregion               \nN            7  56.43\nS            7  49.00\n3.248 0.0078",
          caption: "Output shown in the lesson; re-run with Python 3.14, pandas 2.3.3, NumPy 2.5.5, SciPy 1.18.1 and statsmodels, identical."
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One flow through the core",
            desc: "Amounts are cleaned (the dollar sign removed, text converted to numbers), orders are left-merged to customers with a many-to-one guard, the one order of unknown customer 99 is reported and then dropped, the regions are summarised with named aggregation (N 7 orders, mean 56.43; S 7 orders, mean 49.00), and a Welch test gives t 3.248 and p 0.0078.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              {
                id: "clean",
                label: "clean amounts",
                sub: "\"$55\" to 55.0"
              },
              {
                id: "merge",
                label: "left merge",
                sub: "validate many_to_one",
                tone: "definition"
              },
              {
                id: "check",
                label: "1 unmatched order",
                sub: "customer 99",
                tone: "warning"
              },
              {
                id: "drop",
                label: "dropna(region)"
              },
              {
                id: "agg",
                label: "groupby region",
                sub: "N 56.43 vs S 49.00"
              },
              {
                id: "test",
                label: "Welch test",
                sub: "t 3.248, p 0.0078",
                tone: "result"
              }
            ],
            edges: [
              {
                from: "clean",
                to: "merge"
              },
              {
                from: "merge",
                to: "check",
                label: "report"
              },
              {
                from: "check",
                to: "drop"
              },
              {
                from: "drop",
                to: "agg"
              },
              {
                from: "agg",
                to: "test"
              }
            ],
            caption: "Values from the lesson's output. The left merge **keeps** order 99 with a missing region; `dropna` removes it. With 7 orders per region a real analysis would add the interval and check how customers were chosen."
          }
        }
      ],
      covers: [
        "Example 6: A small end-to-end check of the core"
      ]
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "17",
      blocks: [
        {
          type: "comparison",
          title: "Tests at work",
          columns: [
            {
              title: "Test"
            },
            {
              title: "Reported"
            }
          ],
          rows: [
            {
              label: "A/B tests",
              cells: [
                "two-proportion test",
                "rates, difference and p-value together"
              ]
            },
            {
              label: "Quality control",
              cells: [
                "one-sample t-test against the target (Ex. 2)",
                "before adjusting the machine"
              ]
            },
            {
              label: "Pipeline monitoring",
              cells: [
                "today's column vs last week's",
                "changes unlikely under \"nothing changed\""
              ]
            },
            {
              label: "Career planning",
              cells: [
                "the two path descriptions",
                "the 90 days that match the work you want"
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
      kicker: "18",
      tone: "result",
      blocks: [
        {
          type: "bullets",
          style: "cross",
          items: [
            "\"p = 0.03\" read as \"97% chance the effect is real\": it only describes the data under H0.",
            "\"No difference\" from p = 0.20 with a tiny sample: the test may have lacked power.",
            "Many comparisons, only the one below 0.05 reported.",
            "A pooled SE for two proportions in the Welch formula, or no `equal_var=False` for means with different spreads.",
            "A significant result from a biased sample trusted: a test does not fix bias."
          ],
          tone: "warning"
        },
        {
          type: "glossary",
          items: [
            {
              term: "H0 / H1",
              md: "no effect / the claim. Reject if p < alpha."
            },
            {
              term: "One-sample t",
              md: "t = (mean - mu0) / (s / sqrt(n)); two-sided p = `2 * t.sf(abs(t), n - 1)`."
            },
            {
              term: "Errors",
              md: "Type I = false alarm; Type II = miss; power = 1 - Type II rate."
            },
            {
              term: "Welch",
              md: "`ttest_ind(a, b, equal_var=False)`."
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
      heading: "Revision task and Day 91",
      kicker: "19",
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "Build",
              md: "On a later day, without the lesson: two groups of ten numbers with different means; state H0 and H1 in words."
            },
            {
              title: "Test",
              md: "A Welch test and a permutation test with a seeded generator; print both p-values."
            },
            {
              title: "Write",
              md: "Two sentences: what the p-value means, and what you would still want to know before acting."
            },
            {
              title: "Check",
              md: "The two p-values are within 0.03 of each other."
            }
          ]
        },
        {
          type: "compare",
          left: {
            title: "Analyst Day 91",
            tone: "definition",
            blocks: [
              {
                type: "prose",
                md: "Excel workbooks, tables, formatting: structured tables, named ranges, data-entry hygiene."
              }
            ]
          },
          right: {
            title: "Engineer Day 91",
            tone: "advanced",
            blocks: [
              {
                type: "prose",
                md: "Python to PostgreSQL: psycopg, SQLAlchemy engines, connection handling, credentials."
              }
            ]
          },
          verdict: "To prepare: reread both path descriptions; write the five topics you most want to be able to do in three months."
        }
      ],
      covers: [
        "Revision task",
        "Next-day preparation"
      ]
    }
  ],
  takeaways: [
    "Set H0 and H1 before the test. p = P(data at least this extreme | H0), not P(H0 is true).",
    "Reject H0 when p < alpha; failing to reject is not proof of no effect.",
    "Type I = false alarm (rate alpha); Type II = a miss (fewer with more data); many tests produce false positives.",
    "Report the effect size and an interval next to the p-value.",
    "The common core is a foundation: the analyst path builds communication and reporting, the engineer path reliable pipelines."
  ]
});
