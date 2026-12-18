import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/python/python-modules-packages.md (/notes/python-modules-packages). Converter D2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:python-modules-packages",
  sourceHash: "36a204f5d04f",
  title: "Modules and packages: split, import, reuse",
  summary: "A module is one .py file and a package a directory of them; import searches sys.modules then sys.path, runs the code once and caches it, __name__ tells a script from an import, and a src/ layout with pyproject.toml makes the same imports work for the CLI, Airflow and tests.",
  author: "D2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["Content FAIL (section 'how-it-works', flow diagram 'What import pkg.mod does, step by step'): the edges run search -> run pkg/__init__.py -> run pkg/mod.py -> store in sys.modules -> bind, so the module is cached only after its code has run. CPython inserts each module into sys.modules BEFORE executing its code (verified: a module that prints `'m1' in sys.modules` at import prints True). The note's own circular-import diagram in 'mistakes' relies on this ('extract is in sys.modules but only partly initialised'), so the two diagrams contradict each other. Right order: found pkg/ -> create module, store pkg in sys.modules -> run pkg/__init__.py -> store pkg.mod in sys.modules -> run pkg/mod.py -> bind the name; fix the desc to match.", "Content checks otherwise passed: sourceHash matches; source read side by side; all 7 source code blocks verbatim (Mermaid redrawn as the architecture diagram with the same 7 nodes and 6 edges); 4 cpython examples run with .venv-daily and match byte for byte; all annotation and walkthrough line refs checked against their code; exercises, interview answers and Quick revision (takeaways, 6/6) match the source; circular-import sequence diagram matches the executed example.", "Visual (H3r): preview build dist-site-h3r, e2e/dual-qa-h3r.spec.ts at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no horizontal overflow, format switcher present, one h1 and no skipped heading levels, every diagram SVG non-empty, no clipped or overlapping SVG text, axe colour contrast clean. Mobile-dark screenshots of every figure read (docs/dual-format/qa/screens/H3r/). Rule 9 checked: edge directions, node meanings and walkthrough/annotation line refs match the code. PDF (src/test/dualQaPdfH3.test.ts, h3-pdf.json): renders, every heading present, nothing outside the page, no blank page.", "X3: fixed how-it-works import flow: pkg and pkg.mod are stored in sys.modules before their code runs (store1/store2 nodes, desc updated).", "HP1 re-check: import flow stores pkg in sys.modules before running pkg/__init__.py and pkg.mod before pkg/mod.py; desc matches; consistent with the circular-import diagram. Gate npx vitest run src/test/handwrittenNotes.test.ts green for this note. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "prose", md: "A single 800-line `etl.py` works **until a second pipeline needs its helpers**. Modules and packages split code into reusable, testable pieces that Airflow DAGs, scripts and tests can all import." },
        {
          type: "glossary",
          items: [
            { term: "module", md: "One `.py` file. Importing it **runs the file once** and caches the result in `sys.modules`.", tone: "definition" },
            { term: "package", md: "A **directory of modules**, normally with an `__init__.py`.", tone: "definition" },
            { term: "sys.path", md: "The list of directories Python **searches** for imports." },
          ],
        },
        {
          type: "bullets", style: "check",
          items: [
            "Shared code (connections, validation, logging setup) lives in **one place**.",
            "Tests import functions directly instead of running a script.",
            "Installable packages (`pip install -e .`) make imports work the same **locally, in CI and in containers**.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: import resolution",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "What import pkg.mod does, step by step",
            desc: "Python first checks the sys.modules cache; a cached module is bound immediately without running code. Otherwise it searches the directories on sys.path in order (the script's directory, PYTHONPATH, the standard library, site-packages) for pkg. CPython puts each new module object into sys.modules before it runs that module's code: it stores pkg, runs pkg/__init__.py, stores pkg.mod, runs pkg/mod.py, then binds the name. If no directory has it, ModuleNotFoundError.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "imp", label: "import pkg.mod", shape: "pill" },
              { id: "cache", label: "in sys.modules?", shape: "diamond" },
              { id: "search", label: "search sys.path in order", sub: "script dir · PYTHONPATH · stdlib · site-packages" },
              { id: "nf", label: "ModuleNotFoundError", tone: "warning" },
              { id: "store1", label: "store pkg in sys.modules", shape: "db" },
              { id: "init", label: "run pkg/__init__.py", tone: "definition" },
              { id: "store2", label: "store pkg.mod in sys.modules", shape: "db" },
              { id: "mod", label: "run pkg/mod.py", tone: "definition" },
              { id: "bind", label: "bind the name in your namespace", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "imp", to: "cache" },
              { from: "cache", to: "bind", label: "yes: no code runs", tone: "result" },
              { from: "cache", to: "search", label: "no" },
              { from: "search", to: "nf", label: "not found", style: "dashed" },
              { from: "search", to: "store1", label: "found pkg/" },
              { from: "store1", to: "init" },
              { from: "init", to: "store2" },
              { from: "store2", to: "mod" },
              { from: "mod", to: "bind" },
            ],
          },
        },
        {
          type: "compare",
          left: {
            title: "python job.py (run as a script)", tone: "definition",
            blocks: [{ type: "bullets", items: ["`__name__ == \"__main__\"`", "the guarded `main()` **runs**"] }],
          },
          right: {
            title: "import job (imported)", tone: "result",
            blocks: [{ type: "bullets", items: ["`__name__ == \"job\"`", "the guarded block is **skipped**: functions are just defined"] }],
          },
          verdict: "The `__main__` guard lets one file be **both** a script and a library.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: imports, layout, pyproject.toml",
      kicker: "3",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "import json                       # standard library\nimport pandas as pd               # third-party, aliased\nfrom etl.extract import read_orders\nfrom . import transform           # relative import inside a package\nfrom .utils import retry\n\nif __name__ == \"__main__\":        # run only as a script\n    main()",
          annotations: [
            { line: 1, note: "Standard library first." },
            { line: 2, note: "Third-party, aliased." },
            { line: 3, note: "Absolute import from your own package." },
            { line: 4, note: "Relative import: only works **inside** a package." },
            { line: 7, note: "Run only as a script, never on import." },
          ],
        },
        {
          type: "mindmap",
          center: "sales-pipeline/",
          branches: [
            { label: "pyproject.toml", tone: "advanced", children: ["name, version", "dependencies", "console scripts"] },
            { label: "src/etl/", tone: "definition", children: ["__init__.py", "extract.py", "transform.py", "load.py", "cli.py"] },
            { label: "tests/", tone: "result", children: ["test_transform.py"] },
          ],
          caption: "The typical project layout below, drawn as a tree.",
        },
        { type: "code", lang: "text", code: "sales-pipeline/\n  pyproject.toml\n  src/etl/\n    __init__.py\n    extract.py\n    transform.py\n    load.py\n    cli.py\n  tests/\n    test_transform.py", caption: "A typical project layout." },
        {
          type: "code", lang: "text",
          code: "[project]\nname = \"etl\"\nversion = \"0.1.0\"\ndependencies = [\"pandas>=2.0\", \"psycopg[binary]>=3.1\"]\n\n[project.scripts]\nrun-etl = \"etl.cli:main\"\n\n[build-system]\nrequires = [\"setuptools>=68\"]\nbuild-backend = \"setuptools.build_meta\"",
          caption: "Minimal `pyproject.toml`.",
          annotations: [
            { line: 4, note: "Dependencies with lower bounds." },
            { line: 7, note: "`run-etl` command → `main()` in `etl/cli.py`." },
            { line: 10, note: "How `pip install` builds the package." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: build a package, the __main__ guard",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "A tiny package in a temp directory",
            lang: "python",
            code: "import sys\nimport tempfile\nimport textwrap\nfrom pathlib import Path\n\nwith tempfile.TemporaryDirectory() as tmp:\n    pkg = Path(tmp) / \"etl_demo\"\n    pkg.mkdir()\n    (pkg / \"__init__.py\").write_text('from .transform import clean_name\\n__version__ = \"0.1\"\\n')\n    (pkg / \"transform.py\").write_text(textwrap.dedent('''\n        print(\"loading transform\")\n        def clean_name(s):\n            return \" \".join(s.split()).title()\n    '''))\n\n    sys.path.insert(0, tmp)\n    sys.dont_write_bytecode = True\n    try:\n        import etl_demo\n        import etl_demo.transform            # cached: prints nothing the second time\n        from etl_demo import clean_name\n        print(etl_demo.__version__, clean_name(\"  alfreds   futterkiste \"))\n        print(\"etl_demo.transform\" in sys.modules)\n    finally:\n        sys.path.remove(tmp)\n        for name in [m for m in sys.modules if m.startswith(\"etl_demo\")]:\n            del sys.modules[name]",
            run: "cpython",
            output: { kind: "text", text: "loading transform\n0.1 Alfreds Futterkiste\nTrue" },
            walkthrough: [
              { lines: [7, 14], md: "Write `etl_demo/__init__.py` (re-exports `clean_name` via a **relative** import) and `transform.py` (prints when loaded)." },
              { lines: [16, 17], md: "Put the temp dir on `sys.path` so Python can find the package." },
              { lines: [19, 20], md: "`transform` runs **once** (one `loading transform` line); the second import hits the cache." },
              { lines: [22, 23], md: "The public API from `__init__.py` works, and the module sits in `sys.modules`." },
              { lines: [24, 27], md: "Clean up the path and the cache." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "The __main__ guard",
            lang: "python",
            code: "def main():\n    print(\"running pipeline\")\n\nprint(\"module name:\", __name__)\nif __name__ == \"__main__\":\n    main()",
            run: "cpython",
            output: { kind: "text", text: "module name: __main__\nrunning pipeline" },
            walkthrough: [
              { lines: [4, 4], md: "Run directly (here with `python -c`), so `__name__` is `\"__main__\"`." },
              { lines: [5, 6], md: "The guard is true, so the pipeline runs. Imported, it would not." },
            ],
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: every entry point imports the same package",
      kicker: "5",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "CLI, Airflow DAG and tests share the etl package",
            desc: "Three entry points sit outside the package: cli.py main and an Airflow DAG import etl.extract; the tests import etl.transform directly. Inside the package extract feeds transform, transform feeds load, and load uses etl.utils.",
            provenance: "conceptual",
            direction: "down",
            groups: [
              { id: "entry", label: "entry points (thin)", tone: "advanced", style: "dashed" },
              { id: "pkg", label: "package etl (importable, testable)", tone: "definition" },
            ],
            nodes: [
              { id: "cli", label: "cli.py main", group: "entry", shape: "actor" },
              { id: "dag", label: "Airflow DAG", group: "entry", shape: "service" },
              { id: "tests", label: "tests", group: "entry", shape: "doc" },
              { id: "extract", label: "etl.extract", group: "pkg" },
              { id: "transform", label: "etl.transform", group: "pkg" },
              { id: "load", label: "etl.load", group: "pkg" },
              { id: "utils", label: "etl.utils", group: "pkg" },
            ],
            edges: [
              { from: "cli", to: "extract" },
              { from: "dag", to: "extract" },
              { from: "tests", to: "transform" },
              { from: "extract", to: "transform" },
              { from: "transform", to: "load" },
              { from: "load", to: "utils" },
            ],
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: a pure transform behind a thin CLI",
      kicker: "6",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "# src/etl/transform.py\nimport pandas as pd\n\ndef add_revenue(df: pd.DataFrame) -> pd.DataFrame:\n    return df.assign(revenue=df.unit_price * df.quantity * (1 - df.discount))\n\n# src/etl/cli.py\nimport argparse\nfrom etl.extract import read_orders\nfrom etl.transform import add_revenue\nfrom etl.load import write_table\n\ndef main(argv=None):\n    parser = argparse.ArgumentParser()\n    parser.add_argument(\"--date\", required=True)\n    args = parser.parse_args(argv)\n    write_table(add_revenue(read_orders(args.date)), \"fact_sales\")\n\nif __name__ == \"__main__\":\n    main()",
          caption: "`transform.py` stays pure and importable; `cli.py` wires steps together behind a `__main__` guard. (Two files; not runnable alone.)",
          annotations: [
            { line: 4, note: "Pure: DataFrame in, new DataFrame out. Tests import this directly." },
            { line: 9, note: "Absolute imports from the installed package." },
            { line: 13, note: "`argv=None`: tests can call `main([\"--date\", ...])`." },
            { line: 17, note: "Extract → transform → load in one line." },
            { line: 19, note: "Only runs as a script or via `python -m etl.cli`." },
          ],
        },
        {
          type: "example",
          example: {
            title: "add_revenue on its own (what a test would check)",
            lang: "python",
            code: "import pandas as pd\n\ndef add_revenue(df: pd.DataFrame) -> pd.DataFrame:\n    return df.assign(revenue=df.unit_price * df.quantity * (1 - df.discount))\n\norders = pd.DataFrame({\"unit_price\": [18.0, 19.0, 10.0],\n                       \"quantity\": [10, 5, 2],\n                       \"discount\": [0.0, 0.2, 0.5]})\nprint(add_revenue(orders))\nprint(list(orders.columns))   # the input frame is unchanged: assign returns a copy",
            run: "cpython",
            output: { kind: "text", text: "   unit_price  quantity  discount  revenue\n0        18.0        10       0.0    180.0\n1        19.0         5       0.2     76.0\n2        10.0         2       0.5     10.0\n['unit_price', 'quantity', 'discount']" },
            walkthrough: [
              { lines: [3, 4], md: "The same function as in `transform.py`." },
              { lines: [6, 9], md: "No database, no CLI: just a DataFrame in and out." },
              { lines: [10, 10], md: "`assign` returned a new frame; the input kept its three columns." },
            ],
          },
        },
        {
          type: "transform",
          inputs: [{ type: "dataframe", name: "orders", columns: ["unit_price", "quantity", "discount"], index: [0, 1, 2], rows: [[18.0, 10, 0.0], [19.0, 5, 0.2], [10.0, 2, 0.5]] }],
          op: "add_revenue(orders)",
          opLang: "python",
          output: { type: "dataframe", columns: ["unit_price", "quantity", "discount", "revenue"], index: [0, 1, 2], rows: [[18.0, 10, 0.0, 180.0], [19.0, 5, 0.2, 76.0], [10.0, 2, 0.5, 10.0]], highlight: { cols: [3], tone: "result" } },
          caption: "revenue = unit_price × quantity × (1 − discount), from the executed run above.",
        },
        {
          type: "code", lang: "text",
          code: "pip install -e .\nrun-etl --date 2024-03-01        # console script from pyproject.toml\npython -m etl.cli --date 2024-03-01\npytest tests/",
          caption: "Shell (not executed here).",
          annotations: [
            { line: 1, note: "Editable install: imports resolve to `src/etl`." },
            { line: 2, note: "Console script from `pyproject.toml`." },
            { line: 3, note: "`-m`: run the module as part of its package." },
            { line: 4, note: "Tests import the installed package." },
          ],
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and best practices",
      kicker: "7",
      tone: "warning",
      layout: "wide",
      covers: ["Common mistakes", "Performance and best practices"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "sequence",
            title: "A circular import fails half-way",
            desc: "import extract starts running extract.py, whose first line imports transform. transform.py starts and asks extract for read. extract is in sys.modules but only partly initialised, because its first line has not finished, so read does not exist yet and ImportError is raised.",
            provenance: "conceptual",
            lanes: [{ id: "x", label: "extract.py" }, { id: "t", label: "transform.py" }],
            nodes: [
              { id: "x", label: "extract.py", sub: "line 1: from transform import clean", lane: "x" },
              { id: "t", label: "transform.py", sub: "line 1: from extract import read", lane: "t" },
            ],
            edges: [
              { id: "a", from: "x", to: "t", label: "starts importing transform", kind: "message" },
              { id: "b", from: "t", to: "x", label: "wants read: not defined yet", kind: "message", tone: "warning" },
              { id: "c", from: "x", to: "t", label: "ImportError: partially initialized module", kind: "return", tone: "warning" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "__name__ on import, caching, and a circular import",
            lang: "python",
            code: "import sys\nimport tempfile\nfrom pathlib import Path\n\nwith tempfile.TemporaryDirectory() as tmp:\n    d = Path(tmp)\n    (d / \"extract.py\").write_text(\"from transform import clean\\ndef read():\\n    return 'rows'\\n\")\n    (d / \"transform.py\").write_text(\"from extract import read\\ndef clean():\\n    return 'clean'\\n\")\n    (d / \"job.py\").write_text(\"print('job: __name__ =', __name__)\\n\")\n    sys.path.insert(0, tmp)\n    sys.dont_write_bytecode = True\n    try:\n        import job                      # imported, not run as a script\n        import job                      # cached in sys.modules: no second print\n        try:\n            import extract              # extract -> transform -> extract (half-built)\n        except ImportError as e:\n            print(\"ImportError:\", str(e).split(\" (\")[0])\n            print(\"message blames a circular import:\", \"circular import\" in str(e))\n    finally:\n        sys.path.remove(tmp)",
            run: "cpython",
            output: { kind: "text", text: "job: __name__ = job\nImportError: cannot import name 'read' from partially initialized module 'extract'\nmessage blames a circular import: True" },
            walkthrough: [
              { lines: [7, 9], md: "Two modules that import each other, plus `job.py` that prints its `__name__`." },
              { lines: [13, 14], md: "Imported, `__name__` is `job`; the second import is cached, so one line only." },
              { lines: [16, 19], md: "The cycle fails; the message (path stripped) names a partially initialised module." },
            ],
          },
        },
        {
          type: "compare",
          left: {
            title: "Avoid", tone: "warning",
            blocks: [{ type: "bullets", style: "cross", items: [
              "Naming a file `pandas.py`, `json.py` or `csv.py`: it **shadows** the real library.",
              "Heavy work (connections, file reads) at import time.",
              "`from module import *`: hides where names come from.",
              "Editing `sys.path` in application code instead of installing the package.",
              "Circular imports between `extract` and `transform`.",
            ] }],
          },
          right: {
            title: "Do", tone: "result",
            blocks: [{ type: "bullets", style: "check", items: [
              "`src/` layout + `pip install -e .`, so tests import the installed package.",
              "Imports at the top, grouped: standard library, third-party, local.",
              "Import heavy optional libraries lazily inside the function that needs them.",
              "A small public API from `__init__.py`.",
              "Pin dependencies in `pyproject.toml` or a lock file.",
            ] }],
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
        "What is the difference between a module and a package?",
        "What does if __name__ == \"__main__\" do?",
        "How does Python find a module on import?",
        "How do you share code between several Airflow DAGs?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Importing a module opens a DB connection in every test. Fix?", md: "Move side effects into functions (for example `get_connection()`) and call them from `main()` or behind `if __name__ == \"__main__\":`." },
            { title: "`python etl/cli.py` vs `python -m etl.cli`?", md: "`-m` runs the module as part of its package, so package-relative and absolute `etl.*` imports work. Running the file path puts only its directory on `sys.path`." },
            { title: "`ImportError: cannot import name` between two modules?", md: "A circular import: one module is only partly initialised when the other imports from it. Move the shared code into a third module or import inside a function." },
            { title: "Module vs package?", md: "A module is a single `.py` file. A package is a directory of modules, usually with `__init__.py`, imported with dotted names." },
            { title: "What does `if __name__ == \"__main__\"` do?", md: "Runs code only when the file is executed directly, not when imported." },
            { title: "How does Python find a module?", md: "`sys.modules` first, then `sys.path`: the script's directory, `PYTHONPATH`, the standard library and site-packages." },
            { title: "Share code between Airflow DAGs?", md: "Put it in a package (for example `plugins/` or an installed internal library) and import it, keeping DAG files thin." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Module = file; package = directory with `__init__.py`.",
    "Imports run once and are cached in `sys.modules`.",
    "Use the `__main__` guard for script entry points.",
    "No side effects at import time.",
    "`src/` layout plus `pyproject.toml` plus `pip install -e .`.",
    "Never name files after libraries you import.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 5, reason: "Mermaid flowchart source; redrawn as the entry-points architecture diagram in section 5." }],
});
