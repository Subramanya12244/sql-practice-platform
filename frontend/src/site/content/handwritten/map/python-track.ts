import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten study version of the mind map content/mindmaps/python-track.json (/mindmaps/python-track). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "map:python-track",
  sourceHash: "1338678bf995",
  title: "Python for Data Engineering: the roadmap, drawn out",
  summary: "The whole Python for Data Engineering map on paper: core language, functions and style, files and formats, tooling, data libraries and integration, in the order the map says to learn them.",
  author: "E1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["Content: changes-requested. Glossary \"Variables and data types\": \"the object has the type (int, float, str, bool, None)\": None is a value, its type is NoneType. Write `NoneType` (or \"bool, and None\").", "Checked: every other one-line description is accurate standard Python; both cpython examples re-run with .venv-daily (match exactly); trace line numbers correct; all node labels present.", "Visual: passed. Playwright scan (e2e/dual-qa-h2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, heading order and console checks clean; the only hits are engine-wide (E1 .vn-ic contrast 4.41:1, edge-label overlaps), which are reported to the lead and do not fail notes. PDF check (dualQaPdfH2.test.ts) passed; screenshots sampled.", "fixed by H2r: The Variables glossary now lists `int`, `float`, `str`, `bool`, or `NoneType` for `None`. Gate handwrittenNotes.test.ts -t map:python-track green. Needs an independent re-check of content and visual.", "HP1 re-check: Variables glossary lists int, float, str, bool, or NoneType for None. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: 200, no overflow, switcher present, no clipped or overlapping SVG text, headings, contrast and console clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "overview",
      heading: "The map at a glance",
      kicker: "0",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Python for DE", md: "Python roadmap for data engineers: core language, files and formats, tooling, pandas and NumPy, databases, APIs and ETL pipelines. Start with [Python fundamentals](/notes/python-fundamentals)." },
        {
          type: "mindmap",
          center: "Python for DE",
          branches: [
            { label: "Core language", tone: "definition", children: ["Variables and data types", "Collections", "Conditionals", "Loops"] },
            { label: "Functions and style", tone: "definition", children: ["Functions", "Lambdas", "Comprehensions", "OOP", "Exceptions"] },
            { label: "Files and formats", tone: "result", children: ["File handling", "CSV and JSON", "Regular expressions"] },
            { label: "Tooling", tone: "graphite", children: ["Modules and packages", "Virtual environments", "Logging"] },
            { label: "Data libraries", tone: "advanced", children: ["NumPy", "Pandas"] },
            { label: "Integration", tone: "advanced", children: ["Database connectivity", "API integration", "ETL pipelines"] },
          ],
          caption: "Six stages, 20 topics. The printed map gives no per-node text: each node is a topic with its own note, plus learn-first links.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Stage order: what to learn before what",
            desc: "Core language comes first. Functions and style and Tooling both need Core language. Files and formats needs Functions and style. Data libraries need Files and formats. Integration needs Data libraries.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "core", label: "Core language", tone: "definition" },
              { id: "fn", label: "Functions and style", tone: "definition" },
              { id: "tool", label: "Tooling" },
              { id: "io", label: "Files and formats", tone: "result" },
              { id: "data", label: "Data libraries", tone: "advanced" },
              { id: "int", label: "Integration", tone: "advanced" },
            ],
            edges: [
              { from: "core", to: "fn" },
              { from: "core", to: "tool" },
              { from: "fn", to: "io" },
              { from: "io", to: "data" },
              { from: "data", to: "int" },
            ],
          },
        },
      ],
    },
    {
      id: "core-language",
      heading: "Core language",
      kicker: "1",
      tone: "definition",
      covers: ["Core language"],
      blocks: [
        { type: "callout", tone: "definition", title: "Core language", md: "Names, values and control flow: everything else in the track builds on these four topics. ([Python fundamentals](/notes/python-fundamentals))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Core language: learn-first order",
            desc: "Variables and data types come first; Collections and Conditionals need them; Loops need Collections.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "types", label: "Variables and data types", tone: "definition" },
              { id: "coll", label: "Collections", sub: "list, tuple, dict, set" },
              { id: "cond", label: "Conditionals", sub: "if / elif / else" },
              { id: "loops", label: "Loops", sub: "for, while", tone: "result" },
            ],
            edges: [
              { from: "types", to: "coll" },
              { from: "types", to: "cond" },
              { from: "coll", to: "loops" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Variables and data types", md: "A variable is a **name bound to an object**; the object has the type (`int`, `float`, `str`, `bool`, or `NoneType` for `None`). [Note](/notes/python-variables-data-types)" },
            { term: "Collections", md: "`list`, `tuple`, `dict`, `set`: groups of values. Learn first: Variables and data types. [Note](/notes/python-collections)" },
            { term: "Conditionals", md: "`if` / `elif` / `else` choose a branch. Learn first: Variables and data types. [Note](/notes/python-conditionals)" },
            { term: "Loops", md: "`for` walks any iterable (a list, a dict's items); `while` repeats until a condition fails. Learn first: Collections. [Note](/notes/python-loops)" },
          ],
        },
        {
          type: "trace",
          code: "prices = {\"tea\": 3.5, \"cake\": 4.0, \"jam\": None}\ntotal = 0\nfor item, price in prices.items():\n    if price is None:\n        print(f\"skip {item}: no price\")\n        continue\n    total += price\nprint(\"total:\", total)",
          steps: [
            { line: 2, vars: { total: "0" }, note: "A dict (collection) and a number." },
            { line: 3, vars: { item: "'tea'", price: "3.5", total: "0" } },
            { line: 7, vars: { item: "'tea'", price: "3.5", total: "3.5" } },
            { line: 3, vars: { item: "'cake'", price: "4.0", total: "3.5" } },
            { line: 7, vars: { item: "'cake'", price: "4.0", total: "7.5" } },
            { line: 3, vars: { item: "'jam'", price: "None", total: "7.5" } },
            { line: 6, vars: { item: "'jam'", price: "None", total: "7.5" }, note: "Conditional: `continue` skips the add." },
            { line: 8, vars: { total: "7.5" }, note: "Prints `total: 7.5` (see the executed example in section 2)." },
          ],
          caption: "Variables, a collection, a conditional and a loop in eight lines.",
        },
      ],
    },
    {
      id: "functions-and-style",
      heading: "Functions and style",
      kicker: "2",
      tone: "definition",
      covers: ["Functions and style"],
      blocks: [
        { type: "callout", tone: "definition", title: "Functions and style", md: "Package logic into reusable, readable units, and handle failure. Learn first: Core language. ([functions note](/notes/python-functions))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Functions and style: learn-first order",
            desc: "Functions need Loops; Comprehensions need Loops; Lambdas, OOP and Exceptions need Functions.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "loops", label: "Loops", sub: "from Core language", shape: "note" },
              { id: "fn", label: "Functions", tone: "definition" },
              { id: "comp", label: "Comprehensions" },
              { id: "lam", label: "Lambdas" },
              { id: "oop", label: "OOP", tone: "advanced" },
              { id: "exc", label: "Exceptions", tone: "warning" },
            ],
            edges: [
              { from: "loops", to: "fn" },
              { from: "loops", to: "comp" },
              { from: "fn", to: "lam" },
              { from: "fn", to: "oop" },
              { from: "fn", to: "exc" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Functions", md: "`def name(params):` ... `return value`: a named, reusable block. Learn first: Loops. [Note](/notes/python-functions)" },
            { term: "Lambdas", md: "Small anonymous functions, e.g. `key=lambda r: r[\"amount\"]` in `sorted`. Learn first: Functions. [Note](/notes/python-lambdas)" },
            { term: "Comprehensions", md: "`[f(x) for x in xs if cond]` (also dict and set forms): a loop that builds a collection. Learn first: Loops. [Note](/notes/python-comprehensions)" },
            { term: "OOP", tone: "advanced", md: "Classes bundle data and methods; objects are instances. Learn first: Functions. [Note](/notes/python-oop)" },
            { term: "Exceptions", tone: "warning", md: "`try` / `except` / `finally`: catch and handle errors instead of crashing. Learn first: Functions. [Note](/notes/python-exceptions)" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Loop with a conditional, then the same idea as a comprehension",
            lang: "python",
            code: "prices = {\"tea\": 3.5, \"cake\": 4.0, \"jam\": None}\ntotal = 0\nfor item, price in prices.items():\n    if price is None:\n        print(f\"skip {item}: no price\")\n        continue\n    total += price\nprint(\"total:\", total)\ndoubled = {k: v * 2 for k, v in prices.items() if v is not None}\nprint(doubled)",
            run: "cpython",
            output: { kind: "text", text: "skip jam: no price\ntotal: 7.5\n{'tea': 7.0, 'cake': 8.0}" },
            walkthrough: [
              { lines: [3, 7], md: "Loop over the dict's items; the conditional skips the missing price." },
              { lines: [9, 9], md: "A dict comprehension: loop + filter + build in one expression." },
            ],
          },
        },
      ],
    },
    {
      id: "files-and-formats",
      heading: "Files and formats",
      kicker: "3",
      tone: "result",
      covers: ["Files and formats"],
      blocks: [
        { type: "callout", tone: "definition", title: "Files and formats", md: "Read and write data files: the first step of most pipelines. Learn first: Functions and style. ([file handling note](/notes/python-file-handling))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Files and formats: learn-first order",
            desc: "File handling needs Exceptions; CSV and JSON need File handling. Regular expressions have no prerequisite on the map.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "exc", label: "Exceptions", sub: "from Functions and style", shape: "note" },
              { id: "files", label: "File handling", sub: "open() with a context manager", tone: "definition" },
              { id: "cj", label: "CSV and JSON", sub: "csv, json modules", tone: "result" },
              { id: "re", label: "Regular expressions", sub: "re module" },
            ],
            edges: [
              { from: "exc", to: "files" },
              { from: "files", to: "cj" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "File handling", md: "`with open(path) as f:` closes the file even on error. Learn first: Exceptions. [Note](/notes/python-file-handling)" },
            { term: "CSV and JSON", md: "`csv.DictReader` / `csv.writer`, `json.load` / `json.dumps`: the two formats every pipeline meets. Learn first: File handling. [Note](/notes/python-csv-json)" },
            { term: "Regular expressions", md: "The `re` module: match, search and extract text patterns. [Note](/notes/python-regex)" },
          ],
        },
      ],
    },
    {
      id: "tooling",
      heading: "Tooling",
      kicker: "4",
      covers: ["Tooling"],
      blocks: [
        { type: "callout", tone: "definition", title: "Tooling", md: "Organise code, isolate dependencies and see what a running job does. Learn first: Core language. ([modules and packages note](/notes/python-modules-packages))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Tooling: modules first, then environments and logging",
            provenance: "conceptual",
            nodes: [
              { id: "mod", label: "Modules and packages", sub: "import code from files and installs", tone: "definition", shape: "pill" },
              { id: "venv", label: "Virtual environments", sub: "per-project installs" },
              { id: "log", label: "Logging", sub: "levels, handlers, formats" },
            ],
            edges: [
              { from: "mod", to: "venv", label: "learn first" },
              { from: "mod", to: "log", label: "learn first" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Modules and packages", md: "A module is a `.py` file; a package is a folder of modules; `import` loads them. [Note](/notes/python-modules-packages)" },
            { term: "Virtual environments", md: "`python -m venv .venv` gives each project its own installed packages. Learn first: Modules and packages. [Note](/notes/python-virtual-environments)" },
            { term: "Logging", md: "The `logging` module records events with levels (`INFO`, `WARNING`...) instead of bare `print`. Learn first: Modules and packages. [Note](/notes/python-logging)" },
          ],
        },
      ],
    },
    {
      id: "data-libraries",
      heading: "Data libraries",
      kicker: "5",
      tone: "advanced",
      covers: ["Data libraries"],
      blocks: [
        { type: "callout", tone: "definition", title: "Data libraries", md: "Fast arrays and tables for analysis. Learn first: Files and formats. ([pandas note](/notes/python-pandas))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Pandas builds on NumPy and on CSV and JSON",
            desc: "NumPy comes first. Pandas needs NumPy and CSV and JSON.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "np", label: "NumPy", sub: "n-dimensional arrays", tone: "definition" },
              { id: "cj", label: "CSV and JSON", sub: "from Files and formats", shape: "note" },
              { id: "pd", label: "Pandas", sub: "DataFrame on NumPy columns", tone: "advanced" },
            ],
            edges: [
              { from: "np", to: "pd" },
              { from: "cj", to: "pd" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "NumPy", md: "Typed n-dimensional arrays with vectorised maths. [Note](/notes/python-numpy)" },
            { term: "Pandas", md: "`DataFrame`: labelled tables (`read_csv`, filter, `groupby`, merge). Learn first: NumPy, CSV and JSON. [Note](/notes/python-pandas)" },
          ],
        },
      ],
    },
    {
      id: "integration",
      heading: "Integration",
      kicker: "6",
      tone: "advanced",
      covers: ["Integration"],
      blocks: [
        { type: "callout", tone: "definition", title: "Integration", md: "Connect Python to databases and APIs, then chain everything into a pipeline. Learn first: Data libraries. ([database connectivity note](/notes/python-database-connectivity))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "ETL pipelines sit on top of the whole track",
            desc: "Database connectivity needs Pandas. API integration needs CSV and JSON and Exceptions. ETL pipelines need Database connectivity, API integration and Logging.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "pd", label: "Pandas", shape: "note" },
              { id: "cj", label: "CSV and JSON", shape: "note" },
              { id: "exc", label: "Exceptions", shape: "note" },
              { id: "log", label: "Logging", shape: "note" },
              { id: "db", label: "Database connectivity", tone: "definition" },
              { id: "api", label: "API integration", tone: "definition" },
              { id: "etl", label: "ETL pipelines", tone: "result" },
            ],
            edges: [
              { from: "pd", to: "db" },
              { from: "cj", to: "api" },
              { from: "exc", to: "api" },
              { from: "db", to: "etl" },
              { from: "api", to: "etl" },
              { from: "log", to: "etl" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Database connectivity", md: "A DB-API driver (`sqlite3`, `psycopg`): connect, execute parameterised SQL, fetch rows. Learn first: Pandas. [Note](/notes/python-database-connectivity)" },
            { term: "API integration", md: "Call HTTP APIs, parse JSON responses, handle errors and retries. Learn first: CSV and JSON, Exceptions. [Note](/notes/python-api-integration)" },
            { term: "ETL pipelines", tone: "result", md: "Extract → transform → load, with logging. Learn first: Database connectivity, API integration, Logging. [Note](/notes/python-etl-pipelines)" },
          ],
        },
        {
          type: "example",
          example: {
            title: "A tiny ETL pipeline: CSV in, logged bad row, SQL out",
            lang: "python",
            code: "import csv, io, json, logging, sqlite3, sys\n\nlogging.basicConfig(level=logging.INFO, format=\"%(levelname)s %(message)s\", stream=sys.stdout)\nlog = logging.getLogger(\"etl\")\n\nraw = \"id,city,amount\\n1,Oslo,10\\n2,Lima,oops\\n3,Oslo,5\\n\"\n\ndef extract(text):\n    return list(csv.DictReader(io.StringIO(text)))\n\ndef transform(rows):\n    clean = []\n    for r in rows:\n        try:\n            clean.append((int(r[\"id\"]), r[\"city\"], float(r[\"amount\"])))\n        except ValueError:\n            log.warning(\"bad row %s\", json.dumps(r))\n    return clean\n\ndef load(rows):\n    db = sqlite3.connect(\":memory:\")\n    db.execute(\"CREATE TABLE sales (id INTEGER, city TEXT, amount REAL)\")\n    db.executemany(\"INSERT INTO sales VALUES (?, ?, ?)\", rows)\n    return db.execute(\"SELECT city, SUM(amount) FROM sales GROUP BY city\").fetchall()\n\nrows = extract(raw)\nlog.info(\"extracted %d rows\", len(rows))\nprint(load(transform(rows)))",
            run: "cpython",
            output: { kind: "text", text: "INFO extracted 3 rows\nWARNING bad row {\"id\": \"2\", \"city\": \"Lima\", \"amount\": \"oops\"}\n[('Oslo', 15.0)]" },
            walkthrough: [
              { lines: [3, 4], md: "Logging (Tooling) instead of print, so a scheduler can capture levels." },
              { lines: [8, 9], md: "Extract: CSV and JSON skills; `io.StringIO` stands in for a file." },
              { lines: [11, 18], md: "Transform: a loop plus Exceptions; the bad row is logged, not fatal." },
              { lines: [20, 24], md: "Load: Database connectivity with parameterised `?` placeholders (in-memory SQLite)." },
            ],
          },
        },
      ],
    },
  ],
  takeaways: [
    "Order: Core language → Functions and style → Files and formats → Data libraries → Integration; Tooling after Core.",
    "Core: variables and types, then collections and conditionals, then loops.",
    "Functions unlock lambdas, OOP and exceptions; comprehensions are loops that build collections.",
    "Exceptions before file handling; CSV and JSON before pandas and APIs.",
    "NumPy before pandas; pandas before database connectivity.",
    "ETL pipelines combine database connectivity, API integration and logging.",
  ],
});
