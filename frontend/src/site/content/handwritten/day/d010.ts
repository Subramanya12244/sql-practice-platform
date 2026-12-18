import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d010.md (Daily day 10). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d010",
  sourceHash: "94c2409f5da3",
  title: "Day 10: Dictionaries: keys, values, get, update, nesting and counting",
  summary: "A dictionary stores values under unique, immutable keys: read, add, change and delete by key, read safely with get() and in, list keys, values and items, merge with update(), drill into nested dictionaries and count with counts.get(k, 0) + 1.",
  author: "F2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["read-add-change-delete / comparison \"Operations by key\", row `customer[\"city\"]`, Key missing cell | wrong: `KeyError: 'phone'` (the error names the key you asked for) | right: `KeyError: 'city'` (CPython), or relabel the row `customer[\"phone\"]` to match the lesson's \"Asking for a key that does not exist raises `KeyError: 'phone'`\".", "Nit: `{[1, 2]: \"x\"}` shown with `TypeError: unhashable type: 'list'` without saying it is the lesson's wording (Python 3.14 prints \"cannot use 'list' as a dict key (unhashable type: 'list')\").", "Checked: 6 example code blocks verbatim; annotation/trace line refs correct; revision task 4 50 0 and del/pop KeyError run in CPython.", "Visual: preview build (VITE_DF_DUAL_PREVIEW=1) scanned at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no overflow, switcher present, no clipped or overlapping SVG text, axe contrast clean; every diagram screenshotted (docs/dual-format/qa/screens/H5r); PDF renders, every heading present, no out-of-page text or overlaps.", "X2: fixed Operations by key row customer[\"city\"] missing-key cell to KeyError: 'city' (read-add-change-delete).", "HP1 re-check: Operations by key row customer[\"city\"] now reads KeyError: 'city'. H5r nit on {[1, 2]: \"x\"} -> TypeError: unhashable type: 'list' does not block: it is the lesson's wording (d010.md:253) and what the site's Pyodide 0.29 (Python 3.13) prints; only CPython 3.14 rewords it. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Create a dictionary; read, add, change and delete entries **by key**.",
          "Read a key that might be missing with `get()` (no error), and test for a key with `in`.",
          "Read all keys, values and pairs with `keys()`, `values()` and `items()`.",
          "Merge dictionaries with `update()`; read and change nested dictionaries.",
          "Count occurrences with `get(key, 0) + 1`.",
        ] },
      ],
    },
    {
      id: "what-a-dict-is",
      heading: "What a dictionary is",
      kicker: "2",
      covers: ["Understand", "What a dictionary is"],
      blocks: [
        { type: "callout", tone: "definition", title: "Dictionary (`dict`)", md: "Stores values under **keys**. Instead of \"the item at position 2\" you ask for the value labelled `\"age\"`. Curly brackets with `key: value` pairs." },
        { type: "code", lang: "text", code: "customer = {\"name\": \"Ada\", \"age\": 36, \"city\": \"London\"}", caption: "From the lesson." },
        { type: "table", columns: ["key", "value"], rows: [["\"name\"", "\"Ada\""], ["\"age\"", "36"], ["\"city\"", "\"London\""]], caption: "The same dictionary drawn as a two-column lookup table. Analogy: a paper address book, looked up by **name**, not page number." },
        { type: "bullets", style: "dot", items: [
          "Each key appears **at most once** and has exactly **one** value.",
          "Keys must be **immutable**: strings, numbers, tuples yes; lists no. Values can be anything, including lists and dictionaries.",
          "Insertion order is kept (guaranteed in current Python), but you never read by position.",
        ] },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["id", "customer", "total"], rows: [[1, "Ada", 120.0], [2, "Bo", 80.5]] }],
          op: "one row = one dict; the table = a list of dicts",
          opLang: "text",
          output: { type: "table", columns: ["Python"], rows: [["[{\"id\": 1, \"customer\": \"Ada\", \"total\": 120.0},"], [" {\"id\": 2, \"customer\": \"Bo\", \"total\": 80.5}]"]] },
          caption: "A dictionary is the natural shape of **one record** (a row with named columns, a JSON object, a configuration). Rows from Example 6.",
        },
      ],
    },
    {
      id: "read-add-change-delete",
      heading: "Reading, adding, changing, deleting",
      kicker: "3",
      covers: ["Reading, adding, changing, deleting"],
      blocks: [
        { type: "comparison", title: "Operations by key", columns: [{ title: "Key exists" }, { title: "Key missing" }], rows: [
          { label: "`customer[\"city\"]`", cells: ["`\"London\"`", "`KeyError: 'city'`"] },
          { label: "`customer[k] = v`", cells: ["**changes** the value (`customer[\"age\"] = 37`)", "**adds** an entry (`customer[\"phone\"] = \"555\"`)"] },
          { label: "`del customer[k]`", cells: ["removes the entry", "`KeyError`"] },
          { label: "`customer.pop(k)`", cells: ["removes it and **returns** the value", "`KeyError`"] },
        ], note: "`len(customer)` is the number of entries." },
      ],
    },
    {
      id: "get-and-in",
      heading: "Safe reading with get() and in",
      kicker: "4",
      covers: ["Safe reading with get() and in"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "d[key] versus d.get(key, default) when the key may be missing",
            desc: "If the key exists, both d[key] and d.get(key) return the stored value. If the key is missing, d[key] raises KeyError while d.get(key, default) returns the default, or None when no default is given.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "q", label: "key in d?", shape: "diamond" },
              { id: "val", label: "stored value", sub: "both forms", tone: "result" },
              { id: "err", label: "d[key]", sub: "KeyError", tone: "warning" },
              { id: "def", label: "d.get(key, default)", sub: "default (None if omitted)", tone: "result" },
            ],
            edges: [
              { from: "q", to: "val", label: "yes" },
              { from: "q", to: "err", label: "no, brackets" },
              { from: "q", to: "def", label: "no, get" },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "Misconception: `in` searches keys only", md: "`\"London\" in customer` is `False` even though `\"London\"` is a value. To search values: `\"London\" in customer.values()`." },
      ],
    },
    {
      id: "views",
      heading: "keys(), values() and items()",
      kicker: "5",
      covers: ["keys(), values() and items()"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["key", "value"], rows: [["pens", 120], ["ink", 15], ["paper", 60]] }],
          op: "list(stock.items())",
          opLang: "python",
          output: { type: "table", columns: ["index", "tuple"], rows: [[0, "('pens', 120)"], [1, "('ink', 15)"], [2, "('paper', 60)"]], highlightRows: [1] },
          caption: "`keys()` → keys, `values()` → values, `items()` → `(key, value)` tuples. Item 1 unpacks into `name, qty` (Day 9). Values from Example 3.",
        },
        { type: "prose", md: "They return **view** objects that **track** the dictionary. Wrap them in `list()` to display or index them. Today you use `list()`, `sorted()`, `len()`, `sum()` on them; Day 11 loops over them." },
        {
          type: "example",
          example: {
            title: "A view follows later changes to the dictionary",
            lang: "python",
            code: "stock = {\"pens\": 120, \"ink\": 15}\nkeys = stock.keys()\nprint(keys)\nstock[\"paper\"] = 60\nprint(keys)\nprint(list(keys)[2])",
            run: "cpython",
            output: { kind: "text", text: "dict_keys(['pens', 'ink'])\ndict_keys(['pens', 'ink', 'paper'])\npaper" },
            walkthrough: [
              { lines: [4, 5], md: "The view was made before `\"paper\"` was added, yet it shows it." },
              { lines: [6, 6], md: "Indexing needs `list()` first." },
            ],
          },
        },
      ],
    },
    {
      id: "update-and-nesting",
      heading: "update() and nested dictionaries",
      kicker: "6",
      layout: "wide",
      covers: ["update(): merging", "Nested dictionaries"],
      blocks: [
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["settings key", "value"], rows: [["theme", "light"], ["language", "en"]] },
            { type: "table", columns: ["overrides key", "value"], rows: [["theme", "dark"], ["font", 14]] },
          ],
          op: "settings.update(overrides)",
          opLang: "python",
          output: { type: "table", columns: ["settings key", "value"], rows: [["theme", "dark"], ["language", "en"], ["font", 14]], highlightRows: [0, 2] },
          caption: "Keys in both take the value from the argument: **the later data wins**. New keys are added. Changes `settings` in place, returns `None` (Example 4).",
        },
        { type: "code", lang: "text", code: "order = {\"id\": 7, \"customer\": {\"name\": \"Ada\", \"city\": \"London\"}}", caption: "A value can itself be a dictionary (from the lesson)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Reading a nested dictionary one key at a time",
            desc: "order[\"customer\"] gives the inner dictionary; [\"city\"] on that gives London. order.get(\"shipping\", {}) returns an empty dictionary because shipping is missing, and .get(\"city\") on it returns None instead of raising KeyError.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "o", label: "order", sub: "{id, customer}", shape: "pill" },
              { id: "c", label: "order[\"customer\"]", sub: "{\"name\": \"Ada\", \"city\": \"London\"}", tone: "definition" },
              { id: "city", label: "[\"city\"]", sub: "\"London\"", tone: "result" },
              { id: "ship", label: "order.get(\"shipping\", {})", sub: "{} (missing level)", tone: "warning" },
              { id: "none", label: ".get(\"city\")", sub: "None, no KeyError", tone: "result" },
            ],
            edges: [
              { from: "o", to: "c", label: "level 1" },
              { from: "c", to: "city", label: "level 2" },
              { from: "o", to: "ship", label: "level may be absent", style: "dashed" },
              { from: "ship", to: "none" },
            ],
          },
        },
      ],
    },
    {
      id: "counting",
      heading: "Counting, traced",
      kicker: "7",
      covers: ["Counting", "A worked trace of the counting idiom"],
      blocks: [
        { type: "code", lang: "text", code: "counts[item] = counts.get(item, 0) + 1", caption: "The counting idiom: key = the thing counted, value = its count." },
        {
          type: "trace",
          code: "counts = {}\ncounts[\"red\"] = counts.get(\"red\", 0) + 1\ncounts[\"blue\"] = counts.get(\"blue\", 0) + 1\ncounts[\"red\"] = counts.get(\"red\", 0) + 1",
          steps: [
            { line: 1, vars: { counts: "{}" } },
            { line: 2, vars: { "get(\"red\", 0)": "0", counts: "{'red': 1}" }, note: "Right side first: no key, default 0, `0 + 1` is 1; the key is **added**." },
            { line: 3, vars: { "get(\"blue\", 0)": "0", counts: "{'red': 1, 'blue': 1}" } },
            { line: 4, vars: { "get(\"red\", 0)": "1", counts: "{'red': 2, 'blue': 1}" }, note: "Key exists: the assignment **replaces** the old value." },
          ],
          caption: "The lesson's trace. One running total per key; key order = first appearance.",
        },
        {
          type: "compare",
          left: { title: "Fails on a new key", tone: "warning", blocks: [{ type: "code", lang: "python", code: "counts[\"red\"] += 1" }, { type: "prose", md: "`KeyError`: there is nothing to add 1 to yet." }] },
          right: { title: "Works first time and every time", tone: "result", blocks: [{ type: "code", lang: "python", code: "counts[\"red\"] = counts.get(\"red\", 0) + 1" }] },
          verdict: "Without loops you repeat the line once per item; Day 11's loop does it for any number of items.",
        },
      ],
    },
    {
      id: "why-and-sharing",
      heading: "Why it matters, hashing and sharing",
      kicker: "8",
      covers: ["Why it matters"],
      blocks: [
        { type: "prose", md: "JSON from a web service, a row from a database: almost all real data arrives as **keys and values**. Mastering dictionaries is mastering the shape of data." },
        { type: "bullets", style: "arrow", items: [
          "Keys are filed by **hash**, as set items are (Day 9): a key that could change would be lost. So `(\"2025\", \"Q1\")` can be a key; a list cannot.",
          "Assignment **shares**: `b = a` gives one dictionary two names; `a.copy()` makes a separate (shallow) copy.",
        ] },
        {
          type: "example",
          example: {
            title: "A second name changes the configuration; a copy does not",
            lang: "python",
            code: "config = {\"debug\": False}\nalias = config\nbackup = config.copy()\nalias[\"debug\"] = True\nprint(config, backup)\nprint(config is alias, config is backup)",
            run: "cpython",
            output: { kind: "text", text: "{'debug': True} {'debug': False}\nTrue False" },
            walkthrough: [
              { lines: [2, 4], md: "Changing through `alias` changes `config`: one dictionary." },
              { lines: [5, 6], md: "`backup` is separate." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Tuple keys, the += trap and searching values",
            lang: "python",
            code: "sales = {(\"2025\", \"Q1\"): 120, (\"2025\", \"Q2\"): 95}\nprint(sales[(\"2025\", \"Q2\")])\ncounts = {}\ntry:\n    counts[\"red\"] += 1\nexcept KeyError as e:\n    print(\"KeyError:\", e)\ncustomer = {\"name\": \"Ada\", \"city\": \"London\"}\nprint(\"London\" in customer, \"London\" in customer.values())",
            run: "cpython",
            output: { kind: "text", text: "95\nKeyError: 'red'\nFalse True" },
            walkthrough: [
              { lines: [1, 2], md: "A tuple works as a key." },
              { lines: [3, 7], md: "`+=` reads the key first, so a new key fails." },
              { lines: [9, 9], md: "`in` checks keys; `.values()` checks values." },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "text", code: "d = {\"a\": 1, \"b\": 2}        empty = {}\nd[\"a\"]                       # read, KeyError if missing\nd[\"c\"] = 3                   # add or change\ndel d[\"a\"]                   # delete\nd.get(\"z\")  d.get(\"z\", 0)    # safe read\n\"a\" in d                     # key test\nd.update(other)              # merge, other wins\nd[\"x\"][\"y\"]                  # nested read" },
        { type: "table", columns: ["Tool", "What it returns"], rows: [
          ["`d[key]`", "the value, or `KeyError`"],
          ["`d.get(key, default)`", "the value, or `default` (`None` if omitted)"],
          ["`d.keys()`, `d.values()`, `d.items()`", "views of keys, values, and `(key, value)` tuples"],
          ["`d.pop(key)`", "the removed value"],
          ["`d.update(other)`", "`None` (changes `d`)"],
          ["`len(d)`", "the number of entries"],
          ["`key in d`", "`True` if the key exists"],
          ["`sorted(d)`", "a sorted list of the keys"],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: create, read, change; missing keys",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Create, read, change", "Example 2: Missing keys"],
      blocks: [
        { type: "code", lang: "python", code: "customer = {\"name\": \"Ada\", \"age\": 36, \"city\": \"London\"}\nprint(customer[\"name\"], len(customer))\ncustomer[\"age\"] = 37\ncustomer[\"phone\"] = \"555-0101\"\nprint(customer)\ndel customer[\"phone\"]\nprint(\"phone\" in customer, \"name\" in customer, \"London\" in customer)", caption: "Example 1", annotations: [
          { line: 3, note: "Existing key: changes." },
          { line: 4, note: "New key: adds at the end." },
          { line: 7, note: "`\"London\"` is a value, so `False`." },
        ] },
        { type: "code", lang: "text", code: "Ada 3\n{'name': 'Ada', 'age': 37, 'city': 'London', 'phone': '555-0101'}\nFalse True False", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "prices = {\"apple\": 0.5, \"pear\": 0.75}\nprint(prices.get(\"apple\"))\nprint(prices.get(\"kiwi\"))\nprint(prices.get(\"kiwi\", 0))\nprint(\"kiwi\" in prices)\nif \"kiwi\" in prices:\n    print(prices[\"kiwi\"])\nelse:\n    print(\"no kiwi price\")", caption: "Example 2", annotations: [
          { line: 3, note: "Missing: `None`, no error." },
          { line: 6, note: "Check first; read with brackets only if present." },
        ] },
        { type: "code", lang: "text", code: "0.5\nNone\n0\nFalse\nno kiwi price", caption: "Output shown in the lesson. `prices[\"kiwi\"]` would raise `KeyError: 'kiwi'`." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: views, update and nesting",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: keys, values and items", "Example 4: update and nested dictionaries"],
      blocks: [
        { type: "code", lang: "python", code: "stock = {\"pens\": 120, \"ink\": 15, \"paper\": 60}\nprint(list(stock.keys()))\nprint(list(stock.values()))\nprint(list(stock.items()))\nprint(sum(stock.values()), max(stock.values()))\nprint(sorted(stock))\nname, qty = list(stock.items())[1]\nprint(name, qty)", caption: "Example 3", annotations: [
          { line: 6, note: "`sorted(d)` sorts the **keys**." },
          { line: 7, note: "Each item is a tuple: unpack it." },
        ] },
        { type: "code", lang: "text", code: "['pens', 'ink', 'paper']\n[120, 15, 60]\n[('pens', 120), ('ink', 15), ('paper', 60)]\n195 120\n['ink', 'paper', 'pens']\nink 15", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "settings = {\"theme\": \"light\", \"language\": \"en\"}\noverrides = {\"theme\": \"dark\", \"font\": 14}\nsettings.update(overrides)\nprint(settings)\norder = {\"id\": 7, \"customer\": {\"name\": \"Ada\", \"city\": \"London\"}, \"lines\": [3, 5]}\nprint(order[\"customer\"][\"city\"])\norder[\"customer\"][\"city\"] = \"Paris\"\nprint(order[\"customer\"])\nprint(order.get(\"shipping\", {}).get(\"city\", \"no shipping\"))", caption: "Example 4", annotations: [
          { line: 3, note: "`theme` takes the later value." },
          { line: 7, note: "Change a nested value in place." },
          { line: 9, note: "Missing level: empty dict default." },
        ] },
        { type: "code", lang: "text", code: "{'theme': 'dark', 'language': 'en', 'font': 14}\nLondon\n{'name': 'Ada', 'city': 'Paris'}\nno shipping", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: counting and a table of dictionaries",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 5: Counting", "Example 6: A table as a list of dictionaries"],
      blocks: [
        { type: "code", lang: "python", code: "counts = {}\ncounts[\"red\"] = counts.get(\"red\", 0) + 1\ncounts[\"blue\"] = counts.get(\"blue\", 0) + 1\ncounts[\"red\"] = counts.get(\"red\", 0) + 1\ncounts[\"red\"] = counts.get(\"red\", 0) + 1\nprint(counts)\nprint(counts[\"red\"], counts.get(\"green\", 0))", caption: "Example 5", annotations: [
          { line: 2, note: "First time: `get` gives 0." },
          { line: 4, note: "Afterwards: the stored count." },
        ] },
        { type: "code", lang: "text", code: "{'red': 3, 'blue': 1}\n3 0", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "orders = [\n    {\"id\": 1, \"customer\": \"Ada\", \"total\": 120.0},\n    {\"id\": 2, \"customer\": \"Bo\", \"total\": 80.5},\n    {\"id\": 3, \"customer\": \"Ada\", \"total\": 45.0},\n]\ntotals = {}\ntotals[orders[0][\"customer\"]] = totals.get(orders[0][\"customer\"], 0) + orders[0][\"total\"]\ntotals[orders[1][\"customer\"]] = totals.get(orders[1][\"customer\"], 0) + orders[1][\"total\"]\ntotals[orders[2][\"customer\"]] = totals.get(orders[2][\"customer\"], 0) + orders[2][\"total\"]\nprint(totals)\nprint(orders[1][\"total\"] > orders[2][\"total\"])\nprint(orders[0][\"id\"], orders[2][\"id\"])", caption: "Example 6", annotations: [
          { line: 1, note: "A small table: list of dicts." },
          { line: 7, note: "Same idiom, adding a total instead of 1." },
          { line: 9, note: "Three repeated lines: Day 11's loop replaces them." },
        ] },
        { type: "code", lang: "text", code: "{'Ada': 165.0, 'Bo': 80.5}\nTrue\n1 3", caption: "Output shown in the lesson. The last line reads the ids of Ada's two orders." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["id", "customer", "total"], rows: [[1, "Ada", 120.0], [2, "Bo", 80.5], [3, "Ada", 45.0]], highlightRows: [0, 2] }],
          op: "totals[c] = totals.get(c, 0) + total",
          opLang: "python",
          output: { type: "table", columns: ["customer", "total"], rows: [["Ada", 165.0], ["Bo", 80.5]] },
          caption: "The plain-Python version of `GROUP BY customer` with `SUM(total)`. Values from the lesson's output.",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Dictionaries at work", columns: [{ title: "Shape" }, { title: "Job" }], rows: [
          { label: "One record", cells: ["keys = column names", "a customer, product or log entry"] },
          { label: "JSON data", cells: ["nested dicts and lists", "web services and config files, read with chained keys"] },
          { label: "Lookups", cells: ["code → price", "instant answers, `get` supplies a default"] },
          { label: "Frequency tables", cells: ["`get(key, 0) + 1`", "plain-Python `GROUP BY ... COUNT(*)`"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "14",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "prose", md: "`d[\"phone\"]` (missing) · `\"London\" in customer` · `counts[\"red\"] += 1` (new key) · `{[1, 2]: \"x\"}` · `d = d.update(x)`" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "prose", md: "`d.get(\"phone\")` · `\"London\" in customer.values()` · `counts.get(\"red\", 0) + 1` · `{(1, 2): \"x\"}` · `d.update(x)` on its own" }] },
        },
        { type: "bullets", style: "cross", items: [
          "`d[\"phone\"]` → `KeyError: 'phone'`.",
          "`{}` is an empty **dictionary**, not a set.",
          "`{[1, 2]: \"x\"}` → `TypeError: unhashable type: 'list'`.",
          "`d = d.update(x)` makes `d` equal to `None`.",
        ] },
        { type: "glossary", items: [
          { term: "Basics", md: "`{key: value}`; read `d[k]`; add or change `d[k] = v`; `del d[k]`" },
          { term: "Safe", md: "`d.get(k, default)`; `k in d` tests keys" },
          { term: "Views", md: "`keys()`, `values()`, `items()`; `list()` to display" },
          { term: "Merge / nest", md: "`a.update(b)`: `b` wins. Nested: `d[\"a\"][\"b\"]`" },
          { term: "Count", md: "`d[k] = d.get(k, 0) + 1`" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 11 preview",
      kicker: "15",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Start", md: "`inventory = {\"pens\": 10, \"ink\": 4}`; add `\"paper\": 25`." },
          { title: "Merge", md: "Update with `{\"ink\": 9, \"tape\": 6}`." },
          { title: "Report", md: "Print the number of entries, the total with `sum()`, and `\"glue\"` via `get` with default 0." },
          { title: "Check", md: "4 entries, total 50, glue 0." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 11 (for loops and range)", md: "Count how many times the same line repeats in Examples 5 and 6. A loop does that repetition for any number of items." },
      ],
    },
  ],
  takeaways: [
    "A dictionary maps unique, immutable keys to values; read by key, not position.",
    "`d[key]` raises `KeyError` for a missing key; `get()` does not.",
    "`in` tests keys; use `.values()` to search values.",
    "`items()` gives `(key, value)` tuples; wrap views in `list()` to see them.",
    "`update()` merges, the later value wins; nested data is read one key at a time.",
    "Count with `counts[k] = counts.get(k, 0) + 1`; `b = a` shares, `copy()` separates.",
  ],
});
