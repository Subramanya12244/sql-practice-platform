import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/python/python-fundamentals.md (/notes/python-fundamentals). Converter D1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:python-fundamentals",
  sourceHash: "a1378d697045",
  title: "Python fundamentals: the small core you need",
  summary: "Python compiles to bytecode and runs top to bottom, blocks are indentation, names are bound to objects at run time, and a main() entry point behind the __name__ guard keeps scripts importable.",
  author: "D1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H1", notes: ["Read source and note side by side in full: definition, 4 how-it-works steps, the python3 run/version line, 4 mistakes, 4 best practices, 3 exercises and 4 interview answers match the source; Quick revision carried into takeaways word for word.", "All 5 source code blocks checked: 4 verbatim; Mermaid (index 3) redrawn as the section 5 flow with the same 4 nodes and 3 edges.", "Ran all 4 cpython examples with .venv-daily python -I: outputs match. These are correct: -7 // 2 = -4, round(2.675, 2) = 2.67 with the float-representation explanation, the __main__ name, and the practical loop trace values (10.5, 17.75, rejected=1).", "Visual: screenshots OK; no defects caused by the content."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Python", md: "An **interpreted, dynamically typed** language. Code runs **top to bottom**, blocks are defined by **indentation**, and **everything** (numbers, functions, modules) **is an object**." },
        { type: "prose", md: "The **glue language** of data engineering: Airflow DAGs, PySpark jobs, dbt macros' helpers and most ETL scripts are Python. A small core is enough to be productive." },
        {
          type: "bullets", style: "check",
          items: [
            "Pipelines are mostly **read records, clean them, write them**: plain Python handles that.",
            "Interviews often start with a small Python task: **parse, count, deduplicate**.",
            "Every later tool (pandas, Airflow, PySpark) **assumes these basics**.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: source → bytecode → objects",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "python3 script.py: compile, then run statement by statement",
            desc: "The interpreter compiles the .py file to bytecode, then the CPython virtual machine runs the statements in order, binding names to objects at run time. The block under if __name__ == \"__main__\" runs only when the file is executed directly.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "script.py", sub: "source text", shape: "note" },
              { id: "bc", label: "bytecode", sub: "compiled first", tone: "definition" },
              { id: "vm", label: "CPython VM", sub: "runs statements in order" },
              { id: "guard", label: "__name__ == \"__main__\"?", shape: "diamond" },
              { id: "main", label: "main() runs", sub: "executed directly", tone: "result" },
              { id: "skip", label: "main() skipped", sub: "file was imported", tone: "warning" },
            ],
            edges: [
              { from: "src", to: "bc", label: "compile" },
              { from: "bc", to: "vm", label: "interpret" },
              { from: "vm", to: "guard", label: "reaches the guard" },
              { from: "guard", to: "main", label: "yes" },
              { from: "guard", to: "skip", label: "no" },
            ],
          },
        },
        {
          type: "trace",
          code: "x = 5\nx = \"five\"",
          steps: [
            { line: 1, vars: { x: "→ int object 5" }, note: "The name `x` is bound to an `int` object." },
            { line: 2, vars: { x: "→ str object 'five'" }, note: "Same name, rebound to a `str`: **types belong to objects, not names**." },
          ],
          caption: "Dynamic typing: a name is a label you can move to any object.",
        },
        {
          type: "example",
          example: {
            title: "Rebinding, floor division, the __name__ guard",
            lang: "python",
            code: "x = 5\nprint(type(x).__name__)\nx = \"five\"            # same name, new object of another type\nprint(type(x).__name__)\n\nprint(7 // 2, -7 // 2)            # floor division rounds toward -infinity\nprint(len(\"extract transform load\".split()))\nprint(__name__)                   # \"__main__\" when run directly",
            run: "cpython",
            output: { kind: "text", text: "int\nstr\n3 -4\n3\n__main__" },
            walkthrough: [
              { lines: [1, 4], md: "`type()` reports the object's type; it changes when the name is rebound." },
              { lines: [6, 7], md: "Exercises 1 and 2: `-7 // 2` is `-4`, not `-3`." },
              { lines: [8, 8], md: "Run directly, the module's name is `__main__`; imported, it would be the module name." },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: the shape of a script",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "# comment\nimport module_name\n\ndef main() -> None:\n    value = expression\n    if condition:\n        do_something()   # 4-space indent marks the block\n\nif __name__ == \"__main__\":\n    main()",
          annotations: [
            { line: 1, note: "`#` starts a comment." },
            { line: 4, note: "A function with a return type hint." },
            { line: 7, note: "4-space indent marks the block: no braces." },
            { line: 9, note: "Entry-point guard: runs only when executed directly." },
          ],
        },
        { type: "callout", tone: "tip", md: "Run a script with `python3 script.py`; check the version with `python3 --version`." },
      ],
    },
    {
      id: "examples",
      heading: "Examples: built-ins, f-strings, division",
      kicker: "4",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Expressions, built-ins and f-strings",
            lang: "python",
            code: "rows = [\"alfki,4\", \"anatr,0\", \"bonap,7\"]\ntotal = 0\nfor row in rows:\n    customer, orders = row.split(\",\")\n    total += int(orders)\nprint(f\"customers={len(rows)} orders={total}\")\nprint(max(rows, key=lambda r: int(r.split(\",\")[1])))",
            run: "cpython",
            output: { kind: "text", text: "customers=3 orders=11\nbonap,7" },
            walkthrough: [
              { lines: [3, 5], md: "Tuple unpacking from `split`; `int()` casts the text count." },
              { lines: [6, 6], md: "f-string: expressions inside `{}`." },
              { lines: [7, 7], md: "`max` with a `key` function: compares the order counts, returns the whole row." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Integer vs float division and rounding",
            lang: "python",
            code: "print(7 / 2, 7 // 2, 7 % 2, round(2.675, 2), 2 ** 10)",
            run: "cpython",
            output: { kind: "text", text: "3.5 3 1 2.67 1024" },
            walkthrough: [
              { lines: [1, 1], md: "`/` true division, `//` floor, `%` remainder, `**` power. `round(2.675, 2)` gives `2.67`: 2.675 cannot be stored exactly as a float." },
            ],
          },
        },
        {
          type: "comparison",
          title: "Arithmetic operators (values from the run above)",
          columns: [{ title: "Expression" }, { title: "Result" }, { title: "Meaning" }],
          rows: [
            { label: "`/`", cells: ["`7 / 2`", "`3.5`", "true division: always a float"] },
            { label: "`//`", cells: ["`7 // 2`", "`3`", "floor division (toward −∞)"] },
            { label: "`%`", cells: ["`7 % 2`", "`1`", "remainder"] },
            { label: "`round`", cells: ["`round(2.675, 2)`", "`2.67`", "float representation, not 2.68"], verdict: "bad" },
            { label: "`**`", cells: ["`2 ** 10`", "`1024`", "power"] },
          ],
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: read, transform, write",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A typical script: source → read → clean → write",
            desc: "A source file or API is read into records, the records are cleaned and transformed in memory, and the result is written to a target.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "Source file or API", shape: "db" },
              { id: "read", label: "Read records" },
              { id: "clean", label: "Clean and transform", sub: "in memory", tone: "definition" },
              { id: "write", label: "Write to target", shape: "db", tone: "result" },
            ],
            edges: [
              { from: "src", to: "read" },
              { from: "read", to: "clean" },
              { from: "clean", to: "write" },
            ],
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: a tiny pipeline with main()",
      kicker: "6",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "trace",
          code: "for line in RAW:\n    order_id, amount = line.strip().split(\",\")\n    if not amount:\n        bad += 1\n        continue\n    good += float(amount)",
          steps: [
            { line: 2, vars: { order_id: "'1'", amount: "'10.5'", good: "0.0", bad: "0" } },
            { line: 6, vars: { good: "10.5", bad: "0" } },
            { line: 2, vars: { order_id: "'2'", amount: "''", good: "10.5", bad: "0" }, note: "Empty string is falsy." },
            { line: 4, vars: { good: "10.5", bad: "1" }, note: "Rejected; `continue` skips the sum." },
            { line: 2, vars: { order_id: "'3'", amount: "'7.25'", good: "10.5", bad: "1" } },
            { line: 6, vars: { good: "17.75", bad: "1" }, note: "Printed as `revenue=17.75 rejected=1`." },
          ],
          caption: "The loop in `main()` after the header is skipped.",
        },
        {
          type: "example",
          example: {
            title: "Read, validate, sum, report",
            lang: "python",
            code: "import io\n\nRAW = io.StringIO(\"order_id,amount\\n1,10.5\\n2,\\n3,7.25\\n\")\n\ndef main() -> None:\n    next(RAW)  # skip header\n    good, bad = 0.0, 0\n    for line in RAW:\n        order_id, amount = line.strip().split(\",\")\n        if not amount:\n            bad += 1\n            continue\n        good += float(amount)\n    print(f\"revenue={good:.2f} rejected={bad}\")\n\nif __name__ == \"__main__\":\n    main()",
            run: "cpython",
            output: { kind: "text", text: "revenue=17.75 rejected=1" },
            walkthrough: [
              { lines: [3, 3], md: "`io.StringIO` behaves like an open text file." },
              { lines: [6, 6], md: "`next()` consumes the header line." },
              { lines: [10, 12], md: "Missing amount: count it as rejected and move on." },
              { lines: [14, 14], md: "`:.2f` formats to two decimals." },
              { lines: [16, 17], md: "Guard: importing this file would not run the pipeline." },
            ],
          },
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
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "python", code: "pages = total / per_page    # 3.5, a float" }, { type: "code", lang: "python", code: "run_pipeline()   # at module level: runs on import" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "python", code: "pages = total // per_page   # int when both are ints" }, { type: "code", lang: "python", code: "if __name__ == \"__main__\": main()" }] },
          verdict: "`/` always gives a float; module-level code runs at import time.",
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Mixing tabs and spaces: **`IndentationError`**.",
            "Using `/` and expecting an integer.",
            "Running code at import time instead of under `if __name__ == \"__main__\":`.",
            "Relying on `python` meaning Python 3: use `python3` or a virtual environment.",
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
            { title: "Use built-ins", md: "`sum`, `max`, `sorted` run in C.", tone: "result" },
            { title: "Stream large inputs line by line", md: "Do not read everything into memory." },
            { title: "Follow PEP 8", md: "4-space indents, `snake_case` names." },
            { title: "Add type hints", md: "They document data shapes and help linters." },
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
        "Is Python compiled or interpreted?",
        "What does `if __name__ == \"__main__\":` do?",
        "What is dynamic typing?",
        "Why is Python popular in data engineering?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Number of words in `\"extract transform load\"`?", md: "`print(len(\"extract transform load\".split()))` prints `3`." },
            { title: "`7 // 2` and `-7 // 2`?", md: "`3` and `-4`: floor division rounds toward negative infinity." },
            { title: "Why `main()` with a `__name__` guard?", md: "So importing the file (for tests or reuse) does not run the pipeline." },
            { title: "Compiled or interpreted?", md: "Both: source is compiled to bytecode, which the CPython virtual machine interprets." },
            { title: "What does the `__name__` guard do?", md: "Runs the block only when the file is executed directly, not when imported." },
            { title: "Dynamic typing?", md: "Types are attached to objects at run time; a name can be rebound to an object of another type." },
            { title: "Why Python in data engineering?", md: "Readable syntax, a huge ecosystem (pandas, PySpark, Airflow, DB drivers), easy glue between systems." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Indentation defines blocks.",
    "`/` is true division, `//` floor division.",
    "f-strings: `f\"{value:.2f}\"`.",
    "Guard entry points with `__name__ == \"__main__\"`.",
    "Prefer built-ins and streaming for big data.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn as the read → transform → write diagram in section 5." }],
});
