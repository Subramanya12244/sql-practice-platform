import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/python/python-lambdas.md (/notes/python-lambdas). Converter D2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:python-lambdas",
  sourceHash: "d2cb2bb86b4d",
  title: "Lambdas: one-expression functions passed inline",
  summary: "A lambda is an anonymous one-expression function object you hand to sorted, max, filter, reduce or pandas assign/apply; it captures variables late like any closure, and built-ins or vectorised code are often the better choice.",
  author: "D2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H3r", notes: ["Content: source and sheet read side by side in full; sourceHash d2cb2bb86b4d matches; every heading covered (Quick revision carried verbatim as takeaways 5/5); syntax, examples, pandas and practical code verbatim; all 5 cpython examples re-run in .venv-daily and match byte for byte; every walkthrough and trace line ref checked against its code; late-binding conceptmap and higher-order-function flow match the real call flow; exercise answers (key=len, 2 for the late-binding lambda) verified.", "Visual (H3r): preview build dist-site-h3r, e2e/dual-qa-h3r.spec.ts at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no horizontal overflow, format switcher present, one h1 and no skipped heading levels, every diagram SVG non-empty, no clipped or overlapping SVG text, axe colour contrast clean. Mobile-dark screenshots of every figure read (docs/dual-format/qa/screens/H3r/). Rule 9 checked: edge directions, node meanings and walkthrough/annotation line refs match the code. PDF (src/test/dualQaPdfH3.test.ts, h3-pdf.json): renders, every heading present, nothing outside the page, no blank page."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Lambda", md: "`lambda params: expression` creates an **anonymous function** whose body is a **single expression**. Calling it returns that expression's value." },
        { type: "prose", md: "Many APIs take a small function as an argument: `sorted(key=...)`, `max(key=...)`, `df.apply(...)`. A lambda writes that function **inline**." },
        {
          type: "compare",
          left: { title: "def: named, statements", tone: "definition", blocks: [{ type: "code", lang: "python", code: "def double(x): return x * 2" }] },
          right: { title: "lambda: anonymous, one expression", tone: "result", blocks: [{ type: "code", lang: "python", code: "lambda x: x * 2" }] },
          verdict: "Same kind of function object; only the syntax differs. No `return`: the expression **is** the result.",
        },
        {
          type: "bullets", style: "check",
          items: [
            "Sort records by any field without writing a named function.",
            "Pandas `assign`, `apply` and `sort_values(key=...)` use them constantly.",
            "Overusing them hurts readability: a common **code-review** point.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: a function object with late binding",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Three loop lambdas share one variable i",
            desc: "The comprehension [lambda: i for i in range(3)] creates three separate function objects. None of them stores a value of i: each refers to the same variable i, which holds 2 when the loop ends. Calling any of them looks i up at call time and returns 2. Writing lambda i=i: i instead copies the current value into a default at creation time.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "f0", label: "fns[0]", sub: "lambda: i" },
              { id: "f1", label: "fns[1]", sub: "lambda: i" },
              { id: "f2", label: "fns[2]", sub: "lambda: i" },
              { id: "i", label: "variable i", sub: "= 2 after the loop", tone: "warning", shape: "pill" },
              { id: "fix", label: "lambda i=i: i", sub: "default = 0, 1, 2 frozen at creation", tone: "result", shape: "note" },
            ],
            edges: [
              { from: "f0", to: "i", label: "looked up when called", style: "dashed" },
              { from: "f1", to: "i", style: "dashed" },
              { from: "f2", to: "i", style: "dashed" },
              { from: "fix", to: "i", label: "copies the value now", tone: "result" },
            ],
            caption: "Late binding: captured variables are read **when the function runs**, not when it is created.",
          },
        },
        {
          type: "example",
          example: {
            title: "Late binding, the default-argument fix, and lambda vs def",
            lang: "python",
            code: "fns = [lambda: i for i in range(3)]\nprint([f() for f in fns])            # every lambda reads the final i\nfixed = [lambda i=i: i for i in range(3)]\nprint([f() for f in fixed])          # default value frozen at creation\n\ndouble = lambda x: x * 2\ndef double_def(x):\n    return x * 2\nprint(type(double).__name__, double.__name__, double_def.__name__)\n\nwords = [\"bb\", \"a\", \"ccc\"]\nprint(sorted(words, key=lambda w: len(w)), sorted(words, key=len))",
            run: "cpython",
            output: { kind: "text", text: "[2, 2, 2]\n[0, 1, 2]\nfunction <lambda> double_def\n['a', 'bb', 'ccc'] ['a', 'bb', 'ccc']" },
            walkthrough: [
              { lines: [1, 2], md: "All three lambdas read the same `i`, which is `2` once the loop finished." },
              { lines: [3, 4], md: "`i=i` evaluates the default at creation: each lambda keeps its own value." },
              { lines: [6, 9], md: "Both are `function` objects; the lambda's `__name__` is just `<lambda>` (worse tracebacks)." },
              { lines: [11, 12], md: "Exercise 1: a wrapping lambda and the built-in `key=len` give the same order." },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: params, colon, one expression",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "lambda x: x * 2\nlambda a, b=0: a + b\nsorted(rows, key=lambda r: (r[\"country\"], -r[\"amount\"]))",
          annotations: [
            { line: 1, note: "One parameter, the expression is the return value." },
            { line: 2, note: "Parameters can have defaults, like `def`." },
            { line: 3, note: "Return a **tuple** to sort by several keys; negate a number to sort it descending." },
          ],
        },
        { type: "margin", tone: "warning", md: "No statements inside: no `return`, no assignment, no `try`. Need them? Use `def`." },
      ],
    },
    {
      id: "examples",
      heading: "Examples: key=, filter, reduce, and pandas assign",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Lambdas as key and predicate functions",
            lang: "python",
            code: "from functools import reduce\nimport operator\n\nrows = [{\"cust\": \"ALFKI\", \"amount\": 120}, {\"cust\": \"BONAP\", \"amount\": 15}, {\"cust\": \"ANATR\", \"amount\": 40}]\nprint(sorted(rows, key=lambda r: r[\"amount\"], reverse=True)[0])\nprint(list(filter(lambda r: r[\"amount\"] > 20, rows)))\nprint(reduce(lambda acc, r: acc + r[\"amount\"], rows, 0))\nprint(sorted(rows, key=operator.itemgetter(\"cust\"))[0][\"cust\"])",
            run: "cpython",
            output: { kind: "text", text: "{'cust': 'ALFKI', 'amount': 120}\n[{'cust': 'ALFKI', 'amount': 120}, {'cust': 'ANATR', 'amount': 40}]\n175\nALFKI" },
            walkthrough: [
              { lines: [5, 5], md: "Sort by amount descending, take the first row: the biggest order." },
              { lines: [6, 6], md: "`filter` keeps rows where the lambda returns True." },
              { lines: [7, 7], md: "`reduce` folds rows into one running total, starting at `0`." },
              { lines: [8, 8], md: "`operator.itemgetter(\"cust\")` does the same job as `lambda r: r[\"cust\"]`." },
            ],
          },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["cust", "amount"], rows: [["ALFKI", 120], ["BONAP", 15], ["ANATR", 40]], highlightRows: [1] }],
          op: "filter(lambda r: r[\"amount\"] > 20, rows)",
          opLang: "python",
          output: { type: "table", columns: ["cust", "amount"], rows: [["ALFKI", 120], ["ANATR", 40]] },
          caption: "The lambda is called once per row; BONAP (15) returns False and is dropped. Matches the second printed line.",
        },
        {
          type: "example",
          example: {
            title: "With pandas: assign with lambdas",
            lang: "python",
            code: "import pandas as pd\n\ndf = pd.DataFrame({\"name\": [\" chai\", \"Chang \", \"tofu\"], \"price\": [18.0, 19.0, 23.25]})\ndf = df.assign(name=lambda d: d[\"name\"].str.strip().str.title(),\n               price_band=lambda d: d[\"price\"].apply(lambda p: \"high\" if p > 20 else \"low\"))\nprint(df)",
            run: "cpython",
            output: { kind: "text", text: "    name  price price_band\n0   Chai  18.00        low\n1  Chang  19.00        low\n2   Tofu  23.25       high" },
            walkthrough: [
              { lines: [4, 4], md: "In `assign`, a lambda receives the **DataFrame** `d` and returns the new column." },
              { lines: [5, 5], md: "Nested: an outer lambda over `d`, an inner one called per price by `apply`." },
            ],
          },
        },
        {
          type: "transform",
          inputs: [{ type: "dataframe", columns: ["name", "price"], index: [0, 1, 2], rows: [[" chai", 18.0], ["Chang ", 19.0], ["tofu", 23.25]] }],
          op: "df.assign(name=lambda d: ..., price_band=lambda d: ...)",
          opLang: "python",
          output: { type: "dataframe", columns: ["name", "price", "price_band"], index: [0, 1, 2], rows: [["Chai", 18.0, "low"], ["Chang", 19.0, "low"], ["Tofu", 23.25, "high"]], highlight: { cols: [0, 2], tone: "result" } },
          caption: "Before / after of the executed example: `name` cleaned in place, `price_band` added.",
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: the lambda goes into a higher-order function",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A higher-order function calls the lambda per item",
            desc: "Records flow into a higher-order function such as sorted, map, filter or apply. The lambda is passed in as an argument. The higher-order function calls the lambda once for each record and uses the returned value (a sort key, a keep/drop flag, a new value) to build the result.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "data", label: "Records", shape: "db" },
              { id: "fn", label: "lambda r: r[\"amount\"]", tone: "definition", shape: "pill" },
              { id: "hof", label: "sorted, map, filter or apply", sub: "higher-order function", tone: "advanced" },
              { id: "result", label: "Result", tone: "result" },
            ],
            edges: [
              { from: "data", to: "hof" },
              { from: "fn", to: "hof", label: "passed as an argument" },
              { from: "hof", to: "fn", label: "called once per item", style: "dashed" },
              { from: "hof", to: "result" },
            ],
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: keep the latest record per key",
      kicker: "6",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Dedup by updated_at",
            lang: "python",
            code: "records = [\n    {\"id\": 1, \"updated_at\": \"2024-01-01\", \"status\": \"new\"},\n    {\"id\": 1, \"updated_at\": \"2024-02-01\", \"status\": \"shipped\"},\n    {\"id\": 2, \"updated_at\": \"2024-01-15\", \"status\": \"new\"},\n]\nlatest = {}\nfor r in sorted(records, key=lambda r: r[\"updated_at\"]):\n    latest[r[\"id\"]] = r\nprint(list(latest.values()))",
            run: "cpython",
            output: { kind: "text", text: "[{'id': 1, 'updated_at': '2024-02-01', 'status': 'shipped'}, {'id': 2, 'updated_at': '2024-01-15', 'status': 'new'}]" },
            walkthrough: [
              { lines: [7, 7], md: "Sort oldest → newest by the ISO date string (ISO strings sort chronologically)." },
              { lines: [8, 8], md: "Later rows overwrite earlier ones for the same `id`: the last write is the newest." },
            ],
          },
        },
        {
          type: "trace",
          code: "records = [\n    {\"id\": 1, \"updated_at\": \"2024-01-01\", \"status\": \"new\"},\n    {\"id\": 1, \"updated_at\": \"2024-02-01\", \"status\": \"shipped\"},\n    {\"id\": 2, \"updated_at\": \"2024-01-15\", \"status\": \"new\"},\n]\nlatest = {}\nfor r in sorted(records, key=lambda r: r[\"updated_at\"]):\n    latest[r[\"id\"]] = r\nprint(list(latest.values()))",
          steps: [
            { line: 7, vars: { r: "id 1, 2024-01-01, new" }, note: "`sorted` already ordered the rows by `updated_at`." },
            { line: 8, vars: { latest: "{1: new}" } },
            { line: 7, vars: { r: "id 2, 2024-01-15, new" } },
            { line: 8, vars: { latest: "{1: new, 2: new}" } },
            { line: 7, vars: { r: "id 1, 2024-02-01, shipped" } },
            { line: 8, vars: { latest: "{1: shipped, 2: new}" }, note: "Key 1 is overwritten but keeps its first position in the dict." },
          ],
          caption: "Loop trace: the dict ends with one (latest) record per id, as in the printed output.",
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and performance",
      kicker: "7",
      tone: "warning",
      layout: "wide",
      covers: ["Common mistakes", "Performance and best practices"],
      blocks: [
        {
          type: "comparison",
          title: "Reach for something clearer than a lambda",
          columns: [{ title: "Avoid", tone: "warning" }, { title: "Prefer", tone: "result" }],
          rows: [
            { label: "Named function", cells: ["`f = lambda x: ...`", "`def f(x): ...`"], verdict: "good" },
            { label: "Loop closures", cells: ["`lambda: i` in a loop (late binding)", "`lambda i=i: i`"], verdict: "good" },
            { label: "Sort keys", cells: ["`key=lambda w: len(w)`", "`key=len`, `operator.itemgetter`"], verdict: "good" },
            { label: "Pandas", cells: ["row-wise `df.apply(lambda ...)`", "vectorised `.str`, `np.where`"], verdict: "good" },
            { label: "map / filter", cells: ["`map(lambda ...)`, `filter(lambda ...)`", "a comprehension"], verdict: "good" },
            { label: "Conditionals", cells: ["unreadable one-liners", "a named `def` with `if`"], verdict: "good" },
          ],
          note: "Built-ins and vectorised methods are faster **and** clearer than a wrapping lambda.",
        },
        {
          type: "example",
          example: {
            title: "Vectorised instead of apply(lambda)",
            lang: "python",
            code: "import numpy as np\nimport pandas as pd\n\ndf = pd.DataFrame({\"name\": [\" chai\", \"Chang \", \"tofu\"], \"price\": [18.0, 19.0, 23.25]})\nslow = df[\"price\"].apply(lambda p: \"high\" if p > 20 else \"low\")  # one Python call per row\nfast = np.where(df[\"price\"] > 20, \"high\", \"low\")                   # one vectorised comparison\nprint(list(slow), fast.tolist(), bool((slow == fast).all()))\nprint(df[\"name\"].str.strip().str.title().tolist())                 # .str methods, no lambda",
            run: "cpython",
            output: { kind: "text", text: "['low', 'low', 'high'] ['low', 'low', 'high'] True\n['Chai', 'Chang', 'Tofu']" },
            walkthrough: [
              { lines: [5, 5], md: "`apply` calls the Python lambda once per row." },
              { lines: [6, 6], md: "`np.where` does one vectorised comparison over the whole column; same labels." },
              { lines: [8, 8], md: "`.str` methods replace a per-row string lambda." },
            ],
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "8",
      covers: [
        "Exercises",
        "Interview questions",
        "What is the difference between lambda and def?",
        "What is late binding in closures?",
        "Why avoid df.apply with a lambda?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Sort `[\"bb\", \"a\", \"ccc\"]` by length.", md: "`sorted(words, key=lambda w: len(w))` or simply `key=len` (run in section 2)." },
            { title: "What does `[lambda: i for i in range(3)][0]()` return?", md: "`2`: late binding. Fix with `lambda i=i: i`." },
            { title: "lambda vs def?", md: "A lambda is a single anonymous expression; `def` creates a named function with statements, docstrings and better tracebacks." },
            { title: "Late binding in closures?", md: "Captured variables are looked up when the function runs, not when it is created, so loop lambdas all see the last value." },
            { title: "Why avoid `df.apply` with a lambda?", md: "It calls Python once per row; vectorised operations run in C and are often 10-100x faster (the source's estimate)." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`lambda args: expr` - one expression only.",
    "Great for `key=` arguments.",
    "`operator.itemgetter` and built-ins are often better.",
    "Watch late binding; use default args.",
    "Vectorise instead of `apply(lambda)` in pandas.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn as the higher-order function diagram in section 5." }],
});
