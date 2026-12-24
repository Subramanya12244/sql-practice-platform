import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a160.md (Daily analyst day 160). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a160",
  sourceHash: "507485e888e8",
  title: "Day 160: Excel to DataFrame to PostgreSQL 1: read, clean and design the target",
  summary: "A spreadsheet made for people becomes a table made for programs by reading first and cleaning in code: skip title rows, read every column as text, normalise headers with one function that refuses collisions, convert types explicitly and count what failed, drop the totals row after using it as a check, forward-fill merged cells, then design a PostgreSQL target table with deliberate types, keys and constraints and check the DataFrame against it before loading.",
  author: "TA08",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX2", notes: ["lead: fixed categories Failure-becomes cell per HTA08 [minor].", "HX2 re-check: categories \"Failure becomes\" cell equals HTA08's right text (\"nothing fails: values stay text\"); strip and lower-case does not coerce, so no failure value exists. One-line change. Gate day:a160 passed; static/PDF dl-fix-4 clean. DOM dl-fix-4 JSON not available at re-check time (content-only fix).", "Content: read side by side with daily/days/a160.md in full; every ##/### heading taught. Gate (handwrittenNotes, incl. sourceHash and verbatim code) passed. The 4 printed python run blocks and the sql run block (PGlite) re-run: identical. The python local Example 4 re-run with openpyxl in .venv-daily: identical. New float8 vs numeric example re-run by the gate. Source issues handled correctly: Common mistakes says 5 February / 2 May (the source's '5 May' is wrong); the header-chain row carries a 'Verified here' callout (checked: 'Amount (EUR)' becomes 'amount_eur_'). Every annotation and walkthrough line ref lands on the intended line.", "[minor] content | cleaning-types / comparison 'One explicit conversion per column', row 'categories', column 'Failure becomes' (a160.ts:116) | wrong: \"n/a\" | right: \"nothing fails: values stay text\". In this lesson `n/a` is the sheet's own missing-value text (it becomes NaN in Example 3), so the cell reads as if a bad category turned into the text n/a.", "Visual (text evidence only): static check (TN_LABEL=daily-analyst-08) 6 drawn diagrams, broken/longLines/crowded all empty. PDF 15 pages: every heading and every code first/last line present, no out-of-page text, no overlaps, no blank pages. Diagram specs read: edges follow the real flow, tones match the content.", "DOM (lead's scan qa/tn/daily-analyst-08-visual-{desktop,mobile}.json, 390 and 1280 px, light and dark): status 200, overflow 0, switcher present, one h1, no heading skips, 7 SVGs none empty, clipped or overlapping, no contrast findings, no console errors. No screenshots taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Read an Excel sheet with `read_excel` (sheet and header row), and the same messy structure from CSV text in the browser.",
          "Normalise messy headers into stable **snake_case** with one small function.",
          "Convert text to numbers, dates and categories, and **count what could not be converted**.",
          "Remove titles, blank separators and totals; fill values that **merged cells** left empty.",
          "Design a PostgreSQL **target table** (types, keys, constraints) and check a DataFrame against it before loading.",
        ] },
      ],
    },
    {
      id: "excel-vs-database",
      heading: "Excel is made for people, databases are made for programs",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Excel is made for people, databases are made for programs"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The bridge: Excel, DataFrame, PostgreSQL",
            desc: "A workbook is read into a DataFrame, cleaned in code, and checked against a designed PostgreSQL target table on Day 160. Day 161 loads it safely into the table.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "xl", label: "Excel workbook", sub: "made for people", shape: "doc", tone: "warning" },
              { id: "df", label: "DataFrame", sub: "read, then clean in code", tone: "definition" },
              { id: "tgt", label: "target table design", sub: "types, keys, checks" },
              { id: "pg", label: "PostgreSQL table", sub: "made for programs", shape: "db", tone: "result" },
            ],
            edges: [
              { from: "xl", to: "df", label: "Day 160" },
              { from: "df", to: "tgt", label: "check" },
              { from: "tgt", to: "pg", label: "load: Day 161" },
            ],
          },
        },
        { type: "comparison", title: "Helps a reader, breaks a program", rowHeader: "In the sheet", columns: [{ title: "Fix in code" }], rows: [
          { label: "title row, blank line", cells: ["skip when reading (`header=2` / `skiprows=2`)"] },
          { label: "headers with spaces, brackets", cells: ["one header-cleaning function"] },
          { label: "region merged over five rows", cells: ["`ffill()` where blank means \"same as above\""] },
          { label: "`€`, thousands separators", cells: ["strip symbols, `pd.to_numeric(errors=\"coerce\")`, count failures"] },
          { label: "\"Total\" line at the bottom", cells: ["use as a check, then drop"] },
        ] },
        { type: "callout", tone: "warning", title: "Read first, clean second, clean in code", md: "**Never fix the workbook by hand.** A hand-edited file cannot be repeated next month and nobody can say what changed. Cleaning code reruns on the next export, can be reviewed and tested." },
      ],
    },
    {
      id: "reading-excel",
      heading: "Reading Excel with pandas",
      kicker: "3",
      layout: "two-col",
      covers: ["Reading Excel with pandas"],
      blocks: [
        { type: "glossary", items: [
          { term: "sheet_name", md: "a name, a position or a list." },
          { term: "header", md: "zero-based row of the column names: title + blank row means `header=2`." },
          { term: "usecols, nrows", md: "which columns, how many rows." },
          { term: "na_values", md: "extra texts that mean missing, e.g. `n/a`." },
          { term: "dtype", md: "`dtype=str`: read every column as text, convert each explicitly." },
        ] },
        { type: "bullets", style: "arrow", items: [
          "`.xlsx` needs **openpyxl**, which the browser Python lacks: browser work uses **CSV text with the same layout**; the cleaning code is identical.",
          "Excel stores dates as numbers with a date format; `openpyxl` turns date-formatted cells into dates, but dates **typed as text** arrive as text.",
        ] },
        { type: "callout", tone: "warning", title: "Why dtype=str first", md: "If pandas guesses, one `n/a` turns a numeric column into text, and an identifier like `00123` loses its leading zeros." },
      ],
    },
    {
      id: "cleaning-headers",
      heading: "Cleaning headers",
      kicker: "4",
      layout: "two-col",
      covers: ["Cleaning headers"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["raw header"], rows: [["Customer Name␣"], ["Amount (EUR)"], ["Order ID"]] }],
          op: "lower, non-alphanumeric runs to _, strip _",
          opLang: "text",
          output: { type: "table", columns: ["clean header"], rows: [["customer_name"], ["amount_eur"], ["order_id"]], highlightCols: [0] },
          caption: "The same rule on every name (␣ marks the trailing space). A changed capital in next month's export no longer breaks the load; no quotes needed in SQL.",
        },
        { type: "callout", tone: "warning", title: "Collisions", md: "If two headers clean to the **same** name, raise an error: never overwrite a column silently (Example 2)." },
      ],
    },
    {
      id: "cleaning-types",
      heading: "Cleaning types and counting what failed",
      kicker: "5",
      layout: "wide",
      covers: ["Cleaning types and counting what failed"],
      blocks: [
        { type: "comparison", title: "One explicit conversion per column", rowHeader: "Column", columns: [{ title: "Conversion" }, { title: "Failure becomes" }], rows: [
          { label: "amounts", cells: ["keep digits, `.` and `-`, then `pd.to_numeric(..., errors=\"coerce\")`", "`NaN`"] },
          { label: "dates", cells: ["`pd.to_datetime(s, format=\"%Y-%m-%d\", errors=\"coerce\")`: only the stated format", "`NaT`: `15/01/2025` is reported, not guessed"] },
          { label: "categories", cells: ["strip and lower-case: `Paid`, `paid`, `PAID ` become one value", "nothing fails: values stay text"] },
        ], note: "`05/02/2025` is 5 February or 2 May: guessing is how wrong dates reach reports." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Coerce only if you count",
            desc: "Convert with errors coerce, so unconvertible values become missing. Then count the missing values per column and report them. Separately, compare the cleaned sum with the total row from the sheet before dropping that row: a difference means a lost or misread row.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "txt", label: "text column", shape: "doc" },
              { id: "co", label: "convert, coerce", sub: "bad value to NaN" },
              { id: "cnt", label: "count missing", sub: "df.isna().sum()", tone: "result" },
              { id: "tot", label: "sum = sheet total?", sub: "then drop Total row", shape: "diamond", tone: "definition" },
            ],
            edges: [
              { from: "txt", to: "co" },
              { from: "co", to: "cnt", label: "report" },
              { from: "cnt", to: "tot", label: "check" },
            ],
          },
        },
        { type: "bullets", style: "arrow", items: [
          "Silently turning 5% of amounts into missing values is a **data-quality incident** hiding in a clean-looking table.",
          "Titles and blank separators: skipped when reading. **Totals row**: dropped after checking; its value is a free check.",
          "**Merged cells**: only the first row holds the value. `ffill()` copies the last seen value down; use it only where blank genuinely means \"same as above\".",
        ] },
      ],
    },
    {
      id: "target-table",
      heading: "The target table",
      kicker: "6",
      layout: "two-col",
      covers: ["The target table"],
      blocks: [
        { type: "callout", tone: "definition", title: "Target table", md: "The PostgreSQL table the cleaned data is loaded into. **Design it on purpose**; do not let a loading function invent it. PostgreSQL then rejects every row that breaks a rule, which is exactly what you want." },
        { type: "er", tables: [{ name: "xl_sales_orders", columns: [
          { name: "order_id", type: "integer", pk: true, notNull: true },
          { name: "customer_name", type: "text", notNull: true },
          { name: "order_date", type: "date" },
          { name: "amount_eur", type: "numeric(12,2)" },
          { name: "status", type: "text", notNull: true },
          { name: "region", type: "text" },
        ], note: "CHECK amount_eur >= 0; status IN (paid, refunded, failed)" }], relations: [], caption: "Example 5's target table: identifiers `integer`, names `text`, dates `date`, money `numeric(12,2)`, `NOT NULL` where a value must exist, `CHECK` for rules." },
        { type: "example", example: {
          title: "Why money is numeric, never float",
          lang: "sql",
          code: "SELECT 0.1::float8 + 0.2::float8 AS as_float,\n       0.1::numeric(12,2) + 0.2::numeric(12,2) AS as_numeric;",
          run: "pglite",
          output: { kind: "table", columns: ["as_float", "as_numeric"], rows: [["0.30000000000000004", "0.30"]] },
          walkthrough: [
            { lines: [1, 1], md: "Binary floating point cannot represent 0.1 exactly: the sum is slightly off." },
            { lines: [2, 2], md: "`numeric(12,2)` stores decimal digits exactly." },
          ],
        } },
      ],
    },
    {
      id: "misconception",
      heading: "Why it matters, and the misconception",
      kicker: "7",
      covers: ["Why it matters, and the misconception"],
      blocks: [
        { type: "prose", md: "Most analytics projects begin with someone's spreadsheet: if the conversion is repeatable, the analysis is repeatable." },
        {
          type: "compare",
          left: { title: "Misconceptions", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["`read_excel` returns clean data because the result looks like a table.", "`to_sql` will choose good column types."] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["Types, headers and extra rows are whatever the file contained.", "It chooses generic types; create the real target table yourself (Day 161)."] }] },
        },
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

