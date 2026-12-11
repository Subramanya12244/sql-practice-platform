import { defineConceptNote } from "../../../lib/klib/types";

/** Visual entry note (C1). Long-form theory: Daily d027 (decorators and context managers), notes python-file-handling, python-exceptions. */
export default defineConceptNote({
  version: 1,
  id: "python-context-managers",
  subject: "python",
  category: "Resource management",
  title: "Context managers and the with statement at a glance",
  difficulty: "Intermediate",
  summary: "A context manager pairs setup with guaranteed cleanup: the with statement calls __enter__ before the block and __exit__ after it, even when the block raises, which is how files, locks, connections and transactions are released safely.",
  keywords: ["context manager", "with statement", "__enter__", "__exit__", "contextlib", "contextmanager", "suppress", "exitstack", "cleanup", "try finally", "resource management"],
  tags: ["context-managers", "resources", "exceptions"],
  estMinutes: 12,
  topics: ["python-context-managers"],
  prerequisites: ["note:python-exceptions", "note:python-file-handling", "klib:python-generators"],
  related: ["klib:python-decorators", "klib:python-oop-principles", "note:python-database-connectivity", "klib:sql-locks-concurrency"],
  status: "published",
  covers: {
    tags: ["context managers", "context manager protocol", "__enter__/__exit__", "__enter__", "__exit__", "try/finally", "commit/rollback"],
    learningTopics: ["python:advanced", "python:files"],
    notes: ["python-file-handling", "python-exceptions", "python-database-connectivity"],
  },

  learn: [
    "What `with` does step by step: `__enter__`, the block, `__exit__` with exception details.",
    "How to write a context manager as a class and with `@contextlib.contextmanager`.",
    "How `__exit__` decides whether an exception propagates or is suppressed.",
    "Ready-made tools: `contextlib.suppress` and `ExitStack` for a dynamic number of resources.",
  ],
  definition:
    "A **context manager** is an object with `__enter__()` and `__exit__(exc_type, exc, tb)` methods. `with cm as x:` calls `cm.__enter__()` and binds its return value to `x`, runs the block, then always calls `cm.__exit__(...)`, passing the exception's details if the block raised (or three `None`s if not). If `__exit__` returns a true value the exception is suppressed; otherwise it propagates.",
  why:
    "Resources must be released on every path: a file handle, a database transaction that must commit or roll back, a lock, a temporary directory. Hand-written `try/finally` blocks are easy to forget or get wrong when an exception is raised half-way. A context manager packages the setup/cleanup pair once, and every `with` gets it right.",
  analogy:
    "A hotel key card: you get it at check-in (enter), use the room (the block), and checkout always takes it back (exit), whether you leave on schedule or the fire alarm goes off (an exception).",
  howItWorks: [
    {
      heading: "What `with` expands to",
      blocks: [
        { type: "code", lang: "python", code: "mgr = Transaction(rows)\nt = mgr.__enter__()\ntry:\n    t.append(\"b\")          # the with-block\nexcept BaseException as e:\n    if not mgr.__exit__(type(e), e, e.__traceback__):\n        raise                # propagate unless __exit__ returned True\nelse:\n    mgr.__exit__(None, None, None)", caption: "Simplified expansion of `with Transaction(rows) as t:` (PEP 343)." },
      ],
    },
    {
      heading: "Two ways to write one",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "Class with __enter__/__exit__" }, { title: "@contextlib.contextmanager generator" }],
          rows: [
            { label: "Setup", cells: ["`__enter__`", "Code before `yield`"] },
            { label: "Value bound by `as`", cells: ["Return value of `__enter__`", "The yielded value"] },
            { label: "Cleanup", cells: ["`__exit__`", "Code after `yield`, inside `try/finally`"] },
            { label: "See / handle the exception", cells: ["`exc_type, exc, tb` arguments; return True to suppress", "It is re-raised at the `yield`; catch it with `try/except`"] },
            { label: "Best for", cells: ["Reusable objects with state (connections, transactions)", "Short setup/teardown pairs"] },
          ],
        },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "Control flow of a with statement",
        desc: "with calls __enter__, binds the result, runs the block; on normal completion __exit__ receives None values, on an exception __exit__ receives its details and returns True to suppress or False to re-raise.",
        provenance: "conceptual",
        direction: "down",
        nodes: [
          { id: "with", label: "with mgr as x:", shape: "pill" },
          { id: "enter", label: "x = mgr.__enter__()", tone: "definition" },
          { id: "block", label: "run the block" },
          { id: "raised", label: "exception raised?", shape: "diamond" },
          { id: "exitok", label: "__exit__(None, None, None)", sub: "e.g. commit, close", tone: "result" },
          { id: "exiterr", label: "__exit__(type, exc, tb)", sub: "e.g. rollback, close", tone: "warning" },
          { id: "supp", label: "returned True?", shape: "diamond" },
          { id: "prop", label: "exception propagates", tone: "warning" },
          { id: "cont", label: "continue after with", tone: "result" },
        ],
        edges: [
          { from: "with", to: "enter" },
          { from: "enter", to: "block" },
          { from: "block", to: "raised" },
          { from: "raised", to: "exitok", label: "no" },
          { from: "raised", to: "exiterr", label: "yes" },
          { from: "exitok", to: "cont" },
          { from: "exiterr", to: "supp" },
          { from: "supp", to: "cont", label: "yes: suppressed" },
          { from: "supp", to: "prop", label: "no" },
        ],
        steps: [
          { label: "1. __enter__ runs; its return value is bound by `as`", show: ["with", "enter"] },
          { label: "2. The block runs", show: ["block", "raised"] },
          { label: "3. Normal exit: __exit__ gets three Nones", show: ["exitok", "cont"] },
          { label: "4. Exception: __exit__ gets its details and decides whether it propagates", show: ["exiterr", "supp", "prop"] },
        ],
      },
    },
  ],
  syntax: {
    lang: "python",
    template: "with {expr} as {target}:\n    {block}\n\n@contextmanager\ndef {name}():\n    {setup}\n    try:\n        yield {value}\n    finally:\n        {cleanup}",
    parts: [
      { key: "expr", label: "context manager", md: "Any object with `__enter__`/`__exit__`: `open(path)`, a lock, a connection, your class." },
      { key: "target", label: "as target", md: "Receives `__enter__()`'s return value (or the yielded value).", optional: true, tone: "definition" },
      { key: "block", label: "block", md: "Runs between enter and exit." },
      { key: "name", label: "generator function", md: "Decorated with `@contextlib.contextmanager`; must yield exactly once." },
      { key: "setup", label: "setup", md: "Acquire the resource." },
      { key: "value", label: "yielded value", md: "What `as` binds.", optional: true },
      { key: "cleanup", label: "cleanup", md: "In `finally`, so it runs even if the block raised.", tone: "result" },
    ],
  },
  examples: [
    {
      title: "A class-based transaction: commit or roll back",
      lang: "python",
      code: `class Transaction:
    def __init__(self, table: list):
        self.table = table

    def __enter__(self):
        self.snapshot = list(self.table)
        print("enter: snapshot taken")
        return self.table

    def __exit__(self, exc_type, exc, tb):
        if exc_type is None:
            print("exit: commit")
        else:
            self.table[:] = self.snapshot
            print(f"exit: rollback after {exc_type.__name__}: {exc}")
        return False


rows = ["a"]
with Transaction(rows) as t:
    t.append("b")
print(rows)

try:
    with Transaction(rows) as t:
        t.append("c")
        raise ValueError("bad row")
except ValueError:
    print("caller still sees the ValueError")
print(rows)`,
      run: "cpython",
      output: { kind: "text", text: `enter: snapshot taken
exit: commit
['a', 'b']
enter: snapshot taken
exit: rollback after ValueError: bad row
caller still sees the ValueError
['a', 'b']` },
      walkthrough: [
        { lines: [5, 8], md: "`__enter__` saves a snapshot and returns the table, which `as t` binds." },
        { lines: [10, 16], md: "`__exit__` receives the exception details. No exception: commit. Exception: restore the snapshot. Returning `False` lets the exception continue to the caller." },
        { lines: [19, 22], md: "The block finishes normally, so the change is kept." },
        { lines: [24, 30], md: "The block raises after appending `'c'`; `__exit__` rolls it back, the `ValueError` still reaches the outer `except`, and the table is unchanged." },
      ],
    },
    {
      title: "@contextmanager and contextlib.suppress",
      lang: "python",
      code: `from contextlib import contextmanager, suppress


@contextmanager
def step(name: str):
    print(f"[{name}] start")
    try:
        yield name.upper()
    except KeyError as exc:
        print(f"[{name}] handled missing key {exc}")
    finally:
        print(f"[{name}] cleanup")


with step("extract") as label:
    print("working in", label)

with step("transform"):
    {}["price"]
print("continues after transform")

with suppress(FileNotFoundError):
    open("missing.csv")
print("missing file ignored")`,
      run: "cpython",
      output: { kind: "text", text: `[extract] start
working in EXTRACT
[extract] cleanup
[transform] start
[transform] handled missing key 'price'
[transform] cleanup
continues after transform
missing file ignored` },
      walkthrough: [
        { lines: [4, 12], md: "Code before `yield` is the setup, the yielded value is what `as` binds, and the `finally` clause is the cleanup." },
        { lines: [9, 10], md: "An exception in the with-block is re-raised at the `yield`. Catching it here suppresses it (the generator then finishes normally)." },
        { lines: [15, 16], md: "Normal run: start, block, cleanup." },
        { lines: [18, 20], md: "The block raises `KeyError`; the generator handles it and cleans up, so execution continues after the `with`." },
        { lines: [22, 24], md: "`suppress` is a ready-made context manager that swallows only the listed exception types." },
      ],
    },
    {
      title: "ExitStack: many resources, closed in reverse order",
      lang: "python",
      code: `from contextlib import ExitStack, contextmanager


@contextmanager
def resource(name):
    print("open ", name)
    try:
        yield name
    finally:
        print("close", name)


with ExitStack() as stack:
    handles = [stack.enter_context(resource(n)) for n in ("a.csv", "b.csv", "c.csv")]
    print("using", handles)`,
      run: "cpython",
      output: { kind: "text", text: `open  a.csv
open  b.csv
open  c.csv
using ['a.csv', 'b.csv', 'c.csv']
close c.csv
close b.csv
close a.csv` },
      walkthrough: [
        { lines: [4, 10], md: "A stand-in for opening a file; `try/finally` guarantees the close message even if the block raised." },
        { lines: [13, 14], md: "`ExitStack` lets you enter a number of context managers known only at run time." },
        { lines: [15, 15], md: "When the stack exits, it closes everything in reverse (last in, first out), exactly like nested `with` statements would." },
      ],
    },
  ],
  mistakes: [
    {
      title: "No try/finally around yield",
      wrong: { lang: "python", code: "@contextmanager\ndef opened(path):\n    f = open(path)\n    yield f\n    f.close()  # skipped if the block raises" },
      right: { lang: "python", code: "@contextmanager\ndef opened(path):\n    f = open(path)\n    try:\n        yield f\n    finally:\n        f.close()" },
      why: "If the with-block raises, the exception is re-raised at `yield` and the code after it never runs. Put cleanup in `finally`.",
    },
    {
      title: "Returning True from __exit__ by accident",
      wrong: { lang: "python", code: "def __exit__(self, exc_type, exc, tb):\n    self.conn.close()\n    return True" },
      right: { lang: "python", code: "def __exit__(self, exc_type, exc, tb):\n    self.conn.close()\n    return False  # or no return statement" },
      why: "A true return value suppresses every exception from the block, so failures disappear silently. Suppress only specific, expected exceptions.",
    },
    {
      title: "Using the resource after the with block",
      wrong: { lang: "python", code: "with open(\"data.csv\") as f:\n    header = f.readline()\nrows = f.readlines()  # ValueError: I/O operation on closed file" },
      right: { lang: "python", code: "with open(\"data.csv\") as f:\n    header = f.readline()\n    rows = f.readlines()" },
      why: "`__exit__` has already closed the file; the name `f` still exists but the resource is released.",
    },
  ],
  whenToUse: [
    "Anything that must be released: files, sockets, database connections and transactions, locks, temporary directories.",
    "Temporary changes that must be undone: changing directory, patching settings, redirecting output.",
    "Grouping a dynamic number of resources with `ExitStack`.",
  ],
  whenNotToUse: [
    "Plain computations with nothing to clean up: a function is enough.",
    "As a way to hide error handling: do not suppress broad exception types.",
  ],
  interview: [
    { q: "What does the with statement guarantee?", a: "That `__exit__` is called after the block, whether the block finishes normally, returns, breaks or raises. That is where cleanup (close, release, commit/rollback) goes.", level: "Beginner" },
    { q: "What arguments does __exit__ receive, and what does its return value mean?", a: "The exception type, value and traceback, or three Nones if the block completed normally. Returning a true value suppresses the exception; returning False/None lets it propagate.", level: "Intermediate" },
    { q: "How does @contextmanager work?", a: "It turns a generator that yields once into a context manager: code before `yield` runs on enter, the yielded value is bound by `as`, and code after `yield` runs on exit. An exception in the block is thrown into the generator at the `yield`, so `try/finally` (or `except`) around it handles cleanup.", level: "Intermediate" },
    { q: "When would you use ExitStack?", a: "When the number of context managers is only known at run time (open N files), or to register cleanup callbacks conditionally; it exits them in reverse order.", level: "Advanced" },
  ],
  deeperReading: [
    { entryId: "day:d027", label: "Daily lesson: decorators and context managers (full theory)", href: "/daily/day/27" },
    { entryId: "note:python-file-handling", label: "Theory note: file handling", href: "/notes/python-file-handling" },
    { entryId: "note:python-exceptions", label: "Theory note: exceptions (try/finally)", href: "/notes/python-exceptions" },
    { entryId: "note:python-database-connectivity", label: "Theory note: database connectivity (connections and transactions)", href: "/notes/python-database-connectivity" },
  ],
  practice: [
    { kind: "python-exercise", ref: "suppress-context-manager", href: "/practice/python/suppress-context-manager", label: "Suppress context manager" },
    { kind: "python-exercise", ref: "staging-transaction-context", href: "/practice/python/staging-transaction-context", label: "Staging transaction context" },
    { kind: "python-exercise", ref: "transactional-table-savepoints", href: "/practice/python/transactional-table-savepoints", label: "Transactional table with savepoints" },
    { kind: "python-exercise", ref: "atomic-file-replace", href: "/practice/python/atomic-file-replace", label: "Atomic file replace" },
    { kind: "daily", ref: "d027", href: "/daily/day/27", label: "Daily day 27: decorators and context managers" },
  ],
  revision: [
    "`with m as x`: x = m.__enter__(); block; m.__exit__(type, exc, tb) always runs.",
    "`__exit__` returns True → exception suppressed; otherwise it propagates.",
    "@contextmanager: setup · `try: yield value` · `finally: cleanup`.",
    "`suppress(Exc)` swallows only the listed types; `ExitStack` for N resources, closed in reverse.",
    "The resource is released after the block, even though the name remains.",
  ],
  keyTerms: [
    { term: "Context manager protocol", md: "The `__enter__` / `__exit__` pair used by `with`." },
    { term: "Suppress", md: "When `__exit__` returns true, the block's exception is not re-raised." },
  ],
  references: ["PEP 343 (The with Statement)", "Python 3.12 docs: contextlib", "Python 3.12 docs: Data model, With Statement Context Managers"],
});
