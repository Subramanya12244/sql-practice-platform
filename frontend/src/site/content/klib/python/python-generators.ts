import { defineConceptNote } from "../../../lib/klib/types";

/** Visual entry note (C1). Long-form theory: Daily d026 (iterators and generators). */
export default defineConceptNote({
  version: 1,
  id: "python-generators",
  subject: "python",
  category: "Iterators and generators",
  title: "Generators and lazy pipelines at a glance",
  difficulty: "Intermediate",
  summary: "A generator function uses yield to produce values one at a time, pausing between them, so data can be processed lazily in constant memory and pipelines pull only as many items as the consumer asks for.",
  keywords: ["generator", "yield", "yield from", "iterator protocol", "next", "stopiteration", "lazy evaluation", "generator expression", "pipeline", "streaming"],
  tags: ["generators", "iterators", "lazy-evaluation"],
  estMinutes: 12,
  topics: ["python-iterators-and-generators"],
  prerequisites: ["note:python-loops", "note:python-functions", "note:python-comprehensions"],
  related: ["klib:python-decorators", "klib:python-context-managers", "klib:python-async", "note:python-file-handling"],
  status: "published",
  covers: {
    tags: ["generators", "yield", "lazy iteration", "laziness", "generator composition", "iterator protocol", "lazy file reading"],
    learningTopics: ["python:advanced"],
    notes: ["python-comprehensions", "python-loops"],
  },

  learn: [
    "What `yield` does: pause the function, hand out a value, resume on the next request.",
    "How generators implement the iterator protocol (`iter()`, `next()`, `StopIteration`) that `for` loops use.",
    "How chaining generators builds a lazy pipeline that reads only what the consumer needs.",
    "The one-pass nature of generators, and generator expressions vs list comprehensions.",
  ],
  definition:
    "A **generator function** is a function that contains `yield`. Calling it does not run the body; it returns a **generator**, an iterator. Each `next()` runs the body until the next `yield`, returns that value and freezes the function's state (local variables, position); when the body ends, `StopIteration` is raised, which is how a `for` loop knows to stop.",
  why:
    "Data jobs read files, query results and API pages that may not fit in memory. A generator produces one record at a time, so memory use stays flat no matter how big the input is, work starts immediately, and stages (read → parse → filter) can be composed like Unix pipes, each pulling from the previous one only when needed.",
  analogy:
    "A ticket dispenser at a deli counter: it does not print all tickets in the morning; it hands out the next one only when someone pulls, and remembers where it is.",
  howItWorks: [
    {
      heading: "Pause and resume",
      blocks: [
        { type: "steps", items: [
          { title: "`gen = countdown(2)`", md: "Creates a generator object. No body code runs yet." },
          { title: "`next(gen)`", md: "Runs until the first `yield`, returns its value, and pauses there." },
          { title: "`next(gen)` again", md: "Resumes right after the `yield` with all locals intact." },
          { title: "Body ends", md: "`StopIteration` is raised. A `for` loop catches it and ends quietly." },
        ] },
      ],
    },
    {
      heading: "List vs generator",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "List / list comprehension" }, { title: "Generator / generator expression" }],
          rows: [
            { label: "Syntax", cells: ["`[f(x) for x in xs]`", "`(f(x) for x in xs)` or a `def` with `yield`"] },
            { label: "When values are computed", cells: ["All at once, up front", "One at a time, on request"] },
            { label: "Memory", cells: ["Holds every item", "Holds only its current state"], verdict: "good" },
            { label: "Reuse", cells: ["Iterate as often as you like, index, `len()`", "One pass only; no indexing or `len()`"], verdict: "bad" },
          ],
        },
      ],
    },
  ],
  visual: [
    {
      type: "trace",
      code: `def countdown(n):
    while n > 0:
        yield n
        n -= 1

gen = countdown(2)
a = next(gen)
b = next(gen)`,
      steps: [
        { line: 6, vars: { gen: "<generator, not started>" }, note: "Calling the function only creates the generator." },
        { line: 3, vars: { n: "2" }, note: "First `next`: runs to `yield n` and pauses." },
        { line: 7, vars: { a: "2", gen: "<paused at yield>" } },
        { line: 4, vars: { n: "1" }, note: "Second `next`: resumes after the yield, decrements n." },
        { line: 3, vars: { n: "1" }, note: "Loops back and pauses at yield again." },
        { line: 8, vars: { a: "2", b: "1" }, note: "A third `next` would finish the loop and raise StopIteration." },
      ],
      caption: "Execution trace of a generator pausing and resuming (conceptual stepping; example 1 below prints the same sequence from a real run).",
    },
  ],
  interactive: [{ widget: "py-generator", caption: "Pull values one by one and watch where the generator pauses and what its local variables hold." }],
  syntax: {
    lang: "python",
    template: "def {name}({params}):\n    for {item} in {source}:\n        yield {value}\n\nfor {x} in {name}(...):\n    ...",
    parts: [
      { key: "name", label: "generator function", md: "Any function containing `yield`." },
      { key: "source", label: "source", md: "Anything iterable: a file, a list, another generator.", tone: "definition" },
      { key: "value", label: "yield value", md: "Handed to the consumer; the function pauses here.", tone: "result" },
      { key: "item", label: "loop variable", md: "Current input item." },
      { key: "params", label: "parameters", md: "Ordinary parameters.", optional: true },
      { key: "x", label: "consumer", md: "A `for` loop (or `next`, `list`, `sum`) pulls values." },
    ],
  },
  examples: [
    {
      title: "Watching a generator pause and resume",
      lang: "python",
      code: `def countdown(n):
    print("  generator starts")
    while n > 0:
        print(f"  about to yield {n}")
        yield n
        n -= 1
    print("  generator finished")


gen = countdown(2)
print("created:", type(gen).__name__)
print("next ->", next(gen))
print("next ->", next(gen))
try:
    next(gen)
except StopIteration:
    print("StopIteration")`,
      run: "cpython",
      output: { kind: "text", text: `created: generator
  generator starts
  about to yield 2
next -> 2
  about to yield 1
next -> 1
  generator finished
StopIteration` },
      walkthrough: [
        { lines: [10, 11], md: "Calling `countdown(2)` prints nothing: the body has not started." },
        { lines: [12, 12], md: "The first `next` runs from the top to the first `yield` and returns 2." },
        { lines: [13, 13], md: "The second `next` resumes after the yield (n becomes 1) and pauses at the next yield." },
        { lines: [14, 17], md: "The third `next` lets the loop end, prints `generator finished`, and raises `StopIteration`." },
      ],
    },
    {
      title: "A lazy three-stage pipeline",
      lang: "python",
      code: `def read_lines(lines):
    for line in lines:
        print(f"read   {line!r}")
        yield line


def parse(lines):
    for line in lines:
        sku, qty = line.split(",")
        yield sku, int(qty)


def large_only(records, minimum):
    for sku, qty in records:
        if qty >= minimum:
            yield sku, qty


raw = ["A,5", "B,1", "C,9", "D,7", "E,8"]
pipeline = large_only(parse(read_lines(raw)), minimum=5)
print("nothing read yet")
for i, record in enumerate(pipeline):
    print("result", record)
    if i == 1:
        break`,
      run: "cpython",
      output: { kind: "text", text: `nothing read yet
read   'A,5'
result ('A', 5)
read   'B,1'
read   'C,9'
result ('C', 9)` },
      walkthrough: [
        { lines: [1, 16], md: "Three stages, each a generator consuming the previous one. In a real job `read_lines` would iterate over an open file." },
        { lines: [20, 21], md: "Building the pipeline only creates generator objects; nothing has been read." },
        { lines: [22, 23], md: "Each loop iteration pulls one record through all stages: A is read, parsed, kept. B is read and filtered out, so C is read next." },
        { lines: [24, 25], md: "After two results the consumer stops. D and E are **never read**: a generator pipeline does only the work the consumer asks for." },
      ],
    },
    {
      title: "One pass only, generator expressions and yield from",
      lang: "python",
      code: `import sys

squares_list = [n * n for n in range(10_000)]
squares_gen = (n * n for n in range(10_000))
print(sum(squares_list) == sum(squares_gen))
print(sys.getsizeof(squares_gen) < sys.getsizeof(squares_list))
print(sum(squares_gen))


def chunks(items, size):
    for start in range(0, len(items), size):
        yield items[start:start + size]


def flatten(groups):
    for group in groups:
        yield from group


print(list(chunks([1, 2, 3, 4, 5], 2)))
print(list(flatten(chunks([1, 2, 3, 4, 5], 2))))`,
      run: "cpython",
      output: { kind: "text", text: `True
True
0
[[1, 2], [3, 4], [5]]
[1, 2, 3, 4, 5]` },
      walkthrough: [
        { lines: [3, 5], md: "Parentheses instead of brackets make a generator expression; the sums are equal." },
        { lines: [6, 6], md: "The generator object is smaller than the 10,000-element list because it stores only its state, not the values." },
        { lines: [7, 7], md: "The generator was consumed by the first `sum`, so summing it again gives 0: generators are one-pass." },
        { lines: [10, 12], md: "`chunks` yields fixed-size batches, a common pattern for bulk loads." },
        { lines: [15, 17], md: "`yield from group` re-yields every item of an inner iterable, flattening the batches." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Iterating a generator twice",
      wrong: { lang: "python", code: "rows = (parse(l) for l in lines)\ntotal = sum(r.qty for r in rows)\ncount = sum(1 for _ in rows)  # 0" },
      right: { lang: "python", code: "rows = [parse(l) for l in lines]  # materialize if you need two passes\ntotal = sum(r.qty for r in rows)\ncount = len(rows)" },
      why: "A generator is exhausted after one pass. Materialize to a list when you need several passes (and the data fits), or compute everything in one loop.",
    },
    {
      title: "Expecting a generator function to run when called",
      wrong: { lang: "python", code: "def save_all(rows):\n    for r in rows:\n        db.insert(r)\n        yield r\n\nsave_all(rows)  # nothing is inserted" },
      right: { lang: "python", code: "for _ in save_all(rows):\n    pass  # or write save_all as a normal function without yield" },
      why: "The body only runs when something iterates the generator. A function whose job is a side effect should usually not contain `yield`.",
    },
    {
      title: "Using len() or indexing on a generator",
      wrong: { lang: "python", code: "gen = (x for x in data)\nprint(len(gen), gen[0])" },
      right: { lang: "python", code: "first = next(gen, None)\n# or itertools.islice(gen, 5) for the first five" },
      why: "Generators do not know their length and cannot be indexed (`TypeError`); use `next()` with a default or `itertools.islice`.",
    },
  ],
  whenToUse: [
    "Streaming large inputs (files, query cursors, API pages) record by record.",
    "Composable processing stages (read → parse → validate → batch).",
    "Infinite or open-ended sequences (IDs, polling) consumed with `islice` or a break.",
    "Passing a generator expression straight to `sum`, `any`, `max`, `\"\".join`.",
  ],
  whenNotToUse: [
    "When you need random access, `len()` or several passes over small data: use a list.",
    "Side-effect-only functions: a normal function is clearer.",
  ],
  interview: [
    { q: "What is the difference between return and yield?", a: "`return` ends the function and gives back one value. `yield` turns the function into a generator: each value is produced on request and the function pauses with its state saved, resuming at the next `next()`.", level: "Beginner" },
    { q: "What is the iterator protocol?", a: "An iterable has `__iter__` returning an iterator; an iterator has `__next__` returning the next item or raising StopIteration (and `__iter__` returning itself). `for` loops call `iter()` once and `next()` until StopIteration. Generators implement this automatically.", level: "Intermediate" },
    { q: "Generator expression vs list comprehension?", a: "Same syntax with () vs []. The comprehension builds the full list immediately; the generator expression yields items lazily, using constant memory, but can be consumed only once.", level: "Beginner" },
    { q: "What does yield from do?", a: "It delegates to another iterable or generator, yielding each of its values (and, for generators, forwarding `send()`/`throw()` and returning the subgenerator's return value).", level: "Advanced" },
  ],
  deeperReading: [
    { entryId: "day:d026", label: "Daily lesson: iterators and generators (full theory, itertools)", href: "/daily/day/26" },
    { entryId: "note:python-comprehensions", label: "Theory note: comprehensions and generator expressions", href: "/notes/python-comprehensions" },
    { entryId: "note:python-file-handling", label: "Theory note: file handling (iterating lines lazily)", href: "/notes/python-file-handling" },
  ],
  practice: [
    { kind: "python-exercise", ref: "non-blank-record-generator", href: "/practice/python/non-blank-record-generator", label: "Non-blank record generator" },
    { kind: "python-exercise", ref: "chunk-generator", href: "/practice/python/chunk-generator", label: "Chunk generator" },
    { kind: "python-exercise", ref: "filtered-log-reader-generator", href: "/practice/python/filtered-log-reader-generator", label: "Filtered log reader generator" },
    { kind: "python-exercise", ref: "lazy-pipeline", href: "/practice/python/lazy-pipeline", label: "Lazy pipeline" },
    { kind: "python-exercise", ref: "peekable-iterator", href: "/practice/python/peekable-iterator", label: "Peekable iterator (iterator protocol)" },
    { kind: "daily", ref: "d026", href: "/daily/day/26", label: "Daily day 26: iterators and generators" },
  ],
  revision: [
    "`yield` in a def → calling it returns a generator; body runs on `next()`.",
    "Pauses at each yield with locals saved; ends with StopIteration.",
    "Lazy: constant memory, work only on demand.",
    "One pass only; no `len()` or indexing.",
    "`(x for x in xs)` generator expression; `yield from` delegates.",
  ],
  keyTerms: [
    { term: "Iterator", md: "An object with `__next__`; produces items until StopIteration." },
    { term: "Lazy evaluation", md: "Computing a value only when it is requested." },
    { term: "Exhausted", md: "A generator that has raised StopIteration; it yields nothing more." },
  ],
  references: ["PEP 255 (Simple Generators)", "PEP 289 (Generator Expressions)", "PEP 380 (yield from)", "Python 3.12 docs: Iterator types, itertools"],
});
