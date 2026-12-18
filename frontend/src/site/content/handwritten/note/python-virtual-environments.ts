import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/python/python-virtual-environments.md (/notes/python-virtual-environments). Converter D2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:python-virtual-environments",
  sourceHash: "df5f379ac265",
  title: "Virtual environments: one interpreter and package set per project",
  summary: "A venv is a directory with an interpreter link, pyvenv.cfg and its own site-packages; activation only puts its bin/ first on PATH, sys.prefix != sys.base_prefix detects it, and pinned requirements reproduce it in CI and Docker.",
  author: "D2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["lead: fixed example 'Inside a freshly created venv (host-independent version)' for CI on Linux: line 9 now leaves out the lib64 link that 64-bit Linux venvs add (CI printed ['bin', 'include', 'lib', 'lib64', 'pyvenv.cfg']); walkthrough lines 6-9 explain it. Printed output unchanged. Please re-check content and visual.", "Content: read source and note side by side in full; sourceHash matches. Definition, why-it-matters, 4 how-it-works steps (sequence diagram: base python creates .venv, activate edits the shell PATH/VIRTUAL_ENV, pip install writes site-packages, sys.prefix vs sys.base_prefix) match the source; all 4 source code blocks verbatim (Mermaid redrawn with the same 5 nodes and 4 edges); added host-independent venv example and the unpinned-packages example run in CPython 3.14 and match the pasted output; walkthrough line refs (6-9, 10-11, 13-17; 13-15, 16-17) and annotation lines correct; 4 mistakes, 4 best practices, 3 exercises and 4 interview answers carried; takeaways = Quick revision verbatim.", "Visual FAIL (section 'how-it-works', sequence diagram 'Create, activate, install: what each step changes'; rule 9): the four message labels are 45-60 characters (e.g. '1. python3 -m venv .venv: link interpreter, write pyvenv.cfg') and the .venv lane sub is 39 ('bin/ · lib/…/site-packages · pyvenv.cfg'). At 390 px the three lanes are about 90 px wide, so they wrap into 5-6 line blocks and unbreakable tokens are hard-split mid-word: '.venv/lib/pytho|nX.Y/site-pack|ages', 'lib/…/site-pack|ages'. Desktop renders fine. Right: keep each message line at 24 characters or fewer with explicit line breaks and drop the long path, e.g. '1. python3 -m venv .venv' / '2. activate: PATH first' / '3. pip install → .venv' / '4. sys.prefix = .venv', and the lane sub 'bin/ · lib/ · pyvenv.cfg'; put the detail (site-packages path, VIRTUAL_ENV, base_prefix) in the desc or a caption. Everything else passed: preview build dist-site-h3r, e2e/dual-qa-h3r.spec.ts at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no horizontal overflow, format switcher present, one h1 and no skipped heading levels, every diagram SVG non-empty, no clipped or overlapping SVG text, axe colour contrast clean. Mobile-dark screenshots of every figure read (docs/dual-format/qa/screens/H3r/). Rule 9 checked: edge directions, node meanings and walkthrough/annotation line refs match the code. PDF (src/test/dualQaPdfH3.test.ts, h3-pdf.json): renders, every heading present, nothing outside the page, no blank page.", "X3: fixed how-it-works sequence labels to <=24 chars (messages and .venv/ node sub); detail moved to the diagram caption.", "HP1 re-check: sequence message labels and the .venv sub are 24 characters or fewer and wrap at spaces at 390 px; detail moved to the caption. Engine only: base lane sub 'sys.base_prefi/x' splits mid-token at 390 px (B2s item 7). Gate npx vitest run src/test/handwrittenNotes.test.ts green for this note. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/).", "HP1 re-check (CI lib64 fix): content passed: example code run with .venv-daily CPython 3.14.6 prints exactly the note output text (3 lines); line 9 filters lib64; walkthrough refs 6-9, 10-11, 13-17 match code lines (6 with, 9 print, 10-11 cfg, 13-17 probe/run); new sentence accurate (venv adds lib64 -> lib symlink on 64-bit POSIX except macOS and Cygwin). Diff vs before: only line 9, the walkthrough 6-9 sentence and the review block. Visual passed: preview build dist-site-hp1v, /handwritten/note/python-virtual-environments at 390 and 1280 px, light and dark: 200, 0 console errors, no page horizontal overflow, example heading, line 9 and lib64 sentence present; 390 px screenshot shows the code block rendering with line 9 and scrolling inside itself. PDF (src/test/dualQaPdfP1.test.ts filtered to this note) passes; text has the example heading and line 9 (comment wraps to a second line). Gate vitest handwrittenNotes.test.ts -t python-virtual-environments green."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Virtual environment", md: "A **directory** with a Python interpreter link and its **own `site-packages`**. Activating it puts its `bin/` first on `PATH`, so `python` and `pip` use that directory." },
        { type: "prose", md: "Two pipelines on one machine need **pandas 1.5** and **pandas 2.2**. A single global install cannot satisfy both." },
        {
          type: "bullets", style: "check",
          items: [
            "**Reproducible builds**: the same `requirements.txt` gives the same packages in CI, Docker and on a laptop.",
            "No conflicts between projects.",
            "No `sudo pip install` into the system Python.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: a directory plus a PATH change",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "sequence",
            title: "Create, activate, install: what each step changes",
            desc: "python3 -m venv .venv creates the .venv directory with an interpreter link and pyvenv.cfg. source .venv/bin/activate edits the shell: it prepends .venv/bin to PATH and sets VIRTUAL_ENV. pip install then writes packages into .venv/lib/pythonX.Y/site-packages. Inside that interpreter sys.prefix points at .venv while sys.base_prefix still points at the base install.",
            provenance: "conceptual",
            lanes: [{ id: "shell", label: "your shell" }, { id: "venv", label: ".venv/ directory" }, { id: "base", label: "base Python install" }],
            nodes: [
              { id: "shell", label: "shell", sub: "PATH, VIRTUAL_ENV", lane: "shell" },
              { id: "venv", label: ".venv/", sub: "bin/ · lib/ · pyvenv.cfg", lane: "venv", tone: "definition" },
              { id: "base", label: "python3", sub: "sys.base_prefix", lane: "base" },
            ],
            edges: [
              { id: "e1", from: "base", to: "venv", label: "1. python3 -m venv .venv", kind: "message" },
              { id: "e2", from: "venv", to: "shell", label: "2. prepend bin/ to PATH", kind: "message" },
              { id: "e3", from: "shell", to: "venv", label: "3. pip install", kind: "message", tone: "result" },
              { id: "e4", from: "venv", to: "base", label: "4. sys.prefix = .venv", kind: "return", style: "dashed" },
            ],
            caption: "Step 1 links the interpreter and writes pyvenv.cfg. Step 2 (activate) prepends .venv/bin to PATH and sets VIRTUAL_ENV. Step 3 writes packages into .venv/lib/pythonX.Y/site-packages. Step 4: sys.prefix is .venv while sys.base_prefix still points at the base install.",
          },
        },
        { type: "margin", tone: "definition", md: "Activation is optional: calling `.venv/bin/python` directly uses the venv too." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: the venv workflow and requirements.txt",
      kicker: "3",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "text",
          code: "python3 -m venv .venv\nsource .venv/bin/activate          # Windows: .venv\\Scripts\\activate\npython -m pip install --upgrade pip\npip install pandas==2.2.2 psycopg[binary]==3.2.1\npip freeze > requirements.txt\npip install -r requirements.txt    # on another machine\ndeactivate",
          caption: "Shell (not executed here).",
          annotations: [
            { line: 1, note: "Create `.venv` at the repo root." },
            { line: 2, note: "Activate: `bin/` first on `PATH`." },
            { line: 3, note: "`python -m pip`: pip of **this** interpreter." },
            { line: 4, note: "Pin exact versions." },
            { line: 5, note: "Record exactly what is installed." },
            { line: 6, note: "Reproduce on another machine." },
            { line: 7, note: "Back to the normal `PATH`." },
          ],
        },
        { type: "code", lang: "text", code: "# requirements.txt\npandas==2.2.2\nnumpy==1.26.4\npsycopg[binary]==3.2.1", caption: "`requirements.txt`: every package pinned with `==`." },
      ],
    },
    {
      id: "examples",
      heading: "Examples: detect a venv, create one in code",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "import sys\n\nin_venv = sys.prefix != sys.base_prefix\nprint(\"prefix:\", sys.prefix)\nprint(\"inside a virtual environment:\", in_venv)",
          caption: "Check from code whether you are inside a venv. Output depends on the machine (it prints your `sys.prefix`), so it is not reproduced here.",
          annotations: [{ line: 3, note: "In a venv `sys.prefix` is the venv; `sys.base_prefix` is the base install." }],
        },
        {
          type: "code", lang: "python",
          code: "import os\nimport tempfile\nimport venv\n\nwith tempfile.TemporaryDirectory() as d:\n    target = os.path.join(d, \"env\")\n    venv.EnvBuilder(with_pip=False).create(target)\n    print(sorted(os.listdir(target)))\n    print(open(os.path.join(target, \"pyvenv.cfg\")).read().splitlines()[0])",
          caption: "Create a venv programmatically in a temp directory (without pip, so it is fast). Its `home = ...` line names a machine-specific path.",
          annotations: [
            { line: 7, note: "`with_pip=False`: skip installing pip." },
            { line: 9, note: "First line of `pyvenv.cfg`: `home = <base interpreter dir>`." },
          ],
        },
        {
          type: "example",
          example: {
            title: "Inside a freshly created venv (host-independent version)",
            lang: "python",
            code: "import os\nimport subprocess\nimport tempfile\nimport venv\n\nwith tempfile.TemporaryDirectory() as d:\n    target = os.path.join(d, \"env\")\n    venv.EnvBuilder(with_pip=False).create(target)\n    print(sorted(n for n in os.listdir(target) if n != \"lib64\"))  # 64-bit Linux adds a lib64 link\n    cfg = open(os.path.join(target, \"pyvenv.cfg\")).read()\n    print([line.split(\" = \")[0] for line in cfg.splitlines()])\n\n    probe = (\"import sys; print(sys.prefix != sys.base_prefix, \"\n             \"sys.prefix.endswith('env'), sys.path[-1].endswith('site-packages'))\")\n    env_python = os.path.join(target, \"bin\", \"python\")\n    out = subprocess.run([env_python, \"-I\", \"-c\", probe], capture_output=True, text=True)\n    print(\"inside the new env:\", out.stdout.strip())",
            run: "cpython",
            output: { kind: "text", text: "['bin', 'include', 'lib', 'pyvenv.cfg']\n['home', 'include-system-site-packages', 'version', 'executable', 'command']\ninside the new env: True True True" },
            walkthrough: [
              { lines: [6, 9], md: "Same creation as above: the venv is just `bin`, `include`, `lib` and `pyvenv.cfg`. On 64-bit Linux there is also `lib64`, a link to `lib`; line 9 leaves it out so the output is the same on every host." },
              { lines: [10, 11], md: "Print only the `pyvenv.cfg` keys (values are host paths)." },
              { lines: [13, 17], md: "Run the new env's own `python`: `sys.prefix != sys.base_prefix`, the prefix is the env dir, packages go to its `site-packages`." },
            ],
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: one environment per project",
      kicker: "5",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Each project owns its venv; the base interpreter is shared read-only",
            desc: "The system Python 3.11 is the base for two environments: project-a/.venv with pandas 1.5 and project-b/.venv with pandas 2.2. project-b's requirements.txt defines its environment, and the same file rebuilds it in CI and in the Docker image.",
            provenance: "conceptual",
            direction: "down",
            groups: [
              { id: "a", label: "project-a", tone: "definition", style: "dashed" },
              { id: "b", label: "project-b", tone: "result", style: "dashed" },
            ],
            nodes: [
              { id: "base", label: "System Python 3.11", sub: "shared, read-only", shape: "service" },
              { id: "envA", label: "project-a/.venv", sub: "pandas 1.5", group: "a" },
              { id: "envB", label: "project-b/.venv", sub: "pandas 2.2", group: "b" },
              { id: "req", label: "requirements.txt", group: "b", shape: "doc" },
              { id: "ci", label: "CI and Docker image", tone: "advanced", shape: "service" },
            ],
            edges: [
              { from: "base", to: "envA" },
              { from: "base", to: "envB" },
              { from: "req", to: "envB", label: "pip install -r" },
              { from: "envB", to: "ci", label: "same pins" },
            ],
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: flag unpinned packages before a deploy",
      kicker: "6",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Parse requirements.txt and flag unpinned packages",
            lang: "python",
            code: "import re\n\nrequirements = \"\"\"\npandas==2.2.2\nnumpy>=1.26\nrequests\n# comment line\npsycopg[binary]==3.2.1\n\"\"\"\n\nunpinned = []\nfor line in requirements.splitlines():\n    line = line.split(\"#\")[0].strip()\n    if not line:\n        continue\n    if \"==\" not in line:\n        unpinned.append(re.split(r\"[<>=!\\[]\", line)[0])\nprint(\"unpinned:\", unpinned)",
            run: "cpython",
            output: { kind: "text", text: "unpinned: ['numpy', 'requests']" },
            walkthrough: [
              { lines: [13, 15], md: "Drop comments and blank lines." },
              { lines: [16, 17], md: "No `==` means not pinned; split off version specifiers and extras to get the name." },
            ],
          },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["requirements line"], rows: [["pandas==2.2.2"], ["numpy>=1.26"], ["requests"], ["# comment line"], ["psycopg[binary]==3.2.1"]], highlightRows: [1, 2] }],
          op: "keep lines without ==, name only",
          opLang: "text",
          output: { type: "table", columns: ["unpinned"], rows: [["numpy"], ["requests"]], tone: "warning" },
          caption: "`>=` is a range, not a pin: a new numpy release could break the nightly job.",
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and best practices",
      kicker: "7",
      tone: "warning",
      covers: ["Common mistakes", "Performance and best practices"],
      blocks: [
        {
          type: "comparison",
          title: "Mistake → fix",
          columns: [{ title: "Mistake", tone: "warning" }, { title: "Fix", tone: "result" }],
          rows: [
            { label: "Wrong pip", cells: ["`pip` belonging to another interpreter", "`python -m pip`"], verdict: "good" },
            { label: "Git", cells: ["committing `.venv/`", "commit `requirements.txt` or a lock file; `.venv/` in `.gitignore`"], verdict: "good" },
            { label: "Pins", cells: ["unpinned versions", "exact pins; pip-tools, Poetry or uv for lock files"], verdict: "good" },
            { label: "Moving", cells: ["moving a venv folder (absolute paths inside)", "recreate it"], verdict: "good" },
          ],
        },
        {
          type: "bullets", style: "check",
          items: [
            "One venv per project, named `.venv` at the repo root.",
            "In Docker, install requirements in a **separate layer** so it caches.",
            "`--no-cache-dir` in images to keep them small.",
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
        "What problem does a virtual environment solve?",
        "What does activation actually do?",
        "How do you reproduce an environment on a server?",
        "Why use python -m pip instead of pip?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Which command records the exact installed versions?", md: "`pip freeze > requirements.txt`." },
            { title: "Detect a venv from inside Python?", md: "`sys.prefix != sys.base_prefix` (run in section 4)." },
            { title: "Should `.venv/` go into git?", md: "No. Commit `requirements.txt` (or a lock file) and add `.venv/` to `.gitignore`." },
            { title: "What problem does a venv solve?", md: "It isolates dependencies per project, so versions do not conflict and builds are reproducible." },
            { title: "What does activation do?", md: "Prepends the venv `bin/` to `PATH` and sets `VIRTUAL_ENV`. You can skip it and call `.venv/bin/python` directly." },
            { title: "Reproduce an environment on a server?", md: "Fresh venv, then `pip install -r requirements.txt` with pinned versions." },
            { title: "Why `python -m pip`?", md: "pip runs for the same interpreter you call: no installs into the wrong environment." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`python3 -m venv .venv`, then `source .venv/bin/activate`.",
    "`pip freeze > requirements.txt` to pin.",
    "`pip install -r requirements.txt` to reproduce.",
    "`sys.prefix != sys.base_prefix` means inside a venv.",
    "Never commit `.venv`; recreate instead of moving it.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 4, reason: "Mermaid flowchart source; redrawn as the per-project architecture diagram in section 5." }],
});
