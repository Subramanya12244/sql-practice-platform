import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d089.md. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d089",
  sourceHash: "ef82709eb13d",
  title: "Day 89: Sampling, standard error, the central limit theorem and confidence intervals",
  summary: "Populations and samples, why random sampling beats size against bias, the standard error s / sqrt(n), the central limit theorem shown by seeded simulation, and confidence intervals for a mean and a proportion read correctly.",
  author: "TC11",
  status: "published",
  review: {
    content: "passed",
    visual: "passed",
    reviewer: "HTC11",
    notes: [
      "Content passed. Checks: sourceHash matches the printed source; printed day read side by side with the note in full. Every printed `python run` block re-run with ./.venv-daily/bin/python -I (Python 3.14, pandas 2.3.3, NumPy 2.5.5, SciPy 1.18.1, statsmodels): outputs identical, and every printed output appears verbatim in the note. Every annotation and walkthrough line reference checked against its code line: all correct. Gate `handwrittenNotes.test.ts -t \"day:...\"` passed (68/68 for the batch). 2 new examples re-run: identical (sorted prefixes 0.01, 0.38, 8.59 vs 33.84; SE 6.0, 3.0, 1.5 for n 25, 100, 400).",
      "The CLT comparison = Example 3 output; the CI timeline 23.5 < 33.84 < 42.42 = Example 4. The margin note \"rng.integers samples with replacement, df.sample (default) without\" is a correct addition. The population formula callout matches the code.",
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
            "Tell a population from a sample; show how a biased sampling method gives a wrong estimate.",
            "Calculate the standard error of a mean; explain why it shrinks as the sample grows.",
            "Demonstrate the central limit theorem with a seeded simulation; say what it does and does not promise.",
            "Build and interpret a confidence interval for a mean and for a proportion."
          ]
        }
      ],
      covers: [
        "Objectives"
      ]
    },
    {
      id: "population-and-sample",
      heading: "Population and sample",
      kicker: "2",
      layout: "wide",
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A statistic from the sample estimates the population's parameter",
            desc: "The population is the complete group, for example all one million orders; a number computed on all of it, such as its mean, is a parameter: fixed but usually unknown. A sample is drawn from the population; the same number computed on it is a statistic: known, but different from sample to sample. The statistic is used to estimate the parameter.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "pop",
                label: "population",
                sub: "all 1 million orders",
                shape: "db"
              },
              {
                id: "par",
                label: "parameter",
                sub: "fixed, usually unknown",
                tone: "definition"
              },
              {
                id: "smp",
                label: "sample",
                sub: "the part you observe",
                shape: "doc"
              },
              {
                id: "st",
                label: "statistic",
                sub: "known, varies by sample",
                tone: "result"
              }
            ],
            edges: [
              {
                from: "pop",
                to: "par",
                label: "computed on all"
              },
              {
                from: "pop",
                to: "smp",
                label: "draw"
              },
              {
                from: "smp",
                to: "st",
                label: "computed on sample"
              },
              {
                from: "st",
                to: "par",
                label: "estimates",
                style: "dashed"
              }
            ],
            caption: "We sample because measuring everything is too slow or expensive, or the population includes future values."
          }
        }
      ],
      covers: [
        "Understand",
        "Population and sample"
      ]
    },
    {
      id: "choosing-a-sample",
      heading: "How a sample is chosen",
      kicker: "3",
      layout: "wide",
      blocks: [
        {
          type: "compare",
          left: {
            title: "Biased",
            tone: "warning",
            blocks: [
              {
                type: "bullets",
                style: "cross",
                items: [
                  "first 100 rows of a table sorted by amount",
                  "only customers who answered an email"
                ]
              },
              {
                type: "prose",
                md: "Differs from the population **in a consistent direction**. More data does not fix it."
              }
            ]
          },
          right: {
            title: "Simple random sample",
            tone: "result",
            blocks: [
              {
                type: "bullets",
                style: "check",
                items: [
                  "every member has the same chance",
                  "picks do not depend on each other"
                ]
              },
              {
                type: "prose",
                md: "`df.sample(n=100, random_state=7)`; the examples draw row positions with a seeded `rng.integers`."
              }
            ]
          },
          verdict: "How the sample is chosen matters more than its size."
        },
        {
          type: "example",
          example: {
            title: "More biased rows stay biased",
            lang: "python",
            code: "import numpy as np\npop = ((np.arange(10000) % 100) + 1) ** 2 / 100\npop_sorted = np.sort(pop)\nfor n in (100, 1000, 5000):\n    print(n, round(pop_sorted[:n].mean(), 2))\nprint(round(pop.mean(), 2))",
            run: "cpython",
            output: {
              kind: "text",
              text: "100 0.01\n1000 0.38\n5000 8.59\n33.84"
            },
            walkthrough: [
              {
                lines: [
                  3,
                  5
                ],
                md: "The first n rows of the sorted table: 50 times more biased rows are still far below the population mean."
              },
              {
                lines: [
                  6,
                  6
                ],
                md: "The population mean, 33.84."
              }
            ]
          }
        },
        {
          type: "margin",
          md: "`rng.integers` picks positions **with** replacement; `df.sample` (default) without. With 10,000 rows the difference is tiny."
        }
      ],
      covers: [
        "How a sample is chosen"
      ]
    },
    {
      id: "standard-error",
      heading: "Sampling variation and the standard error",
      kicker: "4",
      layout: "two-col",
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Standard error (SE) of a mean",
          md: "The standard deviation of the sample mean across repeated samples: **SE = s / sqrt(n)**, with s the sample SD (`n - 1`, Day 87)."
        },
        {
          type: "compare",
          left: {
            title: "SD, s",
            tone: "definition",
            blocks: [
              {
                type: "prose",
                md: "How **individual values** vary."
              }
            ]
          },
          right: {
            title: "Standard error",
            tone: "result",
            blocks: [
              {
                type: "prose",
                md: "How the **mean** would vary from sample to sample: always smaller."
              }
            ]
          }
        },
        {
          type: "example",
          example: {
            title: "Four times the data halves the standard error",
            lang: "python",
            code: "import math\ns = 30.0\nfor n in (25, 100, 400):\n    print(n, s / math.sqrt(n))",
            run: "cpython",
            output: {
              kind: "text",
              text: "25 6.0\n100 3.0\n400 1.5"
            },
            walkthrough: [
              {
                lines: [
                  3,
                  4
                ],
                md: "s / sqrt(n) with s = 30: each fourfold n halves the error."
              }
            ]
          }
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "Larger n → smaller SE, but only as the square root: halve the error with **four times** the data.",
            "More variable population → larger SE for the same n."
          ]
        }
      ],
      covers: [
        "Sampling variation and the standard error"
      ]
    },
    {
      id: "clt",
      heading: "The central limit theorem",
      kicker: "5",
      layout: "two-col",
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Central limit theorem: skewed values, bell-shaped means",
            desc: "From a skewed population with skewness 0.63 and mean 33.84, many random samples of size n are drawn and each is averaged. The sample means are approximately normal, centred at the population mean with spread sigma over the square root of n. The approximation improves as n grows.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "pop",
                label: "skewed population",
                sub: "skew 0.63, mean 33.84",
                tone: "warning",
                shape: "db"
              },
              {
                id: "draw",
                label: "many samples of size n",
                tone: "definition"
              },
              {
                id: "means",
                label: "their means",
                sub: "≈ normal",
                tone: "result"
              },
              {
                id: "spread",
                label: "centre ≈ 33.8",
                sub: "spread = σ / sqrt(n)",
                tone: "result"
              }
            ],
            edges: [
              {
                from: "pop",
                to: "draw",
                label: "random draws"
              },
              {
                from: "draw",
                to: "means",
                label: "average each"
              },
              {
                from: "means",
                to: "spread",
                label: "described by"
              }
            ],
            caption: "Needs a finite mean and SD. Values from Example 3."
          }
        },
        {
          type: "comparison",
          title: "Example 3: 2,000 sample means per n",
          columns: [
            {
              title: "mean of means"
            },
            {
              title: "SD of means"
            },
            {
              title: "σ / sqrt(n)"
            },
            {
              title: "skew of means"
            }
          ],
          rows: [
            {
              label: "n = 10",
              cells: [
                "33.7",
                "9.3",
                "9.5",
                "0.16"
              ]
            },
            {
              label: "n = 40",
              cells: [
                "33.9",
                "4.8",
                "4.8",
                "0.09"
              ]
            },
            {
              label: "n = 160",
              cells: [
                "33.8",
                "2.4",
                "2.4",
                "0.11"
              ]
            }
          ],
          note: "From the lesson's output. Quadrupling n halves the spread; skew stays well below the population's 0.63."
        },
        {
          type: "callout",
          tone: "warning",
          title: "What it does not promise",
          md: "Strongly skewed data may need a few dozen or more per sample. **Single values stay skewed**; only averages become bell-shaped."
        }
      ],
      covers: [
        "The central limit theorem"
      ]
    },
    {
      id: "confidence-intervals",
      heading: "Confidence intervals",
      kicker: "6",
      layout: "two-col",
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "95% interval for a mean",
          md: "**mean ± t × s / sqrt(n)**, with t from the t distribution with `n - 1` degrees of freedom: wider than normal for small n, approaching 1.96. `stats.t.ppf(0.975, n - 1)`; or `stats.t.interval(0.95, n - 1, loc=mean, scale=se)`."
        },
        {
          type: "compare",
          left: {
            title: "Wrong readings",
            tone: "warning",
            blocks: [
              {
                type: "bullets",
                style: "cross",
                items: [
                  "\"95% probability the mean is in **this** interval.\"",
                  "\"95% of the data lie in the interval.\" (that range is much wider)"
                ]
              }
            ]
          },
          right: {
            title: "Right reading",
            tone: "result",
            blocks: [
              {
                type: "bullets",
                style: "check",
                items: [
                  "Repeat the sampling many times: about 95% of the intervals contain the true mean.",
                  "For one interval, the mean is in or out; you do not know which."
                ]
              }
            ]
          },
          verdict: "\"95%\" describes the **method** (Example 5 measures 0.952)."
        },
        {
          type: "comparison",
          title: "What widens the interval",
          columns: [
            {
              title: "Effect"
            }
          ],
          rows: [
            {
              label: "Higher confidence level",
              cells: [
                "wider"
              ]
            },
            {
              label: "Smaller sample",
              cells: [
                "wider"
              ]
            },
            {
              label: "More variable data",
              cells: [
                "wider"
              ]
            }
          ]
        },
        {
          type: "callout",
          tone: "definition",
          title: "Proportion interval",
          md: "SE = **sqrt(p(1 - p) / n)**; 95% interval p ± 1.96 × SE. Works when n × p and n × (1 - p) are both at least about 10."
        }
      ],
      covers: [
        "Confidence intervals"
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
            title: "Belief",
            tone: "warning",
            blocks: [
              {
                type: "bullets",
                style: "cross",
                items: [
                  "A bigger sample is always better.",
                  "A CI says where most values lie.",
                  "95% is the probability for my interval."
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
                  "It reduces random error, **not bias**.",
                  "It says where the population **mean** plausibly is.",
                  "95% is a property of the method."
                ]
              }
            ]
          }
        },
        {
          type: "prose",
          md: "Almost every reported number comes from a sample (surveys, a month estimating a year, A/B tests). An interval tells the reader how much to trust it; the SE tells you how large a sample to collect."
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
          code: "df.sample(n=100, random_state=7)              # random rows\nse = s.std() / np.sqrt(len(s))                # standard error of the mean\nstats.sem(s)                                  # same value\nstats.t.ppf(0.975, df=len(s) - 1)             # critical value for 95%\nstats.t.interval(0.95, len(s) - 1, loc=s.mean(), scale=se)\np_hat = k / n; se_p = np.sqrt(p_hat * (1 - p_hat) / n)",
          caption: "Reference card from the lesson (not a program: `df`, `s`, `k`, `n` are placeholders)."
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
              label: "Standard error of a mean",
              cells: [
                "`s / sqrt(n)`"
              ]
            },
            {
              label: "`stats.sem(x)`",
              cells: [
                "standard error with `n - 1`"
              ]
            },
            {
              label: "95% critical value, `n - 1` df",
              cells: [
                "`stats.t.ppf(0.975, n - 1)`"
              ]
            },
            {
              label: "Confidence interval for a mean",
              cells: [
                "`mean ± t * se`"
              ]
            },
            {
              label: "`stats.t.interval(0.95, df, loc, scale)`",
              cells: [
                "the interval directly"
              ]
            },
            {
              label: "Proportion interval",
              cells: [
                "`p ± 1.96 * sqrt(p(1 - p) / n)`"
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
      heading: "Example 1: a biased sample and a random sample",
      kicker: "9",
      layout: "two-col",
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "The examples' population",
          md: "10,000 made-up order values from 0.01 to 100: `((i % 100) + 1) ** 2 / 100`, the ranks 1-100 squared and divided by 100, repeated. Most values small, a few large: right skew about 0.63. Mean known: 33.84."
        },
        {
          type: "code",
          lang: "python",
          code: "import numpy as np\nimport pandas as pd\nfrom scipy import stats\npop = ((np.arange(10000) % 100) + 1) ** 2 / 100\nrng = np.random.default_rng(7)\nprint(round(pop.mean(), 2), round(pop.std(), 2))\npop_sorted = np.sort(pop)\nfirst100 = pop_sorted[:100]\nrandom100 = pop_sorted[rng.integers(0, len(pop_sorted), size=100)]\nprint(round(first100.mean(), 2))\nprint(round(random100.mean(), 2))",
          annotations: [
            {
              line: 4,
              note: "The made-up population."
            },
            {
              line: 5,
              note: "Seeded generator: repeatable."
            },
            {
              line: 8,
              note: "Biased: the 100 smallest."
            },
            {
              line: 9,
              note: "Random positions."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "33.84 30.09\n0.01\n37.66",
          caption: "Output shown in the lesson; re-run with Python 3.14, NumPy 2.5.5 and SciPy 1.18.1, identical."
        },
        {
          type: "margin",
          md: "First 100 sorted: 0.01, far below 33.84. Random 100: 37.66, much closer but not exact.",
          tone: "warning"
        }
      ],
      covers: [
        "Learn by example",
        "Example 1: A biased sample and a random sample"
      ]
    },
    {
      id: "example-2",
      heading: "Example 2: standard error of one sample",
      kicker: "10",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import numpy as np\nimport pandas as pd\nfrom scipy import stats\npop = ((np.arange(10000) % 100) + 1) ** 2 / 100\nrng = np.random.default_rng(7)\nsample = pop[rng.integers(0, len(pop), size=50)]\nn = len(sample)\ns = sample.std(ddof=1)\nse = s / np.sqrt(n)\nprint(round(sample.mean(), 2), round(s, 2), round(se, 2))\nprint(round(float(stats.sem(sample)), 2))",
          annotations: [
            {
              line: 6,
              note: "50 random values."
            },
            {
              line: 8,
              note: "Sample SD (`ddof=1`)."
            },
            {
              line: 9,
              note: "SE = s / sqrt(n)."
            },
            {
              line: 11,
              note: "SciPy's `sem` agrees."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "31.42 27.45 3.88\n3.88",
          caption: "Output shown in the lesson; re-run with Python 3.14, NumPy 2.5.5 and SciPy 1.18.1, identical."
        },
        {
          type: "margin",
          md: "SE 3.88 vs SD 27.45: averaging 50 values smooths individual variation."
        }
      ],
      covers: [
        "Example 2: Standard error of one sample"
      ]
    },
    {
      id: "example-3",
      heading: "Example 3: the central limit theorem",
      kicker: "11",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import numpy as np\nimport pandas as pd\nfrom scipy import stats\npop = ((np.arange(10000) % 100) + 1) ** 2 / 100\nrng = np.random.default_rng(7)\nsigma = pop.std()\nprint(\"population skew\", round(float(stats.skew(pop)), 2))\nfor n in (10, 40, 160):\n    means = np.array([pop[rng.integers(0, len(pop), size=n)].mean() for _ in range(2000)])\n    print(n, round(means.mean(), 1), round(means.std(), 1), round(sigma / np.sqrt(n), 1), round(float(stats.skew(means)), 2))",
          annotations: [
            {
              line: 6,
              note: "σ of the population (`ddof=0`)."
            },
            {
              line: 9,
              note: "2,000 sample means of size n."
            },
            {
              line: 10,
              note: "Mean of means, their SD, σ/√n, their skew."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "population skew 0.63\n10 33.7 9.3 9.5 0.16\n40 33.9 4.8 4.8 0.09\n160 33.8 2.4 2.4 0.11",
          caption: "Output shown in the lesson; re-run with Python 3.14, NumPy 2.5.5 and SciPy 1.18.1, identical."
        }
      ],
      covers: [
        "Example 3: The central limit theorem"
      ]
    },
    {
      id: "example-4",
      heading: "Example 4: confidence intervals for a mean and a proportion",
      kicker: "12",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import numpy as np\nimport pandas as pd\nfrom scipy import stats\npop = ((np.arange(10000) % 100) + 1) ** 2 / 100\nrng = np.random.default_rng(7)\nsample = pop[rng.integers(0, len(pop), size=40)]\nn = len(sample)\nse = sample.std(ddof=1) / np.sqrt(n)\nt_crit = stats.t.ppf(0.975, n - 1)\nlow, high = sample.mean() - t_crit * se, sample.mean() + t_crit * se\nprint(round(float(t_crit), 3), round(float(low), 2), round(float(high), 2))\nlo2, hi2 = stats.t.interval(0.95, n - 1, loc=sample.mean(), scale=se)\nprint(round(float(lo2), 2), round(float(hi2), 2), low < pop.mean() < high)\nk, m = 120, 400\np = k / m\nse_p = np.sqrt(p * (1 - p) / m)\nprint(round(p - 1.96 * se_p, 3), round(p + 1.96 * se_p, 3))",
          annotations: [
            {
              line: 9,
              note: "t critical value, 39 df."
            },
            {
              line: 10,
              note: "The interval by hand."
            },
            {
              line: 12,
              note: "SciPy builds the same interval."
            },
            {
              line: 14,
              note: "120 renewals of 400: p = 0.30."
            },
            {
              line: 16,
              note: "Normal-approximation SE."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "2.023 23.5 42.42\n23.5 42.42 True\n0.255 0.345",
          caption: "Output shown in the lesson; re-run with Python 3.14, NumPy 2.5.5 and SciPy 1.18.1, identical."
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "95% interval for the mean, n = 40",
            desc: "The interval from Example 4 runs from 23.5 to 42.42 and contains the true population mean 33.84 (the code prints True). The t critical value for 39 degrees of freedom is 2.023, a little above 1.96.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "lo",
                label: "23.5",
                sub: "low limit",
                tone: "definition"
              },
              {
                id: "mu",
                label: "33.84",
                sub: "true mean: inside",
                tone: "result"
              },
              {
                id: "hi",
                label: "42.42",
                sub: "high limit",
                tone: "definition"
              }
            ],
            edges: [
              {
                from: "lo",
                to: "mu"
              },
              {
                from: "mu",
                to: "hi"
              }
            ],
            caption: "From the output: t = 2.023. Renewal rate 30%: interval about 25.5% to 34.5%."
          }
        }
      ],
      covers: [
        "Example 4: Confidence intervals for a mean and a proportion"
      ]
    },
    {
      id: "example-5",
      heading: "Example 5: what \"95% confident\" means",
      kicker: "13",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import numpy as np\nimport pandas as pd\nfrom scipy import stats\npop = ((np.arange(10000) % 100) + 1) ** 2 / 100\nrng = np.random.default_rng(7)\nhits = 0\ntrials = 1000\nfor _ in range(trials):\n    sample = pop[rng.integers(0, len(pop), size=40)]\n    se = sample.std(ddof=1) / np.sqrt(40)\n    t_crit = stats.t.ppf(0.975, 39)\n    if sample.mean() - t_crit * se <= pop.mean() <= sample.mean() + t_crit * se:\n        hits += 1\nprint(hits / trials)\nprint(0.92 < hits / trials < 0.98)",
          annotations: [
            {
              line: 8,
              note: "1,000 fresh samples of 40."
            },
            {
              line: 12,
              note: "Does this interval catch the true mean?"
            },
            {
              line: 14,
              note: "Share of hits."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "0.952\nTrue",
          caption: "Output shown in the lesson; re-run with Python 3.14, NumPy 2.5.5 and SciPy 1.18.1, identical."
        },
        {
          type: "margin",
          md: "0.952: about 95% of intervals catch the mean. Population skew can lower coverage slightly for small samples."
        }
      ],
      covers: [
        "Example 5: What \"95% confident\" means"
      ]
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      blocks: [
        {
          type: "comparison",
          title: "Intervals at work",
          columns: [
            {
              title: "Uses"
            },
            {
              title: "Reports"
            }
          ],
          rows: [
            {
              label: "Survey reporting",
              cells: [
                "proportion interval for 1,000 customers",
                "margin of error = half the interval width"
              ]
            },
            {
              label: "Planning sample sizes",
              cells: [
                "SE formula",
                "halving the margin needs four times the records"
              ]
            },
            {
              label: "Data quality audits",
              cells: [
                "random sample of loaded rows",
                "error rate with an interval"
              ]
            },
            {
              label: "Business forecasting",
              cells: [
                "last month's average order value + CI",
                "change judged against uncertainty"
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
            "A convenient sample (first rows, volunteers) treated as random. Use `df.sample` or `rng.integers`.",
            "SD confused with SE: intervals far too wide or narrow. SE = `s / sqrt(n)`.",
            "\"The mean has a 95% chance of being in this interval.\" Say: the method captures it in about 95% of repeated samples.",
            "Proportion formula with a tiny count (2 of 20): fails when `n * p` is below about 10."
          ],
          tone: "warning"
        },
        {
          type: "glossary",
          items: [
            {
              term: "SE",
              md: "`s / sqrt(n)`; four times the data halves it."
            },
            {
              term: "95% t interval",
              md: "`mean ± t.ppf(0.975, n - 1) * se`."
            },
            {
              term: "Proportion",
              md: "`p ± 1.96 * sqrt(p(1 - p) / n)`."
            },
            {
              term: "CLT",
              md: "means become normal; single values do not."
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
      heading: "Revision task and Day 90 preview",
      kicker: "16",
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "By hand",
              md: "On a later day, without the lesson: n = 36, mean 52, SD 12. SE and the 95% CI with `stats.t.ppf(0.975, 35)`."
            },
            {
              title: "SciPy",
              md: "The same interval with `stats.t.interval`."
            },
            {
              title: "Check",
              md: "Both match to two decimal places."
            }
          ]
        },
        {
          type: "callout",
          tone: "tip",
          title: "Before Day 90 (hypothesis testing, choosing your path)",
          md: "Write one question about two groups in your data (\"do customers in two regions spend differently?\") and decide what result would convince you. Coming: null and alternative, p-values, two kinds of error, the core review, the Analyst and Engineer paths."
        }
      ],
      covers: [
        "Revision task",
        "Next-day preparation"
      ]
    }
  ],
  takeaways: [
    "A sample statistic estimates a population parameter; random sampling protects against bias, and size does not remove it.",
    "Standard error = s / sqrt(n): the variation of the mean between samples.",
    "CLT: sample means are approximately normal around the population mean with spread = SE, even for skewed data.",
    "95% CI = estimate ± critical value × SE; the 95% describes the method over repeated samples.",
    "Proportion interval: p ± 1.96 × sqrt(p(1 - p) / n), when n × p and n × (1 - p) are at least about 10."
  ]
});
