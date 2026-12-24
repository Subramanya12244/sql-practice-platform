import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d084.md. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d084",
  sourceHash: "5809f9812239",
  title: "Day 84: Memory, dtypes, categoricals and reading in chunks",
  summary: "How much memory a DataFrame really uses, how smaller numeric dtypes and the category dtype shrink it, and how to read a large file in chunks while keeping results that combine correctly.",
  author: "TC11",
  status: "published",
  review: {
    content: "passed",
    visual: "passed",
    reviewer: "HX2",
    notes: [
      "lead: fixed 7 px overflow at 390 px: DOM probe found the S2 compare side title span (right edge 397 px); title shortened to \"With deep=True\", code moved into the body, per HTC11 [minor].",
      "HX2 re-check: new text equals HTC11's right text; only the S2 compare right title and body md changed. Gate day:d084 passed; static/PDF dl-fix-2 clean. DOM: dl-fix-2 desktop+mobile scan has bad:[] and overflow 0 for this day in light and dark (mobile run is a real 390 px run: the pre-fix daily-common-11 mobile scan showed 7 px here), so the overflow is gone.",
      "Content passed. Checks: sourceHash matches the printed source; printed day read side by side with the note in full. Every printed `python run` block re-run with ./.venv-daily/bin/python -I (Python 3.14, pandas 2.3.3, NumPy 2.5.5, SciPy 1.18.1, statsmodels): outputs identical, and every printed output appears verbatim in the note. Every annotation and walkthrough line reference checked against its code line: all correct. Gate `handwrittenNotes.test.ts -t \"day:...\"` passed (68/68 for the batch). 3 new examples re-run: identical (int8 wrap [100, -56, 127] / int16; deep > 5 x shallow; chunk means [25.0, 65.0, 95.0] -> 61.67 vs 55.0).",
      "Converter point checked: the S3 transform codes 2, 0, 1, 2 are what `status.astype(\"category\").cat.codes` gives for shipped, pending, returned, shipped (categories ['pending', 'returned', 'shipped']); re-run. Observation, no defect: in the S2 integer table the int64 \"Range\" cell holds \"pandas default from Python lists\" instead of a range.",
      "Visual: Static check: 0 broken ids, 0 label lines over 24 chars, 0 crowded diagrams. PDF check: 13 pages, every heading and every code first/last line present, no out-of-page text, overlaps or blank pages. Desktop DOM scan clean.",
      "[minor] 390 px / page | the mobile DOM scan reports 7 px horizontal page overflow on /handwritten/day/d084, light and dark (qa/tn/daily-common-11-visual-mobile.json, \"bad\"); the other 7 days are clean | no horizontal overflow at 390 px. The scan does not name the element, and text evidence cannot locate it. Ruled out by comparison with clean days: inline code, glossary terms and code blocks (they wrap or scroll); the transform op (d086 has a longer mono op and is clean). Leading candidate: the S2 compare right side title, a 32-char unbreakable token that renders in .vn-side-title (handwriting 1.25rem, no overflow-wrap; engine metrics 346.7 px, more than the 341.7 px title that overflowed 2 px in HTD3's dbt-models). It is not proven: d083's longer side title fits. Lead: confirm the element with the DOM scan, then fix it. If it is the side title, the fix is: S2 dtypes-and-cost / B3 compare right.title | \"df.memory_usage(deep=True).sum()\" | \"With deep=True\", and right.blocks[0].md | \"Follows the pointers and counts the text. ...\" | \"`df.memory_usage(deep=True).sum()` follows the pointers and counts the text. Compare two tables or a ratio, never a memorised byte figure.\" If the cause is in the engine, pass the visual side."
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
            "Measure memory with `memory_usage(deep=True)`; compare two versions without relying on exact byte counts.",
            "Shrink numbers with `pd.to_numeric(..., downcast=...)`; know the range limits of small integer types.",
            "Convert repeated text to `category`; use `.cat.categories` and `observed=True` correctly.",
            "Read a large CSV in pieces with `chunksize`, `usecols` and `dtype`, and combine per-chunk results into one answer."
          ]
        }
      ],
      covers: [
        "Objectives"
      ]
    },
    {
      id: "why-memory-matters",
      heading: "Why memory matters",
      kicker: "2",
      layout: "two-col",
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "A DataFrame lives in RAM",
          md: "A 2 GB file can need **more** than 2 GB once loaded. When memory runs out the program slows down or stops with `MemoryError`. Day 75 fixed types for correctness; today the aim is **size**."
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Columns as suitcases: pick the smallest that fits",
            desc: "The lesson's analogy: each column is a suitcase. A 64-bit integer column is large even when the numbers are small; downcasting to int8 fits the same ages in one byte. A text column wraps a separate string for every row; a categorical stores each word once plus small codes. Nothing is lost.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "i64",
                label: "int64 suitcase",
                sub: "8 bytes per number",
                tone: "warning"
              },
              {
                id: "i8",
                label: "int8 suitcase",
                sub: "1 byte, ages fit",
                tone: "result"
              },
              {
                id: "obj",
                label: "object (text)",
                sub: "a wrapped string per row",
                tone: "warning"
              },
              {
                id: "cat",
                label: "category",
                sub: "each word once + codes",
                tone: "result"
              }
            ],
            edges: [
              {
                from: "i64",
                to: "i8",
                label: "downcast"
              },
              {
                from: "obj",
                to: "cat",
                label: "astype(\"category\")"
              }
            ],
            caption: "Analogy from the lesson: a smaller suitcase that still fits the contents loses nothing."
          }
        }
      ],
      covers: [
        "Understand",
        "Why memory matters"
      ]
    },
    {
      id: "dtypes-and-cost",
      heading: "Dtypes and what they cost",
      kicker: "3",
      layout: "wide",
      blocks: [
        {
          type: "comparison",
          title: "Integer sizes",
          columns: [
            {
              title: "Range"
            },
            {
              title: "Bytes"
            }
          ],
          rows: [
            {
              label: "`int8`",
              cells: [
                "-128 to 127",
                "1"
              ]
            },
            {
              label: "`int16`",
              cells: [
                "-32,768 to 32,767",
                "2"
              ]
            },
            {
              label: "`int32`",
              cells: [
                "about ±2.1 billion",
                "4"
              ]
            },
            {
              label: "`int64`",
              cells: [
                "pandas default from Python lists",
                "8"
              ]
            }
          ],
          note: "Floats: `float32` and `float64` (default). Ages and 1-5 ratings fit `int8`."
        },
        {
          type: "example",
          example: {
            title: "200 does not fit in int8",
            lang: "python",
            code: "import pandas as pd\ns = pd.Series([100, 200, 127])\nprint(s.astype(\"int8\").tolist())\nprint(pd.to_numeric(s, downcast=\"integer\").dtype)",
            run: "cpython",
            output: {
              kind: "text",
              text: "[100, -56, 127]\nint16"
            },
            walkthrough: [
              {
                lines: [
                  3,
                  3
                ],
                md: "Forced `int8`: 200 wraps to a negative number, silently."
              },
              {
                lines: [
                  4,
                  4
                ],
                md: "`downcast` checks the range and picks `int16`."
              }
            ]
          }
        },
        {
          type: "callout",
          tone: "warning",
          title: "Check before you shrink",
          md: "Look at `min()` and `max()` first, or let `pd.to_numeric(s, downcast=\"integer\")` pick the smallest type that holds every value."
        },
        {
          type: "compare",
          left: {
            title: "df.memory_usage()",
            tone: "warning",
            blocks: [
              {
                type: "prose",
                md: "Counts only the **pointers** of an `object` column: text looks tiny."
              }
            ]
          },
          right: {
            title: "With deep=True",
            tone: "result",
            blocks: [
              {
                type: "prose",
                md: "`df.memory_usage(deep=True).sum()` follows the pointers and counts the text. Compare two tables or a ratio, never a memorised byte figure."
              }
            ]
          },
          verdict: "Byte counts differ between platforms and library versions."
        },
        {
          type: "example",
          example: {
            title: "Shallow and deep memory of a text column",
            lang: "python",
            code: "import pandas as pd\ns = pd.Series([\"a long product description\"] * 1000)\nshallow = s.memory_usage(index=False)\ndeep = s.memory_usage(index=False, deep=True)\nprint(s.dtype)\nprint(deep > 5 * shallow)",
            run: "cpython",
            output: {
              kind: "text",
              text: "object\nTrue"
            },
            walkthrough: [
              {
                lines: [
                  3,
                  4
                ],
                md: "`memory_usage()` counts the 8-byte pointers; `deep=True` follows them to the text."
              },
              {
                lines: [
                  6,
                  6
                ],
                md: "A ratio, not a byte count: bytes differ between platforms."
              }
            ]
          }
        }
      ],
      covers: [
        "Dtypes and what they cost"
      ]
    },
    {
      id: "categoricals",
      heading: "Categoricals",
      kicker: "4",
      layout: "two-col",
      blocks: [
        {
          type: "transform",
          inputs: [
            {
              type: "dataframe",
              name: "status (object)",
              columns: [
                "status"
              ],
              rows: [
                [
                  "shipped"
                ],
                [
                  "pending"
                ],
                [
                  "returned"
                ],
                [
                  "shipped"
                ],
                [
                  "..."
                ]
              ],
              dtypes: [
                "object"
              ]
            }
          ],
          op: "status.astype(\"category\")",
          opLang: "python",
          output: {
            type: "dataframe",
            name: "cat.codes (int8)",
            columns: [
              "code"
            ],
            rows: [
              [
                2
              ],
              [
                0
              ],
              [
                1
              ],
              [
                2
              ],
              [
                "..."
              ]
            ],
            dtypes: [
              "int8"
            ]
          },
          caption: "`cat.categories` = `['pending', 'returned', 'shipped']` (Example 2); each row keeps a small code pointing into that list. Code values 0, 1, 2 follow the sorted categories."
        },
        {
          type: "comparison",
          title: "When category pays off",
          columns: [
            {
              title: "Distinct values vs rows"
            },
            {
              title: "Effect"
            }
          ],
          rows: [
            {
              label: "country, status, product group",
              cells: [
                "few vs many",
                "large saving"
              ],
              verdict: "good"
            },
            {
              label: "names, ids",
              cells: [
                "nearly all different",
                "no saving, can cost more"
              ],
              verdict: "bad"
            }
          ]
        },
        {
          type: "bullets",
          style: "arrow",
          items: [
            "**Fixed set of allowed values**: an unknown value gives an error or `NaN` (a guard).",
            "**`ordered=True`**: `low < medium < high`; sorting and comparisons follow that order, not the alphabet.",
            "**`groupby(..., observed=True)`**: otherwise recent pandas warns and can add rows for empty categories."
          ]
        }
      ],
      covers: [
        "Categoricals"
      ]
    },
    {
      id: "reading-in-chunks",
      heading: "Reading a file in chunks",
      kicker: "5",
      layout: "two-col",
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "read_csv(chunksize=n): process each piece, keep a small running result",
            desc: "pd.read_csv with chunksize returns an iterator. Each chunk of at most n rows is processed and added to a small running result such as a total and a count, then dropped. After the last chunk the answer is computed, for example the mean as total divided by count. Memory stays bounded by the chunk size.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              {
                id: "file",
                label: "big CSV",
                sub: "or io.StringIO",
                shape: "doc"
              },
              {
                id: "ch",
                label: "chunk of ≤ n rows",
                tone: "definition"
              },
              {
                id: "acc",
                label: "running result",
                sub: "total, count",
                tone: "definition",
                shape: "db"
              },
              {
                id: "ans",
                label: "answer",
                sub: "total / count = mean",
                tone: "result",
                shape: "pill"
              }
            ],
            edges: [
              {
                from: "file",
                to: "ch",
                label: "next chunk"
              },
              {
                from: "ch",
                to: "acc",
                label: "add"
              },
              {
                from: "acc",
                to: "ch",
                label: "loop",
                style: "dashed"
              },
              {
                from: "acc",
                to: "ans",
                label: "after last chunk"
              }
            ]
          }
        },
        {
          type: "comparison",
          title: "Can the chunk results be combined?",
          columns: [
            {
              title: "Combine by"
            },
            {
              title: "Verdict"
            }
          ],
          rows: [
            {
              label: "total, count",
              cells: [
                "adding",
                "yes"
              ],
              verdict: "good"
            },
            {
              label: "mean",
              cells: [
                "total ÷ count at the end",
                "yes, via sums"
              ],
              verdict: "good"
            },
            {
              label: "median",
              cells: [
                "chunk medians do not combine",
                "needs another approach"
              ],
              verdict: "bad"
            }
          ]
        },
        {
          type: "callout",
          tone: "tip",
          title: "Save memory before the table exists",
          md: "`usecols=[\"a\", \"b\"]` loads only needed columns; `dtype={\"qty\": \"int16\", \"country\": \"category\"}` builds small types directly, instead of converting afterwards."
        }
      ],
      covers: [
        "Reading a file in chunks"
      ]
    },
    {
      id: "efficient-pipelines",
      heading: "Efficient pipelines",
      kicker: "6",
      layout: "two-col",
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "Measure",
              md: "`memory_usage(deep=True)`: is the effort needed at all?"
            },
            {
              title: "Read lean",
              md: "`usecols` and small `dtype`s."
            },
            {
              title: "Filter early",
              md: "later steps see fewer rows."
            },
            {
              title: "Aggregate per chunk",
              md: "small partial results."
            },
            {
              title: "Combine",
              md: "e.g. a second `groupby` over the partials."
            }
          ]
        },
        {
          type: "margin",
          md: "Data that fits comfortably needs no chunking: clarity beats a saving nobody notices."
        }
      ],
      covers: [
        "Efficient pipelines"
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
                  "`df.memory_usage()` is the true size.",
                  "`category` always saves memory."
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
                  "For text it counts only pointers: pass `deep=True`.",
                  "For unique ids it does not."
                ]
              }
            ]
          }
        },
        {
          type: "prose",
          md: "Memory limits are the usual reason a script that ran on a sample fails on production data. Knowing what costs memory, and reading in pieces, lets one laptop handle files far larger than a toy sample."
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
          code: "df.memory_usage(deep=True).sum()\npd.to_numeric(s, downcast=\"integer\")\ns.astype(\"category\")           # s.cat.categories, s.cat.codes\ndf.groupby(\"c\", observed=True)[\"v\"].sum()\nfor chunk in pd.read_csv(src, chunksize=1000, usecols=[\"a\", \"b\"], dtype={\"a\": \"int16\"}):\n    ...",
          caption: "Reference card from the lesson (not a program: `df`, `s`, `src` are placeholders)."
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
              label: "`df.memory_usage(deep=True)`",
              cells: [
                "bytes per column, including text contents"
              ]
            },
            {
              label: "`pd.to_numeric(s, downcast=\"integer\")`",
              cells: [
                "the smallest integer dtype that fits"
              ]
            },
            {
              label: "`s.astype(\"category\")`",
              cells: [
                "categorical column"
              ]
            },
            {
              label: "`s.cat.categories`, `s.cat.codes`",
              cells: [
                "the distinct values; the integer code per row"
              ]
            },
            {
              label: "`pd.read_csv(..., chunksize=n)`",
              cells: [
                "iterator of tables with at most `n` rows"
              ]
            },
            {
              label: "`usecols`, `dtype` in `read_csv`",
              cells: [
                "load fewer columns, in smaller types"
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
      heading: "Example 1: smaller integers",
      kicker: "9",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\ndf = pd.DataFrame({\"qty\": [3, 1, 9, 4, 2, 7, 5, 8] * 1000})\nsmall = df[\"qty\"].astype(\"int8\")\nauto = pd.to_numeric(df[\"qty\"], downcast=\"integer\")\nprint(df[\"qty\"].dtype, small.dtype, auto.dtype)\nprint(df[\"qty\"].min(), df[\"qty\"].max())\nprint(small.memory_usage(index=False) < df[\"qty\"].memory_usage(index=False))\nprint(small.equals(df[\"qty\"].astype(\"int8\")), (small == df[\"qty\"]).all())",
          annotations: [
            {
              line: 3,
              note: "Forced to `int8` (values 1 to 9 fit)."
            },
            {
              line: 4,
              note: "`downcast` picks `int8` by itself."
            },
            {
              line: 7,
              note: "Compare sizes, never print bytes."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "int64 int8 int8\n1 9\nTrue\nTrue True",
          caption: "Output shown in the lesson; re-run with Python 3.14 and pandas 2.3.3, identical."
        }
      ],
      covers: [
        "Learn by example",
        "Example 1: Smaller integers"
      ]
    },
    {
      id: "example-2",
      heading: "Example 2: text versus category",
      kicker: "10",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\nstatus = pd.Series([\"shipped\", \"pending\", \"returned\", \"shipped\"] * 5000)\ncat = status.astype(\"category\")\nas_text = status.memory_usage(deep=True)\nas_cat = cat.memory_usage(deep=True)\nprint(as_cat < as_text)\nprint(round(as_text / as_cat) >= 5)\nprint(sorted(cat.cat.categories.tolist()))\nprint(cat.cat.codes.dtype)\ndf = pd.DataFrame({\"status\": cat, \"amount\": range(len(cat))})\nprint(df.groupby(\"status\", observed=True)[\"amount\"].count().to_string())",
          annotations: [
            {
              line: 6,
              note: "Boolean comparison, platform-proof."
            },
            {
              line: 7,
              note: "At least 5 times smaller."
            },
            {
              line: 11,
              note: "`observed=True`: no warning."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "True\nTrue\n['pending', 'returned', 'shipped']\nint8\nstatus\npending      5000\nreturned     5000\nshipped     10000",
          caption: "Output shown in the lesson; re-run with Python 3.14 and pandas 2.3.3, identical."
        },
        {
          type: "margin",
          md: "Codes are `int8` because there are fewer than 128 categories."
        }
      ],
      covers: [
        "Example 2: Text versus category"
      ]
    },
    {
      id: "example-3",
      heading: "Example 3: an ordered categorical",
      kicker: "11",
      layout: "two-col",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import pandas as pd\nsizes = pd.Categorical([\"M\", \"S\", \"L\", \"S\", \"XL\"], categories=[\"S\", \"M\", \"L\"], ordered=True)\ns = pd.Series(sizes)\nprint(s.tolist())\nprint(s.sort_values().tolist())\nprint((s >= \"M\").tolist())",
          annotations: [
            {
              line: 2,
              note: "`XL` is not an allowed category."
            },
            {
              line: 6,
              note: "`>=` follows S < M < L."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "['M', 'S', 'L', 'S', nan]\n['S', 'S', 'M', 'L', nan]\n[True, False, True, False, False]",
          caption: "Output shown in the lesson; re-run with Python 3.14 and pandas 2.3.3, identical."
        },
        {
          type: "dataframe",
          columns: [
            "size",
            "s >= \"M\""
          ],
          rows: [
            [
              "M",
              true
            ],
            [
              "S",
              false
            ],
            [
              "L",
              true
            ],
            [
              "S",
              false
            ],
            [
              "NaN (was XL)",
              false
            ]
          ],
          highlight: {
            rows: [
              4
            ],
            tone: "warning"
          },
          caption: "From the output: the unknown `XL` became `NaN`, and `NaN >= \"M\"` is `False`."
        }
      ],
      covers: [
        "Example 3: An ordered categorical"
      ]
    },
    {
      id: "example-4",
      heading: "Example 4: reading a file in chunks",
      kicker: "12",
      layout: "wide",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import io\nimport pandas as pd\ntext = \"order_id,country,amount\\n\" + \"\\n\".join(f\"{i},{'UK' if i % 3 else 'US'},{i * 10}\" for i in range(1, 11))\ntotal = 0\ncount = 0\nchunks = 0\nfor chunk in pd.read_csv(io.StringIO(text), chunksize=4, usecols=[\"country\", \"amount\"]):\n    chunks += 1\n    total += chunk[\"amount\"].sum()\n    count += len(chunk)\nprint(chunks, count, total, total / count)\nprint(pd.read_csv(io.StringIO(text))[\"amount\"].sum() == total)",
          annotations: [
            {
              line: 3,
              note: "Ten rows of text stand in for a big file."
            },
            {
              line: 7,
              note: "Chunks of 4: 4 + 4 + 2 rows."
            },
            {
              line: 9,
              note: "Keep only two numbers."
            },
            {
              line: 12,
              note: "Check against a full read."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "3 10 550 55.0\nTrue",
          caption: "Output shown in the lesson; re-run with Python 3.14 and pandas 2.3.3, identical."
        },
        {
          type: "example",
          example: {
            title: "Averaging chunk means is wrong",
            lang: "python",
            code: "amounts = [i * 10 for i in range(1, 11)]\nchunks = [amounts[0:4], amounts[4:8], amounts[8:10]]\nmeans = [sum(c) / len(c) for c in chunks]\nprint(means)\nprint(sum(means) / len(means))\nprint(sum(map(sum, chunks)) / sum(map(len, chunks)))",
            run: "cpython",
            output: {
              kind: "text",
              text: "[25.0, 65.0, 95.0]\n61.666666666666664\n55.0"
            },
            walkthrough: [
              {
                lines: [
                  2,
                  2
                ],
                md: "The ten amounts of Example 4 in chunks of 4, 4 and 2."
              },
              {
                lines: [
                  5,
                  5
                ],
                md: "Mean of chunk means: the 2-row chunk weighs as much as a 4-row chunk."
              },
              {
                lines: [
                  6,
                  6
                ],
                md: "Total ÷ count: the true mean, 55.0."
              }
            ]
          }
        }
      ],
      covers: [
        "Example 4: Reading a file in chunks"
      ]
    },
    {
      id: "example-5",
      heading: "Example 5: a chunked pipeline with filtering",
      kicker: "13",
      layout: "wide",
      blocks: [
        {
          type: "code",
          lang: "python",
          code: "import io\nimport pandas as pd\ntext = \"country,amount\\n\" + \"\\n\".join(f\"{['UK', 'US', 'DE'][i % 3]},{i + 1}\" for i in range(12))\nparts = []\nfor chunk in pd.read_csv(io.StringIO(text), chunksize=5, dtype={\"country\": \"category\"}):\n    big = chunk[chunk[\"amount\"] >= 3]\n    parts.append(big.groupby(\"country\", observed=True)[\"amount\"].agg([\"sum\", \"count\"]))\nresult = pd.concat(parts).groupby(level=0).sum()\nresult[\"mean\"] = (result[\"sum\"] / result[\"count\"]).round(2)\nprint(result.to_string())\nfull = pd.read_csv(io.StringIO(text))\nprint(full[full[\"amount\"] >= 3].groupby(\"country\")[\"amount\"].sum().to_dict() == result[\"sum\"].to_dict())",
          annotations: [
            {
              line: 5,
              note: "Small `category` type at load."
            },
            {
              line: 6,
              note: "Filter early."
            },
            {
              line: 7,
              note: "Partial sum and count per chunk."
            },
            {
              line: 8,
              note: "Combine partials with a second groupby."
            }
          ]
        },
        {
          type: "code",
          lang: "text",
          code: "         sum  count  mean\ncountry                  \nDE        30      4   7.5\nUK        21      3   7.0\nUS        24      3   8.0\nTrue",
          caption: "Output shown in the lesson; re-run with Python 3.14 and pandas 2.3.3, identical."
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              columns: [
                "chunk",
                "partial sums"
              ],
              rows: [
                [
                  "rows 1-5",
                  "per country"
                ],
                [
                  "rows 6-10",
                  "per country"
                ],
                [
                  "rows 11-12",
                  "per country"
                ]
              ]
            }
          ],
          op: "pd.concat(parts).groupby(level=0).sum()",
          opLang: "python",
          output: {
            type: "table",
            columns: [
              "country",
              "sum",
              "count",
              "mean"
            ],
            rows: [
              [
                "DE",
                30,
                4,
                7.5
              ],
              [
                "UK",
                21,
                3,
                7.0
              ],
              [
                "US",
                24,
                3,
                8.0
              ]
            ]
          },
          caption: "Result values from the lesson's output: summing sums and counts, then dividing, gives the same mean as the full table."
        }
      ],
      covers: [
        "Example 5: A chunked pipeline with filtering"
      ]
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      blocks: [
        {
          type: "comparison",
          title: "Where it pays",
          columns: [
            {
              title: "Technique"
            },
            {
              title: "Result"
            }
          ],
          rows: [
            {
              label: "Fitting a big export",
              cells: [
                "`usecols` + `category` for country, status",
                "a file that did not fit loads comfortably"
              ]
            },
            {
              label: "Streaming aggregation",
              cells: [
                "chunks + running sums per key",
                "a multi-gigabyte log totalled"
              ]
            },
            {
              label: "Reducing cloud cost",
              cells: [
                "smaller dtypes",
                "smaller stored table, faster load, smaller machine"
              ]
            },
            {
              label: "Protecting a column",
              cells: [
                "categorical with valid statuses",
                "unexpected values become `NaN`, a check catches them"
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
            "`memory_usage()` without `deep=True`: a text column looks tiny.",
            "Downcasting to `int8` with values over 127: they wrap. Check `min`/`max` or use `to_numeric(downcast=...)`.",
            "`category` on unique ids: no saving. Convert only low-cardinality columns.",
            "Averaging per-chunk means: wrong when chunks differ in size. Keep sums and counts, divide at the end."
          ],
          tone: "warning"
        },
        {
          type: "glossary",
          items: [
            {
              term: "int8 / int16",
              md: "-128 to 127 / up to 32,767."
            },
            {
              term: "Category",
              md: "few distinct values, many rows."
            },
            {
              term: "Grouping a category",
              md: "`observed=True`."
            },
            {
              term: "Chunk result",
              md: "must be combinable."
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
      heading: "Revision task and Day 85 preview",
      kicker: "16",
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "Build",
              md: "On a later day, without the lesson: 20,000 rows, one column with 4 distinct text values."
            },
            {
              title: "Compare",
              md: "Print whether the category version is smaller than the text version (a comparison, not byte counts)."
            },
            {
              title: "Chunk",
              md: "Read a small CSV text in chunks of 3 rows, total one column, check against a full read."
            }
          ]
        },
        {
          type: "callout",
          tone: "tip",
          title: "Before Day 85 (the pandas project)",
          md: "You will clean a messy dataset: profiling, type fixes, deduplication, validated output. List on paper what to look for in a raw orders file: extra spaces, inconsistent capitals, text in number columns, duplicates, missing values."
        }
      ],
      covers: [
        "Revision task",
        "Next-day preparation"
      ]
    }
  ],
  takeaways: [
    "Use `memory_usage(deep=True)`; without `deep` the text cost is hidden.",
    "Downcast numbers after checking their range; use `category` for repeated text.",
    "`chunksize` gives pieces; keep results that can be combined (sums and counts).",
    "`usecols` and `dtype` reduce memory at load time.",
    "Group a categorical with `observed=True`."
  ]
});
