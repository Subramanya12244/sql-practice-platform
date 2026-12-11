import { defineConceptNote } from "../../../lib/klib/types";

/** Gap note (C1): A audit §6 Python ★5. python-oop covers classes and inheritance; encapsulation, ABCs and duck typing were missing. */
export default defineConceptNote({
  version: 1,
  id: "python-oop-principles",
  subject: "python",
  category: "Object-oriented programming",
  title: "OOP principles in Python: encapsulation, abstraction, polymorphism, duck typing",
  difficulty: "Intermediate",
  summary: "Encapsulation hides an object's state behind methods and properties, abstraction defines what subclasses must provide, polymorphism lets one call work on many types, and duck typing means Python cares about behaviour rather than class.",
  keywords: ["encapsulation", "abstraction", "polymorphism", "duck typing", "abc", "abstractmethod", "property", "name mangling", "private attribute", "interface", "composition"],
  tags: ["oop", "classes", "design"],
  estMinutes: 20,
  topics: ["python-polymorphism-and-encapsulation", "python-object-oriented-programming"],
  prerequisites: ["note:python-oop", "note:python-functions"],
  related: ["klib:python-type-hints", "klib:python-context-managers", "klib:python-decorators", "note:python-exceptions"],
  status: "published",
  covers: {
    tags: ["classes", "properties", "class", "dataclass", "operator overloading"],
    learningTopics: ["python:fundamentals", "python:advanced"],
    notes: ["python-oop"],
  },

  learn: [
    "How Python expresses encapsulation: naming conventions, `@property`, and name mangling with `__attr`.",
    "How abstract base classes (`abc.ABC`, `@abstractmethod`) define a contract subclasses must fulfil.",
    "How polymorphism lets one piece of code call the same method on different classes.",
    "What duck typing is, and when to choose it (or a Protocol) over inheritance.",
  ],
  definition:
    "**Encapsulation** keeps an object's internal state behind a small public interface so callers cannot put it into an invalid state. **Abstraction** exposes *what* an object does and hides *how*; in Python an abstract base class declares methods that concrete subclasses must implement. **Polymorphism** means code written against that interface works with any object that implements it. **Duck typing** is Python's form of polymorphism without a shared base class: an object is usable if it has the needed methods (*if it quacks like a duck…*).",
  why:
    "Pipelines grow: today you export CSV, tomorrow JSON lines and a database table. If the calling code checks `if format == \"csv\": … elif …` everywhere, every new format touches every caller. With a shared interface, adding a format is one new class, and validated properties stop bugs such as a negative balance from entering the object at all.",
  analogy:
    "A wall socket: you rely on its interface (the shape and voltage), not on the power station behind it (abstraction and encapsulation), and any appliance with the right plug works in it (polymorphism, duck typing).",
  howItWorks: [
    {
      heading: "Encapsulation by convention and properties",
      blocks: [
        { type: "bullets", items: [
          "`self.owner`: public attribute, part of the interface.",
          "`self._balance`: one underscore = internal by convention. Python does not block access; tools and readers respect it.",
          "`self.__audit`: two leading underscores trigger **name mangling** to `_BankAccount__audit`, which avoids accidental clashes in subclasses. It is not security.",
          "`@property`: exposes a computed or read-only attribute with attribute syntax, and lets you add validation later without changing callers.",
        ] },
      ],
    },
    {
      heading: "Abstraction and polymorphism",
      blocks: [
        { type: "prose", md: "An abstract base class (`class Exporter(ABC)`) can contain shared logic (a template method like `export`) and abstract methods (`format_row`). Instantiating a class that still has abstract methods raises `TypeError`, so a missing implementation is caught at construction time instead of in the middle of a run." },
        {
          type: "comparison",
          columns: [{ title: "Inheritance from an ABC" }, { title: "Duck typing / Protocol" }],
          rows: [
            { label: "Relationship", cells: ["Explicit: `class Csv(Exporter)`", "Implicit: just have the methods"] },
            { label: "Shared code", cells: ["Yes, inherited", "No"] },
            { label: "Missing method detected", cells: ["At instantiation (TypeError)", "When called (AttributeError), or by a type checker with a Protocol"] },
            { label: "Works with classes you do not own", cells: ["No (unless registered)", "Yes"], verdict: "good" },
          ],
        },
      ],
    },
    {
      heading: "Prefer composition for has-a relationships",
      blocks: [
        { type: "callout", tone: "tip", title: "is-a vs has-a", md: "Inherit when the subclass truly *is a* kind of the base (a `CsvExporter` is an `Exporter`). When an object merely *uses* another (a pipeline *has an* exporter), pass it in as an attribute. Composition keeps classes small and swappable." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "conceptmap",
        title: "One interface, several implementations",
        desc: "The abstract Exporter defines export and format_row; CsvExporter and JsonLinesExporter inherit and implement format_row; ConsoleSink has format_row without inheriting; the caller only relies on format_row.",
        provenance: "conceptual",
        nodes: [
          { id: "abc", label: "Exporter (ABC)", sub: "export(), abstract format_row()", tone: "definition" },
          { id: "csv", label: "CsvExporter", sub: "format_row → CSV", tone: "result" },
          { id: "jsonl", label: "JsonLinesExporter", sub: "format_row → JSON line", tone: "result" },
          { id: "duck", label: "ConsoleSink", sub: "has format_row, no base class", tone: "advanced" },
          { id: "caller", label: "caller", sub: "calls .format_row(row)", shape: "pill" },
        ],
        edges: [
          { from: "csv", to: "abc", label: "is-a", kind: "relates" },
          { from: "jsonl", to: "abc", label: "is-a", kind: "relates" },
          { from: "caller", to: "csv", label: "polymorphic call" },
          { from: "caller", to: "jsonl", label: "polymorphic call" },
          { from: "caller", to: "duck", label: "duck typing", style: "dashed" },
        ],
        steps: [
          { label: "1. The abstract base class defines the contract", show: ["abc"] },
          { label: "2. Subclasses implement the abstract method", show: ["csv", "jsonl"] },
          { label: "3. The caller uses any of them through the same method", show: ["caller"] },
          { label: "4. An unrelated class with the same method also works: duck typing", show: ["duck"] },
        ],
      },
    },
  ],
  examples: [
    {
      title: "Encapsulation: read-only property, validation and name mangling",
      lang: "python",
      code: `class BankAccount:
    def __init__(self, owner: str, balance: float = 0.0) -> None:
        self.owner = owner
        self._balance = balance
        self.__audit = []

    @property
    def balance(self) -> float:
        return self._balance

    def deposit(self, amount: float) -> None:
        if amount <= 0:
            raise ValueError("deposit must be positive")
        self._balance += amount
        self.__audit.append(("deposit", amount))

    def history(self) -> list:
        return list(self.__audit)


acct = BankAccount("Asha", 100.0)
acct.deposit(50.0)
print(acct.balance)
try:
    acct.balance = 1_000_000
except AttributeError as exc:
    print("AttributeError:", exc)
try:
    acct.deposit(-5)
except ValueError as exc:
    print("ValueError:", exc)
print(hasattr(acct, "__audit"), hasattr(acct, "_BankAccount__audit"))
print(acct.history())`,
      run: "cpython",
      output: { kind: "text", text: `150.0
AttributeError: property 'balance' of 'BankAccount' object has no setter
ValueError: deposit must be positive
False True
[('deposit', 50.0)]` },
      walkthrough: [
        { lines: [3, 5], md: "Three levels: public `owner`, internal `_balance`, mangled `__audit`." },
        { lines: [7, 9], md: "`balance` is a property with a getter only, so callers can read it like an attribute but not assign it." },
        { lines: [11, 15], md: "The only way to change the balance is `deposit`, which validates first: the object cannot hold a negative deposit." },
        { lines: [24, 27], md: "Assigning to a property without a setter raises `AttributeError`." },
        { lines: [32, 32], md: "`__audit` was stored as `_BankAccount__audit`: name mangling, not real privacy." },
        { lines: [17, 18], md: "`history` returns a copy, so callers cannot modify the internal list." },
      ],
    },
    {
      title: "Abstraction and polymorphism with an ABC, plus duck typing",
      lang: "python",
      code: String.raw`from abc import ABC, abstractmethod


class Exporter(ABC):
    def export(self, rows: list[dict]) -> str:
        return self.header() + "".join(self.format_row(r) for r in rows)

    def header(self) -> str:
        return ""

    @abstractmethod
    def format_row(self, row: dict) -> str: ...


class CsvExporter(Exporter):
    def header(self) -> str:
        return "id,name\n"

    def format_row(self, row: dict) -> str:
        return f"{row['id']},{row['name']}\n"


class JsonLinesExporter(Exporter):
    def format_row(self, row: dict) -> str:
        return f'{{"id": {row["id"]}, "name": "{row["name"]}"}}\n'


class ConsoleSink:
    def format_row(self, row: dict) -> str:
        return f"#{row['id']} {row['name']}\n"


rows = [{"id": 1, "name": "Asha"}, {"id": 2, "name": "Ben"}]
for exporter in (CsvExporter(), JsonLinesExporter()):
    print(type(exporter).__name__)
    print(exporter.export(rows), end="")

try:
    Exporter()
except TypeError as exc:
    print("Exporter() raised TypeError naming format_row:", "format_row" in str(exc))

print("".join(ConsoleSink().format_row(r) for r in rows), end="")
print(isinstance(ConsoleSink(), Exporter))`,
      run: "cpython",
      output: { kind: "text", text: `CsvExporter
id,name
1,Asha
2,Ben
JsonLinesExporter
{"id": 1, "name": "Asha"}
{"id": 2, "name": "Ben"}
Exporter() raised TypeError naming format_row: True
#1 Asha
#2 Ben
False` },
      walkthrough: [
        { lines: [4, 12], md: "The ABC holds shared logic (`export`, a default `header`) and declares `format_row` abstract." },
        { lines: [15, 25], md: "Two concrete subclasses implement `format_row`; CSV also overrides `header`." },
        { lines: [34, 36], md: "Polymorphism: the loop calls `export` without knowing which class it has; each object supplies its own formatting." },
        { lines: [38, 41], md: "The abstract class cannot be instantiated; the error message names the missing method." },
        { lines: [28, 30], md: "`ConsoleSink` does not inherit from `Exporter`." },
        { lines: [43, 44], md: "Code that only calls `format_row` still works with it (duck typing), even though `isinstance(…, Exporter)` is False." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Treating double underscores as security",
      wrong: { md: "Storing a password in `self.__password` and assuming no outside code can read it." },
      right: { md: "Use `_name` for internal state and real access control (not storing secrets in objects, permissions, encryption) for secrets." },
      why: "Name mangling only renames the attribute to `_Class__password`; anyone can still read it. Its purpose is avoiding name clashes in subclasses.",
    },
    {
      title: "Type-checking instead of polymorphism",
      wrong: { lang: "python", code: "def export(exporter, rows):\n    if isinstance(exporter, CsvExporter):\n        ...\n    elif isinstance(exporter, JsonLinesExporter):\n        ..." },
      right: { lang: "python", code: "def export(exporter, rows):\n    return exporter.export(rows)" },
      why: "Every new class forces an edit to the caller. Put the varying behaviour in a method each class implements.",
    },
    {
      title: "Getters and setters for everything",
      wrong: { lang: "python", code: "class Point:\n    def get_x(self): return self._x\n    def set_x(self, v): self._x = v" },
      right: { lang: "python", code: "class Point:\n    def __init__(self, x):\n        self.x = x  # plain attribute; turn into a @property later if needed" },
      why: "In Python a public attribute can become a property later without changing callers, so Java-style accessors only add noise.",
    },
  ],
  whenToUse: [
    "Encapsulation and properties when an object has invariants (non-negative balance, valid status).",
    "An ABC when several implementations share logic and must all provide the same methods.",
    "Duck typing or a Protocol when implementations are unrelated or come from other libraries.",
  ],
  whenNotToUse: [
    "Deep inheritance hierarchies: prefer composition and small interfaces.",
    "A class for pure data with no behaviour: a dataclass, `NamedTuple` or dict is simpler.",
    "A class wrapping a single function: a function is enough.",
  ],
  interview: [
    { q: "How does Python implement private attributes?", a: "It does not enforce privacy. A leading underscore marks an attribute as internal by convention; two leading underscores trigger name mangling (`__x` becomes `_ClassName__x`) to avoid clashes in subclasses. Properties control how attributes are read and written.", level: "Beginner" },
    { q: "What is duck typing?", a: "Using an object based on the methods and attributes it has, not its class. If it has `read()`, you can treat it as a file-like object. It gives polymorphism without inheritance; Protocols let type checkers verify it.", level: "Beginner" },
    { q: "What does @abstractmethod do?", a: "In a class whose metaclass is ABCMeta (e.g. subclassing `abc.ABC`), it marks a method that concrete subclasses must override. A class with any remaining abstract methods cannot be instantiated: Python raises TypeError.", level: "Intermediate" },
    { q: "Composition or inheritance?", a: "Use inheritance for a genuine is-a relationship with shared behaviour; use composition (holding another object as an attribute) for has-a relationships. Composition is usually preferred because it keeps coupling low and lets you swap parts at run time.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "note:python-oop", label: "Theory note: Python OOP (classes, inheritance, super)", href: "/notes/python-oop" },
    { entryId: "day:d024", label: "Daily lesson: classes and objects", href: "/daily/day/24" },
    { entryId: "day:d025", label: "Daily lesson: inheritance and dataclasses", href: "/daily/day/25" },
  ],
  practice: [
    { kind: "python-exercise", ref: "order-line-class", href: "/practice/python/order-line-class", label: "Order line class (properties, validation)" },
    { kind: "python-exercise", ref: "employee-raise-class", href: "/practice/python/employee-raise-class", label: "Employee raise class" },
    { kind: "python-exercise", ref: "custom-exception-hierarchy", href: "/practice/python/custom-exception-hierarchy", label: "Custom exception hierarchy (inheritance)" },
    { kind: "python-exercise", ref: "composable-pipeline-stages", href: "/practice/python/composable-pipeline-stages", label: "Composable pipeline stages (polymorphism)" },
    { kind: "daily", ref: "d024", href: "/daily/day/24", label: "Daily day 24: classes and objects" },
  ],
  revision: [
    "`name` public · `_name` internal by convention · `__name` mangled to `_Class__name`.",
    "`@property` = attribute syntax with logic; no setter = read-only.",
    "ABC + `@abstractmethod`: incomplete subclasses cannot be instantiated.",
    "Polymorphism: one call, many implementations; avoid isinstance chains.",
    "Duck typing: behaviour over class; Protocol makes it checkable.",
    "Prefer composition for has-a.",
  ],
  keyTerms: [
    { term: "Invariant", md: "A condition an object must always satisfy, protected by encapsulation." },
    { term: "Abstract base class", md: "A class that defines methods subclasses must implement; it cannot be instantiated itself." },
    { term: "Name mangling", md: "Renaming `__attr` to `_Class__attr` inside a class body." },
  ],
  references: ["Python 3.12 docs: abc module", "Python 3.12 docs: built-in property", "Python tutorial 9.6: Private Variables", "PEP 3119 (Introducing Abstract Base Classes)"],
});
