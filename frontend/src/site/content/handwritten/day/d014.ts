import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d014.md (Daily day 14). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d014",
  sourceHash: "fcabe8ee4ca4",
  title: "Day 14: Functions: def, parameters, return and docstrings",
  summary: "A function is a named, reusable block: def defines it with parameters, a call passes arguments by position, return hands one value back (None if there is none, a tuple for several), local names vanish after the call, and a docstring documents it for help().",
  author: "F2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP1", notes: ["return-vs-print / diagram \"Every path out of a function returns something\", node `main` | wrong: sub \"lines after a return never run\" sits on the main-work node, which does run on the \"otherwise\" path | right: put it on the `early` node (e.g. \"skips the main work\"); lesson: \"lines after it in the same path never run\".", "defining-and-calling / code `def function_name(parameter1, parameter2):`, annotation line 3 (`return result`) | wrong: note \"Defining does not run it: it only stores it under its name\" describes the `def`, not `return result` | right: move it to line 1 or the caption; give line 3 a note about `return`.", "examples / diagram \"Example 6: small functions combined by a short main part\", edge `ot -> sl` (\"50.0\") | wrong: shows order_total handing 50.0 to size_label (order_total never calls it) | right: order_total returns 50.0 to `main` (dashed \"returns\" edge `ot -> main`), then `main -> sl` (\"50.0\"); the desc already says this.", "Checked: annotation/walkthrough lines counted; 9.0, 36.0, 5.0 run in CPython.", "Visual: preview build (VITE_DF_DUAL_PREVIEW=1) scanned at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no overflow, switcher present, no clipped or overlapping SVG text, axe contrast clean; every diagram screenshotted (docs/dual-format/qa/screens/H5r); PDF renders, every heading present, no out-of-page text or overlaps.", "X2: fixed return-vs-print diagram (moved 'later lines never run' to the early node, main node plain); defining-and-calling annotation (def note on line 1, line 3 now explains return); Example 6 diagram (order_total returns 50.0 to main, main passes it to size_label).", "HP1 re-check: return-vs-print diagram has 'later lines never run' on the early-return node and a plain main node; syntax annotation: def note on line 1, line 3 explains return; Example 6 diagram: order_total returns 50.0 to main (dashed), main passes 50.0 to size_label. Visual (HP1): preview build dist-site-p1, e2e/dual-qa-p1.spec.ts at 390 and 1280 px, light and dark, reduced motion: clean (qa/p1-visual-*.json); PDF src/test/dualQaPdfP1.test.ts renders with every heading (qa/p1-pdf.json); changed figures screenshotted (qa/screens/P1/)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Define a function with `def`, give it parameters and call it with arguments.",
          "Return a value with `return`, and explain the difference between **returning** and **printing**.",
          "Predict what a function returns with no `return` statement, or when it returns early.",
          "Return several values as a tuple and unpack them in the caller.",
          "Write a docstring and read it with `help()` or `.__doc__`.",
        ] },
      ],
    },
    {
      id: "why-functions",
      heading: "Why functions",
      kicker: "2",
      covers: ["Understand", "Why functions"],
      blocks: [
        { type: "callout", tone: "definition", title: "Function", md: "A **named block of code** you can run whenever you need it, with different inputs each time. You already use built-ins: `len()`, `sum()`, `print()`. Now you write your own." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A function is a labelled machine: inputs in, one result out",
            desc: "Arguments go into the function through its parameters, the block does its job, and return hands one result back to the caller. The caller does not need to know how the inside works.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "in", label: "inputs", sub: "arguments", shape: "pill" },
              { id: "fn", label: "label: function name", sub: "block does the job", tone: "definition", shape: "service" },
              { id: "out", label: "output", sub: "return value", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "in", to: "fn", label: "parameters" },
              { from: "fn", to: "out", label: "return" },
            ],
          },
        },
        { type: "bullets", style: "check", items: ["No repeated code (the totals, filters and maximums of Days 11-13).", "A **name** that says what the code does.", "A unit you can **test on its own**."] },
      ],
    },
    {
      id: "defining-and-calling",
      heading: "Defining and calling",
      kicker: "3",
      covers: ["Defining and calling"],
      blocks: [
        { type: "code", lang: "text", code: "def function_name(parameter1, parameter2):\n    block\n    return result", caption: "From the lesson.", annotations: [
          { line: 1, note: "`def` starts the **definition**; parameters name the inputs. Defining does **not** run it: it only stores it under its name." },
          { line: 3, note: "`return` hands the value back to the caller and ends the function." },
        ] },
        { type: "comparison", title: "Parameters vs arguments (easy to mix up)", columns: [{ title: "Where" }, { title: "Example" }], rows: [
          { label: "**parameter**", cells: ["in the **definition**", "`def add(a, b):`"] },
          { label: "**argument**", cells: ["in the **call**", "`add(2, 3)`: 2 → `a`, 3 → `b` by **position**"] },
        ] },
        { type: "bullets", style: "cross", items: [
          "Wrong count: `TypeError: add() takes 2 positional arguments but 3 were given` (or \"missing 1 required positional argument\").",
          "Called before defined: Python reads top to bottom, so put the `def` above the first call.",
        ] },
      ],
    },
    {
      id: "return-vs-print",
      heading: "return and print are different",
      kicker: "4",
      layout: "wide",
      covers: ["return and print are different"],
      blocks: [
        {
          type: "compare",
          left: { title: "`print()` inside", tone: "warning", blocks: [{ type: "prose", md: "Shows text on screen, gives **nothing** back. The call returns `None`, so `add(2, 3) * 2` fails or shows `None`." }] },
          right: { title: "`return value`", tone: "result", blocks: [{ type: "prose", md: "Ends the function and hands `value` to the caller to store, print or calculate with: `total = add(2, 3)`." }] },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Every path out of a function returns something",
            desc: "A function ends at a return value (gives value), at a bare return (gives None), or by reaching the end of the block (gives None automatically). An early return, such as if not values: return None, ends the function before the main work; lines after a return on that path never run.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "call", label: "call", shape: "pill" },
              { id: "guard", label: "if not values:", sub: "guard clause (Day 7)", shape: "diamond" },
              { id: "early", label: "return None", sub: "later lines never run", tone: "warning" },
              { id: "main", label: "main work" },
              { id: "ret", label: "return value", tone: "result" },
              { id: "end", label: "end of block, no return", sub: "returns None", tone: "warning" },
            ],
            edges: [
              { from: "call", to: "guard" },
              { from: "guard", to: "early", label: "empty input" },
              { from: "guard", to: "main", label: "otherwise" },
              { from: "main", to: "ret" },
              { from: "main", to: "end", style: "dashed", label: "if no return written" },
            ],
          },
        },
      ],
    },
    {
      id: "several-values-and-locals",
      heading: "Returning several values; local names",
      kicker: "5",
      covers: ["Returning several values", "Local names"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "array", name: "values", values: [7, 2, 9, 4] }],
          op: "low, high = min_max(values)",
          opLang: "python",
          output: { type: "table", columns: ["returned tuple", "low", "high"], rows: [["(2, 9)", 2, 9]] },
          caption: "A function returns **exactly one** object; `return low, high` makes it a tuple, which the caller unpacks (Day 9). Values from Example 4.",
        },
        { type: "callout", tone: "definition", title: "Local names", md: "Parameters and names created inside exist **only while the function runs**. The rest of the program cannot see them, and a same-spelled name outside is not overwritten. Full rules: Day 16." },
        { type: "margin", md: "Data **in** through parameters, results **out** through `return`." },
      ],
    },
    {
      id: "docstrings-design",
      heading: "Docstrings and designing a good function",
      kicker: "6",
      covers: ["Docstrings", "Designing a good function"],
      blocks: [
        { type: "callout", tone: "definition", title: "Docstring", md: "A string on the **first line of the block** saying what the function does, what the parameters mean and what it returns. Stored **with** the function (unlike a comment): `help(f)` shows it, `f.__doc__` holds it." },
        { type: "steps", items: [
          { title: "One job", md: "A verb-phrase name: `total_price`, `is_valid_email`." },
          { title: "Return, don't print", md: "A returned value can be tested and reused; printing stays in the calling part.", tone: "result" },
          { title: "Fits on a screen", md: "Longer usually means more than one job: split it." },
        ] },
      ],
    },
    {
      id: "worked-trace",
      heading: "A worked trace of a call",
      kicker: "7",
      layout: "wide",
      covers: ["A worked trace of a call"],
      blocks: [
        {
          type: "trace",
          code: "def double(n):\n    return n * 2\nresult = double(5) + 1",
          steps: [
            { line: 1, vars: { double: "<function>" }, note: "`def` only stores the function." },
            { line: 3, vars: { double: "<function>", "local n": "5" }, note: "Evaluating `double(5)`: a new **local scope**, `n` bound to the argument 5." },
            { line: 2, vars: { double: "<function>", "local n": "5", "n * 2": "10" }, note: "`return` hands 10 back and discards the local scope." },
            { line: 3, vars: { double: "<function>", result: "11" }, note: "The call is **replaced by its return value**: `10 + 1`. `n` no longer exists." },
          ],
          caption: "The lesson's trace. \"Replaced by its return value\" explains why `print(double(5))` prints 10 and why a call to a function with no `return` evaluates to `None`.",
        },
        {
          type: "example",
          example: {
            title: "The traced call, run",
            lang: "python",
            code: "def double(n):\n    return n * 2\n\nresult = double(5) + 1\nprint(result, double(5))\nprint(type(double), type(double(5)))\nprint(callable(double), callable(result))",
            run: "cpython",
            output: { kind: "text", text: "11 10\n<class 'function'> <class 'int'>\nTrue False" },
            walkthrough: [
              { lines: [4, 5], md: "The call becomes 10; `result` is 11." },
              { lines: [6, 7], md: "`double` (no brackets) is the function object; `double(5)` is its result. `callable()` from the key-functions table." },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Rebinding a parameter vs changing the object it names",
            desc: "Inside bump, n = n + 1 points the local name n at a new number; the caller's count stays 1. Inside add_four, items.append(4) changes the one list that the caller's nums also names, so the caller sees [1, 2, 3, 4].",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "count", label: "caller: count", sub: "still 1", shape: "pill" },
              { id: "n", label: "local n", sub: "rebound to 2", shape: "pill", tone: "definition" },
              { id: "nums", label: "caller: nums", shape: "pill" },
              { id: "items", label: "local items", shape: "pill", tone: "definition" },
              { id: "list", label: "[1, 2, 3, 4]", sub: "one shared list (Day 8)", tone: "warning" },
            ],
            edges: [
              { from: "n", to: "count", label: "no effect", style: "dotted" },
              { from: "nums", to: "list" },
              { from: "items", to: "list", label: "append(4)" },
            ],
            caption: "Prefer building and returning a new list; say in the docstring when a function changes its argument.",
          },
        },
        {
          type: "example",
          example: {
            title: "What a function can change",
            lang: "python",
            code: "def bump(n):\n    n = n + 1\n    return n\n\ndef add_four(items):\n    items.append(4)\n\ncount = 1\nnums = [1, 2, 3]\nprint(bump(count), count)\nadd_four(nums)\nprint(nums)",
            run: "cpython",
            output: { kind: "text", text: "2 1\n[1, 2, 3, 4]" },
            walkthrough: [
              { lines: [10, 10], md: "Only the local `n` changed; `count` is still 1." },
              { lines: [11, 12], md: "The list itself was changed, so the caller sees it." },
            ],
          },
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
        { type: "code", lang: "text", code: "def name(param1, param2):\n    \"\"\"One-line description.\"\"\"\n    ...\n    return value\n\nresult = name(arg1, arg2)       # call, store the result\na, b = pair_function(x)         # unpack a returned tuple\nhelp(name)                      # show the docstring\nname.__doc__                    # the docstring as a string" },
        { type: "table", columns: ["Item", "Meaning"], rows: [
          ["`def`", "defines a function"],
          ["parameter", "a name in the definition that receives an input"],
          ["argument", "a value supplied in the call"],
          ["`return value`", "ends the function and gives `value` back"],
          ["docstring", "first string in the block; read by `help()`"],
          ["`callable(x)`", "`True` if `x` can be called like a function"],
        ] },
        { type: "bullets", style: "arrow", items: [
          "Colon and indented block required, as for `if` and `for`.",
          "Arguments match parameters by position.",
          "`return` ends the function; no `return` means `None`.",
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: first function, return vs print",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: The first function", "Example 2: Return versus print"],
      blocks: [
        { type: "code", lang: "python", code: "def greet(name):\n    return \"Hello, \" + name + \"!\"\n\nmessage = greet(\"Ada\")\nprint(message)\nprint(greet(\"Bo\"))\nprint(len(greet(\"Cy\")))", caption: "Example 1", annotations: [
          { line: 4, note: "Stored." },
          { line: 6, note: "Printed directly." },
          { line: 7, note: "Passed on: `\"Hello, Cy!\"` has 10 characters." },
        ] },
        { type: "code", lang: "text", code: "Hello, Ada!\nHello, Bo!\n10", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "def show_total(a, b):\n    print(a + b)\n\ndef get_total(a, b):\n    return a + b\n\nx = show_total(2, 3)\ny = get_total(2, 3)\nprint(x, y)\nprint(y * 10)", caption: "Example 2", annotations: [
          { line: 7, note: "Prints 5 now, returns `None`." },
          { line: 10, note: "A returned value is usable." },
        ] },
        { type: "code", lang: "text", code: "5\nNone 5\n50", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: early return and docstring, two values",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: An early return and a docstring", "Example 4: Returning two values"],
      blocks: [
        { type: "code", lang: "python", code: "def average(values):\n    \"\"\"Return the mean of a list of numbers, or None for an empty list.\"\"\"\n    if not values:\n        return None\n    return sum(values) / len(values)\n\nprint(average([4, 8, 6]))\nprint(average([]))\nprint(average.__doc__)", caption: "Example 3", annotations: [
          { line: 2, note: "Docstring: first line of the block." },
          { line: 3, note: "Empty list is falsy (Day 6): return early, never divide by zero." },
        ] },
        { type: "code", lang: "text", code: "6.0\nNone\nReturn the mean of a list of numbers, or None for an empty list.", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "def min_max(values):\n    return min(values), max(values)\n\npair = min_max([7, 2, 9, 4])\nprint(pair)\nlow, high = min_max([7, 2, 9, 4])\nprint(low, high, high - low)", caption: "Example 4", annotations: [
          { line: 2, note: "One tuple." },
          { line: 6, note: "Unpacked in the caller." },
        ] },
        { type: "code", lang: "text", code: "(2, 9)\n2 9 7", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: reuse, and a small toolkit",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 5: Reusing a function for several calls", "Example 6: A small toolkit that works on records"],
      blocks: [
        { type: "code", lang: "python", code: "def above(values, limit):\n    \"\"\"Return the values greater than limit, in order.\"\"\"\n    result = []\n    for v in values:\n        if v > limit:\n            result.append(v)\n    return result\n\ntemps = [18, 25, 31, 22, 29]\nprint(above(temps, 24))\nprint(above(temps, 30))\nprint(len(above(temps, 0)))", caption: "Example 5: Day 13's filter, wrapped", annotations: [
          { line: 1, note: "What changes between uses becomes a parameter." },
          { line: 7, note: "Return **after** the loop." },
        ] },
        { type: "code", lang: "text", code: "[25, 31, 29]\n[31]\n5", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "def line_total(price, quantity):\n    \"\"\"Return price times quantity.\"\"\"\n    return price * quantity\n\ndef order_total(lines):\n    \"\"\"Return the sum of the line totals of (price, quantity) tuples.\"\"\"\n    total = 0\n    for price, quantity in lines:\n        total += line_total(price, quantity)\n    return total\n\ndef size_label(total):\n    \"\"\"Return 'small', 'medium' or 'large' for an order total.\"\"\"\n    if total < 20:\n        return \"small\"\n    if total < 100:\n        return \"medium\"\n    return \"large\"\n\nbasket = [(4.5, 2), (12.0, 3), (1.25, 4)]\namount = order_total(basket)\nprint(amount, size_label(amount))\nprint(size_label(order_total([(2.0, 3)])))", caption: "Example 6", annotations: [
          { line: 9, note: "A function calling a function." },
          { line: 15, note: "Early returns: no `elif` needed." },
          { line: 22, note: "Only the main part prints." },
        ] },
        { type: "code", lang: "text", code: "50.0 medium\nsmall", caption: "Output shown in the lesson." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Example 6: small functions combined by a short main part",
            desc: "The main part calls order_total(basket). order_total calls line_total for each (price, quantity) tuple: 9.0, 36.0 and 5.0, and returns 50.0. The main part passes 50.0 to size_label, which returns medium, then prints both.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "main", label: "main part", sub: "basket of 3 tuples", shape: "pill" },
              { id: "ot", label: "order_total(lines)", tone: "definition" },
              { id: "lt", label: "line_total(price, quantity)", sub: "9.0, 36.0, 5.0", tone: "definition" },
              { id: "sl", label: "size_label(total)", tone: "definition" },
              { id: "out", label: "print", sub: "50.0 medium", tone: "result" },
            ],
            edges: [
              { from: "main", to: "ot", label: "basket" },
              { from: "ot", to: "lt", label: "per line" },
              { from: "lt", to: "ot", label: "returns", style: "dashed" },
              { from: "ot", to: "main", label: "returns 50.0", style: "dashed" },
              { from: "main", to: "sl", label: "50.0" },
              { from: "sl", to: "out", label: "\"medium\"" },
            ],
            caption: "Line totals 4.5 × 2, 12.0 × 3, 1.25 × 4 add up to the 50.0 the lesson prints.",
          },
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "12",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Functions at work", columns: [{ title: "Example" }, { title: "Gain" }], rows: [
          { label: "Reusable cleaning steps", cells: ["`clean_name(text)`", "same fix on every row of every file"] },
          { label: "Business rules in one place", cells: ["`size_label`", "thresholds held once; change once"] },
          { label: "Testable calculations", cells: ["a function that returns", "one call + a known answer = a test"] },
          { label: "Pipelines", cells: ["one step per function", "extract → clean → calculate → report"] },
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
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "prose", md: "`print(a + b)` to give a result · `greet` without brackets · call above the `def` · code after `return` · `return` inside the loop's first pass" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "prose", md: "`return a + b` · `greet(\"Ada\")` · `def` first · `return` last · `return` after the loop" }] },
        },
        { type: "bullets", style: "cross", items: [
          "`result * 2` on a `None` result → `TypeError: unsupported operand type(s) for *: 'NoneType' and 'int'`.",
          "`TypeError: average() takes 1 positional argument but 2 were given`.",
          "`NameError: name 'greet' is not defined` when the call runs above the `def`.",
        ] },
        {
          type: "example",
          example: {
            title: "Mistake: returning inside the loop too early",
            lang: "python",
            code: "def first_big(values):\n    for v in values:\n        if v > 10:\n            return v\n    return None\n\ndef all_big_wrong(values):\n    result = []\n    for v in values:\n        if v > 10:\n            result.append(v)\n        return result\n\nprint(first_big([4, 12, 30]))\nprint(all_big_wrong([12, 30, 4]), all_big_wrong([4, 12, 30]))",
            run: "cpython",
            output: { kind: "text", text: "12\n[12] []" },
            walkthrough: [
              { lines: [1, 5], md: "Intended early return: stop at the first match." },
              { lines: [7, 12], md: "`return` indented inside the loop ends the function after **one** item: `[12]` and `[]` instead of `[12, 30]` both times." },
            ],
          },
        },
        { type: "glossary", items: [
          { term: "Define", md: "`def`, parameters, block, `return`" },
          { term: "Call", md: "arguments, positional matching" },
          { term: "Result", md: "`return` versus `print`; no return is `None`" },
          { term: "Two values", md: "`return a, b` is a tuple; `x, y = f()`" },
          { term: "Docs", md: "docstring first line; `help(f)`" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 15 preview",
      kicker: "14",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "grade(score)", md: "`\"fail\"` below 50, `\"pass\"` 50 to 79, `\"distinction\"` from 80; with a docstring." },
          { title: "summary(scores)", md: "Returns a tuple: number of passes (anything not `\"fail\"`) and the highest score, using `grade`." },
          { title: "Check", md: "`summary([45, 62, 91, 30])` → `(2, 91)`; `grade(80)` → `\"distinction\"`." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 15 (checkpoint: expense summariser)", md: "Imagine expenses with an amount and a category. Write down two or three functions you would want, with their inputs and outputs, **before** writing code." },
      ],
    },
  ],
  takeaways: [
    "`def name(parameters):` defines; `name(arguments)` calls; arguments match parameters by position.",
    "`return` gives a value back and ends the function; no `return` gives `None`.",
    "Return values instead of printing them when the result must be reused or tested.",
    "Several results: `return a, b` is one tuple; unpack it in the caller.",
    "Names inside a function are local; a call is replaced by its return value.",
    "A docstring on the first line documents the function for `help()`.",
  ],
});
