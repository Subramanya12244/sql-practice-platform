import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/python/python-oop.md (/notes/python-oop). Converter D2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:python-oop",
  sourceHash: "46183f571b7f",
  title: "Classes and objects: state, behaviour, interfaces",
  summary: "Classes bundle data and methods; attribute lookup walks instance, class and the MRO; dataclasses generate record boilerplate; an abstract Extractor interface with swappable subclasses and callable step objects keep a pipeline testable, favouring composition over deep inheritance.",
  author: "D2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["Content FAIL 1 (section 'mistakes', example 'Dataclasses reject mutable defaults; exercises 1 and 3', last walkthrough step): lines [21, 27] end on the blank line 27, and the step text says `o.is_large`. The property is read on line 28, `print(Order(1500.0).is_large, Order(20.0).is_large)`. Right: lines [21, 28], and quote `Order(1500.0).is_large` (no `o` exists in this example).", "Content FAIL 2 (section 'big-idea', concept map 'One class, many instances, each with its own state'): the node is labelled `o1` and the caption says '`o1` is the order built in the executed example of section 4', but that example names it `o` (`o = Order(10248, \"VINET\", date(1996, 7, 4), 440.0)`). Right: label the node `o` (and the second instance something else), or reword the caption.", "Content checks otherwise passed: sourceHash matches; source read side by side; source code blocks 0, 1, 2, 4 verbatim (Mermaid index 3 redrawn with the same 5 nodes and 4 edges); 5 cpython examples run with .venv-daily and match byte for byte; MRO flow (instance -> Child -> Base -> object -> AttributeError) matches the executed `Child.__mro__`; the shared class-attribute diagram matches `[1] True`; syntax annotations and the other walkthrough line refs checked; exercises, interview answers and Quick revision (takeaways, 6/6) match the source.", "Visual (H3r): preview build dist-site-h3r, e2e/dual-qa-h3r.spec.ts at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no horizontal overflow, format switcher present, one h1 and no skipped heading levels, every diagram SVG non-empty, no clipped or overlapping SVG text, axe colour contrast clean. Mobile-dark screenshots of every figure read (docs/dual-format/qa/screens/H3r/). Rule 9 checked: edge directions, node meanings and walkthrough/annotation line refs match the code. PDF (src/test/dualQaPdfH3.test.ts, h3-pdf.json): renders, every heading present, nothing outside the page, no blank page.", "X3: fixed mistakes last walkthrough to lines [21, 28] quoting Order(1500.0).is_large; big-idea concept map node and caption renamed o1 to o (second instance labelled \"another order\").", "HP1 re-check: last mistakes walkthrough is lines [21, 28] quoting Order(1500.0).is_large (line 28 verified); big-idea node is 'o' (second 'another order'), caption matches the section 4 example. Gate npx vitest run src/test/handwrittenNotes.test.ts green for this note. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "prose", md: "Scripts start as functions. As a pipeline grows you need **several sources that behave the same way**, records with **typed fields**, and steps that **share configuration**. Classes group that state and behaviour." },
        {
          type: "glossary",
          items: [
            { term: "class", md: "Defines a type: its data (**attributes**) and behaviour (**methods**).", tone: "definition" },
            { term: "object", md: "An **instance** of a class." },
            { term: "inheritance", md: "A subclass **reuses and overrides** a parent class.", tone: "advanced" },
            { term: "dataclass", md: "Generates `__init__`, `__repr__` and `__eq__` from type-annotated fields.", tone: "result" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "One class, many instances, each with its own state",
            desc: "The class Order is the blueprint: field names and methods. Calling Order(...) twice creates two instance objects, each holding its own order_id and amount, while both share the class's methods.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "cls", label: "class Order", sub: "fields + methods (shared)", tone: "definition" },
              { id: "o1", label: "o", sub: "order_id=10248, amount=440.0", shape: "pill" },
              { id: "o2", label: "another order", sub: "its own order_id, amount ...", shape: "pill" },
            ],
            edges: [
              { from: "cls", to: "o1", label: "Order(...) → instance" },
              { from: "cls", to: "o2", label: "Order(...) → instance" },
            ],
            caption: "`o` is the order built in the executed example of section 4.",
          },
        },
        {
          type: "bullets", style: "check",
          items: [
            "One `Extractor` interface with `CsvExtractor` and `ApiExtractor` keeps pipeline code unchanged when the source changes.",
            "Dataclasses give records **named, typed fields** instead of fragile dict keys.",
            "Airflow operators and Spark readers are classes: you need to read and subclass them.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: self, attribute lookup and the MRO",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "`class Name:` defines the class", md: "`__init__` runs when you call `Name(...)`." },
            { title: "`self` is the instance", md: "Methods receive it as the first argument." },
            { title: "Attribute lookup", md: "Instance, then class, then parent classes in **method resolution order** (MRO).", tone: "definition" },
            { title: "Dunder methods hook into syntax", md: "`__repr__`, `__len__`, `__iter__`, `__enter__`, `__call__`...", tone: "advanced" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Where c.attr is found: instance → Child → Base → object",
            desc: "Looking up an attribute on the instance c first checks the instance's own dict (name), then the class Child (run), then the parents in MRO order: Base (class_attr, upper_name, helper) and finally object. The first hit wins; if none has it, AttributeError.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "inst", label: "instance c", sub: "vars(c) = {'name': 'orders'}", tone: "definition" },
              { id: "child", label: "class Child", sub: "run" },
              { id: "base", label: "class Base", sub: "class_attr, rows, upper_name, helper" },
              { id: "obj", label: "object", sub: "__repr__, __eq__ ..." },
              { id: "err", label: "AttributeError", tone: "warning" },
            ],
            edges: [
              { from: "inst", to: "child", label: "not here" },
              { from: "child", to: "base", label: "not here" },
              { from: "base", to: "obj", label: "not here" },
              { from: "obj", to: "err", label: "not here", style: "dashed" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "classmethod, staticmethod, property, MRO, shared class attribute",
            lang: "python",
            code: "class Base:\n    class_attr = \"shared\"\n    rows = []                            # mutable class attribute: one list for all\n    def __init__(self, name):\n        self.name = name\n    @classmethod\n    def from_config(cls, cfg):\n        return cls(cfg[\"name\"])          # cls is whichever class was called\n    @staticmethod\n    def helper(x):\n        return x * 2\n    @property\n    def upper_name(self):\n        return self.name.upper()\n\nclass Child(Base):\n    def run(self):\n        return super().helper(1)\n\nc = Child.from_config({\"name\": \"orders\"})\nprint(type(c).__name__, c.upper_name, c.run(), c.class_attr)\nprint([k.__name__ for k in Child.__mro__])\nprint(vars(c), \"class_attr\" in vars(c))   # only name lives on the instance\n\na, b = Base(\"a\"), Base(\"b\")\na.rows.append(1)\nprint(b.rows, a.rows is b.rows)           # shared by every instance",
            run: "cpython",
            output: { kind: "text", text: "Child ORDERS 2 shared\n['Child', 'Base', 'object']\n{'name': 'orders'} False\n[1] True" },
            walkthrough: [
              { lines: [6, 8], md: "`from_config` is a classmethod: called on `Child`, `cls` is `Child`." },
              { lines: [20, 21], md: "`upper_name` is a property (no parentheses); `run` uses `super()`; `class_attr` comes from `Base`." },
              { lines: [22, 22], md: "The MRO: Child, then Base, then object." },
              { lines: [23, 23], md: "Only `name` lives on the instance; `class_attr` is found on the class." },
              { lines: [25, 27], md: "`rows = []` is one list on the class: appending via `a` shows up on `b`." },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "A mutable class attribute is one object shared by every instance",
            desc: "Instances a and b have no rows attribute of their own, so a.rows and b.rows both resolve to the single list stored on the class Base. Appending through a changes the list that b sees.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "a", label: "a.rows", shape: "pill" },
              { id: "b", label: "b.rows", shape: "pill" },
              { id: "list", label: "Base.rows", sub: "[1] (one list object)", tone: "warning", shape: "db" },
            ],
            edges: [
              { from: "a", to: "list", label: "resolves to" },
              { from: "b", to: "list", label: "resolves to" },
            ],
            caption: "Fix: create per-instance lists in `__init__` (or `field(default_factory=list)` in a dataclass).",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: one class with every kind of member",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "class Base:\n    class_attr = \"shared\"            # one value for all instances\n\n    def __init__(self, name):\n        self.name = name             # per-instance attribute\n\n    def run(self):\n        raise NotImplementedError\n\n    @classmethod\n    def from_config(cls, cfg): return cls(cfg[\"name\"])\n\n    @staticmethod\n    def helper(x): return x * 2\n\n    @property\n    def upper_name(self): return self.name.upper()\n\nclass Child(Base):\n    def run(self):\n        return super().helper(1)",
          annotations: [
            { line: 2, note: "Class attribute: one value for all instances." },
            { line: 5, note: "Instance attribute, set per object in `__init__`." },
            { line: 8, note: "Subclasses must override." },
            { line: 11, note: "Alternative constructor: receives the class as `cls`.", tone: "advanced" },
            { line: 14, note: "Plain function namespaced in the class: no `self`, no `cls`." },
            { line: 17, note: "Computed attribute: read as `obj.upper_name`." },
            { line: 21, note: "`super()` follows the MRO to the parent." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: a frozen dataclass, inheritance and polymorphism",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "A frozen dataclass record",
            lang: "python",
            code: "from dataclasses import dataclass, field, asdict\nfrom datetime import date\n\n@dataclass(frozen=True)\nclass Order:\n    order_id: int\n    customer_id: str\n    order_date: date\n    amount: float = 0.0\n    tags: tuple = field(default_factory=tuple)\n\no = Order(10248, \"VINET\", date(1996, 7, 4), 440.0)\nprint(o)                         # generated __repr__\nprint(asdict(o)[\"customer_id\"])  # VINET\nprint(o == Order(10248, \"VINET\", date(1996, 7, 4), 440.0))  # True\n\ntry:\n    o.amount = 1                 # frozen: immutable\nexcept Exception as e:\n    print(type(e).__name__)      # FrozenInstanceError",
            run: "cpython",
            output: { kind: "text", text: "Order(order_id=10248, customer_id='VINET', order_date=datetime.date(1996, 7, 4), amount=440.0, tags=())\nVINET\nTrue\nFrozenInstanceError" },
            walkthrough: [
              { lines: [4, 10], md: "Typed fields; defaults last; `default_factory` builds a fresh value per instance." },
              { lines: [13, 15], md: "Generated `__repr__` and `__eq__` (field-by-field equality)." },
              { lines: [17, 20], md: "`frozen=True`: assignment raises `FrozenInstanceError`." },
            ],
          },
        },
        {
          type: "er",
          tables: [
            { name: "Extractor (ABC)", columns: [{ name: "extract()", type: "@abstractmethod", pk: true }], note: "the interface" },
            { name: "CsvExtractor", columns: [{ name: "text", type: "str" }, { name: "extract()", type: "csv.DictReader", fk: { table: "Extractor (ABC)", column: "extract()" } }] },
            { name: "JsonExtractor", columns: [{ name: "text", type: "str" }, { name: "extract()", type: "json.loads", fk: { table: "Extractor (ABC)", column: "extract()" } }] },
          ],
          relations: [
            { from: { table: "CsvExtractor", column: "extract()" }, to: { table: "Extractor (ABC)", column: "extract()" }, label: "subclass overrides" },
            { from: { table: "JsonExtractor", column: "extract()" }, to: { table: "Extractor (ABC)", column: "extract()" }, label: "subclass overrides" },
          ],
          focus: ["Extractor (ABC)"],
          caption: "Class diagram (drawn with the ER card style): two subclasses implement the abstract `extract()`.",
        },
        {
          type: "example",
          example: {
            title: "Inheritance and polymorphism",
            lang: "python",
            code: "from abc import ABC, abstractmethod\nimport io, csv, json\n\nclass Extractor(ABC):\n    @abstractmethod\n    def extract(self):\n        \"\"\"Yield dict records.\"\"\"\n\nclass CsvExtractor(Extractor):\n    def __init__(self, text):\n        self.text = text\n    def extract(self):\n        yield from csv.DictReader(io.StringIO(self.text))\n\nclass JsonExtractor(Extractor):\n    def __init__(self, text):\n        self.text = text\n    def extract(self):\n        yield from json.loads(self.text)\n\nsources = [CsvExtractor(\"id,name\\n1,a\\n\"), JsonExtractor('[{\"id\": 2, \"name\": \"b\"}]')]\nfor s in sources:\n    for rec in s.extract():\n        print(type(s).__name__, rec)",
            run: "cpython",
            output: { kind: "text", text: "CsvExtractor {'id': '1', 'name': 'a'}\nJsonExtractor {'id': 2, 'name': 'b'}" },
            walkthrough: [
              { lines: [4, 7], md: "`ABC` + `@abstractmethod`: an interface; `Extractor()` itself cannot be instantiated." },
              { lines: [9, 19], md: "Each subclass yields dict records its own way." },
              { lines: [21, 24], md: "The loop calls `extract()` without knowing which class it has: **polymorphism**. CSV gives strings, JSON keeps the int." },
            ],
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: depend on the interface",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Pipeline.run depends on the abstract Extractor, not on a concrete source",
            desc: "Pipeline.run talks to the Extractor interface and to a Loader. CsvExtractor and ApiExtractor both implement the Extractor interface, so either can be plugged in without changing the pipeline.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "pipeline", label: "Pipeline.run", tone: "definition" },
              { id: "extractor", label: "Extractor interface", sub: "abstract", tone: "advanced" },
              { id: "csvsrc", label: "CsvExtractor" },
              { id: "apisrc", label: "ApiExtractor" },
              { id: "loader", label: "Loader", shape: "db" },
            ],
            edges: [
              { from: "pipeline", to: "extractor", label: "uses" },
              { from: "extractor", to: "csvsrc", label: "implemented by", style: "dashed" },
              { from: "extractor", to: "apisrc", label: "implemented by", style: "dashed" },
              { from: "pipeline", to: "loader", label: "uses" },
            ],
            caption: "Swap the source, or pass a fake extractor in tests, without touching `Pipeline`.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: a pipeline of callable step objects",
      kicker: "6",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "er",
          tables: [
            { name: "Step", columns: [{ name: "name", type: "str", pk: true }, { name: "__call__(rows)", type: "abstract" }, { name: "__repr__()", type: "str" }] },
            { name: "DropNulls", columns: [{ name: "column", type: "str" }, { name: "__call__(rows)", type: "filter rows", fk: { table: "Step", column: "__call__(rows)" } }] },
            { name: "Rename", columns: [{ name: "mapping", type: "dict" }, { name: "__call__(rows)", type: "rename keys", fk: { table: "Step", column: "__call__(rows)" } }] },
            { name: "Pipeline", columns: [{ name: "steps", type: "tuple[Step]", fk: { table: "Step", column: "name" } }, { name: "run(rows)", type: "list" }] },
          ],
          relations: [
            { from: { table: "DropNulls", column: "__call__(rows)" }, to: { table: "Step", column: "__call__(rows)" }, label: "inherits, overrides" },
            { from: { table: "Rename", column: "__call__(rows)" }, to: { table: "Step", column: "__call__(rows)" }, label: "inherits, overrides" },
            { from: { table: "Pipeline", column: "steps" }, to: { table: "Step", column: "name" }, label: "holds (composition)" },
          ],
          caption: "Inheritance for the step family; **composition** for the pipeline, which only holds steps.",
        },
        {
          type: "example",
          example: {
            title: "Step objects with __call__ and __repr__",
            lang: "python",
            code: "class Step:\n    def __init__(self, name):\n        self.name = name\n    def __call__(self, rows):\n        raise NotImplementedError\n    def __repr__(self):\n        return f\"{type(self).__name__}({self.name!r})\"\n\nclass DropNulls(Step):\n    def __init__(self, column):\n        super().__init__(f\"drop_nulls:{column}\")\n        self.column = column\n    def __call__(self, rows):\n        return [r for r in rows if r.get(self.column) is not None]\n\nclass Rename(Step):\n    def __init__(self, mapping):\n        super().__init__(\"rename\")\n        self.mapping = mapping\n    def __call__(self, rows):\n        return [{self.mapping.get(k, k): v for k, v in r.items()} for r in rows]\n\nclass Pipeline:\n    def __init__(self, *steps):\n        self.steps = steps\n    def run(self, rows):\n        for step in self.steps:\n            before = len(rows)\n            rows = step(rows)\n            print(f\"{step!r}: {before} -> {len(rows)} rows\")\n        return rows\n\nrows = [{\"cust\": \"ALFKI\", \"amt\": 10}, {\"cust\": None, \"amt\": 5}]\nprint(Pipeline(DropNulls(\"cust\"), Rename({\"cust\": \"customer_id\"})).run(rows))",
            run: "cpython",
            output: { kind: "text", text: "DropNulls('drop_nulls:cust'): 2 -> 1 rows\nRename('rename'): 1 -> 1 rows\n[{'customer_id': 'ALFKI', 'amt': 10}]" },
            walkthrough: [
              { lines: [1, 7], md: "Base `Step`: a `name`, an abstract `__call__`, a readable `__repr__`." },
              { lines: [9, 14], md: "`super().__init__` sets the name; `__call__` drops rows whose column is None." },
              { lines: [16, 21], md: "Rename keys through a mapping." },
              { lines: [23, 31], md: "The runner calls each step **like a function** and logs counts uniformly." },
            ],
          },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["cust", "amt"], rows: [["ALFKI", 10], [null, 5]], highlightRows: [1] }],
          op: "Pipeline(DropNulls(\"cust\"), Rename({\"cust\": \"customer_id\"})).run(rows)",
          opLang: "python",
          output: { type: "table", columns: ["customer_id", "amt"], rows: [["ALFKI", 10]] },
          caption: "2 → 1 rows after `DropNulls`, then the key is renamed (as logged above).",
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and best practices",
      kicker: "7",
      tone: "warning",
      layout: "wide",
      covers: ["Common mistakes", "Performance and best practices"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Dataclasses reject mutable defaults; exercises 1 and 3",
            lang: "python",
            code: "from dataclasses import dataclass, field\n\ntry:\n    @dataclass\n    class Bad:\n        tags: list = []\nexcept ValueError as e:\n    print(\"ValueError:\", e)\n\n@dataclass\nclass Product:\n    product_id: int\n    name: str\n    price: float = 0.0\n    tags: list = field(default_factory=list)   # a new list per instance\n\nps = [Product(1, \"Chai\", 18.0), Product(2, \"Syrup\", 10.0), Product(3, \"Tofu\", 23.25)]\nps[0].tags.append(\"tea\")\nprint([p.name for p in sorted(ps, key=lambda p: p.price)], ps[1].tags)\n\n@dataclass\nclass Order:\n    amount: float\n    @property\n    def is_large(self):\n        return self.amount > 1000\n\nprint(Order(1500.0).is_large, Order(20.0).is_large)",
            run: "cpython",
            output: { kind: "text", text: "ValueError: mutable default <class 'list'> for field tags is not allowed: use default_factory\n['Syrup', 'Chai', 'Tofu'] []\nTrue False" },
            walkthrough: [
              { lines: [3, 8], md: "A list default would be shared; the dataclass refuses it at class creation." },
              { lines: [10, 15], md: "`field(default_factory=list)`: a new list per instance." },
              { lines: [17, 19], md: "Sort by price; `tags` added to Chai did not leak into Syrup." },
              { lines: [21, 28], md: "A `@property` read without parentheses: `Order(1500.0).is_large`." },
            ],
          },
        },
        {
          type: "compare",
          left: {
            title: "Avoid", tone: "warning",
            blocks: [{ type: "bullets", style: "cross", items: [
              "Forgetting `self`, or calling an instance method on the class.",
              "Mutable default arguments shared across instances.",
              "Mutable class attributes (`rows = []`) shared by every instance.",
              "Deep inheritance trees.",
              "Wrapping a single function in a class with no state.",
            ] }],
          },
          right: {
            title: "Do", tone: "result",
            blocks: [{ type: "bullets", style: "check", items: [
              "`@dataclass(frozen=True)` for records; `slots=True` (3.10+) for many small objects.",
              "Millions of rows: pandas DataFrames, not one object per row.",
              "Program to an interface (`ABC` or `typing.Protocol`).",
              "Prefer composition: pass a loader object into the pipeline.",
              "Keep `__init__` cheap: no connections there.",
            ] }],
          },
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "8",
      covers: [
        "Exercises",
        "Interview questions",
        "What is the difference between a classmethod and a staticmethod?",
        "Why use a dataclass instead of a dict for records?",
        "What does super() do?",
        "Composition or inheritance for a pipeline?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Dataclass `Product`, sorted by price.", md: "`sorted(products, key=lambda p: p.price)`, or `@dataclass(order=True)` with `price` as the first field (run in section 7)." },
            { title: "Why does `def __init__(self, tags=[])` cause bugs?", md: "The default list is created once and shared by every instance. A dataclass rejects mutable defaults; use `field(default_factory=list)`." },
            { title: "`@property` `is_large` on `Order`?", md: "`@property def is_large(self): return self.amount > 1000`, read as `o.is_large`." },
            { title: "classmethod vs staticmethod?", md: "A `classmethod` receives the class as `cls` (alternative constructors such as `from_config`); a `staticmethod` receives nothing implicit." },
            { title: "Dataclass vs dict for records?", md: "Named, typed fields, generated `__init__`/`__repr__`/`__eq__`, typo errors at construction, optional immutability." },
            { title: "What does `super()` do?", md: "Calls the next class in the MRO, usually the parent, so a subclass can extend rather than replace a method." },
            { title: "Composition or inheritance for a pipeline?", md: "Usually composition: a pipeline holding extractor, transformer and loader objects is easier to test and recombine." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`__init__` sets instance state; `self` is the instance.",
    "`@dataclass` generates boilerplate; `frozen=True` makes it immutable.",
    "`ABC` plus `@abstractmethod` defines an interface.",
    "`@property` exposes computed attributes.",
    "`super()` follows the MRO.",
    "Prefer composition over deep inheritance.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn as the interface architecture diagram in section 5." }],
});
