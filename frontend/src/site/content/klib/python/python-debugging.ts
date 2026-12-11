import { defineConceptNote } from "../../../lib/klib/types";

/** Gap note (C1): A audit §6 Python rank 5. Testing is covered by d061/d062; debugging (tracebacks, pdb, diagnostic logging) was not. */
export default defineConceptNote({
  version: 1,
  id: "python-debugging",
  subject: "python",
  category: "Testing and debugging",
  title: "Debugging Python: tracebacks, breakpoint() and pdb, logging",
  difficulty: "Beginner",
  summary: "Debugging is a loop of reproducing a failure, locating it from the traceback, inspecting state with breakpoint()/pdb or logging, and confirming the fix with a test.",
  keywords: ["debugging", "traceback", "stack trace", "pdb", "breakpoint", "logging", "log levels", "post-mortem", "exception chaining", "reproduce bug"],
  tags: ["debugging", "tracebacks", "logging", "pdb"],
  estMinutes: 15,
  topics: ["python-testing-and-debugging", "python-exception-handling"],
  prerequisites: ["note:python-exceptions", "note:python-functions"],
  related: ["note:python-logging", "note:python-exceptions", "klib:python-memory-management", "klib:python-type-hints"],
  status: "published",
  covers: {
    tags: ["try/except", "logging.Logger", "logging handlers", "exception classes", "raise from"],
    learningTopics: ["python:fundamentals"],
    notes: ["python-exceptions", "python-logging"],
  },

  learn: [
    "How to read a traceback from the bottom up and find the line that actually failed.",
    "How to pause a program with `breakpoint()` and inspect it with the essential pdb commands.",
    "How to use `logging` (levels, logger names, parameters) to diagnose problems you cannot reproduce interactively.",
    "A repeatable debugging routine: reproduce, locate, inspect, fix, add a test.",
  ],
  definition:
    "**Debugging** is finding why a program behaves differently from what you expect. Python's main tools are the **traceback** (the call stack printed when an exception is not handled, most recent call last), the built-in debugger **pdb** (entered with `breakpoint()` or `python -m pdb script.py`) for stepping through code and inspecting variables, and the **logging** module for recording what a running program did.",
  why:
    "Pipelines fail on the one malformed row in a million, at 3 a.m., on a server you cannot attach to. Guessing and adding random `print` calls wastes hours. Reading the traceback precisely, inspecting the real values at the failing line, and leaving well-levelled log messages turns that into minutes, and the same skills make every coding exercise faster to fix.",
  analogy:
    "A detective's method: the traceback is the trail of footprints leading to the scene, the debugger is examining the scene frozen in time, and logs are the CCTV recording of what happened while nobody was watching.",
  howItWorks: [
    {
      heading: "Reading a traceback",
      blocks: [
        { type: "steps", items: [
          { title: "Start at the last line", md: "`ValueError: could not convert string to float: 'N/A'`: the exception type and message tell you **what** went wrong and with which value." },
          { title: "Go up one frame", md: "The frame just above is **where** it was raised (here inside `float()`, called in `parse_amount`)." },
          { title: "Keep going up to your code", md: "Frames list the call chain from the entry point (top) to the failure (bottom). Find the first frame in *your* code whose input was wrong." },
          { title: "Chained exceptions", md: "*During handling of the above exception, another exception occurred* or *The above exception was the direct cause* (`raise … from …`) means read both tracebacks: the first one is usually the root cause." },
        ] },
      ],
    },
    {
      heading: "Essential pdb commands",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "Command" }, { title: "Does" }],
          rows: [
            { label: "Inspect", cells: ["`p expr`, `pp expr`, `l` / `ll`, `w` (where)", "Print a value, pretty-print, list source, show the stack"] },
            { label: "Step", cells: ["`n` (next), `s` (step into), `r` (return), `c` (continue)", "Run one line, enter a call, run to the end of the function, run to the next breakpoint"] },
            { label: "Navigate", cells: ["`u` / `d`", "Move up/down the stack to inspect a caller's variables"] },
            { label: "Breakpoints", cells: ["`b file:line`, `b func`, `b line, condition`", "Stop later, optionally only when a condition is true"] },
            { label: "Leave", cells: ["`q`", "Quit (raises BdbQuit and stops the program)"] },
          ],
          note: "`breakpoint()` (3.7+) calls `sys.breakpointhook`; set the environment variable `PYTHONBREAKPOINT=0` to disable every breakpoint() call, e.g. in production. `python -m pdb -c continue script.py` opens a post-mortem session at the crash.",
        },
      ],
    },
    {
      heading: "Logging for diagnosis",
      blocks: [
        { type: "bullets", items: [
          "Use a module logger: `log = logging.getLogger(__name__)`; configure handlers once at the entry point (`logging.basicConfig`).",
          "Levels: DEBUG (detail for diagnosis) < INFO (normal milestones) < WARNING (unexpected but handled) < ERROR < CRITICAL. The logger level decides what is emitted.",
          "Pass values as arguments (`log.warning(\"row %d bad\", i)`): formatting only happens if the message is emitted.",
          "`log.exception(\"…\")` inside `except` records the message plus the full traceback.",
        ] },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "How a traceback maps to the call stack",
        desc: "The module-level call to report calls order_total, whose generator calls parse_amount, where float raises ValueError; the traceback lists these frames top to bottom and the error line last.",
        provenance: "conceptual",
        direction: "down",
        nodes: [
          { id: "mod", label: "line 18 in <module>", sub: "report(orders)" },
          { id: "rep", label: "line 13 in report", sub: "order_total(lines)" },
          { id: "tot", label: "line 9 in order_total / <genexpr>", sub: "parse_amount(line['amount'])" },
          { id: "parse", label: "line 5 in parse_amount", sub: "float(text)", tone: "warning" },
          { id: "err", label: "ValueError: could not convert string to float: 'N/A'", tone: "warning", shape: "note" },
          { id: "fix", label: "root cause: bad input row for order 2", tone: "result" },
        ],
        edges: [
          { from: "mod", to: "rep", label: "calls" },
          { from: "rep", to: "tot", label: "calls" },
          { from: "tot", to: "parse", label: "calls" },
          { from: "parse", to: "err", label: "raises" },
          { from: "err", to: "fix", label: "read bottom-up", style: "dashed" },
        ],
        steps: [
          { label: "1. The last line names the exception and the bad value", show: ["err"] },
          { label: "2. The frame above is where it was raised", show: ["parse"] },
          { label: "3. Walk up the frames to see who passed the value", show: ["tot", "rep", "mod"] },
          { label: "4. Fix the cause (validate or skip bad rows), not the symptom", show: ["fix"] },
        ],
      },
    },
  ],
  interactive: [{ widget: "py-call-stack", caption: "Watch frames push and pop as functions call each other, and see the stack a traceback prints when an exception escapes." }],
  examples: [
    {
      title: "Locating a failure from the traceback frames",
      lang: "python",
      code: `import traceback


def parse_amount(text):
    return float(text)


def order_total(lines):
    return sum(parse_amount(line["amount"]) for line in lines)


def report(orders):
    return {oid: order_total(lines) for oid, lines in orders.items()}


orders = {1: [{"amount": "10.50"}], 2: [{"amount": "4.00"}, {"amount": "N/A"}]}
try:
    report(orders)
except ValueError as exc:
    for frame in traceback.extract_tb(exc.__traceback__):
        print(f"line {frame.lineno:>2} in {frame.name}")
    print("".join(traceback.format_exception_only(exc)).strip())`,
      run: "cpython",
      output: { kind: "text", text: `line 18 in <module>
line 13 in report
line  9 in order_total
line  9 in <genexpr>
line  5 in parse_amount
ValueError: could not convert string to float: 'N/A'` },
      walkthrough: [
        { lines: [4, 13], md: "Three small functions call each other: report → order_total → (generator expression) → parse_amount." },
        { lines: [16, 16], md: "Order 2 contains a placeholder `'N/A'` instead of a number." },
        { lines: [20, 21], md: "`extract_tb` gives the same frames an unhandled traceback would print, oldest call first. Only line numbers and function names are printed here, to keep the output short." },
        { lines: [22, 22], md: "`format_exception_only` is the traceback's last line: type and message, including the offending value. Reading bottom-up: `float()` in `parse_amount` (line 5) failed on `'N/A'` coming from order 2's lines. The generator expression is its own frame; since Python 3.12 the dict comprehension in `report` is inlined and has no separate frame." },
      ],
    },
    {
      title: "Diagnostic logging with levels",
      lang: "python",
      code: `import logging
import sys

logging.basicConfig(stream=sys.stdout, level=logging.INFO,
                    format="%(levelname)-7s %(name)s: %(message)s")
log = logging.getLogger("loader")


def load(rows):
    loaded = 0
    for i, row in enumerate(rows):
        log.debug("row %d raw=%r", i, row)
        try:
            qty = int(row["qty"])
        except (KeyError, ValueError):
            log.warning("row %d skipped: bad qty %r", i, row.get("qty"))
            continue
        loaded += qty
    log.info("loaded %d units from %d rows", loaded, len(rows))
    return loaded


load([{"qty": "3"}, {"qty": "x"}, {"sku": "A"}, {"qty": "4"}])
log.setLevel(logging.DEBUG)
load([{"qty": "1"}])`,
      run: "cpython",
      output: { kind: "text", text: `WARNING loader: row 1 skipped: bad qty 'x'
WARNING loader: row 2 skipped: bad qty None
INFO    loader: loaded 7 units from 4 rows
DEBUG   loader: row 0 raw={'qty': '1'}
INFO    loader: loaded 1 units from 1 rows` },
      walkthrough: [
        { lines: [4, 6], md: "Configure output once (stdout here, without timestamps so the output is reproducible), then get a named logger." },
        { lines: [12, 12], md: "DEBUG detail for every row; arguments are only formatted if the message is emitted." },
        { lines: [15, 17], md: "Bad rows are logged at WARNING with their index and value, and skipped: the run continues and the log says exactly which rows were dropped." },
        { lines: [19, 19], md: "One INFO summary per run." },
        { lines: [23, 23], md: "At INFO level the per-row DEBUG lines are suppressed." },
        { lines: [24, 25], md: "Raising the logger's verbosity to DEBUG while investigating shows the raw rows, without touching the code that logs." },
      ],
    },
    {
      title: "Inspecting state with breakpoint() and pdb",
      lang: "python",
      code: `def average(values):
    total = 0
    for v in values:
        total += v
    breakpoint()
    return total / len(values)


print(average([]))

# Session:
# (Pdb) p total, len(values)
# (Pdb) n
# (Pdb) c`,
      run: "none",
      output: { kind: "text", text: `> /work/stats.py(5)average()
-> breakpoint()
(Pdb) p total, len(values)
(0, 0)
(Pdb) n
> /work/stats.py(6)average()
-> return total / len(values)
(Pdb) c
Traceback (most recent call last):
  ...
ZeroDivisionError: division by zero` },
      outputNote: "Illustrative: pdb is interactive and needs a terminal, so this session was not executed by the example runner. The path is an example. Python 3.13+ stops on the `breakpoint()` line itself as shown; Python 3.12 stops on the line after it.",
      walkthrough: [
        { lines: [5, 5], md: "`breakpoint()` pauses here and opens the `(Pdb)` prompt with all local variables available." },
        { lines: [12, 12], md: "`p` evaluates an expression: the list is empty, so the division on line 6 will fail." },
        { lines: [13, 13], md: "`n` runs one line in the current function." },
        { lines: [14, 14], md: "`c` continues; the ZeroDivisionError confirms the diagnosis. Fix: handle the empty list (`if not values: return None`) and add a test for it." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Reading the traceback from the top",
      wrong: { md: "Looking at the first frame (`<module>`) and editing the line that started the program." },
      right: { md: "Start from the exception line at the bottom, then walk up to the first frame in your code that passed the bad value." },
      why: "Tracebacks are printed *most recent call last*; the top frames only show how the program got there.",
    },
    {
      title: "Swallowing exceptions",
      wrong: { lang: "python", code: "try:\n    qty = int(row[\"qty\"])\nexcept Exception:\n    pass" },
      right: { lang: "python", code: "try:\n    qty = int(row[\"qty\"])\nexcept (KeyError, ValueError):\n    log.warning(\"bad qty in row %r\", row)\n    continue" },
      why: "A bare `except Exception: pass` hides the evidence: the program continues with missing data and no trace of why. Catch specific exceptions and log them.",
    },
    {
      title: "Leaving breakpoint() or debug prints in committed code",
      wrong: { md: "A forgotten `breakpoint()` in a job: the scheduled run hangs waiting for input (or fails without a terminal)." },
      right: { md: "Remove it before committing, use a linter rule that flags `breakpoint()`, and set `PYTHONBREAKPOINT=0` in production environments. Keep diagnostics as DEBUG-level log calls instead of prints." },
      why: "Debug statements are temporary tools; logging is the permanent, configurable channel.",
    },
  ],
  whenToUse: [
    "Tracebacks: every unhandled error, first. They usually locate the bug without any other tool.",
    "`breakpoint()`/pdb: a reproducible bug where you need to see several variables or step through a loop.",
    "Logging: long-running or scheduled jobs, intermittent failures, anything that runs where you cannot attach a debugger.",
  ],
  whenNotToUse: [
    "pdb in code that runs unattended (schedulers, servers, CI): it blocks waiting for input.",
    "Logging every row at INFO in production: noisy and expensive; keep detail at DEBUG.",
  ],
  interview: [
    { q: "How do you read a Python traceback?", a: "From the bottom up: the last line gives the exception type and message, the frame above shows where it was raised, and the frames above that show the call chain from the entry point. Find the first frame in your own code that passed the wrong value.", level: "Beginner" },
    { q: "What does breakpoint() do?", a: "It calls `sys.breakpointhook()`, which by default starts pdb at that point so you can inspect variables (`p`), step (`n`, `s`), move through the stack (`u`, `d`) and continue (`c`). The PYTHONBREAKPOINT environment variable can disable it or select another debugger.", level: "Beginner" },
    { q: "Why use logging instead of print for diagnosis?", a: "Logging has levels you can raise or lower without code changes, named loggers per module, configurable destinations and formats (files, JSON), lazy message formatting, and `log.exception` captures tracebacks. Prints go to stdout only and must be deleted afterwards.", level: "Intermediate" },
    { q: "Describe your debugging process.", a: "Reproduce the failure reliably (ideally as a failing test), read the traceback or logs to locate it, inspect the real values at that point (debugger or targeted logging), form and test one hypothesis at a time, fix the root cause, and keep the test so it cannot come back.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "note:python-exceptions", label: "Theory note: exceptions", href: "/notes/python-exceptions" },
    { entryId: "note:python-logging", label: "Theory note: logging", href: "/notes/python-logging" },
    { entryId: "day:d021", label: "Daily lesson: exceptions and logging", href: "/daily/day/21" },
    { entryId: "day:d061", label: "Daily lesson: testing Python with pytest", href: "/daily/day/61" },
  ],
  practice: [
    { kind: "python-exercise", ref: "safe-cast", href: "/practice/python/safe-cast", label: "Safe cast (handle conversion errors)" },
    { kind: "python-exercise", ref: "collect-field-errors", href: "/practice/python/collect-field-errors", label: "Collect field errors" },
    { kind: "python-exercise", ref: "etl-run-logger", href: "/practice/python/etl-run-logger", label: "ETL run logger" },
    { kind: "python-exercise", ref: "structured-run-logging", href: "/practice/python/structured-run-logging", label: "Structured run logging" },
    { kind: "daily", ref: "d021", href: "/daily/day/21", label: "Daily day 21: exceptions and logging" },
  ],
  revision: [
    "Traceback: read bottom-up; last line = type + message, frame above = where.",
    "`breakpoint()` → pdb: p, pp, l, w, n, s, r, c, u, d, b, q.",
    "`PYTHONBREAKPOINT=0` disables breakpoints; `python -m pdb` for post-mortem.",
    "Logging: module logger, levels DEBUG < INFO < WARNING < ERROR < CRITICAL, lazy `%` args, `log.exception` in except.",
    "Catch specific exceptions; never `except: pass`.",
    "Reproduce → locate → inspect → fix → test.",
  ],
  keyTerms: [
    { term: "Traceback", md: "The printed call stack of an exception, most recent call last." },
    { term: "Frame", md: "One function call on the stack, with its own local variables." },
    { term: "Post-mortem debugging", md: "Opening the debugger at the point where an exception was raised, after the crash." },
  ],
  references: ["Python 3.12 docs: pdb, The Python Debugger", "Python 3.12 docs: traceback module", "Python 3.12 docs: logging HOWTO", "PEP 553 (Built-in breakpoint())"],
});
