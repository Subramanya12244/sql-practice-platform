import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d070.md (Daily day 70). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d070",
  sourceHash: "acbf2b0d62dc",
  title: "Day 70: Inspecting data: head, info, describe, value_counts and spotting problems",
  summary: "Inspect a new table before analysing it: shape, head and tail for size and look, info and dtypes for types and missing values, describe for ranges and plausibility, value_counts and nunique for labels and identifiers, then a checklist of typical problems and a reusable inspection routine.",
  author: "TC09",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC09", notes: [
    "Content: passed (HTC09, 2026-12-23). sourceHash matches (gate 64/64 for the batch); read side by side with daily/days/d070.md in full; all 11 source fences verbatim (script); 5 printed python blocks re-run with ./.venv-daily/bin/python -I (pandas 2.3.3, NumPy 2.5.5): all match the printed output; 1 added cpython example re-run (matches); every annotation and walkthrough line read against its code (none on a blank line); diagram edges, labels, tones and transform/frame headers checked against the code. Converter point checked: no blank line after `info(memory_usage=False)` (its last line has no newline, `print()` completes it); identical in the printed runs and the added example. value_counts output header `count` matches pandas 2.3.3.",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (4 drawn); PDF JSON 16 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; diagram specs read (edge direction, node count 7 or fewer, labels); no unbreakable compare side-title token over 20 characters (29 fit in earlier DOM scans). Limitation: the DOM JSON qa/tn/daily-common-09-visual-{desktop,mobile}.json did not exist at review time, so overflow, contrast, heading order and console errors are not checked here; no screenshots, so pixel-level rendering is not checked.",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Look at a new table with `head()`, `tail()`, `shape`, `columns` and `dtypes` before doing anything else.",
          "Read the output of `info()` and `describe()`, and explain each line.",
          "Count values with `value_counts()` and `nunique()`, and non-missing values with `count()`.",
          "Recognise numbers stored as text, sentinel values, impossible ranges, inconsistent labels, missing values and repeated identifiers.",
          "Write a short inspection routine that you can run on any new DataFrame.",
        ] },
      ],
    },
    {
      id: "inspect-first",
      heading: "Inspect before you analyse",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Inspect before you analyse"],
      blocks: [
        { type: "callout", tone: "definition", title: "Inspecting", md: "Looking at the data **systematically** before changing or summarising it. Computing averages straight away is how wrong reports are produced. The tools together take a minute to run." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Five questions, one tool each",
            desc: "How big is it? shape, head and tail. What are the columns and their types? info and dtypes. What do the values look like? head and describe. How are values distributed? describe and value_counts. What looks wrong? The problem checklist built from all of them.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "q1", label: "How big is it?", sub: "shape, head, tail" },
              { id: "q2", label: "Columns and types?", sub: "info, dtypes", tone: "definition" },
              { id: "q3", label: "What values look like?", sub: "head, describe" },
              { id: "q4", label: "How distributed?", sub: "describe, value_counts", tone: "definition" },
              { id: "q5", label: "What looks wrong?", sub: "the checklist", tone: "warning", shape: "diamond" },
            ],
            edges: [
              { from: "q1", to: "q2" },
              { from: "q2", to: "q3" },
              { from: "q3", to: "q4" },
              { from: "q4", to: "q5" },
            ],
          },
        },
      ],
    },
    {
      id: "shape-head-tail",
      heading: "Size and look: shape, head and tail",
      kicker: "3",
      covers: ["Size and look: shape, head and tail"],
      blocks: [
        { type: "bullets", style: "arrow", items: [
          "`df.shape` gives `(rows, columns)` (Day 68). A row count different from what the source claims is the first sign of a **bad read**.",
          "`df.head()` shows the first five rows, `df.tail()` the last five; pass a number: `df.head(3)`.",
          "Five rows will not show every problem, but they show whether the column names and the cell layout are what you expected.",
        ] },
        {
          type: "compare",
          left: { title: "head(3) of Example 1", tone: "graphite", blocks: [{ type: "prose", md: "Oslo, Rome, **oslo**: ages 34, 29, 41. Looks fine." }] },
          right: { title: "tail(2) of Example 1", tone: "warning", blocks: [{ type: "prose", md: "**`Oslo `** (trailing space) and age **999**." }] },
          verdict: "Look at **both ends**: files end in totals lines or footers, and sorted first rows hide problems further down.",
        },
      ],
    },
    {
      id: "info-dtypes",
      heading: "Types and completeness: info and dtypes",
      kicker: "4",
      covers: ["Types and completeness: info and dtypes"],
      blocks: [
        {
          type: "dataframe",
          name: "df.info() of Example 4, read as a table",
          columns: ["Column", "Non-Null Count", "Dtype"],
          index: [0, 1, 2],
          rows: [["id", "3 non-null", "int64"], ["qty", "3 non-null", "object"], ["price", "3 non-null", "float64"]],
          highlight: { cells: [[1, 2]], tone: "warning" },
          caption: "One cell `ten` makes the whole `qty` column text: dtype `object`. A non-null count below the row count means missing values. Values from Example 4's printed output.",
        },
        { type: "comparison", title: "Three ways to read types and completeness", columns: [{ title: "Gives" }], rows: [
          { label: "`df.info()`", cells: ["rows, then per column: name, **non-null** count, dtype. Prints and returns `None`: do not wrap it in `print`."] },
          { label: "`df.dtypes`", cells: ["only the types"] },
          { label: "`df.count()`", cells: ["the non-null count per column"] },
        ], note: "A single entry such as `\"ten\"` is enough to make a numeric column `object`." },
      ],
    },
    {
      id: "describe",
      heading: "Numeric summaries: describe",
      kicker: "5",
      covers: ["Numeric summaries: describe"],
      blocks: [
        {
          type: "dataframe",
          name: "describe() of age (Example 2)",
          columns: ["age"],
          index: ["count", "mean", "std", "min", "25%", "50%", "75%", "max"],
          rows: [[7.0], [170.29], [365.8], [-1.0], [31.5], [38.0], [46.5], [999.0]],
          highlight: { rows: [1, 3, 5, 7], tone: "warning" },
          caption: "Values as printed in the lesson. `min` -1 and `max` 999 are not real ages; a mean of 170.29 against a median of 38.0 says a few values are extreme.",
        },
        { type: "glossary", items: [
          { term: "count", md: "non-null values" },
          { term: "quartiles", md: "`25%`, `50%` (the **median**), `75%`: the values below which a quarter, a half and three quarters of the data lie" },
          { term: "std of 0", md: "the column is constant: probably useless" },
          { term: "text columns", md: "left out of a table's `describe()`; `df[\"c\"].describe()` gives `count`, `unique`, `top`, `freq`" },
        ] },
      ],
    },
    {
      id: "value-counts",
      heading: "Counting values: value_counts and nunique",
      kicker: "6",
      covers: ["Counting values: value_counts and nunique"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["city"], rows: [["Oslo"], ["Rome"], ["oslo"], ["Lima"], ["Rome"], ["Oslo "], ["Lima"]] }],
          op: "value_counts().sort_index()",
          opLang: "python",
          output: { type: "table", columns: ["city", "count"], rows: [["Lima", 2], ["Oslo", 1], ["Oslo ", 1], ["Rome", 2], ["oslo", 1]], highlightRows: [1, 2, 4], tone: "warning" },
          caption: "Example 3: one city spelled three ways would become three groups in a report. Without `sort_index()`, `value_counts` sorts from the most common.",
        },
        { type: "comparison", title: "Related tools", columns: [{ title: "Returns" }, { title: "Example 3" }], rows: [
          { label: "`value_counts(normalize=True)`", cells: ["shares instead of counts", "Lima 0.29, Oslo 0.14, ..."] },
          { label: "`s.nunique()`", cells: ["number of distinct values", "city 5 (only 3 real cities)"] },
          { label: "`s.unique()`", cells: ["the distinct values", "`['Lima', 'Oslo', 'Oslo ', 'Rome', 'oslo']` (sorted)"] },
          { label: "`nunique()` vs rows", cells: ["is an id column unique?", "id 7 of 7 rows: yes"] },
        ], note: "100 rows but 97 distinct ids means **repeated identifiers**." },
      ],
    },
    {
      id: "checklist",
      heading: "Spotting problems: a checklist",
      kicker: "7",
      layout: "wide",
      covers: ["Spotting problems: a checklist"],
      blocks: [
        { type: "table", columns: ["Problem", "Where you see it", "In the examples"], rows: [
          ["**Wrong type**", "numeric column with dtype `object` (`info`, `dtypes`)", "`qty` with `ten` (4)"],
          ["**Missing values**", "non-null count below the row count (`info`, `count`)", "`price` 3 of 4 (5)"],
          ["**Sentinel values**", "`-999`, `9999` for \"unknown\": odd `min` or `max` in `describe`", "age 999 (2, 5)"],
          ["**Impossible ranges**", "negative quantities, ages over 120, future dates", "age -1 (2, 5)"],
          ["**Inconsistent labels**", "case and spacing variants in `value_counts`", "`Oslo`, `oslo`, `Oslo ` (3)"],
          ["**Repeated identifiers**", "`nunique` below the row count on an id column", "none here"],
          ["**Unexpected size or columns**", "a wrong `shape`, names with stray spaces", "check `df.columns.tolist()`"],
        ] },
        { type: "callout", tone: "result", title: "Find first, fix later", md: "Today you only find and describe problems; fixing them is the work of the next days (missing values, duplicates, types and text). That is the right order: you cannot fix what you have not seen." },
      ],
    },
    {
      id: "misconception-why",
      heading: "Misconception, why it matters, printing",
      kicker: "8",
      covers: ["The common misconception", "Why it matters in data work", "Printing choices"],
      blocks: [
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "prose", md: "\"The file loaded without an error, so the data is fine.\"" }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "prose", md: "Loading only proves the text split into cells. Numbers as text, one wide column from the wrong separator, labels spelled differently: **no error** in any case. The symptom comes later: `TypeError: unsupported operand type(s)` or a wrong total." }] },
        },
        { type: "callout", tone: "result", title: "Why it matters", md: "Analysis rests on assumptions: this column is numeric, these ids are unique, these codes are the full list. Inspection **checks** them. In a team, the printed summary of shape, types, ranges and top values is the documentation you send with a dataset. Run the same routine on every new table; update it as you learn what goes wrong with your data." },
        { type: "comparison", title: "Printing in a script", columns: [{ title: "Compact, stable form" }], rows: [
          { label: "first rows", cells: ["`print(df.head())`"] },
          { label: "summary", cells: ["`print(df.describe().round(2))`: rounding makes it readable"] },
          { label: "counts", cells: ["`print(s.value_counts().to_dict())`"] },
          { label: "wide tables", cells: ["`pd.set_option(\"display.width\", 200)`: printed in one piece, not wrapped"] },
        ] },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: "df.shape\ndf.head(n)\ndf.tail(n)\ndf.info()\ndf.dtypes\ndf.describe()\ndf[\"col\"].value_counts()\ndf[\"col\"].nunique()\ndf.count()", caption: "Inspection routine", annotations: [
          { line: 1, note: "size" },
          { line: 4, note: "types and non-null counts; returns `None`" },
          { line: 6, note: "ranges and plausibility" },
          { line: 7, note: "labels and spelling variants" },
          { line: 8, note: "unique identifiers?" },
        ] },
        { type: "table", columns: ["Expression", "Returns"], rows: [
          ["`df.shape`", "`(rows, columns)`."],
          ["`df.head(n)`, `df.tail(n)`", "First or last n rows (default 5)."],
          ["`df.info()`", "Prints rows, columns, non-null counts and dtypes; returns `None`."],
          ["`df.describe()`", "count, mean, std, min, quartiles, max of numeric columns."],
          ["`df[\"c\"].describe()`", "count, unique, top and freq for a text column."],
          ["`s.value_counts()`", "A Series of counts per distinct value, most common first."],
          ["`s.value_counts(normalize=True)`", "Shares instead of counts."],
          ["`s.nunique()`, `s.unique()`", "Number of distinct values; the distinct values."],
          ["`df.count()`", "Non-null values per column."],
          ["`df.columns.tolist()`", "Column names, to look for stray spaces."],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: first look, info and describe",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: First look, shape, head and tail", "Example 2: info and describe"],
      blocks: [
        { type: "code", lang: "python", code: `import io
import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

text = """id,city,qty,price,age
1,Oslo,3,9.5,34
2,Rome,1,4.0,29
3,oslo,5,12.25,41
4,Lima,2,7.0,-1
5,Rome,4,3.5,52
6,Oslo ,6,8.0,38
7,Lima,2,5.5,999
"""
df = pd.read_csv(io.StringIO(text))
print(df.shape, df.columns.tolist())
print(df.head(3))
print(df.tail(2))`, caption: "Example 1", annotations: [
          { line: 13, note: "`Oslo ` with a trailing space" },
          { line: 18, note: "first three rows" },
          { line: 19, note: "last two rows" },
        ] },
        { type: "code", lang: "text", code: "(7, 5) ['id', 'city', 'qty', 'price', 'age']\n   id  city  qty  price  age\n0   1  Oslo    3   9.50   34\n1   2  Rome    1   4.00   29\n2   3  oslo    5  12.25   41\n   id   city  qty  price  age\n5   6  Oslo     6    8.0   38\n6   7   Lima    2    5.5  999", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import io
import pandas as pd

pd.set_option("display.width", 200)
pd.set_option("display.max_columns", 20)

text = """id,city,qty,price,age
1,Oslo,3,9.5,34
2,Rome,1,4.0,29
3,oslo,5,12.25,41
4,Lima,2,7.0,-1
5,Rome,4,3.5,52
6,Oslo ,6,8.0,38
7,Lima,2,5.5,999
"""
df = pd.read_csv(io.StringIO(text))
df.info(memory_usage=False)
print()
print(df[["qty", "price", "age"]].describe().round(2))
print(df["age"].median(), round(df["age"].mean(), 1))`, caption: "Example 2", annotations: [
          { line: 17, note: "prints by itself: no `print`" },
          { line: 19, note: "numeric summary, rounded" },
          { line: 20, note: "median vs mean" },
        ] },
        { type: "code", lang: "text", code: "<class 'pandas.core.frame.DataFrame'>\nRangeIndex: 7 entries, 0 to 6\nData columns (total 5 columns):\n #   Column  Non-Null Count  Dtype  \n---  ------  --------------  -----  \n 0   id      7 non-null      int64  \n 1   city    7 non-null      object \n 2   qty     7 non-null      int64  \n 3   price   7 non-null      float64\n 4   age     7 non-null      int64  \ndtypes: float64(1), int64(3), object(1)\n        qty  price     age\ncount  7.00   7.00    7.00\nmean   3.29   7.11  170.29\nstd    1.80   3.12  365.80\nmin    1.00   3.50   -1.00\n25%    2.00   4.75   31.50\n50%    3.00   7.00   38.00\n75%    4.50   8.75   46.50\nmax    6.00  12.25  999.00\n38.0 170.3", caption: "Output shown in the lesson (re-run: identical)." },
      ],
    },
    {
      id: "examples-3-5",
      heading: "Examples 3 to 5: labels, a text column, a routine",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: value_counts and nunique find label problems", "Example 4: A column that loads as text", "Example 5: A reusable inspection routine"],
      blocks: [
        { type: "code", lang: "python", code: `import io
import pandas as pd

text = """id,city,qty
1,Oslo,3
2,Rome,1
3,oslo,5
4,Lima,2
5,Rome,4
6,Oslo ,6
7,Lima,2
"""
df = pd.read_csv(io.StringIO(text))
print(df["city"].value_counts().sort_index().to_dict())
print(df["city"].nunique(), df["id"].nunique(), len(df))
print(sorted(df["city"].unique().tolist()))
print(df["city"].value_counts(normalize=True).sort_index().round(2).to_dict())
print(df["city"].describe()["unique"])
print(df["qty"].max(), df["qty"].min())`, caption: "Example 3", annotations: [
          { line: 14, note: "sorted by label so ties have a fixed order" },
          { line: 15, note: "5 city spellings; id unique (7 of 7)" },
          { line: 18, note: "only `unique`: `top` is ambiguous on a tie" },
        ] },
        { type: "code", lang: "text", code: "{'Lima': 2, 'Oslo': 1, 'Oslo ': 1, 'Rome': 2, 'oslo': 1}\n5 7 7\n['Lima', 'Oslo', 'Oslo ', 'Rome', 'oslo']\n{'Lima': 0.29, 'Oslo': 0.14, 'Oslo ': 0.14, 'Rome': 0.29, 'oslo': 0.14}\n5\n6 1", caption: "Output shown in the lesson (re-run: identical)." },
        { type: "code", lang: "python", code: `import io
import pandas as pd

text = """id,qty,price
1,3,2.5
2,ten,4.0
3,5,1.5
"""
df = pd.read_csv(io.StringIO(text))
df.info(memory_usage=False)
print()
print(df["qty"].value_counts().sort_index().to_dict())
print(df["qty"].sum())
print(df["price"].sum())`, caption: "Example 4", annotations: [
          { line: 6, note: "one bad cell" },
          { line: 12, note: "the culprit, and the numbers are strings" },
          { line: 13, note: "no error: the strings are **joined**" },
        ] },
        { type: "code", lang: "text", code: "<class 'pandas.core.frame.DataFrame'>\nRangeIndex: 3 entries, 0 to 2\nData columns (total 3 columns):\n #   Column  Non-Null Count  Dtype  \n---  ------  --------------  -----  \n 0   id      3 non-null      int64  \n 1   qty     3 non-null      object \n 2   price   3 non-null      float64\ndtypes: float64(1), int64(1), object(1)\n{'3': 1, '5': 1, 'ten': 1}\n3ten5\n8.0", caption: "Output shown in the lesson (re-run: identical). `3ten5` is a quiet kind of wrong answer." },
        { type: "code", lang: "python", code: `import io
import pandas as pd

def inspect(df):
    print("rows", len(df), "columns", df.shape[1])
    counts = df.count()
    for col in df.columns:
        print(col, "non-null", int(counts[col]), "unique", df[col].nunique())
    print(df.describe().round(2).to_string())

text = """id,city,price,age
1,Oslo,9.5,34
2,Rome,,29
3,Oslo,12.25,-1
4,Lima,7.0,999
"""
inspect(pd.read_csv(io.StringIO(text)))`, caption: "Example 5: a routine for any table", annotations: [
          { line: 5, note: "size" },
          { line: 8, note: "completeness and distinct values per column" },
          { line: 9, note: "ranges of the numeric columns" },
          { line: 13, note: "a missing price" },
          { line: 15, note: "a sentinel age" },
        ] },
        { type: "code", lang: "text", code: "rows 4 columns 4\nid non-null 4 unique 4\ncity non-null 4 unique 3\nprice non-null 3 unique 3\nage non-null 4 unique 4\n         id  price     age\ncount  4.00   3.00    4.00\nmean   2.50   9.58  265.25\nstd    1.29   2.63  489.41\nmin    1.00   7.00   -1.00\n25%    1.75   8.25   21.50\n50%    2.50   9.50   31.50\n75%    3.25  10.88  275.25\nmax    4.00  12.25  999.00", caption: "Output shown in the lesson (re-run: identical)." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "12",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Inspection at work", columns: [{ title: "How" }, { title: "Example" }], rows: [
          { label: "A new data delivery", cells: ["`shape`, `info`, `describe` confirm row count, types and plausible ranges", "1, 2"] },
          { label: "Labelling problems", cells: ["`value_counts` finds spelling and spacing variants that would split groups", "3"] },
          { label: "Type problems early", cells: ["`object` in `info` for a numeric column explains failing sums and averages", "4"] },
          { label: "Documenting a dataset", cells: ["a short routine prints the summary you attach for a colleague", "5"] },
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
            "`print(df.info())`: the summary, then `None`",
            "only `head()`: a footer lower down is missed",
            "trusting `mean` alone",
            "missing that `describe()` leaves out text columns",
            "label variants counted as separate categories",
            "forgetting `value_counts()` skips missing values",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`df.info()` on its own line",
            "check `tail()` too",
            "compare with the median, `min` and `max`",
            "`df[\"c\"].describe()` for a text column",
            "read `value_counts` for case and spacing variants",
            "`value_counts(dropna=False)`",
          ] }] },
        },
        {
          type: "example",
          example: {
            title: "Three of the mistakes, run",
            lang: "python",
            code: "import io\nimport pandas as pd\n\ntext = \"\"\"id,city,qty\n1,Oslo,3\n2,,1\n3,Rome,\n4,Oslo,2\n\"\"\"\ndf = pd.read_csv(io.StringIO(text))\nprint(df.describe().columns.tolist())\nprint(df[\"city\"].value_counts().to_dict())\nprint(df[\"city\"].value_counts(dropna=False).to_dict())\nprint(df.count().to_dict())\nresult = df[[\"id\"]].info(memory_usage=False)\nprint()\nprint(result)",
            run: "cpython",
            output: { kind: "text", text: "['id', 'qty']\n{'Oslo': 2, 'Rome': 1}\n{'Oslo': 2, nan: 1, 'Rome': 1}\n{'id': 4, 'city': 3, 'qty': 3}\n<class 'pandas.core.frame.DataFrame'>\nRangeIndex: 4 entries, 0 to 3\nData columns (total 1 columns):\n #   Column  Non-Null Count  Dtype\n---  ------  --------------  -----\n 0   id      4 non-null      int64\ndtypes: int64(1)\nNone" },
            walkthrough: [
              { lines: [11, 11], md: "`describe()` of the table leaves out the text column `city`." },
              { lines: [12, 13], md: "The missing city is skipped unless `dropna=False`." },
              { lines: [14, 14], md: "`count()` shows the gaps: city 3, qty 3 of 4 rows." },
              { lines: [15, 17], md: "`info()` prints the summary itself and **returns `None`**: that is what `print(df.info())` adds." },
            ],
          },
        },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 71 preview",
      kicker: "14",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Build", md: "On a later day, without the lesson: CSV text of at least six rows with an id, a city spelled inconsistently, a numeric column with one `-999`, a price column with one missing value." },
          { title: "Inspect", md: "Read it; run shape, head, info, describe, `value_counts` of the city, `nunique` of the id." },
          { title: "Describe", md: "Write one sentence for each problem you find." },
          { title: "Check", md: "At least three problems: the sentinel `-999`, the spelling variants, the missing price." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 71 (loc and iloc)", md: "Picking rows and columns by label or by position, and setting values. How would you pick the third row and the second column? What is the difference between the row **label** and the row **position** when the index is not 0, 1, 2?" },
      ],
    },
  ],
  takeaways: [
    "Inspect first: `shape`, `head`, `tail`, `info`, `describe`, `value_counts`, `nunique`, `count`.",
    "`info()` shows non-null counts and dtypes; an `object` column that should be numeric holds at least one bad value.",
    "`describe()` exposes sentinels and impossible ranges through `min` and `max`; compare mean with median.",
    "`value_counts()` shows distinct values and spelling variants; `nunique()` checks identifiers.",
    "Look for: object type on numbers, fewer non-nulls, odd min and max, label variants, repeated ids.",
    "Loading without an error does not mean the data is correct.",
  ],
  omitted: [
    { heading: "Revision notes", reason: "Its three lines are merged into the takeaways card (the sheet's quick-revision card)." },
  ],
});
