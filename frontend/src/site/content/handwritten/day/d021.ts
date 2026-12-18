import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d021.md (Daily day 21). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d021",
  sourceHash: "638786106280",
  title: "Day 21: Exceptions and logging",
  summary: "An exception is an object Python raises when it cannot continue; try/except catches specific types, else runs on success, finally always runs, raise and custom exception classes signal your own problems, and the logging module sends levelled, formatted messages through loggers, handlers and formatters.",
  author: "F5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H5r", notes: ["Content: side-by-side read; 11 code blocks verbatim; all annotation and walkthrough lines correct, including the 29-line mistakes example; array sum 65.5 run in CPython.", "Nits (not failing): propagation diagram `caller` sub \"no matching except\" sits beside a dashed \"if caught here\" edge; the array draws failed parses as 0 (caption says so).", "PDF: page 3 is blank (engine pagination, not content).", "Visual: preview build (VITE_DF_DUAL_PREVIEW=1) scanned at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no overflow, switcher present, no clipped or overlapping SVG text, axe contrast clean; every diagram screenshotted (docs/dual-format/qa/screens/H5r); PDF renders, every heading present, no out-of-page text or overlaps."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Read a traceback: name the exception type, the message and the line that caused it.",
          "Handle errors with `try`, `except`, `else` and `finally`, catching specific types.",
          "Raise exceptions with `raise` and define a custom exception class.",
          "Configure `logging` with a handler, a format and a level; log at the right severity.",
          "Decide when to catch an error, when to let it stop the program and when to log it.",
        ] },
      ],
    },
    {
      id: "what-is-an-exception",
      heading: "What an exception is",
      kicker: "2",
      covers: ["Understand", "What an exception is"],
      blocks: [
        { type: "callout", tone: "definition", title: "Exception", md: "An **object that describes a problem**, created when Python cannot carry out an instruction. It stops normal execution. Not a failure of Python: a **signal** your code can respond to." },
        { type: "table", columns: ["Instruction", "Raises"], rows: [
          ["`int(\"abc\")`", "`ValueError`"], ["`[1][5]`", "`IndexError`"], ["`{}[\"k\"]`", "`KeyError`"], ["`1 / 0`", "`ZeroDivisionError`"], ["opening a missing file", "`FileNotFoundError`"],
        ], caption: "Examples from the lesson." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "An unhandled exception travels up the calls and ends the program",
            desc: "The exception is raised inside the innermost function. If no try/except there handles it, it travels up to the function that called it, then its caller, and finally ends the program, printing a traceback: the list of calls with the exception type and message on the last line.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "raise", label: "inner function", sub: "int(\"abc\") raises ValueError", tone: "warning" },
              { id: "caller", label: "caller", sub: "no matching except" },
              { id: "top", label: "main program", sub: "no matching except" },
              { id: "tb", label: "program ends: traceback", sub: "last line: type and message", tone: "warning", shape: "note" },
              { id: "handled", label: "handled by a matching except", sub: "program continues", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "raise", to: "caller", label: "travels up" },
              { from: "caller", to: "top", label: "travels up" },
              { from: "top", to: "tb" },
              { from: "caller", to: "handled", label: "if caught here", style: "dashed" },
            ],
          },
        },
        { type: "margin", md: "Read a traceback **from the bottom**: the last line says **what**, the line above it says **where**." },
      ],
    },
    {
      id: "try-except",
      heading: "try and except",
      kicker: "3",
      covers: ["try and except"],
      blocks: [
        { type: "code", lang: "python", code: "try:\n    value = int(text)\nexcept ValueError:\n    value = 0", caption: "From the lesson.", annotations: [
          { line: 2, note: "runs normally; on `ValueError` the rest of `try` is skipped" },
          { line: 3, note: "runs only when that type was raised" },
        ] },
        { type: "bullets", style: "arrow", items: [
          "Several types: `except (ValueError, TypeError):` or several `except` blocks.",
          "`except ValueError as error:`: the object; `str(error)` is the message.",
          "A parent type also catches its children: name the **most specific** type you expect.",
        ] },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Exception types form a hierarchy",
            desc: "Exception is the parent of nearly everything. LookupError is the parent of KeyError and IndexError. ZeroDivisionError sits under ArithmeticError, FileNotFoundError under OSError, and ValueError directly under Exception. An except for a parent catches every child.",
            provenance: "real",
            direction: "down",
            groups: [{ id: "lookup", label: "except LookupError catches both", tone: "definition", style: "dashed" }],
            nodes: [
              { id: "exc", label: "Exception", sub: "covers nearly everything", tone: "advanced" },
              { id: "lookup-e", label: "LookupError" },
              { id: "key", label: "KeyError", group: "lookup" },
              { id: "idx", label: "IndexError", group: "lookup" },
              { id: "val", label: "ValueError" },
              { id: "arith", label: "ArithmeticError" },
              { id: "zero", label: "ZeroDivisionError" },
              { id: "os", label: "OSError" },
              { id: "fnf", label: "FileNotFoundError" },
            ],
            edges: [
              { from: "exc", to: "lookup-e" },
              { from: "lookup-e", to: "key" },
              { from: "lookup-e", to: "idx" },
              { from: "exc", to: "val" },
              { from: "exc", to: "arith" },
              { from: "arith", to: "zero" },
              { from: "exc", to: "os" },
              { from: "os", to: "fnf" },
            ],
            caption: "Parents read from each class's `__mro__` in the run below. ArithmeticError and OSError are not named in the lesson; they are the real parents.",
          },
        },
        {
          type: "example",
          example: {
            title: "A parent type catches its children",
            lang: "python",
            code: "for t in (KeyError, IndexError, ValueError, ZeroDivisionError, FileNotFoundError):\n    print(t.__name__, [c.__name__ for c in t.__mro__[1:-1]])\nfor bad in ({}, []):\n    try:\n        bad[5]\n    except LookupError as e:\n        print(\"LookupError caught:\", type(e).__name__)",
            run: "cpython",
            output: { kind: "text", text: "KeyError ['LookupError', 'Exception', 'BaseException']\nIndexError ['LookupError', 'Exception', 'BaseException']\nValueError ['Exception', 'BaseException']\nZeroDivisionError ['ArithmeticError', 'Exception', 'BaseException']\nFileNotFoundError ['OSError', 'Exception', 'BaseException']\nLookupError caught: KeyError\nLookupError caught: IndexError" },
            walkthrough: [
              { lines: [1, 2], md: "Each type's parents, nearest first." },
              { lines: [3, 7], md: "One `except LookupError` handles a missing key and a bad position." },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "Bare except hides bugs", md: "A bare `except:` or `except Exception:` that does nothing also swallows real bugs, including typing mistakes in your own code." },
      ],
    },
    {
      id: "else-finally",
      heading: "else and finally",
      kicker: "4",
      covers: ["else and finally"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Order of events: try, then except or else, then finally",
            desc: "The try block runs. If it raised a matching exception, except runs; if it raised nothing, else runs. finally always runs last: after success, after a handled error, and even while an unhandled error is on its way up.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "try", label: "try", sub: "only the risky line", shape: "pill" },
              { id: "q", label: "raised?", shape: "diamond" },
              { id: "exc", label: "except", sub: "failure", tone: "warning" },
              { id: "else", label: "else", sub: "success-only code", tone: "result" },
              { id: "fin", label: "finally", sub: "always: clean-up", tone: "definition", shape: "pill" },
            ],
            edges: [
              { from: "try", to: "q" },
              { from: "q", to: "exc", label: "yes" },
              { from: "q", to: "else", label: "no" },
              { from: "exc", to: "fin" },
              { from: "else", to: "fin" },
              { from: "q", to: "fin", label: "unhandled: still runs", style: "dashed" },
            ],
            caption: "Example 2's printed order shows it: `ok` then `done`, or the handler message then `done`.",
          },
        },
        {
          type: "example",
          example: {
            title: "finally runs even when the error is not handled here",
            lang: "python",
            code: "try:\n    try:\n        int(\"x\")\n    finally:\n        print(\"finally before the error goes up\")\nexcept ValueError:\n    print(\"caught outside\")",
            run: "cpython",
            output: { kind: "text", text: "finally before the error goes up\ncaught outside" },
            walkthrough: [{ lines: [2, 5], md: "No `except` here: `finally` runs, then the `ValueError` continues up to the outer handler." }],
          },
        },
        { type: "margin", md: "For closing files, Day 19's `with` is tidier; `finally` is the general mechanism." },
      ],
    },
    {
      id: "raising",
      heading: "Raising and custom exceptions",
      kicker: "5",
      covers: ["Raising and custom exceptions"],
      blocks: [
        {
          type: "compare",
          left: { title: "Let bad data travel", tone: "warning", blocks: [{ type: "prose", md: "Something unrelated breaks later, far from the cause." }] },
          right: { title: "Raise early, clearly", tone: "result", blocks: [{ type: "code", lang: "python", code: "raise ValueError(\"price must be positive\")" }] },
        },
        { type: "code", lang: "python", code: "class InvalidRecord(Exception):\n    pass", caption: "A custom exception: its own name, catchable precisely.", annotations: [
          { line: 1, note: "the pattern: a name and `(Exception)` in brackets (classes in full: Day 24)" },
        ] },
        { type: "steps", items: [
          { title: "Raise", md: "`raise InvalidRecord(\"row 7: missing id\")`" },
          { title: "Catch", md: "`except InvalidRecord as error:`" },
          { title: "Re-raise", md: "inside `except`, a bare `raise` re-raises the same exception after you log it (Example 5)." },
        ] },
      ],
    },
    {
      id: "logging",
      heading: "Logging",
      kicker: "6",
      layout: "wide",
      covers: ["Logging"],
      blocks: [
        { type: "callout", tone: "definition", title: "Why not print?", md: "Unattended programs need **logging**: messages with a severity, a source and often a time, sent to the screen, a file or monitoring, switched on or off **without editing code**." },
        { type: "comparison", title: "Five levels, rising", columns: [{ title: "Number" }, { title: "Use" }], rows: [
          { label: "`DEBUG`", cells: ["10", "details for developers"] },
          { label: "`INFO`", cells: ["20", "normal events"] },
          { label: "`WARNING`", cells: ["30", "something unexpected, work continues"] },
          { label: "`ERROR`", cells: ["40", "an operation failed"] },
          { label: "`CRITICAL`", cells: ["50", "the program may not continue"] },
        ], note: "Numbers printed by the run in the daily review. A logger emits only messages **at or above** its level." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A log call passes logger, level check, handler, formatter",
            desc: "You call the logger, for example logger.info with a message and arguments. Messages below the logger's level are dropped before formatting. The handler decides where the message goes (StreamHandler to the screen, FileHandler to a file) and the formatter decides how it looks.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "call", label: "logger.info(\"loaded %d rows\", count)", sub: "getLogger(name)", shape: "pill" },
              { id: "lvl", label: "at or above level?", shape: "diamond" },
              { id: "drop", label: "dropped", sub: "no formatting cost", tone: "warning", shape: "note" },
              { id: "h", label: "handler: where", sub: "StreamHandler / FileHandler", tone: "definition" },
              { id: "f", label: "formatter: how", sub: "%(levelname)s %(message)s", tone: "definition" },
              { id: "out", label: "screen, file, monitoring", tone: "result", shape: "db" },
            ],
            edges: [
              { from: "call", to: "lvl" },
              { from: "lvl", to: "drop", label: "no", style: "dashed" },
              { from: "lvl", to: "h", label: "yes" },
              { from: "h", to: "f" },
              { from: "f", to: "out" },
            ],
            caption: "Pass values as **arguments** (`%s` style), not a pre-built string, so filtered messages skip formatting. In `except`, `logger.exception(\"...\")` logs at ERROR with the traceback.",
          },
        },
        { type: "callout", tone: "tip", title: "This lesson's set-up", md: "Each example gives its logger a handler writing to standard output and sets `propagate = False`, so output is predictable. A simple script can call `logging.basicConfig(level=logging.INFO)`: by default that writes to standard **error**." },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "7",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "\"try makes code safe\"", tone: "warning", blocks: [{ type: "prose", md: "`except Exception: pass` around a whole program makes errors **invisible, not absent**." }] },
          right: { title: "Catch narrowly", tone: "result", blocks: [{ type: "prose", md: "Catch the narrow error you can actually handle; let everything else stop the program with a traceback." }] },
        },
        { type: "callout", tone: "result", title: "Why it matters", md: "One bad record in thousands should neither silently corrupt the output nor needlessly kill the run. Specific handlers, clear custom errors and useful logs let a job **skip or report** what it should and **fail loudly** on what it should not." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: `try:
    risky()
except SpecificError as error:
    handle(error)
else:
    on_success()
finally:
    cleanup()`, caption: "Handling: only `try` and at least one `except` or `finally` are required." },
        { type: "code", lang: "python", code: `raise ErrorType("message")

logger = logging.getLogger("etl")
logger.handlers.clear()   # drop handlers left by an earlier run
logger.setLevel(logging.INFO)
handler = logging.StreamHandler(sys.stdout)
handler.setFormatter(logging.Formatter("%(levelname)s %(message)s"))
logger.addHandler(handler)
logger.info("loaded %d rows", 40)`, caption: "Raising and logging.", annotations: [
          { line: 3, note: "same logger object for the same name every time" },
          { line: 6, note: "where: standard output" },
          { line: 7, note: "how: level name, then message" },
          { line: 9, note: "value passed as an argument" },
        ] },
        { type: "table", columns: ["Name", "Meaning"], rows: [
          ["`ValueError`, `TypeError`", "Right type but bad value; wrong type."],
          ["`KeyError`, `IndexError`", "Missing dictionary key; position out of range."],
          ["`FileNotFoundError`, `ZeroDivisionError`", "Missing file; division by zero."],
          ["`raise X(\"msg\")`", "Raises an exception; a bare `raise` re-raises the current one."],
          ["`str(error)`", "The message of a caught exception."],
          ["`logging.getLogger(name)`", "The logger for that name (same object every time)."],
          ["`logger.debug/info/warning/error/critical(msg, *args)`", "Log at that level."],
          ["`logger.exception(msg)`", "Log at ERROR with the current traceback (use inside `except`)."],
          ["`StreamHandler(stream)`, `FileHandler(path)`", "Where messages go."],
          ["`logging.Formatter(fmt)`", "How a record is written."],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: anatomy of an error, specific handlers",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: The anatomy of an error", "Example 2: Specific handlers and else/finally"],
      blocks: [
        { type: "code", lang: "text", code: `Traceback (most recent call last):
  File "demo.py", line 1, in <module>
    int("abc")
ValueError: invalid literal for int() with base 10: 'abc'`, caption: "Example 1: the unhandled call, shown as text.", annotations: [
          { line: 2, note: "where: file and line" },
          { line: 4, note: "what: type and message (read this first)" },
        ] },
        { type: "code", lang: "python", code: `try:
    int("abc")
except ValueError as error:
    print(type(error).__name__)
    print(error)`, caption: "Example 1: the same error, caught." },
        { type: "code", lang: "text", code: "ValueError\ninvalid literal for int() with base 10: 'abc'", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `def ratio(a, b):
    try:
        result = int(a) / int(b)
    except ValueError:
        print("not a number:", a, b)
        return None
    except ZeroDivisionError:
        print("cannot divide by zero")
        return None
    else:
        print("ok")
        return result
    finally:
        print("done", a, b)

print(ratio("10", "4"))
print(ratio("x", "4"))
print(ratio("10", "0"))`, caption: "Example 2", annotations: [
          { line: 3, note: "the only risky line" },
          { line: 4, note: "one handler per failure type" },
          { line: 10, note: "success only" },
          { line: 13, note: "every time, even after `return`" },
        ] },
        { type: "code", lang: "text", code: "ok\ndone 10 4\n2.5\nnot a number: x 4\ndone x 4\nNone\ncannot divide by zero\ndone 10 0\nNone", caption: "Output shown in the lesson: `done` always precedes the returned value." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: your own error, logging levels",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: Raising and catching your own error", "Example 4: Logging levels and format"],
      blocks: [
        { type: "code", lang: "python", code: `class InvalidRecord(Exception):
    pass

def validate(record):
    if "id" not in record:
        raise InvalidRecord("missing id")
    if record.get("amount", 0) <= 0:
        raise InvalidRecord(f"bad amount for id {record['id']}")
    return record

records = [{"id": 1, "amount": 5}, {"amount": 3}, {"id": 3, "amount": -1}, {"id": 4, "amount": 9}]
good = []
for record in records:
    try:
        good.append(validate(record))
    except InvalidRecord as error:
        print("skipped:", error)
print([r["id"] for r in good])`, caption: "Example 3", annotations: [
          { line: 6, note: "raise with a message per problem" },
          { line: 16, note: "catch precisely, count, carry on" },
        ] },
        { type: "code", lang: "text", code: "skipped: missing id\nskipped: bad amount for id 3\n[1, 4]", caption: "Output shown in the lesson." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["record"], rows: [["{id: 1, amount: 5}"], ["{amount: 3}"], ["{id: 3, amount: -1}"], ["{id: 4, amount: 9}"]], highlightRows: [1, 2] }],
          op: "validate(record) inside try / except InvalidRecord",
          opLang: "text",
          output: { type: "table", columns: ["outcome"], rows: [["kept: id 1"], ["skipped: missing id"], ["skipped: bad amount for id 3"], ["kept: id 4"]] },
          caption: "Each record's fate in Example 3; the skip messages and `[1, 4]` are the lesson's printed output.",
        },
        { type: "code", lang: "python", code: `import logging
import sys

logger = logging.getLogger("etl")
logger.handlers.clear()   # drop handlers left by an earlier run
logger.setLevel(logging.INFO)
logger.propagate = False
handler = logging.StreamHandler(sys.stdout)
handler.setFormatter(logging.Formatter("%(levelname)s | %(name)s | %(message)s"))
logger.addHandler(handler)

logger.debug("row detail, hidden at INFO level")
logger.info("loaded %d rows", 40)
logger.warning("%d rows had empty names", 3)
logger.error("could not reach %s", "orders.csv")`, caption: "Example 4", annotations: [
          { line: 6, note: "level INFO" },
          { line: 12, note: "below INFO: dropped" },
          { line: 13, note: "values as arguments" },
        ] },
        { type: "code", lang: "text", code: "INFO | etl | loaded 40 rows\nWARNING | etl | 3 rows had empty names\nERROR | etl | could not reach orders.csv", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: logging a caught error, a resilient batch",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 5: Logging a caught error", "Example 6: A resilient batch with a summary"],
      blocks: [
        { type: "code", lang: "python", code: `import logging
import sys

logger = logging.getLogger("load")
logger.handlers.clear()   # drop handlers left by an earlier run
logger.setLevel(logging.INFO)
logger.propagate = False
handler = logging.StreamHandler(sys.stdout)
handler.setFormatter(logging.Formatter("%(levelname)s: %(message)s"))
logger.addHandler(handler)

def load(value):
    try:
        return int(value)
    except ValueError as error:
        logger.error("cannot load %r (%s)", value, error)
        raise

try:
    load("12x")
except ValueError:
    logger.warning("falling back to 0")
print(load("12"))`, caption: "Example 5", annotations: [
          { line: 16, note: "log the error text (short, stable; `logger.exception` would add the traceback)" },
          { line: 17, note: "bare `raise`: the caller can still handle it" },
          { line: 21, note: "the caller's handler" },
        ] },
        { type: "code", lang: "text", code: "ERROR: cannot load '12x' (invalid literal for int() with base 10: '12x')\nWARNING: falling back to 0\n12", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `import logging
import sys

logger = logging.getLogger("batch")
logger.handlers.clear()   # drop handlers left by an earlier run
logger.setLevel(logging.INFO)
logger.propagate = False
handler = logging.StreamHandler(sys.stdout)
handler.setFormatter(logging.Formatter("%(levelname)s %(message)s"))
logger.addHandler(handler)

lines = ["10", "20", "abc", "", "5.5", "30"]
total, bad = 0, 0
for number, line in enumerate(lines, start=1):
    try:
        total += float(line)
    except ValueError:
        bad += 1
        logger.warning("line %d: cannot parse %r", number, line)
logger.info("sum=%.1f bad=%d of %d", total, bad, len(lines))`, caption: "Example 6", annotations: [
          { line: 16, note: "one risky line per record" },
          { line: 19, note: "log and count, then continue" },
          { line: 20, note: "INFO summary closes the run" },
        ] },
        { type: "code", lang: "text", code: "WARNING line 3: cannot parse 'abc'\nWARNING line 4: cannot parse ''\nINFO sum=65.5 bad=2 of 6", caption: "Output shown in the lesson." },
        {
          type: "array",
          name: "lines parsed by float()",
          values: [10, 20, 0, 0, 5.5, 30],
          highlight: { cells: [[2], [3]], tone: "warning" },
          caption: "Positions 3 and 4 (`'abc'` and `''`) fail and add nothing, drawn as 0; the rest sum to 65.5 (lesson output).",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "12",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Errors and logs at work", columns: [{ title: "Tool" }, { title: "Effect" }], rows: [
          { label: "Skip bad records, keep going", cells: ["validate + custom exception (Example 3)", "rejects counted, good rows finished"] },
          { label: "Audit unattended jobs", cells: ["timestamped INFO/WARNING to a file (Examples 4, 6)", "next morning, the log says what happened"] },
          { label: "Fail loudly on real problems", cells: ["catch only `FileNotFoundError` for an optional file", "no silently wrong results"] },
          { label: "Clean up resources", cells: ["`finally` (Example 2)", "connection released, temp file removed either way"] },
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
            "`except:` / `except Exception: pass`",
            "a long `try` block catching unrelated bugs",
            "parent `except` before the child's",
            "expecting INFO at the default WARNING level",
            "adding a handler on every call: duplicate lines",
            "mixing an f-string with `%` arguments: `TypeError: not all arguments converted`",
            "root logger output on standard error",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "name the expected type, do something useful",
            "`try` only the risky line; success code in `else`",
            "child first, parent after",
            "set the level on logger and handler",
            "configure a logger once",
            "`%s` placeholders, or only an f-string",
            "`StreamHandler(sys.stdout)` when needed",
          ] }] },
        },
        {
          type: "example",
          example: {
            title: "Three of the mistakes, run",
            lang: "python",
            code: "import logging\nimport sys\n\ntry:\n    {}[\"k\"]\nexcept Exception:\n    print(\"parent handler ran\")\nexcept KeyError:\n    print(\"child handler ran\")\n\ndef setup():\n    logger = logging.getLogger(\"dup\")\n    logger.setLevel(logging.INFO)\n    logger.propagate = False\n    logger.addHandler(logging.StreamHandler(sys.stdout))\n    return logger\n\nsetup()\nlog = setup()\nlog.info(\"hello\")\nprint(len(log.handlers))\n\nquiet = logging.getLogger(\"lv\")\nquiet.propagate = False\nquiet.addHandler(logging.StreamHandler(sys.stdout))\nprint(logging.getLevelName(quiet.getEffectiveLevel()))\nquiet.info(\"info at default level\")\nquiet.warning(\"warning at default level\")\nprint(logging.DEBUG, logging.INFO, logging.WARNING, logging.ERROR, logging.CRITICAL)",
            run: "cpython",
            output: { kind: "text", text: "parent handler ran\nhello\nhello\n2\nWARNING\nwarning at default level\n10 20 30 40 50" },
            walkthrough: [
              { lines: [4, 9], md: "The parent handler matches first; the `KeyError` block never runs." },
              { lines: [11, 21], md: "Two set-up calls, two handlers: every message prints twice." },
              { lines: [23, 28], md: "No level set: the effective level is WARNING, so INFO is dropped." },
              { lines: [29, 29], md: "The level numbers behind DEBUG < INFO < WARNING < ERROR < CRITICAL." },
            ],
          },
        },
        { type: "glossary", items: [
          { term: "Order", md: "`try`, then `except` (failure) or `else` (success), then `finally` (always)" },
          { term: "Catch", md: "`except (ValueError, TypeError) as error:`; `str(error)` is the message" },
          { term: "Custom", md: "`class MyError(Exception): pass`, `raise MyError(\"text\")`; bare `raise` re-raises" },
          { term: "Logger", md: "`logging.getLogger(\"name\")`, `setLevel`, `addHandler(StreamHandler(sys.stdout))`, `setFormatter`" },
          { term: "Levels", md: "DEBUG < INFO < WARNING < ERROR < CRITICAL" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 22 preview",
      kicker: "14",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Function", md: "`parse_age(text)` returns an `int`; raises custom `InvalidAge` for non-numbers or values outside 0-120." },
          { title: "Run", md: "On `[\"34\", \"x\", \"150\", \"7\"]`." },
          { title: "Log", md: "A stdout logger: a warning per rejected value, an info line with the accepted count." },
          { title: "Check", md: "Two warnings (`x`, `150`); info says 2 accepted." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 22 (modules and pip)", md: "In the REPL: `import math`, `import json`, then `help(math.sqrt)` or `dir(math)`. A module is just a collection of names." },
      ],
    },
  ],
  takeaways: [
    "An exception is an object raised when Python cannot continue; unhandled, it ends the program with a traceback read from the bottom.",
    "Catch the most specific type; a parent type also catches its children.",
    "`else` holds success-only code; `finally` always runs, even while an error goes up.",
    "`raise` signals your own problems; `class MyError(Exception): pass` gives them a name; bare `raise` re-raises.",
    "Logging = logger (call) + level (filter) + handler (where) + formatter (how).",
    "Pass values as logging arguments; `logger.exception` belongs inside `except`.",
    "`except Exception: pass` makes errors invisible, not absent.",
  ],
});
