import { defineConceptNote } from "../../../lib/klib/types";

/** C3 (klib stage 2): visual entry note. Long-form theory: Daily d079 (groupby 1) and d080 (agg and transform). */
export default defineConceptNote({
  version: 1,
  id: "pandas-groupby",
  subject: "pandas-numpy",
  category: "GroupBy and aggregation",
  title: "pandas groupby: split-apply-combine, agg vs transform vs filter",
  difficulty: "Intermediate",
  summary: "groupby splits a DataFrame into groups by key, applies a function to each group and combines the results: agg returns one row per group, transform returns one value per original row, filter keeps or drops whole groups.",
  keywords: ["groupby", "split-apply-combine", "agg", "aggregate", "transform", "filter", "named aggregation", "as_index", "share of total", "pandas"],
  tags: ["pandas", "groupby", "aggregation"],
  estMinutes: 12,
  topics: ["pandas-groupby", "pandas-aggregation"],
  prerequisites: ["day:d068", "day:d071"],
  related: ["klib:pandas-merge", "day:d080", "guide:sql-vs-pandas", "note:group-by", "vn:subject:pandas"],
  status: "published",
  covers: {
    tags: ["pandas groupby", "named aggregation", "transform", "aggregation"],
    learningTopics: ["python-pandas"],
    notes: ["python-pandas"],
  },

  learn: [
    "The split-apply-combine model behind every `groupby` call.",
    "The output shape of `agg`, `transform` and `filter`, and how to pick the right one.",
    "Named aggregation for flat, readable result columns.",
    "How pandas groupby maps to SQL `GROUP BY`, window functions and `HAVING`.",
  ],
  definition:
    "`DataFrame.groupby(keys)` returns a **GroupBy** object that represents the rows split into groups by the values of one or more keys. Calling a method on it **applies** a function to each group and **combines** the results: an **aggregation** (`agg`, `sum`, `size` …) gives one row per group, a **transformation** (`transform`, `rank`, `cumsum` …) gives a result aligned with the original rows, and a **filtration** (`filter`) returns the original rows of the groups that pass a test.",
  why:
    "Most analysis questions are per-group: revenue per customer, each line's share of its customer's total, customers with at least two orders. Looping over groups by hand is long and slow; `groupby` expresses each question in one line, provided you choose the operation whose output shape matches the question.",
  analogy:
    "Sorting receipts into one envelope per customer (split), working something out for each envelope (apply), then either writing one summary line per envelope (agg) or writing the envelope's total on every receipt inside it (transform).",
  howItWorks: [
    {
      heading: "Split, apply, combine",
      blocks: [
        { type: "steps", items: [
          { title: "Split", md: "`df.groupby(\"customer\")` records which rows belong to each key value. Nothing is computed yet." },
          { title: "Apply", md: "A function runs on each group: a reduction (`sum`), a same-length calculation (`transform(\"sum\")`), or a test (`filter`)." },
          { title: "Combine", md: "pandas stitches the per-group results together into a Series or DataFrame.", tone: "result" },
        ] },
      ],
    },
    {
      heading: "Three output shapes",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "Result rows" }, { title: "Use it for" }, { title: "SQL counterpart" }],
          rows: [
            { label: "`agg`", cells: ["One per group (keys become the index unless `as_index=False`).", "Totals, counts, averages per group.", "`GROUP BY`"] },
            { label: "`transform`", cells: ["Same length and index as the input.", "Share of group total, deviation from group mean, group-wise fill.", "Window function `OVER (PARTITION BY ...)`"] },
            { label: "`filter`", cells: ["Original rows of the groups that pass.", "Keep customers with at least N orders.", "`HAVING`, but returning detail rows"] },
          ],
        },
      ],
    },
    {
      heading: "Named aggregation",
      blocks: [
        { type: "code", lang: "python", code: "df.groupby(\"region\", as_index=False).agg(\n    orders=(\"rep\", \"size\"),\n    revenue=(\"revenue\", \"sum\"),\n)", caption: "Each keyword is an output column: `name=(column, function)`. Flat column names, no MultiIndex header." },
        { type: "callout", tone: "tip", title: "Missing keys", md: "By default rows whose key is `NaN` are dropped from the groups (`dropna=True`). Pass `dropna=False` to keep them as their own group." },
      ],
    },
  ],
  visual: [
    {
      type: "transform",
      inputs: [{
        type: "dataframe", name: "orders", columns: ["customer", "amount"], index: [0, 1, 2, 3, 4, 5],
        rows: [["Asha", 120], ["Ben", 40], ["Asha", 80], ["Chen", 300], ["Ben", 35], ["Asha", 50]],
        highlight: { rows: [0, 2, 5], tone: "definition" },
      }],
      op: "orders.groupby(\"customer\")[\"amount\"].agg([\"sum\", \"count\"])",
      opLang: "python",
      output: {
        type: "dataframe", name: "one row per group", columns: ["sum", "count"], index: ["Asha", "Ben", "Chen"],
        rows: [[250, 3], [75, 2], [300, 1]],
        highlight: { rows: [0], tone: "definition" },
      },
      caption: "**agg** collapses each group to one row: Asha's three rows (highlighted) become one.",
    },
    {
      type: "transform",
      inputs: [{
        type: "dataframe", name: "orders", columns: ["customer", "amount"], index: [0, 1, 2, 3, 4, 5],
        rows: [["Asha", 120], ["Ben", 40], ["Asha", 80], ["Chen", 300], ["Ben", 35], ["Asha", 50]],
      }],
      op: "orders.groupby(\"customer\")[\"amount\"].transform(\"sum\")",
      opLang: "python",
      output: {
        type: "dataframe", name: "same rows, group value on each", columns: ["customer", "amount", "customer_total"], index: [0, 1, 2, 3, 4, 5],
        rows: [["Asha", 120, 250], ["Ben", 40, 75], ["Asha", 80, 250], ["Chen", 300, 300], ["Ben", 35, 75], ["Asha", 50, 250]],
        highlight: { cols: [2], tone: "result" },
      },
      caption: "**transform** keeps all six rows and repeats each group's total on its rows, ready for `amount / customer_total`.",
    },
  ],
  syntax: {
    lang: "python",
    template: "df.groupby({keys}{options})[{column}].{method}({function})",
    parts: [
      { key: "keys", label: "keys", md: "A column name, a list of names, or a Series aligned with `df`." },
      { key: "options", label: "options", md: "`as_index=False` keeps keys as columns; `dropna=False` keeps NaN keys; `sort=False` keeps first-seen order.", optional: true },
      { key: "column", label: "column selection", md: "Restrict to the columns you need before applying.", optional: true },
      { key: "method", label: "method", md: "`agg` / `sum` / `size` (one row per group), `transform` (same length), `filter` (whole groups).", tone: "definition" },
      { key: "function", label: "function", md: "A name such as `\"sum\"`, a list of names, named-aggregation pairs, or your own function.", tone: "result" },
    ],
  },
  examples: [
    {
      title: "agg, transform and filter on the same orders",
      lang: "python",
      code: `import pandas as pd

orders = pd.DataFrame({
    "customer": ["Asha", "Ben", "Asha", "Chen", "Ben", "Asha"],
    "amount": [120, 40, 80, 300, 35, 50],
})
g = orders.groupby("customer")["amount"]

per_customer = g.agg(["sum", "count"]).reset_index()
print(per_customer.to_string(index=False))

orders["customer_total"] = g.transform("sum")
orders["share"] = (orders["amount"] / orders["customer_total"]).round(2)
print(orders.to_string())

repeat = orders.groupby("customer").filter(lambda grp: len(grp) >= 2)
print("rows kept by filter:", repeat.index.tolist())`,
      run: "cpython",
      output: {
        kind: "text",
        text: `customer  sum  count
    Asha  250      3
     Ben   75      2
    Chen  300      1
  customer  amount  customer_total  share
0     Asha     120             250   0.48
1      Ben      40              75   0.53
2     Asha      80             250   0.32
3     Chen     300             300   1.00
4      Ben      35              75   0.47
5     Asha      50             250   0.20
rows kept by filter: [0, 1, 2, 4, 5]`,
      },
      walkthrough: [
        { lines: [3, 7], md: "Six order lines for three customers. `g` is the grouped `amount` column; nothing has been computed yet." },
        { lines: [9, 10], md: "`agg` reduces each group to one row: three rows out. `reset_index()` turns the `customer` index back into a column." },
        { lines: [12, 14], md: "`transform(\"sum\")` returns six values aligned with the original index, so it can be assigned as a column. Each line's share of its customer's total follows directly: Asha's 120 is 0.48 of 250." },
        { lines: [16, 17], md: "`filter` keeps every original row of the groups that pass. Chen has one order, so row 3 is dropped; the other rows keep their original index." },
      ],
    },
    {
      title: "Named aggregation with several columns",
      lang: "python",
      code: `import pandas as pd

sales = pd.DataFrame({
    "region": ["North", "South", "North", "South", "North"],
    "rep": ["Ivy", "Raj", "Ivy", "Mo", "Lea"],
    "units": [5, 3, 2, 7, 4],
    "revenue": [500.0, 270.0, 210.0, 640.0, 380.0],
})

summary = (
    sales.groupby("region", as_index=False)
    .agg(
        orders=("rep", "size"),
        reps=("rep", "nunique"),
        revenue=("revenue", "sum"),
        avg_units=("units", "mean"),
    )
    .sort_values("revenue", ascending=False)
)
print(summary.to_string(index=False))`,
      run: "cpython",
      output: {
        kind: "text",
        text: `region  orders  reps  revenue  avg_units
 North       3     2   1090.0   3.666667
 South       2     2    910.0   5.000000`,
      },
      walkthrough: [
        { lines: [3, 8], md: "Five sales rows in two regions; North has two rows for Ivy." },
        { lines: [10, 11], md: "`as_index=False` keeps `region` as an ordinary column in the result." },
        { lines: [12, 17], md: "Each keyword names an output column and pairs a source column with a function: `size` counts rows, `nunique` counts distinct reps (2 in North, not 3), `sum` and `mean` summarise numbers." },
        { lines: [18, 20], md: "The result is a normal DataFrame, so it can be sorted and printed: North 500 + 210 + 380 = 1090." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Using agg and merging back by hand",
      wrong: { lang: "python", code: "totals = df.groupby(\"customer\")[\"amount\"].sum().rename(\"total\")\ndf = df.merge(totals, on=\"customer\")\ndf[\"share\"] = df[\"amount\"] / df[\"total\"]" },
      right: { lang: "python", code: "df[\"share\"] = df[\"amount\"] / df.groupby(\"customer\")[\"amount\"].transform(\"sum\")" },
      why: "When the result must line up with the original rows, `transform` does it in one step and keeps the original index and order.",
    },
    {
      title: "Forgetting the keys became the index",
      wrong: { lang: "python", code: "out = df.groupby(\"region\").agg(total=(\"revenue\", \"sum\"))\nout[\"region\"]  # KeyError: 'region'" },
      right: { lang: "python", code: "out = df.groupby(\"region\", as_index=False).agg(total=(\"revenue\", \"sum\"))\n# or: out = out.reset_index()" },
      why: "By default the group keys form the result's index, not a column.",
    },
    {
      title: "A transform function that changes the length",
      wrong: { lang: "python", code: "df.groupby(\"customer\")[\"amount\"].transform(lambda s: s.nlargest(2))" },
      right: { lang: "python", code: "rank = df.groupby(\"customer\")[\"amount\"].rank(ascending=False, method=\"first\")\ntop2 = df[rank <= 2]" },
      why: "`transform` is meant to return one value per group or a result the same length as the group. A shorter result is not rejected: pandas realigns it on the index, fills the other rows with NaN and turns the column into float, so the mistake is silent. To select rows, rank within groups and filter.",
    },
  ],
  whenToUse: [
    "`agg`: one summary row per group (totals, counts, means) for reports.",
    "`transform`: per-row values that depend on the row's group (shares, z-scores within group, group-wise fill of missing values).",
    "`filter`: keep or drop all rows of groups that meet a condition.",
  ],
  whenNotToUse: [
    "Data that already lives in a database and is large: aggregate in SQL and fetch the summary (see Daily e115).",
    "Row-by-row logic with no grouping: use vectorised column operations instead.",
  ],
  interview: [
    { q: "What does split-apply-combine mean?", a: "Split the rows into groups by key, apply a function to each group independently, and combine the per-group results into one output. pandas groupby implements it.", level: "Beginner" },
    { q: "What is the difference between agg and transform?", a: "`agg` reduces each group to one row, so the output has one row per group. `transform` returns a result aligned with the input rows, repeating or computing a group-based value for every row.", level: "Intermediate" },
    { q: "How do you write SQL HAVING in pandas?", a: "Either aggregate and filter the summary (`agg` then a boolean mask), or keep the detail rows of qualifying groups with `groupby(...).filter(func)` or a mask built from `transform`, such as `df[g[\"id\"].transform(\"size\") >= 3]`.", level: "Intermediate" },
    { q: "Why use named aggregation?", a: "It gives each output column an explicit name with `name=(column, function)`, avoiding the MultiIndex header produced by passing a dict of lists.", level: "Beginner" },
  ],
  deeperReading: [
    { entryId: "day:d079", label: "Daily d079: groupby 1 (split-apply-combine, named aggregation)", href: "/daily/day/79" },
    { entryId: "day:d080", label: "Daily d080: groupby 2 (agg, transform, filter, ranking)", href: "/daily/day/80" },
    { entryId: "guide:sql-vs-pandas", label: "Concept guide: SQL vs pandas", href: "/concepts/sql-vs-pandas" },
    { entryId: "note:python-pandas", label: "Theory note: pandas overview", href: "/notes/python-pandas" },
    { entryId: "vn:subject:pandas", label: "Visual Notes: pandas subject map", href: "/visual-notes/subject/pandas" },
    { entryId: "tool:data", label: "Pandas and NumPy Visual Studio", href: "/visual/data" },
  ],
  practice: [
    { kind: "python-exercise", ref: "pandas-groupby-agg", href: "/practice/python/pandas-groupby-agg", label: "Revenue summary with pandas groupby" },
    { kind: "python-exercise", ref: "pandas-group-share-transform", href: "/practice/python/pandas-group-share-transform", label: "Share of department payroll (transform)" },
    { kind: "python-exercise", ref: "numpy-group-sum-bincount", href: "/practice/python/numpy-group-sum-bincount", label: "Group totals with bincount (no pandas)" },
    { kind: "daily", ref: "d079", href: "/daily/day/79", label: "Day 79: groupby 1" },
    { kind: "daily", ref: "d080", href: "/daily/day/80", label: "Day 80: groupby 2, agg and transform" },
    { kind: "visual-tool", ref: "data", href: "/visual/data", label: "Pandas and NumPy Visual Studio" },
  ],
  revision: [
    "groupby = split → apply → combine; nothing runs until you call a method.",
    "agg: one row per group. transform: same length as input. filter: original rows of passing groups.",
    "Named aggregation: `agg(name=(col, func))` for flat columns.",
    "Keys become the index unless `as_index=False` (or `reset_index()`).",
    "SQL map: agg ≈ GROUP BY, transform ≈ window PARTITION BY, filter ≈ HAVING with detail rows.",
  ],
  keyTerms: [
    { term: "GroupBy object", md: "Lazy description of how rows are grouped; methods on it compute results." },
    { term: "Named aggregation", md: "`agg(output=(column, func))` syntax for explicitly named result columns." },
  ],
  references: ["pandas user guide: Group by: split-apply-combine", "pandas API reference: DataFrameGroupBy.agg, transform, filter"],
});
