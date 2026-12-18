import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d016.md (Daily day 16). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d016",
  sourceHash: "b6efc9778bd6",
  title: "Day 16: Scope, default values, keyword arguments, *args and **kwargs",
  summary: "A function reads local names first and then globals, and assigning makes a name local; parameters can have defaults (evaluated once, so never a mutable default), calls can name arguments, *args and **kwargs collect extra arguments into a tuple and a dictionary, and * and ** unpack them back into a call.",
  author: "F2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H5r", notes: ["Content: side-by-side read; all annotation lines correct; `bad_add.__defaults__` = ([],) and the third `report` call's notes {'source': 'web', 'region': 'EU'} run in CPython and match. No defects.", "Visual: preview build (VITE_DF_DUAL_PREVIEW=1) scanned at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no overflow, switcher present, no clipped or overlapping SVG text, axe contrast clean; every diagram screenshotted (docs/dual-format/qa/screens/H5r); PDF renders, every heading present, no out-of-page text or overlaps."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Explain which names a function can see (**local** and **global** scope) and predict output when a name is reused.",
          "Give parameters **default** values and say **when** the default is evaluated.",
          "Call with **keyword arguments** and mix them correctly with positional ones.",
          "Accept any number of positional arguments with `*args` and keyword arguments with `**kwargs`.",
          "Unpack a list or dictionary into a call with `*` and `**`; avoid the **mutable default** trap.",
        ] },
      ],
    },
    {
      id: "scope",
      heading: "Scope: where a name can be seen",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Scope: where a name can be seen"],
      blocks: [
        { type: "comparison", title: "Two scopes today", columns: [{ title: "Holds" }, { title: "Lifetime" }], rows: [
          { label: "**global** scope", cells: ["names created at the top level of the file", "the whole run"] },
          { label: "**local** scope", cells: ["the call's parameters and names assigned inside", "created per call, gone when it returns"] },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Lookup inside a function: local first, then global; assignment creates a local",
            desc: "The global scope holds rate = 0.2. The local scope of a fee call holds amount and, after rate = 0.5, a local rate that shadows the global one. Reading rate inside fee finds the local value first; the global rate stays 0.2.",
            provenance: "conceptual",
            groups: [
              { id: "glob", label: "global scope (notice board in the hall)", tone: "definition" },
              { id: "loc", label: "local scope of fee(100) (private whiteboard)", tone: "advanced", style: "dashed" },
            ],
            nodes: [
              { id: "grate", label: "rate = 0.2", sub: "unchanged", group: "glob" },
              { id: "gfee", label: "fee", sub: "the function", group: "glob" },
              { id: "amount", label: "amount = 100", group: "loc" },
              { id: "lrate", label: "rate = 0.5", sub: "new local: shadows global", group: "loc", tone: "warning" },
            ],
            edges: [
              { from: "lrate", to: "grate", label: "hides while the call runs", style: "dotted" },
            ],
          },
        },
        { type: "code", lang: "text", code: "rate = 0.2             # global\ndef fee(amount):\n    rate = 0.5         # a new local name; the global rate stays 0.2\n    return amount * rate", caption: "Shadowing, from the lesson." },
        { type: "bullets", style: "arrow", items: [
          "A function can **read** a global name (fine for a constant like `TAX_RATE = 0.2`).",
          "`global name` makes assignments change the global, but any call can then silently change a value used elsewhere. Better: parameters in, `return` out.",
          "Assign to `count` **anywhere** in a function and `count` is local in the **whole** function: reading it first raises `UnboundLocalError`.",
        ] },
        {
          type: "example",
          example: {
            title: "UnboundLocalError, and the parameter-and-return fix",
            lang: "python",
            code: "count = 0\n\ndef bump():\n    count += 1\n\ntry:\n    bump()\nexcept UnboundLocalError as e:\n    print(\"UnboundLocalError:\", e)\n\ndef bump_safe(count):\n    return count + 1\n\ncount = bump_safe(count)\nprint(count)",
            run: "cpython",
            output: { kind: "text", text: "UnboundLocalError: cannot access local variable 'count' where it is not associated with a value\n1" },
            walkthrough: [
              { lines: [3, 4], md: "`count += 1` assigns, so `count` is local, and it is read before it has a value." },
              { lines: [11, 14], md: "Pass it in, return the new value, assign outside." },
            ],
          },
        },
      ],
    },
    {
      id: "defaults",
      heading: "Default values and the mutable default trap",
      kicker: "3",
      covers: ["Default values"],
      blocks: [
        { type: "callout", tone: "definition", title: "Default value", md: "`def total(price, tax=0.2):` uses `0.2` when the caller leaves `tax` out. Parameters with defaults come **after** those without (positional matching fills from the left). Defaults are evaluated **once, when the function is defined**." },
        { type: "code", lang: "python", code: "def add_item(item, items=[]):    # the one list is created at definition time\n    items.append(item)\n    return items", caption: "The most famous Python trap (lesson's illustration, marked not to run as a check).", annotations: [{ line: 1, note: "One list, shared by every call that uses the default." }] },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "The mutable default is created once and grows across calls",
            desc: "At definition time Python creates one empty list and stores it as the default. The first call without items appends a and returns ['a']. The second call reuses the same list and returns ['a', 'b'].",
            provenance: "real",
            nodes: [
              { id: "def", label: "def bad_add(...)", sub: "default list [] created once" },
              { id: "c1", label: "bad_add(\"a\")", sub: "['a']" },
              { id: "c2", label: "bad_add(\"b\")", sub: "['a', 'b'] (same list)", tone: "warning" },
            ],
            edges: [
              { from: "def", to: "c1" },
              { from: "c1", to: "c2" },
            ],
            caption: "Values from Example 4 and the example below.",
          },
        },
        {
          type: "compare",
          left: { title: "Trap", tone: "warning", blocks: [{ type: "code", lang: "python", code: "def add_item(item, items=[]):" }] },
          right: { title: "Safe pattern", tone: "result", blocks: [{ type: "code", lang: "python", code: "def add_item(item, items=None):" }, { type: "prose", md: "Then inside: `if items is None: items = []`." }] },
        },
        {
          type: "example",
          example: {
            title: "Watch the stored default change",
            lang: "python",
            code: "def bad_add(item, items=[]):\n    items.append(item)\n    return items\n\nprint(bad_add.__defaults__)\nbad_add(\"a\")\nbad_add(\"b\")\nprint(bad_add.__defaults__)",
            run: "cpython",
            output: { kind: "text", text: "([],)\n(['a', 'b'],)" },
            walkthrough: [
              { lines: [5, 5], md: "`__defaults__` is the tuple of default values stored with the function." },
              { lines: [6, 8], md: "Both calls appended to that one stored list." },
            ],
          },
        },
      ],
    },
    {
      id: "keyword-arguments",
      heading: "Keyword arguments",
      kicker: "4",
      covers: ["Keyword arguments"],
      blocks: [
        { type: "callout", tone: "definition", title: "Keyword argument", md: "`total(price=50, tax=0.1)`: matched **by name**, so order does not matter and the call documents itself. Override only the optional settings you need." },
        { type: "bullets", style: "dot", items: [
          "In a call: positional arguments **first**, then keyword arguments.",
          "Same parameter twice (by position and by name): `TypeError`.",
          "A name that does not exist: `TypeError`.",
        ] },
        {
          type: "example",
          example: {
            title: "The three TypeErrors of argument matching",
            lang: "python",
            code: "def total(price, tax=0.2, shipping=5):\n    return round(price * (1 + tax) + shipping, 2)\n\ntry:\n    total(100, price=50)\nexcept TypeError as e:\n    print(\"TypeError:\", e)\ntry:\n    total(100, discount=5)\nexcept TypeError as e:\n    print(\"TypeError:\", e)\ntry:\n    total()\nexcept TypeError as e:\n    print(\"TypeError:\", e)",
            run: "cpython",
            output: { kind: "text", text: "TypeError: total() got multiple values for argument 'price'\nTypeError: total() got an unexpected keyword argument 'discount'\nTypeError: total() missing 1 required positional argument: 'price'" },
            walkthrough: [
              { lines: [4, 7], md: "`price` filled twice." },
              { lines: [8, 11], md: "No parameter called `discount`." },
              { lines: [12, 15], md: "A required parameter got no value." },
            ],
          },
        },
      ],
    },
    {
      id: "args-kwargs",
      heading: "*args, **kwargs and unpacking into a call",
      kicker: "5",
      layout: "wide",
      covers: ["*args: any number of positional arguments", "**kwargs: any number of keyword arguments", "Unpacking into a call"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["call"], rows: [["average(4, 8, 6)"]] }],
          op: "def average(*numbers)",
          opLang: "python",
          output: { type: "table", columns: ["numbers (a tuple)"], rows: [["(4, 8, 6)"]] },
          caption: "`*args` collects extra **positional** arguments into a **tuple**. `average()` gives `()`, so handle the empty case. The star matters, not the name `args`.",
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["call"], rows: [["describe(name=\"Ada\", age=36)"]] }],
          op: "def describe(**fields)",
          opLang: "python",
          output: { type: "table", columns: ["key", "value"], rows: [["\"name\"", "\"Ada\""], ["\"age\"", "36"]] },
          caption: "`**kwargs` collects extra **keyword** arguments into a **dictionary**; it comes last in the definition. Used for varying options and passing settings through.",
        },
        { type: "comparison", title: "The same stars in a call: spread out", columns: [{ title: "Becomes" }], rows: [
          { label: "`f(*values)`", cells: ["separate positional arguments: `max(*[3, 9, 4])` is `max(3, 9, 4)`"] },
          { label: "`f(**options)`", cells: ["keyword arguments from a dictionary's pairs"] },
        ] },
        {
          type: "example",
          example: {
            title: "*args is a tuple: convert before changing",
            lang: "python",
            code: "def collect(*args):\n    print(type(args), args)\n    return list(args) + [\"x\"]\n\nprint(collect(1, 2))",
            run: "cpython",
            output: { kind: "text", text: "<class 'tuple'> (1, 2)\n[1, 2, 'x']" },
            walkthrough: [{ lines: [3, 3], md: "`args.append(\"x\")` would raise `AttributeError`; `list(args)` gives a changeable copy." }],
          },
        },
      ],
    },
    {
      id: "parameter-order",
      heading: "The order of parameters",
      kicker: "6",
      covers: ["The order of parameters"],
      blocks: [
        { type: "steps", items: [
          { title: "Normal parameters", md: "`a`" },
          { title: "With defaults", md: "`b=1`" },
          { title: "`*args`", md: "extra positionals" },
          { title: "`**kwargs`", md: "extra keywords, always last" },
        ] },
        { type: "callout", tone: "warning", title: "Any other order", md: "`SyntaxError`. E.g. `def f(a=1, b):` → `SyntaxError: non-default argument follows default argument`." },
      ],
    },
    {
      id: "worked-trace",
      heading: "A worked trace of a call with defaults and keywords",
      kicker: "7",
      covers: ["A worked trace of a call with defaults and keywords"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Matching total(100, shipping=0) to def total(price, tax=0.2, shipping=5)",
            desc: "Step 1: the positional argument 100 fills the first parameter, price. Step 2: the keyword shipping=0 fills shipping by name. Step 3: tax received nothing, so it takes its default 0.2. Every parameter ends with exactly one value.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "a100", label: "100", sub: "positional", shape: "pill" },
              { id: "kship", label: "shipping=0", sub: "keyword", shape: "pill" },
              { id: "price", label: "price = 100", tone: "definition" },
              { id: "tax", label: "tax = 0.2", sub: "default", tone: "advanced" },
              { id: "ship", label: "shipping = 0", tone: "definition" },
            ],
            edges: [
              { id: "e1", from: "a100", to: "price", label: "1st position" },
              { id: "e2", from: "kship", to: "ship", label: "by name" },
            ],
            steps: [
              { label: "Positional 100 → price", show: ["a100", "price", "e1"] },
              { label: "Keyword shipping=0 → shipping", show: ["kship", "ship", "e2"] },
              { label: "tax got nothing → default 0.2", show: ["tax"] },
            ],
            caption: "Rule behind the errors: each parameter gets **exactly one** value. Missing or twice = `TypeError`. Result 120.0 (Example 3).",
          },
        },
        {
          type: "compare",
          left: { title: "Reader counts positions", tone: "warning", blocks: [{ type: "code", lang: "python", code: "clean(text, False, True, 2)" }] },
          right: { title: "Reads itself", tone: "result", blocks: [{ type: "code", lang: "python", code: "clean(text, lower=False)" }] },
          verdict: "Design: essential inputs first without defaults; optional settings (delimiter, decimals, drop empty rows) after them with defaults.",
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
        { type: "code", lang: "text", code: "def f(a, b, c=10):            # c has a default\ndef f(a, *args):              # extra positionals in a tuple\ndef f(a, **kwargs):           # extra keywords in a dict\ndef f(a, b=1, *args, **kwargs):\n\nf(1, 2)                       # positional\nf(1, c=5)                     # keyword\nf(*[1, 2, 3])                 # unpack a sequence\nf(**{\"a\": 1, \"c\": 5})         # unpack a dictionary\nglobal name                   # inside a function: assign to the global name" },
        { type: "table", columns: ["Item", "Meaning"], rows: [
          ["local scope", "names created in the current call; gone afterwards"],
          ["global scope", "names created at the top level of the file"],
          ["`param=default`", "optional parameter, default evaluated once at definition"],
          ["keyword argument", "`name=value` in a call"],
          ["`*args`", "tuple of extra positional arguments"],
          ["`**kwargs`", "dictionary of extra keyword arguments"],
          ["`x is None`", "the safe test for a missing optional argument"],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: scope and defaults",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Local, global and shadowing", "Example 2: Default parameters"],
      blocks: [
        { type: "code", lang: "python", code: "rate = 0.2\n\ndef fee_local(amount):\n    rate = 0.5\n    return amount * rate\n\ndef fee_global(amount):\n    return amount * rate\n\nprint(fee_local(100), fee_global(100), rate)\n\ncount = 0\ndef bump():\n    global count\n    count += 1\n\nbump()\nbump()\nprint(count)", caption: "Example 1", annotations: [
          { line: 4, note: "Local `rate` shadows the global." },
          { line: 8, note: "Reads the global." },
          { line: 14, note: "`global`: assignments change the global." },
        ] },
        { type: "code", lang: "text", code: "50.0 20.0 0.2\n2", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "def total(price, tax=0.2, shipping=5):\n    return round(price * (1 + tax) + shipping, 2)\n\nprint(total(100))\nprint(total(100, 0.1))\nprint(total(100, 0.1, 0))", caption: "Example 2", annotations: [
          { line: 4, note: "Both defaults: 100 × 1.2 + 5." },
          { line: 6, note: "No defaults used." },
        ] },
        { type: "code", lang: "text", code: "125.0\n115.0\n110.0", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: keywords, the mutable default fix",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: Keyword arguments", "Example 4: The mutable default trap and its fix"],
      blocks: [
        { type: "code", lang: "python", code: "def total(price, tax=0.2, shipping=5):\n    return round(price * (1 + tax) + shipping, 2)\n\nprint(total(100, shipping=0))\nprint(total(shipping=0, price=100, tax=0.1))\nprint(total(50, tax=0.0))", caption: "Example 3", annotations: [
          { line: 4, note: "Skip `tax`, override only `shipping` (the traced call)." },
          { line: 5, note: "Keyword order does not matter." },
        ] },
        { type: "code", lang: "text", code: "120.0\n110.0\n55.0", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "def bad_add(item, items=[]):\n    items.append(item)\n    return items\n\ndef good_add(item, items=None):\n    if items is None:\n        items = []\n    items.append(item)\n    return items\n\nprint(bad_add(\"a\"))\nprint(bad_add(\"b\"))\nprint(good_add(\"a\"))\nprint(good_add(\"b\"))", caption: "Example 4", annotations: [
          { line: 1, note: "One list reused across calls." },
          { line: 6, note: "New list on every call." },
        ] },
        { type: "code", lang: "text", code: "['a']\n['a', 'b']\n['a']\n['b']", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: *args/**kwargs and a flexible report",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 5: *args and **kwargs", "Example 6: A flexible report function"],
      blocks: [
        { type: "code", lang: "python", code: "def average(*numbers):\n    if not numbers:\n        return None\n    return sum(numbers) / len(numbers)\n\ndef describe(**fields):\n    parts = []\n    for key in sorted(fields):\n        parts.append(f\"{key}={fields[key]}\")\n    return \", \".join(parts)\n\nprint(average(4, 8, 6))\nprint(average())\nprint(describe(name=\"Ada\", age=36, city=\"London\"))\nprint(describe())\nvalues = [10, 20, 60]\nprint(average(*values))\noptions = {\"city\": \"Paris\", \"name\": \"Bo\"}\nprint(describe(**options))", caption: "Example 5", annotations: [
          { line: 2, note: "Empty tuple: return early." },
          { line: 8, note: "Sorted keys: stable output." },
          { line: 17, note: "Unpack a list into the call." },
          { line: 19, note: "Unpack a dictionary into the call." },
        ] },
        { type: "code", lang: "text", code: "6.0\nNone\nage=36, city=London, name=Ada\n\n30.0\ncity=Paris, name=Bo", caption: "Output shown in the lesson. The blank line is `describe()` returning `\"\"`." },
        { type: "code", lang: "python", code: "def report(title, *values, decimals=1, unit=\"\", **notes):\n    \"\"\"Return a one-line report of the values with optional notes.\"\"\"\n    total = sum(values)\n    line = f\"{title}: n={len(values)}, total={total:.{decimals}f}{unit}\"\n    for key in sorted(notes):\n        line += f\" [{key}: {notes[key]}]\"\n    return line\n\nprint(report(\"Sales\", 120.5, 99.25, 80))\nprint(report(\"Sales\", 120.5, 99.25, 80, decimals=2, unit=\" EUR\"))\nprint(report(\"Visits\", 10, 20, source=\"web\", region=\"EU\"))\nprint(report(\"Empty\"))", caption: "Example 6: every kind of parameter", annotations: [
          { line: 1, note: "After `*values`: keyword-only, so never filled by accident." },
          { line: 4, note: "Nested `{decimals}` sets the precision." },
        ] },
        { type: "code", lang: "text", code: "Sales: n=3, total=299.8\nSales: n=3, total=299.75 EUR\nVisits: n=2, total=30.0 [region: EU] [source: web]\nEmpty: n=0, total=0.0", caption: "Output shown in the lesson." },
        { type: "table", columns: ["call", "title", "values", "decimals", "unit", "notes"], rows: [
          ["3rd", "\"Visits\"", "(10, 20)", "1 (default)", "\"\" (default)", "{'source': 'web', 'region': 'EU'}"],
        ], caption: "How the third call's arguments are distributed (follows from the definition and the printed output)." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "12",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Flexible functions at work", columns: [{ title: "Tool" }, { title: "Job" }], rows: [
          { label: "Configurable cleaning", cells: ["defaults + keywords", "`clean(text, lower=True, strip=True)`; override one option by name"] },
          { label: "Flexible aggregation", cells: ["`*values`", "two numbers or two hundred, no list needed"] },
          { label: "Passing options through", cells: ["`**kwargs`", "a wrapper forwards settings; heavy use in data libraries"] },
          { label: "No hidden state", cells: ["scope rules", "no function silently changes a value used elsewhere in a pipeline"] },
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
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "prose", md: "Assigning inside to change a global · `count += 1` on a global · `items=[]` default · `def f(a=1, b):` · `total(100, price=50)` · `args.append(x)`" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "prose", md: "Return the value, assign outside · pass `count` in and return it · `items=None` + new list inside · non-defaults first · one value per parameter · `list(args)`" }] },
        },
        { type: "bullets", style: "cross", items: [
          "`UnboundLocalError: cannot access local variable 'count' where it is not associated with a value`.",
          "`SyntaxError: non-default argument follows default argument`.",
          "`TypeError: total() got multiple values for argument 'price'`.",
          "`*args` is a tuple: `args.append(x)` fails with `AttributeError`.",
        ] },
        { type: "glossary", items: [
          { term: "Scope", md: "local first, then global; `global` is a last resort" },
          { term: "Order", md: "`def f(a, b=1, *args, **kwargs)`" },
          { term: "Defaults", md: "evaluated once; `None` for mutable defaults" },
          { term: "Unpack", md: "`f(*seq)` and `f(**mapping)` in the call" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 17 preview",
      kicker: "14",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Signature", md: "`summary(label, *scores, passmark=50, **extra)`." },
          { title: "Return", md: "`Maths: 3 scores, 2 pass` (scores at or above `passmark`), then ` | key=value` per extra keyword, alphabetical." },
          { title: "Check", md: "`summary(\"Maths\", 45, 60, 80, teacher=\"Ng\", term=2)` → `Maths: 3 scores, 2 pass | teacher=Ng | term=2`; `summary(\"Art\", 30, passmark=20)` → `Art: 1 scores, 1 pass`." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 17 (lambda, map, filter, sorted(key=...))", md: "How would you sort a list of dictionaries by one of their keys? It needs a **function as a parameter**." },
      ],
    },
  ],
  takeaways: [
    "Lookup is local first, then global; assigning makes a name local unless `global` is used.",
    "Prefer parameters and `return` over `global`.",
    "Defaults are evaluated once at definition: use `None`, never a list or dictionary.",
    "Keyword arguments match by name and come after positional ones in a call.",
    "`*args` is a tuple, `**kwargs` a dictionary; `*` and `**` also unpack in a call.",
    "Parameter order: normal, defaults, `*args`, `**kwargs`.",
  ],
});
