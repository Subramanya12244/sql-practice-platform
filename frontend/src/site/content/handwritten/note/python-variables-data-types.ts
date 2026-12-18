import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/python/python-variables-data-types.md (/notes/python-variables-data-types). Converter D2. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:python-variables-data-types",
  sourceHash: "1e4f80665c14",
  title: "Variables and data types: names, objects, explicit conversion",
  summary: "A variable is a name bound to an object; scalars such as int, float, str and tuple are immutable, raw text is converted explicitly into int, Decimal, date or None at the pipeline edge, and money uses Decimal or integer cents, never float.",
  author: "D2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H3r", notes: ["Content: read source and note side by side in full; sourceHash matches. Definition, 3 why-it-matters points, 4 how-it-works points, syntax, Money (Decimal or integer cents) callout, 4 mistakes, 3 best practices, 3 exercises and 4 interview answers match the source; source code blocks 0, 1, 3 verbatim, Mermaid redrawn with the same 5 nodes and 5 edges (yes/no branches correct); all 4 examples run in CPython 3.14 and match the pasted output (binding/immutability, core types incl. 181 days, CSV converter, float drift/quantize 1.31/divmod [334, 333, 333]); trace and walkthrough line refs checked against each code block; binding concept map (b = a shares one list, x += 1 rebinds to a new int) matches the trace; takeaways = Quick revision verbatim.", "Visual (H3r): preview build dist-site-h3r, e2e/dual-qa-h3r.spec.ts at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no horizontal overflow, format switcher present, one h1 and no skipped heading levels, every diagram SVG non-empty, no clipped or overlapping SVG text, axe colour contrast clean. Mobile-dark screenshots of every figure read (docs/dual-format/qa/screens/H3r/). Rule 9 checked: edge directions, node meanings and walkthrough/annotation line refs match the code. PDF (src/test/dualQaPdfH3.test.ts, h3-pdf.json): renders, every heading present, nothing outside the page, no blank page."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Variable", md: "A **name bound to an object**. Types live on objects, not on names. Core scalars: `int`, `float`, `bool`, `str`, `NoneType`, plus `decimal.Decimal` and `datetime` from the standard library." },
        { type: "prose", md: "Raw data arrives as **text**. Turning `\"19.99\"`, `\"\"` and `\"1997-07-04\"` into the right Python types is the first step of every load." },
        {
          type: "comparison",
          title: "Why types matter",
          columns: [{ title: "Looks fine", tone: "warning" }, { title: "Actually", tone: "result" }],
          rows: [
            { label: "Strings", cells: ["`\"10\" + \"5\"`", "`\"105\"`: concatenation, not 15"], verdict: "bad" },
            { label: "Money", cells: ["`float`", "cannot store most cents exactly"], verdict: "bad" },
            { label: "Missing", cells: ["`\"\"` (empty string)", "is **not** SQL `NULL`; `None` is"], verdict: "neutral" },
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: binding, immutability, conversion",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Assignment binds names to objects; it never copies",
            desc: "a = [1, 2] then b = a: both names point to the same list object, so appending through b changes what a shows. x = 10 then y = x points both to the int 10; x += 1 cannot change the immutable int, so x is rebound to a new object 11 while y still names 10.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "mut", label: "mutable list: shared", tone: "warning", style: "dashed" },
              { id: "imm", label: "immutable int: rebound", tone: "result", style: "dashed" },
            ],
            nodes: [
              { id: "a", label: "a", shape: "pill", group: "mut" },
              { id: "b", label: "b", shape: "pill", group: "mut" },
              { id: "list", label: "list [1, 2, 3]", sub: "one object", group: "mut", tone: "warning" },
              { id: "x", label: "x", shape: "pill", group: "imm" },
              { id: "y", label: "y", shape: "pill", group: "imm" },
              { id: "i10", label: "int 10", group: "imm" },
              { id: "i11", label: "int 11", sub: "new object", group: "imm", tone: "result" },
            ],
            edges: [
              { from: "a", to: "list" },
              { from: "b", to: "list", label: "b = a" },
              { from: "y", to: "i10", label: "y = x" },
              { from: "x", to: "i11", label: "after x += 1" },
              { from: "x", to: "i10", label: "before", style: "dotted" },
            ],
          },
        },
        {
          type: "trace",
          code: "a = [1, 2]\nb = a\nb.append(3)\nx = 10\ny = x\nx += 1",
          steps: [
            { line: 1, vars: { a: "→ list#1 [1, 2]" } },
            { line: 2, vars: { a: "→ list#1", b: "→ list#1" }, note: "Same object: `a is b` is True." },
            { line: 3, vars: { a: "→ list#1 [1, 2, 3]", b: "→ list#1 [1, 2, 3]" }, note: "Mutation is visible through both names." },
            { line: 5, vars: { x: "→ 10", y: "→ 10" } },
            { line: 6, vars: { x: "→ 11 (new int)", y: "→ 10" }, note: "Immutable: `+=` rebinds `x`, `y` is untouched." },
          ],
        },
        {
          type: "example",
          example: {
            title: "Binding, immutability, explicit conversion, truthiness",
            lang: "python",
            code: "a = [1, 2]\nb = a                       # binds a second name, no copy\nb.append(3)\nprint(a, a is b)\n\nx = 10\ny = x\nx += 1                      # int is immutable: x now names a new object\nprint(x, y)\n\nprint(\"10\" + \"5\", int(\"10\") + int(\"5\"))\nprint(type(3.5).__name__, isinstance(True, int))\nprint(bool(\"False\"), bool(\"\"), bool(\"0\"))\ntry:\n    int(\"3.0\")\nexcept ValueError as e:\n    print(\"ValueError:\", e)\nprint(int(float(\"3.0\")))",
            run: "cpython",
            output: { kind: "text", text: "[1, 2, 3] True\n11 10\n105 15\nfloat True\nTrue False True\nValueError: invalid literal for int() with base 10: '3.0'\n3" },
            walkthrough: [
              { lines: [1, 4], md: "Two names, one list." },
              { lines: [6, 9], md: "`x += 1` makes a new int; `y` keeps 10." },
              { lines: [11, 12], md: "String `+` concatenates; `type()` and `isinstance()` inspect types (`bool` is a subclass of `int`)." },
              { lines: [13, 13], md: "Exercise 3: any non-empty string is truthy, even `\"False\"` and `\"0\"`." },
              { lines: [14, 18], md: "Exercise 1: `int(\"3.0\")` raises; go through `float` first." },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: bind, convert, mark missing",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "name: type = value          # type hint is optional\ncount = int(text)\nprice = Decimal(text)\nwhen = datetime.strptime(text, \"%Y-%m-%d\")\nmissing = None",
          annotations: [
            { line: 1, note: "Type hint is optional and not enforced at runtime." },
            { line: 2, note: "Explicit conversion from text." },
            { line: 3, note: "Exact decimal: build it from the **string**." },
            { line: 4, note: "Parse dates with an explicit format." },
            { line: 5, note: "`None` = SQL `NULL`." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: float vs Decimal, conversions, dates, truthiness",
      kicker: "4",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Core types in action",
            lang: "python",
            code: "from decimal import Decimal\nfrom datetime import datetime, date\n\nprint(0.1 + 0.2 == 0.3)                       # False\nprint(Decimal(\"0.1\") + Decimal(\"0.2\"))        # 0.3\nprint(int(\"42\") + 1, float(\"3.5\") * 2)\nd = datetime.strptime(\"1997-07-04\", \"%Y-%m-%d\").date()\nprint(d, d.isoformat(), (date(1998, 1, 1) - d).days)\nprint(bool(\"\"), bool(\"0\"), bool(0), None is None)",
            run: "cpython",
            output: { kind: "text", text: "False\n0.3\n43 7.0\n1997-07-04 1997-07-04 181\nFalse True False True" },
            walkthrough: [
              { lines: [4, 5], md: "Binary floats miss `0.3`; `Decimal` from strings is exact." },
              { lines: [6, 6], md: "Explicit `int()` and `float()`." },
              { lines: [7, 8], md: "`strptime` with a format, `.date()`, ISO output, and date arithmetic in days." },
              { lines: [9, 9], md: "`\"\"` and `0` are falsy, `\"0\"` is truthy; test `None` with `is`." },
            ],
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture and practical example: type every value at the edge",
      kicker: "5",
      layout: "wide",
      covers: ["Architecture", "Practical example"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Every incoming value passes a typing step before it is loaded",
            desc: "A raw text value is checked for emptiness. Empty becomes None. Otherwise it is cast to int, Decimal or date. Both paths end as a typed column that is loaded.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "raw", label: "Raw text value", shape: "doc" },
              { id: "empty", label: "Empty?", shape: "diamond" },
              { id: "none", label: "None", sub: "→ SQL NULL", tone: "warning" },
              { id: "cast", label: "Cast to int, Decimal or date", tone: "definition" },
              { id: "load", label: "Load as typed column", tone: "result", shape: "db" },
            ],
            edges: [
              { from: "raw", to: "empty" },
              { from: "empty", to: "none", label: "yes" },
              { from: "empty", to: "cast", label: "no" },
              { from: "cast", to: "load" },
              { from: "none", to: "load" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "A safe converter for CSV fields",
            lang: "python",
            code: "from decimal import Decimal, InvalidOperation\nfrom datetime import datetime\n\ndef to_decimal(text):\n    text = (text or \"\").strip()\n    if not text:\n        return None\n    try:\n        return Decimal(text)\n    except InvalidOperation:\n        return None\n\ndef to_date(text):\n    text = (text or \"\").strip()\n    return datetime.strptime(text, \"%Y-%m-%d\").date() if text else None\n\nrow = {\"unit_price\": \" 18.00\", \"discount\": \"\", \"order_date\": \"1996-07-04\"}\nclean = {\n    \"unit_price\": to_decimal(row[\"unit_price\"]),\n    \"discount\": to_decimal(row[\"discount\"]),\n    \"order_date\": to_date(row[\"order_date\"]),\n}\nprint(clean)",
            run: "cpython",
            output: { kind: "text", text: "{'unit_price': Decimal('18.00'), 'discount': None, 'order_date': datetime.date(1996, 7, 4)}" },
            walkthrough: [
              { lines: [5, 7], md: "`(text or \"\")` also handles `None`; strip, and empty means `None`." },
              { lines: [8, 11], md: "Unparseable text becomes `None` instead of crashing." },
              { lines: [13, 15], md: "Explicit date format; empty → `None`." },
              { lines: [17, 23], md: "One raw row in, one typed row out." },
            ],
          },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["field", "raw text"], rows: [["unit_price", "\" 18.00\""], ["discount", "\"\""], ["order_date", "\"1996-07-04\""]] }],
          op: "to_decimal / to_date",
          opLang: "python",
          output: { type: "table", columns: ["field", "typed value"], rows: [["unit_price", "Decimal('18.00')"], ["discount", "None"], ["order_date", "date(1996, 7, 4)"]], highlightRows: [1], tone: "result" },
          caption: "Text in, typed values out (from the executed run above). The empty discount becomes `None`.",
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes, money, best practices",
      kicker: "6",
      tone: "warning",
      layout: "wide",
      covers: ["Common mistakes", "Money: Decimal or integer cents", "Performance and best practices"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Avoid", tone: "warning",
            blocks: [{ type: "bullets", style: "cross", items: [
              "`float` for money.",
              "Treating `\"\"` and `None` the same without deciding explicitly.",
              "`== None`.",
              "Parsing dates without an explicit format.",
            ] }],
          },
          right: {
            title: "Do", tone: "result",
            blocks: [{ type: "bullets", style: "check", items: [
              "`Decimal` (maps to PostgreSQL `numeric`).",
              "Decide: empty string → `None` or keep it.",
              "`is None`.",
              "`datetime.strptime(text, \"%Y-%m-%d\")`.",
            ] }],
          },
        },
        { type: "callout", tone: "warning", title: "Money: Decimal or integer cents", md: "Never add or round money as a `float`: `0.1 + 0.2` is `0.30000000000000004` and `round(1.005, 2)` is `1.0`, so totals drift by a cent and reconciliations report **false mismatches**. Parse with `Decimal(text)` (never `Decimal(0.1)`), round **once at the end** with `quantize(Decimal(\"0.01\"), rounding=ROUND_HALF_UP)`, or store **integer cents** and split remainders explicitly." },
        {
          type: "example",
          example: {
            title: "Float drift, Decimal from text, quantize once, split cents",
            lang: "python",
            code: "from decimal import Decimal, ROUND_HALF_UP\n\nprint(0.1 + 0.2, round(1.005, 2))\nprint(Decimal(19.99))                 # the float's exact binary value\nprint(Decimal(\"19.99\"))               # the exact text value\n\ntotal = sum(Decimal(t) for t in [\"0.10\", \"0.20\", \"1.005\"])\nprint(total, total.quantize(Decimal(\"0.01\"), rounding=ROUND_HALF_UP))\n\ncents = 1000                          # 10.00 split three ways in integer cents\nshare, rest = divmod(cents, 3)\nparts = [share + 1 if i < rest else share for i in range(3)]\nprint(parts, sum(parts))",
            run: "cpython",
            output: { kind: "text", text: "0.30000000000000004 1.0\n19.989999999999998436805981327779591083526611328125\n19.99\n1.305 1.31\n[334, 333, 333] 1000" },
            walkthrough: [
              { lines: [3, 3], md: "Both float surprises from the source, executed." },
              { lines: [4, 5], md: "Exercise 2: `Decimal(19.99)` keeps the float's imprecise binary value; the string keeps `19.99`." },
              { lines: [7, 8], md: "Sum exact decimals, then round once with `ROUND_HALF_UP`." },
              { lines: [10, 13], md: "Integer cents: `divmod` gives 333 r 1; the remainder goes to the first part, so the parts still add up to 1000." },
            ],
          },
        },
        { type: "margin", tone: "result", md: "Practice: the Python exercises *Exact Invoice Total with Decimal*, *Split an Amount into Cents* and *A Money Value Object*." },
        {
          type: "steps",
          items: [
            { title: "Convert once, at the edge of the pipeline", tone: "result" },
            { title: "Large columns: vectorised pandas", md: "`pd.to_numeric`, `pd.to_datetime`." },
            { title: "Timezone-aware event times", md: "`datetime.now(timezone.utc)`." },
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "7",
      covers: [
        "Exercises",
        "Interview questions",
        "Why is `0.1 + 0.2 != 0.3` in Python?",
        "What is the difference between `is` and `==`?",
        "Which types are immutable?",
        "How does Python None relate to SQL NULL?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "What does `int(\"3.0\")` do?", md: "Raises `ValueError`. Use `int(float(\"3.0\"))` or `Decimal` (run in section 2)." },
            { title: "`Decimal(\"19.99\")` not `Decimal(19.99)`?", md: "The float literal is already imprecise; a string keeps the exact value (run in section 6)." },
            { title: "Is `bool(\"False\")` true or false?", md: "`True`: any non-empty string is truthy." },
            { title: "Why is `0.1 + 0.2 != 0.3`?", md: "Floats are binary IEEE 754; 0.1 has no exact binary form. Use `Decimal` or `math.isclose`." },
            { title: "`is` vs `==`?", md: "`is` checks identity (same object), `==` checks equality. Use `is` for `None`." },
            { title: "Which types are immutable?", md: "`int`, `float`, `bool`, `str`, `tuple`, `frozenset`, `bytes`." },
            { title: "None vs SQL NULL?", md: "DB-API drivers map `None` to `NULL` both ways." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Names bind to objects; types live on objects.",
    "`Decimal(str)` for money.",
    "`None` is SQL `NULL`; test with `is None`.",
    "`datetime.strptime(text, fmt)` parses dates.",
    "Empty string is falsy, `\"0\"` is truthy.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn as the typing-step flow diagram in section 5." }],
});
