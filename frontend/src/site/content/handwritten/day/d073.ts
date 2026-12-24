import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d073.md (Daily day 73). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d073",
  sourceHash: "c3cb705c45f8",
  title: "Day 73: Sorting, new columns, assign, rename and drop",
  summary: "sort_values orders rows by one or several columns and returns a new table whose labels travel with the rows; reset_index(drop=True) and sort_index tidy the index; derived columns are added in place with df[\"new\"] = ... or as a new table with assign; rename and drop return new tables, so store the result.",
  author: "TC09",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC09", notes: [
    "Content: passed (HTC09, 2026-12-23). sourceHash matches (gate 64/64 for the batch); read side by side with daily/days/d073.md in full; all 11 source fences verbatim (script); 5 printed python blocks re-run with ./.venv-daily/bin/python -I (pandas 2.3.3, NumPy 2.5.5): all match the printed output; 1 added cpython example re-run (matches); every annotation and walkthrough line read against its code (none on a blank line); diagram edges, labels, tones and transform/frame headers checked against the code. Short trace re-derived (labels 1, 0, 2; iloc[0] price 4.0); Example 5 recipe diagram follows the chain order; mistake walkthroughs match the re-run (KeyError on drop(\"note\"), Zoe before adam).",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (9 drawn); PDF JSON 15 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; diagram specs read (edge direction, node count 7 or fewer, labels); no unbreakable compare side-title token over 20 characters (29 fit in earlier DOM scans). Limitation: the DOM JSON qa/tn/daily-common-09-visual-{desktop,mobile}.json did not exist at review time, so overflow, contrast, heading order and console errors are not checked here; no screenshots, so pixel-level rendering is not checked.",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Order rows with `sort_values` by one or several columns, ascending or descending, and control where missing values go.",
          "Restore a tidy 0, 1, 2 index with `reset_index(drop=True)`, and sort by the index with `sort_index`.",
          "Create derived columns by assigning to `df[\"new\"]`, and with the chained, non-modifying `assign` method.",
          "Change column labels with `rename` and remove columns or rows with `drop`.",
          "Explain which operations return a new DataFrame and which change the original.",
        ] },
      ],
    },
    {
      id: "sorting",
      heading: "Sorting rows",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Sorting rows"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "dataframe", name: "df", columns: ["city", "item", "price"], index: [0, 1, 2, 3, 4], rows: [["Rome", "a", 4.0], ["Oslo", "b", 9.5], ["Rome", "c", 12.25], ["Oslo", "d", 7.0], ["Lima", "e", 3.5]] }],
          op: "df.sort_values(\"price\")",
          opLang: "python",
          output: { type: "dataframe", name: "new table", columns: ["city", "item", "price"], index: [4, 0, 3, 1, 2], rows: [["Lima", "e", 3.5], ["Rome", "a", 4.0], ["Oslo", "d", 7.0], ["Oslo", "b", 9.5], ["Rome", "c", 12.25]], highlight: { cols: [2], tone: "result" } },
          caption: "Example 1: smallest first; the **labels travel with their rows** (4, 0, 3, 1, 2): the label belongs to the row, not the position. `df` itself is unchanged. `ascending=False` gives the largest first.",
        },
        { type: "comparison", title: "Sorting options", columns: [{ title: "Effect" }], rows: [
          { label: "`[\"city\", \"price\"]`", cells: ["city first; among equal cities, by price"] },
          { label: "`ascending=[True, False]`", cells: ["one entry per column: city A to Z, highest price first inside each city"] },
          { label: "text", cells: ["by character code: uppercase first (`\"Zoe\"` before `\"adam\"`); clean the case first if it matters"] },
          { label: "missing values", cells: ["**last** by default, either direction; `na_position=\"first\"` moves them to the top"] },
          { label: "ties", cells: ["order not guaranteed: `kind=\"stable\"` keeps original order, or add a second sort column"] },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "After sorting: back to label order, or renumber",
            desc: "A sorted table s has labels 3, 0, 2, 1. s.sort_index() orders the rows by label again, giving 0, 1, 2, 3: the original order. s.reset_index(drop=True) keeps the sorted order but replaces the labels with a fresh 0, 1, 2, 3 and throws the old labels away; without drop=True the old labels become a column named index.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "s", label: "sorted s", sub: "labels 3, 0, 2, 1", shape: "db" },
              { id: "si", label: "s.sort_index()", sub: "labels 0, 1, 2, 3", tone: "definition" },
              { id: "ri", label: "reset_index(drop=True)", sub: "sorted, relabelled 0..3", tone: "result" },
              { id: "rk", label: "reset_index()", sub: "+ column \"index\"", tone: "warning" },
            ],
            edges: [
              { from: "s", to: "si", label: "original order" },
              { from: "s", to: "ri", label: "keep order" },
              { from: "s", to: "rk", style: "dashed" },
            ],
            caption: "Labels 3, 0, 2, 1 and the `sort_index` result are Example 2's printed output.",
          },
        },
      ],
    },
    {
      id: "derived",
      heading: "Derived columns and assign",
      kicker: "3",
      covers: ["Derived columns", "assign: new columns without changing the original"],
      blocks: [
        { type: "callout", tone: "definition", title: "Derived column", md: "A new column calculated from existing ones: `df[\"total\"] = df[\"qty\"] * df[\"price\"]`. Vectorised on whole columns (Day 65), no loop. An existing name is **overwritten**. Also a constant (`df[\"currency\"] = \"EUR\"`) or a comparison (`df[\"big\"] = df[\"qty\"] > 5`, booleans). Added at the **end** of the table." },
        {
          type: "compare",
          left: { title: "df[\"total\"] = ...", tone: "warning", blocks: [{ type: "bullets", style: "arrow", items: ["changes `df` **in place**", "running a cell twice or passing the table to a function can modify the original", "keep it: work on `df.copy()`"] }] },
          right: { title: "df.assign(total=...)", tone: "result", blocks: [{ type: "bullets", style: "arrow", items: ["returns a **new** table; `df` as it was", "new names are keyword arguments; several per call", "a later column can use an earlier one: `lambda t: t[\"total\"] * 1.2`, `t` = the table so far", "fits a chain: `df.assign(...).sort_values(...)`"] }] },
          verdict: "Many analysts prefer `assign`: the chain reads top to bottom as a recipe and no step touches the source table.",
        },
        {
          type: "transform",
          inputs: [{ type: "dataframe", name: "df", columns: ["item", "qty", "price"], rows: [["pen", 3, 9.5], ["ink", 1, 20.0], ["cap", 4, 3.25]] }],
          op: "df.assign(total=..., big=lambda t: t[\"total\"] > 25)",
          opLang: "python",
          output: { type: "dataframe", name: "new", columns: ["item", "qty", "price", "total", "big"], rows: [["pen", 3, 9.5, 28.5, true], ["ink", 1, 20.0, 20.0, false], ["cap", 4, 3.25, 13.0, false]], highlight: { cols: [3, 4], tone: "result" } },
          caption: "Example 3: `big` uses `total`, made earlier in the same call; `df.columns` is still `['item', 'qty', 'price']`.",
        },
      ],
    },
    {
      id: "rename-drop",
      heading: "rename and drop",
      kicker: "4",
      covers: ["rename and drop"],
      blocks: [
        { type: "table", columns: ["Call", "Returns a new table..."], rows: [
          ["`df.rename(columns={\"qty\": \"quantity\"})`", "with the listed columns renamed; others unchanged"],
          ["`df.rename(index={0: \"first\"})`", "with row labels renamed"],
          ["`df.drop(columns=[\"colour\"])`", "without those columns"],
          ["`df.drop(index=[1, 3])`", "without the rows with those **labels** (Day 71: label 1 may not be the second row)"],
          ["`errors=\"ignore\"`", "no `KeyError` for a name that does not exist"],
        ] },
        { type: "callout", tone: "tip", title: "Lower-case every label", md: "`df.columns = [c.lower() for c in df.columns]`: an assignment to the `columns` attribute (Day 68), which changes the table in place." },
      ],
    },
    {
      id: "in-place",
      heading: "Which operations modify in place",
      kicker: "5",
      covers: ["Which operations modify in place", "A short trace"],
      blocks: [
        { type: "comparison", title: "New table or in place?", columns: [{ title: "Returns a new table" }, { title: "Changes `df` in place" }], rows: [
          { label: "operations", cells: ["`sort_values`, `rename`, `drop`, `assign`, `reset_index`, `sort_index`", "`df[\"total\"] = ...`, `df.columns = [...]`"] },
          { label: "to keep the result", cells: ["**store it**: `df = df.sort_values(\"price\")` or `ordered = ...`", "nothing to store"] },
        ], note: "`df.sort_values(\"price\")` alone on a line: nothing visible happens, exactly like `name.upper()` on Day 4. `inplace=True` exists but saves no memory in practice and breaks chaining; these lessons always store the returned table." },
        {
          type: "trace",
          code: "s = df.sort_values(\"price\")\nt = s.assign(total=s[\"qty\"] * s[\"price\"])\nu = t.drop(columns=[\"colour\"])",
          steps: [
            { line: 1, vars: { "s labels": "1, 0, 2", "s.iloc[0] price": "4.0", "df labels": "0, 1, 2" }, note: "prices `[9.5, 4.0, 12.25]`" },
            { line: 2, vars: { "t columns": "+ total (4th)", "df": "unchanged" } },
            { line: 3, vars: { "u": "without colour", "df": "still unchanged" } },
          ],
          caption: "The lesson's short trace (values as stated in the lesson): three steps, three new tables, the original exactly as it was.",
        },
      ],
    },
    {
      id: "misconception-why",
      heading: "Misconception and why it matters",
      kicker: "6",
      covers: ["The common misconception", "Why it matters in data work"],
      blocks: [
        {
          type: "compare",
          left: { title: "sorted_df.loc[0]", tone: "warning", blocks: [{ type: "prose", md: "The row **labelled** 0, wherever it moved. Example 2: item `a` (7.0)." }] },
          right: { title: "sorted_df.iloc[0]", tone: "result", blocks: [{ type: "prose", md: "The **first row** of the sorted table: the smallest (or largest) value. Example 2: item `d` (4.0)." }] },
          verdict: "The Day 71 distinction again: \"I sorted the data and took row 0, but got the wrong row\". And the stored table itself is unchanged.",
        },
        { type: "callout", tone: "result", title: "Why it matters", md: "Rankings, top-n lists and reports start with sorting. Derived columns turn raw measures into totals, margins, flags, per-unit costs. Renaming and dropping give the shape the next step expects. `assign` and returned copies keep an analysis **repeatable**: run it again from the top, get the same result." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "7",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: "df.sort_values(\"price\", ascending=False, na_position=\"last\", kind=\"stable\")\ndf.sort_values([\"city\", \"price\"], ascending=[True, False])\ndf.sort_index()\ndf.reset_index(drop=True)\ndf[\"total\"] = df[\"qty\"] * df[\"price\"]\ndf.assign(total=df[\"qty\"] * df[\"price\"], tax=lambda t: t[\"total\"] * 0.2)\ndf.rename(columns={\"old\": \"new\"})\ndf.drop(columns=[\"colour\"])\ndf.drop(index=[1, 3])", caption: "Sort, derive, rename, drop", annotations: [
          { line: 5, note: "the only in-place line" },
          { line: 6, note: "`tax` uses `total` through a function" },
          { line: 9, note: "row **labels**" },
        ] },
        { type: "table", columns: ["Expression", "Returns"], rows: [
          ["`df.sort_values(by, ascending=True)`", "New table ordered by one or more columns."],
          ["`na_position=\"first\"`, `kind=\"stable\"`", "Put missing values first; keep tied rows in original order."],
          ["`df.sort_index()`", "New table ordered by row labels."],
          ["`df.reset_index(drop=True)`", "New table with index 0, 1, 2, ..."],
          ["`df[\"new\"] = expr`", "Adds or replaces a column **in place**."],
          ["`df.assign(new=expr)`", "New table with the column; original unchanged."],
          ["`df.rename(columns={...})`", "New table with renamed columns."],
          ["`df.drop(columns=[...])`, `df.drop(index=[...])`", "New table without those columns or row labels."],
          ["`df.nlargest(n, \"col\")`", "The n rows with the largest values."],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: sorting, labels after sorting",
      kicker: "8",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Sorting by one and several columns", "Example 2: Missing values, labels and positions after sorting"],
      blocks: [
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

df = pd.DataFrame({"city": ["Rome", "Oslo", "Rome", "Oslo", "Lima"],
                   "item": ["a", "b", "c", "d", "e"], "price": [4.0, 9.5, 12.25, 7.0, 3.5]})
print(df.sort_values("price"))
print(df.sort_values("price", ascending=False)["item"].tolist())
by_two = df.sort_values(["city", "price"], ascending=[True, False])
print(by_two)
print(by_two.reset_index(drop=True))
print(df["item"].tolist())`, caption: "Example 1", annotations: [
          { line: 8, note: "labels travel with the rows" },
          { line: 10, note: "city A to Z, then highest price first" },
          { line: 12, note: "renumbered 0 to 4" },
          { line: 13, note: "the original is unchanged" },
        ] },
        { type: "code", lang: "text", code: "   city item  price\n4  Lima    e   3.50\n0  Rome    a   4.00\n3  Oslo    d   7.00\n1  Oslo    b   9.50\n2  Rome    c  12.25\n['c', 'b', 'd', 'a', 'e']\n   city item  price\n4  Lima    e   3.50\n1  Oslo    b   9.50\n3  Oslo    d   7.00\n2  Rome    c  12.25\n0  Rome    a   4.00\n   city item  price\n0  Lima    e   3.50\n1  Oslo    b   9.50\n2  Oslo    d   7.00\n3  Rome    c  12.25\n4  Rome    a   4.00\n['a', 'b', 'c', 'd', 'e']", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import pandas as pd

df = pd.DataFrame({"item": ["a", "b", "c", "d"], "price": [7.0, None, 12.25, 4.0]})
s = df.sort_values("price")
print(s["item"].tolist())
print(df.sort_values("price", na_position="first")["item"].tolist())
print(df.sort_values("price", ascending=False)["item"].tolist())
print(s.loc[0, "item"], s.iloc[0]["item"])
print(s.index.tolist(), s.sort_index().index.tolist())
print(df.nlargest(2, "price")["item"].tolist())`, caption: "Example 2", annotations: [
          { line: 5, note: "`b` (missing) last" },
          { line: 7, note: "descending: missing still last" },
          { line: 8, note: "label 0 is `a`; first row is `d`" },
          { line: 10, note: "top two by price" },
        ] },
        { type: "code", lang: "text", code: "['d', 'a', 'c', 'b']\n['b', 'd', 'a', 'c']\n['c', 'a', 'd', 'b']\na d\n[3, 0, 2, 1] [0, 1, 2, 3]\n['c', 'a']", caption: "Output shown in the lesson (re-run: identical)." },
      ],
    },
    {
      id: "examples-3-5",
      heading: "Examples 3 to 5: assign, rename and drop, a chain",
      kicker: "9",
      layout: "two-col",
      covers: ["Example 3: Derived columns and assign", "Example 4: rename and drop", "Example 5: A chain, top three by revenue"],
      blocks: [
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

df = pd.DataFrame({"item": ["pen", "ink", "cap"], "qty": [3, 1, 4], "price": [9.5, 20.0, 3.25]})
new = df.assign(total=df["qty"] * df["price"], big=lambda t: t["total"] > 25)
print(new)
print(df.columns.tolist())
df["currency"] = "EUR"
df["many"] = df["qty"] > 2
print(df)`, caption: "Example 3", annotations: [
          { line: 7, note: "new table; `big` uses `total`" },
          { line: 9, note: "`df` unchanged by `assign`" },
          { line: 10, note: "in place: a constant column" },
          { line: 11, note: "in place: a boolean column" },
        ] },
        { type: "code", lang: "text", code: "  item  qty  price  total    big\n0  pen    3   9.50   28.5   True\n1  ink    1  20.00   20.0  False\n2  cap    4   3.25   13.0  False\n['item', 'qty', 'price']\n  item  qty  price currency   many\n0  pen    3   9.50      EUR   True\n1  ink    1  20.00      EUR  False\n2  cap    4   3.25      EUR   True", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

df = pd.DataFrame({"item": ["pen", "ink", "cap"], "qty": [3, 1, 4], "price": [9.5, 20.0, 3.25], "note": ["x", "y", "z"]})
slim = df.drop(columns=["note"]).rename(columns={"qty": "quantity", "price": "unit_price"})
print(slim)
print(df.drop(index=[1]))
print(df.columns.tolist())
try:
    df.drop(columns=["nothing"])
except KeyError as e:
    print("KeyError:", str(e)[:30])
print(df.drop(columns=["nothing"], errors="ignore").shape)`, caption: "Example 4", annotations: [
          { line: 7, note: "drop, then rename, in one chain" },
          { line: 9, note: "row with **label** 1 removed" },
          { line: 10, note: "the original keeps every column" },
          { line: 15, note: "no error with `errors=\"ignore\"`" },
        ] },
        { type: "code", lang: "text", code: "  item  quantity  unit_price\n0  pen         3        9.50\n1  ink         1       20.00\n2  cap         4        3.25\n  item  qty  price note\n0  pen    3   9.50    x\n2  cap    4   3.25    z\n['item', 'qty', 'price', 'note']\nKeyError: \"['nothing'] not found in axis\n(3, 4)", caption: "Output shown in the lesson (re-run: identical); the message is cut at 30 characters by the code." },
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

orders = pd.DataFrame({"city": ["Oslo", "Rome", "Oslo", "Lima", "Rome", "Oslo"],
                       "qty": [3, 8, 6, 2, 9, 4], "price": [9.5, 4.0, 12.25, 7.0, 3.5, 8.0]})
top = (orders.assign(revenue=orders["qty"] * orders["price"])
       .sort_values("revenue", ascending=False, kind="stable")
       .head(3)
       .reset_index(drop=True)
       .rename(columns={"revenue": "rev"}))
print(top)
print(orders.shape, top.shape)`, caption: "Example 5: one expression, top three by revenue", annotations: [
          { line: 9, note: "stable: the two 32.0 rows keep their order" },
          { line: 11, note: "fresh index 0, 1, 2" },
          { line: 14, note: "source still (6, 3)" },
        ] },
        { type: "code", lang: "text", code: "   city  qty  price   rev\n0  Oslo    6  12.25  73.5\n1  Rome    8   4.00  32.0\n2  Oslo    4   8.00  32.0\n(6, 3) (3, 4)", caption: "Output shown in the lesson (re-run: identical)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Example 5 as a recipe: each step returns a new table",
            desc: "orders, 6 rows and 3 columns, gets a revenue column with assign, is sorted by revenue descending with a stable sort, the first three rows are kept with head(3), the index is renumbered with reset_index(drop=True), and revenue is renamed rev. The result has shape (3, 4); orders is still (6, 3).",
            provenance: "real",
            direction: "down",
            nodes: [
              { id: "o", label: "orders", sub: "(6, 3)", shape: "db" },
              { id: "a", label: "assign(revenue=...)", sub: "qty * price" },
              { id: "s", label: "sort_values(...)", sub: "desc, kind=\"stable\"" },
              { id: "h", label: "head(3)", sub: "top three" },
              { id: "r", label: "reset_index(drop=True)", sub: "index 0, 1, 2" },
              { id: "n", label: "rename(...)", sub: "revenue → rev" },
              { id: "t", label: "top", sub: "(3, 4)", tone: "result", shape: "db" },
            ],
            edges: [
              { from: "o", to: "a" },
              { from: "a", to: "s" },
              { from: "s", to: "h" },
              { from: "h", to: "r" },
              { from: "r", to: "n" },
              { from: "n", to: "t" },
            ],
          },
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "10",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "At work", columns: [{ title: "How" }, { title: "Example" }], rows: [
          { label: "Rankings and top-n", cells: ["sort by a measure, `head(n)`: best customers, slowest queries, largest orders", "5"] },
          { label: "Business figures", cells: ["revenue, margin, percentage share: one vectorised line each", "3"] },
          { label: "Clean output table", cells: ["`rename` and `drop` give the names and content the report or next system expects", "4"] },
          { label: "Repeatable pipelines", cells: ["`assign`, `sort_values`, `rename` chained: re-run on new data, source untouched", "5"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "11",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "`df.sort_values(\"price\")` not stored",
            "`loc[0]` after sorting, expecting the smallest",
            "`reset_index()` without `drop=True`",
            "`df.drop(\"note\")` for a column",
            "mixed-case text: uppercase sorts first",
            "`df.rename({\"a\": \"b\"})` without `columns=`",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`df = df.sort_values(\"price\")`",
            "`iloc[0]`",
            "`reset_index(drop=True)`",
            "`df.drop(columns=[\"note\"])`: the default axis is rows",
            "clean the case first",
            "`df.rename(columns={\"a\": \"b\"})`",
          ] }] },
        },
        {
          type: "example",
          example: {
            title: "Five of the mistakes, run",
            lang: "python",
            code: "import pandas as pd\n\ndf = pd.DataFrame({\"name\": [\"adam\", \"Zoe\", \"bea\"], \"price\": [7.0, 4.0, 9.5], \"note\": [\"x\", \"y\", \"z\"]})\ndf.sort_values(\"price\")\nprint(df[\"price\"].tolist())\nprint(df.sort_values(\"price\").reset_index().columns.tolist())\ntry:\n    df.drop(\"note\")\nexcept KeyError as e:\n    print(\"KeyError:\", e)\nprint(df.sort_values(\"name\")[\"name\"].tolist())\nprint(df.rename({\"price\": \"cost\"}).columns.tolist())",
            run: "cpython",
            output: { kind: "text", text: "[7.0, 4.0, 9.5]\n['index', 'name', 'price', 'note']\nKeyError: \"['note'] not found in axis\"\n['Zoe', 'adam', 'bea']\n['name', 'price', 'note']" },
            walkthrough: [
              { lines: [4, 5], md: "The sorted table was not stored: `df` is still unsorted." },
              { lines: [6, 6], md: "Without `drop=True` the old labels become an `index` column." },
              { lines: [7, 10], md: "`\"note\"` is looked up among the **row** labels." },
              { lines: [11, 11], md: "`Zoe` before `adam`: uppercase first." },
              { lines: [12, 12], md: "Without `columns=`, `rename` targets row labels: no column changes." },
            ],
          },
        },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 74 preview",
      kicker: "12",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Build", md: "On a later day, without the lesson: six products with `name`, `qty`, `price`, `note`." },
          { title: "One chain", md: "Add `value` (`qty * price`), drop `note`, sort by `value` largest first, keep the top three with a fresh index, rename `value` to `total`." },
          { title: "Confirm", md: "Print the result; the original still has four columns and six rows." },
          { title: "Check", md: "Work out the three largest values by hand and compare the order." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 74 (missing values)", md: "`isna`, `dropna`, `fillna`, interpolation, choosing a strategy. Make a small DataFrame with one `None` in a numeric column and print `df[\"x\"].sum()` and `df[\"x\"].mean()`: pandas skips the missing value in these summaries." },
      ],
    },
  ],
  takeaways: [
    "`sort_values` returns a new table; labels travel with the rows; missing values go last unless `na_position=\"first\"`.",
    "Several columns: `df.sort_values([\"a\", \"b\"], ascending=[True, False])`; `kind=\"stable\"` or a second column fixes tied rows.",
    "`reset_index(drop=True)` gives a tidy index; `sort_index()` orders by labels.",
    "`df[\"x\"] = ...` modifies in place; `df.assign(x=...)` returns a new table.",
    "`rename(columns={...})`, `drop(columns=[...])`, `drop(index=[...])` return new tables: store the result.",
    "After sorting, `iloc[0]` is the first row; `loc[0]` is the row labelled 0.",
  ],
  omitted: [
    { heading: "Revision notes", reason: "Its four lines are merged into the takeaways card (the sheet's quick-revision card)." },
  ],
});