df = pd.read_excel("sales.xlsx", sheet_name="Orders", header=2, dtype=str)   # needs openpyxl
df = pd.read_csv(io.StringIO(text), skiprows=2, dtype=str)                   # same structure, from text`, caption: "From the lesson: `header=2` in Excel, `skiprows=2` in CSV." },
        { type: "code", lang: "sql", code: `CREATE TABLE <name> (
    <column> <type> [NOT NULL] [PRIMARY KEY] [CHECK (<condition>)],
    ...
);`, caption: "Target table template (from the lesson; `<...>` and `[...]` are placeholders and options)." },
        { type: "table", columns: ["Function", "Returns or does"], rows: [
          ["`pd.read_excel(path, sheet_name, header, usecols, dtype, na_values)`", "DataFrame from a worksheet (needs `openpyxl`)."],
          ["`pd.read_csv(io.StringIO(text), skiprows, dtype=str)`", "DataFrame from CSV text."],
          ["`df.columns.str.strip().str.lower().str.replace(r\"[^0-9a-z]+\", \"_\", regex=True)`", "Cleaned header names, but see the note below."],
          ["`pd.to_numeric(s, errors=\"coerce\")`", "Numbers; unconvertible values become `NaN`."],
          ["`pd.to_datetime(s, format=..., errors=\"coerce\")`", "Dates; unparsable values become `NaT`."],
          ["`s.str.strip()`, `s.str.lower()`, `s.str.replace(pat, repl, regex=True)`", "Text cleaning."],
          ["`s.ffill()`", "Copies the last non-missing value downwards."],
          ["`df.isna().sum()`", "Count of missing values per column."],
        ] },
        { type: "callout", tone: "warning", title: "Verified here", md: "The one-line `str.replace` header chain in the lesson's table does not strip the edge underscores: `Amount (EUR)` becomes `amount_eur_` (checked in `.venv-daily`). Add `.str.strip(\"_\")`, as `clean_header` in Example 2 does." },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: reading past the title rows",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Reading past the title rows"],
      blocks: [
        { type: "prose", md: "The messy export \"Sales export - Q1 2025\": a title row, a separator of commas, headers with spaces, amounts like `1,200.50` and `€89.90`, one `n/a`, one date in another format, a region only on the first row of each group, and a `Total` line. Read from CSV text with the worksheet's layout." },
        { type: "code", lang: "python", code: `import io
import pandas as pd

RAW = """Sales export - Q1 2025
,,,,,
Order ID,Customer Name ,Order Date,Amount (EUR),Status,Region
1001,Ana Silva,2025-01-05,"1,200.50",Paid,North
1002,ben OKAFOR,2025-01-07,310,paid,
1003,Cy Tran,2025-01-09,€89.90,PAID ,South
1004,Dee Park,15/01/2025,n/a,Refunded,
1005,Eli Roth,2025-01-21,"2,050.00",Paid,
1006,Fay Lund,2025-01-30,45.5,failed,West
Total,,,"3,695.90",,
"""
wrong = pd.read_csv(io.StringIO(RAW), dtype=str)
print("as is:", list(wrong.columns)[:3])
df = pd.read_csv(io.StringIO(RAW), skiprows=2, dtype=str)
print("headers:", list(df.columns))
print("shape:", df.shape)
print(df.tail(2).to_string(index=False))`, caption: "From the lesson.", annotations: [
          { line: 4, note: "Title row, then a separator row of commas." },
          { line: 7, note: "Quoted amount with a thousands separator." },
          { line: 10, note: "Wrong date format and `n/a`." },
          { line: 13, note: "The totals line: not a record." },
          { line: 15, note: "As is: the title becomes the header." },
          { line: 17, note: "`skiprows=2` = `header=2` in `read_excel`; `dtype=str` keeps every cell as text." },
        ] },
        { type: "code", lang: "text", code: "as is: ['Sales export - Q1 2025']\nheaders: ['Order ID', 'Customer Name ', 'Order Date', 'Amount (EUR)', 'Status', 'Region']\nshape: (7, 6)\nOrder ID Customer Name  Order Date Amount (EUR) Status Region\n    1006       Fay Lund 2025-01-30         45.5 failed   West\n   Total            NaN        NaN     3,695.90    NaN    NaN", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "margin", md: "Shape (7, 6) still includes the totals line, and the headers still carry a trailing space and brackets: Examples 2 and 3 fix both." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: a header cleaner that refuses collisions",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 2: A header cleaner that refuses collisions"],
      blocks: [
        { type: "code", lang: "python", code: `import re

def clean_header(name):
    return re.sub(r"[^0-9a-z]+", "_", name.strip().lower()).strip("_")

def clean_headers(names):
    cleaned = [clean_header(n) for n in names]
    dupes = sorted({c for c in cleaned if cleaned.count(c) > 1})
    if dupes:
        raise ValueError("duplicate headers after cleaning: " + ", ".join(dupes))
    return cleaned

headers = ["Order ID", "Customer Name ", "Order Date", "Amount (EUR)", "Status", "Region"]
print(clean_headers(headers))
try:
    clean_headers(["Amount (EUR)", "amount eur", "Status"])
except ValueError as e:
    print(e)`, caption: "From the lesson.", annotations: [
          { line: 4, note: "strip + lower, runs of non-alphanumerics to one `_`, edge `_` removed." },
          { line: 8, note: "Names that appear more than once after cleaning." },
          { line: 10, note: "Fail loudly instead of losing a column." },
          { line: 16, note: "`Amount (EUR)` and `amount eur` collide." },
        ] },
        { type: "code", lang: "text", code: "['order_id', 'customer_name', 'order_date', 'amount_eur', 'status', 'region']\nduplicate headers after cleaning: amount_eur", caption: "Output shown in the lesson (re-run here: identical)." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: clean the types and report what failed",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Clean the types and report what failed"],
      blocks: [
        { type: "code", lang: "python", code: `import io
import re
import pandas as pd

RAW = """Sales export - Q1 2025
,,,,,
Order ID,Customer Name ,Order Date,Amount (EUR),Status,Region
1001,Ana Silva,2025-01-05,"1,200.50",Paid,North
1002,ben OKAFOR,2025-01-07,310,paid,
1003,Cy Tran,2025-01-09,€89.90,PAID ,South
1004,Dee Park,15/01/2025,n/a,Refunded,
1005,Eli Roth,2025-01-21,"2,050.00",Paid,
1006,Fay Lund,2025-01-30,45.5,failed,West
Total,,,"3,695.90",,
"""
def clean_header(name):
    return re.sub(r"[^0-9a-z]+", "_", name.strip().lower()).strip("_")

df = pd.read_csv(io.StringIO(RAW), skiprows=2, dtype=str)
df.columns = [clean_header(c) for c in df.columns]

total_row = df[df["order_id"] == "Total"].iloc[0]
reported_total = float(total_row["amount_eur"].replace(",", ""))
df = df[df["order_id"] != "Total"].copy()

df["order_id"] = pd.to_numeric(df["order_id"]).astype("int64")
df["customer_name"] = df["customer_name"].str.strip().str.title()
df["order_date"] = pd.to_datetime(df["order_date"], format="%Y-%m-%d", errors="coerce")
df["amount_eur"] = pd.to_numeric(df["amount_eur"].str.replace(r"[^0-9.\\-]", "", regex=True), errors="coerce")
df["status"] = df["status"].str.strip().str.lower()
df["region"] = df["region"].ffill()

print(df.to_string(index=False))
print("missing:", {k: int(v) for k, v in df.isna().sum().items() if v})
print("sum matches sheet total:", round(float(df["amount_eur"].sum()), 2) == reported_total)`, caption: "From the lesson.", annotations: [
          { line: 22, note: "Keep the reported total before dropping its row." },
          { line: 24, note: "Drop the totals line." },
          { line: 28, note: "Only the stated date format; `15/01/2025` becomes `NaT`." },
          { line: 29, note: "Keep digits, `.` and `-`; `n/a` becomes `NaN`." },
          { line: 31, note: "Forward fill for the merged region." },
          { line: 34, note: "The report: what failed to convert." },
          { line: 35, note: "Reconcile with the sheet's own total." },
        ] },
        { type: "code", lang: "text", code: " order_id customer_name order_date  amount_eur   status region\n     1001     Ana Silva 2025-01-05      1200.5     paid  North\n     1002    Ben Okafor 2025-01-07       310.0     paid  North\n     1003       Cy Tran 2025-01-09        89.9     paid  South\n     1004      Dee Park        NaT         NaN refunded  South\n     1005      Eli Roth 2025-01-21      2050.0     paid  South\n     1006      Fay Lund 2025-01-30        45.5   failed   West\nmissing: {'order_date': 1, 'amount_eur': 1}\nsum matches sheet total: True", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "dataframe", name: "cleaned", columns: ["order_id", "customer_name", "order_date", "amount_eur", "status", "region"], rows: [[1001, "Ana Silva", "2025-01-05", 1200.5, "paid", "North"], [1002, "Ben Okafor", "2025-01-07", 310.0, "paid", "North"], [1003, "Cy Tran", "2025-01-09", 89.9, "paid", "South"], [1004, "Dee Park", "NaT", "NaN", "refunded", "South"], [1005, "Eli Roth", "2025-01-21", 2050.0, "paid", "South"], [1006, "Fay Lund", "2025-01-30", 45.5, "failed", "West"]], dtypes: ["int64", "object", "datetime64[ns]", "float64", "object", "object"], highlight: { cells: [[3, 2], [3, 3], [1, 5], [3, 5], [4, 5]], tone: "warning" }, caption: "Two failures now **visible**: the date and the `n/a`. The sum still matches the sheet because the `n/a` row added nothing to either. The forward fill gave 1002, 1004 and 1005 a region: confirm with the file's owner (lesson output)." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: the same read from a real workbook (local)",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 4: The same read from a real workbook (local)"],
      blocks: [
        { type: "code", lang: "python", code: `import datetime
import os
import tempfile
import pandas as pd
from openpyxl import Workbook

wb = Workbook()
ws = wb.active
ws.title = "Orders"
ws.append(["Sales export - Q1 2025"])
ws.append([])
ws.append(["Order ID", "Customer Name ", "Order Date", "Amount (EUR)", "Region"])
ws.append([1001, "Ana Silva", datetime.date(2025, 1, 5), 1200.5, "North"])
ws.append([1002, "Ben Okafor", datetime.date(2025, 1, 7), 310, None])
ws.append([1003, "Cy Tran", datetime.date(2025, 1, 9), "n/a", "South"])
ws.append([1004, "Dee Park", datetime.date(2025, 1, 12), 99, None])
ws.merge_cells("E4:E5")
ws.merge_cells("E6:E7")

with tempfile.TemporaryDirectory() as folder:
    path = os.path.join(folder, "sales.xlsx")
    wb.save(path)
    df = pd.read_excel(path, sheet_name="Orders", header=2, na_values=["n/a"])

print(list(df.columns))
print(df.dtypes.astype(str).to_dict())
df["Region"] = df["Region"].ffill()
print(df.to_string(index=False))`, caption: "Needs `pip install openpyxl pandas`; local-only in the lesson.", annotations: [
          { line: 10, note: "Title row, then a blank row: headers on row index 2." },
          { line: 13, note: "Real date cells." },
          { line: 17, note: "Merged region cells: only the first holds a value." },
          { line: 23, note: "`header=2` and `na_values` while reading." },
          { line: 27, note: "Forward fill restores the merged region." },
        ] },
        { type: "code", lang: "text", code: "['Order ID', 'Customer Name ', 'Order Date', 'Amount (EUR)', 'Region']\n{'Order ID': 'int64', 'Customer Name ': 'object', 'Order Date': 'datetime64[ns]', 'Amount (EUR)': 'float64', 'Region': 'object'}\n Order ID Customer Name  Order Date  Amount (EUR) Region\n     1001      Ana Silva 2025-01-05        1200.5  North\n     1002     Ben Okafor 2025-01-07         310.0  North\n     1003        Cy Tran 2025-01-09           NaN  South\n     1004      Dee Park 2025-01-12          99.0  South", caption: "Output shown in the lesson (re-run here with openpyxl from `.venv-daily`: identical)." },
        { type: "bullets", style: "check", items: [
          "Dates arrive as `datetime64[ns]`: the cells have a date format.",
          "`na_values=[\"n/a\"]` keeps the amount column numeric (`float64`).",
          "Merged cells show up as missing below the first row of each group until the forward fill.",
        ] },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: the target table in PostgreSQL",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 5: The target table in PostgreSQL"],
      blocks: [
        { type: "code", lang: "sql", code: `DROP TABLE IF EXISTS xl_sales_orders;
CREATE TABLE xl_sales_orders (
    order_id      integer PRIMARY KEY,
    customer_name text NOT NULL,
    order_date    date,
    amount_eur    numeric(12,2) CHECK (amount_eur >= 0),
    status        text NOT NULL CHECK (status IN ('paid', 'refunded', 'failed')),
    region        text
);
INSERT INTO xl_sales_orders VALUES
    (1001, 'Ana Silva', DATE '2025-01-05', 1200.50, 'paid', 'North'),
    (1002, 'Ben Okafor', DATE '2025-01-07', 310, 'paid', 'North');
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'xl_sales_orders'
ORDER BY ordinal_position;`, caption: "Runs on the PostgreSQL-compatible browser database; a script would send the same `CREATE TABLE` with `psycopg` (from the lesson).", annotations: [
          { line: 3, note: "Primary key: implicitly `NOT NULL`." },
          { line: 6, note: "Money stored exactly; negative amounts rejected." },
          { line: 7, note: "Only the allowed statuses." },
          { line: 14, note: "Where PostgreSQL describes its own tables." },
        ] },
        { type: "code", lang: "text", code: "column_name | data_type | is_nullable\norder_id | integer | NO\ncustomer_name | text | NO\norder_date | date | YES\namount_eur | numeric | YES\nstatus | text | NO\nregion | text | YES", caption: "Output shown in the lesson (re-run here in PGlite: identical)." },
        { type: "margin", md: "SQLite would accept text in a numeric column and ignore lengths: with that stand-in, type problems must be caught in the cleaning code (Example 6)." },
      ],
    },
    {
      id: "example-6",
      heading: "Example 6: check the DataFrame against the target before loading",
      kicker: "14",
      layout: "two-col",
      covers: ["Example 6: Check the DataFrame against the target before loading"],
      blocks: [
        { type: "code", lang: "python", code: `import pandas as pd

df = pd.DataFrame({
    "order_id": [1001, 1002, 1003, 1003],
    "customer_name": ["Ana Silva", "Ben Okafor", None, "Cy Tran"],
    "order_date": pd.to_datetime(["2025-01-05", "2025-01-07", None, "2025-01-09"]),
    "amount_eur": [1200.5, -310.0, 89.9, 89.9],
    "status": ["paid", "paid", "pending", "failed"],
})
ALLOWED_STATUS = {"paid", "refunded", "failed"}

def problems(frame):
    found = []
    if frame["order_id"].duplicated().any():
        found.append("duplicate order_id: " + str(sorted(frame.loc[frame["order_id"].duplicated(), "order_id"].tolist())))
    if frame["customer_name"].isna().any():
        found.append("customer_name is NOT NULL: " + str(int(frame["customer_name"].isna().sum())) + " missing")
    if (frame["amount_eur"] < 0).any():
        found.append("amount_eur must be >= 0: " + str(int((frame["amount_eur"] < 0).sum())) + " negative")
    bad = sorted(set(frame["status"]) - ALLOWED_STATUS)
    if bad:
        found.append("status not allowed: " + ", ".join(bad))
    return found

for p in problems(df):
    print(p)
print("problems found:", len(problems(df)))`, caption: "From the lesson.", annotations: [
          { line: 14, note: "PRIMARY KEY rule." },
          { line: 16, note: "NOT NULL rule." },
          { line: 18, note: "CHECK amount_eur >= 0." },
          { line: 20, note: "CHECK status IN (...)." },
        ] },
        { type: "code", lang: "text", code: "duplicate order_id: [1003]\ncustomer_name is NOT NULL: 1 missing\namount_eur must be >= 0: 1 negative\nstatus not allowed: pending\nproblems found: 4", caption: "Output shown in the lesson (re-run here: identical)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Check before the load",
            desc: "The cleaned DataFrame is checked against the target table's rules. With problems, the load waits until the rows are fixed or moved aside, and the report is readable. With none, the load goes ahead (Day 161).",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "df", label: "cleaned DataFrame", tone: "definition" },
              { id: "chk", label: "problems(df)", sub: "key, NULL, CHECK rules", shape: "diamond" },
              { id: "fix", label: "fix or set aside", sub: "4 problems here", tone: "warning" },
              { id: "load", label: "load (Day 161)", tone: "result", shape: "db" },
            ],
            edges: [
              { from: "df", to: "chk" },
              { from: "chk", to: "fix", label: "problems" },
              { from: "chk", to: "load", label: "none" },
            ],
          },
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "15",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "From spreadsheet to table at work", columns: [{ title: "How" }], rows: [
          { label: "Monthly finance exports", cells: ["one function skips titles, cleans headers, drops the totals line: each new file loads without manual editing (Ex. 1 to 3)"] },
          { label: "Data-quality reports", cells: ["counts of unconvertible values and the sum-vs-total check tell the owner which rows to correct (Ex. 3)"] },
          { label: "Warehouse table design", cells: ["`numeric(12,2)`, `date` and `CHECK` before loading reject bad data at the door (Ex. 5)"] },
          { label: "Pre-load validation", cells: ["the check function runs on every file; its output joins the load log (Ex. 6)"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "16",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "bullets", style: "cross", items: [
          "Letting pandas guess types: one `n/a` makes a column text; IDs lose leading zeros. Read with `dtype=str`, convert explicitly.",
          "`errors=\"coerce\"` and never looking: rows vanish from totals. Print `df.isna().sum()`.",
          "Dates without a format: `05/02/2025` is 5 February in one place and 2 May in another. Give `format=`.",
          "Leaving the totals row in: everything is counted twice. Drop it and compare.",
          "`float` for money: sums like 0.30000000000000004. Use `numeric(12,2)`.",
        ] },
        { type: "glossary", items: [
          { term: "read", md: "`pd.read_excel(path, sheet_name=..., header=2, dtype=str)`; CSV: `skiprows=2`" },
          { term: "header rule", md: "`strip`, `lower`, `re.sub(r\"[^0-9a-z]+\", \"_\", ...)`, `strip(\"_\")`" },
          { term: "convert", md: "`to_numeric` / `to_datetime(format=...)` with `errors=\"coerce\"`, then count missing" },
          { term: "merged cells", md: "`ffill()`" },
          { term: "target table", md: "types, `NOT NULL`, `PRIMARY KEY`, `CHECK`, `numeric(12,2)`" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 161 preview",
      kicker: "17",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Write a small messy CSV export", md: "title row, headers with spaces, a currency amount, a bad date, a totals line." },
          { title: "`load_clean(text)` returns a clean DataFrame" },
          { title: "Check yourself", md: "snake_case headers; no totals line; cleaned sum = text total; number of missing dates printed.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 161 (loading)", md: "If the job that loads the March file runs twice by accident, what should the table contain afterwards?" },
      ],
    },
  ],
  takeaways: [
    "Read first, clean second, clean in code, so the work repeats on next month's file.",
    "`read_excel` needs openpyxl; CSV text with the same layout takes the same cleaning code.",
    "One header-cleaning function keeps names stable and must reject collisions.",
    "Coerce only if you count and report failures; state date formats explicitly.",
    "Use the totals row as a check, then drop it; forward-fill merged cells only where blank means \"same as above\".",
    "Design the target table deliberately: types, keys, constraints, `numeric` for money.",
  ],
});
