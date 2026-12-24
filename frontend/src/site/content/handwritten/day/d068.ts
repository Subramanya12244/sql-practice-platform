import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d068.md (Daily day 68). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d068",
  sourceHash: "96d076b46e1c",
  title: "Day 68: pandas Series and DataFrame: index, columns, dtypes and alignment",
  summary: "pandas adds labels and mixed column types on top of NumPy: a Series is one labelled column (values, index, name), a DataFrame is a table of Series sharing one index, its attributes (shape, dtypes, index, columns) describe it, df[\"a\"] picks a Series and df[[\"a\"]] a DataFrame, and arithmetic between Series lines up by index label.",
  author: "TC09",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC09", notes: [
    "Content: passed (HTC09, 2026-12-23). sourceHash matches (gate 64/64 for the batch); read side by side with daily/days/d068.md in full; all 11 source fences verbatim (script); 5 printed python blocks re-run with ./.venv-daily/bin/python -I (pandas 2.3.3, NumPy 2.5.5): all match the printed output; 1 added cpython example re-run (matches); every annotation and walkthrough line read against its code (none on a blank line); diagram edges, labels, tones and transform/frame headers checked against the code. Alignment transform: `a`, `b` and `a + b` are unnamed Series, so the drawn headers are descriptive and contradict no name; Mistake walkthrough (tuple key) matches the re-run KeyError.",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (9 drawn); PDF JSON 13 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; diagram specs read (edge direction, node count 7 or fewer, labels); no unbreakable compare side-title token over 20 characters (29 fit in earlier DOM scans). Limitation: the DOM JSON qa/tn/daily-common-09-visual-{desktop,mobile}.json did not exist at review time, so overflow, contrast, heading order and console errors are not checked here; no screenshots, so pixel-level rendering is not checked.",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Build a `Series` from a list or a dictionary and a `DataFrame` from a dictionary of columns or a list of records.",
          "Explain the index, the column labels and the values, and read them with `.index`, `.columns` and `.values`.",
          "Read `shape`, `size`, `ndim`, `len()` and `dtypes` of a Series and a DataFrame.",
          "Pick one column (a Series) or several (a smaller DataFrame) with `df[\"col\"]` and `df[[\"a\", \"b\"]]`.",
          "Predict how arithmetic between two Series lines values up by index label, not by position.",
        ] },
      ],
    },
    {
      id: "arrays-to-labels",
      heading: "From arrays to labelled data",
      kicker: "2",
      covers: ["Understand", "From arrays to labelled data"],
      blocks: [
        { type: "comparison", title: "NumPy array vs pandas table", columns: [{ title: "NumPy array (Days 63-67)" }, { title: "pandas DataFrame" }], rows: [
          { label: "addressed by", cells: ["position", "**labels**: column names, row labels"] },
          { label: "types", cells: ["one type for everything", "each column its own type: numbers, text, dates"] },
          { label: "underneath", cells: ["a block of numbers", "every column is a NumPy array, so Day 65 vectorised arithmetic works"] },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "A DataFrame is a collection of Series that share one index",
            desc: "The whole table is the DataFrame. Each column, city and temp, is a Series. Both Series use the same row labels, the index 0, 1, 2. Picture a spreadsheet: the DataFrame is the whole sheet, each column is a Series.",
            provenance: "conceptual",
            direction: "right",
            groups: [{ id: "df", label: "DataFrame (the sheet)", tone: "definition", style: "solid" }],
            nodes: [
              { id: "idx", label: "index", sub: "row labels 0, 1, 2", tone: "advanced", group: "df", shape: "pill" },
              { id: "city", label: "Series \"city\"", sub: "Oslo, Rome, Lima", group: "df" },
              { id: "temp", label: "Series \"temp\"", sub: "4, 18, 22", group: "df" },
            ],
            edges: [
              { from: "idx", to: "city", label: "labels rows of" },
              { from: "idx", to: "temp", label: "labels rows of" },
            ],
            caption: "pandas is imported as `pd`; it is the main tool of Python data analysis.",
          },
        },
      ],
    },
    {
      id: "series",
      heading: "The Series",
      kicker: "3",
      covers: ["The Series"],
      blocks: [
        {
          type: "dataframe",
          name: "sales (Series, name=\"sales\")",
          columns: ["sales"],
          index: ["north", "south", "east"],
          rows: [[120], [85], [240]],
          dtypes: ["int64"],
          highlight: { rows: [1], tone: "result" },
          caption: "Three parts: the **values** (a NumPy array, one dtype), the **index** (one label per value) and the optional **name**. `sales[\"south\"]` returns 85 (Example 1).",
        },
        { type: "comparison", title: "Where the labels come from", columns: [{ title: "Index" }], rows: [
          { label: "`pd.Series([10, 20, 30])`", cells: ["default `0, 1, 2`: the same as positions"] },
          { label: "`index=[\"a\", \"b\", \"c\"]`", cells: ["your labels"] },
          { label: "`pd.Series({\"north\": 120, \"south\": 85})`", cells: ["the dictionary **keys**"] },
        ], note: "The label is part of the data, not just a position: the major difference from an array." },
      ],
    },
    {
      id: "alignment",
      heading: "Index alignment",
      kicker: "4",
      layout: "wide",
      covers: ["Index alignment"],
      blocks: [
        {
          type: "transform",
          inputs: [
            { type: "dataframe", name: "a", columns: ["a"], index: ["x", "y", "z"], rows: [[1], [2], [3]] },
            { type: "dataframe", name: "b", columns: ["b"], index: ["z", "y", "w"], rows: [[10], [20], [30]] },
          ],
          op: "a + b",
          opLang: "python",
          output: { type: "dataframe", name: "total", columns: ["a + b"], index: ["w", "x", "y", "z"], rows: [["NaN"], ["NaN"], [22.0], [13.0]], highlight: { rows: [0, 1], tone: "warning" }, caption: "labels in only one → NaN" },
          caption: "pandas matches by **index label**, not position: `y` is 2 + 20, `z` is 3 + 10. `w` and `x` have no partner, so `NaN` (pandas' missing marker; the ints become floats). Output from Example 2.",
        },
        {
          type: "compare",
          left: { title: "Power", tone: "result", blocks: [{ type: "prose", md: "The order of rows in the two Series **does not matter**." }] },
          right: { title: "Surprise", tone: "warning", blocks: [{ type: "prose", md: "A typo in a label (or a trailing space) **silently** produces missing values." }] },
        },
      ],
    },
    {
      id: "dataframe",
      heading: "The DataFrame",
      kicker: "5",
      covers: ["The DataFrame"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Two ways to build the same table",
            desc: "A dictionary of columns (each key a column name, each value a list of that column's values, all the same length) and a list of records (one dictionary per row, the shape JSON usually arrives in) both build a DataFrame. In records, a missing key becomes NaN.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "cols", label: "dict of columns", sub: "{\"city\": [...], ...}", tone: "definition", shape: "doc" },
              { id: "recs", label: "list of records", sub: "[{\"city\": ...}, ...]", tone: "definition", shape: "doc" },
              { id: "df", label: "pd.DataFrame(...)", sub: "columns + index + values", tone: "result", shape: "db" },
            ],
            edges: [
              { from: "cols", to: "df", label: "lists same length" },
              { from: "recs", to: "df", label: "missing key → NaN" },
            ],
            caption: "Example 3 builds the same table both ways: `df.equals(...)` prints `True`. Records are the shape of JSON data (Day 69).",
          },
        },
        {
          type: "dataframe",
          name: "rec (from records)",
          columns: ["city", "temp"],
          index: [0, 1, 2],
          rows: [["Oslo", 4.0], ["Rome", "NaN"], ["Lima", 22.0]],
          dtypes: ["object", "float64"],
          highlight: { cells: [[1, 1]], tone: "warning" },
          caption: "Example 3: the `{\"city\": \"Rome\"}` record has no `temp`. The NaN turns the column into `float64` (4.0, 22.0).",
        },
        { type: "comparison", title: "Each column has its own dtype", columns: [{ title: "dtype" }], rows: [
          { label: "whole numbers", cells: ["`int64`"] },
          { label: "decimals", cells: ["`float64`"] },
          { label: "text", cells: ["`object`: a Python object per cell, here a string"] },
        ], note: "`df.dtypes` lists them. A mixed table is not a problem, unlike a NumPy array, which forces one type." },
      ],
    },
    {
      id: "attributes-selecting",
      heading: "Basic attributes and selecting columns",
      kicker: "6",
      covers: ["Basic attributes", "Selecting columns by name"],
      blocks: [
        { type: "table", columns: ["Attribute", "For Example 4's 4 × 3 table"], rows: [
          ["`df.shape`", "`(4, 3)`: (rows, columns)"],
          ["`df.size`", "`12` cells"],
          ["`df.ndim`", "`2` (a Series: 1)"],
          ["`len(df)`", "`4` rows"],
          ["`df.index`, `df.columns`", "row labels, column labels"],
          ["`df.dtypes`, `df.values`", "dtype per column; the data as a NumPy array"],
        ], caption: "Values as printed in the lesson." },
        { type: "callout", tone: "warning", title: "No parentheses", md: "Attributes, as in NumPy: `df.shape()` raises `TypeError: 'tuple' object is not callable`." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One name gives a Series, a list of names gives a DataFrame",
            desc: "df[\"qty\"] with one name returns a Series of shape (3,). df[[\"qty\"]] passes a Python list, even with one name, and returns a DataFrame of shape (3, 1). The outer brackets are the selection, the inner brackets are the list. Shapes from Example 5's printed output.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "df", label: "df", sub: "item, qty, price", shape: "db" },
              { id: "one", label: "df[\"qty\"]", sub: "one name", shape: "pill" },
              { id: "many", label: "df[[\"qty\"]]", sub: "a list of names", shape: "pill" },
              { id: "s", label: "Series (3,)", tone: "result" },
              { id: "d", label: "DataFrame (3, 1)", tone: "advanced" },
            ],
            edges: [
              { from: "df", to: "one" },
              { from: "df", to: "many" },
              { from: "one", to: "s" },
              { from: "many", to: "d" },
            ],
            caption: "`df[[\"city\", \"temp\"]]` returns those columns **in that order**. Rows and filtering: Days 71 and 72.",
          },
        },
      ],
    },
    {
      id: "misconception-why",
      heading: "Misconception, why it matters, display options",
      kicker: "7",
      covers: ["The common misconception", "Why it matters in data work", "Setting display options"],
      blocks: [
        {
          type: "compare",
          left: { title: "Thinking in positions", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["`a + b` adds by position", "the index is a column of the table"] }] },
          right: { title: "pandas", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["adds by **label**: different labels give `NaN`", "the index is the row labels, **outside** the columns: 3 columns, 4 rows → `df.shape` is `(4, 3)`, even if a column looks like an ID"] }] },
        },
        { type: "callout", tone: "result", title: "Why it matters", md: "Analysis data is a table of named columns of different types: read, name and describe it before you clean or summarise. The three parts (**index, columns, values**) tell you what any pandas error is talking about; label alignment explains most surprising `NaN`s. `shape` and `dtypes` are the first checks on any new table." },
        { type: "margin", md: "Examples set `pd.set_option(\"display.width\", 200)` and `pd.set_option(\"display.max_columns\", 20)` so wide tables print complete and identical everywhere. It changes how a table is **shown**, not the data." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: `import pandas as pd

s = pd.Series(values, index=labels, name="name")
s = pd.Series({"a": 1, "b": 2})
df = pd.DataFrame({"col1": list1, "col2": list2})
df = pd.DataFrame([{"col1": 1, "col2": "x"}, {"col1": 2, "col2": "y"}])
df["col1"]
df[["col1", "col2"]]`, caption: "Build and inspect", annotations: [
          { line: 4, note: "keys become the index" },
          { line: 5, note: "one column per key" },
          { line: 6, note: "one row per dictionary" },
          { line: 8, note: "list inside: a DataFrame" },
        ] },
        { type: "table", columns: ["Expression", "Returns"], rows: [
          ["`pd.Series(list)`", "A Series with the default index 0, 1, 2, ..."],
          ["`pd.Series(dict)`", "A Series whose index is the dictionary keys."],
          ["`pd.DataFrame(dict_of_lists)`", "A table with one column per key."],
          ["`pd.DataFrame(list_of_dicts)`", "A table with one row per dictionary."],
          ["`s.index`, `s.values`, `s.name`", "Labels, the NumPy array of data, the name."],
          ["`df.columns`, `df.index`, `df.values`", "Column labels, row labels, 2D NumPy array."],
          ["`df.shape`, `df.size`, `df.ndim`, `len(df)`", "`(rows, columns)`, cell count, 2, row count."],
          ["`df.dtypes`", "A Series of the dtype of each column."],
          ["`df[\"a\"]` / `df[[\"a\", \"b\"]]`", "One column as a Series / several as a DataFrame."],
          ["`s.to_dict()`, `s.tolist()`", "Plain Python dictionary or list."],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: Series, alignment",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Creating Series", "Example 2: Index alignment"],
      blocks: [
        { type: "code", lang: "python", code: `import pandas as pd

s = pd.Series([120, 85, 240])
print(s.tolist(), s.index.tolist(), s.dtype)

sales = pd.Series([120, 85, 240], index=["north", "south", "east"], name="sales")
print(sales["south"], sales.name, sales.index.tolist())
print(sales.values.tolist(), sales.shape, sales.ndim, len(sales))
print(sales.sum(), round(sales.mean(), 2), sales.max())

d = pd.Series({"a": 1.5, "b": 2.5})
print(d.to_dict(), d.dtype)`, caption: "Example 1", annotations: [
          { line: 4, note: "default index 0, 1, 2" },
          { line: 7, note: "lookup by name" },
          { line: 9, note: "Day 66 summaries work on a Series" },
          { line: 11, note: "keys become the index" },
        ] },
        { type: "code", lang: "text", code: "[120, 85, 240] [0, 1, 2] int64\n85 sales ['north', 'south', 'east']\n[120, 85, 240] (3,) 1 3\n445 148.33 240\n{'a': 1.5, 'b': 2.5} float64", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import pandas as pd

a = pd.Series([1, 2, 3], index=["x", "y", "z"])
b = pd.Series([10, 20, 30], index=["z", "y", "w"])
total = a + b
print(total.to_string())
print(total.isna().sum())
print((a + a).to_dict())
print((a * 2).tolist())`, caption: "Example 2: labels listed in a different order", annotations: [
          { line: 5, note: "lines up labels, not positions" },
          { line: 7, note: "two unmatched labels" },
          { line: 8, note: "same labels: no NaN, ints stay ints" },
        ] },
        { type: "code", lang: "text", code: "w     NaN\nx     NaN\ny    22.0\nz    13.0\n2\n{'x': 2, 'y': 4, 'z': 6}\n[2, 4, 6]", caption: "Output shown in the lesson (re-run: identical)." },
      ],
    },
    {
      id: "examples-3-5",
      heading: "Examples 3 to 5: DataFrames, attributes, columns",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: Building a DataFrame", "Example 4: Attributes and dtypes", "Example 5: Selecting columns and combining them"],
      blocks: [
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

df = pd.DataFrame({"city": ["Oslo", "Rome", "Lima"], "temp": [4, 18, 22], "rain": [0.5, 0.1, 0.0]})
print(df)
rec = pd.DataFrame([{"city": "Oslo", "temp": 4}, {"city": "Rome"}, {"city": "Lima", "temp": 22}])
print(rec)
print(df.equals(pd.DataFrame([{"city": "Oslo", "temp": 4, "rain": 0.5}, {"city": "Rome", "temp": 18, "rain": 0.1}, {"city": "Lima", "temp": 22, "rain": 0.0}])))`, caption: "Example 3", annotations: [
          { line: 6, note: "dictionary of columns" },
          { line: 8, note: "list of records; Rome has no temp" },
          { line: 10, note: "both ways give the same table" },
        ] },
        { type: "code", lang: "text", code: "   city  temp  rain\n0  Oslo     4   0.5\n1  Rome    18   0.1\n2  Lima    22   0.0\n   city  temp\n0  Oslo   4.0\n1  Rome   NaN\n2  Lima  22.0\nTrue", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import pandas as pd

df = pd.DataFrame({"qty": [3, 1, 4, 1], "price": [9.5, 20.0, 3.25, 7.0], "item": ["pen", "ink", "cap", "pad"]})
print(df.shape, df.size, df.ndim, len(df))
print(df.columns.tolist(), df.index.tolist())
print(df[["qty", "price"]].dtypes.to_string())
print(df.values.shape)
df.index = ["a", "b", "c", "d"]
print(df.index.tolist())
print(df["qty"].tolist())`, caption: "Example 4", annotations: [
          { line: 6, note: "`dtypes` is itself a Series" },
          { line: 7, note: "`values` is a NumPy array" },
          { line: 8, note: "replace the index by assigning" },
        ] },
        { type: "code", lang: "text", code: "(4, 3) 12 2 4\n['qty', 'price', 'item'] [0, 1, 2, 3]\nqty        int64\nprice    float64\n(4, 3)\n['a', 'b', 'c', 'd']\n[3, 1, 4, 1]", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

df = pd.DataFrame({"item": ["pen", "ink", "cap"], "qty": [3, 1, 4], "price": [9.5, 20.0, 3.25]})
col = df["qty"]
sub = df[["qty"]]
print(type(col).__name__, col.shape, type(sub).__name__, sub.shape)
print(df[["price", "item"]])
total = df["qty"] * df["price"]
print(total.tolist())
print(round(total.sum(), 2))
print(df[["qty", "price"]].mean().round(2).to_dict())`, caption: "Example 5", annotations: [
          { line: 9, note: "single vs double brackets" },
          { line: 10, note: "columns in the order you list them" },
          { line: 11, note: "same index, so rows line up" },
          { line: 14, note: "summaries column by column" },
        ] },
        { type: "code", lang: "text", code: "Series (3,) DataFrame (3, 1)\n   price item\n0   9.50  pen\n1  20.00  ink\n2   3.25  cap\n[28.5, 20.0, 13.0]\n61.5\n{'qty': 2.67, 'price': 10.92}", caption: "Output shown in the lesson (re-run: identical)." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "11",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Series and DataFrames at work", columns: [{ title: "How" }, { title: "Example" }], rows: [
          { label: "Loading a table to look at it", cells: ["file, API or database: it ends up a DataFrame; check `shape`, `columns`, `dtypes` first", "4"] },
          { label: "Records into tables", cells: ["JSON is a list of dictionaries: `pd.DataFrame(list_of_dicts)`; missing keys → `NaN`", "3"] },
          { label: "Combining columns", cells: ["line totals `qty * price` without loops", "5"] },
          { label: "Spotting alignment bugs", cells: ["unexpected `NaN`s after adding Series: labels differ, e.g. a trailing space", "2"] },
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
            "`df.shape()`",
            "`df[\"a\", \"b\"]` for two columns",
            "lists of different lengths",
            "expecting Series to add by position",
            "averaging a text (`object`) column",
            "`df[\"index\"]` to read the index",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`df.shape`: an attribute",
            "a list: `df[[\"a\", \"b\"]]`",
            "every column list the same length",
            "align labels first; expect `NaN` where they differ",
            "check `df.dtypes` first",
            "`df.index`",
          ] }] },
        },
        {
          type: "example",
          example: {
            title: "Four of the mistakes, run",
            lang: "python",
            code: "import pandas as pd\n\ndf = pd.DataFrame({\"city\": [\"Oslo\", \"Rome\"], \"temp\": [4, 18]})\ntry:\n    df.shape()\nexcept TypeError as e:\n    print(\"TypeError:\", e)\ntry:\n    df[\"city\", \"temp\"]\nexcept KeyError as e:\n    print(\"KeyError:\", e)\ntry:\n    pd.DataFrame({\"a\": [1, 2, 3], \"b\": [1, 2]})\nexcept ValueError as e:\n    print(\"ValueError:\", e)\ntry:\n    df[\"index\"]\nexcept KeyError as e:\n    print(\"KeyError:\", e)",
            run: "cpython",
            output: { kind: "text", text: "TypeError: 'tuple' object is not callable\nKeyError: ('city', 'temp')\nValueError: All arrays must be of the same length\nKeyError: 'index'" },
            walkthrough: [
              { lines: [4, 7], md: "`shape` is a tuple, not a method." },
              { lines: [8, 11], md: "Without the inner list, pandas looks for one column named by the tuple `('city', 'temp')`." },
              { lines: [12, 15], md: "Columns of 3 and 2 values cannot form a table." },
              { lines: [16, 19], md: "The index is not a column." },
            ],
          },
        },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 69 preview",
      kicker: "13",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Build", md: "On a later day, without the lesson: a DataFrame of four products with `name`, `units`, `price`." },
          { title: "Inspect", md: "Print its shape and dtypes." },
          { title: "Select", md: "`price` as a Series; `name` and `units` as a DataFrame." },
          { title: "Compute", md: "Print the total revenue: `units * price`, summed." },
          { title: "Align", md: "Add two Series with partly different labels; print how many `NaN` values result." },
          { title: "Check", md: "Work the revenue out by hand and count the unmatched labels." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 69 (reading and writing files)", md: "Day 69: `read_csv` options, `to_csv`, Excel and JSON, dtypes and date parsing. Write a small CSV text (a header line and three rows) in a Python string and think how you would turn it into a table with `pd.DataFrame`: that is what `read_csv` will do for you." },
      ],
    },
  ],
  takeaways: [
    "A Series is one labelled column; a DataFrame is a table of Series sharing an index.",
    "Build with `pd.Series(list, index=...)`, `pd.Series(dict)`, `pd.DataFrame(dict_of_lists)` or `pd.DataFrame(list_of_dicts)`.",
    "The index holds row labels, the columns hold names; values are NumPy arrays and each column has its own dtype.",
    "`shape` is `(rows, columns)`; `shape`, `size`, `ndim`, `dtypes`, `index`, `columns`, `values` take no parentheses.",
    "`df[\"a\"]` gives a Series and `df[[\"a\"]]` gives a DataFrame.",
    "Arithmetic between Series aligns by index label; missing partners give `NaN`.",
  ],
  omitted: [
    { heading: "Revision notes", reason: "Its four lines are merged into the takeaways card (the sheet's quick-revision card)." },
  ],
});
