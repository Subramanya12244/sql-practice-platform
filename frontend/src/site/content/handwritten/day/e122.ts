import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Source fenced code blocks of content/daily/days/e122.md, verbatim and in file order (index = position in the lesson). */
const SRC: string[] = [
  /* 0 python */ "import os\n\nhost = os.environ.get(\"ETL_DB_HOST\", \"localhost\")        # default\npassword = os.environ[\"ETL_DB_PASSWORD\"]                 # required: KeyError when missing\nbatch_size = int(os.environ.get(\"ETL_BATCH_SIZE\", \"500\"))  # text to int",
  /* 1 python */ "import os\nimport psycopg\n\n# real connection: the password comes from the environment, never from the code\nconn = psycopg.connect(\n    host=os.environ[\"ETL_DB_HOST\"], dbname=\"shop\", user=\"etl\",\n    password=os.environ[\"ETL_DB_PASSWORD\"],\n)",
  /* 2 toml */ "[default]\ntable = \"orders_clean\"\nbatch_size = 500\n\n[prod]\ndb_host = \"db.internal\"\nbatch_size = 5000",
  /* 3 python run */ "import os\n\nos.environ[\"ETL_ENV\"] = \"dev\"\nos.environ[\"ETL_BATCH_SIZE\"] = \"250\"\n\nprint(os.environ[\"ETL_ENV\"])\nbatch_size = int(os.environ.get(\"ETL_BATCH_SIZE\", \"500\"))\nprint(batch_size, type(batch_size).__name__)\nprint(os.environ.get(\"ETL_TABLE\", \"orders_clean\"))\ntry:\n    os.environ[\"ETL_DB_PASSWORD_NOT_SET\"]\nexcept KeyError as exc:\n    print(\"missing:\", exc)",
  /* 4 output */ "dev\n250 int\norders_clean\nmissing: 'ETL_DB_PASSWORD_NOT_SET'",
  /* 5 python run */ "import configparser\nimport json\nimport tomllib\n\nas_json = json.loads('{\"table\": \"orders_clean\", \"batch_size\": 500}')\nini = configparser.ConfigParser()\nini.read_string(\"[etl]\\ntable = orders_clean\\nbatch_size = 500\\n\")\nas_toml = tomllib.loads('# pipeline settings\\ntable = \"orders_clean\"\\nbatch_size = 500\\nstatuses = [\"paid\", \"refunded\"]\\n')\n\nprint(as_json[\"batch_size\"] + 1)\nprint(ini[\"etl\"][\"batch_size\"] + \"1\", ini.getint(\"etl\", \"batch_size\") + 1)\nprint(as_toml[\"batch_size\"] + 1, as_toml[\"statuses\"])",
  /* 6 output */ "501\n5001 501\n501 ['paid', 'refunded']",
  /* 7 python run */ "import os\nimport tomllib\n\nTEXT = \"\"\"\n[default]\ntable = \"orders_clean\"\nbatch_size = 500\ndb_path = \":memory:\"\n\n[dev]\nbatch_size = 50\n\n[prod]\ndb_path = \"/data/orders.db\"\nbatch_size = 5000\n\"\"\"\n\ndef load_config(env, environ):\n    data = tomllib.loads(TEXT)\n    config = {**data[\"default\"], **data.get(env, {})}\n    if \"ETL_BATCH_SIZE\" in environ:\n        config[\"batch_size\"] = int(environ[\"ETL_BATCH_SIZE\"])\n    return config\n\nprint(load_config(\"dev\", {}))\nprint(load_config(\"prod\", {}))\nprint(load_config(\"prod\", {\"ETL_BATCH_SIZE\": \"100\"})[\"batch_size\"])",
  /* 8 output */ "{'table': 'orders_clean', 'batch_size': 50, 'db_path': ':memory:'}\n{'table': 'orders_clean', 'batch_size': 5000, 'db_path': '/data/orders.db'}\n100",
  /* 9 python run */ "import os\n\nclass Secret:\n    def __init__(self, value):\n        self._value = value\n    def reveal(self):\n        return self._value\n    def __repr__(self):\n        return \"Secret(***)\"\n    __str__ = __repr__\n\nos.environ[\"ETL_DB_PASSWORD\"] = \"s3cr3t-value\"\nconfig = {\"host\": \"db.internal\", \"user\": \"etl\", \"password\": Secret(os.environ[\"ETL_DB_PASSWORD\"])}\nprint(config)\nprint(f\"password is {config['password']}\")\nprint(\"postgresql://{user}@{host}/shop\".format(**config))\nprint(\"revealed length:\", len(config[\"password\"].reveal()))",
  /* 10 output */ "{'host': 'db.internal', 'user': 'etl', 'password': Secret(***)}\npassword is Secret(***)\npostgresql://etl@db.internal/shop\nrevealed length: 12",
  /* 11 python run */ "import sqlite3\n\nclass ConfigError(Exception):\n    pass\n\nREQUIRED = {\"db_path\": str, \"table\": str, \"batch_size\": int}\n\ndef validate(config):\n    problems = []\n    for key, kind in REQUIRED.items():\n        if key not in config:\n            problems.append(f\"missing {key}\")\n        elif not isinstance(config[key], kind):\n            problems.append(f\"{key} must be {kind.__name__}\")\n    if problems:\n        raise ConfigError(\"; \".join(problems))\n    return config\n\ntry:\n    validate({\"db_path\": \":memory:\", \"batch_size\": \"500\"})\nexcept ConfigError as exc:\n    print(\"config error:\", exc)\n\nconfig = validate({\"db_path\": \":memory:\", \"table\": \"orders_clean\", \"batch_size\": 2})\nconn = sqlite3.connect(config[\"db_path\"])\nconn.execute(f\"CREATE TABLE {config['table']} (order_id INTEGER PRIMARY KEY, amount_cents INTEGER)\")\nrows = [(1, 1990), (2, 125000), (3, 4500), (4, 750), (5, 1200)]\nfor start in range(0, len(rows), config[\"batch_size\"]):\n    conn.executemany(f\"INSERT INTO {config['table']} VALUES (?, ?)\", rows[start:start + config[\"batch_size\"]])\nprint(\"loaded\", conn.execute(f\"SELECT COUNT(*) FROM {config['table']}\").fetchone()[0], \"rows into\", config[\"table\"])",
  /* 12 output */ "config error: missing table; batch_size must be int\nloaded 5 rows into orders_clean",
];

