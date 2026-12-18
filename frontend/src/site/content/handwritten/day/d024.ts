import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d024.md (Daily day 24). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d024",
  sourceHash: "6cdb98474b6d",
  title: "Day 24: Classes and objects: __init__, self, attributes and encapsulation",
  summary: "A class is a template and an object is one instance of it: calling the class runs __init__ to set instance attributes on self, methods receive the object as self, class attributes are shared by every object, __repr__ makes objects print readably, and properties keep data behind validation.",
  author: "F5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["encapsulation / diagram (flow with `acct.balance = value` and `@property getter`), edge `get -> store` labelled \"returns _balance\" | wrong: the arrow points from the getter into the storage node, so the value appears to flow into `_balance` | right: reverse it to `store -> get` (\"returns _balance\") or relabel it \"reads self._balance\".", "Source issue for the lead: Example 5 prose names the read-only property `is_overdrawn`, the code defines `is_empty`; the note avoids the name.", "Nit: misconception example `Cart.add is type(a).add` is trivially True.", "Checked: all 15 fences verbatim; annotation, trace and walkthrough lines checked by script.", "Visual: preview build (VITE_DF_DUAL_PREVIEW=1) scanned at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no overflow, switcher present, no clipped or overlapping SVG text, axe contrast clean; every diagram screenshotted (docs/dual-format/qa/screens/H5r); PDF renders, every heading present, no out-of-page text or overlaps.", "X2: fixed encapsulation diagram: getter edge now runs _balance -> getter (data flow direction).", "HP1 re-check: encapsulation flow edge now runs self._balance -> acct.balance getter ('returns _balance'), the data-flow direction. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Define a class with `class`, create objects from it, and explain class vs object.",
          "Write an `__init__` that sets attributes, and use `self` correctly in methods.",
          "Distinguish instance attributes from class attributes and know when to use each.",
          "Add methods that read and change state; return readable text with `__repr__`.",
          "Apply encapsulation: naming conventions, properties and validation.",
        ] },
      ],
    },
    {
      id: "why-classes",
      heading: "Why classes",
      kicker: "2",
      covers: ["Understand", "Why classes"],
      blocks: [
        {
          type: "compare",
          left: { title: "So far: separate", tone: "graphite", blocks: [{ type: "prose", md: "A dictionary holds an order; a function totals it. As programs grow, which function belongs to which data?" }] },
          right: { title: "OOP: bundled", tone: "result", blocks: [{ type: "prose", md: "**Object-oriented programming** bundles data and the operations on it together." }] },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One class, many objects",
            desc: "The class Customer describes that a customer has a name and a balance and can pay or receive money. Customer(\"Ana\") and Customer(\"Bo\") are two separate objects made from that template, each with its own data.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "cls", label: "class Customer", sub: "has: name, balance · does: pay, receive", tone: "definition", shape: "service" },
              { id: "ana", label: "Customer(\"Ana\")", sub: "its own name and balance", tone: "result", shape: "pill" },
              { id: "bo", label: "Customer(\"Bo\")", sub: "its own name and balance", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "cls", to: "ana", label: "instance" },
              { from: "cls", to: "bo", label: "instance" },
            ],
          },
        },
        { type: "glossary", items: [
          { term: "class", md: "a template: what a kind of thing **has** and **does**" },
          { term: "object / instance", md: "one concrete thing made from it; every `str`, `list`, `date` is one" },
          { term: "attribute", md: "data stored on the object" },
          { term: "method", md: "a function that belongs to the object" },
        ] },
        { type: "callout", tone: "tip", title: "Analogy", md: "A class is the architect's **plan** for a house; objects are the **houses** built from it. Same layout, but each has its own paint colour and its own people." },
      ],
    },
    {
      id: "defining-creating",
      heading: "Defining a class and creating objects",
      kicker: "3",
      covers: ["Defining a class and creating objects"],
      blocks: [
        { type: "code", lang: "python", code: "class Customer:\n    def __init__(self, name, balance=0):\n        self.name = name\n        self.balance = balance", caption: "From the lesson.", annotations: [
          { line: 2, note: "`__init__`: the **initializer** (a dunder method); `self` is the new object" },
          { line: 3, note: "`self.name = ...` creates an **instance attribute**" },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "What ana = Customer(\"Ana\", 100) does",
            desc: "Calling the class like a function creates a new empty object. Python runs __init__ with that object as self and the arguments Ana and 100. __init__ stores name and balance on the object. The object is returned and bound to the name ana.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "call", label: "Customer(\"Ana\", 100)", shape: "pill" },
              { id: "new", label: "new object", sub: "empty" },
              { id: "init", label: "__init__(self, \"Ana\", 100)", sub: "self = the new object", tone: "definition" },
              { id: "obj", label: "object", sub: "name='Ana', balance=100", tone: "result", shape: "db" },
              { id: "name", label: "ana", sub: "name bound to it", shape: "pill" },
            ],
            edges: [
              { from: "call", to: "new", label: "create" },
              { from: "new", to: "init", label: "run" },
              { from: "init", to: "obj", label: "self.name, self.balance" },
              { from: "name", to: "obj", label: "refers to" },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "Forgetting `self.`", md: "`name = name` inside `__init__` makes a plain **local variable** that vanishes when `__init__` ends; later `ana.name` raises `AttributeError`." },
      ],
    },
    {
      id: "methods",
      heading: "Methods",
      kicker: "4",
      covers: ["Methods"],
      blocks: [
        { type: "callout", tone: "definition", title: "Method", md: "A function defined inside a class that works on an object: `def pay(self, amount):` reads or changes `self.balance`. It may return a value or modify `self`. The **state** of an object is its attribute values at a moment; methods are the controlled way to change it." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "ana.pay(30) passes ana as self automatically",
            desc: "The call ana.pay(30) is the same as Customer.pay(ana, 30): Python looks up pay on the class and passes the object as the first argument self, so a method defined with two parameters is called with one argument. Only ana's balance changes.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "call", label: "ana.pay(30)", sub: "one argument", shape: "pill" },
              { id: "same", label: "Customer.pay(ana, 30)", sub: "what Python runs", tone: "definition" },
              { id: "body", label: "self.balance -= amount", sub: "self is ana, amount is 30" },
              { id: "state", label: "ana's balance changes", sub: "bo untouched", tone: "result" },
            ],
            edges: [
              { from: "call", to: "same", label: "equivalent" },
              { from: "same", to: "body" },
              { from: "body", to: "state" },
            ],
            caption: "Example 2 runs both spellings: `ana.pay(30)` and `Customer.pay(ana, 10)`.",
          },
        },
      ],
    },
    {
      id: "instance-vs-class",
      heading: "Instance versus class attributes",
      kicker: "5",
      layout: "wide",
      covers: ["Instance versus class attributes"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Attribute lookup: the object first, then its class",
            desc: "After a.currency = \"USD\" in Example 3, object a has its own currency attribute USD that hides the class value. Object b has no currency of its own, so reading b.currency finds the class attribute on Product, which is EUR and later GBP. count lives only on the class.",
            provenance: "real",
            direction: "right",
            groups: [
              { id: "cls", label: "class Product (shared)", tone: "definition", style: "solid" },
              { id: "oa", label: "object a: vars(a)", tone: "result", style: "dashed" },
              { id: "ob", label: "object b: vars(b)", tone: "result", style: "dashed" },
            ],
            nodes: [
              { id: "ccur", label: "currency", sub: "\"EUR\", later \"GBP\"", group: "cls" },
              { id: "ccount", label: "count", sub: "2", group: "cls" },
              { id: "aname", label: "name, price", sub: "\"pen\", 2", group: "oa" },
              { id: "acur", label: "currency", sub: "\"USD\" (own copy)", tone: "warning", group: "oa" },
              { id: "bname", label: "name, price", sub: "\"book\", 12", group: "ob" },
            ],
            edges: [
              { from: "bname", to: "ccur", label: "b.currency: not on b, found on class", style: "dashed" },
              { from: "acur", to: "ccur", label: "hides", style: "dotted" },
            ],
            caption: "Values from Example 3's printed output: `\"currency\" in vars(a)` is `True`, in `vars(b)` `False`.",
          },
        },
        { type: "comparison", title: "Which kind?", columns: [{ title: "Instance attribute" }, { title: "Class attribute" }], rows: [
          { label: "defined", cells: ["on `self`, usually in `__init__`", "in the class body, outside any method"] },
          { label: "belongs to", cells: ["one object", "every object of the class"] },
          { label: "suits", cells: ["per-object data: name, balance", "constants and counters: `currency = \"EUR\"`"] },
          { label: "`ana.currency = \"USD\"`", cells: ["creates one on `ana` only", "class value and other objects unchanged"] },
        ] },
      ],
    },
    {
      id: "repr",
      heading: "Readable output with __repr__",
      kicker: "6",
      covers: ["Readable output with `__repr__`"],
      blocks: [
        {
          type: "compare",
          left: { title: "No `__repr__`", tone: "warning", blocks: [{ type: "prose", md: "`<__main__.Customer object at 0x7f...>`: tells you nothing." }] },
          right: { title: "With `__repr__`", tone: "result", blocks: [{ type: "code", lang: "python", code: "return f\"Customer({self.name!r}, {self.balance})\"" }, { type: "prose", md: "Looks like the code that would create the object." }] },
        },
        { type: "bullets", style: "arrow", items: [
          "`__repr__` must **return a string**.",
          "`print` and the REPL use it when no `__str__` exists; `__str__` is for friendlier text.",
          "`!r` inserts the quoted representation: `'Ana'`.",
        ] },
      ],
    },
    {
      id: "encapsulation",
      heading: "Encapsulation",
      kicker: "7",
      covers: ["Encapsulation"],
      blocks: [
        { type: "callout", tone: "definition", title: "Encapsulation", md: "Keep an object's data **behind its methods** so other code cannot put it into an invalid state (a negative balance). Python does not enforce privacy; it uses conventions." },
        { type: "comparison", title: "Conventions and tools", columns: [{ title: "Means" }], rows: [
          { label: "`_balance`", cells: ["internal: do not touch from outside"] },
          { label: "`__balance`", cells: ["goes further: the name is **mangled**"] },
          { label: "`@property`", cells: ["a method used like an attribute: `acct.balance` calls it"] },
          { label: "`@balance.setter`", cells: ["validates before storing; callers still write `acct.balance = 50`"] },
        ], note: "The `@name` decorator syntax is explained on Day 27: for now, a label that turns a method into a property." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "acct.balance = value goes through the setter",
            desc: "Assigning to acct.balance calls the setter. If the value is negative it raises ValueError and nothing is stored; otherwise it stores the value in _balance. Reading acct.balance calls the getter, which returns _balance.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "set", label: "acct.balance = value", shape: "pill" },
              { id: "chk", label: "value < 0?", sub: "@balance.setter", shape: "diamond" },
              { id: "err", label: "ValueError", sub: "nothing stored (Day 21)", tone: "warning", shape: "note" },
              { id: "store", label: "self._balance = value", tone: "result", shape: "db" },
              { id: "get", label: "acct.balance", sub: "@property getter", tone: "definition", shape: "pill" },
            ],
            edges: [
              { from: "set", to: "chk" },
              { from: "chk", to: "err", label: "yes" },
              { from: "chk", to: "store", label: "no" },
              { from: "store", to: "get", label: "returns _balance", style: "dashed" },
            ],
            caption: "Example 5: `acct.balance = -5` is rejected and the balance stays 50.",
          },
        },
      ],
    },
    {
      id: "misconception",
      heading: "Common misconception: shared code, shared lists",
      kicker: "8",
      covers: ["Common misconception"],
      blocks: [
        { type: "callout", tone: "warning", title: "Two misconceptions", md: "Objects do **not** get their own copy of the code: all share the class's methods; only instance data is separate. And a list in the class body (`items = []`) is **shared** by every object. Create mutable per-object data in `__init__`." },
        {
          type: "example",
          example: {
            title: "A class-body list is shared; an __init__ list is not",
            lang: "python",
            code: "class Cart:\n    items = []\n\n    def add(self, item):\n        self.items.append(item)\n\nclass SafeCart:\n    def __init__(self):\n        self.items = []\n\n    def add(self, item):\n        self.items.append(item)\n\na, b = Cart(), Cart()\na.add(\"pen\")\nprint(a.items, b.items, a.items is b.items)\nc, d = SafeCart(), SafeCart()\nc.add(\"pen\")\nprint(c.items, d.items)\nprint(Cart.add is type(a).add, a.add.__func__ is b.add.__func__)",
            run: "cpython",
            output: { kind: "text", text: "['pen'] ['pen'] True\n['pen'] []\nTrue True" },
            walkthrough: [
              { lines: [14, 16], md: "Appending through `a` shows up in `b`: one list on the class." },
              { lines: [17, 19], md: "Created in `__init__`: one list per object." },
              { lines: [20, 20], md: "Both objects use the very same function for `add`: code is shared." },
            ],
          },
        },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "9",
      covers: ["Why it matters"],
      blocks: [
        { type: "callout", tone: "result", title: "State plus operations", md: "Pipelines grow into many steps that share state: a connection, a batch of rows, a run summary. Classes keep state and operations together, and pandas and SQLAlchemy are full of classes whose objects you create and call methods on." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "10",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: `class ClassName:
    shared = "value"            # class attribute

    def __init__(self, arg):
        self.arg = arg          # instance attribute

    def method(self, x):
        return self.arg + x

    def __repr__(self):
        return f"ClassName({self.arg!r})"

obj = ClassName(5)
obj.method(2)`, annotations: [
          { line: 13, note: "calling the class creates `obj`" },
          { line: 14, note: "`obj` passed as `self`" },
        ] },
        { type: "code", lang: "python", code: `class Account:
    def __init__(self, balance):
        self._balance = balance

    @property
    def balance(self):
        return self._balance`, caption: "A property gives read access through a method; a setter would add validation." },
        { type: "table", columns: ["Name", "Meaning"], rows: [
          ["`class Name:`", "Defines a class."],
          ["`Name(args)`", "Creates an object and runs `__init__`."],
          ["`self`", "The object a method is working on."],
          ["`obj.attr` / `obj.attr = v`", "Read / set an attribute."],
          ["`__init__(self, ...)`", "Sets up a new object."],
          ["`__repr__(self)`", "Text shown by `print` and the REPL."],
          ["`_name`", "Convention: internal, not for outside use."],
          ["`@property`", "Makes a method readable like an attribute."],
          ["`isinstance(obj, Name)`", "`True` when `obj` was made from the class."],
          ["`vars(obj)`", "Dictionary of an object's instance attributes."],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: the first class, methods and self",
      kicker: "11",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: The first class", "Example 2: Methods and self"],
      blocks: [
        { type: "code", lang: "python", code: `class Customer:
    def __init__(self, name, balance=0):
        self.name = name
        self.balance = balance

ana = Customer("Ana", 100)
bo = Customer("Bo")
print(ana.name, ana.balance)
print(bo.name, bo.balance)
bo.balance = 25
print(ana.balance, bo.balance)
print(type(ana).__name__, isinstance(ana, Customer))
print(vars(bo))`, caption: "Example 1", annotations: [
          { line: 7, note: "default `balance=0`" },
          { line: 10, note: "changes `bo` only" },
          { line: 13, note: "the data lives on each object" },
        ] },
        { type: "code", lang: "text", code: "Ana 100\nBo 0\n100 25\nCustomer True\n{'name': 'Bo', 'balance': 25}", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `class Customer:
    def __init__(self, name, balance=0):
        self.name = name
        self.balance = balance

    def receive(self, amount):
        self.balance += amount

    def pay(self, amount):
        self.balance -= amount

    def summary(self):
        return f"{self.name}: {self.balance}"

ana = Customer("Ana", 100)
ana.pay(30)
ana.receive(5)
print(ana.summary())
Customer.pay(ana, 10)
print(ana.summary())`, caption: "Example 2", annotations: [
          { line: 16, note: "one argument; `self` is passed for you" },
          { line: 18, note: "100 - 30 + 5 = 75" },
          { line: 19, note: "function-style call: same thing" },
        ] },
        { type: "code", lang: "text", code: "Ana: 75\nAna: 65", caption: "Output shown in the lesson." },
        {
          type: "trace",
          code: "ana = Customer(\"Ana\", 100)\nana.pay(30)\nana.receive(5)\nCustomer.pay(ana, 10)",
          steps: [
            { line: 1, vars: { "ana.balance": "100" }, note: "`__init__` sets the starting state." },
            { line: 2, vars: { "ana.balance": "70" }, note: "`self` is `ana`, `amount` is 30." },
            { line: 3, vars: { "ana.balance": "75" }, note: "First `summary()`: `Ana: 75`." },
            { line: 4, vars: { "ana.balance": "65" }, note: "Explicit `self`: `Ana: 65`." },
          ],
          caption: "State of `ana` after each call in Example 2; 75 and 65 are the lesson's printed output, 70 follows from 100 - 30.",
        },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: class vs instance attributes, __repr__",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 3: Class attributes versus instance attributes", "Example 4: Readable objects with __repr__"],
      blocks: [
        { type: "code", lang: "python", code: `class Product:
    currency = "EUR"
    count = 0

    def __init__(self, name, price):
        self.name = name
        self.price = price
        Product.count += 1

a = Product("pen", 2)
b = Product("book", 12)
print(a.currency, b.currency, Product.count)
a.currency = "USD"
print(a.currency, b.currency, Product.currency)
Product.currency = "GBP"
print(a.currency, b.currency)
print("currency" in vars(a), "currency" in vars(b))`, caption: "Example 3", annotations: [
          { line: 8, note: "counter on the class" },
          { line: 13, note: "creates an instance attribute on `a` only" },
          { line: 15, note: "affects every object without its own value" },
        ] },
        { type: "code", lang: "text", code: "EUR EUR 2\nUSD EUR EUR\nUSD GBP\nTrue False", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `class Point:
    def __init__(self, x, y):
        self.x = x
        self.y = y

    def __repr__(self):
        return f"Point({self.x!r}, {self.y!r})"

    def distance_to(self, other):
        return ((self.x - other.x) ** 2 + (self.y - other.y) ** 2) ** 0.5

p = Point(0, 0)
q = Point(3, 4)
print(p)
print([p, q])
print(p.distance_to(q))`, caption: "Example 4", annotations: [
          { line: 7, note: "text that looks like the constructor call" },
          { line: 9, note: "a method taking another object" },
          { line: 15, note: "lists of objects become readable" },
        ] },
        { type: "code", lang: "text", code: "Point(0, 0)\n[Point(0, 0), Point(3, 4)]\n5.0", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: a property, a realistic class",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 5: Encapsulation with a property", "Example 6: A small realistic class"],
      blocks: [
        { type: "code", lang: "python", code: `class Account:
    def __init__(self, balance=0):
        self.balance = balance

    @property
    def balance(self):
        return self._balance

    @balance.setter
    def balance(self, value):
        if value < 0:
            raise ValueError("balance cannot be negative")
        self._balance = value

    @property
    def is_empty(self):
        return self._balance == 0

acct = Account(20)
acct.balance = 50
print(acct.balance, acct.is_empty)
try:
    acct.balance = -5
except ValueError as error:
    print("rejected:", error)
print(acct.balance)`, caption: "Example 5", annotations: [
          { line: 3, note: "even `__init__` goes through the setter" },
          { line: 11, note: "validation before storing" },
          { line: 15, note: "read-only property computed from state" },
          { line: 26, note: "still 50: the bad value never landed" },
        ] },
        { type: "code", lang: "text", code: "50 False\nrejected: balance cannot be negative\n50", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `class BatchStats:
    def __init__(self, name):
        self.name = name
        self.ok = 0
        self.bad_rows = []

    def record(self, row_number, is_valid):
        if is_valid:
            self.ok += 1
        else:
            self.bad_rows.append(row_number)

    @property
    def total(self):
        return self.ok + len(self.bad_rows)

    def report(self):
        rate = 100 * self.ok / self.total if self.total else 0
        return f"{self.name}: {self.ok}/{self.total} ok ({rate:.1f}%), bad rows {self.bad_rows}"

stats = BatchStats("orders")
for number, value in enumerate(["12", "x", "7", "", "40"], start=1):
    stats.record(number, value.isdigit())
print(stats.report())
other = BatchStats("empty")
print(other.report())`, caption: "Example 6", annotations: [
          { line: 5, note: "mutable state created per object in `__init__`" },
          { line: 18, note: "guard against dividing by zero" },
          { line: 22, note: "the main loop stays short" },
        ] },
        { type: "code", lang: "text", code: "orders: 3/5 ok (60.0%), bad rows [2, 4]\nempty: 0/0 ok (0.0%), bad rows []", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Classes at work", columns: [{ title: "Pattern" }, { title: "Benefit" }], rows: [
          { label: "Pipeline state", cells: ["`BatchStats` (Example 6)", "counts, errors, timings in one object instead of loose variables"] },
          { label: "Wrapping a resource", cells: ["`Database`, `ApiClient`: connection in `__init__`, methods like `fetch()`", "how most libraries are used"] },
          { label: "Validated records", cells: ["property setters (Example 5)", "bad data caught at assignment"] },
          { label: "Reading libraries", cells: ["`df.shape` attribute, `df.head()` method", "reading classes is reading documentation"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "15",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "`def method():` without `self`",
            "`name = name` in `__init__`",
            "`items = []` in the class body",
            "`acct.is_empty` for a normal method",
            "printing an address",
            "`obj.currency = ...` expecting all objects to change",
            "`return` a value from `__init__`",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`self` first in every method",
            "`self.name = name`",
            "create mutable data in `__init__`",
            "call it: `acct.is_empty()` (or make it a property)",
            "define `__repr__`",
            "set it on the class: `Product.currency = ...`",
            "`__init__` returns `None`",
          ] }] },
        },
        {
          type: "example",
          example: {
            title: "Three of the mistakes, run",
            lang: "python",
            code: "class Broken:\n    def __init__(self, name):\n        name = name\n\n    def hello():\n        return \"hi\"\n\nx = Broken(\"Ana\")\nprint(vars(x))\ntry:\n    x.name\nexcept AttributeError as e:\n    print(\"AttributeError:\", e)\ntry:\n    x.hello()\nexcept TypeError as e:\n    print(\"TypeError:\", e)\n\nclass Bad:\n    def __init__(self):\n        return 5\ntry:\n    Bad()\nexcept TypeError as e:\n    print(\"TypeError:\", e)",
            run: "cpython",
            output: { kind: "text", text: "{}\nAttributeError: 'Broken' object has no attribute 'name'\nTypeError: Broken.hello() takes 0 positional arguments but 1 was given\nTypeError: __init__() should return None, not 'int'" },
            walkthrough: [
              { lines: [3, 13], md: "No `self.`: nothing stored, so `x.name` fails." },
              { lines: [5, 17], md: "No `self` parameter, but Python still passes the object." },
              { lines: [19, 25], md: "`__init__` must return `None`." },
            ],
          },
        },
        { type: "glossary", items: [
          { term: "Define", md: "`class Name:` then `def __init__(self, ...):` and `self.attr = value`" },
          { term: "Use", md: "`obj = Name(args)`; `obj.method(args)` passes `obj` as `self`" },
          { term: "Attributes", md: "class body: shared; on `self`: per object" },
          { term: "Extras", md: "`__repr__` returns a string; `_name` internal; `@property` reads like an attribute" },
          { term: "Inspect", md: "`isinstance(obj, Name)`, `vars(obj)`" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 25 preview",
      kicker: "16",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Class", md: "`Rectangle`: `width`, `height` in `__init__`; `area()`; `scale(factor)`; read-only property `is_square`; `__repr__` like `Rectangle(3, 4)`." },
          { title: "Run", md: "`Rectangle(3, 4)`, scale by 2, print it, its area and `is_square`." },
          { title: "Check", md: "`Rectangle(6, 8)`, `48`, `False`." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 25 (inheritance)", md: "Picture a `Square` that behaves like a rectangle with equal sides: what would you copy, and what could you reuse?" },
      ],
    },
  ],
  takeaways: [
    "A class is a template; an object is one instance created by calling the class.",
    "`__init__` sets up attributes on `self`; `obj.method(x)` is `Class.method(obj, x)`.",
    "Instance attributes belong to one object; class attributes are shared, and lookup checks the object first.",
    "Create mutable per-object data (lists) in `__init__`, never in the class body.",
    "Define `__repr__` so objects print readably.",
    "Encapsulate with `_name` and `@property` setters that validate before storing.",
  ],
});
