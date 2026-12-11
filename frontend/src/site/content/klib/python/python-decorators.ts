import { defineConceptNote } from "../../../lib/klib/types";

/** Visual entry note (C1). Long-form theory: Daily d027 (decorators and context managers), note python-functions. */
export default defineConceptNote({
  version: 1,
  id: "python-decorators",
  subject: "python",
  category: "Functions and typing",
  title: "Decorators at a glance",
  difficulty: "Intermediate",
  summary: "A decorator is a callable that takes a function and returns a replacement, usually a wrapper that adds behaviour (counting, retrying, caching, logging) around the original call; @name is shorthand for f = name(f).",
  keywords: ["decorator", "@ syntax", "wrapper", "functools.wraps", "closure", "decorator factory", "decorator with arguments", "stacked decorators", "higher-order function"],
  tags: ["decorators", "closures", "functions"],
  estMinutes: 12,
  topics: ["python-decorators"],
  prerequisites: ["note:python-functions", "note:python-lambdas", "day:d016"],
  related: ["klib:python-context-managers", "klib:python-generators", "note:etl-retries", "note:python-logging"],
  status: "published",
  covers: {
    tags: ["decorators", "functools.wraps", "decorator factory", "decorators with arguments", "closures"],
    learningTopics: ["python:advanced"],
    notes: ["python-functions"],
  },

  learn: [
    "What `@decorator` above a `def` means in plain Python (`f = decorator(f)`).",
    "How a wrapper closure runs code before and after the original call, and why `functools.wraps` matters.",
    "How decorator factories take arguments (`@retry(times=3)`), and in which order stacked decorators apply.",
  ],
  definition:
    "A **decorator** is any callable that receives a function (or class) and returns a value that replaces it. Writing `@d` on the line above `def f` is exactly `f = d(f)` after the definition. Most decorators return a **wrapper** function, a closure that remembers the original `func` and calls it inside extra logic.",
  why:
    "Cross-cutting concerns (retries for flaky APIs, counting calls, timing steps, caching results, checking permissions) would otherwise be copy-pasted into every function. A decorator writes that logic once and applies it with one line, keeping each function focused on its own job.",
  analogy:
    "Gift wrapping: the present (function) is unchanged inside; the wrapping (wrapper) adds something on the outside, and whoever receives it handles the wrapped parcel.",
  howItWorks: [
    {
      heading: "Three layers to recognize",
      blocks: [
        { type: "steps", items: [
          { title: "Decorator", md: "`def count_calls(func):` runs **once**, at definition time, and returns the wrapper." },
          { title: "Wrapper", md: "`def wrapper(*args, **kwargs):` runs on **every call**; it forwards any arguments to `func` and returns its result." },
          { title: "Factory (optional)", md: "`def retry(times):` returns a decorator. `@retry(3)` first calls the factory, then applies the decorator it returned." },
        ] },
        { type: "callout", tone: "tip", title: "Always use functools.wraps", md: "Without `@functools.wraps(func)` the decorated function reports the wrapper's `__name__` and loses its docstring, which confuses logs, debuggers, `help()` and frameworks that read signatures." },
      ],
    },
    {
      heading: "Stacking order",
      blocks: [
        { type: "prose", md: "`@a` over `@b` over `def f` means `f = a(b(f))`: the decorator closest to `def` wraps first, and the top one is the outermost layer, so its code runs first on each call." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "What happens at definition time and at call time",
        desc: "At definition, Python passes clean to count_calls, which returns wrapper bound to the name clean. At call time, the caller calls wrapper, which increments the counter, calls the original clean and returns its result.",
        provenance: "conceptual",
        direction: "right",
        groups: [
          { id: "def", label: "definition time (once)", style: "dashed" },
          { id: "call", label: "every call", tone: "result" },
        ],
        nodes: [
          { id: "orig", label: "def clean(name)", sub: "original function", group: "def" },
          { id: "deco", label: "count_calls(clean)", sub: "decorator runs", tone: "definition", group: "def" },
          { id: "bind", label: "clean = wrapper", sub: "name now points to wrapper", tone: "definition", group: "def" },
          { id: "caller", label: "clean(\"ben\")", shape: "pill", group: "call" },
          { id: "wrap", label: "wrapper", sub: "calls += 1", tone: "advanced", group: "call" },
          { id: "inner", label: "original clean", sub: "returns 'Ben'", group: "call" },
        ],
        edges: [
          { from: "orig", to: "deco", label: "@count_calls" },
          { from: "deco", to: "bind", label: "returns wrapper" },
          { from: "caller", to: "wrap" },
          { from: "wrap", to: "inner", label: "func(*args)" },
          { from: "inner", to: "wrap", label: "result", kind: "return", style: "dashed" },
        ],
        steps: [
          { label: "1. def creates the original function", show: ["orig"] },
          { label: "2. @count_calls passes it to the decorator, which returns a wrapper", show: ["deco"] },
          { label: "3. The name clean is rebound to the wrapper", show: ["bind"] },
          { label: "4. Each call goes through the wrapper, which calls the original and returns its result", show: ["caller", "wrap", "inner"] },
        ],
      },
    },
  ],
  interactive: [{ widget: "py-decorator", caption: "Step through decoration and a call: see when the decorator body, the wrapper and the original function run." }],
  syntax: {
    lang: "python",
    template: "def {decorator}(func):\n    @functools.wraps(func)\n    def wrapper(*args, **kwargs):\n        {before}\n        result = func(*args, **kwargs)\n        {after}\n        return result\n    return wrapper\n\n@{decorator}\ndef {target}(...): ...",
    parts: [
      { key: "decorator", label: "decorator", md: "Takes the function, returns the wrapper. Runs once." , tone: "definition" },
      { key: "before", label: "before the call", md: "Code run on every call before the original (count, log, check).", optional: true },
      { key: "after", label: "after the call", md: "Code run after it returns (time, cache, transform result).", optional: true },
      { key: "target", label: "decorated function", md: "Its name now refers to the wrapper.", tone: "result" },
    ],
  },
  examples: [
    {
      title: "A counting decorator with functools.wraps",
      lang: "python",
      code: `import functools


def count_calls(func):
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        wrapper.calls += 1
        return func(*args, **kwargs)

    wrapper.calls = 0
    return wrapper


@count_calls
def clean(name: str) -> str:
    """Trim and title-case a name."""
    return name.strip().title()


print(clean("  asha rao "))
print(clean("ben"))
print(clean.calls, clean.__name__, clean.__doc__)`,
      run: "cpython",
      output: { kind: "text", text: `Asha Rao
Ben
2 clean Trim and title-case a name.` },
      walkthrough: [
        { lines: [4, 11], md: "The decorator defines `wrapper`, gives it a `calls` attribute and returns it. This runs once, when `@count_calls` is applied." },
        { lines: [6, 8], md: "`*args, **kwargs` forward whatever the caller passes, so the wrapper fits any signature; it returns the original's result." },
        { lines: [14, 17], md: "Equivalent to `clean = count_calls(clean)` after the def." },
        { lines: [20, 22], md: "Two calls go through the wrapper. Thanks to `functools.wraps`, the wrapper still reports the name `clean` and its docstring." },
      ],
    },
    {
      title: "A decorator factory: @retry(times=3)",
      lang: "python",
      code: `import functools


def retry(times: int, on: tuple = (Exception,)):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            for attempt in range(1, times + 1):
                try:
                    return func(*args, **kwargs)
                except on as exc:
                    print(f"attempt {attempt} failed: {exc}")
            raise RuntimeError(f"{func.__name__} failed after {times} attempts")
        return wrapper
    return decorator


responses = iter([ConnectionError("timeout"), ConnectionError("reset"), "200 OK"])


@retry(times=3, on=(ConnectionError,))
def call_api():
    result = next(responses)
    if isinstance(result, Exception):
        raise result
    return result


print(call_api())`,
      run: "cpython",
      output: { kind: "text", text: `attempt 1 failed: timeout
attempt 2 failed: reset
200 OK` },
      walkthrough: [
        { lines: [4, 15], md: "Three levels: `retry(...)` receives the settings and returns `decorator`, which receives the function and returns `wrapper`." },
        { lines: [8, 12], md: "The wrapper calls the function up to `times` times, catching only the exception types in `on`; other errors propagate immediately." },
        { lines: [13, 13], md: "If every attempt fails, it raises a clear error instead of returning `None`." },
        { lines: [18, 26], md: "A fake API that fails twice and then succeeds (a real one would also wait between attempts, with backoff)." },
        { lines: [21, 21], md: "`@retry(times=3, on=...)` calls the factory first, then applies the returned decorator." },
      ],
    },
    {
      title: "Stacking order, and what happens without wraps",
      lang: "python",
      code: `def tag(label):
    def decorator(func):
        def wrapper():
            return f"<{label}>{func()}</{label}>"
        return wrapper
    return decorator


@tag("b")
@tag("i")
def hello():
    return "hi"


print(hello())
print(hello.__name__)`,
      run: "cpython",
      output: { kind: "text", text: `<b><i>hi</i></b>
wrapper` },
      walkthrough: [
        { lines: [9, 11], md: "Equivalent to `hello = tag(\"b\")(tag(\"i\")(hello))`: the decorator nearest the def wraps first." },
        { lines: [15, 15], md: "The outer `<b>` layer runs first and calls the inner `<i>` layer, which calls the original." },
        { lines: [3, 5], md: "This wrapper has no `functools.wraps`, so the function now reports its name as `wrapper` (line 16)." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Forgetting to return the result",
      wrong: { lang: "python", code: "def logged(func):\n    def wrapper(*args, **kwargs):\n        print(\"calling\", func.__name__)\n        func(*args, **kwargs)\n    return wrapper" },
      right: { lang: "python", code: "def logged(func):\n    @functools.wraps(func)\n    def wrapper(*args, **kwargs):\n        print(\"calling\", func.__name__)\n        return func(*args, **kwargs)\n    return wrapper" },
      why: "Without `return`, every decorated function returns `None`.",
    },
    {
      title: "Calling the function instead of returning the wrapper",
      wrong: { lang: "python", code: "def logged(func):\n    def wrapper(*args, **kwargs):\n        return func(*args, **kwargs)\n    return wrapper()" },
      right: { lang: "python", code: "def logged(func):\n    def wrapper(*args, **kwargs):\n        return func(*args, **kwargs)\n    return wrapper" },
      why: "`return wrapper()` runs the function at definition time and binds its *result* to the name; later calls fail because the name is no longer a function.",
    },
    {
      title: "Using a factory without parentheses",
      wrong: { lang: "python", code: "@retry\ndef call_api(): ..." },
      right: { lang: "python", code: "@retry(times=3)\ndef call_api(): ..." },
      why: "`@retry` passes the function as `times`; the name then refers to the inner `decorator`, and calling it fails confusingly.",
    },
  ],
  whenToUse: [
    "The same behaviour around many functions: retries, logging, timing, counting, permission checks.",
    "Caching pure functions (`functools.cache`, `functools.lru_cache`).",
    "Framework registration (`@app.get(\"/items\")`, `@pytest.fixture`), where the decorator records the function.",
  ],
  whenNotToUse: [
    "Logic specific to one function: write it inside the function.",
    "Deep stacks of decorators that hide control flow; prefer explicit calls when readers would be surprised.",
  ],
  interview: [
    { q: "What does @decorator actually do?", a: "After the function is defined, Python calls `decorator(function)` and binds the return value to the function's name: `f = decorator(f)`.", level: "Beginner" },
    { q: "Why use functools.wraps?", a: "It copies the original's metadata (`__name__`, `__doc__`, `__module__`, `__qualname__`, `__wrapped__`, annotations) onto the wrapper, so logs, debugging, `help()` and signature-reading tools see the real function.", level: "Intermediate" },
    { q: "How do you write a decorator that takes arguments?", a: "Add an outer factory: `def retry(times): def decorator(func): ... return wrapper; return decorator`. `@retry(3)` calls the factory first and applies the decorator it returns.", level: "Intermediate" },
    { q: "In what order are stacked decorators applied?", a: "Bottom-up at definition (`@a @b def f` is `a(b(f))`), so the top decorator is the outermost wrapper and its code runs first on each call.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "day:d027", label: "Daily lesson: decorators and context managers (full theory)", href: "/daily/day/27" },
    { entryId: "note:python-functions", label: "Theory note: functions (first-class functions, closures)", href: "/notes/python-functions" },
    { entryId: "note:etl-retries", label: "Theory note: retries in pipelines", href: "/notes/etl-retries" },
  ],
  practice: [
    { kind: "python-exercise", ref: "count-calls-decorator", href: "/practice/python/count-calls-decorator", label: "Count calls decorator" },
    { kind: "python-exercise", ref: "memoize-decorator", href: "/practice/python/memoize-decorator", label: "Memoize decorator" },
    { kind: "python-exercise", ref: "timed-step-decorator", href: "/practice/python/timed-step-decorator", label: "Timed step decorator (factory)" },
    { kind: "python-exercise", ref: "metrics-retry-decorator", href: "/practice/python/metrics-retry-decorator", label: "Metrics retry decorator" },
    { kind: "daily", ref: "d027", href: "/daily/day/27", label: "Daily day 27: decorators and context managers" },
  ],
  revision: [
    "`@d` above `def f` = `f = d(f)`.",
    "Decorator runs once; wrapper runs on every call.",
    "Wrapper: `*args, **kwargs`, `return func(...)`, `@functools.wraps(func)`.",
    "Arguments → factory: `@retry(3)` (with parentheses).",
    "Stacked: nearest to def wraps first; top runs first.",
  ],
  keyTerms: [
    { term: "Closure", md: "An inner function that remembers variables (like `func`) from the enclosing scope." },
    { term: "Decorator factory", md: "A function that takes settings and returns a decorator." },
    { term: "Higher-order function", md: "A function that takes or returns functions." },
  ],
  references: ["PEP 318 (Decorators for Functions and Methods)", "Python 3.12 docs: functools.wraps", "Python 3.12 glossary: decorator"],
});