/** Handwritten counterpart of content/daily/days/e122.md (Daily engineer path, day 122). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:e122",
  sourceHash: "80705aac1ae8",
  title: "Day 122: Configuration and secrets",
  summary: "Move paths, table names, limits and credentials out of pipeline code: read environment variables with defaults and required values, load JSON, INI and TOML text, layer defaults, the environment's section and variables into one dictionary, keep secrets out of code, Git and logs, and validate the config at startup.",
  author: "TE04",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTE04", notes: [
    "Content: passed (HTE04, 2026-12-23). sourceHash matches (gate); read side by side with daily/days/e122.md in full; all 13 source fences verbatim (script: SRC vs md); every ##/### heading in covers and taught; 5 python run blocks re-run with .venv-daily -I (all match); psycopg block labelled text only, not run (correct: no server); added cpython examples (int default vs text value; mask) executed by the gate; layer table values checked against Example 3's TOML text and printed dicts; batch split 2 + 2 + 1 from range(0, 5, 2) checked; source issues (mask function absent from Example 4; only ETL_BATCH_SIZE handled) are labelled in the note; annotations and walkthrough ranges checked.",
    "Visual: passed. Static JSON 0 broken, 0 long label lines, 0 crowded (6 drawn); PDF JSON 13 pages, no missing heading or code line, nothing out of page, no overlaps, no blank page; DOM JSON qa/tn/daily-engineer-04-visual-{desktop,mobile}.json at 1280 and 390 px, light and dark: 200, overflow 0, switcher 1, 7 SVGs none empty/clipped/overlapping, one h1, no heading skips, no contrast flags, 0 console errors. Diagram specs read: edges follow the real data or control flow, labels match the code and printed output, tones consistent. Limitation: no screenshots (owner rule); rendering defects only a screenshot could show are not checked.",
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Move paths, table names, limits and credentials **out of the code** into configuration.",
          "Read environment variables with `os.environ`: defaults and required values.",
          "Load config from JSON, `configparser` (INI) and TOML text; merge per-environment settings over defaults.",
          "Keep secrets out of code, logs and version control; **validate at startup**.",
        ] },
      ],
    },
    {
      id: "what-config-is",
      heading: "What configuration is",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "What configuration is"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One code base, a different configuration per place",
            desc: "The pipeline code is the same on a laptop, in the test environment and in production. Only the configuration differs: source URL, output table, batch size, database host, retries, API key.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "code", label: "pipeline code", sub: "says how", tone: "definition", shape: "service" },
              { id: "lap", label: "laptop", sub: "config: dev values" },
              { id: "test", label: "test", sub: "config: test values" },
              { id: "prod", label: "production", sub: "config: prod values", tone: "result" },
            ],
            edges: [
              { from: "code", to: "lap", label: "same code" },
              { from: "code", to: "test", label: "same code" },
              { from: "code", to: "prod", label: "same code" },
            ],
            caption: "**Code says how; configuration says which and how much.**",
          },
        },
        { type: "callout", tone: "warning", title: "Hard-coded values", md: "`TABLE = \"orders_clean\"`, `host=\"db.internal\"`: every change is a code edit, a mistake is a deploy, and the laptop run may write to a **production table** because one string was not changed." },
      ],
    },
    {
      id: "environment-variables",
      heading: "Environment variables",
      kicker: "3",
      layout: "two-col",
      covers: ["Environment variables"],
      blocks: [
        {
          type: "flow",
          direction: "right",
          nodes: [
            { id: "plat", label: "platform", sub: "scheduler, container, CI" },
            { id: "env", label: "os.environ", sub: "name: text value", tone: "definition" },
            { id: "code", label: "your code", sub: "converts the text" },
          ],
          edges: [{ from: "plat", to: "env", label: "sets before start" }, { from: "env", to: "code", label: "reads" }],
          caption: "No file in the repository: the usual way to pass **secrets** and per-environment settings. Today's examples set the variables themselves so the output is reproducible.",
        },
        { type: "comparison", title: "Reading a variable", columns: [{ title: "When missing" }], rows: [
          { label: "`os.environ[\"ETL_DB_HOST\"]`", cells: ["raises `KeyError`: use for **required** values"] },
          { label: "`os.environ.get(\"ETL_DB_HOST\", \"localhost\")`", cells: ["returns the default"] },
          { label: "`int(os.environ.get(\"ETL_BATCH_SIZE\", \"500\"))`", cells: ["values are **text**: convert"] },
        ] },
        {
          type: "example",
          example: {
            title: "A non-text default gives two types",
            lang: "python",
            code: "import os\n\nos.environ[\"ETL_BATCH_SIZE\"] = \"250\"\nos.environ.pop(\"ETL_RETRIES\", None)\nfrom_env = os.environ.get(\"ETL_BATCH_SIZE\", 500)\nfrom_default = os.environ.get(\"ETL_RETRIES\", 3)\nprint(repr(from_env), repr(from_default))\nprint(int(os.environ.get(\"ETL_BATCH_SIZE\", \"500\")), int(os.environ.get(\"ETL_RETRIES\", \"3\")))",
            run: "cpython",
            output: { kind: "text", text: "'250' 3\n250 3" },
            walkthrough: [
              { lines: [3, 4], md: "One variable set, one removed: as a platform would leave them." },
              { lines: [5, 7], md: "Set: the text `'250'`. Unset: the int default `3`. Code that adds to it breaks only in one environment." },
              { lines: [8, 8], md: "Text default + `int()`: always an int." },
            ],
          },
        },
      ],
    },
    {
      id: "config-files",
      heading: "Config files",
      kicker: "4",
      covers: ["Config files"],
      blocks: [
        { type: "comparison", title: "Three formats the standard library reads", columns: [{ title: "Reader" }, { title: "Comments" }, { title: "Types" }], rows: [
          { label: "JSON", cells: ["`json.loads(text)`", "none", "numbers, strings, lists, dicts"] },
          { label: "INI", cells: ["`configparser`", "yes", "every value is **text**; `[sections]`, `key = value`"] },
          { label: "TOML", cells: ["`tomllib.loads(text)` (3.11+)", "yes", "strings, integers, booleans, lists"], verdict: "good" },
        ], note: "TOML is a good default for new projects. A config file belongs in the repository **only if it holds no secrets**." },
      ],
    },
    {
      id: "layering",
      heading: "Per-environment settings and layering",
      kicker: "5",
      layout: "wide",
      covers: ["Per-environment settings and layering"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Layers merge in order; the highest wins",
            desc: "Start with the default section, apply the section for the current environment, then apply environment variables. The result is one plain dictionary that the rest of the pipeline uses; no other function reads files or the environment.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "d", label: "[default]", sub: "same everywhere" },
              { id: "e", label: "[dev] or [prod]", sub: "only what differs" },
              { id: "v", label: "ETL_ variables", sub: "highest layer", tone: "warning" },
              { id: "c", label: "config dict", sub: "the only input", tone: "result", shape: "doc" },
            ],
            edges: [
              { from: "d", to: "e", label: "overridden by" },
              { from: "e", to: "v", label: "overridden by" },
              { from: "v", to: "c", label: "merged" },
            ],
          },
        },
        { type: "dataframe", name: "load_config, Example 3", columns: ["key", "[default]", "[dev]", "[prod]", "prod + ETL_BATCH_SIZE=100"], rows: [
          ["table", "orders_clean", "", "", "orders_clean"],
          ["batch_size", 500, 50, 5000, 100],
          ["db_path", ":memory:", "", "/data/orders.db", "/data/orders.db"],
        ], highlight: { cols: [4], tone: "result" }, caption: "The layers of Example 3's TOML text and the merged value. Empty = the section does not set it. Last column: `table` and `db_path` from the printed prod dictionary; `batch_size` 100 as printed." },
        { type: "margin", md: "Testable (Day 121): a test builds the config dictionary **by hand**." },
      ],
    },
    {
      id: "secrets",
      heading: "Secrets",
      kicker: "6",
      layout: "two-col",
      covers: ["Secrets"],
      blocks: [
        { type: "steps", items: [
          { title: "Never in code or a committed config file", md: "Git history keeps it forever, even after deletion.", tone: "warning" },
          { title: "Supply it through the environment or a secret manager", md: "A service that stores secrets and hands them to authorised jobs." },
          { title: "Never print or log it", md: "Log lines are stored, copied, searched. Print a masked form (`****abcd`) or just that it is set." },
          { title: "One secret per environment", md: "A leak from dev cannot open production." },
        ] },
        { type: "callout", tone: "warning", title: "Committed a key?", md: "Automated scanners can pick it up from a public repository. The only safe fix is to **revoke it**; removing the line is not enough. A `.env` file usually holds secrets: it belongs in `.gitignore`." },
        {
          type: "example",
          example: {
            title: "A mask for log lines",
            lang: "python",
            code: "def mask(secret, keep=2):\n    shown = secret[-keep:] if len(secret) > 2 * keep else \"\"\n    return \"****\" + shown\n\nprint(mask(\"s3cr3t-value\"))\nprint(mask(\"abc\"))",
            run: "cpython",
            output: { kind: "text", text: "****ue\n****" },
            walkthrough: [
              { lines: [2, 2], md: "Show at most the last two characters, and none of a short secret." },
              { lines: [5, 6], md: "Enough to tell two keys apart in a log, not enough to use one." },
            ],
          },
        },
      ],
    },
    {
      id: "validate",
      heading: "Validating at startup",
      kicker: "7",
      covers: ["Validating at startup"],
      blocks: [
        { type: "compare",
          left: { title: "No validation", tone: "warning", blocks: [{ type: "prose", md: "A confusing `KeyError` deep in the code, **three hours in**, when the loader reaches the line that needs the setting." }] },
          right: { title: "`validate(config)` first", tone: "result", blocks: [{ type: "prose", md: "Required keys present, right types; **one error listing all problems**, as the first line of the log." }] },
        },
      ],
    },
    {
      id: "postgresql",
      heading: "Where PostgreSQL fits",
      kicker: "8",
      layout: "two-col",
      covers: ["Where PostgreSQL fits"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A connection is settings plus one secret",
            desc: "Host, port, database name and user are ordinary settings. The password is the secret and comes from ETL_DB_PASSWORD. Both go into the connection, or the code reads one DATABASE_URL variable.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "s", label: "settings", sub: "host, port, dbname, user" },
              { id: "p", label: "ETL_DB_PASSWORD", sub: "the secret", tone: "warning" },
              { id: "c", label: "psycopg.connect(...)", tone: "definition" },
            ],
            edges: [{ from: "s", to: "c" }, { from: "p", to: "c" }],
            caption: "Or one `DATABASE_URL` variable. The runnable examples use in-memory `sqlite3`, whose location is just another setting.",
          },
        },
        { type: "code", lang: "python", code: SRC[1], caption: "Text only: no PostgreSQL server (and no `psycopg`) in this learning environment. Not run.", annotations: [
          { line: 6, note: "A setting from the environment." },
          { line: 7, note: "The secret: never in the code." },
        ] },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: SRC[0], caption: "Reading variables (a template: it raises `KeyError` unless `ETL_DB_PASSWORD` is set).", annotations: [
          { line: 3, note: "Optional: default." },
          { line: 4, note: "Required." },
          { line: 5, note: "Text default, converted." },
        ] },
        { type: "code", lang: "text", code: SRC[2], caption: "TOML: a `[default]` section and a `[prod]` section that overrides only what differs." },
        { type: "table", columns: ["Item", "What it does or returns"], rows: [
          ["`os.environ[key]`", "The value, or `KeyError` if unset."],
          ["`os.environ.get(key, default)`", "The value, or the default."],
          ["`json.loads(text)`", "JSON text to dicts, lists, numbers, strings."],
          ["`configparser.ConfigParser().read_string(text)`", "INI text; values are strings; `cp[\"section\"][\"key\"]`."],
          ["`tomllib.loads(text)`", "TOML text with real types (Python 3.11+)."],
          ["`{**defaults, **override}`", "Merges dicts; later keys win."],
          ["`.gitignore`", "Files Git must never commit, such as `.env`."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: environment variables",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Environment variables"],
      blocks: [
        { type: "code", lang: "python", code: SRC[3], caption: "Example 1: the code sets two variables (a platform would) and reads them.", annotations: [
          { line: 3, note: "Values are always text." },
          { line: 7, note: "Default as text, then `int`." },
          { line: 9, note: "Unset: the default." },
          { line: 11, note: "Required and unset: `KeyError`." },
        ] },
        { type: "code", lang: "text", code: SRC[4], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches)." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: three file formats",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 2: Three file formats"],
      blocks: [
        { type: "code", lang: "python", code: SRC[5], caption: "Example 2: the same settings as JSON, INI and TOML text.", annotations: [
          { line: 7, note: "INI: `[etl]` section, text values." },
          { line: 8, note: "TOML: a comment and a list." },
          { line: 11, note: "INI text: `\"500\" + \"1\"`; `getint` converts." },
        ] },
        { type: "code", lang: "text", code: SRC[6], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches)." },
        { type: "comparison", title: "batch_size + 1", columns: [{ title: "Value read" }, { title: "Result" }], rows: [
          { label: "JSON", cells: ["`500` (int)", "`501`"], verdict: "good" },
          { label: "INI `[\"etl\"][\"batch_size\"]`", cells: ["`\"500\"` (text)", "`\"5001\"`: concatenation"], verdict: "bad" },
          { label: "INI `getint`", cells: ["`500` (int)", "`501`"], verdict: "good" },
          { label: "TOML", cells: ["`500` (int)", "`501`, plus a real list"], verdict: "good" },
        ] },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: layering defaults, environment and variables",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 3: Layering defaults, environment and variables"],
      blocks: [
        { type: "code", lang: "python", code: SRC[7], caption: "Example 3: defaults, the environment's section, then the variable.", annotations: [
          { line: 5, note: "Same everywhere." },
          { line: 10, note: "Overrides only `batch_size`." },
          { line: 20, note: "Later dict wins; an unknown env adds nothing." },
          { line: 21, note: "The variable layer: only `ETL_BATCH_SIZE` here." },
          { line: 22, note: "Text to int." },
          { line: 27, note: "Override wins: 100." },
        ] },
        { type: "code", lang: "text", code: SRC[8], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches). Drawn as the layer table in section 5." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: secrets stay out of the logs",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 4: Secrets stay out of the logs"],
      blocks: [
        { type: "code", lang: "python", code: SRC[9], caption: "Example 4: a `Secret` wrapper prints as `***` everywhere.", annotations: [
          { line: 6, note: "The real value: only where the connection is built." },
          { line: 9, note: "Every repr shows `***`..." },
          { line: 10, note: "...and every `str` and f-string." },
          { line: 14, note: "Printing the whole config is safe." },
          { line: 16, note: "Log string built without the password." },
        ] },
        { type: "code", lang: "text", code: SRC[10], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches). The lesson's intro also mentions a mask function; this code has none: see the mask example in section 6." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: validate at startup and run the pipeline from config",
      kicker: "14",
      layout: "two-col",
      covers: ["Example 5: Validate at startup and run the pipeline from config"],
      blocks: [
        { type: "code", lang: "python", code: SRC[11], caption: "Example 5: every problem at once, then a run that reads only the validated dictionary.", annotations: [
          { line: 6, note: "Required key and its type." },
          { line: 12, note: "Collect, do not stop at the first." },
          { line: 16, note: "One error naming all problems." },
          { line: 20, note: "No `table`, and `\"500\"` is text." },
          { line: 25, note: "Location from config." },
          { line: 28, note: "Batches of `batch_size` rows." },
        ] },
        { type: "code", lang: "text", code: SRC[12], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches)." },
        {
          type: "flow",
          direction: "right",
          nodes: [
            { id: "bad", label: "validate(bad)", sub: "2 problems", tone: "warning" },
            { id: "err", label: "ConfigError", sub: "missing table, bad type", tone: "warning", shape: "note" },
            { id: "good", label: "validate(good)", tone: "result" },
            { id: "run", label: "load 5 rows", sub: "batch_size 2: 2 + 2 + 1", shape: "db", tone: "result" },
          ],
          edges: [{ from: "bad", to: "err", label: "raises" }, { from: "good", to: "run", label: "returns config" }],
          caption: "Batch split computed from the code (`range(0, 5, 2)`): three `executemany` calls. Day 123 asks what happens to round trips at 5,000.",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "15",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Configuration at work", columns: [{ title: "How" }], rows: [
          { label: "Dev and prod, one code base", cells: ["Example 3's layers: in-memory database on a laptop, the real one in production, chosen only by `ETL_ENV`."] },
          { label: "Credential hygiene", cells: ["Passwords from the environment or a secret manager; Example 4's `Secret` keeps them out of logs even when the whole config is printed."] },
          { label: "Fast, clear failures", cells: ["Example 5: a missing setting is a one-line message at the start of a nightly job, not a stack trace at 3 a.m."] },
          { label: "Tuning without deploys", cells: ["Change the batch size or retry count in the scheduler's settings for one run: how operators react to a slow database."] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "16",
      tone: "result",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "compare",
          left: { title: "Common mistakes", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "Committing a password or key; deleting the line later.",
            "`os.environ.get(\"ETL_BATCH_SIZE\", 500)`: text `\"250\"` from the environment, int `500` from the default.",
            "Reading `os.environ` in many functions: tests need patched environments.",
            "Printing the whole config in a debug line.",
            "Putting a `.env` file in Git.",
          ] }] },
          right: { title: "Fix", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "History keeps it: revoke and replace the secret.",
            "`int(os.environ.get(\"ETL_BATCH_SIZE\", \"500\"))`.",
            "Read it once into a config dictionary.",
            "Wrap secrets or mask them.",
            "List it in `.gitignore`; commit a `.env.example` with fake values.",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Variables", md: "`os.environ[\"K\"]` required; `.get(\"K\", \"default\")` optional; everything is text" },
          { term: "Files", md: "JSON, INI (`configparser`, all text) and TOML (`tomllib`, typed) all load from text" },
          { term: "Layering", md: "defaults, `[env]` section, environment variables; later wins" },
          { term: "Secrets", md: "environment, masked in logs, one per environment, never committed" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 123 preview",
      kicker: "17",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Write", md: "On a later day, without the lesson: TOML text with `[default]`, `[dev]`, `[prod]` (table, batch size, retries); `load_config(env, environ)` that layers them and lets `ETL_RETRIES` override; a `validate` that reports all problems together; a `Secret` for the password." },
          { title: "Check", md: "`dev` and `prod` differ; the override wins with the right type; printing the config never shows the password; a config missing two keys reports both in one error.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 123 (batch processing)", md: "Note Example 5's `batch_size` and write down what you expect to happen to the number of database round trips when it goes from 2 to 5,000." },
      ],
    },
  ],
  takeaways: [
    "Code says how; configuration says which and how much.",
    "Environment variables are text; convert and give defaults; use `os.environ[key]` for required values.",
    "Layer defaults, the environment's section and overrides into one dictionary at startup.",
    "Secrets live in the environment or a secret manager, never in code, config files in the repository or logs.",
    "Validate the config at startup and name every problem.",
  ],
});
