import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d005.md (Daily day 5). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d005",
  sourceHash: "fd83c60b6412",
  title: "Day 5: f-strings, format specifications, input() and print options",
  summary: "Build text from values with f-strings, control decimals, separators, width, alignment and padding with format specifications, read typed input as text and convert it, and shape print() output with sep and end.",
  author: "F1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H1", notes: ["Read source and note side by side in full. All Understand subsections are taught: f-strings, the 6 format-spec rules, input(), stdin and EOFError, the type trap, sep/end, and both misconceptions. Also checked: the spec table (8 rows), real-world applications, all 7 common mistakes (compare + bullets), revision notes, the revision task and the Day 6 prep. Key takeaways were carried into takeaways faithfully.", "All 18 source code blocks appear verbatim (whitespace-normalised), including stdin and output blocks. Printed outputs are labelled 'Output shown in the lesson'.", "Ran the one added cpython example (alignment + grouping + order_000042.csv) with .venv-daily python -I: output matches. Added diagram values were checked against Example 1 and Example 4. Minor: the type-trap row '12 (after strip())' implies strip() is needed; int('  12  ') already works. That is not false, so the note does not fail.", "Visual: screenshots OK."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Build text from variables and expressions with **f-strings**.",
          "Control decimals, thousands separators, width, alignment, zero padding and percentages with **format specifications**.",
          "Read typed input with `input()` and convert it to the number you need.",
          "Change how `print()` separates values and ends lines with `sep` and `end`.",
          "Lay out a small aligned text report.",
        ] },
      ],
    },
    {
      id: "problem",
      heading: "The problem with building text by hand",
      kicker: "2",
      covers: ["Understand", "The problem with building text by hand"],
      blocks: [
        {
          type: "compare",
          left: { title: "By hand with +", tone: "warning", blocks: [{ type: "prose", md: "`\"Total: \" + str(total)`: every number needs `str()`, every space is typed by hand. Long messages get hard to read and easy to get wrong." }] },
          right: { title: "f-string", tone: "result", blocks: [{ type: "prose", md: "`f\"Total: {total}\"`: values are converted and inserted for you." }] },
          verdict: "Programs spend much of their time turning values into text such as \"Loaded 120 rows in 3.2 seconds\".",
        },
      ],
    },
    {
      id: "f-strings",
      heading: "f-strings",
      kicker: "3",
      covers: ["f-strings"],
      blocks: [
        { type: "callout", tone: "definition", title: "f-string (formatted string literal)", md: "A string with `f` **directly before** the opening quote. Each `{ }` is a **placeholder**: Python evaluates the code inside and puts the result into the text, already converted, so no `str()`." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How Python fills one placeholder",
            desc: "Python finds a placeholder, evaluates the expression between the braces, converts the result to text, and puts it into the string in place of the braces.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "f\"Revenue: {orders * price}\"", shape: "doc" },
              { id: "ev", label: "evaluate", sub: "12 * 4.5 → 54.0", tone: "definition" },
              { id: "txt", label: "to text", sub: "\"54.0\"" },
              { id: "out", label: "Revenue: 54.0", tone: "result" },
            ],
            edges: [
              { from: "src", to: "ev", label: "code in { }" },
              { from: "ev", to: "txt" },
              { from: "txt", to: "out", label: "inserted" },
            ],
            caption: "Values from Example 1 (`orders = 12`, `price = 4.5`).",
          },
        },
        { type: "comparison", title: "What can go in the braces", columns: [{ title: "Example" }], rows: [
          { label: "a variable", cells: ["`{name}`"] },
          { label: "an expression", cells: ["`{price * quantity}`"] },
          { label: "a method call", cells: ["`{name.upper()}`"] },
          { label: "quotes inside", cells: ["use the **other** kind: `f\"{data['key']}\"`"] },
        ] },
        {
          type: "compare",
          left: { title: "No f: no error, no placeholders", tone: "warning", blocks: [{ type: "prose", md: "`\"Hello, {name}\"` prints exactly `Hello, {name}`." }] },
          right: { title: "A real brace", tone: "definition", blocks: [{ type: "prose", md: "Double it: `f\"{{done}}\"` shows `{done}`." }] },
        },
      ],
    },
    {
      id: "format-specs",
      heading: "Format specifications",
      kicker: "4",
      layout: "wide",
      covers: ["Format specifications"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Anatomy of {value:spec}: optional parts in a fixed order",
            desc: "After the colon come, in order: alignment (<, >, ^), a 0 for zero padding, width, a comma for thousands separators, a dot and precision, and a type letter f, d or %. Every part is optional.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "colon", label: ":", sub: "starts the spec", shape: "pill" },
              { id: "align", label: "align", sub: "<  >  ^", tone: "definition" },
              { id: "width", label: "[0]width", sub: "8 · 05 pads with zeros", tone: "definition" },
              { id: "group", label: ",", sub: "thousands", tone: "definition" },
              { id: "prec", label: ".precision", sub: ".2 decimals", tone: "definition" },
              { id: "type", label: "type", sub: "f float · d whole · % percent", tone: "advanced" },
            ],
            edges: [
              { from: "colon", to: "align" },
              { from: "align", to: "width" },
              { from: "width", to: "group" },
              { from: "group", to: "prec" },
              { from: "prec", to: "type" },
            ],
            notes: [{ target: "align", md: "Alignment comes **before** the width: `{x:>8}`, not `{x:8>}`.", tone: "warning" }],
          },
        },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["value", "spec"], rows: [["3.14159", ".2f"], ["2", ".2f"], ["1234567.5", ",.2f"], ["0.256", ".1%"], ["42", "05d"]] }],
          op: "f\"{value:spec}\"",
          opLang: "python",
          output: { type: "table", columns: ["text shown"], rows: [["3.14"], ["2.00"], ["1,234,567.50"], ["25.6%"], ["00042"]] },
          caption: "`.1%` multiplies by 100 for you. `.2f` always shows two decimals: the usual tool for money.",
        },
        { type: "bullets", style: "dot", items: [
          "**Width** `{x:8}`: minimum field width, padded with spaces.",
          "**Defaults**: text aligns left, numbers right; `{name:<10}` and `{amount:>8.2f}` make columns line up.",
          "`d` means whole number.",
        ] },
        { type: "callout", tone: "warning", title: "Display, not value", md: "A spec returns **text**; the variable keeps all its digits. Show formatted strings, do not calculate with them. Need the rounded number? `round()`." },
        {
          type: "example",
          example: {
            title: "All the parts together: alignment + width + grouping + precision",
            lang: "python",
            code: "amount = 1234567.891\nprint(f\"|{amount:>15,.2f}|\")\nprint(f\"|{amount:<15,.2f}|\")\nprint(f\"|{amount:^15,.2f}|\")\nprint(f\"order_{42:06d}.csv\")",
            run: "cpython",
            output: { kind: "text", text: "|   1,234,567.89|\n|1,234,567.89   |\n| 1,234,567.89  |\norder_000042.csv" },
            walkthrough: [
              { lines: [2, 4], md: "Same value, 15-character field: right, left, centred. Bars show the padding; the extra space in a centred field goes on the right." },
              { lines: [5, 5], md: "Zero padding to width 6, as in the lesson's file-name application." },
            ],
          },
        },
      ],
    },
    {
      id: "input",
      heading: "Reading input with input()",
      kicker: "5",
      covers: ["Reading input with input()"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Each input() call consumes the next line of stdin",
            desc: "stdin holds the lines Grace and 36. The first input() returns the text Grace; the second returns the text 36, which int() converts to the number 36. A third call with no line left raises EOFError.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "stdin", label: "stdin", sub: "Grace / 36", shape: "queue" },
              { id: "i1", label: "input() #1", sub: "→ \"Grace\" (str)", tone: "definition" },
              { id: "i2", label: "input() #2", sub: "→ \"36\" (str)", tone: "definition" },
              { id: "conv", label: "int(...)", sub: "→ 36 (int)", tone: "result" },
              { id: "i3", label: "input() #3", sub: "no line left: EOFError", tone: "warning" },
            ],
            edges: [
              { from: "stdin", to: "i1", label: "line 1" },
              { from: "stdin", to: "i2", label: "line 2" },
              { from: "i2", to: "conv" },
              { from: "stdin", to: "i3", style: "dotted" },
            ],
            caption: "Lines from Example 4.",
          },
        },
        { type: "glossary", items: [
          { term: "input()", md: "Pauses, reads **one line**, returns it as a string **without** the final line break." },
          { term: "stdin", md: "Standard input, the stream a program reads from. In DataForge exercises: the box of lines supplied." },
          { term: "input(\"Name: \")", md: "Prints the prompt first; the prompt is **output**, so today's exercises use plain `input()`." },
        ] },
      ],
    },
    {
      id: "input-trap",
      heading: "The input() type trap",
      kicker: "6",
      tone: "warning",
      covers: ["The input() type trap"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["typed", "input() returns"], rows: [["5", "\"5\" (str)"], ["  12  ", "\"  12  \" (str)"], ["abc", "\"abc\" (str)"]] }],
          op: "int(...) / float(...), strip() first if needed",
          opLang: "text",
          output: { type: "table", columns: ["converted"], rows: [["5"], ["12 (after strip())"], ["ValueError"]], highlightRows: [2], tone: "warning" },
          caption: "`input()` **always** returns `str`. Unconverted, `\"5\" + \"5\"` gives `\"55\"` or you get a `TypeError`. Invalid text → `ValueError` (handling comes later).",
        },
      ],
    },
    {
      id: "sep-end",
      heading: "print() options: sep and end",
      kicker: "7",
      covers: ["print() options: sep and end"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "print(a, b, c, sep=..., end=...): where each option goes",
            desc: "sep is placed between values (default one space); end is added after the last value (default a newline, which is why each print starts a new line).",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "a", label: "value 1" },
              { id: "s1", label: "sep", sub: "default \" \"", shape: "pill", tone: "definition" },
              { id: "b", label: "value 2" },
              { id: "s2", label: "sep", shape: "pill", tone: "definition" },
              { id: "c", label: "value 3" },
              { id: "e", label: "end", sub: "default newline", shape: "pill", tone: "advanced" },
            ],
            edges: [
              { from: "a", to: "s1" }, { from: "s1", to: "b" }, { from: "b", to: "s2" }, { from: "s2", to: "c" }, { from: "c", to: "e" },
            ],
          },
        },
        { type: "comparison", title: "Common settings", columns: [{ title: "Effect" }], rows: [
          { label: "`sep=\"\"`", cells: ["no spaces"] },
          { label: "`sep=\"-\"`", cells: ["joined with hyphens"] },
          { label: "`sep=\"\\n\"`", cells: ["each value on its own line"] },
          { label: "`end=\"\"`", cells: ["stay on the line; the next `print()` continues it"] },
        ], note: "Write the names out: `print(a, b, sep=\", \")`." },
      ],
    },
    {
      id: "misconception",
      heading: "Common misconceptions",
      kicker: "8",
      tone: "warning",
      covers: ["Common misconception"],
      blocks: [
        {
          type: "compare",
          left: { title: "Belief", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["`input()` returns a number when a number is typed.", "`f\"{x:.2f}\"` changes `x`."] }] },
          right: { title: "Truth", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["It returns text, always.", "It only produces a formatted string; `x` keeps all its digits."] }] },
        },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "9",
      covers: ["Why it matters"],
      blocks: [
        { type: "bullets", style: "arrow", items: [
          "Reports, logs, dashboards and exports need a consistent layout: same decimals, aligned columns, percentages as percentages.",
          "`input()` is how a script receives parameters: a file name, a date, a threshold.",
          "Together: a program someone other than its author can use.",
        ] },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "10",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: "f\"text {expression} more text {expression:spec}\"", caption: "`f` switches placeholders on; `:spec` controls the display." },
        { type: "code", lang: "text", code: "{value:[align][width][,][.precision][type]}", caption: "Every part optional; a `0` before the width pads with zeros." },
        { type: "code", lang: "python", code: "text = input()\ncount = int(input())\nprice = float(input())", annotations: [{ line: 1, note: "Always a string." }, { line: 2, note: "Convert for whole numbers..." }, { line: 3, note: "...or decimals." }] },
        { type: "code", lang: "python", code: "print(value1, value2, sep=\"-\", end=\"\")", caption: "`sep` between the values, `end` after the last one." },
        { type: "table", columns: ["Spec", "Example", "Result"], rows: [
          ["`.2f`", "`f\"{3.14159:.2f}\"`", "`3.14`"],
          ["`,.2f`", "`f\"{1234567.5:,.2f}\"`", "`1,234,567.50`"],
          ["`.1%`", "`f\"{0.256:.1%}\"`", "`25.6%`"],
          ["`>6`", "`f\"{42:>6}\"`", "four spaces, then `42`"],
          ["`<6`", "`f\"{'ab':<6}\"`", "`ab`, then four spaces"],
          ["`^7`", "`f\"{'ab':^7}\"`", "two spaces, `ab`, three spaces"],
          ["`05d`", "`f\"{42:05d}\"`", "`00042`"],
          ["`02d`", "`f\"{7:02d}\"`", "`07`"],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Learn by example: placeholders and specs",
      kicker: "11",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: f-string placeholders", "Example 2: Format specifications"],
      blocks: [
        { type: "code", lang: "python", code: "name = \"Ada\"\norders = 12\nprice = 4.5\nprint(f\"{name} placed {orders} orders\")\nprint(f\"Revenue: {orders * price}\")\nprint(f\"Shout: {name.upper()}\")\nprint(\"Missing the f: {name}\")", caption: "Example 1", annotations: [
          { line: 5, note: "A calculation in the braces." },
          { line: 6, note: "A method call in the braces." },
          { line: 7, note: "No `f`: braces printed literally." },
        ] },
        { type: "code", lang: "text", code: "Ada placed 12 orders\nRevenue: 54.0\nShout: ADA\nMissing the f: {name}", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "amount = 1234567.891\nprint(f\"{amount:.2f}\")\nprint(f\"{amount:,.2f}\")\nprint(f\"{0.256:.1%}\")\nprint(f\"{42:05d}\")\nprint(f\"{2:.2f}\")\nprint(amount)", caption: "Example 2", annotations: [
          { line: 3, note: "Thousands separators + 2 decimals." },
          { line: 7, note: "Variable unchanged: formatting only affects text." },
        ] },
        { type: "code", lang: "text", code: "1234567.89\n1,234,567.89\n25.6%\n00042\n2.00\n1234567.891", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: width and alignment",
      kicker: "12",
      covers: ["Example 3: Width and alignment"],
      blocks: [
        { type: "code", lang: "python", code: "word = \"data\"\nprint(f\"|{word:<10}|\")\nprint(f\"|{word:>10}|\")\nprint(f\"|{word:^10}|\")\nprint(f\"|{3.14159:>10.2f}|\")\nprint(f\"|{7:>4}|{8:>4}|{1000:>6}|\")", annotations: [
          { line: 2, note: "Bars mark the field edges." },
          { line: 5, note: "Width + precision together." },
          { line: 6, note: "Fixed widths make columns line up." },
        ] },
        { type: "code", lang: "text", code: "|data      |\n|      data|\n|   data   |\n|      3.14|\n|   7|   8|  1000|", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-4-5",
      heading: "Examples 4 and 5: reading and converting input",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 4: Reading text and numbers with input()", "Example 5: A calculation from input"],
      blocks: [
        { type: "code", lang: "python", code: "name = input()\nage = int(input())\nprint(f\"Hello, {name}!\")\nprint(f\"Next year you will be {age + 1}.\")\nprint(type(name), type(age))", caption: "Example 4", annotations: [
          { line: 1, note: "Text stays text." },
          { line: 2, note: "Converted, so `age + 1` works (else `TypeError`)." },
        ] },
        { type: "code", lang: "text", code: "Grace\n36", caption: "stdin" },
        {
          type: "trace",
          code: "name = input()\nage = int(input())\nprint(f\"Hello, {name}!\")\nprint(f\"Next year you will be {age + 1}.\")\nprint(type(name), type(age))",
          steps: [
            { line: 1, vars: { name: "'Grace'" }, note: "Consumes stdin line 1." },
            { line: 2, vars: { name: "'Grace'", age: "36" }, note: "Line 2 is `'36'`; `int()` makes it a number." },
            { line: 4, vars: { name: "'Grace'", age: "36" }, note: "`age + 1` → 37 inside the placeholder." },
          ],
        },
        { type: "code", lang: "text", code: "Hello, Grace!\nNext year you will be 37.\n<class 'str'> <class 'int'>", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "product = input().strip()\nprice = float(input())\nquantity = int(input())\ntotal = price * quantity\nprint(f\"{product}: {quantity} x {price:.2f} = {total:,.2f}\")", caption: "Example 5", annotations: [
          { line: 1, note: "`strip()` removes typed spaces." },
          { line: 5, note: "Specs only in the display." },
        ] },
        { type: "code", lang: "text", code: "  Laptop stand\n1249.5\n3", caption: "stdin (note the leading spaces)" },
        { type: "code", lang: "text", code: "Laptop stand: 3 x 1249.50 = 3,748.50", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "example-6",
      heading: "Example 6: sep and end",
      kicker: "14",
      covers: ["Example 6: sep and end"],
      blocks: [
        { type: "code", lang: "python", code: "print(2024, 6, 15, sep=\"-\")\nprint(\"a\", \"b\", \"c\", sep=\"\")\nprint(\"Loading\", end=\"...\")\nprint(\"done\")\nprint(\"x\", \"y\", \"z\", sep=\"\\n\")\nprint(\"Name\", \"City\", sep=\", \", end=\" <- header\\n\")", annotations: [
          { line: 3, note: "`end=\"...\"`: no newline, so..." },
          { line: 4, note: "...`done` continues the same line." },
          { line: 5, note: "One value per line." },
        ] },
        { type: "code", lang: "text", code: "2024-6-15\nabc\nLoading...done\nx\ny\nz\nName, City <- header", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "15",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Formatting and input at work", columns: [{ title: "Tool" }, { title: "Result" }], rows: [
          { label: "Run summaries and logs", cells: ["`,` count · `.2f` seconds · `.1%` share", "`Loaded 1,250 rows in 3.20 s (98.5% valid)`, same shape every run"] },
          { label: "Fixed-width codes", cells: ["`f\"order_{42:06d}.csv\"`", "`order_000042.csv`, which also sorts correctly as text"] },
          { label: "Plain-text tables", cells: ["width + alignment", "readable in a terminal, email or log"] },
          { label: "Scripts with parameters", cells: ["`input()` + conversion", "rerun with new values without editing code; later: CLI arguments and config"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "16",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "prose", md: "`{x:8>}` · `\"Hi {name}\"` · `input() + 1` · `print(a, b, \"-\")`" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "prose", md: "`{x:>8}` · `f\"Hi {name}\"` · `int(input()) + 1` · `print(a, b, sep=\"-\")`" }] },
          verdict: "Alignment before width; `f` prefix; convert input; name the option.",
        },
        { type: "bullets", style: "cross", items: [
          "Spec before the colon, or no colon.",
          "Same kind of quote inside a placeholder as around the string.",
          "A prompt in `input()` when the expected output does not contain it.",
        ] },
        { type: "glossary", items: [
          { term: "f-strings", md: "`f\"{price:.2f}\"` · `f\"{n:,}\"` · `f\"{share:.1%}\"` · `f\"{n:05d}\"` · `f\"{text:<10}\"` · `f\"{num:>8.2f}\"`" },
          { term: "Input", md: "`x = int(input())`, `y = float(input())`; plain `input()` is text" },
          { term: "print", md: "`print(\"a\", \"b\", sep=\"-\")` → `a-b`; `print(\"a\", end=\"\")` stays on the line" },
          { term: "No f", md: "braces print as typed" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 6 preview",
      kicker: "17",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Read three lines", md: "Product name, a decimal price, a whole-number quantity." },
          { title: "Print two lines", md: "`<quantity> x <name> at <price, 2 decimals> = <total, separators + 2 decimals>`, then the quantity zero-padded to seven digits." },
          { title: "Check", md: "Input `Pen`, `1.5`, `2000` → total shows `3,000.00`." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 6 (booleans and comparisons)", md: "In the REPL try `5 > 3`, `5 == 3` and `\"a\" == \"A\"`: each answer is `True` or `False`." },
      ],
    },
  ],
  takeaways: [
    "f-string = `f` prefix; each `{expression}` becomes its value as text.",
    "Spec after the colon: `.2f`, `,`, `%`, width, `<` `>` `^`, `05d`.",
    "Formatting changes the text shown, not the number stored.",
    "`input()` always returns a string: `int()` / `float()` before calculating.",
    "`sep` goes between values, `end` after the last one.",
  ],
});
