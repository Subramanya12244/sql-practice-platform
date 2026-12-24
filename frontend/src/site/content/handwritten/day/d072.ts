import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d072.md (Daily day 72). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d072",
  sourceHash: "0ab859deec1d",
  title: "Day 72: Boolean filtering and query: masks, &, |, ~, isin, between",
  summary: "Filtering is the WHERE clause of pandas: a comparison on a column gives a boolean mask, df[mask] keeps the matching rows, masks combine with &, | and ~ (each condition in parentheses), isin and between replace long chains, query writes the filter as a string, and the same mask counts, selects and fixes rows; missing values never satisfy a comparison.",
  author: "TC09",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX2", notes: ["lead: fixed between(4, 8) caption bounds and noted the dropped price column in the transform per HTC09 [minor].", "HX2 re-check: between caption bounds now (>= 4) & (<= 8), matching between(4, 8), and the where-clause caption has the price-column sentence; both equal HTC09's right text. Only those two lines changed. Gate day:d072 passed; static/PDF dl-fix-3 clean. DOM dl-fix-3 JSON not available at re-check time (content-only fix).", 
    "Content: changes-requested [minor] x2 (HTC09, 2026-12-23). sourceHash matches (gate 64/64 for the batch); read side by side with daily/days/d072.md in full; all 13 source fences verbatim (script); 6 printed python blocks re-run with ./.venv-daily/bin/python -I (pandas 2.3.3, NumPy 2.5.5): all match the printed output; 1 added cpython example re-run (matches); every annotation and walkthrough line read against its code (none on a blank line); diagram edges, labels, tones and transform/frame headers checked against the code. Parenthesis mistake re-run: TypeError; `query(\"qty > limit\")` UndefinedVariableError; Example 6 annotations (value, share 5 of 7, id 7 in the query) match the output.",
    "isin-between / timeline diagram \"between(4, 8) keeps both ends...\", caption (d072.ts:124) | \"Shorter than `(df[\"price\"] >= 5) & (df[\"price\"] <= 10)`.\" (bounds 5 and 10 beside between(4, 8)) | \"Shorter than `(df[\"price\"] >= 4) & (df[\"price\"] <= 8)`.\" [minor]",
    "where-clause / transform df[df[\"qty\"] > 5] (d072.ts:42-47) | both frames leave out Example 1's `price` column without saying so, while `df[mask]` returns every column (printed output: city, qty, price) | append to the caption, after \"it is a separate Series.)\": \" The `price` column is left out of both frames; `df[mask]` keeps every column.\" [minor]",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (6 drawn); PDF JSON 14 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; diagram specs read (edge direction, node count 7 or fewer, labels); no unbreakable compare side-title token over 20 characters (29 fit in earlier DOM scans). Limitation: the DOM JSON qa/tn/daily-common-09-visual-{desktop,mobile}.json did not exist at review time, so overflow, contrast, heading order and console errors are not checked here; no screenshots, so pixel-level rendering is not checked.",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Build a boolean mask from a condition on a column and use it to keep only the matching rows.",
          "Combine conditions with `&`, `|` and `~`, with parentheses around each condition.",
          "Test for membership with `isin()` and for ranges with `between()`.",
          "Write the same filter with `df.query(\"...\")` and explain when `query` is clearer.",
          "Count and sum the matching rows with `mask.sum()` and select columns in the same step with `loc`.",
        ] },
      ],
    },
    {
      id: "where-clause",
      heading: "Filtering is the WHERE clause of pandas",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Filtering is the WHERE clause of pandas"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "dataframe", name: "df", columns: ["city", "qty", "mask: qty > 5"], index: [0, 1, 2, 3, 4, 5], rows: [["Oslo", 3, false], ["Rome", 8, true], ["Oslo", 6, true], ["Lima", 2, false], ["Rome", 9, true], ["Oslo", 4, false]], highlight: { rows: [1, 2, 4], tone: "result" } }],
          op: "df[df[\"qty\"] > 5]",
          opLang: "python",
          output: { type: "dataframe", name: "3 rows, labels kept", columns: ["city", "qty"], index: [1, 2, 4], rows: [["Rome", 8], ["Oslo", 6], ["Rome", 9]] },
          caption: "Example 1: the comparison gives one `True`/`False` per row with the table's index; indexing with it keeps the `True` rows. Row 4 is **still labelled 4**. (The mask column is drawn beside the table for reading; it is a separate Series.) The `price` column is left out of both frames; `df[mask]` keeps every column.",
        },
        { type: "steps", items: [
          { title: "Build the mask", md: "`mask = df[\"qty\"] > 5`: print it to see which rows are selected." },
          { title: "Apply it", md: "`df[mask]`: \"the rows of `df` where `qty` is greater than 5\". Same idea as Day 64's NumPy masks." },
        ] },
        { type: "callout", tone: "warning", title: "`==` tests, `=` assigns", md: "Operators: `==`, `!=`, `<`, `<=`, `>`, `>=`. `df[\"city\"] = \"Oslo\"` **overwrites** the column instead of testing it." },
      ],
    },
    {
      id: "combining",
      heading: "Combining conditions",
      kicker: "3",
      covers: ["Combining conditions"],
      blocks: [
        { type: "comparison", title: "Combine masks", columns: [{ title: "Means" }, { title: "Example 2" }], rows: [
          { label: "`m1 & m2`", cells: ["and: both", "Oslo **and** qty > 3: rows 2, 5"] },
          { label: "`m1 | m2`", cells: ["or: either", "qty < 3 **or** price > 10: qty 6, 2"] },
          { label: "`~m`", cells: ["not: flips the mask, \"everything except\"", "not Oslo: Rome, Lima, Rome"] },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Why each condition needs its own parentheses",
            desc: "Python applies & and | before comparison operators. Without parentheses, df[\"a\"] > 1 & df[\"b\"] < 5 is read as df[\"a\"] > (1 & df[\"b\"]) < 5, which fails with a TypeError or ValueError that does not mention parentheses. With (df[\"a\"] > 1) & (df[\"b\"] < 5) each comparison makes a mask first, then & combines the masks.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "no", label: "a > 1 & b < 5", sub: "no parentheses", tone: "warning" },
              { id: "bad", label: "a > (1 & b) < 5", sub: "& binds first", tone: "warning" },
              { id: "err", label: "TypeError", sub: "or ValueError", tone: "warning", shape: "note" },
              { id: "yes", label: "(a > 1) & (b < 5)", sub: "masks first", tone: "result" },
              { id: "ok", label: "one combined mask", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "no", to: "bad", label: "Python reads" },
              { from: "bad", to: "err" },
              { from: "yes", to: "ok" },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "`and`, `or`, `not` do not work on Series", md: "A Series of many booleans has no single truth value: `ValueError: The truth value of a Series is ambiguous`. Use `&`, `|`, `~`, exactly as for NumPy." },
      ],
    },
    {
      id: "isin-between",
      heading: "isin and between",
      kicker: "4",
      covers: ["isin and between"],
      blocks: [
        {
          type: "compare",
          left: { title: "Long and error-prone", tone: "warning", blocks: [{ type: "code", lang: "python", code: "(df[\"city\"] == \"Oslo\") | (df[\"city\"] == \"Rome\") | (df[\"city\"] == \"Lima\")" }] },
          right: { title: "isin: SQL's IN", tone: "result", blocks: [{ type: "code", lang: "python", code: "df[\"city\"].isin([\"Oslo\", \"Rome\", \"Lima\"])" }, { type: "prose", md: "`~` in front: `NOT IN`." }] },
        },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "between(4, 8) keeps both ends; inclusive=\"neither\" drops them",
            desc: "The prices of Example 3 sorted are 3.5, 4.0, 7.0, 8.0, 9.5 and 12.25. between(4, 8) keeps 4.0, 7.0 and 8.0 because both ends are included, like SQL BETWEEN. With inclusive=\"neither\" only 7.0 is kept. Values from Example 3's printed output.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "p35", label: "3.5", sub: "out" },
              { id: "p4", label: "4.0", sub: "end: kept", tone: "result" },
              { id: "p7", label: "7.0", sub: "kept by both", tone: "result" },
              { id: "p8", label: "8.0", sub: "end: kept", tone: "result" },
              { id: "p95", label: "9.5", sub: "out" },
            ],
            edges: [
              { from: "p35", to: "p4" },
              { from: "p4", to: "p7" },
              { from: "p7", to: "p8" },
              { from: "p8", to: "p95" },
            ],
            caption: "`between(4, 8)` → `[4.0, 7.0, 8.0]`; `inclusive=\"neither\"` → `[7.0]`. Also `\"left\"` or `\"right\"`. Shorter than `(df[\"price\"] >= 4) & (df[\"price\"] <= 8)`.",
          },
        },
      ],
    },
    {
      id: "query",
      heading: "The query method",
      kicker: "5",
      covers: ["The query method"],
      blocks: [
        {
          type: "compare",
          left: { title: "Mask", tone: "graphite", blocks: [{ type: "code", lang: "python", code: "df[(df[\"city\"] == \"Oslo\") & (df[\"qty\"] > 3)]" }] },
          right: { title: "query", tone: "result", blocks: [{ type: "code", lang: "python", code: "df.query(\"city == 'Oslo' and qty > 3\")" }] },
          verdict: "Example 4: `a.equals(b)` is `True`. `query` is often easier to read with several conditions.",
        },
        { type: "comparison", title: "Inside the query string", columns: [{ title: "Rule" }], rows: [
          { label: "column names", cells: ["used directly"] },
          { label: "`and`, `or`, `not`", cells: ["allowed: `query` translates the expression for you"] },
          { label: "`in`", cells: ["`city in ['Oslo', 'Rome']`"] },
          { label: "Python variable", cells: ["at sign: `df.query(\"qty > @limit\")`"] },
          { label: "name with spaces", cells: ["backticks: `` `unit price` > 3 ``"] },
          { label: "mistyped name", cells: ["`UndefinedVariableError`: not found among columns or variables"] },
        ], note: "Limit: `query` only filters rows; it returns a DataFrame of the matching rows." },
      ],
    },
    {
      id: "mask-more",
      heading: "Using the mask for more than filtering",
      kicker: "6",
      covers: ["Using the mask for more than filtering", "Missing values and masks"],
      blocks: [
        { type: "table", columns: ["Use", "Does"], rows: [
          ["`mask.sum()`", "counts matching rows: `True` counts as 1"],
          ["`mask.mean()`", "the share of rows that match"],
          ["`df.loc[mask, \"price\"]`", "matching rows, one column, in one step (a Series)"],
          ["`df.loc[mask, \"city\"] = \"Big\"`", "changes only the matching rows; work on a copy (like `a[a > 45] = 45`, Day 64)"],
        ] },
        {
          type: "dataframe",
          name: "Example 5: price with one missing value",
          columns: ["item", "price", "price > 6", "~(price > 6)"],
          index: [0, 1, 2, 3, 4],
          rows: [["a", 5.0, false, true], ["b", -1.0, false, true], ["c", 12.0, true, false], ["d", "NaN", false, true], ["e", 7.5, true, false]],
          highlight: { rows: [3], tone: "warning" },
          caption: "A comparison with `NaN` is always `False`, so `~(price > 6)` picks the missing row too: counts 2 and 3 (Example 5's printed output). The opposite of \"greater than 6\" is not \"6 or less\" when values are missing. Missing values: Day 74.",
        },
      ],
    },
    {
      id: "misconception-why",
      heading: "Misconception and why it matters",
      kicker: "7",
      covers: ["The common misconception", "Why it matters in data work"],
      blocks: [
        {
          type: "compare",
          left: { title: "Two dominant mistakes", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["`and` / `or` instead of `&` / `|`: \"truth value is ambiguous\"", "no parentheses: `TypeError` or `ValueError` that never mentions parentheses"] }] },
          right: { title: "The rule", tone: "result", blocks: [{ type: "prose", md: "**Every condition in its own parentheses**, joined with `&`, `|`, `~`." }] },
        },
        { type: "callout", tone: "result", title: "Why it matters", md: "Filtering is the most frequent operation in analysis: reports, quality checks, samples. The mask also **counts** problems (how many rows are negative?) and **fixes** them (set those rows to missing), and the idea returns in grouping, replacing and cleaning. Check `len` or `shape` after every filter: zero rows or all rows usually means a typo or a text value with a stray space." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: "mask = df[\"qty\"] > 5\ndf[mask]\ndf[(df[\"qty\"] > 5) & (df[\"city\"] == \"Oslo\")]\ndf[df[\"city\"].isin([\"Oslo\", \"Rome\"])]\ndf[df[\"price\"].between(5, 10)]\ndf.query(\"qty > 5 and city == 'Oslo'\")\ndf.loc[mask, [\"city\", \"qty\"]]", caption: "Mask and filter", annotations: [
          { line: 1, note: "a boolean Series" },
          { line: 3, note: "parentheses around each condition" },
          { line: 6, note: "the same filter as line 3, as a string" },
          { line: 7, note: "matching rows, chosen columns" },
        ] },
        { type: "table", columns: ["Expression", "Returns"], rows: [
          ["`df[\"x\"] > 5`", "A boolean Series, one value per row."],
          ["`df[mask]`", "The rows where the mask is true, all columns."],
          ["`m1 & m2`, `m1 | m2`, `~m`", "Element-wise and, or, not of masks."],
          ["`s.isin(list)`", "True where the value is in the list."],
          ["`s.between(a, b)`", "True where `a <= value <= b` (both ends included)."],
          ["`df.query(\"expr\")`", "The rows that satisfy the expression string."],
          ["`df.query(\"x > @limit\")`", "A query using a Python variable."],
          ["`mask.sum()`, `mask.mean()`", "Number and share of matching rows."],
          ["`df.loc[mask, cols]`", "Matching rows and chosen columns."],
        ] },
      ],
    },
    {
      id: "examples-1-3",
      heading: "Examples 1 to 3: masks, combining, isin and between",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: A mask and the filtered table", "Example 2: Combining conditions", "Example 3: isin and between"],
      blocks: [
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

df = pd.DataFrame({"city": ["Oslo", "Rome", "Oslo", "Lima", "Rome", "Oslo"],
                   "qty": [3, 8, 6, 2, 9, 4], "price": [9.5, 4.0, 12.25, 7.0, 3.5, 8.0]})
mask = df["qty"] > 5
print(mask.tolist())
print(df[mask])
print(mask.sum(), round(mask.mean(), 2))
print(df[df["city"] == "Oslo"]["qty"].tolist())
print(len(df[df["price"] > 100]))`, caption: "Example 1", annotations: [
          { line: 8, note: "one boolean per row" },
          { line: 10, note: "matching rows, original labels" },
          { line: 11, note: "count and share" },
          { line: 13, note: "no match: zero rows, no error" },
        ] },
        { type: "code", lang: "text", code: "[False, True, True, False, True, False]\n   city  qty  price\n1  Rome    8   4.00\n2  Oslo    6  12.25\n4  Rome    9   3.50\n3 0.5\n[3, 6, 4]\n0", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

df = pd.DataFrame({"city": ["Oslo", "Rome", "Oslo", "Lima", "Rome", "Oslo"],
                   "qty": [3, 8, 6, 2, 9, 4], "price": [9.5, 4.0, 12.25, 7.0, 3.5, 8.0]})
print(df[(df["city"] == "Oslo") & (df["qty"] > 3)])
print(df[(df["qty"] < 3) | (df["price"] > 10)]["qty"].tolist())
print(df[~(df["city"] == "Oslo")]["city"].tolist())
try:
    df[(df["qty"] > 3) and (df["price"] > 5)]
except ValueError as e:
    print("ValueError:", str(e)[:36])`, caption: "Example 2", annotations: [
          { line: 8, note: "both" },
          { line: 9, note: "either" },
          { line: 10, note: "everything except Oslo" },
          { line: 12, note: "the Python word `and` fails" },
        ] },
        { type: "code", lang: "text", code: "   city  qty  price\n2  Oslo    6  12.25\n5  Oslo    4   8.00\n[6, 2]\n['Rome', 'Lima', 'Rome']\nValueError: The truth value of a Series is ambig", caption: "Output shown in the lesson (re-run: identical); the message is cut at 36 characters by the code." },
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

df = pd.DataFrame({"city": ["Oslo", "Rome", "Oslo", "Lima", "Rome", "Oslo"],
                   "qty": [3, 8, 6, 2, 9, 4], "price": [9.5, 4.0, 12.25, 7.0, 3.5, 8.0]})
print(df[df["city"].isin(["Rome", "Lima"])])
print(df[~df["city"].isin(["Rome", "Lima"])]["city"].tolist())
print(df[df["price"].between(4, 8)]["price"].tolist())
print(df[df["price"].between(4, 8, inclusive="neither")]["price"].tolist())
print(df["city"].isin(["Oslo"]).sum())`, caption: "Example 3", annotations: [
          { line: 9, note: "NOT IN" },
          { line: 10, note: "4.0 and 8.0 kept: ends included" },
          { line: 11, note: "ends excluded" },
        ] },
        { type: "code", lang: "text", code: "   city  qty  price\n1  Rome    8    4.0\n3  Lima    2    7.0\n4  Rome    9    3.5\n['Oslo', 'Oslo', 'Oslo']\n[4.0, 7.0, 8.0]\n[7.0]\n3", caption: "Output shown in the lesson (re-run: identical)." },
      ],
    },
    {
      id: "examples-4-6",
      heading: "Examples 4 to 6: query, fixing with a mask, a report",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 4: The same filters with query", "Example 5: Counting and fixing with a mask, and missing values", "Example 6: A realistic report"],
      blocks: [
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

df = pd.DataFrame({"city": ["Oslo", "Rome", "Oslo", "Lima", "Rome", "Oslo"],
                   "qty": [3, 8, 6, 2, 9, 4], "price": [9.5, 4.0, 12.25, 7.0, 3.5, 8.0]})
a = df.query("city == 'Oslo' and qty > 3")
b = df[(df["city"] == "Oslo") & (df["qty"] > 3)]
print(a)
print(a.equals(b))
limit = 7
print(df.query("qty > @limit")["qty"].tolist())
print(df.query("city in ['Rome', 'Lima'] or price > 12")["city"].tolist())
print(df.query("price >= 4 and price <= 8")["price"].tolist())`, caption: "Example 4", annotations: [
          { line: 11, note: "same table as the mask version" },
          { line: 13, note: "`@` refers to a Python variable" },
          { line: 14, note: "`in` and `or` inside the string" },
        ] },
        { type: "code", lang: "text", code: "   city  qty  price\n2  Oslo    6  12.25\n5  Oslo    4   8.00\nTrue\n[8, 9]\n['Rome', 'Oslo', 'Lima', 'Rome']\n[4.0, 7.0, 8.0]", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

df = pd.DataFrame({"item": ["a", "b", "c", "d", "e"], "price": [5.0, -1.0, 12.0, None, 7.5]})
bad = df["price"] < 0
print(bad.sum(), df.loc[bad, "item"].tolist())
fixed = df.copy()
fixed.loc[bad, "price"] = 0.0
print(fixed["price"].tolist())
print(df["price"].tolist())
print((df["price"] > 6).sum(), (~(df["price"] > 6)).sum())
print(df.loc[df["price"] > 6, ["item", "price"]].to_dict("list"))`, caption: "Example 5", annotations: [
          { line: 8, note: "count the problem, name the rows" },
          { line: 10, note: "fix only the matching cells, on a copy" },
          { line: 13, note: "2 + 3 = 5: `~` also took the missing row" },
          { line: 14, note: "mask rows and chosen columns in one step" },
        ] },
        { type: "code", lang: "text", code: "1 ['b']\n[5.0, 0.0, 12.0, nan, 7.5]\n[5.0, -1.0, 12.0, nan, 7.5]\n2 3\n{'item': ['c', 'e'], 'price': [12.0, 7.5]}", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import io
import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

text = """id,city,qty,price
1,Oslo,3,9.5
2,Rome,8,4.0
3,Oslo,6,12.25
4,Lima,2,7.0
5,Rome,9,3.5
6,Oslo,4,8.0
7,Lima,5,6.5
"""
orders = pd.read_csv(io.StringIO(text))
value = orders["qty"] * orders["price"]
big = orders[orders["city"].isin(["Oslo", "Rome"]) & (value > 20)]
print(big)
print(round(value[big.index].sum(), 2), round(len(big) / len(orders), 3))
print(orders.query("qty * price > 20")["id"].tolist())`, caption: "Example 6: orders from Oslo or Rome with value over 20", annotations: [
          { line: 17, note: "value = qty × price, no loop" },
          { line: 18, note: "`isin` and a comparison combined with `&`" },
          { line: 20, note: "total value 197.5; share 5 of 7" },
          { line: 21, note: "query allows arithmetic; no city rule here, so id 7 (Lima) is in" },
        ] },
        { type: "code", lang: "text", code: "   id  city  qty  price\n0   1  Oslo    3   9.50\n1   2  Rome    8   4.00\n2   3  Oslo    6  12.25\n4   5  Rome    9   3.50\n5   6  Oslo    4   8.00\n197.5 0.714\n[1, 2, 3, 5, 6, 7]", caption: "Output shown in the lesson (re-run: identical)." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "11",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Masks at work", columns: [{ title: "How" }, { title: "Example" }], rows: [
          { label: "Subsets for a report", cells: ["regions over a threshold: `isin` plus a comparison with `&`", "6"] },
          { label: "Counting problems", cells: ["`mask.sum()` counts bad values; `mask.mean()` shows how widespread", "5"] },
          { label: "Fixing selected rows", cells: ["`df.loc[mask, \"col\"] = value` on the rows that break a rule; keep a raw copy", "5"] },
          { label: "Readable business rules", cells: ["one `query` string analysts can read, review and paste into documentation", "4"] },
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
            "`and` / `or` between Series",
            "no parentheses around conditions",
            "`df[\"city\"] = \"Oslo\"` to test",
            "`~(x > 5)` read as `x <= 5` with missing values",
            "text with a stray space or other case: zero rows",
            "a name in `query` that is not a column and has no `@`",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`&` and `|`",
            "`(m1) & (m2)`",
            "`df[\"city\"] == \"Oslo\"`",
            "remember `NaN` fails every comparison",
            "check with `value_counts`",
            "`@limit`, or a real column name",
          ] }] },
        },
        {
          type: "example",
          example: {
            title: "Four of the mistakes, run",
            lang: "python",
            code: "import pandas as pd\n\ndf = pd.DataFrame({\"city\": [\"Oslo\", \"Rome \", \"Lima\"], \"qty\": [3, 8, 2], \"price\": [9.5, 4.0, 7.0]})\ntry:\n    df[df[\"qty\"] > 1 & df[\"price\"] < 5]\nexcept (TypeError, ValueError) as e:\n    print(type(e).__name__)\ntry:\n    df.query(\"qty > limit\")\nexcept Exception as e:\n    print(type(e).__name__)\nprint(len(df[df[\"city\"] == \"Rome\"]), df[\"city\"].value_counts().to_dict())\nwork = df.copy()\nwork[\"city\"] = \"Oslo\"\nprint(work[\"city\"].tolist())",
            run: "cpython",
            output: { kind: "text", text: "TypeError\nUndefinedVariableError\n0 {'Oslo': 1, 'Rome ': 1, 'Lima': 1}\n['Oslo', 'Oslo', 'Oslo']" },
            walkthrough: [
              { lines: [4, 7], md: "No parentheses: `1 & df[\"price\"]` runs first and fails." },
              { lines: [8, 11], md: "`limit` is neither a column nor marked with `@`." },
              { lines: [12, 12], md: "`\"Rome \"` has a trailing space: zero rows; `value_counts` shows why." },
              { lines: [13, 15], md: "A single `=` overwrites the whole column (on a copy here)." },
            ],
          },
        },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 73 preview",
      kicker: "13",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Build", md: "On a later day, without the lesson: eight orders with `city` (text), `qty` (number), `price` (decimal), one price missing." },
          { title: "Filter 1", md: "City is one of two cities and `qty` above 3, with masks." },
          { title: "Filter 2", md: "Prices between 5 and 10, with `between`." },
          { title: "Filter 3", md: "Filter 1 again with `query`." },
          { title: "Check", md: "Print each row count; confirm the two versions of filter 1 are equal; count by hand; the missing price is in neither price filter." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 73 (sorting, new columns, assign)", md: "`sort_values`, derived columns, `assign`, `rename`, `drop`. Compute `df[\"qty\"] * df[\"price\"]` in the REPL on a small DataFrame and think how you would store it as a new column." },
      ],
    },
  ],
  takeaways: [
    "A comparison on a column gives a boolean Series; `df[mask]` keeps the `True` rows with their original labels.",
    "Combine with `&`, `|`, `~`, each condition in parentheses: `df[(m1) & (m2)]`; `and`, `or`, `not` fail on Series.",
    "`s.isin([...])` is `IN`; `s.between(a, b)` is `BETWEEN` with both ends included.",
    "`df.query(\"a > 5 and b == 'x'\")` writes the same filter as a string, with `@var` for variables.",
    "`mask.sum()`, `mask.mean()` count and share; `df.loc[mask, \"col\"] = v` fixes matching cells.",
    "Missing values never satisfy a comparison.",
  ],
  omitted: [
    { heading: "Revision notes", reason: "Its three lines are merged into the takeaways card (the sheet's quick-revision card)." },
  ],
});
