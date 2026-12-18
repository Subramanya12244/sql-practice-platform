import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/python/python-comprehensions.md (/notes/python-comprehensions). Converter D1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:python-comprehensions",
  sourceHash: "f95e0e7e14a3",
  title: "Comprehensions: filter + map in one expression",
  summary: "List, dict and set comprehensions build a new collection from an iterable in one expression; generator expressions do the same lazily, one item at a time.",
  author: "D1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H1", notes: ["Content: all source headings + 4 interview ### taught; definition, 4-step how-it-works, nested-for order, filter vs value choice, dedupe-by-key, performance advice and all 5 common mistakes (bullets + compare) match the source. Syntax block verbatim; Examples and Practical example verbatim as cpython examples, outputs run and matching (195.5; {1: {...10.5}}); added examples (loop vs comprehension, nested loop, generator consumed twice -> 14 then 0) run and match. Exercise-1 trace values correct. Mermaid source->if->expression->collection redrawn with same nodes plus a generator branch (documented). Takeaways = Quick revision verbatim (6/6).", "Visual: screenshots legible in light/dark at 1280 and 390; contrast flag on code annotation icons is the known engine defect. PDF 9 pages, no issues."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Comprehension", md: "Builds a **new list, dict or set** from an iterable: `[expr for item in iterable if condition]`. A **generator expression** uses parentheses and **yields items lazily** instead of building the whole collection." },
        {
          type: "example",
          example: {
            title: "Loop with append vs comprehension",
            lang: "python",
            code: "orders = [{\"id\": 1, \"amount\": 120.0}, {\"id\": 2, \"amount\": 0.0}, {\"id\": 3, \"amount\": 75.5}]\n\nids = []\nfor o in orders:\n    if o[\"amount\"] > 0:\n        ids.append(o[\"id\"])\n\nnon_zero_ids = [o[\"id\"] for o in orders if o[\"amount\"] > 0]\nprint(ids, non_zero_ids, ids == non_zero_ids)",
            run: "cpython",
            output: { kind: "text", text: "[1, 3] [1, 3] True" },
            walkthrough: [
              { lines: [3, 6], md: "The loop: create, iterate, filter, `append`." },
              { lines: [8, 8], md: "The comprehension: same filter and projection in one expression." },
            ],
          },
        },
        {
          type: "bullets", style: "check",
          items: [
            "Shorter than the equivalent loop, and **usually faster**.",
            "**Dict comprehensions** build lookup tables (id → record) in one line.",
            "**Generator expressions** stream large files without loading them into memory.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works",
      kicker: "2",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Iterate over the source" },
            { title: "Optional `if` filters each item", tone: "warning" },
            { title: "Evaluate the left-hand expression for each kept item" },
            { title: "Collect into list / dict / set, or yield one at a time (generator)", tone: "result" },
          ],
        },
        {
          type: "trace",
          code: "nums = [1, 2, 3, 4, 5, 6]\nsquares = [n * n for n in nums if n % 2 == 0]",
          steps: [
            { line: 2, vars: { n: "1", result: "[]" }, note: "`1 % 2 == 0` is False: filtered out." },
            { line: 2, vars: { n: "2", result: "[4]" }, note: "Kept: `2 * 2` appended." },
            { line: 2, vars: { n: "3", result: "[4]" } },
            { line: 2, vars: { n: "4", result: "[4, 16]" } },
            { line: 2, vars: { n: "5", result: "[4, 16]" } },
            { line: 2, vars: { n: "6", result: "[4, 16, 36]" } },
            { line: 2, vars: { squares: "[4, 16, 36]" }, note: "The finished list is bound to `squares`." },
          ],
          caption: "Exercise 1 traced: filter on the right, expression on the left (result `[4, 16, 36]`, as given in the printed answer).",
        },
        { type: "margin", tone: "definition", md: "Nested `for` clauses run **left to right**, like nested loops: the first `for` is the outer loop." },
        {
          type: "example",
          example: {
            title: "A nested comprehension is a nested loop, outer first",
            lang: "python",
            code: "batches = [[1, 2], [3], [4, 5]]\nflat = []\nfor batch in batches:        # outer for: first clause\n    for x in batch:          # inner for: second clause\n        flat.append(x)\nprint(flat)\nprint([x for batch in batches for x in batch])",
            run: "cpython",
            output: { kind: "text", text: "[1, 2, 3, 4, 5]\n[1, 2, 3, 4, 5]" },
            walkthrough: [
              { lines: [3, 5], md: "Outer loop over batches, inner loop over items." },
              { lines: [7, 7], md: "Same clause order in the comprehension: `for batch ...` then `for x in batch`." },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: seven shapes",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "[expr for x in iterable]                     # list\n[expr for x in iterable if cond]             # filter\n[a if cond else b for x in iterable]         # conditional value (not a filter)\n{key: value for x in iterable}               # dict\n{expr for x in iterable}                     # set\n(expr for x in iterable)                     # generator, lazy\n[y for row in rows for y in row]             # flatten: outer loop first",
          annotations: [
            { line: 2, note: "Trailing `if` **filters**." },
            { line: 3, note: "`if/else` **before** `for` **chooses a value**; nothing is dropped.", tone: "warning" },
            { line: 4, note: "Braces + `key: value` = dict." },
            { line: 6, note: "Parentheses = lazy generator." },
            { line: 7, note: "Outer loop first." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples on order records",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["id", "customer", "amount"], rows: [[1, "ALFKI", 120.0], [2, "ANATR", 0.0], [3, "ALFKI", 75.5]], highlightRows: [1] }],
          op: "[o[\"id\"] for o in orders if o[\"amount\"] > 0]",
          opLang: "python",
          output: { type: "array", name: "non_zero_ids", values: [1, 3] },
          caption: "Filter drops the 0.0 order, the expression projects `id`.",
        },
        {
          type: "example",
          example: {
            title: "Filter, lookup table, distinct set, value choice, flatten, generator",
            lang: "python",
            code: "orders = [\n    {\"id\": 1, \"customer\": \"ALFKI\", \"amount\": 120.0},\n    {\"id\": 2, \"customer\": \"ANATR\", \"amount\": 0.0},\n    {\"id\": 3, \"customer\": \"ALFKI\", \"amount\": 75.5},\n]\n\n# filter and project\nnon_zero_ids = [o[\"id\"] for o in orders if o[\"amount\"] > 0]\nprint(non_zero_ids)                     # [1, 3]\n\n# lookup table: id -> order\nby_id = {o[\"id\"]: o for o in orders}\nprint(by_id[3][\"customer\"])             # ALFKI\n\n# distinct customers\ncustomers = {o[\"customer\"] for o in orders}\nprint(sorted(customers))                # ['ALFKI', 'ANATR']\n\n# conditional value\nlabels = [\"paid\" if o[\"amount\"] > 0 else \"free\" for o in orders]\nprint(labels)\n\n# flatten a list of batches\nbatches = [[1, 2], [3], [4, 5]]\nprint([x for batch in batches for x in batch])\n\n# generator: sum without building a list\nprint(sum(o[\"amount\"] for o in orders))",
            run: "cpython",
            output: { kind: "text", text: "[1, 3]\nALFKI\n['ALFKI', 'ANATR']\n['paid', 'free', 'paid']\n[1, 2, 3, 4, 5]\n195.5" },
            walkthrough: [
              { lines: [8, 9], md: "List comprehension: filter + project." },
              { lines: [12, 13], md: "Dict comprehension: `id → order` lookup table." },
              { lines: [16, 17], md: "Set comprehension: distinct customers (sorted for stable printing)." },
              { lines: [20, 21], md: "Conditional value: every order kept, label chosen." },
              { lines: [24, 25], md: "Flatten: outer `for batch`, inner `for x`." },
              { lines: [28, 28], md: "Generator inside `sum`: no intermediate list." },
            ],
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: a filter followed by a map",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Source → if clause → expression → collection or lazy stream",
            desc: "Source records pass through the if clause (filter); each kept item goes through the expression (map); brackets or braces collect a list, dict or set, while parentheses yield items one at a time.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "source", label: "Source records", sub: "for x in iterable", shape: "db" },
              { id: "filter", label: "if clause", sub: "filter (optional)", shape: "diamond", tone: "warning" },
              { id: "transform", label: "expression", sub: "map", tone: "definition" },
              { id: "result", label: "list / dict / set", sub: "[ ] or { }: built now", tone: "result" },
              { id: "gen", label: "generator", sub: "( ): yields on demand", tone: "advanced" },
            ],
            edges: [
              { from: "source", to: "filter" },
              { from: "filter", to: "transform", label: "kept" },
              { from: "transform", to: "result" },
              { from: "transform", to: "gen", style: "dashed" },
            ],
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: clean raw CSV-like rows",
      kicker: "6",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        { type: "prose", md: "Strip whitespace, drop blank lines, cast types and **dedupe by key**, one comprehension per step." },
        {
          type: "example",
          example: {
            title: "Four comprehensions = a tiny cleaning pipeline",
            lang: "python",
            code: "raw = \"\"\"id,email,amount\n1, ALICE@EXAMPLE.COM ,10.5\n2,bob@example.com,\n,missing@example.com,3\n\n1,alice@example.com,10.5\n\"\"\"\n\nlines = [line for line in raw.splitlines()[1:] if line.strip()]\nrows = [[part.strip() for part in line.split(\",\")] for line in lines]\nvalid = [r for r in rows if r[0] and r[2]]\nclean = {\n    int(r[0]): {\"email\": r[1].lower(), \"amount\": float(r[2])}\n    for r in valid\n}\nprint(clean)    # {1: {'email': 'alice@example.com', 'amount': 10.5}}",
            run: "cpython",
            output: { kind: "text", text: "{1: {'email': 'alice@example.com', 'amount': 10.5}}" },
            walkthrough: [
              { lines: [9, 9], md: "Skip the header (`[1:]`) and blank lines." },
              { lines: [10, 10], md: "Nested comprehension: split each line and strip each part." },
              { lines: [11, 11], md: "Keep rows with an id **and** an amount." },
              { lines: [12, 15], md: "Dict comprehension: cast, lowercase, and dedupe by `id`." },
            ],
          },
        },
        {
          type: "table",
          columns: ["raw line", "step that decides", "fate"],
          rows: [
            ["`1, ALICE@EXAMPLE.COM ,10.5`", "valid", "kept as id 1 (later overwritten)"],
            ["`2,bob@example.com,`", "valid: `r[2]` is empty", "**dropped**"],
            ["`,missing@example.com,3`", "valid: `r[0]` is empty", "**dropped**"],
            ["(blank line)", "lines: `line.strip()` is empty", "**dropped**"],
            ["`1,alice@example.com,10.5`", "clean dict", "**overwrites** id 1"],
          ],
          highlightRows: [4],
          caption: "Why only one entry survives.",
        },
        { type: "callout", tone: "warning", md: "The dict comprehension dedupes by `id`: **later rows overwrite earlier ones** with the same key." },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "7",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Filter vs value choice, and a generator used twice",
            lang: "python",
            code: "xs = [3, -1, 0, 5]\nprint([x for x in xs if x > 0])           # trailing if: filter\nprint([x if x > 0 else 0 for x in xs])    # if/else before for: choose a value\n\ngen = (x * 2 for x in xs)\nprint(sum(gen))\nprint(sum(gen))   # already consumed: nothing left",
            run: "cpython",
            output: { kind: "text", text: "[3, 5]\n[3, 0, 0, 5]\n14\n0" },
            walkthrough: [
              { lines: [2, 2], md: "Trailing `if`: non-positive items disappear." },
              { lines: [3, 3], md: "`a if c else b` before `for`: every item stays, its value is chosen." },
              { lines: [5, 7], md: "A generator can be consumed **only once**: the second `sum` sees no items." },
            ],
          },
        },
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "python", code: "[print(x) for x in xs]" }, { type: "code", lang: "python", code: "total = sum([o[\"amount\"] for o in orders])" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "python", code: "for x in xs: print(x)" }, { type: "code", lang: "python", code: "total = sum(o[\"amount\"] for o in orders)" }] },
          verdict: "No comprehension just for side effects; feed `sum`, `any`, `max` a generator, not a list.",
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Putting `if/else` **after** the `for`: a trailing `if` filters; `a if c else b` before the `for` chooses a value.",
            "**Reversing the order** of nested `for` clauses when flattening.",
            "A **three-level comprehension** nobody can read: use a loop or a helper function.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and best practices",
      kicker: "8",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "comparison",
          title: "Which form for which job",
          columns: [{ title: "Memory" }, { title: "Use for" }],
          rows: [
            { label: "List comprehension", cells: ["holds everything at once", "small/medium results you reuse; avoids repeated `append` lookups"] },
            { label: "Generator expression", cells: ["one item at a time", "large or streamed inputs; `sum`, `any`, `max`"], verdict: "good" },
            { label: "pandas / NumPy", cells: ["vectorised arrays", "numeric work on millions of rows"], verdict: "good" },
          ],
          note: "Keep each comprehension to **one filter and one transformation**.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "9",
      covers: [
        "Exercises",
        "Interview questions",
        "What is the difference between a list comprehension and a generator expression?",
        "How do you filter versus transform conditionally in a comprehension?",
        "How would you dedupe records by key while keeping the last one?",
        "When should you not use a comprehension?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Squares of the even numbers in `[1, 2, 3, 4, 5, 6]`", md: "`[n * n for n in nums if n % 2 == 0]` gives `[4, 16, 36]`." },
            { title: "Invert `{\"a\": 1, \"b\": 2}`", md: "`{v: k for k, v in d.items()}`. Duplicate values collapse to one key." },
            { title: "Count lines longer than 80 chars in a huge file", md: "`sum(1 for line in f if len(line) > 80)`: the generator reads one line at a time." },
            { title: "List comprehension vs generator expression?", md: "The list is built immediately. A generator yields on demand, uses constant memory and can be consumed **only once**." },
            { title: "Filter vs conditional transform?", md: "Trailing `if` filters items out; `a if cond else b` before the `for` keeps every item and chooses its value." },
            { title: "Dedupe by key, keep the last?", md: "`{r[\"id\"]: r for r in rows}`: later rows overwrite earlier ones." },
            { title: "When not to use one?", md: "Several statements, error handling or side effects, or nesting that hurts readability." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`[expr for x in xs if cond]` is filter plus map.",
    "Dict: `{k: v for ...}`; set: `{x for ...}`.",
    "Parentheses give a lazy generator.",
    "Nested `for` clauses read like nested loops, outer first.",
    "`a if c else b` before `for` is a value choice, not a filter.",
    "Prefer generators for `sum`, `any`, `max` on large inputs.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn as the architecture diagram in section 5 (same nodes plus the generator branch)." }],
});
