import { defineConceptNote } from "../../../lib/klib/types";

/** Gap note (C1): A audit §6 Python ★4. Existing coverage is mentions only (python-functions, python-variables-data-types). */
export default defineConceptNote({
  version: 1,
  id: "python-type-hints",
  subject: "python",
  category: "Functions and typing",
  title: "Type hints and static type checking",
  difficulty: "Intermediate",
  summary: "Type hints annotate what a variable, parameter or return value should be; Python stores them but does not enforce them, and tools such as mypy or pyright use them to find bugs before the code runs.",
  keywords: ["type hints", "typing", "annotations", "mypy", "pyright", "optional", "union", "typeddict", "protocol", "generics", "type alias", "pep 484"],
  tags: ["typing", "annotations", "static-analysis"],
  estMinutes: 18,
  topics: ["python-type-hints"],
  prerequisites: ["note:python-functions", "note:python-variables-data-types"],
  related: ["note:python-oop", "klib:python-oop-principles", "note:python-modules-packages", "klib:python-debugging"],
  status: "published",
  covers: {
    tags: ["dataclass", "type hints", "typing"],
    learningTopics: ["python:fundamentals", "python:advanced"],
    notes: ["python-functions", "python-variables-data-types", "python-oop"],
  },

  learn: [
    "How to annotate parameters, return values and variables, and that the interpreter does not check them at run time.",
    "The everyday types: built-in generics (`list[int]`), unions (`str | None`), `TypedDict`, dataclasses and type aliases.",
    "Structural typing with `Protocol`, and generic functions with the Python 3.12 `def f[T](...)` syntax.",
    "How a static checker such as mypy turns hints into errors before the code runs.",
  ],
  definition:
    "A **type hint** (annotation) is an expression after a `:` or `->` that states the intended type of a parameter, return value, variable or attribute, for example `def total(prices: list[float]) -> float`. Python records hints in `__annotations__` and otherwise ignores them at run time (PEP 484). A **static type checker** (mypy, pyright) reads the source and reports calls and assignments that do not match.",
  why:
    "In data code, the most common bugs are wrong shapes: a string where a number was expected, `None` from a lookup that nobody handled, a dict missing a key. Hints document the shape at the function boundary, editors use them for completion, and a checker finds these mistakes across the whole code base in seconds, without running a pipeline on real data.",
  analogy:
    "Labels on storage boxes: the label says *cables*, but nothing physically stops you from putting socks inside. A checker is the colleague who reads every label and points out the socks.",
  howItWorks: [
    {
      heading: "Hints are metadata, not checks",
      blocks: [
        { type: "prose", md: "`def f(x: int) -> str` creates an ordinary function. Calling `f(\"a\")` runs normally; any failure comes from what the body does with the value. The annotations are stored on the function and can be read with `typing.get_type_hints()`. Python 3.14 evaluates annotations lazily (PEP 649/749); in 3.12 and 3.13 they are evaluated when the function is defined, so a forward reference to a class defined later must be quoted (`\"Order\"`) or use `from __future__ import annotations`." },
      ],
    },
    {
      heading: "The vocabulary you use every day",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "Write" }, { title: "Means" }],
          rows: [
            { label: "Built-in generics", cells: ["`list[int]`, `dict[str, float]`, `tuple[int, str]`, `set[str]`", "Container with element types (3.9+, no `typing.List` needed)"] },
            { label: "Union / optional", cells: ["`int | str`, `str | None`", "Either type; `X | None` replaces `Optional[X]` (3.10+)"] },
            { label: "Record shapes", cells: ["`TypedDict`, `@dataclass`, `NamedTuple`", "Dicts with known keys; classes with typed fields"] },
            { label: "Callables", cells: ["`Callable[[int], str]` (from `collections.abc`)", "A function taking an int and returning a str"] },
            { label: "Generics", cells: ["`def first[T](items: list[T]) -> T` (3.12+)", "The return type follows the argument type"] },
            { label: "Aliases", cells: ["`type Row = dict[str, str | int]` (3.12+)", "A reusable name for a type"] },
            { label: "Escape hatches", cells: ["`Any`, `cast()`, `# type: ignore`", "Turn checking off locally; use sparingly"], verdict: "bad" },
          ],
        },
      ],
    },
    {
      heading: "Nominal vs structural typing",
      blocks: [
        { type: "prose", md: "Classes are checked **nominally**: an `Order` parameter accepts `Order` and its subclasses. A `typing.Protocol` is checked **structurally**: any object with the right methods matches, whether or not it inherits from the protocol. This is duck typing made visible to the checker." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "Where type hints are used and where they are not",
        desc: "Annotated source goes to the static checker and editor before running, and to the interpreter, which stores the hints but does not check them.",
        provenance: "conceptual",
        direction: "right",
        nodes: [
          { id: "src", label: "annotated source", sub: "def f(x: int) -> str", shape: "doc" },
          { id: "checker", label: "mypy / pyright", sub: "before running", tone: "definition" },
          { id: "errors", label: "type errors", sub: "file:line: error …", tone: "warning" },
          { id: "editor", label: "editor", sub: "completion, hover docs", tone: "definition" },
          { id: "python", label: "CPython", sub: "stores __annotations__", tone: "graphite" },
          { id: "run", label: "program runs", sub: "no type checks", tone: "result" },
        ],
        edges: [
          { from: "src", to: "checker" },
          { from: "checker", to: "errors" },
          { from: "src", to: "editor" },
          { from: "src", to: "python" },
          { from: "python", to: "run", label: "hints ignored" },
        ],
        steps: [
          { label: "1. You write annotations in the source", show: ["src"] },
          { label: "2. A checker and the editor read them before anything runs", show: ["checker", "errors", "editor"] },
          { label: "3. At run time CPython only stores them; wrong types fail later, inside the code that uses them", show: ["python", "run"] },
        ],
      },
    },
  ],
  syntax: {
    lang: "python",
    template: "def {name}({param}: {ptype} = {default}) -> {rtype}:\n    {var}: {vtype} = ...",
    parts: [
      { key: "param", label: "parameter", md: "Annotated with `: type` after its name." },
      { key: "ptype", label: "parameter type", md: "Any type expression: `int`, `list[str]`, `str | None`.", tone: "definition" },
      { key: "default", label: "default", md: "Comes after the annotation: `rate: float = 0.2`.", optional: true },
      { key: "rtype", label: "return type", md: "After `->`; `None` for functions that return nothing.", tone: "result" },
      { key: "var", label: "variable annotation", md: "Optional; mostly needed for empty containers (`seen: set[str] = set()`).", optional: true },
      { key: "name", label: "function name", md: "Unchanged by annotations." },
      { key: "vtype", label: "variable type", md: "Same type expressions as for parameters.", optional: true },
    ],
  },
  examples: [
    {
      title: "Annotations are stored, not enforced",
      lang: "python",
      code: `from typing import get_type_hints


def apply_tax(amount: float, rate: float = 0.2) -> float:
    return round(amount * (1 + rate), 2)


print(apply_tax(100.0))
print(get_type_hints(apply_tax))
print(apply_tax(3, 1))
try:
    apply_tax("100")
except TypeError as exc:
    print("TypeError:", exc)`,
      run: "cpython",
      output: { kind: "text", text: `120.0
{'amount': <class 'float'>, 'rate': <class 'float'>, 'return': <class 'float'>}
6
TypeError: can't multiply sequence by non-int of type 'float'` },
      walkthrough: [
        { lines: [4, 5], md: "Parameters and the return value are annotated as `float`." },
        { lines: [9, 9], md: "`get_type_hints` reads the stored annotations as real type objects." },
        { lines: [10, 10], md: "Integers are accepted (type checkers also allow `int` where `float` is expected), and the result is the int `6`, not `6.0`: the annotation did not convert anything." },
        { lines: [11, 14], md: "A string is not rejected at the call. It fails one line deeper, inside the body, with an error about multiplication, not about types. A checker would have flagged line 12 before running." },
      ],
    },
    {
      title: "Records, optionals, generics and aliases (Python 3.12+)",
      lang: "python",
      code: `from dataclasses import dataclass
from typing import TypedDict

type Row = dict[str, str | int | None]


class OrderIn(TypedDict):
    order_id: int
    customer: str
    coupon: str | None


@dataclass(frozen=True)
class Order:
    order_id: int
    customer: str
    total: float = 0.0


def first[T](items: list[T]) -> T | None:
    return items[0] if items else None


def parse(raw: OrderIn) -> Order:
    return Order(raw["order_id"], raw["customer"].strip())


orders = [parse({"order_id": 1, "customer": " Asha ", "coupon": None})]
print(first(orders))
print(first([]))
print(first.__type_params__)
print(Row.__value__)`,
      run: "cpython",
      output: { kind: "text", text: `Order(order_id=1, customer='Asha', total=0.0)
None
(T,)
dict[str, str | int | None]` },
      walkthrough: [
        { lines: [4, 4], md: "A 3.12 `type` statement creates a named alias; `__value__` (line 32) shows what it stands for." },
        { lines: [7, 10], md: "`TypedDict` describes a plain dict with known keys (for example parsed JSON). At run time it is still a `dict`." },
        { lines: [13, 17], md: "A dataclass uses the field annotations to generate `__init__`, `__repr__` and `__eq__`; `frozen=True` makes instances read-only." },
        { lines: [20, 21], md: "A generic function: for a `list[Order]` a checker knows the result is `Order | None`. `T | None` forces callers to handle the empty case." },
        { lines: [28, 31], md: "Calling the functions: the repr comes from the dataclass; `__type_params__` lists the function's type parameters." },
      ],
    },
    {
      title: "Structural typing with Protocol",
      lang: "python",
      code: `from typing import Protocol, runtime_checkable


@runtime_checkable
class SupportsClose(Protocol):
    def close(self) -> None: ...


class Connection:
    def close(self) -> None:
        print("connection closed")


class Report:
    def render(self) -> str:
        return "report"


def shutdown(resources: list[SupportsClose]) -> None:
    for r in resources:
        r.close()


print(isinstance(Connection(), SupportsClose))
print(isinstance(Report(), SupportsClose))
shutdown([Connection()])`,
      run: "cpython",
      output: { kind: "text", text: `True
False
connection closed` },
      walkthrough: [
        { lines: [4, 6], md: "The protocol only describes a method. `@runtime_checkable` additionally allows `isinstance` checks (which test method presence, not signatures)." },
        { lines: [9, 11], md: "`Connection` never inherits from `SupportsClose`, yet it matches because it has `close()`." },
        { lines: [19, 21], md: "`shutdown` accepts anything closable; a checker would reject `shutdown([Report()])`." },
        { lines: [24, 26], md: "Only `Connection` satisfies the protocol." },
      ],
    },
    {
      title: "What mypy reports for a wrong call",
      lang: "python",
      code: `# app.py
def apply_tax(amount: float, rate: float = 0.2) -> float:
    return round(amount * (1 + rate), 2)

def find_rate(region: str) -> float | None:
    return {"EU": 0.2}.get(region)

apply_tax("100")
apply_tax(50.0, find_rate("US"))`,
      run: "none",
      output: { kind: "text", text: `app.py:8: error: Argument 1 to "apply_tax" has incompatible type "str"; expected "float"  [arg-type]
app.py:9: error: Argument 2 to "apply_tax" has incompatible type "float | None"; expected "float"  [arg-type]
Found 2 errors in 1 file (checked 1 source file)` },
      outputNote: "Illustrative: mypy is not installed in the example runner. The messages follow mypy's documented format (`file:line: error: … [code]`); exact wording can differ between mypy versions.",
      walkthrough: [
        { lines: [8, 8], md: "The string argument is reported before the program runs, unlike example 1 where it failed inside the body." },
        { lines: [5, 6], md: "`dict.get` can return `None`, so the function honestly returns `float | None`." },
        { lines: [9, 9], md: "Passing a possibly-`None` value where `float` is required is flagged; the fix is to handle `None` first (`rate = find_rate(r); if rate is None: ...`)." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Expecting hints to validate input",
      wrong: { lang: "python", code: "def load(qty: int) -> int:\n    return qty * 2\n\nload(\"3\")  # returns '33'" },
      right: { lang: "python", code: "def load(qty: int) -> int:\n    if not isinstance(qty, int):\n        raise TypeError(f\"qty must be int, got {type(qty).__name__}\")\n    return qty * 2" },
      why: "Hints are not checked at run time. Validate untrusted data (files, APIs, user input) explicitly, or with a validation library, and use a static checker for your own code.",
    },
    {
      title: "Forgetting None in the return type",
      wrong: { lang: "python", code: "def find_user(uid: int) -> dict:\n    return USERS.get(uid)" },
      right: { lang: "python", code: "def find_user(uid: int) -> dict | None:\n    return USERS.get(uid)" },
      why: "`dict.get` returns `None` for a missing key. Declaring it forces every caller to handle the missing case, which is exactly the bug the checker can catch.",
    },
    {
      title: "Silencing the checker with Any",
      wrong: { lang: "python", code: "from typing import Any\n\ndef process(rows: Any) -> Any: ..." },
      right: { lang: "python", code: "def process(rows: list[dict[str, str]]) -> list[float]: ..." },
      why: "`Any` is compatible with everything in both directions, so errors flowing through it are never reported.",
    },
  ],
  whenToUse: [
    "Public functions, module boundaries and data records that other people call or read.",
    "Code that handles optional values (`X | None`) where forgetting the `None` case is a real risk.",
    "Libraries and frameworks that read hints at run time (dataclasses, FastAPI, pydantic).",
  ],
  whenNotToUse: [
    "As a substitute for validating external data at run time.",
    "Over-annotating obvious local variables (`count: int = 0`) where inference already knows the type.",
  ],
  interview: [
    { q: "Does Python enforce type hints?", a: "No. CPython stores them in `__annotations__` but does not check them when code runs. Static checkers (mypy, pyright) and some libraries (dataclasses, pydantic, FastAPI) read them.", level: "Beginner" },
    { q: "What is the difference between `Optional[str]` and `str | None`?", a: "None: they mean the same type. The `|` syntax is available from Python 3.10 and is now preferred. Note that `Optional` means *may be None*, not *optional argument*.", level: "Beginner" },
    { q: "What is a Protocol and when would you use it instead of a base class?", a: "A Protocol defines required methods/attributes and is matched structurally: any class with those members is accepted without inheriting. Use it to type duck-typed code or third-party objects you cannot make inherit from your base class.", level: "Intermediate" },
    { q: "How do you write a generic function in Python 3.12?", a: "With type parameter syntax: `def first[T](items: list[T]) -> T | None`. The checker binds `T` from the argument, so `first([1, 2])` is `int | None`. Older code declares `T = TypeVar(\"T\")`.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "note:python-functions", label: "Theory note: Python functions", href: "/notes/python-functions" },
    { entryId: "note:python-oop", label: "Theory note: Python OOP (dataclasses)", href: "/notes/python-oop" },
    { entryId: "day:d025", label: "Daily lesson: inheritance and dataclasses", href: "/daily/day/25" },
  ],
  practice: [
    { kind: "python-exercise", ref: "money-dataclass", href: "/practice/python/money-dataclass", label: "Money dataclass" },
    { kind: "python-exercise", ref: "validate-schema-dict", href: "/practice/python/validate-schema-dict", label: "Validate a schema dict (run-time checks)" },
    { kind: "python-exercise", ref: "cast-record-schema", href: "/practice/python/cast-record-schema", label: "Cast a record to a schema" },
    { kind: "daily", ref: "d016", href: "/daily/day/16", label: "Daily day 16: arguments and scope" },
  ],
  revision: [
    "Hints document intent; CPython does not enforce them.",
    "`list[int]`, `dict[str, float]`, `str | None`, `type Alias = …`, `def f[T](x: T) -> T` (3.12+).",
    "Return `X | None` when a lookup can fail, and handle it.",
    "Protocol = structural (duck) typing; classes = nominal typing.",
    "Run mypy/pyright in CI; validate external data at run time.",
  ],
  keyTerms: [
    { term: "Annotation", md: "The expression after `:` or `->` stored in `__annotations__`." },
    { term: "Static type checker", md: "A tool that analyses source code without running it (mypy, pyright)." },
    { term: "Protocol", md: "A type defined by the members an object must have (PEP 544)." },
    { term: "Type parameter", md: "A placeholder type such as `T` in `def f[T]` (PEP 695)." },
  ],
  references: ["PEP 484 (Type Hints)", "PEP 544 (Protocols)", "PEP 604 (X | Y unions)", "PEP 695 (Type Parameter Syntax)", "PEP 649 / PEP 749 (Deferred evaluation of annotations, Python 3.14)", "Python 3.12 docs: typing module"],
});
