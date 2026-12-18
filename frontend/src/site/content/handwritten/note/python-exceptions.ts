import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/python/python-exceptions.md (/notes/python-exceptions). Converter D1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:python-exceptions",
  sourceHash: "3864680b9415",
  title: "Exceptions: recover, quarantine, or stop the pipeline",
  summary: "try / except / else / finally decide which failures a pipeline recovers from: catch specific types, quarantine bad rows, roll back failed batches and re-raise, chain causes with raise ... from, and retry only transient errors.",
  author: "D1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H1r", notes: ["how-it-works, first flow diagram ('One try statement: which blocks run'): the dashed edge prop -> fin labelled 'runs first' draws propagation BEFORE finally, which is the wrong order. When no except matches, finally runs first and then the exception continues up the call stack (source How it works step 5: 'finally runs in every case, even after return or an uncaught exception'). Fix: route match --no--> fin, then fin --'then re-raised'--> prop. Or make prop the last node after fin.", "how-it-works, sequence diagram: it reuses the name parse_amount() for a function with no except, so the ValueError unwinds its frame. That contradicts the printed parse_amount (Examples / section 4), which catches ValueError and raises ValidationError from err. Rename the hypothetical function (e.g. to_float()) so the two cannot be confused.", "Everything else checked and correct: definitions, 5 steps, 5 mistakes, 5 best practices, 3 exercises, 4 interview answers, takeaways = Quick revision word for word, all 7 source code blocks (6 verbatim + Mermaid index 4 redrawn with the same 6 nodes and 5 edges), the divide(1, 0) trace, the __cause__ diagram, and all 6 cpython outputs (run with .venv-daily python -I, all match). Visual: screenshots OK.", "X1: fixed finally-before-propagation edge order (match -> fin, fin -> prop \"then re-raised\") and renamed the sequence diagram function parse_amount() to to_float() on 2026-12-16; awaiting QA re-check", "H1r: re-checked X1 fixes, all resolved"] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Exception", md: "An **object raised when an error occurs**. Exception handling decides which failures you **recover from** and which ones **stop the pipeline**." },
        {
          type: "glossary",
          items: [
            { term: "try", md: "Runs the code that may fail." },
            { term: "except", md: "Catches **matching** exception types." },
            { term: "else", md: "Runs **only if nothing was raised**." },
            { term: "finally", md: "**Always** runs.", tone: "result" },
            { term: "raise", md: "Throws an exception." },
            { term: "raise ... from err", md: "Chains the new exception to its **cause**.", tone: "advanced" },
          ],
        },
        {
          type: "bullets", style: "check",
          items: [
            "One bad row should go to a **reject file**, not crash a 10-million-row load.",
            "A failed load must not leave a **half-written table**: roll back in `except` or `finally`.",
            "**Transient** errors (timeouts, deadlocks) deserve a retry; **logic** errors do not.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: matching and propagation",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One try statement: which blocks run",
            desc: "Python runs try. If nothing is raised, else runs. If an exception is raised, each except clause is checked in order and the first matching type (subclasses included) runs; with no match, finally runs first and then the exception propagates up the call stack. finally runs in every case.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "try", label: "try block runs" },
              { id: "raised", label: "exception raised?", shape: "diamond" },
              { id: "match", label: "first matching except?", sub: "checked in order, subclasses match", shape: "diamond" },
              { id: "else", label: "else", sub: "success only", tone: "result" },
              { id: "handler", label: "that except block", tone: "definition" },
              { id: "prop", label: "propagates up the call stack", tone: "warning" },
              { id: "fin", label: "finally", sub: "always, even after return", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "try", to: "raised" },
              { from: "raised", to: "else", label: "no" },
              { from: "raised", to: "match", label: "yes" },
              { from: "match", to: "handler", label: "yes" },
              { from: "match", to: "fin", label: "no" },
              { from: "else", to: "fin" },
              { from: "handler", to: "fin" },
              { from: "fin", to: "prop", label: "then re-raised", style: "dashed" },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "sequence",
            title: "No matching except: the exception climbs the call stack",
            desc: "main calls load_batch, which calls to_float, a bare helper. float raises ValueError inside to_float. to_float and load_batch have no matching except, so their frames are unwound; main has except ValueError and handles it.",
            provenance: "conceptual",
            lanes: [
              { id: "main", label: "main()" },
              { id: "load", label: "load_batch()" },
              { id: "parse", label: "to_float()" },
            ],
            nodes: [
              { id: "main", label: "main()", sub: "except ValueError", lane: "main", tone: "result" },
              { id: "load", label: "load_batch()", sub: "no except", lane: "load" },
              { id: "parse", label: "to_float()", sub: "float(text)", lane: "parse" },
            ],
            edges: [
              { id: "c1", from: "main", to: "load", label: "call", kind: "message" },
              { id: "c2", from: "load", to: "parse", label: "call", kind: "message" },
              { id: "r1", from: "parse", to: "load", label: "ValueError: frame unwound", kind: "return", tone: "warning" },
              { id: "r2", from: "load", to: "main", label: "still unhandled: frame unwound", kind: "return", tone: "warning" },
              { id: "h", from: "main", to: "main", label: "matching except handles it", tone: "result" },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "If nothing up the stack catches it, the program stops with a traceback." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: every clause in one place",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "try:\n    risky()\nexcept (ValueError, KeyError) as err:    # catch specific types\n    handle(err)\nexcept Exception:\n    log.exception(\"unexpected\")\n    raise                                 # re-raise the same exception\nelse:\n    commit()                              # only on success\nfinally:\n    close()                               # always\n\nclass PipelineError(Exception):\n    \"\"\"Base error for this project.\"\"\"\n\nraise PipelineError(\"bad batch\") from original_error",
          annotations: [
            { line: 3, note: "A tuple catches several specific types; `as err` binds the object." },
            { line: 5, note: "Broad catch last, and only to log + re-raise." },
            { line: 7, note: "Bare `raise` re-raises the same exception." },
            { line: 9, note: "`else`: success path, kept out of `try`." },
            { line: 11, note: "`finally`: cleanup, always." },
            { line: 13, note: "One base error per project." },
            { line: 16, note: "Chain: the original error becomes `__cause__`.", tone: "advanced" },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: catch, else/finally, custom + chained",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Turn bad values into None",
            lang: "python",
            code: "def to_int(value):\n    try:\n        return int(value)\n    except (TypeError, ValueError):\n        return None\n\nprint([to_int(v) for v in [\"1\", \"x\", None, \" 7 \"]])   # [1, None, None, 7]",
            run: "cpython",
            output: { kind: "text", text: "[1, None, None, 7]" },
            walkthrough: [
              { lines: [4, 5], md: "`int(\"x\")` raises `ValueError`, `int(None)` raises `TypeError`; both become `None`." },
              { lines: [7, 7], md: "`int(\" 7 \")` tolerates surrounding whitespace." },
            ],
          },
        },
        {
          type: "trace",
          code: "def divide(a, b):\n    try:\n        result = a / b\n    except ZeroDivisionError as err:\n        print(\"error:\", err)\n        return None\n    else:\n        print(\"ok\")\n        return result\n    finally:\n        print(\"done\")\n\ndivide(1, 0)",
          steps: [
            { line: 13, vars: { a: "1", b: "0" } },
            { line: 3, vars: { a: "1", b: "0" }, note: "`1 / 0` raises `ZeroDivisionError`; `result` is never bound." },
            { line: 5, vars: { err: "ZeroDivisionError('division by zero')" }, note: "Matching `except` runs: prints `error: division by zero`." },
            { line: 6, vars: { "return value": "None (pending)" }, note: "`return` starts, but must wait for `finally`." },
            { line: 11, vars: { "return value": "None (pending)" }, note: "`finally` prints `done`; `else` was skipped." },
            { line: 13, vars: { "divide(1, 0)": "None" }, note: "Now the function returns." },
          ],
          caption: "`divide(1, 0)` step by step: except, then finally, then the return completes.",
        },
        {
          type: "example",
          example: {
            title: "else and finally",
            lang: "python",
            code: "def divide(a, b):\n    try:\n        result = a / b\n    except ZeroDivisionError as err:\n        print(\"error:\", err)\n        return None\n    else:\n        print(\"ok\")\n        return result\n    finally:\n        print(\"done\")\n\ndivide(4, 2)\ndivide(1, 0)",
            run: "cpython",
            output: { kind: "text", text: "ok\ndone\nerror: division by zero\ndone" },
            walkthrough: [
              { lines: [13, 13], md: "Success: `else` prints `ok`, then `finally` prints `done`." },
              { lines: [14, 14], md: "Failure: `except` prints the error, `else` is skipped, `finally` still prints `done`." },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "raise ... from err links the two exceptions",
            desc: "float raises ValueError. The except block raises ValidationError from it, so ValidationError.__cause__ points at the ValueError and the traceback shows both.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "ve", label: "ValueError", sub: "float(\"12,5\")", tone: "warning" },
              { id: "vd", label: "ValidationError", sub: "\"row 3: bad amount '12,5'\"", tone: "advanced" },
            ],
            edges: [
              { from: "vd", to: "ve", label: "__cause__" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Custom exceptions and chaining",
            lang: "python",
            code: "class ValidationError(Exception):\n    def __init__(self, row_number, message):\n        super().__init__(f\"row {row_number}: {message}\")\n        self.row_number = row_number\n\ndef parse_amount(row_number, text):\n    try:\n        return float(text)\n    except ValueError as err:\n        raise ValidationError(row_number, f\"bad amount {text!r}\") from err\n\ntry:\n    parse_amount(3, \"12,5\")\nexcept ValidationError as err:\n    print(err, \"| cause:\", type(err.__cause__).__name__)",
            run: "cpython",
            output: { kind: "text", text: "row 3: bad amount '12,5' | cause: ValueError" },
            walkthrough: [
              { lines: [1, 4], md: "Subclass `Exception`; build the message and keep extra context (`row_number`)." },
              { lines: [9, 10], md: "Translate a low-level error into a domain error, chained with `from err`." },
              { lines: [14, 15], md: "The caller sees the domain error and can still inspect `__cause__`." },
            ],
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: row errors vs batch errors",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        { type: "prose", md: "Each row either loads or goes to a reject list. A **batch-level** failure rolls back." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Quarantine bad rows; roll back a failed batch",
            desc: "Input rows go through try parse. Rows that parse become valid rows; rows that raise ValidationError go to the reject list. Valid rows are loaded in a transaction; an exception there triggers rollback and re-raise.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "rows", label: "Input rows", shape: "db" },
              { id: "parse", label: "try parse", shape: "diamond" },
              { id: "good", label: "Valid rows", tone: "result" },
              { id: "rejects", label: "Reject list", tone: "warning" },
              { id: "load", label: "Load in transaction", shape: "db" },
              { id: "rollback", label: "Rollback and re-raise", tone: "warning" },
            ],
            edges: [
              { from: "rows", to: "parse" },
              { from: "parse", to: "good", label: "ok" },
              { from: "parse", to: "rejects", label: "ValidationError" },
              { from: "good", to: "load" },
              { from: "load", to: "rollback", label: "exception" },
            ],
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: rejects, rollback, retry",
      kicker: "6",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "table",
          columns: ["raw row", "parse", "then"],
          rows: [
            ["(\"1\", \"ALFKI\", \"10.5\")", "ok", "in `good`"],
            ["(\"2\", \"ANATR\", \"oops\")", "**ValueError**", "in `rejects` with the message"],
            ["(\"3\", \"ANTON\", \"7\")", "ok", "in `good`"],
            ["extra INSERT id 1", "-", "**IntegrityError** → whole batch rolled back → 0 rows"],
          ],
          highlightRows: [1, 3],
          caption: "Row-level error: quarantined. Batch-level error: everything undone.",
        },
        {
          type: "example",
          example: {
            title: "Reject bad rows individually; roll back the batch on a DB error",
            lang: "python",
            code: "import sqlite3\n\nraw = [(\"1\", \"ALFKI\", \"10.5\"), (\"2\", \"ANATR\", \"oops\"), (\"3\", \"ANTON\", \"7\")]\n\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT, amount REAL)\")\n\ngood, rejects = [], []\nfor rec in raw:\n    try:\n        good.append((int(rec[0]), rec[1], float(rec[2])))\n    except ValueError as err:\n        rejects.append({\"row\": rec, \"error\": str(err)})\n\ntry:\n    with conn:                                   # commits, or rolls back on error\n        conn.executemany(\"INSERT INTO orders VALUES (?, ?, ?)\", good)\n        conn.execute(\"INSERT INTO orders VALUES (1, 'DUP', 0)\")   # primary key clash\nexcept sqlite3.IntegrityError as err:\n    print(\"batch rolled back:\", err)\n\nprint(\"rows loaded:\", conn.execute(\"SELECT COUNT(*) FROM orders\").fetchone()[0])  # 0\nprint(\"rejects:\", rejects)\nconn.close()",
            run: "cpython",
            output: { kind: "text", text: "batch rolled back: UNIQUE constraint failed: orders.id\nrows loaded: 0\nrejects: [{'row': ('2', 'ANATR', 'oops'), 'error': \"could not convert string to float: 'oops'\"}]" },
            walkthrough: [
              { lines: [9, 13], md: "Per-row `try`: a bad amount goes to `rejects` with its error text." },
              { lines: [15, 18], md: "One transaction; the duplicate primary key raises inside it." },
              { lines: [19, 20], md: "The context manager already rolled back; we report it." },
              { lines: [22, 23], md: "0 rows loaded: the two good rows were rolled back too." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "A simple retry for transient errors",
            lang: "python",
            code: "import time\n\nclass TransientError(Exception):\n    pass\n\ncalls = {\"n\": 0}\ndef flaky():\n    calls[\"n\"] += 1\n    if calls[\"n\"] < 3:\n        raise TransientError(\"timeout\")\n    return \"ok\"\n\ndef retry(fn, attempts=4, delay=0.01):\n    for attempt in range(1, attempts + 1):\n        try:\n            return fn()\n        except TransientError as err:\n            if attempt == attempts:\n                raise\n            print(f\"attempt {attempt} failed: {err}; retrying\")\n            time.sleep(delay * 2 ** attempt)      # exponential backoff\n\nprint(retry(flaky))",
            run: "cpython",
            output: { kind: "text", text: "attempt 1 failed: timeout; retrying\nattempt 2 failed: timeout; retrying\nok" },
            walkthrough: [
              { lines: [3, 4], md: "Only this type is retried." },
              { lines: [17, 19], md: "Out of attempts: bare `raise` lets the caller see the failure." },
              { lines: [21, 21], md: "Exponential backoff: `0.01 * 2 ** attempt` = 0.02 s, 0.04 s ..." },
            ],
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "7",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "python", code: "except:            # also KeyboardInterrupt, SystemExit" }, { type: "code", lang: "python", code: "except Exception: pass" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "python", code: "except (ValueError, KeyError) as err:" }, { type: "code", lang: "python", code: "log.exception(\"unexpected\"); raise" }] },
          verdict: "Catch specific types; never swallow errors silently.",
        },
        {
          type: "example",
          example: {
            title: "finally runs before return; KeyboardInterrupt is not an Exception",
            lang: "python",
            code: "def f():\n    try:\n        return 1\n    finally:\n        print(\"x\")\n\nprint(f())\n\nprint(issubclass(KeyboardInterrupt, Exception), issubclass(KeyboardInterrupt, BaseException))\nprint(issubclass(ZeroDivisionError, ArithmeticError))",
            run: "cpython",
            output: { kind: "text", text: "x\n1\nFalse True\nTrue" },
            walkthrough: [
              { lines: [1, 7], md: "Exercise 1: prints `x`, then the function returns `1`." },
              { lines: [9, 9], md: "`except Exception` does not catch Ctrl+C; a bare `except:` (= `BaseException`) does." },
              { lines: [10, 10], md: "`except` matches subclasses too." },
            ],
          },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Bare `except:` also catches `KeyboardInterrupt` and `SystemExit`.",
            "Swallowing errors **without logging** them.",
            "`raise err` instead of `raise`: fine in Python 3 but loses intent; prefer bare `raise` to re-raise.",
            "**Too much code in `try`**, so you catch errors you did not expect.",
            "Retrying **non-idempotent** operations, which duplicates inserts.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and best practices",
      kicker: "8",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "comparison",
          title: "Cost and policy",
          columns: [{ title: "Guideline" }],
          rows: [
            { label: "Cost", cells: ["`try` is cheap when nothing is raised; **raising** is relatively expensive. Hot loop where failure is common: **check first**."] },
            { label: "Hierarchy", cells: ["One base exception per project; subclass it."], verdict: "good" },
            { label: "Cleanup", cells: ["`with` (context managers) instead of manual `finally` for files, connections, locks."], verdict: "good" },
            { label: "Logging", cells: ["`logger.exception(...)` inside `except` records the traceback."], verdict: "good" },
            { label: "Policy", cells: ["**Fail fast** on configuration errors; **tolerate and quarantine** row-level data errors."], verdict: "good" },
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "9",
      covers: [
        "Exercises",
        "Interview questions",
        "What is the difference between else and finally?",
        "What does raise ... from do?",
        "How do you keep one bad row from failing the whole load?",
        "How do you make sure a database transaction is rolled back on error?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "`try: return 1` / `finally: print(\"x\")`?", md: "Prints `x`, then returns `1`: `finally` runs before the return completes." },
            { title: "Why is `except Exception: pass` dangerous in ETL?", md: "It hides every error: bad data loads silently or rows disappear. Catch specific types; log or re-raise." },
            { title: "What should a retry wrapper retry?", md: "Only transient errors: timeouts, connection resets, HTTP 429/503, deadlocks. Never validation or programming errors." },
            { title: "else vs finally?", md: "`else` only if `try` raised nothing; `finally` always." },
            { title: "What does `raise ... from` do?", md: "Sets `__cause__` on the new exception, so the traceback shows the original as the direct cause." },
            { title: "Keep one bad row from failing the load?", md: "Per-row `try/except`, failures to a reject table/file with the message, load the rest; alert if the reject rate passes a threshold." },
            { title: "Roll back a transaction on error?", md: "Connection as context manager, or `rollback()` in `except`, **then re-raise** so the caller knows the load failed." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Catch specific exceptions, never a bare `except:`.",
    "`else` on success, `finally` always.",
    "Bare `raise` re-raises; `raise X from err` chains.",
    "Custom exceptions subclass `Exception`.",
    "Row errors: quarantine. Batch errors: roll back and re-raise.",
    "Retry only transient errors, with backoff.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 4, reason: "Mermaid flowchart source; redrawn as the architecture diagram in section 5 with the same nodes and edges." }],
});
