import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Source fenced code blocks of content/daily/days/e156.md, verbatim and in file order (index = position in the lesson). */
const SRC: string[] = [
  /* 0 */ "orders-pipeline/\n  pyproject.toml\n  config.toml\n  src/\n    pipeline/\n      __init__.py\n      __main__.py\n      cli.py\n      config.py\n  tests/\n    test_config.py",
  /* 1 */ "[build-system]\nrequires = [\"setuptools>=68\"]\nbuild-backend = \"setuptools.build_meta\"\n\n[project]\nname = \"orders-pipeline\"\nversion = \"0.1.0\"\nrequires-python = \">=3.11\"\ndependencies = [\"pandas>=2.2,<3\", \"requests>=2.31\"]\n\n[project.optional-dependencies]\ndev = [\"pytest>=8\"]\n\n[project.scripts]\norders-load = \"pipeline.cli:main\"",
  /* 2 */ "python -m package            # run package.__main__\npython -m package.module     # run one module\npip install -e .             # editable install (needs an index; not run here)",
  /* 3 */ "import tomllib\n\nwith open(\"config.toml\", \"rb\") as handle:\n    data = tomllib.load(handle)\ndata = tomllib.loads(text)",
  /* 4 */ "mkdir -p work/src/pipeline work/tests && cd work\ntouch src/pipeline/__init__.py tests/test_config.py\nprintf '[default]\\nbatch_size = 100\\ndb_url = \"sqlite:///dev.db\"\\n\\n[prod]\\nbatch_size = 1000\\ndb_url = \"postgresql://prod-host/warehouse\"\\n' > config.toml\nfind . -type f | sort",
  /* 5 */ "./config.toml\n./src/pipeline/__init__.py\n./tests/test_config.py",
  /* 6 */ "mkdir -p work/src/pipeline && cd work\ntouch src/pipeline/__init__.py\nprintf '[default]\\nbatch_size = 100\\ndb_url = \"sqlite:///dev.db\"\\n\\n[prod]\\nbatch_size = 1000\\ndb_url = \"postgresql://prod-host/warehouse\"\\n' > config.toml\ncat > src/pipeline/config.py <<'EOF'\nimport os\nimport tomllib\n\n\ndef load_config(path, env=None, environ=None):\n    environ = os.environ if environ is None else environ\n    env = env or environ.get(\"PIPELINE_ENV\", \"default\")\n    with open(path, \"rb\") as handle:\n        data = tomllib.load(handle)\n    cfg = {**data[\"default\"], **data.get(env, {})}\n    if \"PIPELINE_DB_URL\" in environ:\n        cfg[\"db_url\"] = environ[\"PIPELINE_DB_URL\"]\n    cfg[\"env\"] = env\n    return cfg\nEOF\ncat > src/pipeline/cli.py <<'EOF'\nimport argparse\n\nfrom pipeline.config import load_config\n\n\ndef main(argv=None):\n    parser = argparse.ArgumentParser(prog=\"pipeline\")\n    parser.add_argument(\"--config\", default=\"config.toml\")\n    args = parser.parse_args(argv)\n    cfg = load_config(args.config)\n    print(f\"env={cfg['env']} batch_size={cfg['batch_size']} db={cfg['db_url']}\")\n    return 0\nEOF\ncat > src/pipeline/__main__.py <<'EOF'\nfrom pipeline.cli import main\n\nraise SystemExit(main())\nEOF\nexport PYTHONPATH=src PYTHONDONTWRITEBYTECODE=1\npython -m pipeline\nPIPELINE_ENV=prod python -m pipeline\nPIPELINE_ENV=prod PIPELINE_DB_URL=postgresql://test-host/scratch python -m pipeline\npython -m pipeline --config missing.toml 2>/dev/null || echo \"exit=$?\"",
  /* 7 */ "env=default batch_size=100 db=sqlite:///dev.db\nenv=prod batch_size=1000 db=postgresql://prod-host/warehouse\nenv=prod batch_size=1000 db=postgresql://test-host/scratch\nexit=1",
  /* 8 */ "import tomllib\n\ntext = \"\"\"\n[project]\nname = \"orders-pipeline\"\nversion = \"0.1.0\"\nrequires-python = \">=3.11\"\ndependencies = [\"pandas>=2.2,<3\", \"requests>=2.31\"]\n\n[project.optional-dependencies]\ndev = [\"pytest>=8\"]\n\n[project.scripts]\norders-load = \"pipeline.cli:main\"\n\"\"\"\nproject = tomllib.loads(text)[\"project\"]\nprint(project[\"name\"], project[\"version\"])\nprint(len(project[\"dependencies\"]), project[\"optional-dependencies\"][\"dev\"])\nfor command, target in project[\"scripts\"].items():\n    module, function = target.split(\":\")\n    print(command, \"->\", module, function)",
  /* 9 */ "orders-pipeline 0.1.0\n2 ['pytest>=8']\norders-load -> pipeline.cli main",
  /* 10 */ "import tomllib\n\nTEXT = \"\"\"\n[default]\nbatch_size = 100\ndb_host = \"localhost\"\n\n[prod]\nbatch_size = 1000\ndb_host = \"warehouse.internal\"\n\"\"\"\n\n\ndef load(env, environ):\n    data = tomllib.loads(TEXT)\n    cfg = {**data[\"default\"], **data.get(env, {})}\n    if \"DB_PASSWORD\" not in environ:\n        raise KeyError(\"DB_PASSWORD is not set\")\n    cfg[\"db_password_set\"] = True\n    return cfg\n\n\nprint(load(\"dev\", {\"DB_PASSWORD\": \"x\"}))\nprint(load(\"prod\", {\"DB_PASSWORD\": \"x\"}))\ntry:\n    load(\"prod\", {})\nexcept KeyError as error:\n    print(\"error:\", error)",
  /* 11 */ "{'batch_size': 100, 'db_host': 'localhost', 'db_password_set': True}\n{'batch_size': 1000, 'db_host': 'warehouse.internal', 'db_password_set': True}\nerror: 'DB_PASSWORD is not set'",
];

