import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/python/python-functions.md (/notes/python-functions). Converter D1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:python-functions",
  sourceHash: "860cbf9b9aed",
  title: "Functions: small, named, testable building blocks",
  summary: "Define functions with def, bind arguments by position then keyword, collect extras with *args and **kwargs, avoid mutable defaults, resolve names with LEGB, wrap behaviour with decorators and compose pure extract/transform/load steps.",
  author: "D1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H1", notes: ["Read source and note side by side in full: definition, 4 how-it-works rules (binding, defaults once, LEGB, *args/**kwargs), 4 mistakes, 4 best practices, 3 exercises and 4 interview answers match the source; Quick revision carried into takeaways word for word.", "All 5 source code blocks checked: 4 verbatim; Mermaid (index 3) redrawn as the section 5 extract() to transform(rows) to load(rows) flow, with the same 3 nodes and 2 edges.", "Ran all 5 cpython examples with .venv-daily python -I: outputs match. The binding table, the LEGB order, the mutable-default trace (consistent with add.__defaults__ ([1, 2],)) and the decorator wrapping diagram are all correct.", "Visual: screenshots OK. The @retry overlap is a known engine defect. Minor: the long unbreakable sub-label python_callable=transform wraps mid-word in the big-idea diagram; it is still readable, so the note does not fail."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Function", md: "A **named, reusable block** defined with `def`. It takes parameters, may return a value (**else `None`**), and is **itself an object** you can pass around." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "def binds a name to a function object you can pass around",
            desc: "def transform creates a function object and binds the name transform to it. Because it is an object, the same function can be handed to an Airflow task, to pandas apply, or to a decorator.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "name", label: "transform", sub: "a name", shape: "pill", tone: "definition" },
              { id: "obj", label: "function object", sub: "code + defaults + __name__" },
              { id: "af", label: "Airflow task", sub: "python_callable=transform" },
              { id: "pd", label: "pandas apply", sub: "df.apply(transform)" },
              { id: "dec", label: "decorator", sub: "retry(transform)", tone: "advanced" },
            ],
            edges: [
              { from: "name", to: "obj", label: "def binds" },
              { from: "obj", to: "af", label: "passed as value", style: "dashed" },
              { from: "obj", to: "pd", style: "dashed" },
              { from: "obj", to: "dec", style: "dashed" },
            ],
          },
        },
        {
          type: "bullets", style: "check",
          items: [
            "Good pipelines are small named functions: `extract()`, `transform()`, `load()`.",
            "**Pure functions** (output depends only on input) are easy to unit test.",
            "**Defaults and keyword arguments** make config explicit.",
            "**Decorators** add retries, timing or logging without touching the body.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: binding and scope",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "comparison",
          title: "How a call fills `def f(a, b=1, *args, k=2, **kwargs)`",
          columns: [{ title: "Bound from" }, { title: "f(10, 20, 30, 40, k=5, x=6)" }],
          rows: [
            { label: "`a`, `b`", cells: ["positions first (then keyword)", "`a=10`, `b=20`"] },
            { label: "`*args`", cells: ["extra positional → **tuple**", "`(30, 40)`"] },
            { label: "`k`", cells: ["keyword-only (after `*`)", "`5`"] },
            { label: "`**kwargs`", cells: ["extra keyword → **dict**", "`{'x': 6}`"] },
          ],
          note: "Defaults are evaluated **once, at definition time**.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "LEGB: where Python looks up a name",
            desc: "A name is looked up in the Local scope of the running function, then in any Enclosing function, then in the module's Global scope, then in Built-ins. The first scope that has it wins; if none has it, NameError.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "l", label: "Local", sub: "inside inner()", tone: "definition" },
              { id: "e", label: "Enclosing", sub: "outer()'s x = \"enclosing\"", tone: "result" },
              { id: "g", label: "Global", sub: "module x = \"global\"" },
              { id: "b", label: "Built-in", sub: "len, print, int ..." },
              { id: "err", label: "NameError", tone: "warning" },
            ],
            edges: [
              { from: "l", to: "e", label: "not here" },
              { from: "e", to: "g", label: "not here" },
              { from: "g", to: "b", label: "not here" },
              { from: "b", to: "err", label: "not here", style: "dashed" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Argument binding and LEGB lookup",
            lang: "python",
            code: "def f(a, b=1, *args, k=2, **kwargs):\n    return a, b, args, k, kwargs\n\nprint(f(10))\nprint(f(10, 20, 30, 40, k=5, x=6))\n\nx = \"global\"\ndef outer():\n    x = \"enclosing\"\n    def inner():\n        return x        # not local, found in the enclosing function\n    return inner()\nprint(outer(), x, len(\"abc\"))   # len comes from built-ins",
            run: "cpython",
            output: { kind: "text", text: "(10, 1, (), 2, {})\n(10, 20, (30, 40), 5, {'x': 6})\nenclosing global 3" },
            walkthrough: [
              { lines: [4, 5], md: "Defaults fill missing args; extras land in `args` (tuple) and `kwargs` (dict)." },
              { lines: [7, 13], md: "`inner` finds `x` in the **enclosing** scope first; the global `x` is untouched; `len` is a built-in." },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: the full signature",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "def name(pos, /, normal, *args, kw_only=default, **kwargs) -> ReturnType:\n    \"\"\"Docstring.\"\"\"\n    return value",
          annotations: [
            { line: 1, note: "`pos` before `/` is positional-only; `kw_only` after `*args` must be named; `-> ReturnType` is a hint." },
            { line: 2, note: "Docstring: first statement of the body." },
            { line: 3, note: "No `return` → the call returns `None`." },
          ],
        },
        {
          type: "glossary",
          items: [
            { term: "pos, /", md: "positional-only: cannot be passed by name" },
            { term: "normal", md: "by position or by keyword" },
            { term: "*args", md: "extra positional arguments, a tuple" },
            { term: "kw_only=default", md: "keyword-only: callers must write `kw_only=...`" },
            { term: "**kwargs", md: "extra keyword arguments, a dict" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: keyword-only flags, *args/**kwargs, a retry decorator",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Keyword-only flag and variadic arguments",
            lang: "python",
            code: "def clean_name(name: str, *, upper: bool = False) -> str:\n    \"\"\"Trim and collapse whitespace.\"\"\"\n    out = \" \".join(name.split())\n    return out.upper() if upper else out\n\ndef summary(*amounts, **meta):\n    return {\"n\": len(amounts), \"total\": sum(amounts), **meta}\n\nprint(clean_name(\"  Alfreds   Futterkiste \"))\nprint(clean_name(\"chai\", upper=True))\nprint(summary(10, 20, 5, source=\"orders\"))",
            run: "cpython",
            output: { kind: "text", text: "Alfreds Futterkiste\nCHAI\n{'n': 3, 'total': 35, 'source': 'orders'}" },
            walkthrough: [
              { lines: [1, 4], md: "`*,` makes `upper` keyword-only; `split()` + `join` collapses whitespace." },
              { lines: [6, 7], md: "`*amounts` is a tuple, `**meta` a dict unpacked into the result." },
              { lines: [10, 10], md: "The flag must be named: `upper=True`." },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "@retry(times=3) replaces flaky with wrapper",
            desc: "retry(times=3) returns deco. deco(flaky) returns wrapper, and the name flaky is rebound to wrapper. Calling flaky() runs wrapper, which calls the original function up to 3 times, catching ConnectionError and re-raising on the last attempt. functools.wraps copies the original name and docstring onto wrapper.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "call", label: "flaky()", sub: "the name now points to wrapper", shape: "pill" },
              { id: "wrap", label: "wrapper(*args, **kwargs)", sub: "closure: times=3, fn", tone: "advanced" },
              { id: "orig", label: "original flaky", sub: "raises ConnectionError twice" },
              { id: "ok", label: "\"ok\"", sub: "returned on attempt 3", tone: "result" },
            ],
            edges: [
              { from: "call", to: "wrap" },
              { from: "wrap", to: "orig", label: "attempt 1..3" },
              { from: "orig", to: "wrap", label: "ConnectionError: try again", style: "dashed", tone: "warning" },
              { from: "orig", to: "ok", label: "3rd call" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "A retry decorator",
            lang: "python",
            code: "import functools\n\ndef retry(times):\n    def deco(fn):\n        @functools.wraps(fn)\n        def wrapper(*args, **kwargs):\n            for attempt in range(1, times + 1):\n                try:\n                    return fn(*args, **kwargs)\n                except ConnectionError:\n                    if attempt == times:\n                        raise\n        return wrapper\n    return deco\n\ncalls = {\"n\": 0}\n\n@retry(times=3)\ndef flaky():\n    calls[\"n\"] += 1\n    if calls[\"n\"] < 3:\n        raise ConnectionError(\"try again\")\n    return \"ok\"\n\nprint(flaky(), \"after\", calls[\"n\"], \"calls\")",
            run: "cpython",
            output: { kind: "text", text: "ok after 3 calls" },
            walkthrough: [
              { lines: [3, 4], md: "Three layers: `retry(times)` returns `deco`, which receives the function." },
              { lines: [5, 6], md: "`functools.wraps` keeps `flaky.__name__` and its docstring on the wrapper." },
              { lines: [7, 12], md: "Call up to `times` times; re-raise on the last failure." },
              { lines: [18, 19], md: "`@retry(times=3)` = `flaky = retry(times=3)(flaky)`." },
            ],
          },
        },
      ],
    },
    {
      id: "etl-functions",
      heading: "Architecture: an ETL script as three composed functions",
      kicker: "5",
      layout: "wide",
      covers: ["Architecture", "Practical example"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "extract() → transform(rows) → load(rows)",
            desc: "extract parses the CSV text into a list of dicts; transform drops rows without an amount and casts types; load appends to the target and returns the count. Only extract and load touch the outside world.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "extract", label: "extract()", sub: "I/O edge: read", tone: "warning" },
              { id: "transform", label: "transform(rows)", sub: "pure: easy to test", tone: "result" },
              { id: "load", label: "load(rows)", sub: "I/O edge: write", tone: "warning" },
            ],
            edges: [
              { from: "extract", to: "transform", label: "list of dicts" },
              { from: "transform", to: "load", label: "clean rows" },
            ],
          },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["id", "name", "amount"], rows: [["'1'", "' chai '", "'18'"], ["'2'", "'chang'", "''"], ["'3'", "'tofu'", "'23.25'"]], highlightRows: [1] }],
          op: "transform(extract(RAW))",
          opLang: "python",
          output: { type: "table", columns: ["id", "name", "amount"], rows: [[1, "Chai", 18.0], [3, "Tofu", 23.25]] },
          caption: "Empty amount → skipped; strings cast to int/float; names stripped and title-cased.",
        },
        {
          type: "example",
          example: {
            title: "Compose extract, transform, load",
            lang: "python",
            code: "import io, csv\n\nRAW = \"id,name,amount\\n1, chai ,18\\n2,chang,\\n3,tofu,23.25\\n\"\n\ndef extract(text):\n    return list(csv.DictReader(io.StringIO(text)))\n\ndef transform(rows):\n    out = []\n    for r in rows:\n        if not r[\"amount\"]:\n            continue\n        out.append({\"id\": int(r[\"id\"]), \"name\": r[\"name\"].strip().title(),\n                    \"amount\": float(r[\"amount\"])})\n    return out\n\ndef load(rows, target):\n    target.extend(rows)\n    return len(rows)\n\nwarehouse = []\nprint(load(transform(extract(RAW)), warehouse), warehouse)",
            run: "cpython",
            output: { kind: "text", text: "2 [{'id': 1, 'name': 'Chai', 'amount': 18.0}, {'id': 3, 'name': 'Tofu', 'amount': 23.25}]" },
            walkthrough: [
              { lines: [5, 6], md: "Extract: CSV text → list of dicts (all strings)." },
              { lines: [8, 15], md: "Transform: skip blank amounts, cast, clean names; returns a new list." },
              { lines: [17, 19], md: "Load: side effect on the target, returns the count." },
              { lines: [22, 22], md: "Composition reads inside-out: extract, then transform, then load." },
            ],
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "6",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "python", code: "def add(row, acc=[]):" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "python", code: "def add(row, acc=None):   # create the list inside" }] },
          verdict: "The default list is created once, at definition, and shared by every call.",
        },
        {
          type: "trace",
          code: "def add(row, acc=[]):\n    acc.append(row)\n    return acc\n\nprint(add(1))\nprint(add(2))",
          steps: [
            { line: 1, vars: { "add.__defaults__": "([],)" }, note: "`def` runs once: one list object is stored as the default." },
            { line: 2, vars: { row: "1", acc: "[1] (the default list)" } },
            { line: 5, vars: { "add.__defaults__": "([1],)" }, note: "Prints `[1]`." },
            { line: 2, vars: { row: "2", acc: "[1, 2] (same list!)" } },
            { line: 6, vars: { "add.__defaults__": "([1, 2],)" }, note: "Prints `[1, 2]`: state leaked between calls." },
          ],
          caption: "The shared default, frame by frame (matches the real run below).",
        },
        {
          type: "example",
          example: {
            title: "Mutable default vs the None idiom",
            lang: "python",
            code: "def add(row, acc=[]):\n    acc.append(row)\n    return acc\n\nprint(add(1))\nprint(add(2))        # same list as the first call\n\ndef add_safe(row, acc=None):\n    if acc is None:\n        acc = []         # new list on every call\n    acc.append(row)\n    return acc\n\nprint(add_safe(1))\nprint(add_safe(2))\nprint(add.__defaults__)   # the default lives on the function object",
            run: "cpython",
            output: { kind: "text", text: "[1]\n[1, 2]\n[1]\n[2]\n([1, 2],)" },
            walkthrough: [
              { lines: [1, 6], md: "The second call sees the first call's row." },
              { lines: [8, 15], md: "`None` default + new list inside: independent calls." },
              { lines: [16, 16], md: "The shared list is visible on the function object." },
            ],
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Functions that **both transform and write** (hard to test).",
            "Relying on **global variables** for config.",
            "Catching all exceptions inside a function and **returning `None` silently**.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and best practices",
      kicker: "7",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Keep transforms pure; do I/O at the edges", tone: "result" },
            { title: "`functools.lru_cache` for repeated expensive lookups" },
            { title: "Type hints and docstrings" },
            { title: "Tight loops over millions of rows: vectorise", md: "Function call overhead adds up; use pandas/NumPy instead.", tone: "warning" },
          ],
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
        "What are *args and **kwargs?",
        "Why are mutable defaults dangerous?",
        "What is a decorator?",
        "What is a pure function and why does it matter in ETL?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What is wrong with `def add(row, acc=[])`?", md: "The list is created once and shared across calls. Use `acc=None` and create it inside." },
            { title: "A function without `return` returns?", md: "`None`." },
            { title: "Why keyword-only arguments (`*,`)?", md: "Callers must name them, so flags like `dry_run=True` are readable and cannot be passed by mistake." },
            { title: "`*args` and `**kwargs`?", md: "Extra positional arguments into a tuple, extra keyword arguments into a dict." },
            { title: "Why are mutable defaults dangerous?", md: "Defaults are evaluated once at definition, so a list default is shared and grows across calls." },
            { title: "What is a decorator?", md: "A function that takes a function and returns a wrapped one: retries, logging, timing." },
            { title: "Pure function, and why in ETL?", md: "Output depends only on inputs, no side effects: deterministic, easy to test and rerun." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`def f(a, b=1, *args, k=2, **kwargs)`.",
    "Defaults evaluated once: use `None` for mutable ones.",
    "LEGB scope.",
    "Decorators wrap behaviour (`functools.wraps`).",
    "Pure transforms, I/O at the edges.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn as the extract → transform → load diagram in section 5." }],
});
