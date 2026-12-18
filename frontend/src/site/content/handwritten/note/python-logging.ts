import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/python/python-logging.md (/notes/python-logging). Converter D2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:python-logging",
  sourceHash: "6750b991de69",
  title: "Logging: records, loggers, handlers, formatters",
  summary: "The logging module turns print debugging into searchable pipeline logs: named loggers create records that pass a level check, propagate up the dot hierarchy, and are filtered, formatted and written by each handler.",
  author: "D2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H3r", notes: ["Content: source and sheet read side by side in full; sourceHash 6750b991de69 matches; definition, 4 how-it-works steps, level numbers 10-50, 4 mistakes, 4 best practices, 3 exercises and 4 interview answers match; syntax, both examples and the JSON formatter verbatim; all 6 cpython examples re-run in .venv-daily and match; every annotation and walkthrough line ref checked; record-flow diagram (logger level check, then handlers up the tree, then handler level, formatter, write) and the duplicate-line diagram match real logging behaviour; architecture redraw keeps the Mermaid's 6 nodes and 5 edges; Quick revision carried verbatim as takeaways 6/6.", "Visual (H3r): preview build dist-site-h3r, e2e/dual-qa-h3r.spec.ts at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no horizontal overflow, format switcher present, one h1 and no skipped heading levels, every diagram SVG non-empty, no clipped or overlapping SVG text, axe colour contrast clean. Mobile-dark screenshots of every figure read (docs/dual-format/qa/screens/H3r/). Rule 9 checked: edge directions, node meanings and walkthrough/annotation line refs match the code. PDF (src/test/dualQaPdfH3.test.ts, h3-pdf.json): renders, every heading present, nothing outside the page, no blank page."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "logging", md: "The standard-library framework for emitting **records**. A **logger** creates records, **handlers** send them to destinations, and **formatters** turn them into text." },
        { type: "prose", md: "`print` works until a job runs at 3 a.m. on a scheduler. Then you need **timestamps, levels, the module name and the traceback**, written somewhere you can search." },
        {
          type: "glossary",
          items: [
            { term: "logger", md: "Named source, `getLogger(__name__)`; checks the level and **creates** the record." },
            { term: "record", md: "One event: level, logger name, message, args, time, exception info." },
            { term: "handler", md: "**Destination**: stream, file, alert. Has its own level and formatter." },
            { term: "formatter", md: "**Layout**: turns a record into a line of text (or JSON)." },
          ],
        },
        {
          type: "bullets", style: "check",
          items: [
            "Pipeline failures are debugged **from logs**, not from a terminal.",
            "Levels keep DEBUG detail **off in production** and on when investigating.",
            "Airflow, Spark and cloud runtimes collect standard logging output.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: the life of one record",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "log.info(...) → record → handlers → formatted text",
            desc: "A call such as log.info creates a record only if the level passes the logger's threshold. The record goes to the logger's handlers, then propagates to the parent loggers' handlers up to the root. Each handler checks its own level, formats the record with its formatter and writes it.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "call", label: "log.info(\"rows=%d\", n)", shape: "pill" },
              { id: "lvl", label: "level ≥ logger threshold?", shape: "diamond" },
              { id: "drop", label: "nothing happens", sub: "args never formatted", tone: "warning" },
              { id: "rec", label: "LogRecord", sub: "level, name, msg, args, time", tone: "definition" },
              { id: "hs", label: "this logger's handlers, then parent's ... root", sub: "propagate = True" },
              { id: "hl", label: "level ≥ handler threshold?", shape: "diamond" },
              { id: "fmt", label: "formatter.format(record)", tone: "advanced" },
              { id: "out", label: "write: stream, file, alert", tone: "result", shape: "db" },
            ],
            edges: [
              { from: "call", to: "lvl" },
              { from: "lvl", to: "drop", label: "no" },
              { from: "lvl", to: "rec", label: "yes" },
              { from: "rec", to: "hs" },
              { from: "hs", to: "hl", label: "for each handler" },
              { from: "hl", to: "fmt", label: "yes" },
              { from: "fmt", to: "out" },
            ],
          },
        },
        {
          type: "comparison",
          title: "Levels are numbers: a record passes when its number ≥ the threshold",
          columns: [{ title: "Number" }, { title: "Typical use" }],
          rows: [
            { label: "`DEBUG`", cells: ["10", "detail you turn on when investigating"] },
            { label: "`INFO`", cells: ["20", "counts and durations per step"] },
            { label: "`WARNING`", cells: ["30", "a skipped bad row (plus a summary count)"] },
            { label: "`ERROR`", cells: ["40", "a failure that stops or fails a step"] },
            { label: "`CRITICAL`", cells: ["50", "the job cannot continue"] },
          ],
          note: "`getLogger(\"etl.extract\")` is a **child** of `etl` in the dot hierarchy.",
        },
        {
          type: "example",
          example: {
            title: "Two thresholds: the logger's and the handler's",
            lang: "python",
            code: "import io\nimport logging\n\nstream = io.StringIO()\nhandler = logging.StreamHandler(stream)\nhandler.setFormatter(logging.Formatter(\"%(levelname)s %(name)s %(message)s\"))\nhandler.setLevel(logging.WARNING)            # handler threshold\nparent = logging.getLogger(\"etl\")\nparent.addHandler(handler)\nparent.setLevel(logging.DEBUG)               # logger threshold\nparent.propagate = False                     # stop at \"etl\" for this demo\n\nchild = logging.getLogger(\"etl.extract\")     # no handler, no level of its own\nprint(child.parent.name, logging.getLevelName(child.getEffectiveLevel()))\nchild.info(\"rows=%d\", 120)                   # passes the logger, blocked by the handler\nchild.warning(\"skipped %d bad rows\", 3)      # passes both, handled by \"etl\"\nprint(stream.getvalue().strip())",
            run: "cpython",
            output: { kind: "text", text: "etl DEBUG\nWARNING etl.extract skipped 3 bad rows" },
            walkthrough: [
              { lines: [4, 7], md: "The handler writes to memory and only accepts WARNING and above." },
              { lines: [13, 14], md: "`etl.extract` has no level: it inherits DEBUG from its parent `etl`." },
              { lines: [15, 15], md: "INFO passes the logger, becomes a record, then the handler rejects it." },
              { lines: [16, 17], md: "WARNING propagates to `etl`'s handler and is written, still named `etl.extract`." },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: configure once, log everywhere",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "import logging\n\nlogging.basicConfig(\n    level=logging.INFO,\n    format=\"%(asctime)s %(levelname)s %(name)s %(message)s\",\n)\nlog = logging.getLogger(__name__)\n\nlog.debug(\"hidden at INFO level\")\nlog.info(\"loaded %d rows\", row_count)       # lazy % formatting\nlog.warning(\"missing column %s\", col)\ntry:\n    load()\nexcept Exception:\n    log.exception(\"load failed\")            # ERROR + traceback\n    raise",
          annotations: [
            { line: 3, note: "`basicConfig`: once, in the entry point. Adds a root handler." },
            { line: 5, note: "Formatter layout: time, level, logger name, message." },
            { line: 7, note: "One module logger, named after the module." },
            { line: 9, note: "Below INFO: dropped." },
            { line: 10, note: "Lazy `%d` args: formatted only if the record is emitted." },
            { line: 15, note: "ERROR level **plus the traceback**; then re-raise.", tone: "warning" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Why %-style args, not f-strings",
            lang: "python",
            code: "import logging\n\nlog = logging.getLogger(\"lazy\")\nlog.addHandler(logging.NullHandler())\nlog.setLevel(logging.INFO)\nlog.propagate = False\n\nclass Expensive:\n    def __str__(self):\n        print(\"  __str__ ran\")\n        return \"big\"\n\nprint(\"%-style args:\")\nlog.debug(\"value %s\", Expensive())    # DEBUG is off: never formatted\nprint(\"f-string:\")\nlog.debug(f\"value {Expensive()}\")     # formatted before logging even sees it",
            run: "cpython",
            output: { kind: "text", text: "%-style args:\nf-string:\n  __str__ ran" },
            walkthrough: [
              { lines: [13, 14], md: "DEBUG is disabled, so the argument is never turned into text." },
              { lines: [15, 16], md: "The f-string is built **before** `log.debug` runs, even though the record is dropped." },
            ],
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: in-memory stream, file handler",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Logger with a handler writing to an in-memory stream",
            lang: "python",
            code: "import io\nimport logging\n\nstream = io.StringIO()\nlog = logging.getLogger(\"etl.demo\")\nlog.setLevel(logging.INFO)\nhandler = logging.StreamHandler(stream)\nhandler.setFormatter(logging.Formatter(\"%(levelname)s %(name)s %(message)s\"))\nlog.addHandler(handler)\nlog.propagate = False\n\nlog.debug(\"not shown\")\nlog.info(\"extracted %d rows\", 120)\ntry:\n    1 / 0\nexcept ZeroDivisionError:\n    log.exception(\"transform failed\")\n\nprint(stream.getvalue().splitlines()[:3])",
            run: "cpython",
            output: { kind: "text", text: "['INFO etl.demo extracted 120 rows', 'ERROR etl.demo transform failed', 'Traceback (most recent call last):']" },
            walkthrough: [
              { lines: [5, 10], md: "Logger at INFO, one stream handler with a formatter, no propagation to root." },
              { lines: [12, 13], md: "DEBUG is filtered; INFO is formatted as `INFO etl.demo extracted 120 rows`." },
              { lines: [14, 17], md: "`log.exception` inside `except`: an ERROR line followed by the traceback." },
              { lines: [19, 19], md: "Only the first three lines are printed." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Logging to a file in a temp directory",
            lang: "python",
            code: "import logging\nimport os\nimport tempfile\n\nwith tempfile.TemporaryDirectory() as d:\n    path = os.path.join(d, \"pipeline.log\")\n    log = logging.getLogger(\"etl.file\")\n    fh = logging.FileHandler(path)\n    log.addHandler(fh)\n    log.setLevel(logging.INFO)\n    log.info(\"run started\")\n    fh.close()\n    log.removeHandler(fh)\n    print(open(path).read().strip())",
            run: "cpython",
            output: { kind: "text", text: "run started" },
            walkthrough: [
              { lines: [8, 9], md: "A `FileHandler` with no formatter writes just the message." },
              { lines: [12, 13], md: "Close and detach the handler before reading the file back." },
            ],
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: module loggers → etl → handlers",
      kicker: "5",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Records flow up the logger tree to each handler",
            desc: "The module loggers etl.extract and etl.load have no handlers of their own; their records propagate to the parent logger etl. etl has three handlers, each with its own level: a StreamHandler at INFO for the console, a FileHandler at DEBUG and an alert handler at ERROR.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "loggers", label: "loggers (create records)", tone: "definition" },
              { id: "handlers", label: "handlers (destinations, own levels)", tone: "result", style: "dashed" },
            ],
            nodes: [
              { id: "extract", label: "logger etl.extract", group: "loggers" },
              { id: "load", label: "logger etl.load", group: "loggers" },
              { id: "etl", label: "logger etl", sub: "parent", group: "loggers", tone: "definition" },
              { id: "console", label: "StreamHandler", sub: "INFO", group: "handlers", shape: "service" },
              { id: "file", label: "FileHandler", sub: "DEBUG", group: "handlers", shape: "doc" },
              { id: "alert", label: "Alert handler", sub: "ERROR", group: "handlers", tone: "warning", shape: "service" },
            ],
            edges: [
              { from: "extract", to: "etl", label: "propagate" },
              { from: "load", to: "etl", label: "propagate" },
              { from: "etl", to: "console" },
              { from: "etl", to: "file" },
              { from: "etl", to: "alert" },
            ],
            caption: "An INFO record from `etl.load` reaches the console and the file, but not the alert handler.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: structured JSON logs with a run id",
      kicker: "6",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "example",
          example: {
            title: "A JSON formatter",
            lang: "python",
            code: "import io\nimport json\nimport logging\n\nclass JsonFormatter(logging.Formatter):\n    def format(self, record):\n        return json.dumps({\n            \"level\": record.levelname,\n            \"logger\": record.name,\n            \"msg\": record.getMessage(),\n            \"run_id\": getattr(record, \"run_id\", None),\n        })\n\nstream = io.StringIO()\nh = logging.StreamHandler(stream)\nh.setFormatter(JsonFormatter())\nlog = logging.getLogger(\"etl.json\")\nlog.addHandler(h)\nlog.setLevel(logging.INFO)\nlog.propagate = False\n\nlog.info(\"loaded %d rows\", 500, extra={\"run_id\": \"2024-06-01\"})\nprint(json.loads(stream.getvalue()))",
            run: "cpython",
            output: { kind: "text", text: "{'level': 'INFO', 'logger': 'etl.json', 'msg': 'loaded 500 rows', 'run_id': '2024-06-01'}" },
            walkthrough: [
              { lines: [5, 12], md: "Override `format`: build a dict from record fields and dump it as JSON." },
              { lines: [11, 11], md: "`run_id` is not a standard field: `getattr` with a default." },
              { lines: [22, 22], md: "`extra=` attaches `run_id` to this record as an attribute." },
              { lines: [23, 23], md: "Parse the line back to prove it is valid JSON." },
            ],
          },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["record field", "value"], rows: [["levelname", "INFO"], ["name", "etl.json"], ["msg % args", "\"loaded %d rows\" % 500"], ["run_id (extra)", "2024-06-01"]] }],
          op: "JsonFormatter().format(record)",
          opLang: "python",
          output: { type: "table", columns: ["JSON key", "value"], rows: [["level", "INFO"], ["logger", "etl.json"], ["msg", "loaded 500 rows"], ["run_id", "2024-06-01"]] },
          caption: "Record attributes in, one JSON object out (the parsed output above). Easy to query in a log store.",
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
            kind: "flow",
            title: "Why a message appears twice",
            desc: "The same stream handler is attached to the child logger job.step and to its parent job. A record from job.step is written by the child's handler, then propagates to job and is written again by the same handler.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "child", label: "logger job.step", sub: "handler h attached" },
              { id: "parent", label: "logger job", sub: "handler h attached" },
              { id: "h", label: "handler h", sub: "one stream", tone: "warning", shape: "doc" },
            ],
            edges: [
              { from: "child", to: "h", label: "1st write" },
              { from: "child", to: "parent", label: "propagate" },
              { from: "parent", to: "h", label: "2nd write", tone: "warning" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Duplicate lines, then the fix",
            lang: "python",
            code: "import io\nimport logging\n\nstream = io.StringIO()\nh = logging.StreamHandler(stream)\nh.setFormatter(logging.Formatter(\"%(name)s: %(message)s\"))\nparent = logging.getLogger(\"job\")\nparent.addHandler(h)\nparent.propagate = False\nchild = logging.getLogger(\"job.step\")\nchild.setLevel(logging.INFO)\nchild.addHandler(h)                   # same destination attached again lower down\n\nchild.info(\"done\")\nprint(stream.getvalue().splitlines())\nchild.removeHandler(h)                # attach once, at the top\nchild.info(\"done again\")\nprint(stream.getvalue().splitlines()[2:])",
            run: "cpython",
            output: { kind: "text", text: "['job.step: done', 'job.step: done']\n['job.step: done again']" },
            walkthrough: [
              { lines: [8, 12], md: "The same handler on the parent and on the child." },
              { lines: [14, 15], md: "One call, two identical lines." },
              { lines: [16, 18], md: "Handler only at the top: one line per call." },
            ],
          },
        },
        {
          type: "compare",
          left: {
            title: "Avoid", tone: "warning",
            blocks: [{ type: "bullets", style: "cross", items: [
              "`basicConfig` in library modules.",
              "Adding handlers on every function call (duplicate lines).",
              "`log.error(e)`: the traceback is lost.",
              "Logging secrets: connection strings, API keys.",
            ] }],
          },
          right: {
            title: "Do", tone: "result",
            blocks: [{ type: "bullets", style: "check", items: [
              "Configure only in the entry point; one `log = logging.getLogger(__name__)` per module.",
              "Log counts and durations per step, not every row.",
              "JSON logs and a run id in production pipelines.",
              "`RotatingFileHandler`, or ship stdout to the platform, instead of growing files forever.",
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
        "What is the difference between a logger and a handler?",
        "How does logger propagation work?",
        "How do you log an exception with its traceback?",
        "Which level should a skipped bad row use?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Why `log.info(\"rows=%d\", n)` instead of an f-string?", md: "Formatting is deferred and skipped when the level is disabled. Log aggregators can also group by the template." },
            { title: "What does `log.exception` add over `log.error`?", md: "The current traceback. Call it inside an `except` block." },
            { title: "Messages appear twice. Why?", md: "A handler is attached to both the logger and an ancestor (often root), and `propagate` is True. Attach handlers once, usually at the root." },
            { title: "Logger vs handler?", md: "A logger creates records and decides by level whether to emit them. A handler decides where records go and has its own level and formatter." },
            { title: "How does propagation work?", md: "Records pass to the parent logger's handlers up to the root unless `propagate = False`." },
            { title: "Log an exception with its traceback?", md: "`log.exception(\"msg\")` inside `except`, or pass `exc_info=True`." },
            { title: "Level for a skipped bad row?", md: "Usually `WARNING`, with a summary count at the end. `ERROR` is for failures that stop or fail a step." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`getLogger(__name__)` per module; configure once at entry.",
    "Levels: DEBUG < INFO < WARNING < ERROR < CRITICAL.",
    "Handlers = destinations; formatters = layout.",
    "`log.exception` adds traceback.",
    "Use lazy `%s` args, not f-strings.",
    "JSON logs plus run id for production.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn as the logger-tree architecture diagram in section 5." }],
});
