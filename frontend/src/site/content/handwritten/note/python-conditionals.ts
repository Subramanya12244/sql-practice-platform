import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/python/python-conditionals.md (/notes/python-conditionals). Converter D1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:python-conditionals",
  sourceHash: "810a4953b874",
  title: "Conditionals: Python's version of SQL CASE",
  summary: "if / elif / else run the first block whose condition is truthy; the conditional expression, match, truthiness and short-circuiting and/or drive validation, routing and derived columns.",
  author: "D1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H1", notes: ["Content: all source headings + 3 interview ### taught; definition (first truthy branch, expression form, match 3.10+), short-circuit returning operands, falsy list, validation rules and best practices match the source; truthiness-table additions (\" \", \"0\", [0] truthy; () falsy) are correct. Syntax block verbatim with correct annotation lines; Examples and Practical example verbatim as cpython examples, outputs run and matching ('default  True' double space explained correctly). Added truthiness/or-chain/dict example run and matches. bucket() flow branches match the code; Mermaid routing (yes/fixable/no, fix->load) redrawn with same nodes and edges. Takeaways = Quick revision verbatim (5/5).", "Visual: screenshots legible in light/dark at 1280 and 390; contrast flag on code annotation icons is the known engine defect. PDF 8 pages, no issues."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Conditionals", md: "`if` / `elif` / `else` run **the first block whose condition is truthy**. `x if cond else y` is the **expression** form. Python **3.10+** adds `match`." },
        {
          type: "comparison",
          title: "Same idea, two languages",
          columns: [{ title: "SQL" }, { title: "Python", tone: "result" }],
          rows: [
            { label: "Multi-branch", cells: ["`CASE WHEN ... THEN ... ELSE ... END`", "`if / elif / else`"] },
            { label: "Inline value", cells: ["`CASE WHEN amount > 100 THEN 'big' ELSE 'small' END`", "`\"big\" if amount > 100 else \"small\"`"] },
            { label: "Value lookup", cells: ["join to a mapping table", "`MAP.get(code, \"other\")`"] },
          ],
          note: "Validation rules, record routing and derived columns are all conditionals.",
        },
        {
          type: "bullets", style: "check",
          items: [
            "**Data quality checks** decide whether a row is loaded, fixed or rejected.",
            "**Truthiness quirks** (`0`, `\"\"`, `[]` are false) cause silent bugs.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: top to bottom, truthy wins",
      kicker: "2",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Each condition is evaluated top to bottom", md: "The first truthy one runs; the rest are skipped." },
            { title: "`and` / `or` short-circuit", md: "They stop as soon as the answer is known and **return one of their operands**, not necessarily a bool." },
            { title: "Falsy values", md: "`False`, `None`, `0`, `0.0`, `\"\"`, empty containers. **All else is truthy.**", tone: "warning" },
          ],
        },
        {
          type: "comparison",
          title: "Truthiness table",
          columns: [{ title: "Falsy", tone: "warning" }, { title: "Truthy", tone: "result" }],
          rows: [
            { label: "Booleans / None", cells: ["`False`, `None`", "`True`"] },
            { label: "Numbers", cells: ["`0`, `0.0`", "`5`, `-1`, `0.1`"] },
            { label: "Strings", cells: ["`\"\"`", "`\"x\"`, `\" \"`, `\"0\"`"] },
            { label: "Containers", cells: ["`[]`, `{}`, `set()`, `()`", "`[0]`, `{\"a\": 1}`"] },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "None or 0 or \"x\": or returns the first truthy operand",
            desc: "Python evaluates None (falsy, move on), then 0 (falsy, move on), then \"x\" (truthy), and returns \"x\" itself without converting it to True.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "n", label: "None", sub: "falsy: try next", tone: "warning" },
              { id: "z", label: "0", sub: "falsy: try next", tone: "warning" },
              { id: "x", label: "\"x\"", sub: "truthy: stop", tone: "result" },
              { id: "out", label: "returns \"x\"", sub: "the operand, not True", shape: "pill", tone: "result" },
            ],
            edges: [
              { from: "n", to: "z", label: "or" },
              { from: "z", to: "x", label: "or" },
              { from: "x", to: "out" },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: statement, expression, match",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "if condition:\n    ...\nelif other_condition:\n    ...\nelse:\n    ...\n\nlabel = \"big\" if amount > 100 else \"small\"\n\nmatch status:            # Python 3.10+\n    case \"shipped\": ...\n    case _: ...",
          annotations: [
            { line: 3, note: "Any number of `elif`s; checked only if earlier ones were falsy." },
            { line: 5, note: "Optional catch-all." },
            { line: 8, note: "Conditional **expression**: produces a value." },
            { line: 10, note: "`match` needs Python 3.10+ (syntax error on 3.9).", tone: "warning" },
            { line: 12, note: "`case _` = wildcard default." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: bucketing amounts",
      kicker: "4",
      covers: ["Examples"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "bucket(amount): first matching branch returns",
            desc: "None returns unknown; otherwise 1000 or more returns large; otherwise 100 or more returns medium; anything else falls through to small. Order matters: the >= 1000 test must come before >= 100.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "in", label: "amount", shape: "pill" },
              { id: "c1", label: "amount is None?", shape: "diamond" },
              { id: "c2", label: "amount >= 1000?", shape: "diamond" },
              { id: "c3", label: "amount >= 100?", shape: "diamond" },
              { id: "unk", label: "\"unknown\"", sub: "None", tone: "warning" },
              { id: "lg", label: "\"large\"", sub: "5000", tone: "result" },
              { id: "md", label: "\"medium\"", sub: "250", tone: "result" },
              { id: "sm", label: "\"small\"", sub: "50", tone: "result" },
            ],
            edges: [
              { from: "in", to: "c1" },
              { from: "c1", to: "unk", label: "yes" },
              { from: "c1", to: "c2", label: "no" },
              { from: "c2", to: "lg", label: "yes" },
              { from: "c2", to: "c3", label: "no" },
              { from: "c3", to: "md", label: "yes" },
              { from: "c3", to: "sm", label: "no" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "bucket(), or-defaults, and chained comparisons",
            lang: "python",
            code: "def bucket(amount):\n    if amount is None:\n        return \"unknown\"\n    elif amount >= 1000:\n        return \"large\"\n    elif amount >= 100:\n        return \"medium\"\n    return \"small\"\n\nprint([bucket(a) for a in [None, 50, 250, 5000]])\nprint(0 or \"default\", \"\" and \"x\", 0 < 5 <= 10)",
            run: "cpython",
            output: { kind: "text", text: "['unknown', 'small', 'medium', 'large']\ndefault  True" },
            walkthrough: [
              { lines: [2, 3], md: "Guard for missing values first, with `is None`." },
              { lines: [4, 8], md: "Largest threshold first; the final `return` is the else." },
              { lines: [11, 11], md: "`0 or \"default\"` → `default`; `\"\" and \"x\"` → `\"\"` (prints as nothing, hence the double space); `0 < 5 <= 10` chains to `True`." },
            ],
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: route each record",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        { type: "prose", md: "Route each record to an outcome based on rules." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Record routing: load, fix with a default, or reject",
            desc: "An incoming record is checked. If it passes it goes to the load table; if it is fixable a default is applied and it is then loaded; if not, the file is rejected.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "rec", label: "Incoming record", shape: "pill" },
              { id: "valid", label: "Passes checks?", shape: "diamond" },
              { id: "fix", label: "Apply default", tone: "warning" },
              { id: "load", label: "Load table", shape: "db", tone: "result" },
              { id: "reject", label: "Reject file", tone: "warning" },
            ],
            edges: [
              { from: "rec", to: "valid" },
              { from: "valid", to: "load", label: "yes" },
              { from: "valid", to: "fix", label: "fixable" },
              { from: "valid", to: "reject", label: "no" },
              { from: "fix", to: "load" },
            ],
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: row validation",
      kicker: "6",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Collect every rule a row breaks",
            lang: "python",
            code: "def validate(row):\n    errors = []\n    if not row.get(\"order_id\"):\n        errors.append(\"missing order_id\")\n    qty = row.get(\"quantity\")\n    if qty is None or qty <= 0:\n        errors.append(\"quantity must be positive\")\n    if row.get(\"discount\", 0) > 0.25:\n        errors.append(\"discount too high\")\n    return errors\n\nrows = [\n    {\"order_id\": 10248, \"quantity\": 12, \"discount\": 0.0},\n    {\"order_id\": None, \"quantity\": 0},\n    {\"order_id\": 10249, \"quantity\": 5, \"discount\": 0.5},\n]\nfor r in rows:\n    errs = validate(r)\n    print(\"OK\" if not errs else f\"REJECT {errs}\")",
            run: "cpython",
            output: { kind: "text", text: "OK\nREJECT ['missing order_id', 'quantity must be positive']\nREJECT ['discount too high']" },
            walkthrough: [
              { lines: [3, 4], md: "`not row.get(...)`: missing **or** `None` order id." },
              { lines: [5, 7], md: "`is None` first, so `qty <= 0` never compares `None`; `or` short-circuits." },
              { lines: [8, 9], md: "`.get(\"discount\", 0)` defaults a missing discount." },
              { lines: [19, 19], md: "An empty error list is falsy, so `not errs` means OK." },
            ],
          },
        },
        {
          type: "table",
          columns: ["row", "order_id check", "quantity check", "discount check", "result"],
          rows: [
            ["10248, qty 12, disc 0.0", "ok", "ok", "ok", "OK"],
            ["None, qty 0", "**missing**", "**not positive**", "ok (default 0)", "REJECT ×2"],
            ["10249, qty 5, disc 0.5", "ok", "ok", "**> 0.25**", "REJECT ×1"],
          ],
          highlightCols: [4],
          caption: "Which rule fired for each row (matches the real output above).",
        },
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
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "python", code: "if qty:              # 0 counts as missing" }, { type: "code", lang: "python", code: "if x == None:" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "python", code: "if qty is not None:  # 0 is a real value" }, { type: "code", lang: "python", code: "if x is None:" }] },
          verdict: "Truthiness treats `0` and `\"\"` as missing; test identity with `is None`.",
        },
        {
          type: "example",
          example: {
            title: "Truthiness bug, or-chain, dict instead of elif",
            lang: "python",
            code: "for qty in [0, 3, None]:\n    truthy = \"present\" if qty else \"missing\"\n    explicit = \"present\" if qty is not None else \"missing\"\n    print(qty, truthy, explicit)\n\nprint(None or 0 or \"x\")\n\nSTATUS = {\"S\": \"shipped\", \"P\": \"pending\"}\nprint(STATUS.get(\"S\", \"other\"), STATUS.get(\"Z\", \"other\"))",
            run: "cpython",
            output: { kind: "text", text: "0 missing present\n3 present present\nNone missing missing\nx\nshipped other" },
            walkthrough: [
              { lines: [1, 4], md: "`if qty` calls 0 missing; `is not None` gets it right." },
              { lines: [6, 6], md: "Exercise 1: `or` returns the first truthy operand." },
              { lines: [8, 9], md: "A dict lookup with a default replaces a value-to-value `elif` chain." },
            ],
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Truthiness checks where `0` or `\"\"` are valid values.",
            "`if x == None` instead of `if x is None`.",
            "Long `elif` chains that a dict lookup would replace.",
            "Using `match` on Python 3.9 (**syntax error**).",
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
          type: "steps",
          items: [
            { title: "Cheapest, most selective checks first", md: "`and` short-circuits: later checks are skipped once one is false." },
            { title: "Dict instead of value-to-value `elif` chains", md: "`MAP.get(code, \"other\")`." },
            { title: "Return early (guard clauses)", md: "Keeps nesting shallow, as `bucket()` does with `None`.", tone: "result" },
          ],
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
        "Which values are falsy in Python?",
        "What does `a or b` return?",
        "What is the Python equivalent of SQL CASE?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What does `None or 0 or \"x\"` return?", md: "`\"x\"`: `or` returns the first truthy operand." },
            { title: "Why is `if qty:` wrong for \"quantity is present\"?", md: "It treats `0` as missing. Use `if qty is not None:`." },
            { title: "Which values are falsy?", md: "`False`, `None`, zero numbers, empty strings and empty containers." },
            { title: "What does `a or b` return?", md: "`a` if `a` is truthy, otherwise `b`: not necessarily a bool." },
            { title: "Python equivalent of SQL CASE?", md: "`if/elif/else`, the conditional expression, or a dict lookup; in pandas, `np.select` or `np.where`." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "First truthy branch wins.",
    "`x if c else y` for expressions.",
    "Use `is None` for missing values.",
    "`and`/`or` short-circuit and return operands.",
    "Dict lookups beat long `elif` chains.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn as the record-routing diagram in section 5 with the same nodes and edges." }],
});
