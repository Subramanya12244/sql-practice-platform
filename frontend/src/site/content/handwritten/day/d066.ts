import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d066.md (Daily day 66). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d066",
  sourceHash: "1a2a064b675d",
  title: "Day 66: NumPy aggregations: sum, mean, std, axis, cumsum, argmax and nan functions",
  summary: "An aggregation collapses many values into fewer: sum, mean, min, max, std and var work on a whole array or along one axis (the axis you name disappears), cumsum and diff keep running results, argmax, argmin and argsort return positions, and the nan functions skip missing values.",
  author: "TC09",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC09", notes: [
    "Content: passed (HTC09, 2026-12-23). sourceHash matches (gate 64/64 for the batch); read side by side with daily/days/d066.md in full; all 14 source fences verbatim (script); 6 printed python blocks re-run with ./.venv-daily/bin/python -I (pandas 2.3.3, NumPy 2.5.5): all match the printed output; 1 added cpython example re-run (matches); every annotation and walkthrough line read against its code (none on a blank line); diagram edges, labels, tones and transform/frame headers checked against the code. Source issue handled: `np.diff` undoes `cumsum` only from the 2nd value (transform caption and Example 3 annotation). Worked trace re-derived (21, [3, 7, 11], [12, 9], argmax [2, 2], cumsum [[2, 6, 12], [1, 4, 9]]).",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (19 drawn); PDF JSON 17 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; diagram specs read (edge direction, node count 7 or fewer, labels); no unbreakable compare side-title token over 20 characters (29 fit in earlier DOM scans). Limitation: the DOM JSON qa/tn/daily-common-09-visual-{desktop,mobile}.json did not exist at review time, so overflow, contrast, heading order and console errors are not checked here; no screenshots, so pixel-level rendering is not checked.",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Summarise an array with `sum`, `mean`, `min`, `max`, `std` and `var`, as functions and as methods.",
          "Use `axis` to summarise down columns (`axis=0`) or across rows (`axis=1`), and predict the result's shape.",
          "Build running totals with `cumsum` and `cumprod`, and differences with `np.diff`.",
          "Find positions with `argmax`, `argmin` and `argsort`, and use them to look up matching labels.",
          "Handle missing values in aggregations with `np.nanmean` and `np.nansum`.",
        ] },
      ],
    },
    {
      id: "aggregation",
      heading: "Aggregation: many numbers in, fewer out",
      kicker: "2",
      covers: ["Understand", "Aggregation: many numbers in, fewer numbers out"],
      blocks: [
        {
          type: "compare",
          left: { title: "Day 65: element-wise", tone: "graphite", blocks: [{ type: "prose", md: "Each operation returns an array of the **same shape** as its input." }] },
          right: { title: "Day 66: aggregation", tone: "result", blocks: [{ type: "prose", md: "An **aggregation** (a *reduction*) collapses many values into fewer, often one number." }] },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Ten values in, one number out",
            desc: "The array a from Example 1 has ten values. Each aggregation collapses all ten into a single number: sum 52, min 2, max 9, mean 5.2. These values are the lesson's printed output for Example 1.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "a", label: "a (10 values)", sub: "[4, 8, 6, 5, 3, ...]", shape: "db" },
              { id: "sum", label: "a.sum()", sub: "52", tone: "result", shape: "pill" },
              { id: "mean", label: "a.mean()", sub: "5.2", tone: "result", shape: "pill" },
              { id: "mm", label: "a.min(), a.max()", sub: "2, 9", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "a", to: "sum", label: "collapse" },
              { from: "a", to: "mean", label: "collapse" },
              { from: "a", to: "mm", label: "collapse" },
            ],
            caption: "Values from Example 1's printed output.",
          },
        },
        { type: "glossary", items: [
          { term: "standard deviation", md: "how spread out the values are around their mean: small = readings cluster tightly, large = they vary widely" },
          { term: "variance", md: "the standard deviation **squared**" },
          { term: "method vs function", md: "`a.mean()` and `np.mean(a)` do the same thing; the method form is more common" },
        ] },
        { type: "comparison", title: "Which standard deviation?", columns: [{ title: "Divides by" }, { title: "Who uses it" }], rows: [
          { label: "`a.std()` (`ddof=0`)", cells: ["`n`: **population** std", "NumPy default"] },
          { label: "`a.std(ddof=1)`", cells: ["`n - 1`: **sample** std", "pandas and many other tools"] },
        ], note: "Forgetting `ddof` is the most common reason a NumPy result disagrees slightly with a spreadsheet or pandas. Example 1: `2.4` vs `2.5298`." },
      ],
    },
    {
      id: "axis",
      heading: "The axis argument: the axis you name vanishes",
      kicker: "3",
      layout: "wide",
      covers: ["The axis argument"],
      blocks: [
        { type: "callout", tone: "definition", title: "Memory aid", md: "**The axis you name is the one that vanishes.** `t` has shape `(3, 4)`: 3 rows (days), 4 columns (sensors). `axis=0` removes the 3 → `(4,)`; `axis=1` removes the 4 → `(3,)`. No `axis`: everything collapses to one number." },
        {
          type: "transform",
          inputs: [{ type: "array", name: "t", values: [[2, 4, 6, 8], [1, 3, 5, 7], [10, 20, 30, 40]], dtype: "int64", highlight: { axis: 0, tone: "definition" }, caption: "shape (3, 4)" }],
          op: "t.sum(axis=0)",
          opLang: "python",
          output: { type: "array", values: [13, 27, 41, 55], caption: "shape (4,): one per column" },
          caption: "`axis=0` walks **down** axis 0, combining the rows. Values from Example 2's printed output.",
        },
        {
          type: "transform",
          inputs: [{ type: "array", name: "t", values: [[2, 4, 6, 8], [1, 3, 5, 7], [10, 20, 30, 40]], dtype: "int64", highlight: { axis: 1, tone: "advanced" }, caption: "shape (3, 4)" }],
          op: "t.sum(axis=1)",
          opLang: "python",
          output: { type: "array", values: [20, 16, 100], caption: "shape (3,): one per row" },
          caption: "`axis=1` walks **across** the columns, one total per row (Example 2).",
        },
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "prose", md: "\"`axis=0` works along the rows, so I get one value per row.\"" }] },
          right: { title: "What happens", tone: "result", blocks: [{ type: "prose", md: "`axis=0` means \"walk down axis 0\": the rows combine, leaving **one value per column**. Unsure? Check the result's `shape`." }] },
        },
        {
          type: "transform",
          inputs: [{ type: "array", name: "t", values: [[2, 4, 6, 8], [1, 3, 5, 7], [10, 20, 30, 40]], caption: "shape (3, 4)" }],
          op: "t - t.mean(axis=1, keepdims=True)",
          opLang: "python",
          output: { type: "array", values: [[-3.0, -1.0, 1.0, 3.0], [-3.0, -1.0, 1.0, 3.0], [-15.0, -5.0, 5.0, 15.0]], caption: "each row minus its own mean" },
          caption: "`keepdims=True` keeps the collapsed axis with length 1: the means have shape `(3, 1)` and **broadcast** back against `t` (Day 65). Output from Example 2.",
        },
      ],
    },
    {
      id: "cumulative",
      heading: "Cumulative functions and differences",
      kicker: "4",
      covers: ["Cumulative functions and differences"],
      blocks: [
        { type: "callout", tone: "definition", title: "Keep the running result", md: "A cumulative function keeps the running result instead of collapsing it: same length as the input. `np.cumsum([1, 2, 3, 4])` is `[1, 3, 6, 10]`. `np.cumprod` does the same with products (compounding growth rates). Both accept `axis`." },
        {
          type: "transform",
          inputs: [{ type: "array", name: "sales", values: [5, 3, 8, 2] }],
          op: "np.cumsum(sales)",
          opLang: "python",
          output: { type: "array", name: "run", values: [5, 8, 16, 18], caption: "running total, length 4" },
          caption: "Example 3.",
        },
        {
          type: "transform",
          inputs: [{ type: "array", name: "run", values: [5, 8, 16, 18] }],
          op: "np.diff(run)",
          opLang: "python",
          output: { type: "array", values: [3, 8, 2], caption: "length 3: one shorter" },
          caption: "`np.diff` is the inverse of `cumsum`: each value minus the one before it. The first value has nothing before it, so the result is one shorter (and `sales[0]` is not recovered).",
        },
      ],
    },
    {
      id: "positions",
      heading: "Finding positions: argmax, argmin, argsort",
      kicker: "5",
      covers: ["Finding positions: argmax, argmin and argsort"],
      blocks: [
        { type: "prose", md: "`a.max()` says **how large**, not **where**. `a.argmax()` returns the **index** of the largest value (the first one on a tie); `a.argmin()` the smallest. Hold the labels in a separate array and look them up with the position." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "names[sales.argmax()] gives the label of the maximum",
            desc: "sales is [120, 340, 95, 310]. sales.argmax() returns position 1, where 340 is. names[1] is south. This is Example 4's printed output: 340 1 south.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "sales", label: "sales", sub: "[120, 340, 95, 310]", shape: "db" },
              { id: "arg", label: "sales.argmax()", sub: "1", tone: "definition", shape: "pill" },
              { id: "names", label: "names[1]", sub: "names = north, south...", tone: "definition" },
              { id: "ans", label: "\"south\"", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "sales", to: "arg", label: "position of max" },
              { from: "arg", to: "names", label: "index" },
              { from: "names", to: "ans" },
            ],
          },
        },
        { type: "table", columns: ["Expression", "Example 4 value"], rows: [
          ["`np.argsort(sales)`", "`[2, 0, 3, 1]`: positions in ascending order"],
          ["`names[order]`", "`['east', 'north', 'west', 'south']`"],
          ["`names[np.argsort(-sales)][:2]`", "`['south', 'west']`: top two"],
          ["`t.argmax(axis=1)` on `[[3, 9, 2], [7, 1, 8]]`", "`[1, 2]`: winning column per row"],
        ], caption: "`a[np.argsort(a)]` is the sorted array. Values as printed in the lesson." },
      ],
    },
    {
      id: "missing",
      heading: "Missing values and aggregation",
      kicker: "6",
      covers: ["Missing values and aggregation"],
      blocks: [
        { type: "callout", tone: "warning", title: "nan is contagious", md: "`np.nan` (\"not a number\") is a float. One `nan` makes an ordinary aggregation `nan`: `np.array([1.0, np.nan, 3.0]).mean()` is `nan`, not 2.0." },
        {
          type: "compare",
          left: { title: "Ordinary", tone: "warning", blocks: [{ type: "code", lang: "python", code: "print(r.mean(), r.sum())" }, { type: "prose", md: "`nan nan`" }] },
          right: { title: "nan-aware", tone: "result", blocks: [{ type: "code", lang: "python", code: "print(np.nanmean(r), np.nansum(r), np.nanmax(r))" }, { type: "prose", md: "`24.0 96.0 30.0`" }] },
          verdict: "Example 5: `r = [20.0, nan, 24.0, 22.0, nan, 30.0]`. Also `np.nanmin`, `np.nanstd`.",
        },
        { type: "bullets", style: "arrow", items: [
          "`np.isnan(a)` gives the mask of missing positions; `np.isnan(a).sum()` counts them.",
          "Before trusting a summary, decide whether missing values are rare enough to skip or whether they change the meaning of the result.",
        ] },
      ],
    },
    {
      id: "why-trace-floats",
      heading: "Why it matters, a worked trace, int and float",
      kicker: "7",
      covers: ["Why it matters in data work", "A worked trace", "Integer and float results"],
      blocks: [
        { type: "callout", tone: "result", title: "Why it matters", md: "Summaries are the first thing anyone asks of a dataset: total, average, spread, best and worst. `axis` turns one call into \"average per sensor\" or \"total per day\". Normalising needs a mean and a std; spotting outliers needs a spread. The right axis is the difference between a correct table and a **plausible wrong one**." },
        {
          type: "trace",
          code: "t = np.array([[2, 4, 6], [1, 3, 5]])\ns = t.sum()\nc = t.sum(axis=0)\nr = t.sum(axis=1)\nm = t.argmax(axis=1)\nk = t.cumsum(axis=1)",
          steps: [
            { line: 1, vars: { "t.shape": "(2, 3)" } },
            { line: 2, vars: { s: "21" }, note: "everything collapses" },
            { line: 3, vars: { c: "[3, 7, 11]" }, note: "`2+1, 4+3, 6+5`, shape `(3,)`" },
            { line: 4, vars: { r: "[12, 9]" }, note: "`2+4+6`, `1+3+5`, shape `(2,)`" },
            { line: 5, vars: { m: "[2, 2]" }, note: "each row's largest value is in its last column" },
            { line: 6, vars: { k: "[[2, 6, 12], [1, 4, 9]]" } },
          ],
          caption: "The lesson's worked trace, values as stated in the lesson. Work one by hand each time you meet a new axis question.",
        },
        { type: "comparison", title: "Result types", columns: [{ title: "Returns" }], rows: [
          { label: "`mean`, `std`, `var`", cells: ["always floats"] },
          { label: "`sum` of integers", cells: ["an integer"] },
          { label: "testing a float result", cells: ["`round(x, 2)` or `np.isclose`, never `==`"] },
          { label: "`float(x)`, `.tolist()`", cells: ["plain Python values for other code"] },
        ] },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: "a.sum()\na.mean()\na.std(ddof=0)\na.max(axis=0)\nt.sum(axis=1, keepdims=True)", caption: "Aggregations", annotations: [
          { line: 3, note: "`ddof=1` gives the sample std" },
          { line: 4, note: "`axis` names the axis that disappears" },
          { line: 5, note: "keeps the collapsed axis with length 1" },
        ] },
        { type: "code", lang: "python", code: "np.cumsum(a)\nnp.diff(a)\na.argmax()\nnp.argsort(a)\nnp.nanmean(a)", caption: "Cumulative and positional" },
        { type: "table", columns: ["Expression", "Returns"], rows: [
          ["`a.sum()`, `a.mean()`", "Total and average of all values."],
          ["`a.min()`, `a.max()`", "Smallest and largest value."],
          ["`a.std()`, `a.var()`", "Population standard deviation and variance."],
          ["`t.sum(axis=0)`", "One value per column (rows collapse)."],
          ["`t.sum(axis=1)`", "One value per row (columns collapse)."],
          ["`np.cumsum(a)`, `np.cumprod(a)`", "Running total, running product."],
          ["`np.diff(a)`", "Differences between neighbours, length n - 1."],
          ["`a.argmax()`, `a.argmin()`", "Index of the largest and smallest value."],
          ["`np.argsort(a)`", "Positions that sort the array ascending."],
          ["`np.nanmean(a)`, `np.nansum(a)`", "Aggregations that ignore `nan`."],
          ["`np.isnan(a)`", "Mask of missing values."],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: basic aggregations, axis",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Basic aggregations", "Example 2: The axis argument"],
      blocks: [
        { type: "code", lang: "python", code: `import numpy as np

a = np.array([4, 8, 6, 5, 3, 2, 8, 9, 2, 5])
print(a.sum(), a.min(), a.max(), a.mean())
print(round(a.std(), 4), round(a.std(ddof=1), 4), round(a.var(), 2))
print(np.mean(a) == a.mean(), len(a), a.size)
print(round(a.sum() / len(a), 2))`, caption: "Example 1", annotations: [
          { line: 5, note: "`ddof=0` (default) vs `ddof=1`; rounded for stable output" },
          { line: 6, note: "function and method agree" },
          { line: 7, note: "the mean by hand" },
        ] },
        { type: "code", lang: "text", code: "52 2 9 5.2\n2.4 2.5298 5.76\nTrue 10 10\n5.2", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import numpy as np

t = np.array([[2, 4, 6, 8],
              [1, 3, 5, 7],
              [10, 20, 30, 40]])
print(t.sum())
print(t.sum(axis=0).tolist(), t.sum(axis=0).shape)
print(t.sum(axis=1).tolist(), t.sum(axis=1).shape)
print(t.mean(axis=0).round(2).tolist())
print(t.max(axis=1).tolist())
print(t.mean(axis=1, keepdims=True).shape)
print((t - t.mean(axis=1, keepdims=True)).round(1).tolist())`, caption: "Example 2: 3 days (rows) × 4 sensors (columns)", annotations: [
          { line: 7, note: "one value per sensor" },
          { line: 8, note: "one value per day" },
          { line: 11, note: "`(3, 1)`: broadcasts back" },
        ] },
        { type: "code", lang: "text", code: "136\n[13, 27, 41, 55] (4,)\n[20, 16, 100] (3,)\n[4.33, 9.0, 13.67, 18.33]\n[8, 7, 40]\n(3, 1)\n[[-3.0, -1.0, 1.0, 3.0], [-3.0, -1.0, 1.0, 3.0], [-15.0, -5.0, 5.0, 15.0]]", caption: "Output shown in the lesson (re-run: identical)." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: cumulative, arg functions",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: Cumulative functions and differences", "Example 4: argmax, argmin and argsort"],
      blocks: [
        { type: "code", lang: "python", code: `import numpy as np

sales = np.array([5, 3, 8, 2])
run = np.cumsum(sales)
print(run.tolist())
print(np.diff(run).tolist())
print(np.cumprod(np.array([1.1, 1.1, 1.1])).round(3).tolist())
t = np.array([[1, 2, 3], [4, 5, 6]])
print(t.cumsum(axis=1).tolist())
print(t.cumsum(axis=0).tolist())`, caption: "Example 3", annotations: [
          { line: 6, note: "`diff` undoes `cumsum` (from the 2nd value)" },
          { line: 7, note: "compounding 10% growth" },
          { line: 9, note: "running total along each row" },
          { line: 10, note: "running total down each column" },
        ] },
        { type: "code", lang: "text", code: "[5, 8, 16, 18]\n[3, 8, 2]\n[1.1, 1.21, 1.331]\n[[1, 3, 6], [4, 9, 15]]\n[[1, 2, 3], [5, 7, 9]]", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import numpy as np

names = np.array(["north", "south", "east", "west"])
sales = np.array([120, 340, 95, 310])
print(sales.max(), sales.argmax(), names[sales.argmax()])
print(sales.argmin(), names[sales.argmin()])
order = np.argsort(sales)
print(order.tolist(), names[order].tolist())
print(names[np.argsort(-sales)][:2].tolist())

t = np.array([[3, 9, 2], [7, 1, 8]])
print(t.argmax(axis=1).tolist(), t.argmin(axis=0).tolist())`, caption: "Example 4", annotations: [
          { line: 5, note: "value, position, label" },
          { line: 9, note: "negate to sort descending: top two" },
          { line: 12, note: "winning column per row; losing row per column" },
        ] },
        { type: "code", lang: "text", code: "340 1 south\n2 east\n[2, 0, 3, 1] ['east', 'north', 'west', 'south']\n['south', 'west']\n[1, 2] [0, 1, 0]", caption: "Output shown in the lesson (re-run: identical)." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: nan, a sensor summary",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 5: Missing values in aggregations", "Example 6: A realistic summary of sensors by day"],
      blocks: [
        { type: "code", lang: "python", code: `import numpy as np

r = np.array([20.0, np.nan, 24.0, 22.0, np.nan, 30.0])
print(r.mean(), r.sum())
print(np.nanmean(r), np.nansum(r), np.nanmax(r))
print(np.isnan(r).sum(), np.isnan(r).tolist())
filled = np.where(np.isnan(r), np.nanmean(r), r)
print(filled.tolist())
print(round(float(filled.std()), 3), round(float(np.nanstd(r)), 3))`, caption: "Example 5", annotations: [
          { line: 4, note: "one `nan` poisons both" },
          { line: 7, note: "fill gaps with the mean of the rest" },
          { line: 9, note: "filling with the mean shrinks the spread" },
        ] },
        { type: "code", lang: "text", code: "nan nan\n24.0 96.0 30.0\n2 [False, True, False, False, True, False]\n[20.0, 24.0, 24.0, 22.0, 24.0, 30.0]\n3.055 3.742", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import numpy as np

rng = np.random.default_rng(7)
temps = np.round(rng.normal(loc=[20, 25, 22], scale=[1, 4, 2], size=(5, 3)), 1)
sensors = np.array(["A", "B", "C"])
print(temps.tolist())
print(np.round(temps.mean(axis=0), 2).tolist())
print(np.round(temps.mean(axis=1), 2).tolist())
print(int(temps.mean(axis=1).argmax()) + 1)
print(sensors[temps.std(axis=0).argmin()])
print(np.round(np.diff(temps[:, 0]), 1).tolist())`, caption: "Example 6: 5 days × 3 sensors, seeded", annotations: [
          { line: 3, note: "seeded: same table every run" },
          { line: 7, note: "mean per sensor" },
          { line: 9, note: "hottest day, counted from 1" },
          { line: 10, note: "most stable sensor: lowest std" },
          { line: 11, note: "day-to-day change of sensor A" },
        ] },
        { type: "code", lang: "text", code: "[[20.0, 26.2, 21.5], [19.1, 23.2, 20.0], [20.1, 30.4, 21.0], [19.4, 27.0, 22.7], [20.1, 21.3, 21.9]]\n[19.74, 25.62, 21.42]\n[22.57, 20.77, 23.83, 23.03, 21.1]\n3\nA\n[-0.9, 1.0, -0.7, 0.7]", caption: "Output shown in the lesson (re-run: identical)." },
        {
          type: "dataframe",
          name: "temps (rows = days, columns = sensors)",
          columns: ["A", "B", "C"],
          index: ["day 1", "day 2", "day 3", "day 4", "day 5"],
          rows: [[20.0, 26.2, 21.5], [19.1, 23.2, 20.0], [20.1, 30.4, 21.0], [19.4, 27.0, 22.7], [20.1, 21.3, 21.9]],
          highlight: { rows: [2], cols: [0], tone: "result" },
          caption: "Example 6's printed table. Day 3 has the highest daily mean (23.83); sensor A has the lowest std.",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "12",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Aggregations at work", columns: [{ title: "Tool" }, { title: "Example" }], rows: [
          { label: "Per-group summaries", cells: ["`mean(axis=0)` per sensor, `mean(axis=1)` per day; later `GROUP BY` and pandas `groupby`", "2 and 6"] },
          { label: "Running totals and growth", cells: ["`cumsum` cumulative sales, `cumprod` compounding, `diff` period changes", "3"] },
          { label: "Best and worst", cells: ["`argmax`, `argmin`, `argsort` rank regions and look up names", "4"] },
          { label: "Quality checks", cells: ["`np.isnan(a).sum()` counts gaps, `nanmean` summarises the rest; a large std flags a sensor", "5"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "13",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "reading `axis=0` as \"per row\"",
            "NumPy `std` vs pandas: a small difference",
            "`mean` of data with `nan` → `nan`",
            "`max()` when you need the position",
            "built-in `sum()` on a 2D array",
            "subtracting `t.mean(axis=1)` from `t`",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "compare the result's `shape` with what you expected",
            "the cause is `ddof`: use `ddof=1`",
            "`np.nanmean`, or fill the gaps",
            "`argmax()`",
            "`a.sum()`",
            "`keepdims=True`",
          ] }] },
        },
        {
          type: "example",
          example: {
            title: "Two of the mistakes, run",
            lang: "python",
            code: "import numpy as np\n\nt = np.array([[2, 4, 6, 8],\n              [1, 3, 5, 7],\n              [10, 20, 30, 40]])\nprint(sum(t).tolist(), t.sum())\ntry:\n    t - t.mean(axis=1)\nexcept ValueError as e:\n    print(\"ValueError:\", e)\nprint((t - t.mean(axis=1, keepdims=True)).shape)\nprint(round(float(np.std([4, 8, 6])), 4), round(float(np.std([4, 8, 6], ddof=1)), 4))",
            run: "cpython",
            output: { kind: "text", text: "[13, 27, 41, 55] 136\nValueError: operands could not be broadcast together with shapes (3,4) (3,) \n(3, 4)\n1.633 2.0" },
            walkthrough: [
              { lines: [6, 6], md: "Built-in `sum` adds the rows and returns an **array**; `t.sum()` gives one number." },
              { lines: [7, 10], md: "Row means of shape `(3,)` cannot broadcast against `(3, 4)`." },
              { lines: [11, 11], md: "With `keepdims=True` the means are `(3, 1)` and it works." },
              { lines: [12, 12], md: "Same three numbers: `ddof=0` and `ddof=1` differ." },
            ],
          },
        },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 67 preview",
      kicker: "14",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Build", md: "On a later day, without the lesson: `t = np.arange(1, 13).reshape(3, 4)`." },
          { title: "Summarise", md: "Total, mean of each column, sum of each row, running total of the flattened array, position of the largest value in each row." },
          { title: "Gaps", md: "Set one value of a float copy to `np.nan`; print the mean with and without ignoring it." },
          { title: "Check", md: "Total 78, column means `[5.0, 6.0, 7.0, 8.0]`, row sums `[10, 26, 42]`, largest value of every row in column 3." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 67 (NumPy mini-project)", md: "A sensor readings analysis: clean an array, mask bad values, normalise, report summary statistics. Write down in a comment which tools from Days 63 to 66 you would use for each of the four steps, and try `np.isnan` and `np.nanmean` on a small array containing `np.nan`." },
      ],
    },
  ],
  takeaways: [
    "Aggregations collapse many values; `sum`, `mean`, `min`, `max`, `std`, `var` exist as methods and functions.",
    "The axis you name disappears: `axis=0` gives one value per column, `axis=1` one per row.",
    "`keepdims=True` keeps shape `(n, 1)` so the result broadcasts back.",
    "`std` uses `n` by default; `ddof=1` gives the sample std that pandas reports.",
    "`cumsum` running total, `diff` one shorter; `argmax` gives the first index of the maximum, `argsort` the sorting positions.",
    "One `nan` poisons an aggregation: use `nanmean`, `nansum`, and count gaps with `isnan`.",
  ],
  omitted: [
    { heading: "Revision notes", reason: "Its four lines are merged into the takeaways card (the sheet's quick-revision card)." },
  ],
});
