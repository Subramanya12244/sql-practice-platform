import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d025.md (Daily day 25). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d025",
  sourceHash: "1b1a9009aa06",
  title: "Day 25: Inheritance, super(), dunder methods, dataclasses and composition",
  summary: "A subclass inherits its parent's methods by lookup along the method resolution order, overrides what differs and calls the parent through super(); dunder methods let objects work with ==, <, + and len(); @dataclass writes __init__, __repr__ and __eq__ from annotated fields; and composition (has a) is usually preferred to inheritance (is a).",
  author: "F5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["examples-5-6 / code \"Example 6\", annotations off by one | wrong: line 19 \"has a Customer\" is on `class Order:`; line 20 \"has Lines\" is on `customer: Customer`; line 29 \"`len(order)` works\" is on a blank line | right: 20 \"has a Customer\" (`customer: Customer`), 21 \"has Lines\" (`lines: list = field(...)`), 30 \"`len(order)` works\" (`def __len__(self):`); line 27 \"total built from the parts\" fits line 28 (`return sum(...)`) better.", "dunders / comparison \"Hooks Python calls for you\" (content and visual) | wrong: 3 column titles (You write, Python calls, Without it) but 2 cells per row; the grid gives the label column no header, so `__str__` renders under \"You write\", the fallback under \"Python calls\", and \"Without it\" is empty | right: columns [Python calls, Without it].", "Source issue for the lead: the revision-task check `sorted([Reading(\"a\",3.0), Reading(\"b\",1.0)])[0].sensor` is `a`, not `b`, for a plain order=True dataclass declared sensor-first (CPython); the note's `field(compare=False)` hint is correct.", "Checked: all 15 fences verbatim; lines by script; Point(3) -> Point(x=3, y=0), circle area 12.57 run in CPython.", "Visual: preview build (VITE_DF_DUAL_PREVIEW=1) scanned at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no overflow, switcher present, no clipped or overlapping SVG text, axe contrast clean; every diagram screenshotted (docs/dual-format/qa/screens/H5r); PDF renders, every heading present, no out-of-page text or overlaps.", "X2: fixed Example 6 annotation lines (19->20, 20->21, 29->30); 'Hooks Python calls for you' grid now has 2 column titles matching 2 cells per row (row label already holds 'You write').", "HP1 re-check: Example 6 annotations on lines 20 (customer: Customer), 21 (lines), 30 (def __len__) are correct; line 27 (def total) acceptable. 'Hooks Python calls for you' has 2 columns for 2 cells; the missing label-column header is engine defect B2s 5. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Create a subclass that inherits attributes and methods, and override a method.",
          "Call the parent's version with `super()`, especially in `__init__`.",
          "Implement `__eq__`, `__lt__`, `__len__`, `__str__`, `__add__` so objects behave like built-in values.",
          "Write a `@dataclass` with defaults, `field(default_factory=...)`, ordering and `frozen=True`.",
          "Choose between inheritance and composition.",
        ] },
      ],
    },
    {
      id: "inheritance",
      heading: "Inheritance: reusing and specialising a class",
      kicker: "2",
      covers: ["Understand", "Inheritance: reusing and specialising a class"],
      blocks: [
        { type: "callout", tone: "definition", title: "Inheritance", md: "A **child** (subclass) starts from a **parent** (base class) and adds or changes behaviour: `class Manager(Employee):`. It should read **\"is a\"**: a manager is an employee. `isinstance(m, Employee)` and `issubclass(Manager, Employee)` are both `True`." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Method lookup follows the method resolution order",
            desc: "For m.describe(), Python looks on Manager first, then Employee, then object, and uses the first match. Manager defines describe, so it overrides Employee's version for Manager objects. Employee objects still use Employee.describe.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "call", label: "m.describe()", shape: "pill" },
              { id: "mgr", label: "Manager", sub: "describe: found here (override)", tone: "result" },
              { id: "emp", label: "Employee", sub: "describe, __init__", tone: "definition" },
              { id: "obj", label: "object", sub: "last resort" },
            ],
            edges: [
              { from: "call", to: "mgr", label: "1st" },
              { from: "mgr", to: "emp", label: "2nd if not found", style: "dashed" },
              { from: "emp", to: "obj", label: "3rd", style: "dashed" },
            ],
            caption: "Order from Example 1's printed `Manager.__mro__`: `['Manager', 'Employee', 'object']`.",
          },
        },
        { type: "margin", md: "Overriding changes only the child: parent objects are unaffected." },
      ],
    },
    {
      id: "super",
      heading: "super()",
      kicker: "3",
      covers: ["super()"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A child __init__ must hand the parent's part to super()",
            desc: "Manager(\"Bo\", 5000, team) runs Manager.__init__. It calls super().__init__(name, salary), which runs Employee.__init__ on the same object and sets name and salary; then the child sets team. Without the super call, name and salary are never set.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "call", label: "Manager(\"Bo\", 5000, team)", shape: "pill" },
              { id: "child", label: "Manager.__init__", sub: "child's initializer", tone: "definition" },
              { id: "parent", label: "super().__init__(name, salary)", sub: "Employee.__init__: self.name, self.salary" },
              { id: "own", label: "self.team = team", sub: "the child's own attribute", tone: "result" },
            ],
            edges: [
              { from: "call", to: "child" },
              { from: "child", to: "parent", label: "first" },
              { from: "parent", to: "own", label: "then" },
            ],
          },
        },
        { type: "bullets", style: "arrow", items: [
          "Overriding `__init__` means the parent's does **not** run automatically.",
          "`super()` supplies `self`: write `super().__init__(name, salary)`, never `super().__init__(self, ...)`.",
          "Extend instead of replace: `super().describe() + \" (manager)\"`.",
          "Call `super().__init__` **before** using attributes the parent sets.",
        ] },
      ],
    },
    {
      id: "dunders",
      heading: "Dunder methods: making objects behave like values",
      kicker: "4",
      layout: "wide",
      covers: ["Dunder methods: making objects behave like values"],
      blocks: [
        { type: "comparison", title: "Hooks Python calls for you", columns: [{ title: "Python calls" }, { title: "Without it" }], rows: [
          { label: "`print(obj)`, `str(obj)`", cells: ["`__str__`: friendly text", "falls back to `__repr__` (precise, for debugging)"] },
          { label: "`a == b`", cells: ["`__eq__(self, other)`", "equal only if the **same object**"] },
          { label: "`a < b`, `sorted(...)`", cells: ["`__lt__(self, other)`", "`sorted` cannot compare them"] },
          { label: "`len(obj)`", cells: ["`__len__`", "`TypeError`"] },
          { label: "`a + b`", cells: ["`__add__`", "`TypeError`"] },
        ], note: "You met `__init__` and `__repr__` on Day 24. You rarely call dunders by name." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "== with an unknown type: return NotImplemented, let Python try the other side",
            desc: "For a == 5, Python calls Money.__eq__(a, 5). It returns NotImplemented because 5 is not Money. Python then tries the reflected comparison on int, which also cannot decide, so == falls back to identity and gives False. Returning NotImplemented is not raising an exception.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "expr", label: "a == 5", shape: "pill" },
              { id: "eq", label: "Money.__eq__(a, 5)", sub: "not isinstance(other, Money)", tone: "definition" },
              { id: "ni", label: "NotImplemented", sub: "a value, not an exception", tone: "warning", shape: "note" },
              { id: "other", label: "try the other side", sub: "int cannot decide either" },
              { id: "res", label: "False", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "expr", to: "eq" },
              { from: "eq", to: "ni", label: "returns" },
              { from: "ni", to: "other" },
              { from: "other", to: "res", label: "fallback" },
            ],
            caption: "Example 3 prints `False` for `a == 5`.",
          },
        },
        {
          type: "example",
          example: {
            title: "__eq__ without __hash__ makes objects unhashable; no __eq__ means identity",
            lang: "python",
            code: "class Money:\n    def __init__(self, amount):\n        self.amount = amount\n\n    def __eq__(self, other):\n        return isinstance(other, Money) and self.amount == other.amount\n\nprint(Money(5) == Money(5), Money(5).__hash__)\ntry:\n    {Money(5): \"five\"}\nexcept TypeError as e:\n    print(\"TypeError:\", e)\n\nclass Plain:\n    pass\nprint(Plain() == Plain())",
            run: "cpython",
            output: { kind: "text", text: "True None\nTypeError: cannot use 'Money' as a dict key (unhashable type: 'Money')\nFalse" },
            walkthrough: [
              { lines: [8, 12], md: "Defining `__eq__` sets `__hash__` to `None`: not usable as a key (use a frozen dataclass)." },
              { lines: [14, 16], md: "No `__eq__`: two separate objects are never equal." },
            ],
          },
        },
      ],
    },
    {
      id: "dataclasses",
      heading: "Dataclasses",
      kicker: "5",
      layout: "wide",
      covers: ["Dataclasses"],
      blocks: [
        { type: "code", lang: "python", code: "from dataclasses import dataclass\n\n@dataclass\nclass Point:\n    x: int\n    y: int = 0", caption: "From the lesson.", annotations: [
          { line: 3, note: "the decorator (Day 27) writes `__init__`, `__repr__`, `__eq__`" },
          { line: 5, note: "`name: type` declares a field; the type is a hint, not enforced" },
          { line: 6, note: "a default makes it optional; defaults come after non-defaults" },
        ] },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["annotated field"], rows: [["x: int"], ["y: int = 0"]] }],
          op: "@dataclass",
          opLang: "python",
          output: { type: "table", columns: ["generated", "behaviour"], rows: [["__init__(self, x, y=0)", "Point(3) sets x=3, y=0"], ["__repr__", "Point(x=3, y=0)"], ["__eq__", "equal when all fields are equal"]] },
          caption: "What the decorator writes from the fields (shape of Example 4's printed `Order(order_id=1, ...)`; `Point(3)` values are illustrative).",
        },
        { type: "comparison", title: "Options and helpers", columns: [{ title: "Effect" }], rows: [
          { label: "`field(default_factory=list)`", cells: ["a fresh list per object; plain `[]` is refused with `ValueError` (Day 24's shared-list trap)"], verdict: "good" },
          { label: "`@dataclass(order=True)`", cells: ["comparison methods: fields compared **in declaration order**"] },
          { label: "`@dataclass(frozen=True)`", cells: ["immutable: assignment raises `FrozenInstanceError`; usable as a dict key"] },
          { label: "`asdict(obj)` / `replace(obj, x=5)`", cells: ["to a dictionary / a modified copy"] },
        ], note: "Still an ordinary class: it can have methods and properties." },
        {
          type: "example",
          example: {
            title: "Field order, unchecked hints and the mutable-default guard",
            lang: "python",
            code: "from dataclasses import dataclass\n\ntry:\n    @dataclass\n    class Wrong:\n        status: str = \"new\"\n        order_id: int\nexcept TypeError as e:\n    print(\"TypeError:\", e)\n\n@dataclass\nclass Order:\n    order_id: int\n    customer: str\n\nprint(Order(\"x\", 5))\ntry:\n    @dataclass\n    class Bad:\n        items: list = []\nexcept ValueError as e:\n    print(\"ValueError:\", e)",
            run: "cpython",
            output: { kind: "text", text: "TypeError: non-default argument 'order_id' follows default argument 'status'\nOrder(order_id='x', customer=5)\nValueError: mutable default <class 'list'> for field items is not allowed: use default_factory" },
            walkthrough: [
              { lines: [3, 9], md: "A field with a default before one without: refused when the class is defined." },
              { lines: [11, 16], md: "Type hints are not checked: `'x'` and `5` are accepted." },
              { lines: [17, 22], md: "A list default is rejected: use `field(default_factory=list)`." },
            ],
          },
        },
      ],
    },
    {
      id: "composition",
      heading: "Composition: has-a instead of is-a",
      kicker: "6",
      layout: "wide",
      covers: ["Composition: has-a instead of is-a"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Example 6: an Order has a Customer and has Lines",
            desc: "Order holds a Customer object and a list of Line objects. It computes total by summing each line's amount (price times qty) and reports its size with __len__. Customer and Line are separate small classes, not parents of Order.",
            provenance: "real",
            direction: "right",
            groups: [{ id: "lines", label: "order.lines (list)", tone: "definition", style: "dashed" }],
            nodes: [
              { id: "order", label: "Order", sub: "total = 18.0 · len = 2", tone: "result", shape: "service" },
              { id: "cust", label: "Customer", sub: "name='Ana', country='NO'" },
              { id: "l1", label: "Line pen", sub: "1.5 × 4 = 6.0", group: "lines" },
              { id: "l2", label: "Line book", sub: "12.0 × 1 = 12.0", group: "lines" },
            ],
            edges: [
              { from: "order", to: "cust", label: "has a", kind: "relates" },
              { from: "order", to: "l1", label: "has", kind: "relates" },
              { from: "order", to: "l2", label: "has", kind: "relates" },
            ],
            caption: "18.0, 2 and the first line are Example 6's printed output; line amounts follow from price × qty.",
          },
        },
        { type: "comparison", title: "Inheritance or composition?", columns: [{ title: "Inheritance" }, { title: "Composition" }], rows: [
          { label: "reads as", cells: ["\"is a\"", "\"has a\""] },
          { label: "use for", cells: ["a true specialisation with the **same interface**", "everything else"], verdict: "good" },
          { label: "flexibility", cells: ["deep chains are hard to follow: keep them shallow", "swap parts without a family tree of classes"] },
          { label: "counter-example", cells: ["`Stack(list)` exposes methods that break its rules", "a `Stack` that **has** a list"] },
        ] },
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
          left: { title: "\"A subclass copies the parent's code\"", tone: "warning", blocks: [{ type: "prose", md: "It finds the parent's methods by **lookup**: changing the parent changes every child that has not overridden the method. And forgetting `super().__init__(...)` leaves the parent's attributes unset." }] },
          right: { title: "Why it matters", tone: "result", blocks: [{ type: "prose", md: "Pipelines have families of similar things (sources, validators) that differ in one step. Inheritance shares the common part, dataclasses make record types cheap, composition keeps larger designs simple." }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: `class Child(Parent):
    def __init__(self, a, b):
        super().__init__(a)
        self.b = b

    def method(self):
        return super().method() + "!"`, annotations: [
          { line: 1, note: "inherits" },
          { line: 3, note: "parent's initialiser" },
          { line: 7, note: "extend the parent's version" },
        ] },
        { type: "code", lang: "python", code: `from dataclasses import dataclass, field

@dataclass(order=True, frozen=False)
class Row:
    key: str
    values: list = field(default_factory=list)` },
        { type: "table", columns: ["Name", "Meaning"], rows: [
          ["`class Child(Parent)`", "Inheritance."],
          ["`super()`", "Proxy for calling the parent's methods."],
          ["`isinstance(o, C)`, `issubclass(A, B)`", "Instance of a class or its subclasses; subclass test."],
          ["`Class.__mro__`", "Order in which classes are searched for methods."],
          ["`__str__`, `__repr__`", "Friendly text; debugging text."],
          ["`__eq__`, `__lt__`, `__len__`, `__add__`", "`==`, `<`, `len()`, `+`."],
          ["`@dataclass`", "Generates `__init__`, `__repr__`, `__eq__`."],
          ["`field(default_factory=list)`", "A fresh mutable default per object."],
          ["`dataclasses.asdict(obj)`, `replace(obj, f=v)`", "To dict; modified copy."],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: subclass and override, forgetting super().__init__",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: A subclass and an override", "Example 2: Forgetting super().__init__"],
      blocks: [
        { type: "code", lang: "python", code: `class Employee:
    def __init__(self, name, salary):
        self.name = name
        self.salary = salary

    def describe(self):
        return f"{self.name} earns {self.salary}"

class Manager(Employee):
    def __init__(self, name, salary, team):
        super().__init__(name, salary)
        self.team = team

    def describe(self):
        return super().describe() + f" and leads {len(self.team)} people"

e = Employee("Ana", 3000)
m = Manager("Bo", 5000, ["Ana", "Cy"])
print(e.describe())
print(m.describe())
print(isinstance(m, Employee), isinstance(e, Manager))
print([c.__name__ for c in Manager.__mro__])`, caption: "Example 1", annotations: [
          { line: 11, note: "parent sets `name` and `salary`" },
          { line: 15, note: "override that extends the parent's text" },
          { line: 21, note: "a manager is an employee, not the reverse" },
        ] },
        { type: "code", lang: "text", code: "Ana earns 3000\nBo earns 5000 and leads 2 people\nTrue False\n['Manager', 'Employee', 'object']", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `class Base:
    def __init__(self, name):
        self.name = name

    def hello(self):
        return "hello " + self.name

class Broken(Base):
    def __init__(self, name, extra):
        self.extra = extra

class Fixed(Base):
    def __init__(self, name, extra):
        super().__init__(name)
        self.extra = extra

try:
    Broken("a", 1).hello()
except AttributeError as error:
    print("AttributeError:", error)
print(Fixed("a", 1).hello())`, caption: "Example 2", annotations: [
          { line: 10, note: "no `super().__init__`: `name` never set" },
          { line: 14, note: "the fix" },
        ] },
        { type: "code", lang: "text", code: "AttributeError: 'Broken' object has no attribute 'name'\nhello a", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: dunder methods, a dataclass",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: Dunder methods", "Example 4: A dataclass"],
      blocks: [
        { type: "code", lang: "python", code: `class Money:
    def __init__(self, amount):
        self.amount = amount

    def __eq__(self, other):
        if not isinstance(other, Money):
            return NotImplemented
        return self.amount == other.amount

    def __lt__(self, other):
        return self.amount < other.amount

    def __add__(self, other):
        return Money(self.amount + other.amount)

    def __str__(self):
        return f"\${self.amount:.2f}"

    def __repr__(self):
        return f"Money({self.amount})"

a, b = Money(5), Money(12.5)
print(a + b)
print(a == Money(5), a == 5, a < b)
print(sorted([b, a, Money(1)]))
print(max(a, b))`, caption: "Example 3", annotations: [
          { line: 7, note: "unknown type: let Python try the other side" },
          { line: 10, note: "all `sorted` needs" },
          { line: 23, note: "`+` uses `__add__`; `print` uses `__str__`" },
          { line: 25, note: "a list shows each item's `__repr__`" },
        ] },
        { type: "code", lang: "text", code: "$17.50\nTrue False True\n[Money(1), Money(5), Money(12.5)]\n$12.50", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `from dataclasses import dataclass, field, asdict, replace

@dataclass
class Order:
    order_id: int
    customer: str
    status: str = "new"
    tags: list = field(default_factory=list)

o1 = Order(1, "Ana")
o2 = Order(2, "Bo", "paid", ["vip"])
o1.tags.append("gift")
print(o1)
print(o2.tags, Order(2, "Bo").tags)
print(o1 == Order(1, "Ana", "new", ["gift"]))
print(asdict(o2))
print(replace(o2, status="shipped"))`, caption: "Example 4", annotations: [
          { line: 8, note: "own list per object" },
          { line: 14, note: "a new `Order` still gets an empty list" },
          { line: 15, note: "generated `__eq__`: field by field" },
        ] },
        { type: "code", lang: "text", code: "Order(order_id=1, customer='Ana', status='new', tags=['gift'])\n['vip'] []\nTrue\n{'order_id': 2, 'customer': 'Bo', 'status': 'paid', 'tags': ['vip']}\nOrder(order_id=2, customer='Bo', status='shipped', tags=['vip'])", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: ordering and frozen, composition",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 5: Ordering and frozen dataclasses", "Example 6: Composition in a small domain model"],
      blocks: [
        { type: "code", lang: "python", code: `from dataclasses import dataclass, field, FrozenInstanceError

@dataclass(order=True, frozen=True)
class Version:
    major: int
    minor: int = 0

versions = [Version(2, 1), Version(1, 9), Version(2, 0)]
print(sorted(versions))
print(Version(1, 9) < Version(2))
seen = {Version(1, 0): "first"}
print(seen[Version(1, 0)])
try:
    versions[0].major = 5
except FrozenInstanceError:
    print("frozen")
try:
    @dataclass
    class Bad:
        items: list = []
except ValueError as error:
    print("ValueError")`, caption: "Example 5", annotations: [
          { line: 9, note: "compared field by field: major, then minor" },
          { line: 11, note: "frozen: hashable, so a valid dict key" },
          { line: 14, note: "assignment refused" },
          { line: 19, note: "rejected when the class is defined" },
        ] },
        { type: "code", lang: "text", code: "[Version(major=1, minor=9), Version(major=2, minor=0), Version(major=2, minor=1)]\nTrue\nfirst\nfrozen\nValueError", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `from dataclasses import dataclass, field

@dataclass
class Line:
    sku: str
    price: float
    qty: int = 1

    @property
    def amount(self):
        return self.price * self.qty

@dataclass
class Customer:
    name: str
    country: str

@dataclass
class Order:
    customer: Customer
    lines: list = field(default_factory=list)

    def add(self, sku, price, qty=1):
        self.lines.append(Line(sku, price, qty))

    @property
    def total(self):
        return sum(line.amount for line in self.lines)

    def __len__(self):
        return len(self.lines)

order = Order(Customer("Ana", "NO"))
order.add("pen", 1.5, 4)
order.add("book", 12.0)
print(len(order), order.total)
print(order.customer.name, order.lines[0])`, caption: "Example 6", annotations: [
          { line: 20, note: "has a Customer" },
          { line: 21, note: "has Lines" },
          { line: 27, note: "total built from the parts" },
          { line: 30, note: "`len(order)` works" },
        ] },
        { type: "code", lang: "text", code: "2 18.0\nAna Line(sku='pen', price=1.5, qty=4)", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "12",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Designs at work", columns: [{ title: "Tool" }, { title: "Job" }], rows: [
          { label: "Families of sources or validators", cells: ["`Source` base + `CsvSource`, `JsonSource` (Examples 1, 2)", "shared surrounding pipeline code"] },
          { label: "Record types", cells: ["dataclasses (Example 4)", "rows and API payloads: defaults, readable output, test equality, `asdict` for JSON"] },
          { label: "Sortable domain values", cells: ["ordering dunders, `order=True` (Examples 3, 5)", "money, versions, keys compare correctly, not as raw strings"] },
          { label: "Modelling an order or run", cells: ["composition (Example 6)", "configuration and results organised"] },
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
            "overriding `__init__` without `super().__init__()`",
            "`super().__init__(self, ...)`",
            "`items: list = []` in a dataclass",
            "default field before a non-default one",
            "`__eq__` without `__hash__`, used as a key",
            "`Stack(list)` to share code",
            "trusting type hints to be checked",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "call `super().__init__(...)` first",
            "`super()` supplies `self`",
            "`field(default_factory=list)`",
            "non-defaults first",
            "a frozen dataclass",
            "composition: a `Stack` has a list",
            "validate explicitly if it matters",
          ] }] },
        },
        {
          type: "example",
          example: {
            title: "Passing self to super().__init__, run",
            lang: "python",
            code: "class Base:\n    def __init__(self, name):\n        self.name = name\n\nclass Child(Base):\n    def __init__(self, name):\n        super().__init__(self, name)\n\ntry:\n    Child(\"a\")\nexcept TypeError as e:\n    print(\"TypeError:\", e)",
            run: "cpython",
            output: { kind: "text", text: "TypeError: Base.__init__() takes 2 positional arguments but 3 were given" },
            walkthrough: [{ lines: [7, 7], md: "`super()` already supplies `self`, so the extra one shifts the arguments." }],
          },
        },
        { type: "glossary", items: [
          { term: "Inherit", md: "`class Child(Parent):`, `super().__init__(...)`, `super().method()`" },
          { term: "Check", md: "`isinstance(obj, Parent)` is `True` for children; `Child.__mro__` lists the search order" },
          { term: "Dunders", md: "`__eq__`, `__lt__`, `__add__`, `__len__`, `__str__`, `__repr__`" },
          { term: "Dataclass", md: "`@dataclass`, `field(default_factory=list)`, `@dataclass(order=True, frozen=True)`, `asdict`, `replace`" },
          { term: "Design", md: "\"is a\" is inheritance; \"has a\" is composition" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 26 preview",
      kicker: "14",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Dataclass", md: "`Reading`: `sensor: str`, `value: float`, `tags: list` (new empty list by default), sortable by value." },
          { title: "Helper", md: "A plain function: list of readings in, sensor name of the maximum out." },
          { title: "Inheritance", md: "`Shape.area()` returns 0; `Circle` overrides it using the radius." },
          { title: "Check", md: "`round(Circle(2).area(), 2)` is `12.57`; `sorted([Reading(\"a\", 3.0), Reading(\"b\", 1.0)])[0].sensor` is `b`." },
        ] },
        {
          type: "example",
          example: {
            title: "Hint: order=True compares fields in declaration order",
            lang: "python",
            code: "from dataclasses import dataclass, field\n\n@dataclass(order=True)\nclass ByAllFields:\n    sensor: str\n    value: float\n\n@dataclass(order=True)\nclass ByValue:\n    sensor: str = field(compare=False)\n    value: float\n    tags: list = field(default_factory=list, compare=False)\n\nprint(sorted([ByAllFields(\"a\", 3.0), ByAllFields(\"b\", 1.0)])[0].sensor)\nprint(sorted([ByValue(\"a\", 3.0), ByValue(\"b\", 1.0)])[0].sensor)",
            run: "cpython",
            output: { kind: "text", text: "a\nb" },
            walkthrough: [
              { lines: [3, 6], md: "With `sensor` declared first, sorting compares sensors first: `a` comes first." },
              { lines: [8, 12], md: "`field(compare=False)` leaves only `value` in the comparison, which the task's check expects." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Before Day 26 (iterators and generators)", md: "Call `iter([1, 2, 3])`, then `next()` on it four times. Watch what the fourth call does." },
      ],
    },
  ],
  takeaways: [
    "A subclass inherits by lookup along `__mro__`, overrides what differs and calls the parent with `super()`.",
    "Override `__init__` only together with `super().__init__(...)`; `super()` supplies `self`.",
    "Dunders make objects work with `==`, `<`, `+`, `len()` and `print`; return `NotImplemented` for unknown types.",
    "`@dataclass` writes `__init__`, `__repr__`, `__eq__`; `default_factory` for mutable defaults.",
    "`order=True` compares fields in declaration order; `frozen=True` makes objects immutable and hashable.",
    "Prefer composition (\"has a\") unless the relationship is truly \"is a\".",
  ],
});
