import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d074.md (Daily day 74). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d074",
  sourceHash: "96c5ee427f54",
  title: "Day 74: Missing values: isna, dropna, fillna, ffill, interpolate and a strategy",
  summary: "Missing values (NaN, None, NaT) are found with isna and notna, never with ==, and counted before any treatment; dropna removes rows or columns under how, subset and thresh; fillna fills with a constant, a dictionary or a statistic; ffill, bfill and interpolate use the neighbours; the right strategy depends on what the gap means, and every fill is a documented guess.",
  author: "TC09",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC09", notes: [
    "Content: passed (HTC09, 2026-12-23). sourceHash matches (gate 64/64 for the batch); read side by side with daily/days/d074.md in full; all 11 source fences verbatim (script); 5 printed python blocks re-run with ./.venv-daily/bin/python -I (pandas 2.3.3, NumPy 2.5.5): all match the printed output; 1 added cpython example re-run (matches); every annotation and walkthrough line read against its code (none on a blank line); diagram edges, labels, tones and transform/frame headers checked against the code. Converter point checked: Example 5 drops the id-less row (temp 24.0) before interpolating, so 22.67 and 25.33 (re-run); callout correct. Interpolation rules re-run: 15; 13.33, 16.67; trailing gap takes 20.0.",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (7 drawn); PDF JSON 15 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; diagram specs read (edge direction, node count 7 or fewer, labels); no unbreakable compare side-title token over 20 characters (29 fit in earlier DOM scans). Limitation: the DOM JSON qa/tn/daily-common-09-visual-{desktop,mobile}.json did not exist at review time, so overflow, contrast, heading order and console errors are not checked here; no screenshots, so pixel-level rendering is not checked.",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Find missing values with `isna()` and `notna()`, and count them per column, per row and in total.",
          "Remove rows or columns with `dropna`, using `how`, `subset` and `thresh`.",
          "Fill gaps with `fillna`: a constant, a per-column dictionary, the mean or median, or neighbours with `ffill` and `bfill`.",
          "Estimate a gap from its neighbours with `interpolate`.",
          "Choose a missing-value strategy for a column and justify it by the meaning of the data.",
        ] },
      ],
    },
    {
      id: "what-missing-means",
      heading: "What missing means",
      kicker: "2",
      covers: ["Understand", "What missing means"],
      blocks: [
        { type: "callout", tone: "definition", title: "Missing value", md: "A cell for which **no value is known**. Stored as `NaN` (not a number) in numeric columns, `None` or `NaN` in text columns, `NaT` (not a time) in newer date columns." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Many disguises, one marker",
            desc: "An empty CSV cell, the text n/a, a sensor that failed to report, a skipped form field and a join that found no partner all end up as a missing value in pandas: NaN, None or NaT.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "csv", label: "empty CSV cell", shape: "doc" },
              { id: "na", label: "text \"n/a\"", sub: "when read as missing", shape: "doc" },
              { id: "sensor", label: "sensor no report", shape: "doc" },
              { id: "form", label: "skipped form field", shape: "doc" },
              { id: "join", label: "join, no partner", shape: "doc" },
              { id: "nan", label: "NaN / None / NaT", tone: "warning", shape: "db" },
            ],
            edges: [
              { from: "csv", to: "nan" },
              { from: "na", to: "nan" },
              { from: "sensor", to: "nan" },
              { from: "form", to: "nan" },
              { from: "join", to: "nan" },
            ],
          },
        },
        {
          type: "compare",
          left: { title: "Gentle", tone: "result", blocks: [{ type: "prose", md: "`sum`, `mean`, `min`, `max`, `count` **skip** gaps by default (Day 66 needed `np.nanmean`)." }] },
          right: { title: "...and hiding", tone: "warning", blocks: [{ type: "prose", md: "A mean from 3 of 10 rows looks as confident as one from all 10." }] },
        },
        { type: "callout", tone: "warning", title: "Not equal to anything, even itself", md: "`df[\"a\"] == None` and `df[\"a\"] == np.nan` are `False` everywhere: gaps cannot be found with `==`. Use `isna()` and `notna()`." },
      ],
    },
    {
      id: "finding",
      heading: "Finding missing values",
      kicker: "3",
      layout: "wide",
      covers: ["Finding missing values"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "dataframe", name: "df", columns: ["city", "temp", "qty"], index: [0, 1, 2, 3, 4], rows: [["Oslo", 4.0, 3], ["None", "NaN", 1], ["Rome", 18.0, 4], ["Oslo", "NaN", 1], ["None", 22.0, 5]] }],
          op: "df.isna()",
          opLang: "python",
          output: { type: "dataframe", columns: ["city", "temp", "qty"], index: [0, 1, 2, 3, 4], rows: [[false, false, false], [true, true, false], [false, false, false], [false, true, false], [true, false, false]], highlight: { cells: [[1, 0], [1, 1], [3, 1], [4, 0]], tone: "warning" } },
          caption: "Example 1: a boolean table of the same shape, `True` where missing.",
        },
        { type: "table", columns: ["Expression", "Example 1 gives"], rows: [
          ["`df.isna().sum()`", "per column: `{'city': 2, 'temp': 2, 'qty': 0}` (`True` counts as 1)"],
          ["`df.isna().sum().sum()`", "total: `4`"],
          ["`df.isna().mean()`", "share: city 0.4, temp 0.4, qty 0.0"],
          ["`df.isna().any(axis=1)`", "rows with a gap: `[False, True, False, True, True]`"],
          ["`df[df[\"temp\"].isna()]`", "the affected rows: labels 1 and 3"],
        ], caption: "Values as printed in the lesson. Count first: how many, which columns, do gaps cluster in some rows?" },
        { type: "callout", tone: "warning", title: "Empty-looking text is not missing", md: "`\"\"`, a single space or `unknown` is **text** to pandas; convert it with `replace` or `na_values` in `read_csv` (Day 69) before `isna()` can find it. A sentinel such as `-999` is a number (Day 70's odd minima)." },
      ],
    },
    {
      id: "dropna",
      heading: "Removing: dropna",
      kicker: "4",
      covers: ["Removing: dropna"],
      blocks: [
        {
          type: "dataframe",
          name: "Example 2: df",
          columns: ["a", "b", "c"],
          index: [0, 1, 2, 3],
          rows: [[1.0, 10.0, 5.0], ["NaN", "NaN", 6.0], [3.0, "NaN", 7.0], ["NaN", "NaN", "NaN"]],
          highlight: { rows: [3], tone: "warning" },
          caption: "Row 3 is completely empty; every column has at least one gap.",
        },
        { type: "comparison", title: "What each call keeps (Example 2)", columns: [{ title: "Rule" }, { title: "Shape" }], rows: [
          { label: "`dropna()`", cells: ["drop any row with a gap: usually too aggressive", "`(1, 3)`: only row 0"] },
          { label: "`how=\"all\"`", cells: ["drop only completely empty rows", "`(3, 3)`"] },
          { label: "`subset=[\"a\"]`", cells: ["decide on column `a` only", "`(2, 3)`: rows 0, 2"] },
          { label: "`thresh=2`", cells: ["keep rows with at least 2 non-missing values", "`(2, 3)`: rows 0, 2"] },
          { label: "`axis=1`", cells: ["drop every column with a gap", "`[]`: no column left"] },
        ], note: "Returns a new table: store it. Removal is simple and honest but loses data: use `subset` to drop a row only when it lacks the field your analysis needs." },
      ],
    },
    {
      id: "fillna-interpolate",
      heading: "Filling: fillna, ffill, bfill, interpolate",
      kicker: "5",
      layout: "wide",
      covers: ["Filling: fillna", "Interpolation"],
      blocks: [
        { type: "comparison", title: "fillna", columns: [{ title: "Call" }, { title: "Suits" }], rows: [
          { label: "constant", cells: ["`df[\"a\"].fillna(0)`", "when missing really means zero"] },
          { label: "dictionary", cells: ["`df.fillna({\"price\": 0.0, \"city\": \"unknown\"})`", "a different value per column"] },
          { label: "statistic", cells: ["`df[\"a\"].fillna(df[\"a\"].mean())` or the median", "numeric data; the median resists outliers"] },
        ] },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["", "0", "1", "2", "3", "4", "5", "6"], rows: [["s", "NaN", 10.0, "NaN", "NaN", 16.0, "NaN", 20.0]] }],
          op: "ffill() · bfill() · interpolate()",
          opLang: "python",
          output: { type: "table", columns: ["", "0", "1", "2", "3", "4", "5", "6"], rows: [
            ["ffill", "NaN", 10.0, 10.0, 10.0, 16.0, 16.0, 20.0],
            ["bfill", 10.0, 10.0, 16.0, 16.0, 16.0, 20.0, 20.0],
            ["interpolate", "NaN", 10.0, 12.0, 14.0, 16.0, 18.0, 20.0],
          ], highlightCols: [1] },
          caption: "Example 4's printed output. Forward fill copies the last known value forward; backward fill copies the next one back; linear interpolation draws a straight line. A gap at the very **start** cannot be forward-filled or interpolated.",
        },
        { type: "bullets", style: "arrow", items: [
          "Linear: between 10 and 20 one gap → 15; two gaps → 13.33 and 16.67 (re-run: `[10.0, 15.0, 20.0]`, `[10.0, 13.33, 16.67, 20.0]`).",
          "Suits smooth measurements (temperature), **not** categories or values that jump.",
          "A gap at the **end** is filled with the last value by default (re-run: `[10.0, 20.0, None]` → `[10.0, 20.0, 20.0]`).",
        ] },
      ],
    },
    {
      id: "strategy",
      heading: "Choosing a strategy",
      kicker: "6",
      covers: ["Choosing a strategy"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "What does the gap mean, and what will you do with the column?",
            desc: "If summaries that skip gaps are fine and few are missing, leave them and state how many were skipped. If the field is essential and data is plentiful, drop rows with subset. If missing means zero or a label, fill with a constant. If you need a complete numeric column and gaps are random and few, fill with the mean or median, which shrinks the spread. For ordered measurements, fill from neighbours or interpolate.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "q", label: "what does it mean?", shape: "diamond" },
              { id: "leave", label: "leave it missing", sub: "few; state the count" },
              { id: "drop", label: "dropna(subset=...)", sub: "essential field" },
              { id: "const", label: "fill a constant", sub: "0 = no sale; unknown" },
              { id: "stat", label: "fill mean / median", sub: "shrinks the spread", tone: "warning" },
              { id: "nbr", label: "ffill / interpolate", sub: "ordered measurements" },
            ],
            edges: [
              { from: "q", to: "leave", label: "skipping is fine" },
              { from: "q", to: "drop", label: "must have it" },
              { from: "q", to: "const", label: "really zero" },
              { from: "q", to: "stat", label: "random, few" },
              { from: "q", to: "nbr", label: "time order" },
            ],
          },
        },
        { type: "callout", tone: "result", title: "Whatever you choose", md: "**Record** the rule, **keep** the original table, **report** how many values were affected. A silent fill changes results and the reader cannot know." },
      ],
    },
    {
      id: "misconception-why-types",
      heading: "Misconception, why it matters, types",
      kicker: "7",
      covers: ["The common misconception", "Why it matters in data work", "Keeping types in mind"],
      blocks: [
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["filling or dropping makes the data \"clean\": problem over", "`NaN` behaves like 0 in sums"] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["a filled value is a **guess**, not an observation", "mean fill keeps the mean but **shrinks the spread**; 0 fill pulls the average down", "`NaN` is **skipped**: total ignores it, mean over fewer rows, `count()` counts only non-missing"] }] },
        },
        { type: "callout", tone: "result", title: "Why it matters", md: "Real data always has gaps, and handling them changes totals, averages and models. Count them, understand why they occur, apply a documented rule, measure the effect (mean before vs after). Wrong handling is a quiet source of errors: totals that omit rows, joins failing on missing keys, averages that differ from the finance team's because they skipped different rows." },
        { type: "margin", tone: "warning", md: "`NaN` is a float: a whole-number column with one gap turns into decimals (`3.0`). The examples use float columns and fill with decimals, so the type stays the same." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: "df.isna()\ndf.isna().sum()\ndf.dropna(how=\"any\", subset=None, thresh=None)\ndf[\"a\"].fillna(value)\ndf.fillna({\"a\": 0.0, \"b\": \"unknown\"})\ndf[\"a\"].ffill()\ndf[\"a\"].bfill()\ndf[\"a\"].interpolate()", caption: "Find, drop, fill", annotations: [
          { line: 2, note: "missing count per column" },
          { line: 3, note: "defaults shown" },
          { line: 5, note: "a value per column" },
        ] },
        { type: "table", columns: ["Expression", "Returns"], rows: [
          ["`df.isna()`, `df.notna()`", "Boolean table: missing, not missing."],
          ["`df.isna().sum()`", "Missing count per column."],
          ["`df.isna().mean()`", "Share missing per column."],
          ["`df.isna().any(axis=1)`", "One boolean per row: has any gap."],
          ["`df.dropna()`", "New table without rows that have any gap."],
          ["`dropna(how=\"all\")`, `dropna(subset=[...])`, `dropna(thresh=n)`", "Drop only fully empty rows; look only at some columns; keep rows with at least n values."],
          ["`s.fillna(value)`", "New Series with gaps replaced."],
          ["`df.fillna({\"a\": 0})`", "Different fill value per column."],
          ["`s.ffill()`, `s.bfill()`", "Fill from the previous or the next value."],
          ["`s.interpolate()`", "Linear estimate of gaps between known values."],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: finding and counting, dropna",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Finding and counting", "Example 2: dropna with how, subset and thresh"],
      blocks: [
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

df = pd.DataFrame({"city": ["Oslo", None, "Rome", "Oslo", None],
                   "temp": [4.0, None, 18.0, None, 22.0], "qty": [3, 1, 4, 1, 5]})
print(df.isna())
print(df.isna().sum().to_dict(), int(df.isna().sum().sum()))
print(df.isna().mean().round(2).to_dict())
print(df.isna().any(axis=1).tolist())
print((df["temp"] == None).sum())
print(df[df["temp"].isna()])
print(df["temp"].sum(), round(df["temp"].mean(), 2), df["temp"].count(), len(df))`, caption: "Example 1", annotations: [
          { line: 9, note: "per column, and the total" },
          { line: 11, note: "rows with at least one gap" },
          { line: 12, note: "`== None` finds nothing: 0" },
          { line: 14, note: "sum and mean over 3 of 5 rows" },
        ] },
        { type: "code", lang: "text", code: "    city   temp    qty\n0  False  False  False\n1   True   True  False\n2  False  False  False\n3  False   True  False\n4   True  False  False\n{'city': 2, 'temp': 2, 'qty': 0} 4\n{'city': 0.4, 'temp': 0.4, 'qty': 0.0}\n[False, True, False, True, True]\n0\n   city  temp  qty\n1  None   NaN    1\n3  Oslo   NaN    1\n44.0 14.67 3 5", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

df = pd.DataFrame({"a": [1.0, None, 3.0, None], "b": [10.0, None, None, None], "c": [5.0, 6.0, 7.0, None]})
print(df)
print(df.dropna().shape)
print(df.dropna(how="all").shape)
print(df.dropna(subset=["a"]).shape)
print(df.dropna(thresh=2).shape)
print(df.dropna(axis=1).columns.tolist())`, caption: "Example 2", annotations: [
          { line: 8, note: "any gap: only row 0 survives" },
          { line: 12, note: "columns: every one has a gap" },
        ] },
        { type: "code", lang: "text", code: "     a     b    c\n0  1.0  10.0  5.0\n1  NaN   NaN  6.0\n2  3.0   NaN  7.0\n3  NaN   NaN  NaN\n(1, 3)\n(3, 3)\n(2, 3)\n(2, 3)\n[]", caption: "Output shown in the lesson (re-run: identical)." },
      ],
    },
    {
      id: "examples-3-5",
      heading: "Examples 3 to 5: fillna, neighbours, a strategy per column",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: fillna with a constant, a dictionary and statistics", "Example 4: ffill, bfill and interpolate", "Example 5: A strategy per column"],
      blocks: [
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

df = pd.DataFrame({"price": [10.0, None, 14.0, None, 30.0], "city": ["Oslo", None, "Rome", "Oslo", None]})
print(df["price"].fillna(0).tolist())
print(df.fillna({"price": -1.0, "city": "unknown"}))
mean = df["price"].mean()
median = df["price"].median()
print(mean, median)
filled = df["price"].fillna(mean)
print(filled.tolist(), filled.mean() == mean)
print(round(df["price"].std(), 2), round(filled.std(), 2))
print(df["price"].isna().sum(), filled.isna().sum())`, caption: "Example 3", annotations: [
          { line: 8, note: "a value per column" },
          { line: 13, note: "the mean is unchanged" },
          { line: 14, note: "the spread shrinks: 10.58 → 7.48" },
        ] },
        { type: "code", lang: "text", code: "[10.0, 0.0, 14.0, 0.0, 30.0]\n   price     city\n0   10.0     Oslo\n1   -1.0  unknown\n2   14.0     Rome\n3   -1.0     Oslo\n4   30.0  unknown\n18.0 14.0\n[10.0, 18.0, 14.0, 18.0, 30.0] True\n10.58 7.48\n2 0", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import pandas as pd

s = pd.Series([None, 10.0, None, None, 16.0, None, 20.0])
print(s.ffill().tolist())
print(s.bfill().tolist())
print(s.interpolate().round(2).tolist())
print(s.isna().sum(), s.ffill().isna().sum(), s.interpolate().isna().sum())`, caption: "Example 4: a time series with gaps", annotations: [
          { line: 3, note: "a gap at the start" },
          { line: 7, note: "4 gaps; 1 left after ffill and after interpolate" },
        ] },
        { type: "code", lang: "text", code: "[nan, 10.0, 10.0, 10.0, 16.0, 16.0, 20.0]\n[10.0, 10.0, 16.0, 16.0, 16.0, 20.0, 20.0]\n[nan, 10.0, 12.0, 14.0, 16.0, 18.0, 20.0]\n4 1 1", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

raw = pd.DataFrame({"id": [1.0, 2.0, None, 4.0, 5.0], "temp": [20.0, None, 24.0, None, 28.0],
                    "sales": [100.0, None, 80.0, 120.0, None], "label": ["a", None, "c", "d", None]})
print(raw.isna().sum().to_dict())
clean = (raw.dropna(subset=["id"])
         .assign(temp=lambda t: t["temp"].interpolate(),
                 sales=lambda t: t["sales"].fillna(0.0),
                 label=lambda t: t["label"].fillna("unknown")))
print(clean)
print(clean.isna().sum().sum(), len(raw), len(clean))
print(raw["sales"].mean(), clean["sales"].mean())`, caption: "Example 5: one rule per column", annotations: [
          { line: 9, note: "no id: drop the row" },
          { line: 10, note: "smooth measurement: interpolate" },
          { line: 11, note: "no sale recorded: zero" },
          { line: 12, note: "label: `unknown`" },
          { line: 15, note: "before vs after: the fill moved the mean" },
        ] },
        { type: "code", lang: "text", code: "{'id': 1, 'temp': 2, 'sales': 2, 'label': 2}\n    id       temp  sales    label\n0  1.0  20.000000  100.0        a\n1  2.0  22.666667    0.0  unknown\n3  4.0  25.333333  120.0        d\n4  5.0  28.000000    0.0  unknown\n0 5 4\n100.0 55.0", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "callout", tone: "advanced", title: "Read the interpolated temps closely", md: "The row without an id (temp 24.0) is dropped **before** interpolating, so its reading is not used: the line runs from 20.0 to 28.0 over the remaining rows (22.67, 25.33). Order of steps matters." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "11",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Missing values at work", columns: [{ title: "How" }, { title: "Example" }], rows: [
          { label: "Auditing a delivery", cells: ["gap counts per column show which fields are reliable", "1"] },
          { label: "Keeping essential rows", cells: ["`dropna(subset=...)` instead of throwing away whole records", "2, 5"] },
          { label: "Completing sensor series", cells: ["forward fill and interpolation bridge short gaps in temperature or stock levels", "4"] },
          { label: "Documenting decisions", cells: ["a before-and-after table of counts and means shows what a rule changed", "5"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "12",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "`df[\"a\"] == np.nan`: finds nothing",
            "assuming empty text or `n/a` is missing while it is held as text",
            "`dropna()` with no arguments",
            "filling with 0 where 0 is a meaningful value",
            "reporting the std after a mean fill as if measured",
            "`df.fillna(0)` not stored",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`isna()`",
            "`replace` or `na_values` first",
            "`dropna(subset=[...])`",
            "a constant only when the gap means it",
            "say it was filled; compare before and after",
            "`df = df.fillna(0)`",
          ] }] },
        },
        {
          type: "example",
          example: {
            title: "Three of the mistakes, run (and the interpolation rules)",
            lang: "python",
            code: "import numpy as np\nimport pandas as pd\n\ndf = pd.DataFrame({\"a\": [1.0, np.nan, 3.0], \"b\": [\"x\", \"n/a\", \"\"]})\nprint((df[\"a\"] == np.nan).sum(), df[\"a\"].isna().sum())\nprint(df[\"b\"].isna().sum(), df[\"b\"].replace([\"n/a\", \"\"], np.nan).isna().sum())\ndf.fillna(0)\nprint(df[\"a\"].tolist())\nprint(pd.Series([10.0, None, 20.0]).interpolate().tolist())\nprint(pd.Series([10.0, None, None, 20.0]).interpolate().round(2).tolist())\nprint(pd.Series([10.0, 20.0, None]).interpolate().tolist())",
            run: "cpython",
            output: { kind: "text", text: "0 1\n0 2\n[1.0, nan, 3.0]\n[10.0, 15.0, 20.0]\n[10.0, 13.33, 16.67, 20.0]\n[10.0, 20.0, 20.0]" },
            walkthrough: [
              { lines: [5, 5], md: "`== np.nan` counts 0; `isna()` finds the gap." },
              { lines: [6, 6], md: "`\"n/a\"` and `\"\"` are text: 0 missing until `replace` turns them into `NaN`." },
              { lines: [7, 8], md: "`fillna` returned a new table that was thrown away: `df` keeps its gap." },
              { lines: [9, 11], md: "Linear interpolation: one gap → 15; two → 13.33, 16.67; a gap at the end takes the last value." },
            ],
          },
        },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 75 preview",
      kicker: "13",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Build", md: "On a later day, without the lesson: eight rows, numeric `temp` (three gaps), text `city` (two gaps), numeric `sales` (two gaps)." },
          { title: "Count", md: "Print the missing counts." },
          { title: "Treat", md: "One rule per column of your choice (drop, constant, median, interpolate); print the counts again." },
          { title: "Measure", md: "Compare the mean of `sales` before and after." },
          { title: "Check", md: "Final missing count 0 for every treated column; the report says what each rule was." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 75 (duplicates and dtypes)", md: "`duplicated`, `drop_duplicates`, `astype`, `to_numeric`, the categorical dtype. Look at one of today's tables: which column should be unique, and is any number stored as text?" },
      ],
    },
  ],
  takeaways: [
    "Missing values are `NaN`, `None` or `NaT`: find them with `isna()` and `notna()`, never with `==`.",
    "`df.isna().sum()`, `df.isna().mean()`, `df[df[\"a\"].isna()]`; `sum` and `mean` skip gaps by default.",
    "`dropna` has `how`, `subset`, `thresh`, `axis`: prefer `subset` to keep useful data.",
    "`s.fillna(0)`, `s.fillna(s.median())`, a dictionary; `ffill`, `bfill`, `interpolate` for ordered data.",
    "The strategy depends on what the gap means: keep the original, state the rule and the number of values changed.",
  ],
  omitted: [
    { heading: "Revision notes", reason: "Its four lines are merged into the takeaways card (the sheet's quick-revision card)." },
  ],
});
