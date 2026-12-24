import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d069.md (Daily day 69). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d069",
  sourceHash: "0582e7e6dc93",
  title: "Day 69: Reading and writing CSV, JSON and Excel with pandas",
  summary: "Reading a file turns text into a typed DataFrame and the reader makes decisions for you: read_csv options (sep, header, names, usecols, index_col, na_values, skiprows, nrows, dtype, parse_dates) take control, to_csv(index=False) writes clean CSV, read_json and to_json(orient=\"records\") exchange JSON records, Excel needs openpyxl, and a round trip with equals proves nothing was lost.",
  author: "TC09",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC09", notes: [
    "Content: passed (HTC09, 2026-12-23). sourceHash matches (gate 64/64 for the batch); read side by side with daily/days/d069.md in full; all 15 source fences verbatim (script); 6 printed python blocks re-run with ./.venv-daily/bin/python -I (pandas 2.3.3, NumPy 2.5.5): all match the printed output; 1 added cpython example re-run (matches); every annotation and walkthrough line read against its code (none on a blank line); diagram edges, labels, tones and transform/frame headers checked against the code. Source issue verified and labelled: `n/a` is in pandas' default NA list (STR_NA_VALUES: 'n/a' True, '-' False, '?' False), stated in an advanced callout; symptom table and mistakes use `-`. Example 6 (python local) re-run with openpyxl 3.1.5: identical. For the lead (source, not a defect): the revision task's round trip prints True only if the text is read back with the same dtype/parse_dates options (re-run: False plain, True with options).",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (5 drawn); PDF JSON 17 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; diagram specs read (edge direction, node count 7 or fewer, labels); no unbreakable compare side-title token over 20 characters (29 fit in earlier DOM scans). Limitation: the DOM JSON qa/tn/daily-common-09-visual-{desktop,mobile}.json did not exist at review time, so overflow, contrast, heading order and console errors are not checked here; no screenshots, so pixel-level rendering is not checked.",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Read CSV text with `pd.read_csv` and control it with `sep`, `header`, `names`, `usecols`, `index_col`, `na_values`, `skiprows` and `nrows`.",
          "Set column types with `dtype=` and turn date text into real dates with `parse_dates=`.",
          "Write CSV text or a file with `to_csv`, and explain what `index=False` does.",
          "Read and write JSON records with `pd.read_json` and `df.to_json`, and choose an `orient` layout.",
          "Explain how Excel files are read with `pd.read_excel` and written with `to_excel`, and which extra package they need.",
        ] },
      ],
    },
    {
      id: "files-are-text",
      heading: "Files are text, tables are objects",
      kicker: "2",
      covers: ["Understand", "Files are text, tables are objects"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From CSV text to a typed DataFrame",
            desc: "A CSV file is plain text: one line per row, values separated by commas, usually a first line of column names. pd.read_csv accepts a path, a web address or a file-like object. In the lessons the text is wrapped in io.StringIO so a string behaves like an open file. read_csv guesses a type for each column and returns a DataFrame.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "txt", label: "CSV text", sub: "id,city,price,qty", shape: "doc" },
              { id: "sio", label: "io.StringIO(text)", sub: "string acts as a file", tone: "definition" },
              { id: "file", label: "\"sales.csv\"", sub: "a real file: same call", shape: "doc" },
              { id: "read", label: "pd.read_csv(...)", sub: "guesses column types", tone: "definition", shape: "pill" },
              { id: "df", label: "DataFrame", sub: "typed columns", tone: "result", shape: "db" },
            ],
            edges: [
              { from: "txt", to: "sio" },
              { from: "sio", to: "read" },
              { from: "file", to: "read", style: "dashed" },
              { from: "read", to: "df" },
            ],
          },
        },
        { type: "comparison", title: "What read_csv guesses", columns: [{ title: "Becomes" }], rows: [
          { label: "whole numbers", cells: ["`int64`"] },
          { label: "decimals", cells: ["`float64`"] },
          { label: "everything else", cells: ["text (`object`)"] },
          { label: "whole numbers with an empty cell", cells: ["`float64` (the gap is `NaN`): Example 1's `qty`"] },
        ], note: "The guess is usually right but causes many data bugs: the options below take control." },
      ],
    },
    {
      id: "read-csv-options",
      heading: "The main read_csv options",
      kicker: "3",
      layout: "wide",
      covers: ["The main read_csv options"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Which part of the file each option controls",
            desc: "Reading top to bottom: skiprows skips title or comment lines at the top. header says which line holds the column names, header=None means none, and names supplies your own. nrows limits how many data rows are read. sep says how a line splits into values. usecols keeps some columns and index_col makes one the row index. na_values, dtype and parse_dates decide how each cell's text becomes a value.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "skip", label: "title / comment lines", sub: "skiprows=1", tone: "warning", shape: "note" },
              { id: "head", label: "header line", sub: "header=None + names=", tone: "definition" },
              { id: "rows", label: "data rows", sub: "nrows=5: first 5 only" },
              { id: "split", label: "split each line", sub: "sep=\";\" or \"\\t\"" },
              { id: "cols", label: "choose columns", sub: "usecols=, index_col=" },
              { id: "cells", label: "convert each cell", sub: "na_values, dtype, dates", tone: "result" },
            ],
            edges: [
              { from: "skip", to: "head" },
              { from: "head", to: "rows" },
              { from: "rows", to: "split" },
              { from: "split", to: "cols" },
              { from: "cols", to: "cells" },
            ],
            caption: "Example 2 uses `sep`, `header=None`, `names`, `na_values`, `usecols`, `nrows`, `skiprows` and `index_col`.",
          },
        },
        { type: "table", columns: ["Option", "What it does"], rows: [
          ["`sep`", "Separator; default comma. `sep=\";\"` for semicolon files (countries that write decimals with a comma), `sep=\"\\t\"` for tabs."],
          ["`header`", "Which line holds the names; default the first. `header=None`: no header, columns numbered 0, 1, 2."],
          ["`names=[...]`", "Your own column names (with `header=None`)."],
          ["`usecols=[\"id\", \"price\"]`", "Keep only some columns: saves memory on wide files."],
          ["`index_col`", "Make a column the row index instead of an ordinary column."],
          ["`na_values=[\"-\", \"n/a\", \"?\"]`", "Extra strings meaning missing. Empty cells, `NA`, `NaN` are already missing by default; stored as `NaN`."],
          ["`skiprows`, `nrows`", "Skip lines at the top; read only the first n data rows (a quick look at a huge file)."],
          ["`dtype={\"zip\": str}`", "Set types by name: keeps leading zeros (`01234` would become `1234`)."],
          ["`parse_dates=[\"date\"]`", "Convert text columns to real date-time values."],
        ] },
      ],
    },
    {
      id: "dates",
      heading: "Dates and leading zeros: state the types",
      kicker: "4",
      covers: ["Dates: why parse_dates matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "Date as text", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["sorts **alphabetically**", "no date arithmetic: subtraction raises `TypeError`"] }] },
          right: { title: "parse_dates", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["a date-time dtype: a later date really is larger", "subtraction gives a time difference: Example 3, `45` days"] }] },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["zip (text in file)"], rows: [["01234"], ["00501"], ["98101"]] }],
          op: "read_csv(...) vs dtype={\"zip\": str}",
          opLang: "python",
          output: { type: "table", columns: ["plain", "typed"], rows: [[1234, "01234"], [501, "00501"], [98101, "98101"]], highlightCols: [0], tone: "warning" },
          caption: "Example 3's printed output: read as numbers, the leading zeros are gone for ever.",
        },
        { type: "callout", tone: "warning", title: "Ambiguous dates", md: "`13/01/2024`: day-first or month-first? Parsing options exist for it; for now check that the dates you read are the dates you meant. Test the dtype with `pd.api.types.is_datetime64_any_dtype(df[\"date\"])`." },
      ],
    },
    {
      id: "writing-round-trips",
      heading: "Writing CSV and round trips",
      kicker: "5",
      covers: ["Writing CSV", "Round trips"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Round trip: write, read back, compare with equals",
            desc: "df.to_csv() with no path returns CSV text. By default it writes the index as an unnamed first column, so reading it back produces an extra column Unnamed: 0. With index=False the text has only the real columns, and reading it back gives a table equal to the original. Results from Example 4's printed output.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "df", label: "df", sub: "item, price", shape: "db" },
              { id: "w1", label: "df.to_csv()", sub: ",item,price", tone: "warning" },
              { id: "w2", label: "to_csv(index=False)", sub: "item,price", tone: "result" },
              { id: "b1", label: "read back", sub: "+ 'Unnamed: 0'", tone: "warning", shape: "pill" },
              { id: "b2", label: "read back", sub: "df.equals(...): True", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "df", to: "w1", label: "index written" },
              { from: "df", to: "w2", label: "index left out" },
              { from: "w1", to: "b1" },
              { from: "w2", to: "b2" },
            ],
          },
        },
        { type: "bullets", style: "arrow", items: [
          "`df.to_csv(path)` writes a file; **no path** returns the text (useful in tests and examples).",
          "Other options: `sep=`, `columns=[...]` (some columns, chosen order), `header=False`.",
          "Missing values are written as **empty cells**.",
          "If the round trip differs, an option is losing information: the index, the date type or leading zeros.",
        ] },
      ],
    },
    {
      id: "json",
      heading: "JSON",
      kicker: "6",
      covers: ["JSON"],
      blocks: [
        { type: "callout", tone: "definition", title: "JSON (JavaScript Object Notation)", md: "The text format of web services. Tabular JSON is usually a **list of objects**, one per row: `[{\"id\": 1, \"price\": 9.5}, {\"id\": 2, \"price\": 4}]`. `pd.read_json` turns it into a DataFrame; `df.to_json(orient=\"records\")` writes the same layout back." },
        { type: "comparison", title: "orient chooses the layout", columns: [{ title: "Shape" }, { title: "Example 5 output" }], rows: [
          { label: "`\"records\"`", cells: ["a list of row objects: most common for exchange", "`[{\"id\":1,\"name\":\"Ana\",\"score\":9.5},...]`"] },
          { label: "`\"columns\"` (DataFrame default)", cells: ["an object of columns keyed by index label", "`{\"id\":{\"0\":1,\"1\":2},...}`"] },
          { label: "`\"index\"`", cells: ["an object keyed by row label", "not run in the lesson"] },
          { label: "`\"split\"`", cells: ["separate `columns`, `index` and `data`", "`columns`: `['id', 'name', 'score']`"] },
        ], note: "Nested JSON (values that are objects or lists) needs flattening first: beyond today. Without pandas, the standard-library `json` module still applies." },
      ],
    },
    {
      id: "excel",
      heading: "Excel",
      kicker: "7",
      covers: ["Excel"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A workbook has sheets; sheet_name picks one or all",
            desc: "pd.read_excel reads one sheet chosen by name or number into a DataFrame. sheet_name=None reads every sheet into a dictionary of DataFrames keyed by sheet name. pandas needs the separate package openpyxl for .xlsx files.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "wb", label: "sales.xlsx", sub: "sheets Q1, Q2", shape: "doc" },
              { id: "pk", label: "openpyxl", sub: "reads the format", tone: "warning", shape: "service" },
              { id: "one", label: "sheet_name=\"Q1\"", sub: "one DataFrame", tone: "result" },
              { id: "all", label: "sheet_name=None", sub: "{\"Q1\": df, \"Q2\": df}", tone: "advanced" },
            ],
            edges: [
              { from: "wb", to: "pk" },
              { from: "pk", to: "one" },
              { from: "pk", to: "all" },
            ],
            caption: "Write with `df.to_excel(\"out.xlsx\", sheet_name=\"Q1\", index=False)`.",
          },
        },
        { type: "callout", tone: "warning", title: "Browser vs your computer", md: "`openpyxl` is not available in the browser Python that runs the other examples, so the lesson shows Excel code in plain blocks and marks one example `python local`. CSV and JSON examples run in the browser." },
      ],
    },
    {
      id: "misconception-why",
      heading: "The reader makes decisions",
      kicker: "8",
      covers: ["The common misconception", "Why it matters in data work"],
      blocks: [
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "prose", md: "\"Reading a file gives exactly what is in it.\"" }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "arrow", items: ["guesses types", "turns empty cells into `NaN`", "drops leading zeros from codes", "takes a data row as the header if `header` is wrong"] }] },
        },
        { type: "table", columns: ["Symptom", "Cause"], rows: [
          ["columns named `0`, `1`", "header handling: `header=None` without `names`"],
          ["numbers stored as text", "an undeclared missing marker such as `-` in one cell"],
          ["ZIP codes without zeros", "read as numbers; use `dtype=str`"],
        ], caption: "Cure: look at `shape`, a few rows and `dtypes` straight after **every** read, and state your options." },
        { type: "callout", tone: "advanced", title: "Verified: `n/a` is already missing", md: "The lesson names `n/a` as a marker that keeps a column as text. Checked with pandas 2.3.3: `n/a`, like `NA` and empty cells, is in pandas' default missing list and becomes `NaN` without `na_values`; `-` and `?` are not. See the run in the Daily review." },
        { type: "callout", tone: "result", title: "Why it matters", md: "Almost every analysis begins with a file: a system export, a colleague's spreadsheet, a JSON download. Read it right (separator, types, dates) and save hours. Write results with `index=False` unless the index carries information, and **read back a small sample** of what you wrote." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: `import io
import pandas as pd

df = pd.read_csv(io.StringIO(text), sep=",", header=0, usecols=None, index_col=None,
                 na_values=None, skiprows=None, nrows=None, dtype=None, parse_dates=None)
text = df.to_csv(index=False)
df = pd.read_json(io.StringIO(json_text))
json_text = df.to_json(orient="records")`, caption: "Read and write (every option at its default)", annotations: [
          { line: 6, note: "no path: returns the text" },
          { line: 8, note: "a list of row objects" },
        ] },
        { type: "code", lang: "python", code: `df = pd.read_excel("sales.xlsx", sheet_name="Q1")
df.to_excel("out.xlsx", sheet_name="Q1", index=False)`, caption: "Excel (needs `openpyxl`, shown only)" },
        { type: "table", columns: ["Function or option", "Purpose"], rows: [
          ["`pd.read_csv(src, ...)`", "Read CSV from a path, URL or file-like object into a DataFrame."],
          ["`sep`, `header`, `names`", "Separator, header line, own column names."],
          ["`usecols`, `nrows`, `skiprows`", "Choose columns, limit or skip lines."],
          ["`index_col`", "Use a column as the row index."],
          ["`na_values`", "Extra strings to treat as missing."],
          ["`dtype`, `parse_dates`", "Force column types, parse date columns."],
          ["`df.to_csv(path_or_None, index=False)`", "Write CSV; with no path returns the text."],
          ["`pd.read_json(src)`", "Read JSON records into a DataFrame."],
          ["`df.to_json(orient=\"records\")`", "JSON text: a list of row objects."],
          ["`pd.read_excel`, `df.to_excel`", "Excel sheets; require `openpyxl`."],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: reading CSV text, the options",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Reading CSV text and checking it", "Example 2: Separators, headers, missing markers and column choice"],
      blocks: [
        { type: "code", lang: "python", code: `import io
import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

text = """id,city,price,qty
1,Oslo,9.5,3
2,Rome,4.0,
3,Lima,12.25,5
"""
df = pd.read_csv(io.StringIO(text))
print(df)
print(df.shape, df.columns.tolist())
print(df[["id", "price", "qty"]].dtypes.to_string())
print(df["qty"].isna().sum())`, caption: "Example 1", annotations: [
          { line: 9, note: "empty last cell" },
          { line: 12, note: "a string that behaves like a file" },
          { line: 15, note: "check types straight after reading" },
        ] },
        { type: "code", lang: "text", code: "   id  city  price  qty\n0   1  Oslo   9.50  3.0\n1   2  Rome   4.00  NaN\n2   3  Lima  12.25  5.0\n(3, 4) ['id', 'city', 'price', 'qty']\nid         int64\nprice    float64\nqty      float64\n1", caption: "Output shown in the lesson (re-run: identical). The empty cell made `qty` `float64`." },
        { type: "code", lang: "python", code: `import io
import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

raw = "1;Oslo;9.5\\n2;Rome;-\\n3;Lima;12.25\\n"
df = pd.read_csv(io.StringIO(raw), sep=";", header=None, names=["id", "city", "price"], na_values=["-"])
print(df)
print(df["price"].tolist())

two = pd.read_csv(io.StringIO(raw), sep=";", header=None, names=["id", "city", "price"], usecols=["city", "price"], nrows=1)
print(two)

titled = "Report 2024\\nid,score\\n1,50\\n2,60\\n"
print(pd.read_csv(io.StringIO(titled), skiprows=1, index_col="id"))`, caption: "Example 2", annotations: [
          { line: 8, note: "semicolons, no header line, `-` means missing" },
          { line: 12, note: "two columns, first row only" },
          { line: 16, note: "skip the title; `id` becomes the index" },
        ] },
        { type: "code", lang: "text", code: "   id  city  price\n0   1  Oslo   9.50\n1   2  Rome    NaN\n2   3  Lima  12.25\n[9.5, nan, 12.25]\n   city  price\n0  Oslo    9.5\n    score\nid       \n1      50\n2      60", caption: "Output shown in the lesson (re-run: identical)." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: dtype and dates, writing CSV",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: dtype and parse_dates", "Example 4: Writing CSV and round trips"],
      blocks: [
        { type: "code", lang: "python", code: `import io
import pandas as pd

text = """zip,date,amount
01234,2024-03-05,10
00501,2024-01-20,25
98101,2024-02-11,7
"""
plain = pd.read_csv(io.StringIO(text))
typed = pd.read_csv(io.StringIO(text), dtype={"zip": str}, parse_dates=["date"])
print(plain["zip"].tolist())
print(typed["zip"].tolist())
print(pd.api.types.is_datetime64_any_dtype(plain["date"]), pd.api.types.is_datetime64_any_dtype(typed["date"]))
print(typed["date"].min())
print((typed["date"].max() - typed["date"].min()).days)`, caption: "Example 3", annotations: [
          { line: 10, note: "state the types while reading" },
          { line: 14, note: "earliest real date, not the alphabetically first text" },
          { line: 15, note: "date subtraction gives a time difference" },
        ] },
        { type: "code", lang: "text", code: "[1234, 501, 98101]\n['01234', '00501', '98101']\nFalse True\n2024-01-20 00:00:00\n45", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import io
import pandas as pd

df = pd.DataFrame({"item": ["pen", "ink"], "price": [1.5, 4.0]})
print(df.to_csv(), end="")
print("--")
text = df.to_csv(index=False)
print(text, end="")
print("--")
back = pd.read_csv(io.StringIO(df.to_csv()))
print(back.columns.tolist())
print(df.equals(pd.read_csv(io.StringIO(text))))
print(df.to_csv(index=False, columns=["price"]), end="")`, caption: "Example 4", annotations: [
          { line: 5, note: "default: index as an unnamed first column" },
          { line: 10, note: "reading that back adds `Unnamed: 0`" },
          { line: 12, note: "round trip with `index=False`" },
          { line: 13, note: "write only some columns" },
        ] },
        { type: "code", lang: "text", code: ",item,price\n0,pen,1.5\n1,ink,4.0\n--\nitem,price\npen,1.5\nink,4.0\n--\n['Unnamed: 0', 'item', 'price']\nTrue\nprice\n1.5\n4.0", caption: "Output shown in the lesson (re-run: identical)." },
      ],
    },
    {
      id: "examples-5-7",
      heading: "Examples 5 to 7: JSON records, Excel",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 5: JSON records", "Example 6: Excel with a temporary workbook (local only)", "Example 7: Reading Excel in practice"],
      blocks: [
        { type: "code", lang: "python", code: `import io
import json
import pandas as pd

text = '[{"id": 1, "name": "Ana", "score": 9.5}, {"id": 2, "name": "Ben", "score": 7.0}]'
df = pd.read_json(io.StringIO(text))
print(df.shape, df.columns.tolist())
print(df["score"].tolist())
print(df.to_json(orient="records"))
print(df.to_json(orient="columns"))
print(json.loads(df.to_json(orient="split"))["columns"])`, caption: "Example 5", annotations: [
          { line: 6, note: "a list of objects becomes rows" },
          { line: 9, note: "the same layout back" },
          { line: 11, note: "`json.loads`: it is ordinary JSON" },
        ] },
        { type: "code", lang: "text", code: "(2, 3) ['id', 'name', 'score']\n[9.5, 7.0]\n[{\"id\":1,\"name\":\"Ana\",\"score\":9.5},{\"id\":2,\"name\":\"Ben\",\"score\":7.0}]\n{\"id\":{\"0\":1,\"1\":2},\"name\":{\"0\":\"Ana\",\"1\":\"Ben\"},\"score\":{\"0\":9.5,\"1\":7.0}}\n['id', 'name', 'score']", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import os
import tempfile
import pandas as pd

q1 = pd.DataFrame({"item": ["pen", "ink"], "sales": [10, 4]})
q2 = pd.DataFrame({"item": ["pen", "ink"], "sales": [12, 6]})
with tempfile.TemporaryDirectory() as folder:
    path = os.path.join(folder, "sales.xlsx")
    with pd.ExcelWriter(path) as writer:
        q1.to_excel(writer, sheet_name="Q1", index=False)
        q2.to_excel(writer, sheet_name="Q2", index=False)
    back = pd.read_excel(path, sheet_name="Q2")
    print(back["sales"].tolist())
    everything = pd.read_excel(path, sheet_name=None)
    print(sorted(everything), everything["Q1"].shape)
    print(back.equals(q2))`, caption: "Example 6 (`python local`: needs `openpyxl`)", annotations: [
          { line: 7, note: "a temporary folder, removed afterwards" },
          { line: 9, note: "one writer, two sheets" },
          { line: 14, note: "all sheets: a dictionary of DataFrames" },
        ] },
        { type: "code", lang: "text", code: "[12, 6]\n['Q1', 'Q2'] (2, 2)\nTrue", caption: "Output shown in the lesson, checked locally by the lesson. Re-run here with `openpyxl` 3.1.5: identical." },
        { type: "code", lang: "python", code: `import pandas as pd

sales = pd.read_excel("sales.xlsx", sheet_name="Q1", usecols=["item", "sales"])
sales.to_csv("sales_q1.csv", index=False)`, caption: "Example 7: the real-project pattern, shown without running (needs a file and `openpyxl`)", annotations: [
          { line: 3, note: "one sheet, two columns" },
          { line: 4, note: "hand it to a pipeline as CSV" },
        ] },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Reading and writing at work", columns: [{ title: "How" }, { title: "Example" }], rows: [
          { label: "System exports", cells: ["CRM or accounting CSV with semicolons, title lines, odd missing markers: `sep`, `skiprows`, `na_values`", "2"] },
          { label: "Keeping codes intact", cells: ["ZIP codes, phone numbers, product codes as text with `dtype`, or zeros are lost for ever", "3"] },
          { label: "Web services", cells: ["APIs send JSON records; `to_json(orient=\"records\")` sends one back", "5"] },
          { label: "Colleagues' spreadsheets", cells: ["multi-sheet `read_excel`, converted to CSV for a pipeline", "6, 7"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "14",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "forgetting `index=False`: an `Unnamed: 0` column later",
            "a semicolon file with the default `sep`: one wide column",
            "ZIP codes as numbers: `01234` → `1234`",
            "dates left as text: alphabetical sort, `TypeError` on subtraction",
            "an undeclared marker such as `-` keeps a numeric column as text",
            "`header=0` on a file with no header: the first data row becomes the names",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`to_csv(index=False)`",
            "`sep=\";\"`",
            "`dtype={\"zip\": str}`",
            "`parse_dates=[\"date\"]`",
            "`na_values=[\"-\"]`",
            "`header=None, names=[...]`",
          ] }] },
        },
        {
          type: "example",
          example: {
            title: "Four of the mistakes, run (and the n/a default)",
            lang: "python",
            code: "import io\nimport pandas as pd\n\nraw = \"1;Oslo;9.5\\n2;Rome;n/a\\n3;Lima;12.25\\n\"\nwide = pd.read_csv(io.StringIO(raw))\nprint(wide.shape, wide.columns.tolist())\nok = pd.read_csv(io.StringIO(raw), sep=\";\", header=None, names=[\"id\", \"city\", \"price\"])\nprint(ok[\"price\"].dtype, ok[\"price\"].tolist())\nodd = \"id,price\\n1,9.5\\n2,-\\n\"\nprint(pd.read_csv(io.StringIO(odd))[\"price\"].dtype)\nprint(pd.read_csv(io.StringIO(odd), na_values=[\"-\"])[\"price\"].dtype)\nd = pd.read_csv(io.StringIO(\"date\\n2024-03-05\\n2024-01-20\\n\"))\ntry:\n    d[\"date\"].max() - d[\"date\"].min()\nexcept TypeError as e:\n    print(\"TypeError:\", e)",
            run: "cpython",
            output: { kind: "text", text: "(2, 1) ['1;Oslo;9.5']\nfloat64 [9.5, nan, 12.25]\nobject\nfloat64\nTypeError: unsupported operand type(s) for -: 'str' and 'str'" },
            walkthrough: [
              { lines: [5, 6], md: "Default comma separator and header: one wide column, and the first data row became its name." },
              { lines: [7, 8], md: "Right options: `n/a` is in pandas' default missing list, so `price` is `float64` without `na_values`." },
              { lines: [9, 11], md: "`-` is not: the column stays text (`object`) until it is declared." },
              { lines: [12, 16], md: "Dates left as text cannot be subtracted." },
            ],
          },
        },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 70 preview",
      kicker: "15",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Write", md: "On a later day, without the lesson: CSV text of four rows with `code` (values starting with zero), `date`, `amount`; one amount missing." },
          { title: "Read", md: "`code` stays text, `date` is parsed, the missing amount is `NaN`. Print the shape and the codes." },
          { title: "Round trip", md: "Write it back with `index=False`, read that text again, print whether the two tables are equal." },
          { title: "Check", md: "Codes keep their leading zeros; the equality prints `True`." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 70 (inspecting data)", md: "`head`, `info`, `describe`, `value_counts`, `shape`, and spotting wrong types and odd values. Read a small CSV text of your own and try `df.head()` and `df.describe()` in the REPL." },
      ],
    },
  ],
  takeaways: [
    "`read_csv` guesses types: control it with `sep`, `header`, `names`, `usecols`, `na_values`, `dtype`, `parse_dates`, then check `shape` and `dtypes`.",
    "`to_csv(index=False)` avoids an extra index column; without a path it returns text.",
    "Leading zeros survive only with `dtype=str`; `parse_dates` gives dates that sort and subtract correctly.",
    "JSON tables are lists of records: `read_json` and `to_json(orient=\"records\")`.",
    "Excel: `read_excel(path, sheet_name=...)` and `to_excel` need `openpyxl`, which the browser lacks.",
    "Round trip: write, read back, compare with `equals`.",
  ],
  omitted: [
    { heading: "Revision notes", reason: "Its four lines are merged into the takeaways card (the sheet's quick-revision card)." },
  ],
});
