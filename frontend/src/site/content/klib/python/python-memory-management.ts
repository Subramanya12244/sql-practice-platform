import { defineConceptNote } from "../../../lib/klib/types";

/** Gap note (C1): A audit §6 Python rank 4. No existing teaching of references, copying, refcounting or GC. */
export default defineConceptNote({
  version: 1,
  id: "python-memory-management",
  subject: "python",
  category: "Python internals",
  title: "Names, objects and memory: mutability, copying, reference counting and GC",
  difficulty: "Intermediate",
  summary: "Python variables are names bound to objects; assignment shares an object rather than copying it, mutability decides whether a change is visible through every name, and CPython frees objects by reference counting plus a cycle-detecting garbage collector.",
  keywords: ["references", "names", "objects", "mutable", "immutable", "is vs ==", "aliasing", "copy", "deepcopy", "shallow copy", "reference counting", "garbage collection", "gc", "mutable default argument"],
  tags: ["memory", "references", "mutability", "copying"],
  estMinutes: 18,
  topics: ["python-memory-management", "python-variables-and-data-types"],
  prerequisites: ["note:python-variables-data-types", "note:python-collections", "note:python-functions"],
  related: ["klib:python-debugging", "klib:python-generators", "klib:python-context-managers", "note:python-comprehensions"],
  status: "published",
  covers: {
    tags: ["dict copies", "recursion"],
    learningTopics: ["python:fundamentals", "python:dsa"],
    notes: ["python-variables-data-types", "python-collections"],
  },

  learn: [
    "The names-and-objects model: what assignment, function calls and `is` really do.",
    "Why changing a list through one name is visible through another, and why ints and strings behave differently.",
    "The difference between aliasing, a shallow copy and a deep copy.",
    "How CPython frees memory: reference counting, and the garbage collector for reference cycles.",
  ],
  definition:
    "In Python every value is an **object** with an identity, a type and a value; a variable is a **name** bound to an object. Assignment (`b = a`) and argument passing bind another name to the **same** object; nothing is copied. **Mutable** objects (list, dict, set, most class instances) can change in place; **immutable** ones (int, float, str, tuple, frozenset) cannot, so an operation that \"changes\" them creates a new object. CPython frees an object when its **reference count** reaches zero, and a **cyclic garbage collector** (`gc`) reclaims groups of objects that only refer to each other.",
  why:
    "Many confusing Python bugs are memory-model bugs: a config dict modified by one pipeline step changes in another, a function's default list keeps growing between calls, a \"copy\" of nested data is not independent, or a cache keeps objects alive. Knowing when objects are shared, copied or freed tells you exactly where to copy and where sharing is safe and cheaper.",
  analogy:
    "Names are luggage tags, objects are suitcases. `b = a` ties a second tag to the same suitcase; packing a shirt into it (mutation) is visible whichever tag you follow. When the last tag is removed, the suitcase goes to lost property (freed).",
  howItWorks: [
    {
      heading: "Identity vs equality",
      blocks: [
        { type: "bullets", items: [
          "`a == b` compares values (calls `__eq__`).",
          "`a is b` compares identity: are both names bound to the same object?",
          "Use `is` only for singletons (`x is None`, `x is True` rarely) and for checking aliasing. Small ints and some strings may be cached by CPython, so `is` on values gives implementation-dependent answers.",
        ] },
      ],
    },
    {
      heading: "Aliasing, shallow copy, deep copy",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "New outer object?" }, { title: "Nested objects" }, { title: "Ways to make it" }],
          rows: [
            { label: "Alias", cells: ["No", "Shared", "`b = a`, passing `a` to a function"] },
            { label: "Shallow copy", cells: ["Yes", "Still shared", "`copy.copy(a)`, `list(a)`, `a[:]`, `dict(a)`, `a.copy()`"] },
            { label: "Deep copy", cells: ["Yes", "Recursively copied", "`copy.deepcopy(a)`"], verdict: "good" },
          ],
          note: "Deep copies cost time and memory proportional to the whole structure; copy only what you will mutate.",
        },
      ],
    },
    {
      heading: "How CPython frees objects",
      blocks: [
        { type: "steps", items: [
          { title: "Reference counting", md: "Each object counts the references to it (names, container slots, attributes). When the count drops to zero (for example after `del` of the last name, or a function returning), the object is freed immediately." },
          { title: "Cycles", md: "Objects that refer to each other (`x.other = y; y.other = x`) keep each other's count above zero after the last outside name is gone." },
          { title: "Cyclic GC", md: "The `gc` module periodically finds unreachable groups and frees them. `gc.collect()` runs it now; `gc.disable()` turns automatic collection off (reference counting still works)." },
        ] },
        { type: "callout", tone: "definition", title: "Other implementations differ", md: "Reference counting and immediate freeing are CPython behaviour. PyPy uses a different collector, so code should not rely on *when* an object is freed; use `with` to release files and connections deterministically." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "conceptmap",
        title: "Alias, shallow copy and deep copy of a nested config",
        desc: "Names config and alias point to the same dict; shallow is a new dict whose steps list is shared with config; deep is a new dict with its own steps list.",
        provenance: "conceptual",
        nodes: [
          { id: "n_config", label: "config", shape: "pill" },
          { id: "n_alias", label: "alias", shape: "pill" },
          { id: "n_shallow", label: "shallow", shape: "pill" },
          { id: "n_deep", label: "deep", shape: "pill" },
          { id: "d1", label: "dict #1", sub: "name, steps, retry", tone: "definition" },
          { id: "d2", label: "dict #2 (copy)", sub: "name, steps, retry", tone: "definition" },
          { id: "d3", label: "dict #3 (deepcopy)", sub: "name, steps, retry", tone: "result" },
          { id: "l1", label: "steps list", sub: "['extract', 'load']", tone: "warning" },
          { id: "l3", label: "steps list copy", sub: "['extract', 'load']", tone: "result" },
        ],
        edges: [
          { from: "n_config", to: "d1" },
          { from: "n_alias", to: "d1" },
          { from: "n_shallow", to: "d2" },
          { from: "n_deep", to: "d3" },
          { from: "d1", to: "l1", label: "steps" },
          { from: "d2", to: "l1", label: "steps (shared!)", tone: "warning" },
          { from: "d3", to: "l3", label: "steps" },
        ],
        steps: [
          { label: "1. alias = config: two names, one dict", show: ["n_config", "n_alias", "d1", "l1"] },
          { label: "2. copy.copy: a new dict, but it points at the same inner list", show: ["n_shallow", "d2"] },
          { label: "3. copy.deepcopy: new dict and new inner list, fully independent", show: ["n_deep", "d3", "l3"] },
        ],
      },
    },
  ],
  interactive: [{ widget: "py-references", caption: "Step through assignments, aliasing and mutation and watch which names point at the same object." }],
  examples: [
    {
      title: "Aliasing, mutability and the mutable default argument",
      lang: "python",
      code: `a = [1, 2, 3]
b = a
b.append(4)
print(a, a is b)

c = list(a)
print(c == a, c is a)

x = 10
y = x
y += 1
print(x, y)


def add_item(item, basket=[]):
    basket.append(item)
    return basket


print(add_item("pen"))
print(add_item("ink"))


def add_item_fixed(item, basket=None):
    if basket is None:
        basket = []
    basket.append(item)
    return basket


print(add_item_fixed("pen"), add_item_fixed("ink"))`,
      run: "cpython",
      output: { kind: "text", text: `[1, 2, 3, 4] True
True False
10 11
['pen']
['pen', 'ink']
['pen'] ['ink']` },
      walkthrough: [
        { lines: [1, 4], md: "`b = a` binds a second name to the same list, so appending through `b` is visible through `a`; `a is b` is True." },
        { lines: [6, 7], md: "`list(a)` builds a new list with equal contents: equal (`==`) but not identical (`is`)." },
        { lines: [9, 12], md: "Ints are immutable: `y += 1` creates a new int and rebinds `y`; `x` still names 10." },
        { lines: [15, 21], md: "A default value is evaluated **once**, when `def` runs. Every call without `basket` shares that one list, so the second call sees `'pen'` from the first." },
        { lines: [24, 31], md: "The fix: default to `None` and create a fresh list inside the call." },
      ],
    },
    {
      title: "Alias vs shallow copy vs deep copy of nested data",
      lang: "python",
      code: `import copy

config = {"name": "etl", "steps": ["extract", "load"], "retry": {"max": 3}}

alias = config
shallow = copy.copy(config)
deep = copy.deepcopy(config)

config["name"] = "etl-v2"
config["steps"].append("validate")
config["retry"]["max"] = 5

print("alias:  ", alias)
print("shallow:", shallow)
print("deep:   ", deep)
print(shallow["steps"] is config["steps"], deep["steps"] is config["steps"])`,
      run: "cpython",
      output: { kind: "text", text: `alias:   {'name': 'etl-v2', 'steps': ['extract', 'load', 'validate'], 'retry': {'max': 5}}
shallow: {'name': 'etl', 'steps': ['extract', 'load', 'validate'], 'retry': {'max': 5}}
deep:    {'name': 'etl', 'steps': ['extract', 'load'], 'retry': {'max': 3}}
True False` },
      walkthrough: [
        { lines: [5, 7], md: "Three ways to get a \"second\" config." },
        { lines: [9, 9], md: "Rebinding a top-level key changes only dict #1: the shallow copy keeps `'etl'` because it has its own top-level slots." },
        { lines: [10, 11], md: "Mutating the **inner** list and dict changes objects the shallow copy shares, so it sees `'validate'` and `max = 5`." },
        { lines: [13, 15], md: "The alias shows every change; the deep copy shows none." },
        { lines: [16, 16], md: "Identity confirms it: the shallow copy shares the inner list, the deep copy does not." },
      ],
    },
    {
      title: "Reference counting frees at once; cycles wait for the GC",
      lang: "python",
      code: `import gc
import weakref

gc.disable()


class Node:
    def __init__(self, name):
        self.name = name
        self.other = None


a = Node("a")
weakref.finalize(a, print, "freed a")
b = a
del a
print("after del a (b still refers to it)")
b = None
print("after b = None")

x, y = Node("x"), Node("y")
x.other, y.other = y, x
weakref.finalize(x, print, "freed x")
del x, y
print("after del x, y (cycle keeps them alive)")
found = gc.collect()
print("gc.collect() found unreachable objects:", found > 0)`,
      run: "cpython",
      output: { kind: "text", text: `after del a (b still refers to it)
freed a
after b = None
after del x, y (cycle keeps them alive)
freed x
gc.collect() found unreachable objects: True` },
      walkthrough: [
        { lines: [4, 4], md: "Automatic cyclic collection is switched off so the example shows exactly when each mechanism acts. Reference counting still works." },
        { lines: [13, 14], md: "`weakref.finalize` registers a callback that runs when the object is freed, without itself keeping the object alive." },
        { lines: [15, 17], md: "`del a` removes one name only; `b` still refers to the object, so nothing is freed." },
        { lines: [18, 19], md: "Dropping the last reference brings the count to zero: `freed a` prints immediately, before the next line." },
        { lines: [21, 25], md: "`x` and `y` refer to each other. After deleting both names their counts are still 1, so nothing is freed." },
        { lines: [26, 27], md: "`gc.collect()` detects the unreachable cycle and frees it (`freed x`), returning the number of unreachable objects found." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Using `is` to compare values",
      wrong: { lang: "python", code: "if status is \"done\":\n    ...\nif count is 0:\n    ..." },
      right: { lang: "python", code: "if status == \"done\":\n    ...\nif count == 0:\n    ..." },
      why: "`is` tests identity. Whether two equal strings or ints are the same object depends on CPython caching and interning, so the result can differ between runs and versions (CPython 3.8+ emits a SyntaxWarning for `is` with a literal). Use `is` for `None`.",
    },
    {
      title: "Mutable default arguments",
      wrong: { lang: "python", code: "def add(item, items=[]):\n    items.append(item)\n    return items" },
      right: { lang: "python", code: "def add(item, items=None):\n    items = [] if items is None else items\n    items.append(item)\n    return items" },
      why: "The default is created once at definition time and shared by every call (example 1).",
    },
    {
      title: "Building a grid with list multiplication",
      wrong: { lang: "python", code: "grid = [[0] * 3] * 3\ngrid[0][0] = 1  # changes all three rows" },
      right: { lang: "python", code: "grid = [[0] * 3 for _ in range(3)]" },
      why: "`[row] * 3` repeats a reference to the same inner list three times. A comprehension creates a new inner list per row.",
    },
    {
      title: "Assuming a shallow copy is independent",
      wrong: { lang: "python", code: "defaults = {\"tags\": []}\ncfg = defaults.copy()\ncfg[\"tags\"].append(\"x\")  # defaults changes too" },
      right: { lang: "python", code: "cfg = copy.deepcopy(defaults)" },
      why: "`.copy()` copies only the top level; nested containers are still shared (example 2).",
    },
  ],
  whenToUse: [
    "Copy (shallow or deep) before mutating data you received from a caller or shared config.",
    "Rely on sharing for read-only data: passing a big list to a function costs nothing.",
    "Use `weakref` for caches or observers that should not keep objects alive.",
    "Call `gc.collect()` explicitly only in tests or after freeing large cyclic structures in long-running processes.",
  ],
  whenNotToUse: [
    "`deepcopy` by reflex on large structures: it is slow and memory-hungry; copy only what changes or use immutable data.",
    "Tuning or disabling `gc` without measuring: reference counting already frees most objects immediately.",
  ],
  interview: [
    { q: "Is Python pass-by-value or pass-by-reference?", a: "Neither in the C++ sense: it is pass-by-object-reference (call by sharing). The function receives a new name bound to the same object. Mutating a mutable argument is visible to the caller; rebinding the parameter name is not.", level: "Intermediate" },
    { q: "What is the difference between `is` and `==`?", a: "`==` compares values via `__eq__`; `is` compares identity, i.e. whether two names refer to the same object. Use `is` for `None` and identity checks, `==` for values.", level: "Beginner" },
    { q: "Shallow copy vs deep copy?", a: "A shallow copy creates a new outer container whose elements are the same objects as the original's; a deep copy recursively copies nested objects too, so the result shares nothing mutable with the original.", level: "Beginner" },
    { q: "How does CPython manage memory?", a: "Every object has a reference count; when it reaches zero the object is freed immediately. Reference cycles never reach zero, so a generational cyclic garbage collector (`gc`) periodically finds unreachable groups and frees them. Small objects come from CPython's own allocator (pymalloc).", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "note:python-variables-data-types", label: "Theory note: variables and data types", href: "/notes/python-variables-data-types" },
    { entryId: "note:python-collections", label: "Theory note: collections (lists, dicts, sets)", href: "/notes/python-collections" },
    { entryId: "day:d016", label: "Daily lesson: scope, default and keyword arguments", href: "/daily/day/16" },
  ],
  practice: [
    { kind: "python-exercise", ref: "deep-merge-dicts", href: "/practice/python/deep-merge-dicts", label: "Deep merge dicts (copy vs mutate)" },
    { kind: "python-exercise", ref: "merge-option-layers", href: "/practice/python/merge-option-layers", label: "Merge option layers without mutating inputs" },
    { kind: "python-exercise", ref: "lru-cache-class", href: "/practice/python/lru-cache-class", label: "LRU cache class (holding references)" },
    { kind: "daily", ref: "d016", href: "/daily/day/16", label: "Daily day 16: arguments and defaults" },
  ],
  revision: [
    "Variables are names bound to objects; assignment never copies.",
    "Mutable (list, dict, set) change in place; immutable (int, str, tuple) are replaced.",
    "`==` value, `is` identity (use for None).",
    "Alias < shallow copy (new outer, shared inner) < deep copy (nothing shared).",
    "Default arguments are evaluated once: use `None`.",
    "CPython: refcount frees at zero; `gc` frees cycles.",
  ],
  keyTerms: [
    { term: "Identity", md: "What `is` compares; constant for an object's lifetime." },
    { term: "Aliasing", md: "Two or more names bound to the same object." },
    { term: "Reference count", md: "Number of references to an object; CPython frees it at zero." },
    { term: "Reference cycle", md: "Objects that refer to each other, freed only by the cyclic GC." },
  ],
  references: ["Python 3.12 docs: Data model (3.1 Objects, values and types)", "Python 3.12 docs: copy module", "Python 3.12 docs: gc module", "Python 3.12 docs: weakref module"],
});
