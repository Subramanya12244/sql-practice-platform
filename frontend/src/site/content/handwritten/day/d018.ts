import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d018.md (Daily day 18). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d018",
  sourceHash: "b102aba7963c",
  title: "Day 18: Comprehensions: list, dictionary and set",
  summary: "A comprehension is the build-a-new-collection loop written as one expression: a for clause supplies items, an optional trailing if drops items, a leading a-if-c-else-b picks a value per item, curly brackets give dictionaries and sets, and several for clauses read as nested loops.",
  author: "F5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["examples / code (Example 5), annotation line 10 `print([x for row in table for x in row if x % 2 == 1])` | wrong: \"two `for`s plus an `if`: the limit of readable\" presents this shape as still acceptable | right: the lesson says \"has more than one `for` and an `if`, that is a signal to use a loop or a helper function from Day 14\"; e.g. \"two `for`s plus an `if`: time to switch to a loop\". (The \"When not\" diagram already says it right.)", "Checked: 9 code blocks verbatim; all annotation, walkthrough and trace lines and every diagram edge checked; valid rows Ada/Cy/Ed and the reversed-`for` NameError run in CPython.", "Visual: preview build (VITE_DF_DUAL_PREVIEW=1) scanned at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no overflow, switcher present, no clipped or overlapping SVG text, axe contrast clean; every diagram screenshotted (docs/dual-format/qa/screens/H5r); PDF renders, every heading present, no out-of-page text or overlaps.", "X2: fixed Example 5 line-10 annotation to match the lesson (signal to use a loop or a helper).", "HP1 re-check: Example 5 line-10 annotation (print of the two-for-plus-if comprehension) now says it is a signal to use a loop or a helper, as the lesson does. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Write list comprehensions that **transform**, **filter**, or do both, and translate between a comprehension and its `for` loop.",
          "Write **dictionary** and **set** comprehensions.",
          "Tell a leading conditional expression (choose a value) from a trailing `if` (drop items).",
          "Write a comprehension with **two `for` clauses** and read it as nested loops.",
          "Decide when a plain loop is clearer than a comprehension.",
        ] },
      ],
    },
    {
      id: "loop-on-one-line",
      heading: "A loop on one line",
      kicker: "2",
      covers: ["Understand", "A loop on one line"],
      blocks: [
        { type: "code", lang: "text", code: "[expression for item in collection]\n[expression for item in collection if condition]", caption: "The two shapes from the lesson.", annotations: [
          { line: 1, note: "**expression**: what goes into the new list." },
          { line: 2, note: "Optional trailing `if`: a **filter**." },
        ] },
        {
          type: "compare",
          left: { title: "Day 13 pattern: four lines", tone: "graphite", blocks: [{ type: "prose", md: "Empty list, loop, maybe test, `append`." }] },
          right: { title: "Comprehension: one expression", tone: "result", blocks: [{ type: "prose", md: "Same loop inside square brackets. The result is a **new list**; the source is not changed." }] },
        },
        { type: "code", lang: "text", code: "squares = []\nfor n in numbers:\n    squares.append(n * n)\n\nsquares = [n * n for n in numbers]", caption: "The two are the same loop (from the lesson).", annotations: [
          { line: 2, note: "the `for` clause: where items come from" },
          { line: 3, note: "`n * n` becomes the **expression**" },
          { line: 5, note: "one line, same list" },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Read a comprehension from the middle",
            desc: "For each item in the collection, test the condition if there is one; when it is true, compute the expression and collect the result in a new list.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "collection", sub: "for item in ...", shape: "db" },
              { id: "cond", label: "if condition?", sub: "optional filter", shape: "diamond" },
              { id: "expr", label: "expression", sub: "computed per kept item", tone: "definition" },
              { id: "out", label: "new list", sub: "source unchanged", tone: "result", shape: "pill" },
              { id: "skip", label: "skipped", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "src", to: "cond", label: "one item" },
              { from: "cond", to: "expr", label: "true" },
              { from: "cond", to: "skip", label: "false", style: "dashed" },
              { from: "expr", to: "out", label: "collect" },
            ],
          },
        },
      ],
    },
    {
      id: "transform-filter",
      heading: "Transform, filter, or both",
      kicker: "3",
      layout: "wide",
      covers: ["Transform, filter, or both", "Why comprehensions instead of map and filter"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["w"], rows: [["data"], ["sql"], ["python"], ["go"], ["pandas"]], highlightRows: [0, 2, 4] }],
          op: "[w.upper() for w in words if len(w) > 3]",
          opLang: "python",
          output: { type: "table", columns: ["result"], rows: [["DATA"], ["PYTHON"], ["PANDAS"]] },
          caption: "**Both**: the trailing `if` filters first, then the expression transforms what remains (Example 2's printed output). Transform only: `[len(w) for w in words]`; filter only: `[w for w in words if len(w) > 3]`.",
        },
        {
          type: "compare",
          left: { title: "Trailing `if`: removes items", tone: "definition", blocks: [
            { type: "code", lang: "python", code: "[s for s in scores if s >= 50]" },
            { type: "prose", md: "Fewer results: 3 of 5 scores in Example 3." },
          ] },
          right: { title: "Leading `a if c else b`: keeps every item", tone: "result", blocks: [
            { type: "code", lang: "python", code: "[\"big\" if n > 10 else \"small\" for n in numbers]" },
            { type: "prose", md: "One result per item; the choice sits in the **expression** part (Day 7)." },
          ] },
          verdict: "`[n for n in numbers if n > 10 else 0]` is a `SyntaxError`: `else` belongs to the front part.",
        },
        { type: "comparison", title: "Day 17 vs Day 18: the same idea", columns: [{ title: "map + filter" }, { title: "comprehension" }], rows: [
          { label: "squares of the even numbers", cells: ["`list(map(lambda n: n * n, filter(lambda n: n % 2 == 0, numbers)))`", "`[n * n for n in numbers if n % 2 == 0]`"], verdict: "good" },
          { label: "needs `lambda`?", cells: ["yes", "no"] },
          { label: "needs a `list()` wrapper?", cells: ["yes", "no"] },
        ], note: "Most Python programmers find the comprehension easier to read: the condition and expression are written naturally." },
        {
          type: "example",
          example: {
            title: "Both forms give the same list; a generator expression skips the list",
            lang: "python",
            code: "numbers = [1, 2, 3, 4]\nprint(sum(n * n for n in numbers), sum([n * n for n in numbers]))\ngen = (n * n for n in numbers)\nprint(type(gen).__name__)\nprint(list(map(lambda n: n * n, filter(lambda n: n % 2 == 0, numbers))))\nprint([n * n for n in numbers if n % 2 == 0])",
            run: "cpython",
            output: { kind: "text", text: "30 30\ngenerator\n[4, 16]\n[4, 16]" },
            walkthrough: [
              { lines: [2, 4], md: "Round brackets make a **generator expression**: same total, no list built (see the worked trace)." },
              { lines: [5, 6], md: "The Day 17 chain and the comprehension agree." },
            ],
          },
        },
      ],
    },
    {
      id: "dict-set",
      heading: "Dictionary and set comprehensions",
      kicker: "4",
      layout: "wide",
      covers: ["Dictionary and set comprehensions"],
      blocks: [
        { type: "comparison", title: "Brackets decide the result", columns: [{ title: "Shape" }, { title: "Builds" }], rows: [
          { label: "`[expr for ...]`", cells: ["square brackets", "list"] },
          { label: "`{key_expression: value_expression for item in collection}`", cells: ["curly, with a colon", "dictionary: a repeated key keeps the **later** value"] },
          { label: "`{expr for ...}`", cells: ["curly, no colon", "set: duplicates disappear, no reliable order (sort before printing)"] },
          { label: "`{}`", cells: ["empty curly", "an empty **dictionary** (Day 9), not a set"], verdict: "bad" },
        ] },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["w"], rows: [["data"], ["sql"], ["python"], ["data"], ["sql"], ["pandas"]], highlightRows: [3, 4] }],
          op: "{w: len(w) for w in words}",
          opLang: "python",
          output: { type: "table", columns: ["key", "value"], rows: [["'data'", 4], ["'sql'", 3], ["'python'", 6], ["'pandas'", 6]] },
          caption: "Six words in, four keys out: the repeated `data` and `sql` collapse onto existing keys (Example 4's printed output).",
        },
      ],
    },
    {
      id: "two-for-clauses",
      heading: "Two for clauses, and the loop variable",
      kicker: "5",
      covers: ["Two for clauses", "Looking at the loop variable"],
      blocks: [
        { type: "code", lang: "text", code: "[(a, b) for a in first for b in second]", caption: "From the lesson: the clauses read like nested loops in the **same order**.", annotations: [
          { line: 1, note: "outer loop over `first`, inner loop over `second`" },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Flattening a table: row loop first, cell loop second",
            desc: "In [x for row in table for x in row] the first for clause is the outer loop over rows; the second is the inner loop over the cells of the current row; each cell x is collected into one flat list.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "t", label: "table", sub: "list of rows", shape: "db" },
              { id: "outer", label: "for row in table", sub: "outer, written first", tone: "definition" },
              { id: "inner", label: "for x in row", sub: "inner, written second", tone: "definition" },
              { id: "flat", label: "flat list", sub: "every x", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "t", to: "outer" },
              { from: "outer", to: "inner", label: "each row" },
              { from: "inner", to: "flat", label: "each cell" },
            ],
          },
        },
        { type: "callout", tone: "definition", title: "The loop variable stays inside", md: "A comprehension's loop variable exists **only inside it**. Unlike a `for` statement, it does not stay behind and does not overwrite a same-named variable outside." },
        {
          type: "example",
          example: {
            title: "Comprehension variable vs for-statement variable",
            lang: "python",
            code: "n = \"outside\"\nsquares = [n * n for n in [1, 2, 3]]\nprint(squares, n)\nfor n in [1, 2, 3]:\n    pass\nprint(n)",
            run: "cpython",
            output: { kind: "text", text: "[1, 4, 9] outside\n3" },
            walkthrough: [
              { lines: [1, 3], md: "The comprehension's `n` did not touch the outer `n`." },
              { lines: [4, 6], md: "A `for` statement leaves `n` bound to the last item." },
            ],
          },
        },
      ],
    },
    {
      id: "when-not",
      heading: "When not to use a comprehension",
      kicker: "6",
      covers: ["When not to use a comprehension"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Comprehension or loop?",
            desc: "Use a comprehension only to build a new collection with short logic that fits on one line. For actions such as printing, for several steps, conditions or error handling, or when there is more than one for and an if, use a for loop or a helper function.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "q1", label: "Building a new collection?", shape: "diamond" },
              { id: "q2", label: "Short, fits one line, no error handling?", shape: "diamond" },
              { id: "comp", label: "comprehension", tone: "result", shape: "pill" },
              { id: "loop", label: "for loop", sub: "actions such as print", tone: "warning", shape: "pill" },
              { id: "help", label: "loop with named steps or a Day 14 helper", tone: "warning", shape: "pill" },
            ],
            edges: [
              { from: "q1", to: "q2", label: "yes" },
              { from: "q1", to: "loop", label: "no, just an action" },
              { from: "q2", to: "comp", label: "yes" },
              { from: "q2", to: "help", label: "no" },
            ],
            caption: "More than one `for` **and** an `if` is the lesson's signal to switch. Clear code beats short code.",
          },
        },
        {
          type: "compare",
          left: { title: "Wrong: side effects", tone: "warning", blocks: [{ type: "code", lang: "python", code: "[print(x) for x in items]" }, { type: "prose", md: "Builds a useless list of `None`." }] },
          right: { title: "Right: a loop", tone: "result", blocks: [{ type: "prose", md: "A plain `for x in items:` loop with `print(x)` in its block: an action, not a new collection." }] },
        },
      ],
    },
    {
      id: "worked-trace",
      heading: "A worked trace of a comprehension",
      kicker: "7",
      layout: "wide",
      covers: ["A worked trace of a comprehension"],
      blocks: [
        {
          type: "trace",
          code: "[n * n for n in [1, 2, 3, 4] if n % 2 == 0]",
          steps: [
            { line: 1, vars: { n: "1", "n % 2 == 0": "False", result: "[]" }, note: "Condition false: nothing added." },
            { line: 1, vars: { n: "2", "n % 2 == 0": "True", result: "[4]" }, note: "Condition true: `2 * 2 = 4` added." },
            { line: 1, vars: { n: "3", "n % 2 == 0": "False", result: "[4]" }, note: "Skipped." },
            { line: 1, vars: { n: "4", "n % 2 == 0": "True", result: "[4, 16]" }, note: "`16` added. Result `[4, 16]`." },
          ],
          caption: "The lesson's trace. Text order (expression first, condition last) is **not** execution order: Python runs the `for`, then the `if`, then the expression.",
        },
        { type: "steps", items: [
          { title: "for", md: "take the next `n`" },
          { title: "if", md: "test `n % 2 == 0`; false means skip" },
          { title: "expression", md: "compute `n * n` and append", tone: "result" },
        ] },
        { type: "callout", tone: "advanced", title: "Generator expression", md: "Same syntax in **round brackets**, passed straight to a function: `sum(n * n for n in numbers)` equals `sum([n * n for n in numbers])` but never builds the list. Matters for very large data; the habit that matters now is the simplest readable tool." },
        { type: "margin", md: "Puzzled by a comprehension? Rewrite it as the four-line loop and trace that." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "text", code: "[expr for x in items]\n[expr for x in items if cond]\n[a if cond else b for x in items]\n{key_expr: value_expr for x in items}\n{expr for x in items}\n[expr for x in outer for y in inner]", annotations: [
          { line: 2, note: "trailing `if`: drops items" },
          { line: 3, note: "leading choice: a value for every item" },
          { line: 6, note: "nested loops, left to right" },
        ] },
        { type: "table", columns: ["Form", "Result"], rows: [
          ["`[f(x) for x in items]`", "list of `f(x)` for every item"],
          ["`[x for x in items if c(x)]`", "the items that pass the test"],
          ["`{k: v for ...}`", "dictionary"],
          ["`{x for ...}`", "set of the distinct results"],
          ["`sum(x for x in items)`", "a total, without building a list (a generator expression, with no brackets)"],
          ["`sorted(...)`, `len(...)`", "commonly wrapped around a comprehension"],
        ] },
        { type: "bullets", style: "arrow", items: [
          "Square brackets: list. Curly with a colon: dictionary. Curly without a colon: set.",
          "Trailing `if`: drops items. Leading `a if c else b`: picks a value for every item.",
          "Multiple `for` clauses run like nested loops, left to right.",
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: from loop to comprehension, filtering",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: From loop to comprehension", "Example 2: Filtering and both"],
      blocks: [
        { type: "code", lang: "python", code: `numbers = [1, 2, 3, 4, 5, 6]

squares_loop = []
for n in numbers:
    squares_loop.append(n * n)

squares = [n * n for n in numbers]
print(squares_loop == squares, squares)
print([n * 10 for n in numbers])
print([w.upper() for w in ["ada", "bo"]])`, caption: "Example 1", annotations: [
          { line: 3, note: "the four-line loop" },
          { line: 7, note: "the same loop as one expression" },
          { line: 8, note: "`True`: equal lists" },
        ] },
        { type: "code", lang: "text", code: "True [1, 4, 9, 16, 25, 36]\n[10, 20, 30, 40, 50, 60]\n['ADA', 'BO']", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `numbers = [1, 2, 3, 4, 5, 6, 7, 8]
evens = [n for n in numbers if n % 2 == 0]
big_squares = [n * n for n in numbers if n > 5]
words = ["data", "sql", "python", "go", "pandas"]
long_upper = [w.upper() for w in words if len(w) > 3]
print(evens)
print(big_squares)
print(long_upper)
print(numbers)`, caption: "Example 2", annotations: [
          { line: 2, note: "filter only: items unchanged" },
          { line: 3, note: "filter (6, 7, 8), then square" },
          { line: 9, note: "the source list is unchanged" },
        ] },
        { type: "code", lang: "text", code: "[2, 4, 6, 8]\n[36, 49, 64]\n['DATA', 'PYTHON', 'PANDAS']\n[1, 2, 3, 4, 5, 6, 7, 8]", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: choose vs drop, dictionaries and sets",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: A conditional expression versus a trailing if", "Example 4: Dictionary and set comprehensions"],
      blocks: [
        { type: "code", lang: "python", code: `scores = [45, 82, 67, 30, 91]
labels = ["pass" if s >= 50 else "fail" for s in scores]
print(labels)
passed = [s for s in scores if s >= 50]
print(passed)
print(len(labels), len(passed))
capped = [min(s, 80) for s in scores]
print(capped)`, caption: "Example 3", annotations: [
          { line: 2, note: "leading choice: five results" },
          { line: 4, note: "trailing filter: three results" },
          { line: 7, note: "a function call as the expression" },
        ] },
        { type: "code", lang: "text", code: "['fail', 'pass', 'pass', 'fail', 'pass']\n[82, 67, 91]\n5 3\n[45, 80, 67, 30, 80]", caption: "Output shown in the lesson." },
        {
          type: "transform",
          inputs: [{ type: "array", name: "scores", values: [45, 82, 67, 30, 91] }],
          op: "[s for s in scores if s >= 50]",
          opLang: "python",
          output: { type: "array", name: "passed", values: [82, 67, 91] },
          caption: "The trailing `if` shortens the list; `labels` kept all five (lesson output).",
        },
        { type: "code", lang: "python", code: `words = ["data", "sql", "python", "data", "sql", "pandas"]
lengths = {w: len(w) for w in words}
print(lengths)
unique_upper = {w.upper() for w in words}
print(sorted(unique_upper))
prices = {"pen": 2.5, "desk": 150.0, "ink": 8.0}
expensive = {name: p for name, p in prices.items() if p > 5}
print(expensive)
with_tax = {name: round(p * 1.2, 2) for name, p in prices.items()}
print(with_tax)
swapped = {p: name for name, p in prices.items()}
print(swapped)`, caption: "Example 4", annotations: [
          { line: 4, note: "set: duplicates collapse; sorted for printing" },
          { line: 7, note: "`.items()` pairs unpacked into `name`, `p`; filter on value" },
          { line: 11, note: "swap keys and values" },
        ] },
        { type: "code", lang: "text", code: "{'data': 4, 'sql': 3, 'python': 6, 'pandas': 6}\n['DATA', 'PANDAS', 'PYTHON', 'SQL']\n{'desk': 150.0, 'ink': 8.0}\n{'pen': 3.0, 'desk': 180.0, 'ink': 9.6}\n{2.5: 'pen', 150.0: 'desk', 8.0: 'ink'}", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: two for clauses",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 5: Two for clauses"],
      blocks: [
        { type: "code", lang: "python", code: `sizes = ["S", "M"]
colors = ["red", "blue", "green"]
combos = [s + "-" + c for s in sizes for c in colors]
print(combos)
table = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]
flat = [x for row in table for x in row]
print(flat)
diagonal = [table[i][i] for i in range(len(table))]
print(diagonal)
print([x for row in table for x in row if x % 2 == 1])`, annotations: [
          { line: 3, note: "outer `sizes`, inner `colors`: every combination" },
          { line: 6, note: "rows first, then cells (Day 13 order)" },
          { line: 10, note: "two `for`s plus an `if`: a signal to use a loop or a helper function" },
        ] },
        { type: "code", lang: "text", code: "['S-red', 'S-blue', 'S-green', 'M-red', 'M-blue', 'M-green']\n[1, 2, 3, 4, 5, 6, 7, 8, 9]\n[1, 5, 9]\n[1, 3, 5, 7, 9]", caption: "Output shown in the lesson." },
        {
          type: "transform",
          inputs: [{ type: "array", name: "table", values: [[1, 2, 3], [4, 5, 6], [7, 8, 9]], highlight: { cells: [[0, 0], [1, 1], [2, 2]], tone: "result" } }],
          op: "[x for row in table for x in row]",
          opLang: "python",
          output: { type: "array", name: "flat", values: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
          caption: "Rows become one flat list. Highlighted: the `diagonal` `[1, 5, 9]` from `table[i][i]` (lesson output).",
        },
      ],
    },
    {
      id: "example-6",
      heading: "Example 6: a realistic cleaning pipeline",
      kicker: "12",
      layout: "wide",
      covers: ["Example 6: A realistic cleaning pipeline"],
      blocks: [
        { type: "code", lang: "python", code: `lines = ["Ada,36,London", "Bo,abc,Leeds", "Cy,41,York", "Di,29,", "Ed,52,Hull"]
rows = [line.split(",") for line in lines]
valid = [r for r in rows if r[1].isdigit() and r[2] != ""]
people = [{"name": r[0], "age": int(r[1]), "city": r[2]} for r in valid]
by_name = {p["name"]: p for p in people}
ages = [p["age"] for p in people]
print(len(rows), len(valid))
print(by_name["Cy"])
print(sum(ages) / len(ages))
over_40 = sorted({p["city"] for p in people if p["age"] > 40})
print(over_40)
print(sum(1 for p in people if p["age"] < 50))`, annotations: [
          { line: 2, note: "parse: text to lists" },
          { line: 3, note: "drop invalid: `abc` age, empty city" },
          { line: 5, note: "lookup table by name" },
          { line: 10, note: "set of distinct cities, sorted" },
          { line: 12, note: "generator expression: count without a list" },
        ] },
        { type: "code", lang: "text", code: "5 3\n{'name': 'Cy', 'age': 41, 'city': 'York'}\n43.0\n['Hull', 'York']\n2", caption: "Output shown in the lesson." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Example 6: parse, validate, build records, look up",
            desc: "Five text lines are split into lists. Bo (age abc) and Di (empty city) fail validation, leaving Ada, Cy and Ed. Each valid row becomes a dictionary; a dictionary comprehension keys them by name; ages 36, 41, 52 average 43.0; cities of people over 40 are Hull and York; two people are under 50.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "lines", label: "lines", sub: "5 strings", shape: "doc" },
              { id: "rows", label: "rows", sub: "split(\",\"): 5 lists" },
              { id: "valid", label: "valid", sub: "Ada, Cy, Ed (3)", tone: "definition" },
              { id: "people", label: "people", sub: "3 dictionaries" },
              { id: "byname", label: "by_name", sub: "dict keyed by name", tone: "result", shape: "db" },
              { id: "stats", label: "ages · over_40 · count", sub: "43.0 · ['Hull', 'York'] · 2", tone: "result" },
            ],
            edges: [
              { from: "lines", to: "rows", label: "list comp" },
              { from: "rows", to: "valid", label: "trailing if" },
              { from: "valid", to: "people", label: "dict per row" },
              { from: "people", to: "byname", label: "dict comp" },
              { from: "people", to: "stats", label: "list / set / generator" },
            ],
            caption: "Built from the lesson's printed output plus an executed check of `valid` (Bo and Di are the dropped rows).",
          },
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Comprehensions at work", columns: [{ title: "Code" }, { title: "Job" }], rows: [
          { label: "Cleaning columns", cells: ["`[s.strip().lower() for s in column]`", "normalise a whole column of text"] },
          { label: "Selecting records", cells: ["`[r for r in records if r[\"status\"] == \"paid\"]`", "the filter step of most small data scripts"] },
          { label: "Lookup tables", cells: ["`{r[\"id\"]: r for r in records}`", "fast search by key instead of scanning a list"] },
          { label: "Counting, distinct values", cells: ["`{r[\"city\"] for r in records}`, `sum(1 for ...)`", "distinct cities; count of matches"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "14",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "prose", md: "`[x for x in items if x > 0 else 0]` · `[print(x) for x in items]` · `{}` for an empty set · `[x for x in row for row in table]` · three clauses and two conditions on one line · expecting the same length after a set/dict comprehension" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "prose", md: "`[x if x > 0 else 0 for x in items]` · a `for` loop · `{x for ...}` (empty `{}` is a dict) · outer loop first: `[x for row in table for x in row]` · break the work into steps · remember duplicates merge" }] },
        },
        {
          type: "example",
          example: {
            title: "The mistakes, run",
            lang: "python",
            code: "items = [3, -1, 2]\nprint([print(x) for x in items])\nprint(type({}), type({x for x in items}))\ntry:\n    compile(\"[x for x in items if x > 0 else 0]\", \"<demo>\", \"eval\")\nexcept SyntaxError as e:\n    print(\"SyntaxError:\", e.msg)\nprint([x if x > 0 else 0 for x in items])\ntable = [[1, 2], [3, 4]]\ntry:\n    print([x for x in row for row in table])\nexcept NameError as e:\n    print(\"NameError:\", e)",
            run: "cpython",
            output: { kind: "text", text: "3\n-1\n2\n[None, None, None]\n<class 'dict'> <class 'set'>\nSyntaxError: invalid syntax\n[3, 0, 2]\nNameError: name 'row' is not defined" },
            walkthrough: [
              { lines: [2, 2], md: "Prints each item, then the useless list of `None`." },
              { lines: [4, 8], md: "`else` in the trailing condition does not compile; at the front it works." },
              { lines: [10, 13], md: "Reversed `for` clauses: `row` is used before it exists." },
            ],
          },
        },
        { type: "glossary", items: [
          { term: "List comprehension", md: "`[expr for x in items if cond]`; filter at the end, choose-a-value at the front" },
          { term: "Dict / set", md: "`{k: v for ...}`, `{x for ...}`; sort a set before printing" },
          { term: "Two `for`s", md: "outer first" },
          { term: "Rule of thumb", md: "if it needs a comment to explain, write a loop" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 19 preview",
      kicker: "15",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Data", md: "`orders`: ids 1-4 with `total` and `status` (2 is cancelled)." },
          { title: "List", md: "Ids of paid orders." },
          { title: "Dictionary", md: "id to total, paid orders over 50." },
          { title: "Set", md: "Distinct statuses, sorted when printed." },
          { title: "Check", md: "`[1, 3, 4]`, `{1: 120.0, 3: 80.0}`, `['cancelled', 'paid']`." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 19 (files)", md: "Every program so far had its data inside the code. Pick one dataset you would rather read from a file, and imagine its first line." },
      ],
    },
  ],
  takeaways: [
    "`[expr for x in items if cond]` is the new-list loop in one expression; the source is unchanged.",
    "Trailing `if` drops items; leading `a if c else b` picks a value for every item.",
    "`{k: v for ...}` builds a dictionary, `{x for ...}` a set; repeats merge, and `{}` is an empty dict.",
    "Several `for` clauses read like nested loops in the same order: outer first.",
    "Execution order is for, then if, then expression; the loop variable stays inside.",
    "Round brackets passed to `sum()` give a generator expression: no list built.",
    "Use a plain loop for side effects, long logic or anything hard to read.",
  ],
});