const EX_PATH = "import os\nimport subprocess\nimport sys\n\npkg = os.path.join(\"proj\", \"src\", \"pipeline\")\nos.makedirs(pkg)\nfiles = {\n    \"__init__.py\": \"\",\n    \"config.py\": \"def load_config():\\n    return {'env': 'default'}\\n\",\n    \"cli.py\": \"from pipeline.config import load_config\\nprint('cli ok:', load_config())\\n\",\n}\nfor name, body in files.items():\n    with open(os.path.join(pkg, name), \"w\") as handle:\n        handle.write(body)\n\nfile_form = subprocess.run([sys.executable, \"src/pipeline/cli.py\"], cwd=\"proj\", capture_output=True, text=True)\nprint(\"file form:\", file_form.returncode, file_form.stderr.strip().splitlines()[-1])\nmodule_form = subprocess.run([sys.executable, \"-m\", \"pipeline.cli\"], cwd=\"proj\", env={\"PYTHONPATH\": \"src\"}, capture_output=True, text=True)\nprint(\"-m form:\", module_form.returncode, module_form.stdout.strip())";

/** Handwritten counterpart of content/daily/days/e156.md (Daily engineer path, day 156). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:e156",
  sourceHash: "00207d7a4b0f",
  title: "Day 156: Configuring and packaging pipelines",
  summary: "Turn a pipeline script into a package: the src layout, a pyproject.toml with dependencies and an entry point, running with python -m instead of a file path, configuration layered from a TOML file, an environment table and environment variables with secrets only from the environment, and pinned versions for reproducible deployments.",
  author: "TE08",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX1", notes: ["lead: fixed 'Three configuration layers' edge label (merged over -> overridden by) per HTE08 [minor].", 
    "Content: changes-requested [minor] x1 (HTE08, 2026-12-23). sourceHash matches (gate); read side by side with daily/days/e156.md in full; all 12 source fences verbatim (script); 2 python run blocks re-run with .venv-daily -I and 2 bash run blocks re-run with macOS bash (all match); 'Both forms, run for real' re-run (file form exit 1 ModuleNotFoundError, -m form exit 0: match); bash revision solution re-run with .venv-daily python (dev, exit=0, prod, exit=0); annotations and walkthrough lines checked line by line.",
    "environments / diagram 'Three configuration layers', edge d → e | label \"merged over\" | label \"overridden by\" [minor] (the edge runs from [default] to [prod], so 'merged over' reads as defaults merged over prod; the desc and Example 2 line 14 merge the [prod] table over the defaults)",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (4 drawn); PDF JSON 14 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; DOM JSON qa/tn/daily-engineer-08-visual-{desktop,mobile}.json at 1280 and 390 px, light and dark: 200, overflow 0, switcher 1, 6 SVGs none empty/clipped/overlapping, no heading skips, no contrast flags, 0 console errors. Limitation: no screenshots, so pixel-level rendering is not checked.",
    "HX1 re-check: diff = review block plus the one edge label only. Edge d(default) to e(prod) now reads 'overridden by', which matches the diagram desc and Example 2 (prod table merged over defaults); other edges unchanged. gate handwrittenNotes day:e156 passed; static and PDF checks passed (dl-fix-1); DOM visual JSON dl-fix-1-visual-desktop/mobile.json was not present at check time (limitation, not blocking a content-only fix).",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Lay out a pipeline project: `src` folder, a **package**, tests and a `pyproject.toml`.",
          "Read a `pyproject.toml`: metadata, dependencies, optional dependencies, **entry points**.",
          "Run a package with `python -m`; expose a command through an entry point.",
          "Load environment-specific settings from TOML with `tomllib`, override them with environment variables, keep **secrets out of files**.",
        ] },
      ],
    },
    {
      id: "script-to-package",
      heading: "From a script to a package",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "From a script to a package"],
      blocks: [
        { type: "compare",
          left: { title: "One loose script", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "Reads `config.toml` relative to where **you** stand.",
            "Breaks when a scheduler calls it from another folder.",
            "Cannot test one function without running everything.",
          ] }] },
          right: { title: "A package", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "A folder with `__init__.py`; its modules can be `import`ed.",
            "Installed or on the import path: works from **any** working directory.",
            "A second person and a scheduler run it the same way.",
          ] }] },
        },
        { type: "code", lang: "text", code: SRC[0], caption: "The **src layout**.", annotations: [
          { line: 2, note: "Project description." },
          { line: 3, note: "Non-secret settings, one table per environment." },
          { line: 5, note: "The package: the code lives here." },
          { line: 7, note: "Run by `python -m pipeline`." },
          { line: 10, note: "Tests apart from the code." },
        ] },
        { type: "callout", tone: "definition", title: "Why `src/`", md: "With code at the top level, tests import the **local folder** even when the package is not installed correctly, and a packaging error is found only on the server. With `src`, the import works **only** if the package is properly on the path." },
      ],
    },
    {
      id: "pyproject",
      heading: "pyproject.toml",
      kicker: "3",
      layout: "wide",
      covers: ["pyproject.toml"],
      blocks: [
        { type: "callout", tone: "definition", title: "TOML", md: "`key = value` lines, `[table]` headings, lists in brackets. Python 3.11+ reads it with the standard **`tomllib`** module." },
        { type: "code", lang: "text", code: SRC[1], caption: "`pyproject.toml`: the standard file that describes a Python project.", annotations: [
          { line: 1, note: "Which tool builds the package." },
          { line: 8, note: "Minimum Python." },
          { line: 9, note: "Runtime dependencies with version specifiers." },
          { line: 12, note: "Extras: tools only for development." },
          { line: 15, note: "Entry point: command = `module:function`." },
        ] },
        { type: "comparison", title: "Version specifiers", columns: [{ title: "Form" }, { title: "Meaning" }], rows: [
          { label: "range", cells: ["`>=2.2,<3`", "any release in the range"] },
          { label: "pin", cells: ["`==2.2.2`", "exactly that release"] },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "What orders-load does after install",
            desc: "The [project.scripts] line orders-load = \"pipeline.cli:main\" creates a command. Running it imports the module pipeline.cli and calls its function main. Installing needs a package index and is not run in this lesson; in development you use pip install -e . inside a virtual environment.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "cmd", label: "$ orders-load", shape: "pill" },
              { id: "imp", label: "import pipeline.cli", sub: "module part" },
              { id: "call", label: "call main()", sub: "function part", tone: "result" },
            ],
            edges: [
              { from: "cmd", to: "imp", label: "module:" },
              { from: "imp", to: "call", label: ":function" },
            ],
            caption: "Install in development mode with `pip install -e .` in a virtual environment (needs an index; not run here).",
          },
        },
      ],
    },
    {
      id: "running",
      heading: "Running a package",
      kicker: "4",
      layout: "wide",
      covers: ["Running a package"],
      blocks: [
        { type: "comparison", title: "Two ways to start the same code", columns: [{ title: "Runs" }, { title: "Imports" }], rows: [
          { label: "`python -m pipeline`", cells: ["`pipeline.__main__`, package imported properly", "work"], verdict: "good" },
          { label: "`python -m pipeline.cli`", cells: ["one module", "work"], verdict: "good" },
          { label: "`python src/pipeline/cli.py`", cells: ["the file", "break: `from pipeline.config import ...` fails"], verdict: "bad" },
        ], note: "`__main__.py` usually holds `raise SystemExit(main())`: the return value becomes the process **exit code** (Day 153)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Why the file form fails",
            desc: "Python builds its import path from the folder of the script you run. python src/pipeline/cli.py puts src/pipeline on the path, not src. from pipeline.config then looks for a folder pipeline inside src/pipeline, finds none and raises ModuleNotFoundError. With python -m pipeline.cli and src on the path (installed, or PYTHONPATH=src) the name pipeline resolves to src/pipeline.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "f", label: "run the file", sub: "src/pipeline/cli.py" },
              { id: "fp", label: "path: src/pipeline", sub: "the script's folder" },
              { id: "ferr", label: "ModuleNotFoundError", sub: "no pipeline/ inside it", tone: "warning", shape: "note" },
              { id: "m", label: "python -m pipeline.cli", sub: "PYTHONPATH=src" },
              { id: "mp", label: "path: src", sub: "installed or PYTHONPATH" },
              { id: "mok", label: "pipeline found", sub: "= src/pipeline", tone: "result", shape: "note" },
            ],
            edges: [
              { from: "f", to: "fp" },
              { from: "fp", to: "ferr", label: "import pipeline" },
              { from: "m", to: "mp" },
              { from: "mp", to: "mok", label: "import pipeline" },
            ],
            caption: "The same rule explains a pipeline that works in your editor and fails under a scheduler: another start folder, another path.",
          },
        },
        {
          type: "example",
          example: {
            title: "Both forms, run for real",
            lang: "python",
            code: EX_PATH,
            run: "cpython",
            output: { kind: "text", text: "file form: 1 ModuleNotFoundError: No module named 'pipeline'\n-m form: 0 cli ok: {'env': 'default'}" },
            walkthrough: [
              { lines: [5, 14], md: "A tiny `src/pipeline` package in the working folder; `cli.py` imports `pipeline.config`." },
              { lines: [16, 17], md: "The file form: exit code 1 and the error the lesson's trace predicts." },
              { lines: [18, 19], md: "`-m` with `PYTHONPATH=src`: the import resolves, exit code 0." },
            ],
          },
        },
      ],
    },
    {
      id: "environments",
      heading: "Environments and configuration",
      kicker: "5",
      layout: "wide",
      covers: ["Environments and configuration"],
      blocks: [
        { type: "comparison", title: "\"Environment\" means two things", columns: [{ title: "What it is" }, { title: "Example" }], rows: [
          { label: "Virtual environment", cells: ["isolated set of installed packages for one project", "two projects, two pandas versions"] },
          { label: "Deployment environment", cells: ["where the pipeline runs; settings differ", "dev, test, prod: database, batch size, log level"] },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Three configuration layers",
            desc: "Settings start from the [default] table of config.toml. The table named by PIPELINE_ENV is merged over it. Environment variables are applied last. Secrets such as passwords come only from environment variables or a secrets manager, never from a committed file.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "d", label: "[default] table", sub: "non-secret defaults", shape: "doc" },
              { id: "e", label: "[prod] table", sub: "picked by PIPELINE_ENV", shape: "doc" },
              { id: "v", label: "environment vars", sub: "override last", tone: "definition" },
              { id: "s", label: "secrets", sub: "env or secrets manager", tone: "warning" },
              { id: "cfg", label: "final config", shape: "pill", tone: "result" },
            ],
            edges: [
              { from: "d", to: "e", label: "overridden by" },
              { from: "e", to: "v", label: "then" },
              { from: "v", to: "cfg" },
              { from: "s", to: "cfg", label: "only path in" },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "Misconception: committing a secrets file \"just for now\"", md: "It stays in the **history** after you delete it." },
      ],
    },
    {
      id: "dependencies",
      heading: "Dependencies and reproducibility",
      kicker: "6",
      covers: ["Dependencies and reproducibility"],
      blocks: [
        { type: "comparison", title: "How much a specifier lets change", columns: [{ title: "Who uses it" }, { title: "Risk" }], rows: [
          { label: "no version", cells: ["nobody should", "any release is accepted: the worst case"], verdict: "bad" },
          { label: "range `pandas>=2.2`", cells: ["**libraries**, to work with others", "a new release can change behaviour between two deployments"], verdict: "neutral" },
          { label: "exact versions (constraints / lock file)", cells: ["**applications**, from a tested environment", "install exactly what was tested"], verdict: "good" },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "Passes Friday, fails Monday",
            desc: "On Friday the pipeline passes on your laptop. Over the weekend an upstream library publishes a release. On Monday the deployment installs the new release because the range allows it, and the same code fails.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "fri", label: "Friday", sub: "passes on laptop", tone: "result" },
              { id: "rel", label: "upstream release", sub: "inside your range" },
              { id: "mon", label: "Monday", sub: "same code fails", tone: "warning" },
            ],
            edges: [
              { from: "fri", to: "rel" },
              { from: "rel", to: "mon", label: "installed" },
            ],
          },
        },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "7",
      covers: ["Why it matters"],
      blocks: [
        { type: "prose", md: "Orchestrators run your code on machines you do not control. A package with a **clear entry point**, **pinned dependencies** and **configuration from the environment** is the form Airflow, containers and CI can all run the same way. The next phase builds Airflow on exactly this base." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "text", code: SRC[2], caption: "Commands (with the lesson's comments)." },
        { type: "code", lang: "python", code: SRC[3], caption: "`tomllib`: from a binary file, or from a string." },
        { type: "table", columns: ["Item", "What it does"], rows: [
          ["`tomllib.load(file)`", "Reads TOML from a file opened in binary mode, returns a dict."],
          ["`tomllib.loads(text)`", "Reads TOML from a string."],
          ["`os.environ.get(\"NAME\", default)`", "Reads an environment variable."],
          ["`[project.scripts]`", "Maps a command name to `module:function`."],
          ["`dependencies`", "Runtime packages and version specifiers."],
          ["`argparse`", "Reads command-line options; `main(argv)` returns the exit code."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: the project layout",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: The project layout"],
      blocks: [
        { type: "code", lang: "text", code: SRC[4], caption: "Example 1 (bash): create the layout in a throwaway folder, list it with `find`.", annotations: [
          { line: 3, note: "`[default]` plus a `[prod]` table overriding two values." },
          { line: 4, note: "`sort`: a stable order." },
        ] },
        { type: "code", lang: "text", code: SRC[5], caption: "Output shown in the lesson (it matched one bash run on macOS)." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: run the package with python -m",
      kicker: "10",
      layout: "wide",
      covers: ["Example 2: Run the package with python -m"],
      blocks: [
        { type: "code", lang: "text", code: SRC[6], caption: "Example 2 (bash writing three Python modules). `PYTHONPATH=src` stands in for installing the package.", annotations: [
          { line: 10, note: "Real environment unless a dict is passed (testable)." },
          { line: 11, note: "Environment from `PIPELINE_ENV`, else `default`." },
          { line: 14, note: "Environment table merged over the defaults." },
          { line: 16, note: "`PIPELINE_DB_URL` overrides last." },
          { line: 23, note: "Works only because `src` is on the path." },
          { line: 37, note: "Return value becomes the exit code." },
          { line: 43, note: "Missing file: uncaught error, exit 1." },
        ] },
        { type: "code", lang: "text", code: SRC[7], caption: "Output shown in the lesson (it matched one bash run on macOS with Python 3.14)." },
        { type: "table", columns: ["Run", "PIPELINE_ENV", "PIPELINE_DB_URL", "Printed"], rows: [
          ["1", "(unset)", "(unset)", "`env=default batch_size=100 db=sqlite:///dev.db`"],
          ["2", "prod", "(unset)", "`env=prod batch_size=1000 db=postgresql://prod-host/warehouse`"],
          ["3", "prod", "test-host/scratch URL", "`env=prod batch_size=1000 db=postgresql://test-host/scratch`"],
          ["4", "(unset)", "(unset)", "`exit=1`: `missing.toml` does not exist"],
        ], highlightRows: [3], caption: "Each line of the printed output and the layer that produced it. Exiting non-zero is what a scheduler needs to see." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: read a pyproject.toml and split an entry point",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Read a pyproject.toml and split an entry point"],
      blocks: [
        { type: "code", lang: "python", code: SRC[8], caption: "Example 3: `tomllib` turns the text into dictionaries you can check with code.", annotations: [
          { line: 16, note: "The `[project]` table as a dict." },
          { line: 18, note: "2 runtime dependencies; the `dev` extra." },
          { line: 20, note: "`module:function` → module to import, function to call." },
        ] },
        { type: "code", lang: "text", code: SRC[9], caption: "Output shown in the lesson (it matched one CPython run)." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: configuration by environment, with a required secret",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 4: Configuration by environment, with a required secret"],
      blocks: [
        { type: "code", lang: "python", code: SRC[10], caption: "Example 4: the environment variables arrive as a dict, so the function is testable without touching the real environment.", annotations: [
          { line: 16, note: "Unknown env (`dev`): `get` returns `{}`, defaults stay." },
          { line: 17, note: "Missing secret: an error, not a silent default." },
          { line: 19, note: "Record only **that** it was set; never print it." },
        ] },
        { type: "code", lang: "text", code: SRC[11], caption: "Output shown in the lesson (it matched one CPython run)." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Today's pieces at work", columns: [{ title: "What happens" }, { title: "Example" }], rows: [
          { label: "Scheduler", cells: ["runs `orders-load` with `PIPELINE_ENV=prod`: one package, test and prod settings", "2, 3"] },
          { label: "CI job", cells: ["reads `pyproject.toml` with `tomllib`; every dependency must have a version specifier", "3"] },
          { label: "Incident review", cells: ["rerun failed at once on missing `DB_PASSWORD` instead of connecting with an empty one", "4"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "14",
      tone: "result",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "compare",
          left: { title: "Mistake (symptom)", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "`python src/pipeline/cli.py` (`ModuleNotFoundError: No module named 'pipeline'`).",
            "TOML file opened in text mode (`TypeError` from `tomllib.load`).",
            "Password committed in `config.toml` (secret in the history).",
            "Dependencies without versions (last week's run fails after an upstream release).",
          ] }] },
          right: { title: "Fix", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`python -m pipeline.cli`, package on the path or installed.",
            "Open with `\"rb\"`.",
            "Read it from an environment variable; rotate the leaked one.",
            "Pin the tested versions for deployment.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Read TOML", md: "`tomllib.load(open(path, \"rb\"))`" },
          { term: "`pipeline.cli:main`", md: "module `pipeline.cli`, function `main`" },
          { term: "Config layers", md: "defaults, then environment table, then environment variables" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 157 preview",
      kicker: "15",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Create", md: "On a later day, without the lesson: a package `etl` whose `__main__.py` prints `ETL_ENV` (default `dev`)." },
          { title: "Run", md: "`python -m etl` for both values; `echo $?` after each." },
          { title: "Check", md: "Prints `dev` and `prod`; exit code 0.", tone: "result" },
        ] },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "bash",
            code: "mkdir -p etl\ntouch etl/__init__.py\nprintf 'import os\\n\\nprint(os.environ.get(\"ETL_ENV\", \"dev\"))\\n' > etl/__main__.py\npython -m etl\necho \"exit=$?\"\nETL_ENV=prod python -m etl\necho \"exit=$?\"",
            run: "none",
            output: { kind: "text", text: "dev\nexit=0\nprod\nexit=0" },
            outputNote: "Not run by the site, which has no shell. Captured from one bash run in a scratch folder on macOS with Python 3.14 as `python`.",
            walkthrough: [
              { lines: [1, 3], md: "The package and its `__main__.py`, with `dev` as the default." },
              { lines: [4, 7], md: "Run it twice; `$?` is 0 both times." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 157 (Airflow: DAGs and tasks)", md: "Write the steps of your ETL (extract, transform, load) as separate units, and note which step must finish before which can start." },
      ],
    },
  ],
  takeaways: [
    "A package under `src/` with a `pyproject.toml` runs the same way from any folder and in any scheduler.",
    "`[project.scripts]` maps a command to `module:function`.",
    "Use `python -m package`; running a file inside the package breaks its imports.",
    "Config layers: defaults, environment table, environment variables; secrets only from the environment.",
    "Libraries keep ranges; applications install exact tested versions.",
  ],
});
