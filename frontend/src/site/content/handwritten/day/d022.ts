import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d022.md (Daily day 22). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d022",
  sourceHash: "b0163c82d0a4",
  title: "Day 22: Modules, packages, virtual environments and pip",
  summary: "import finds a module on sys.path, runs it once and hands back a module object; your own .py files are modules and folders with __init__.py are packages; __name__ tells a script from an import; and each project gets its own virtual environment whose packages pip installs and requirements.txt recreates.",
  author: "F5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["lead: fixed per HP1: title order now find, cache, run once, bind a name", "modules / diagram \"import: find, run once, cache, bind a name\", edges `find -> run` then `run -> mods` (\"store\") | wrong: shows the module stored in sys.modules only after its top-level code ran | right: search sys.path -> store in sys.modules -> run top-level code -> name bound. CPython 3.14: a module printing `__name__ in sys.modules` during import prints True. Adjust the desc to match.", "Nits (not failing): `pip-venv` title mentions shared-place conflicts but only the venv-per-project side is drawn; `requirements` transform \"any version\" for pytest is inferred, though the caption says the meaning column is from the lesson.", "Checked: all 14 fences verbatim; annotation and walkthrough lines checked by script.", "Visual: preview build (VITE_DF_DUAL_PREVIEW=1) scanned at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no overflow, switcher present, no clipped or overlapping SVG text, axe contrast clean; every diagram screenshotted (docs/dual-format/qa/screens/H5r); PDF renders, every heading present, no out-of-page text or overlaps.", "X2: fixed import diagram order: find -> sys.modules (inserted first) -> run top-level code -> bind name; desc updated to match.", "HP1 re-check: [minor] modules / diagram title \"import: find, run once, cache, bind a name\" | wrong: X2 fixed the edges and desc (search sys.path -> insert in sys.modules -> run top-level code -> bind), but the title still gives the old order, run before cache | right: \"import: find, cache, run once, bind a name\". Everything else in the fix checked. Visual (HP1): scan and PDF clean; layout puts 'run top-level code' top right with parallel edges (engine layout, not failing).", "HP1 re-check of the lead's fix: title is 'import: find, cache, run once, bind a name', matching the edges and desc. Visual (HP1): rebuilt dist-site-p1, e2e/dual-qa-p1.spec.ts (P1_ONLY) at 390 and 1280 px, light and dark: 0 findings (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts clean (qa/p1-pdf.json); screenshots qa/screens/P1/."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Import in each form (`import x`, `from x import y`, `import x as z`) and use the standard library for common jobs.",
          "Write your own module and package, import them, and explain `if __name__ == \"__main__\"`.",
          "Explain what a virtual environment is, why every project needs its own, and create and activate one.",
          "Use `pip` to install into the active environment; write and read `requirements.txt`.",
          "Parse and compare requirement lines in Python: the reproducible stand-in for a real `pip` session.",
        ] },
      ],
    },
    {
      id: "modules",
      heading: "Modules: reusing code",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Modules: reusing code"],
      blocks: [
        { type: "callout", tone: "definition", title: "Module", md: "A **Python file** whose names (functions, classes, variables) other code can use." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "import: find, cache, run once, bind a name",
            desc: "On the first import Python searches the folders of sys.path for the file, puts the new module object in sys.modules first, then runs its top-level code once and binds a name in your code. Later imports find the module in sys.modules and reuse it without running the file again.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "imp", label: "import math", shape: "pill" },
              { id: "cache", label: "in sys.modules?", shape: "diamond" },
              { id: "find", label: "search sys.path", sub: "script folder, then installed" },
              { id: "run", label: "run top-level code", sub: "first time only", tone: "warning" },
              { id: "mods", label: "sys.modules", sub: "dict of loaded modules", tone: "definition", shape: "db" },
              { id: "name", label: "name bound", sub: "math.sqrt(16)", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "imp", to: "cache" },
              { from: "cache", to: "find", label: "no" },
              { from: "find", to: "mods", label: "insert first" },
              { from: "mods", to: "run", label: "then execute" },
              { from: "cache", to: "name", label: "yes: reuse" },
              { from: "run", to: "name" },
            ],
          },
        },
        { type: "comparison", title: "Import forms", columns: [{ title: "You write" }, { title: "Verdict" }], rows: [
          { label: "`import math`", cells: ["`math.sqrt(16)`", "clear origin"], verdict: "good" },
          { label: "`from math import sqrt`", cells: ["`sqrt(16)`", "one name copied in"], verdict: "good" },
          { label: "`import statistics as stats`", cells: ["`stats.mean(...)`", "shorter name"], verdict: "good" },
          { label: "`from x import *`", cells: ["every public name", "origin unclear; may silently replace your names"], verdict: "bad" },
        ] },
        {
          type: "example",
          example: {
            title: "Top-level code runs on the first import only",
            lang: "python",
            code: "import importlib\nimport os\nimport sys\n\nwith open(\"tools.py\", \"w\", encoding=\"utf-8\") as f:\n    f.write(\"print(\\\"tools: top-level code runs\\\")\\nGREETING = \\\"hi\\\"\\n\")\nsys.path.insert(0, os.getcwd())\nimportlib.invalidate_caches()\nimport tools\nimport tools\nfrom tools import GREETING\nprint(GREETING, \"tools\" in sys.modules)\nprint(sys.path[0] == os.getcwd())",
            run: "cpython",
            output: { kind: "text", text: "tools: top-level code runs\nhi True\nTrue" },
            walkthrough: [
              { lines: [5, 8], md: "Write a module and put the working folder at the front of `sys.path` (as the lesson's Example 2 does)." },
              { lines: [9, 11], md: "Three imports, one `print`: later imports reuse the stored module." },
              { lines: [12, 12], md: "The module object lives in `sys.modules`." },
            ],
          },
        },
      ],
    },
    {
      id: "standard-library",
      heading: "The standard library",
      kicker: "3",
      covers: ["The standard library"],
      blocks: [
        {
          type: "mindmap",
          center: "standard library (no install)",
          branches: [
            { label: "used so far", tone: "result", children: ["csv", "json", "logging", "pathlib", "io", "sys"] },
            { label: "numbers", tone: "definition", children: ["math: roots, ceil, floor", "statistics: mean, median", "random: seeded numbers"] },
            { label: "tools", tone: "definition", children: ["collections: Counter, defaultdict", "itertools", "functools"] },
            { label: "system and time", children: ["os", "datetime (Day 23)"] },
          ],
          caption: "Before writing a utility yourself, check whether the standard library already has it.",
        },
      ],
    },
    {
      id: "own-module-package",
      heading: "Creating your own module and package",
      kicker: "4",
      layout: "wide",
      covers: ["Creating your own module and package"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "A project folder with a module and a package",
            desc: "main.py sits next to tools.py, so import tools works because the script's folder is first on sys.path. The shop folder holds __init__.py and pricing.py, which makes it a package: from shop import pricing or from shop.pricing import total.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "proj", label: "project folder (first on sys.path)", style: "solid" },
              { id: "pkg", label: "shop/ package", tone: "definition", style: "dashed" },
            ],
            nodes: [
              { id: "main", label: "main.py", sub: "the running script", group: "proj", shape: "doc" },
              { id: "tools", label: "tools.py", sub: "a module", group: "proj", shape: "doc" },
              { id: "init", label: "__init__.py", sub: "may be empty; runs on import", group: "pkg", shape: "doc" },
              { id: "pricing", label: "pricing.py", sub: "def total(...)", group: "pkg", shape: "doc" },
            ],
            edges: [
              { from: "main", to: "tools", label: "import tools" },
              { from: "main", to: "init", label: "from shop import pricing" },
              { from: "main", to: "pricing", label: "from shop.pricing import total", style: "dashed" },
            ],
          },
        },
        { type: "bullets", style: "cross", items: [
          "`ModuleNotFoundError`: the file is not in a `sys.path` folder, or the name is misspelled.",
          "A file named after a standard module (`random.py`) **hides** the real one.",
        ] },
        {
          type: "example",
          example: {
            title: "A local random.py hides the real module",
            lang: "python",
            code: "import os\nimport sys\n\nwith open(\"random.py\", \"w\", encoding=\"utf-8\") as f:\n    f.write(\"# my own file, unluckily named\\n\")\nsys.path.insert(0, os.getcwd())\nimport random\ntry:\n    random.choice([1, 2])\nexcept AttributeError as e:\n    print(\"AttributeError:\", e)",
            run: "cpython",
            output: { kind: "text", text: "AttributeError: module 'random' has no attribute 'choice'" },
            walkthrough: [{ lines: [6, 11], md: "The working folder is searched first, so `import random` finds the empty file: the lesson's confusing error. (No `importlib.invalidate_caches()` here: on Python 3.13 it imports `tempfile`, which itself imports the shadowed `random` and crashes.)" }],
          },
        },
        {
          type: "compare",
          left: { title: "Run directly: `python pricing.py`", tone: "definition", blocks: [{ type: "prose", md: "`__name__ == \"__main__\"`: the guarded block runs." }] },
          right: { title: "Imported: `import pricing`", tone: "result", blocks: [{ type: "prose", md: "`__name__ == \"pricing\"`: the guarded block is skipped; only the functions are loaded." }] },
          verdict: "`if __name__ == \"__main__\":` guards code that should run only when the file is a script.",
        },
      ],
    },
    {
      id: "pip-venv",
      heading: "Third-party packages, pip and virtual environments",
      kicker: "5",
      layout: "wide",
      covers: ["Third-party packages and pip", "Virtual environments"],
      blocks: [
        { type: "glossary", items: [
          { term: "PyPI", md: "the Python Package Index: hundreds of thousands of packages (`pandas`, `requests`, `pytest`)" },
          { term: "pip", md: "downloads and installs them: `pip install requests`" },
          { term: "version", md: "e.g. `2.31.0`; packages depend on other packages" },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "One shared place conflicts; one venv per project does not",
            desc: "pip installs packages from PyPI. If every project shares one site-packages folder, upgrading a library for project A breaks project B. With a virtual environment per project, each has its own interpreter link and its own site-packages, so versions do not collide.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "va", label: "project A: .venv", tone: "result", style: "solid" },
              { id: "vb", label: "project B: .venv", tone: "result", style: "solid" },
            ],
            nodes: [
              { id: "pypi", label: "PyPI", sub: "package index", shape: "db" },
              { id: "pip", label: "pip", sub: "of the active environment", shape: "service" },
              { id: "pya", label: "python link", group: "va" },
              { id: "spa", label: "site-packages", sub: "library v2", group: "va", shape: "db" },
              { id: "pyb", label: "python link", group: "vb" },
              { id: "spb", label: "site-packages", sub: "library v1", group: "vb", shape: "db" },
            ],
            edges: [
              { from: "pypi", to: "pip", label: "download" },
              { from: "pip", to: "spa", label: "install (A active)" },
              { from: "pip", to: "spb", label: "install (B active)", style: "dashed" },
            ],
            caption: "Versions are illustrative. A venv holds no project code: never copy it or commit it; rebuild it from requirements.",
          },
        },
        { type: "steps", items: [
          { title: "Create", md: "`python -m venv .venv`" },
          { title: "Activate", md: "macOS/Linux `source .venv/bin/activate`; Windows `.venv\\Scripts\\activate`. Prompt shows `(.venv)`." },
          { title: "Install", md: "`pip install ...` now goes into `.venv` only." },
          { title: "Leave", md: "`deactivate`." },
        ] },
        { type: "margin", md: "No activation needed if you call `.venv/bin/python` and `.venv/bin/pip` by path: how scripts and this lesson's examples do it." },
      ],
    },
    {
      id: "requirements",
      heading: "requirements.txt",
      kicker: "6",
      covers: ["requirements.txt"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["requirements.txt line"], rows: [["# data stack"], ["pandas>=2.0"], ["requests==2.31.0"], ["pytest"]], highlightRows: [0] }],
          op: "parse(line): name, op, version",
          opLang: "python",
          output: { type: "table", columns: ["name", "op", "version", "meaning"], rows: [["pandas", ">=", "2.0", "at least"], ["requests", "==", "2.31.0", "exactly"], ["pytest", "", "", "any version"]] },
          caption: "The comment line is skipped. Name, operator and version are Example 6's parsed output; the meaning column is from the lesson.",
        },
        { type: "comparison", title: "Recreate an environment", columns: [{ title: "Does" }], rows: [
          { label: "`pip freeze > requirements.txt`", cells: ["records exact installed versions of the active environment"] },
          { label: "`pip install -r requirements.txt`", cells: ["installs everything listed: how a teammate or server rebuilds it"] },
          { label: "pinned `==`", cells: ["reproducible runs"], verdict: "good" },
          { label: "open versions", cells: ["a later run may install something newer"], verdict: "neutral" },
        ] },
      ],
    },
    {
      id: "context",
      heading: "Misconception, this lesson's environment, why it matters",
      kicker: "7",
      covers: ["Common misconception", "About this lesson's environment", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "prose", md: "\"A venv is a copy of my project.\"" }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "prose", md: "It holds **no project code**: only an interpreter and installed packages. The project lives beside it." }] },
        },
        { type: "callout", tone: "tip", title: "Where these examples run", md: "The DataForge browser runner has no shell and no network, so it cannot make a venv or run pip. `bash run` examples run in a throwaway offline folder and print only stable facts (no versions or paths). Installing from PyPI is shown as text and practised with pure-Python logic (Example 6)." },
        { type: "callout", tone: "result", title: "Why it matters", md: "Reproducible environments turn \"it works on my machine\" into a pipeline that runs the same on a teammate's laptop and a server. Clean modules and packages keep a growing project readable." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: "import module\nfrom module import name\nimport module as short", caption: "Imports." },
        { type: "code", lang: "text", code: `python -m venv .venv
source .venv/bin/activate
pip install requests
pip freeze > requirements.txt
pip install -r requirements.txt
deactivate`, caption: "Create and use an environment (shell).", annotations: [
          { line: 1, note: "creates the folder `.venv`" },
          { line: 3, note: "after activation, installs into it" },
          { line: 4, note: "writes installed versions" },
          { line: 5, note: "reads the file back" },
        ] },
        { type: "table", columns: ["Name", "Meaning"], rows: [
          ["`import x`, `from x import y`, `import x as z`", "Three import forms."],
          ["`sys.path`", "List of folders searched for modules."],
          ["`sys.modules`", "Dictionary of modules already imported."],
          ["`__name__`", "The module's name, or `\"__main__\"` when run as a script."],
          ["`__init__.py`", "Marks a folder as a package."],
          ["`python -m venv DIR`", "Creates a virtual environment."],
          ["`pip install NAME`, `pip list`, `pip freeze`", "Install; list installed packages; list them as requirement lines."],
          ["`pip install -r FILE`", "Install every requirement in the file."],
          ["`NAME==1.2`, `NAME>=1.2`", "Exact version; minimum version."],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: import forms, your own module",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Import forms and the standard library", "Example 2: Your own module and `__name__`"],
      blocks: [
        { type: "code", lang: "python", code: `import math
from math import sqrt
import statistics as stats
from collections import Counter
import sys

print(math.sqrt(16), sqrt(81), math.ceil(2.1), math.floor(2.9))
data = [4, 8, 6, 5, 3, 9]
print(stats.mean(data), stats.median(data))
print(Counter("banana").most_common(2))
print("math" in sys.modules)`, caption: "Example 1", annotations: [
          { line: 7, note: "dotted and copied-in names reach the same functions" },
          { line: 10, note: "`Counter` counts items" },
          { line: 11, note: "a loaded module is in `sys.modules`" },
        ] },
        { type: "code", lang: "text", code: "4.0 9.0 3 2\n5.833333333333333 5.5\n[('a', 3), ('n', 2)]\nTrue", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `import importlib
import os
import sys

with open("pricing.py", "w", encoding="utf-8") as f:
    f.write('''def with_tax(price, rate=0.2):
    return round(price * (1 + rate), 2)

print("module name:", __name__)

if __name__ == "__main__":
    print("running as a script")
''')

sys.path.insert(0, os.getcwd())
importlib.invalidate_caches()
import pricing
print(pricing.with_tax(50))
print(pricing.with_tax(50, 0.1))
import pricing as again
print(again is pricing)`, caption: "Example 2 (tagged `python local`: the browser runner cannot import a module the program creates; exercises use `importlib.import_module(\"pricing\")`).", annotations: [
          { line: 9, note: "prints `pricing` on import, not `__main__`" },
          { line: 11, note: "the guard: skipped when imported" },
          { line: 15, note: "let the import find the new file" },
          { line: 21, note: "`True`: the same module object" },
        ] },
        { type: "code", lang: "text", code: "module name: pricing\n60.0\n55.0\nTrue", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: a package, creating a venv",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: A package", "Example 4: Create a virtual environment"],
      blocks: [
        { type: "code", lang: "python", code: `import importlib
import os
import sys

os.makedirs("shop", exist_ok=True)
with open(os.path.join("shop", "pricing.py"), "w", encoding="utf-8") as f:
    f.write("def total(prices):\\n    return sum(prices)\\n")
with open(os.path.join("shop", "__init__.py"), "w", encoding="utf-8") as f:
    f.write("from shop.pricing import total\\n")

sys.path.insert(0, os.getcwd())
importlib.invalidate_caches()
from shop import total
from shop.pricing import total as same
print(total([1.5, 2.5, 6]))
print(total is same)
import shop
print(sorted(name for name in dir(shop) if not name.startswith("_")))`, caption: "Example 3 (`python local`)", annotations: [
          { line: 9, note: "`__init__.py` re-exports `total`" },
          { line: 13, note: "short form thanks to `__init__.py`" },
          { line: 14, note: "full dotted path to the submodule" },
        ] },
        { type: "code", lang: "text", code: "10.0\nTrue\n['pricing', 'total']", caption: "Output shown in the lesson." },
        { type: "code", lang: "text", code: `python -m venv env
test -d env/bin && echo "environment folder created"
env/bin/python -c "import sys; print('inside venv:', sys.prefix != sys.base_prefix)"
env/bin/pip list --disable-pip-version-check | awk 'NR > 2 { print $1 }'`, caption: "Example 4 (shell, `bash run`)", annotations: [
          { line: 3, note: "the venv's own python: `prefix` differs from `base_prefix`" },
          { line: 4, note: "names only, versions stripped for stable output" },
        ] },
        { type: "code", lang: "text", code: "environment folder created\ninside venv: True\npip", caption: "Output shown in the lesson: a fresh venv holds only `pip`." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: requirements offline, parsing requirement lines",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 5: requirements.txt without a network", "Example 6: Reading requirement lines in Python"],
      blocks: [
        { type: "code", lang: "text", code: `cat > requirements.txt <<'EOF'
# data stack
pandas>=2.0
requests==2.31.0
pytest
EOF
grep -v '^#' requirements.txt
grep -vc '^#' requirements.txt
python -m venv env
: > empty.txt
env/bin/pip install -r empty.txt --disable-pip-version-check > /dev/null && echo "install finished"
env/bin/pip freeze --disable-pip-version-check | wc -l | tr -d ' '`, caption: "Example 5 (shell, `bash run`)", annotations: [
          { line: 1, note: "write the file by hand" },
          { line: 8, note: "count non-comment lines: 3" },
          { line: 11, note: "offline: an empty file installs nothing" },
          { line: 12, note: "freeze of a fresh venv: 0 lines" },
        ] },
        { type: "code", lang: "text", code: "pandas>=2.0\nrequests==2.31.0\npytest\n3\ninstall finished\n0", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `text = """# data stack
pandas>=2.0
requests==2.31.0
pytest
"""
installed = {"pandas": "2.2.1", "requests": "2.30.0", "pytest": "8.0.0"}

def parse(line):
    for op in ("==", ">="):
        if op in line:
            name, version = line.split(op)
            return name, op, version
    return line, "", ""

for line in text.splitlines():
    line = line.strip()
    if not line or line.startswith("#"):
        continue
    name, op, version = parse(line)
    have = installed[name]
    if op == "==":
        status = "ok" if have == version else f"wrong version (have {have})"
    else:
        status = "ok"
    print(f"{name:<9}{op:<3}{version:<7}{status}")`, caption: "Example 6", annotations: [
          { line: 6, note: "pretend installed versions" },
          { line: 11, note: "split on the operator" },
          { line: 17, note: "skip blanks and comments" },
          { line: 22, note: "only `==` pins are checked exactly" },
        ] },
        { type: "code", lang: "text", code: "pandas   >= 2.0    ok\nrequests == 2.31.0 wrong version (have 2.30.0)\npytest             ok", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "12",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Modules and environments at work", columns: [{ title: "Tool" }, { title: "Benefit" }], rows: [
          { label: "Reproducible projects", cells: ["`requirements.txt` + own venv (Example 5)", "a new teammate runs two commands, gets your versions"] },
          { label: "Shared helper code", cells: ["one module or package (Examples 2, 3)", "a fix is made once"] },
          { label: "Standard library first", cells: ["counting, statistics, dates, JSON, files (Example 1)", "light, easy-to-deploy scheduled jobs"] },
          { label: "Auditing dependencies", cells: ["check versions against pins (Example 6)", "what CI does before deploying a pipeline"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "13",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "installing with no venv active: system Python conflicts",
            "a file called `random.py` or `json.py`",
            "`ModuleNotFoundError` from the wrong environment or folder",
            "package folder without `__init__.py`",
            "`from x import *`",
            "committing or zipping the venv folder",
            "test code at module top level, no guard",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "create and activate a venv first",
            "names that do not shadow modules",
            "check `which python` and `pip list`",
            "add `__init__.py`",
            "import the names you need",
            "share `requirements.txt`",
            "`if __name__ == \"__main__\":`",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Imports", md: "`import x`, `from x import y`, `import x as z`" },
          { term: "Module / package", md: "file / folder with `__init__.py`; guard: `if __name__ == \"__main__\":`" },
          { term: "venv", md: "`python -m venv .venv`, then `source .venv/bin/activate` (Windows: `.venv\\Scripts\\activate`)" },
          { term: "pip", md: "`pip install name`, `pip freeze > requirements.txt`, `pip install -r requirements.txt`" },
          { term: "Specifiers", md: "`==` exact, `>=` minimum, `#` comment" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 23 preview",
      kicker: "14",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Module", md: "`textutils.py` with `shout(text)`: upper case plus `!`; a second script imports it." },
          { title: "Environment", md: "Create a venv in the folder, activate it, run `pip list`." },
          { title: "Requirements", md: "Write `requirements.txt` with `requests>=2.0`." },
          { title: "Check", md: "`shout(\"hi\")` prints `HI!`; `pip list` shows only pip itself; the prompt shows the env name." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 23 (dates and times)", md: "Import `datetime`, call `datetime.date(2026, 3, 1)`, and think about why \"last month\" is harder than \"30 days ago\"." },
      ],
    },
  ],
  takeaways: [
    "`import` searches `sys.path`, runs a module once and caches it in `sys.modules`.",
    "Prefer `import x`, `from x import y` or `import x as z`; avoid `import *`.",
    "Module = `.py` file; package = folder with `__init__.py`; never shadow a standard module name.",
    "`__name__ == \"__main__\"` only when the file runs directly: guard script code with it.",
    "One venv per project: `python -m venv .venv`, activate, never commit it.",
    "`pip freeze > requirements.txt` records; `pip install -r requirements.txt` recreates; pin with `==`.",
  ],
});
