import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d071.md (Daily day 71). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d071",
  sourceHash: "624a7f0e11d7",
  title: "Day 71: Selecting with loc and iloc: labels, positions, slices and setting values",
  summary: "loc selects by label and iloc by integer position, both as [rows, columns]; loc slices include the end label while iloc slices exclude the end position, the shape of the request decides whether you get a scalar, a Series or a DataFrame, and values are set with one loc or iloc call on an explicit copy.",
  author: "TC09",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX2", notes: ["lead: fixed loc dataframe name and caption (empty cells, highlighted rows are the slice) per HTC09 [minor].", "HX2 re-check: dataframe name and caption start equal HTC09's right text; the block has highlight rows [1, 2, 3] (b, c, d) on empty cells, so the highlighted rows are exactly the df.loc[\"b\":\"d\"] slice. Gate day:d071 passed; static/PDF dl-fix-3 clean. DOM dl-fix-3 JSON not available at re-check time (content-only fix).", 
    "Content: changes-requested [minor] x1 (HTC09, 2026-12-23). sourceHash matches (gate 64/64 for the batch); read side by side with daily/days/d071.md in full; all 12 source fences verbatim (script); 5 printed python blocks re-run with ./.venv-daily/bin/python -I (pandas 2.3.3, NumPy 2.5.5): all match the printed output; 1 added cpython example re-run (matches); every annotation and walkthrough line read against its code (none on a blank line); diagram edges, labels, tones and transform/frame headers checked against the code. Converter point checked (pandas 2.3.3): `df[\"price\"][\"p2\"] = 5.0` changes the cell with SettingWithCopyWarning; `df.loc[[\"p3\"]][\"price\"] = 0.0` changes nothing, no warning; `iloc[\"p2\"]` raises TypeError (lesson: ValueError/TypeError; the sheet states the run).",
    "loc / dataframe block named df.loc[\"b\":\"d\"] (d071.ts:77-84) | name `df.loc[\"b\":\"d\"]` on a frame that shows all four rows a, b, c, d (row a is not in that result); caption starts \"A label slice **includes both ends**\" | name `df (highlighted: df.loc[\"b\":\"d\"])`; caption starts \"The highlighted rows are what `df.loc[\"b\":\"d\"]` returns (the lesson gives no values, so the cells are empty). A label slice **includes both ends**\" [minor]",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (10 drawn); PDF JSON 14 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; diagram specs read (edge direction, node count 7 or fewer, labels); no unbreakable compare side-title token over 20 characters (29 fit in earlier DOM scans). Limitation: the DOM JSON qa/tn/daily-common-09-visual-{desktop,mobile}.json did not exist at review time, so overflow, contrast, heading order and console errors are not checked here; no screenshots, so pixel-level rendering is not checked.",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Select rows and columns by label with `.loc` and by integer position with `.iloc`.",
          "Explain how label slices (`loc`) include the end while position slices (`iloc`) exclude it.",
          "Select a single value, a row, a column, a block, or a list of rows and columns in one expression.",
          "Predict whether a selection returns a scalar, a Series or a DataFrame.",
          "Change values in place with `loc` and `iloc`, and use `.copy()` so that you do not change the original by accident.",
        ] },
      ],
    },
    {
      id: "two-ways",
      heading: "Two ways to point at data",
      kicker: "2",
      covers: ["Understand", "Two ways to point at data"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "loc points by name, iloc by place",
            desc: "The same row p2 can be reached two ways. df.loc[\"p2\", \"price\"] uses the row label and the column name. df.iloc[1, 1] uses the row position 1 and the column position 1, counting from 0. Both return 8.0 in Example 1's table.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "loc", label: "df.loc[\"p2\", \"price\"]", sub: "by label", tone: "definition", shape: "pill" },
              { id: "iloc", label: "df.iloc[1, 1]", sub: "by position, from 0", tone: "advanced", shape: "pill" },
              { id: "cell", label: "8.0", sub: "row p2 = position 1", tone: "result", shape: "db" },
            ],
            edges: [
              { from: "loc", to: "cell", label: "name" },
              { from: "iloc", to: "cell", label: "place" },
            ],
            caption: "Both use **square brackets**, rows first, then columns: `df.loc[rows, columns]`, `df.iloc[rows, columns]`. The `i` stands for integer.",
          },
        },
        { type: "callout", tone: "tip", title: "Analogy", md: "`loc` is \"location by name\", like finding a customer by account number; `iloc` is \"location by place in the queue\", like asking for the third person in line." },
        { type: "callout", tone: "warning", title: "The default index hides the difference", md: "With index 0, 1, 2, ... a row's label and position are the same number. Once the index holds names, dates or numbers that do not start at 0, they diverge, and mixing them up gives wrong answers or a `KeyError`." },
      ],
    },
    {
      id: "loc",
      heading: "Selecting with loc",
      kicker: "3",
      covers: ["Selecting with loc"],
      blocks: [
        { type: "table", columns: ["`loc` expression (index a, b, c, d)", "Gives"], rows: [
          ["`df.loc[\"b\", \"price\"]`", "one value: a **scalar**"],
          ["`df.loc[\"b\"]`", "the row as a Series indexed by the column names"],
          ["`df.loc[:, \"price\"]`", "the column as a Series; the lone colon = all rows"],
          ["`df.loc[[\"a\", \"c\"], [\"price\", \"qty\"]]`", "a DataFrame, rows and columns in the order listed"],
          ["`df.loc[\"b\":\"d\", \"qty\":\"price\"]`", "a block by **label slices**"],
        ] },
        {
          type: "dataframe",
          name: "df (highlighted: df.loc[\"b\":\"d\"])",
          columns: ["qty", "price"],
          index: ["a", "b", "c", "d"],
          rows: [["", ""], ["", ""], ["", ""], ["", ""]],
          highlight: { rows: [1, 2, 3], tone: "result" },
          caption: "The highlighted rows are what `df.loc[\"b\":\"d\"]` returns (the lesson gives no values, so the cells are empty). A label slice **includes both ends**: rows b, c **and d**. There is no obvious \"next label\" after `d` to stop before. It follows the order of rows in the table, not the alphabet.",
        },
      ],
    },
    {
      id: "iloc",
      heading: "Selecting with iloc",
      kicker: "4",
      covers: ["Selecting with iloc"],
      blocks: [
        { type: "table", columns: ["`iloc` expression", "Gives"], rows: [
          ["`df.iloc[1, 1]`", "second row, second column"],
          ["`df.iloc[1]`", "the second row"],
          ["`df.iloc[:, 0]`", "the first column"],
          ["`df.iloc[[0, 2], [1, 0]]`", "rows 0 and 2, columns 1 and 0"],
          ["`df.iloc[1:3, 0:2]`", "a block: stop **excluded**, so rows 1 and 2"],
          ["`df.iloc[-1]`, `df.iloc[:2]`", "the last row; the first two"],
        ] },
        {
          type: "compare",
          left: { title: "df.iloc[1:3]: 2 rows", tone: "advanced", blocks: [{ type: "dataframe", columns: ["qty", "price"], index: [1, 2], rows: [[4, 8.0], [7, 3.2]] }] },
          right: { title: "df.loc[1:3]: 3 rows", tone: "definition", blocks: [{ type: "dataframe", columns: ["qty", "price"], index: [1, 2, 3], rows: [[4, 8.0], [7, 3.2], [12, 1.1]] }] },
          verdict: "Same-looking request, default index (Example 2): `iloc` stops **before** 3 like a list; `loc` **includes** label 3. Ask: am I pointing by name or by place?",
        },
      ],
    },
    {
      id: "result-type",
      heading: "What you get back: scalar, Series or DataFrame",
      kicker: "5",
      covers: ["What you get back: scalar, Series or DataFrame"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The shape of the request decides the result type",
            desc: "Count how many of the two choices, rows and columns, are single labels or positions. Two single choices give a scalar. One single choice and one list or range give a Series. Two lists or ranges give a DataFrame. A list with one element still keeps the dimension.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "q", label: "single choices?", sub: "rows and columns", shape: "diamond" },
              { id: "two", label: "scalar", sub: "df.loc[\"b\", \"price\"]", tone: "result", shape: "pill" },
              { id: "one", label: "Series", sub: "df.loc[\"b\"]", tone: "definition", shape: "pill" },
              { id: "zero", label: "DataFrame", sub: "df.loc[[\"b\"]]", tone: "advanced", shape: "pill" },
            ],
            edges: [
              { from: "q", to: "two", label: "two" },
              { from: "q", to: "one", label: "one" },
              { from: "q", to: "zero", label: "none" },
            ],
            caption: "Example 1: `type(df.loc[\"p2\"])` is `Series`, `df.loc[[\"p2\"]]` a `DataFrame` of shape `(1, 3)`.",
          },
        },
        { type: "callout", tone: "warning", title: "It matters downstream", md: "A Series has no columns, so asking it for a column name fails; a one-column DataFrame does not behave like a Series in arithmetic." },
      ],
    },
    {
      id: "setting-copies",
      heading: "Setting values, copies and the original",
      kicker: "6",
      covers: ["Setting values", "Copies and the original"],
      blocks: [
        { type: "code", lang: "python", code: "df.loc[row_label, col_label] = value\ndf.iloc[row_pos, col_pos] = value\nwork = df.copy()", caption: "The same selections on the left of `=` change cells **in place**: `df.loc[\"b\", \"price\"] = 5.0`, `df.loc[\"a\":\"c\", \"qty\"] = 0`, `df.iloc[0, 1] = 9.5`." },
        {
          type: "compare",
          left: { title: "Chained: two steps", tone: "warning", blocks: [{ type: "code", lang: "python", code: "df[\"price\"][\"b\"] = 5.0" }, { type: "prose", md: "Selects a column (maybe a copy), then assigns to that: **may change nothing or warn**." }] },
          right: { title: "One loc, row and column", tone: "result", blocks: [{ type: "code", lang: "python", code: "df.loc[\"b\", \"price\"] = 5.0" }, { type: "prose", md: "One step: always the table itself." }] },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Keep the raw data, edit a copy",
            desc: "loc and iloc selections may or may not share memory with the original, and pandas does not promise which. Make an explicit copy with .copy() and change the copy; the raw table stays untouched. In Example 4 raw still has -1 for p2 while work has 0.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "raw", label: "raw", sub: "p2 qty = -1", shape: "db" },
              { id: "work", label: "work = raw.copy()", sub: "independent", tone: "definition" },
              { id: "edit", label: "work.loc[\"p2\", \"qty\"]", sub: "= 0", tone: "result" },
            ],
            edges: [
              { from: "raw", to: "work", label: ".copy()" },
              { from: "work", to: "edit", label: "assign" },
            ],
            notes: [{ target: "raw", md: "Still `-1` afterwards (Example 4 prints `-1 0`).", tone: "result", side: "bottom" }],
            caption: "Same advice as Day 64. Assign values of the column's type: a decimal in a whole-number column or text in a number column changes or breaks the type.",
          },
        },
      ],
    },
    {
      id: "misconception-why",
      heading: "Misconception and why it matters",
      kicker: "7",
      covers: ["The common misconception", "Why it matters in data work"],
      blocks: [
        { type: "table", columns: ["Call", "Index", "Result"], rows: [
          ["`df.loc[1:3]`", "default 0, 1, 2, ...", "**three** rows (1, 2, 3), not two"],
          ["`df.loc[1:3]`", "text labels", "`TypeError`"],
          ["`df.iloc[\"b\"]`", "any", "error: positions must be integers (`TypeError` in the run below)"],
          ["`df.loc[0]`", "no label 0", "`KeyError: 0`"],
        ], caption: "`loc` and `iloc` are **not** interchangeable. The error names the label or position you asked for: a sign you used the wrong tool." },
        { type: "callout", tone: "result", title: "Why it matters", md: "Cleaning and analysis constantly pick pieces: one customer's row, a report's columns, the first and last ten rows, a block to export. Fixing one bad cell (a sentinel in a known place) is a `loc` assignment. The inclusive end of `loc` slices is the most common source of **one extra row**; checking the shape of every selection catches the rest." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: "df.loc[row_label, col_label]\ndf.loc[row_labels, col_labels]\ndf.loc[\"start\":\"stop\", \"first\":\"last\"]\ndf.iloc[row_pos, col_pos]\ndf.iloc[start:stop, start:stop]", caption: "Select", annotations: [
          { line: 3, note: "both ends included" },
          { line: 5, note: "stop excluded" },
        ] },
        { type: "table", columns: ["Expression", "Returns"], rows: [
          ["`df.loc[\"b\", \"price\"]`", "One value (scalar)."],
          ["`df.loc[\"b\"]`", "A row as a Series."],
          ["`df.loc[:, \"price\"]`", "A column as a Series."],
          ["`df.loc[[\"a\", \"c\"], [\"qty\"]]`", "A DataFrame of the listed labels, in that order."],
          ["`df.loc[\"b\":\"d\"]`", "Rows b to d, **both ends included**."],
          ["`df.iloc[1, 1]`", "One value by position."],
          ["`df.iloc[1:3]`", "Rows at positions 1 and 2, **end excluded**."],
          ["`df.iloc[-1]`", "The last row as a Series."],
          ["`df.loc[...] = v`, `df.iloc[...] = v`", "Set the selected cells in place."],
          ["`df.copy()`", "An independent copy."],
        ] },
      ],
    },
    {
      id: "examples-1-3",
      heading: "Examples 1 to 3: loc, iloc, labels vs positions",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Selecting by label with loc", "Example 2: Selecting by position with iloc, and the two slice rules", "Example 3: Label and position diverge"],
      blocks: [
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

df = pd.DataFrame({"qty": [10, 4, 7, 12], "price": [2.5, 8.0, 3.2, 1.1], "colour": ["red", "blue", "red", "green"]},
                  index=["p1", "p2", "p3", "p4"])
print(df)
print(df.loc["p2", "price"])
print(df.loc["p3"].to_dict())
print(df.loc[:, "qty"].tolist())
print(df.loc[["p4", "p1"], ["price", "qty"]])
print(type(df.loc["p2"]).__name__, type(df.loc[["p2"]]).__name__, df.loc[["p2"]].shape)`, caption: "Example 1: product codes as the index", annotations: [
          { line: 9, note: "scalar" },
          { line: 10, note: "a row: Series keyed by column names" },
          { line: 12, note: "rows and columns in the order given" },
          { line: 13, note: "a one-element list keeps the DataFrame" },
        ] },
        { type: "code", lang: "text", code: "    qty  price colour\np1   10    2.5    red\np2    4    8.0   blue\np3    7    3.2    red\np4   12    1.1  green\n8.0\n{'qty': 7, 'price': 3.2, 'colour': 'red'}\n[10, 4, 7, 12]\n    price  qty\np4    1.1   12\np1    2.5   10\nSeries DataFrame (1, 3)", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

df = pd.DataFrame({"qty": [10, 4, 7, 12, 5], "price": [2.5, 8.0, 3.2, 1.1, 6.0]})
print(df.iloc[1, 1], df.iloc[-1].to_dict())
print(df.iloc[:, 0].tolist())
print(df.iloc[1:3])
print(df.loc[1:3])
print(df.iloc[[0, 2], [1, 0]])
print(len(df.iloc[1:3]), len(df.loc[1:3]))`, caption: "Example 2: the two slice rules", annotations: [
          { line: 7, note: "last row; `qty` prints `5.0` because the row Series holds ints and floats together" },
          { line: 9, note: "end excluded: 2 rows" },
          { line: 10, note: "end included: 3 rows" },
        ] },
        { type: "code", lang: "text", code: "8.0 {'qty': 5.0, 'price': 6.0}\n[10, 4, 7, 12, 5]\n   qty  price\n1    4    8.0\n2    7    3.2\n   qty  price\n1    4    8.0\n2    7    3.2\n3   12    1.1\n   price  qty\n0    2.5   10\n2    3.2    7\n2 3", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import pandas as pd

df = pd.DataFrame({"city": ["Oslo", "Rome", "Lima", "Kyiv"], "pop": [700, 2800, 10000, 2900]})
df.index = [3, 2, 1, 0]
print(df.loc[2, "city"], df.iloc[2]["city"])
print(df.loc[3:2, "city"].tolist())
print(df.iloc[0:2]["city"].tolist())
try:
    df.loc[7]
except KeyError as e:
    print("KeyError:", e)`, caption: "Example 3", annotations: [
          { line: 4, note: "labels no longer match positions" },
          { line: 5, note: "label 2 is Rome; position 2 is Lima" },
          { line: 6, note: "label slice in table order: from 3 to 2" },
          { line: 9, note: "label not in the index" },
        ] },
        { type: "code", lang: "text", code: "Rome Lima\n['Oslo', 'Rome']\n['Oslo', 'Rome']\nKeyError: 7", caption: "Output shown in the lesson (re-run: identical)." },
        {
          type: "dataframe",
          name: "Example 3 after df.index = [3, 2, 1, 0]",
          columns: ["city", "pop"],
          index: [3, 2, 1, 0],
          rows: [["Oslo", 700], ["Rome", 2800], ["Lima", 10000], ["Kyiv", 2900]],
          highlight: { cells: [[1, 0], [2, 0]], tone: "warning" },
          caption: "`loc[2]` finds the row **labelled** 2 (Rome, position 1); `iloc[2]` the row at **position** 2 (Lima, label 1).",
        },
      ],
    },
    {
      id: "examples-4-5",
      heading: "Examples 4 and 5: setting values, fixing a report",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 4: Setting values", "Example 5: A realistic case, fixing and extracting a report"],
      blocks: [
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

raw = pd.DataFrame({"qty": [10, -1, 7, 12], "price": [2.5, 8.0, 3.2, 1.1]}, index=["p1", "p2", "p3", "p4"])
work = raw.copy()
work.loc["p2", "qty"] = 0
work.iloc[3, 1] = 1.5
work.loc["p1":"p3", "price"] = 9.0
print(work)
print(raw)
print(raw.loc["p2", "qty"], work.loc["p2", "qty"])`, caption: "Example 4", annotations: [
          { line: 7, note: "edit a copy" },
          { line: 8, note: "one cell by label" },
          { line: 9, note: "one cell by position" },
          { line: 10, note: "three cells: p1 to p3 inclusive" },
        ] },
        { type: "code", lang: "text", code: "    qty  price\np1   10    9.0\np2    0    9.0\np3    7    9.0\np4   12    1.5\n    qty  price\np1   10    2.5\np2   -1    8.0\np3    7    3.2\np4   12    1.1\n-1 0", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

sales = pd.DataFrame({"north": [120, 135, 90, 150, 160, 155], "south": [80, 85, 999, 95, 100, 98]},
                     index=["Jan", "Feb", "Mar", "Apr", "May", "Jun"])
fixed = sales.copy()
fixed.loc["Mar", "south"] = 90
q1 = fixed.loc["Jan":"Mar"].copy()
q1.loc["Feb", "north"] = 140
print(q1)
print((q1["north"] + q1["south"]).tolist())
print(fixed.iloc[-1].to_dict())
print(fixed.iloc[:, 1].sum(), sales.iloc[:, 1].sum())
print(fixed.loc[["Jun", "Jan"], "north"].tolist())`, caption: "Example 5: sales indexed by month", annotations: [
          { line: 9, note: "fix the known sentinel 999 by label" },
          { line: 10, note: "the quarter: Jan to Mar inclusive, copied" },
          { line: 11, note: "changes `q1` only, not `fixed`" },
          { line: 15, note: "548 after the fix, 1457 with 999" },
        ] },
        { type: "code", lang: "text", code: "     north  south\nJan    120     80\nFeb    140     85\nMar     90     90\n[200, 225, 180]\n{'north': 155, 'south': 98}\n548 1457\n[155, 120]", caption: "Output shown in the lesson (re-run: identical)." },
        {
          type: "transform",
          inputs: [{ type: "dataframe", name: "fixed", columns: ["north", "south"], index: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"], rows: [[120, 80], [135, 85], [90, 90], [150, 95], [160, 100], [155, 98]], highlight: { rows: [0, 1, 2], tone: "result" } }],
          op: "fixed.loc[\"Jan\":\"Mar\"].copy()",
          opLang: "python",
          output: { type: "dataframe", name: "q1 (then Feb north = 140)", columns: ["north", "south"], index: ["Jan", "Feb", "Mar"], rows: [[120, 80], [140, 85], [90, 90]], highlight: { cells: [[1, 0]], tone: "warning" } },
          caption: "Example 5: the label slice includes `Mar`; the edit on the copy leaves `fixed` with 135.",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "11",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "loc and iloc at work", columns: [{ title: "How" }, { title: "Example" }], rows: [
          { label: "Looking up one record", cells: ["`loc` with an order number or customer id as the index, no loop", "1"] },
          { label: "A period or a block", cells: ["label slice `\"Jan\":\"Mar\"` for a quarter; `iloc` for the first or last rows", "5"] },
          { label: "Fixing known bad cells", cells: ["one `loc` assignment for a sentinel or typo; keep the raw copy", "4, 5"] },
          { label: "Columns for output", cells: ["`loc[:, [\"id\", \"price\"]]`: the report's columns in the reader's order", "1"] },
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
            "`loc[1:3]` expecting two rows",
            "`df.loc[0]` on an index without 0",
            "a label passed to `iloc`",
            "chained `df[\"price\"][\"p2\"] = 5`",
            "editing a slice, surprised the original changed",
            "`df.loc[\"p1\"][\"price\"]` as two steps",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "three rows: the end label is included",
            "check the index; `KeyError: 0` means wrong tool",
            "positions must be integers",
            "`df.loc[\"p2\", \"price\"] = 5`",
            "copy first",
            "`df.loc[\"p1\", \"price\"]`: one step, also for assignment",
          ] }] },
        },
        {
          type: "example",
          example: {
            title: "The mistakes, run",
            lang: "python",
            code: "import warnings\nimport pandas as pd\n\ndf = pd.DataFrame({\"qty\": [10, 4, 7], \"price\": [2.5, 8.0, 3.2]}, index=[\"p1\", \"p2\", \"p3\"])\nfor label, pick in [(\"loc[1:3]\", lambda: df.loc[1:3]), (\"iloc['p2']\", lambda: df.iloc[\"p2\"]), (\"loc[0]\", lambda: df.loc[0])]:\n    try:\n        pick()\n    except (TypeError, ValueError, KeyError) as e:\n        print(label, type(e).__name__)\nwith warnings.catch_warnings(record=True) as caught:\n    warnings.simplefilter(\"always\")\n    df[\"price\"][\"p2\"] = 5.0\n    df.loc[[\"p3\"]][\"price\"] = 0.0\nprint(df[\"price\"].tolist(), [w.category.__name__ for w in caught])\ndf.loc[\"p3\", \"price\"] = 0.0\nprint(df[\"price\"].tolist())",
            run: "cpython",
            output: { kind: "text", text: "loc[1:3] TypeError\niloc['p2'] TypeError\nloc[0] KeyError\n[2.5, 5.0, 3.2] ['FutureWarning', 'SettingWithCopyWarning']\n[2.5, 5.0, 0.0]" },
            walkthrough: [
              { lines: [5, 9], md: "Text index: `loc[1:3]` and `iloc[\"p2\"]` raise `TypeError`, `loc[0]` raises `KeyError`." },
              { lines: [10, 14], md: "Two chained assignments (pandas 2.3.3): the first changed `p2` but warned twice (a `FutureWarning` that it stops working in pandas 3.0, and `SettingWithCopyWarning`; Python 3.14 shows only the second); the second, on a row copy, changed **nothing** and said nothing. That is why \"may\"." },
              { lines: [15, 16], md: "One `loc` with row and column: `p3` really becomes 0.0." },
            ],
          },
        },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 72 preview",
      kicker: "13",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Build", md: "On a later day, without the lesson: five rows, a text index, three columns." },
          { title: "One value two ways", md: "Print one value by label and the same value by position." },
          { title: "Slices", md: "Rows two to four by label slice and by position slice; show the lengths differ by one when the slices look equivalent." },
          { title: "Copy", md: "Set one cell by `loc` on a copy; print the copy and the original." },
          { title: "Check", md: "Label slice second to fourth label: 3 rows; `iloc[1:4]`: 3 rows; `iloc[1:3]`: 2; the original unchanged." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 72 (boolean filtering and query)", md: "Masks from conditions on columns, combining conditions, `isin`, `between`, `query()`. Recall Day 64's NumPy boolean masks and try `df[\"qty\"] > 5` on a small DataFrame: one `True` or `False` per row." },
      ],
    },
  ],
  takeaways: [
    "`df.loc[rows, cols]` selects by label, `df.iloc[rows, cols]` by integer position.",
    "`loc[\"a\":\"c\"]` is a, b **and** c; `iloc[0:2]` is rows 0 and 1.",
    "Two single choices give a scalar, one gives a Series, lists or slices give a DataFrame: `df.loc[[\"a\"]]` is a DataFrame, `df.loc[\"a\"]` a Series.",
    "Set values with one call: `df.loc[\"a\", \"x\"] = v`; avoid chained `df[\"x\"][\"a\"] = v`.",
    "Copy before editing when you must keep the original.",
  ],
  omitted: [
    { heading: "Revision notes", reason: "Its four lines are merged into the takeaways card (the sheet's quick-revision card)." },
  ],
});
