import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d011.md (Daily day 11). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d011",
  sourceHash: "a82b0cf3bcf7",
  title: "Day 11: for loops, range(), enumerate(), zip() and accumulators",
  summary: "A for loop runs its block once per item of any iterable; range() produces number sequences that stop before the stop value, enumerate() and zip() pair items with positions or with each other, and accumulators created before the loop build totals, counts, lists and count dictionaries.",
  author: "F2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H5r", notes: ["Content: side-by-side read; 6 example code blocks and the syntax block verbatim; annotation, walkthrough and trace line refs correct; flow and rebinding diagram edges match loop semantics; revision task (Ada 6, Cy 8, Di 5, 19, 3) checked against the data.", "Nits (not failing): Example 6 transform op is pseudo-code with undefined `name`/`total`; set row shows `sorted(s)` next to \"no reliable order\".", "Visual: preview build (VITE_DF_DUAL_PREVIEW=1) scanned at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no overflow, switcher present, no clipped or overlapping SVG text, axe contrast clean; every diagram screenshotted (docs/dual-format/qa/screens/H5r); PDF renders, every heading present, no out-of-page text or overlaps."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Write a `for` loop that runs a block once for every item of a list, string, tuple, set or dictionary.",
          "Use `range()` with one, two and three arguments to repeat code or produce number sequences.",
          "Pair each item with its position using `enumerate()`; walk two sequences together with `zip()`.",
          "Build totals, counts and new lists with the **accumulator** pattern.",
          "Explain why the loop variable keeps its last value, and why changing a list while looping over it is risky.",
        ] },
      ],
    },
    {
      id: "repeating-work",
      heading: "Repeating work: the for loop",
      kicker: "2",
      covers: ["Understand", "Repeating work"],
      blocks: [
        { type: "callout", tone: "definition", title: "`for` loop", md: "Repeats a block **once for each item** of a collection. Anything you can go through item by item (list, string, tuple, set, dictionary...) is an **iterable**. The name after `for` is the **loop variable**; one pass is an **iteration**." },
        { type: "code", lang: "text", code: "for item in collection:\n    block that uses item", caption: "Colon at the end, block indented: the same shape as `if` (Day 7)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How a for loop runs: take the next item, run the block, repeat until the items run out",
            desc: "Python asks the collection for its next item. If there is one, it assigns it to the loop variable and runs the indented block, then asks again. When there are no items left, the loop ends and the program continues with the first line that is not indented.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "next", label: "next item?", sub: "the belt decides how many", shape: "diamond" },
              { id: "assign", label: "item = next item", sub: "loop variable rebound", tone: "definition" },
              { id: "block", label: "run the indented block", sub: "same job every time" },
              { id: "after", label: "first unindented line", sub: "loop finished", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "next", to: "assign", label: "yes" },
              { from: "assign", to: "block" },
              { from: "block", to: "next", label: "next iteration", style: "dashed" },
              { from: "next", to: "after", label: "no items left" },
            ],
            caption: "Mental model from the lesson: a **conveyor belt** delivers items to a worker; the worker never decides how many there are.",
          },
        },
      ],
    },
    {
      id: "looping-over-things",
      heading: "Looping over different things",
      kicker: "3",
      covers: ["Looping over different things"],
      blocks: [
        { type: "comparison", title: "What the loop variable receives", columns: [{ title: "Loop" }, { title: "Each iteration gives" }], rows: [
          { label: "list", cells: ["`for x in items:`", "each item, in order"] },
          { label: "string", cells: ["`for ch in \"data\":`", "each **character**"] },
          { label: "dictionary", cells: ["`for k in d:`", "each **key**"] },
          { label: "dictionary pairs", cells: ["`for key, value in d.items():`", "`(key, value)`, unpacked into two names"] },
          { label: "set", cells: ["`for x in sorted(s):`", "items in **no reliable order**: sort first when order matters"] },
        ] },
      ],
    },
    {
      id: "range",
      heading: "range(): numbers on demand",
      kicker: "4",
      covers: ["range(): numbers on demand"],
      blocks: [
        { type: "prose", md: "`range()` produces integers **without building the whole list**. The stop value is **excluded**, exactly like a slice." },
        { type: "array", name: "range(5)", values: [0, 1, 2, 3, 4], caption: "Five numbers, start 0, stop **before** 5." },
        { type: "array", name: "range(2, 6)", values: [2, 3, 4, 5] },
        { type: "array", name: "range(0, 10, 3)", values: [0, 3, 6, 9], caption: "Third number = step." },
        { type: "array", name: "range(5, 0, -1)", values: [5, 4, 3, 2, 1], caption: "Negative step counts down. All four sequences are printed in Example 2." },
        { type: "bullets", style: "arrow", items: [
          "`for i in range(n):` repeats something `n` times.",
          "`for i in range(len(items)):` gives positions to use as indexes; often better written with `enumerate`.",
          "Wrap a range in `list()` to see it.",
        ] },
      ],
    },
    {
      id: "enumerate-zip",
      heading: "enumerate() and zip()",
      kicker: "5",
      layout: "wide",
      covers: ["enumerate() and zip()"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["names"], rows: [["Ada"], ["Bo"], ["Cy"]] }],
          op: "enumerate(names, 1)",
          opLang: "python",
          output: { type: "table", columns: ["position", "name"], rows: [[1, "Ada"], [2, "Bo"], [3, "Cy"]] },
          caption: "`enumerate(items)` yields `(position, item)` pairs; the second argument sets where counting starts (Example 4).",
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["names"], rows: [["Ada"], ["Bo"], ["Cy"]] },
            { type: "table", columns: ["extra"], rows: [[1], [2], [3], [4], [5]], highlightRows: [3, 4] },
          ],
          op: "zip(names, extra)",
          opLang: "python",
          output: { type: "table", columns: ["name", "extra"], rows: [["Ada", 1], ["Bo", 2], ["Cy", 3]] },
          caption: "`zip` walks sequences together and **stops at the shorter one**: items 4 and 5 are dropped silently. Example 4 prints `3` for the pair count.",
        },
      ],
    },
    {
      id: "accumulators",
      heading: "Accumulators: the most important loop pattern",
      kicker: "6",
      covers: ["Accumulators"],
      blocks: [
        { type: "callout", tone: "definition", title: "Accumulator", md: "A variable created **before** the loop and **updated inside** it." },
        { type: "comparison", title: "Four accumulators", columns: [{ title: "Start (before `for`)" }, { title: "Update (inside)" }], rows: [
          { label: "total", cells: ["`total = 0`", "`total += item`"] },
          { label: "count", cells: ["`count = 0`", "`count += 1` when a condition holds"] },
          { label: "result list", cells: ["`result = []`", "`result.append(item)`"] },
          { label: "count dictionary", cells: ["`counts = {}`", "`counts[k] = counts.get(k, 0) + 1`"] },
        ] },
        {
          type: "example",
          example: {
            title: "Bug: the accumulator starts inside the loop",
            lang: "python",
            code: "prices = [4, 6, 10]\nfor price in prices:\n    total = 0\n    total += price\nprint(total)",
            run: "cpython",
            output: { kind: "text", text: "10" },
            walkthrough: [
              { lines: [3, 4], md: "`total` resets to 0 on every pass, so only the last item survives: 10 instead of 20." },
            ],
          },
        },
      ],
    },
    {
      id: "two-traps",
      heading: "Two traps",
      kicker: "7",
      covers: ["Two traps"],
      blocks: [
        { type: "bullets", style: "number", items: [
          "The loop variable is an ordinary variable: after the loop it still holds the **last** item; if the collection was empty it was **never created**.",
          "Do not add or remove items of a list while looping over it: the loop follows **positions**, removal shifts later items, so some are skipped.",
        ] },
        {
          type: "example",
          example: {
            title: "Removing while looping skips every other item",
            lang: "python",
            code: "items = [1, 2, 3, 4, 5, 6]\nfor x in items:\n    items.remove(x)\nprint(items)\nsafe = [1, 2, 3, 4, 5, 6]\nfor x in safe.copy():\n    safe.remove(x)\nprint(safe)",
            run: "cpython",
            output: { kind: "text", text: "[2, 4, 6]\n[]" },
            walkthrough: [
              { lines: [2, 4], md: "After removing 1, the item 2 moves to position 0, but the loop moves on to position 1: 2 is skipped." },
              { lines: [6, 8], md: "Looping over a **copy** keeps positions stable." },
            ],
          },
        },
      ],
    },
    {
      id: "why-and-trace",
      heading: "Why it matters, and a worked trace",
      kicker: "8",
      layout: "wide",
      covers: ["Why it matters", "A worked trace"],
      blocks: [
        { type: "prose", md: "Almost every data task is **\"do this for each row\"**: totals per customer, validation of every record, a report line per item." },
        {
          type: "trace",
          code: "total = 0\nfor price in [4, 6, 10]:\n    total += price",
          steps: [
            { line: 1, vars: { total: "0" } },
            { line: 3, vars: { price: "4", total: "4" }, note: "Iteration 1." },
            { line: 3, vars: { price: "6", total: "10" }, note: "Iteration 2." },
            { line: 3, vars: { price: "10", total: "20" }, note: "Iteration 3; items exhausted, `total` stays 20." },
          ],
          caption: "The lesson's trace: one row per iteration is the most reliable way to understand any loop.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "x = x * 2 rebinds the name, it does not change the list",
            desc: "During the loop x points at the current item of nums. x = x * 2 makes x point at a new number, leaving the list's item untouched. Assigning by position, nums[i] = nums[i] * 2, changes the list itself.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "nums", label: "nums", sub: "[1, 2, 3]", shape: "pill" },
              { id: "item", label: "item 1 of nums", sub: "2" },
              { id: "x", label: "x", shape: "pill", tone: "definition" },
              { id: "new", label: "new number 4", sub: "x now points here", tone: "warning" },
              { id: "idx", label: "nums[i] = nums[i] * 2", sub: "changes the slot in the list", tone: "result" },
            ],
            edges: [
              { from: "nums", to: "item", label: "holds" },
              { from: "x", to: "item", label: "before", style: "dashed" },
              { from: "x", to: "new", label: "after x = x * 2" },
              { from: "idx", to: "item", label: "replaces" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Rebinding the loop variable vs assigning by position",
            lang: "python",
            code: "nums = [1, 2, 3]\nfor x in nums:\n    x = x * 2\nprint(nums, x)\nfor i in range(len(nums)):\n    nums[i] = nums[i] * 2\nprint(nums)",
            run: "cpython",
            output: { kind: "text", text: "[1, 2, 3] 6\n[2, 4, 6]" },
            walkthrough: [
              { lines: [2, 4], md: "`nums` unchanged; `x` keeps its last value (6)." },
              { lines: [5, 7], md: "One of the few good reasons to loop over positions." },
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
        { type: "code", lang: "text", code: "for item in collection:\n    ...\nfor i in range(stop):  /  range(start, stop)  /  range(start, stop, step):\n    ...\nfor i, item in enumerate(items, start):\n    ...\nfor a, b in zip(list_a, list_b):\n    ...\nfor key, value in d.items():\n    ..." },
        { type: "table", columns: ["Function", "What it gives"], rows: [
          ["`range(n)`", "integers 0 to n-1"],
          ["`range(a, b, step)`", "integers from `a` up to but not including `b`"],
          ["`enumerate(items, start=0)`", "`(position, item)` pairs"],
          ["`zip(a, b, ...)`", "tuples of matching items, ending with the shortest input"],
          ["`d.items()`", "`(key, value)` pairs"],
          ["`sum(items)`, `len(items)`", "total and count (often replace a hand-written accumulator)"],
        ] },
        { type: "bullets", style: "arrow", items: [
          "Name the loop variable after what each item is.",
          "The block runs **zero** times for an empty collection.",
          "`range` never includes its stop value.",
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: lists, strings and range",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Looping over a list and a string", "Example 2: range"],
      blocks: [
        { type: "code", lang: "python", code: "fruits = [\"apple\", \"pear\", \"fig\"]\nfor fruit in fruits:\n    print(\"I like\", fruit)\nfor letter in \"data\":\n    print(letter, end=\" \")\nprint()\nprint(\"last fruit variable:\", fruit)", caption: "Example 1", annotations: [
          { line: 5, note: "`end=\" \"` (Day 5): one line." },
          { line: 6, note: "Ends that line." },
          { line: 7, note: "Still the last item." },
        ] },
        { type: "code", lang: "text", code: "I like apple\nI like pear\nI like fig\nd a t a \nlast fruit variable: fig", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "print(list(range(5)))\nprint(list(range(2, 6)))\nprint(list(range(0, 10, 3)))\nprint(list(range(5, 0, -1)))\nfor i in range(3):\n    print(\"pass\", i)", caption: "Example 2", annotations: [{ line: 5, note: "Repeat 3 times: i = 0, 1, 2." }] },
        { type: "code", lang: "text", code: "[0, 1, 2, 3, 4]\n[2, 3, 4, 5]\n[0, 3, 6, 9]\n[5, 4, 3, 2, 1]\npass 0\npass 1\npass 2", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: accumulators, enumerate and zip",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Accumulators", "Example 4: enumerate and zip"],
      blocks: [
        { type: "code", lang: "python", code: "prices = [12.5, 8.0, 30.0, 4.5]\ntotal = 0\ncount_big = 0\nbig_prices = []\nfor price in prices:\n    total = total + price\n    if price >= 10:\n        count_big += 1\n        big_prices.append(price)\nprint(total)\nprint(count_big, big_prices)\nprint(total / len(prices))", caption: "Example 3", annotations: [
          { line: 2, note: "Three accumulators, all before the loop." },
          { line: 7, note: "Count and collect only when the condition holds." },
          { line: 12, note: "Average after the loop has finished." },
        ] },
        { type: "code", lang: "text", code: "55.0\n2 [12.5, 30.0]\n13.75", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "names = [\"Ada\", \"Bo\", \"Cy\"]\nscores = [91, 78, 85]\nfor position, name in enumerate(names, 1):\n    print(position, name)\nfor name, score in zip(names, scores):\n    print(name, score)\nextra = [1, 2, 3, 4, 5]\nprint(len(list(zip(names, extra))))", caption: "Example 4", annotations: [
          { line: 3, note: "Count from 1." },
          { line: 8, note: "Only 3 pairs: the shorter input wins." },
        ] },
        { type: "code", lang: "text", code: "1 Ada\n2 Bo\n3 Cy\nAda 91\nBo 78\nCy 85\n3", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: counting and a realistic report",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 5: Counting with a dictionary", "Example 6: A realistic report"],
      blocks: [
        { type: "code", lang: "python", code: "colors = [\"red\", \"blue\", \"red\", \"red\", \"green\", \"blue\"]\ncounts = {}\nfor color in colors:\n    counts[color] = counts.get(color, 0) + 1\nprint(counts)\nfor color, n in counts.items():\n    print(color, n)", caption: "Example 5: the loop that replaces Day 10's repeated lines", annotations: [
          { line: 4, note: "Day 10's idiom, written once." },
          { line: 6, note: "Unpack each pair." },
        ] },
        { type: "code", lang: "text", code: "{'red': 3, 'blue': 2, 'green': 1}\nred 3\nblue 2\ngreen 1", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "orders = [\n    {\"customer\": \"Ada\", \"total\": 120.0},\n    {\"customer\": \"Bo\", \"total\": 80.5},\n    {\"customer\": \"Ada\", \"total\": 45.0},\n    {\"customer\": \"Cy\", \"total\": 200.0},\n]\nper_customer = {}\nlargest = 0\nfor order in orders:\n    name = order[\"customer\"]\n    per_customer[name] = per_customer.get(name, 0) + order[\"total\"]\n    if order[\"total\"] > largest:\n        largest = order[\"total\"]\nfor name, amount in per_customer.items():\n    print(f\"{name}: {amount:.2f}\")\nprint(\"Largest order:\", largest)", caption: "Example 6", annotations: [
          { line: 7, note: "Two accumulators: a dict and a running maximum." },
          { line: 12, note: "Keep the biggest seen so far." },
        ] },
        { type: "code", lang: "text", code: "Ada: 165.00\nBo: 80.50\nCy: 200.00\nLargest order: 200.0", caption: "Output shown in the lesson." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["customer", "total"], rows: [["Ada", 120.0], ["Bo", 80.5], ["Ada", 45.0], ["Cy", 200.0]], highlightRows: [0, 2] }],
          op: "for order in orders: per_customer[name] = per_customer.get(name, 0) + total",
          opLang: "python",
          output: { type: "table", columns: ["customer", "amount"], rows: [["Ada", "165.00"], ["Bo", "80.50"], ["Cy", "200.00"]] },
          caption: "One pass over the rows builds the per-customer totals (values from the lesson's output).",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Loops at work", columns: [{ title: "Pattern" }, { title: "Job" }], rows: [
          { label: "Per-row processing", cells: ["`for row in rows:`", "check, clean or convert every record"] },
          { label: "Totals and summaries", cells: ["accumulator", "total, count or maximum, updated once per row"] },
          { label: "Group counts", cells: ["dictionary counting loop", "plain-Python `GROUP BY` with `COUNT`"] },
          { label: "Combining columns", cells: ["`zip()`", "join parallel lists (names, scores) into records"] },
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
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "prose", md: "`total = 0` inside the block · `range(1, 5)` to include 5 · `for x in items: items.remove(x)` · `print` inside the loop for one result" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "prose", md: "`total = 0` above the `for` · `range(1, 6)` · loop over `items.copy()` or build a new list · `print` after the loop" }] },
        },
        { type: "bullets", style: "cross", items: [
          "Forgetting the colon or indent: `SyntaxError: expected ':'` or `IndentationError: expected an indented block`.",
          "Expecting `zip` to keep extras: the longer list's items are dropped without any error. Check lengths if that matters.",
        ] },
        { type: "glossary", items: [
          { term: "Loop", md: "`for x in items:`; strings give characters; dictionaries give keys" },
          { term: "range", md: "`range(a, b, step)`, stop excluded" },
          { term: "Pairing", md: "`enumerate(items, 1)`, `zip(a, b)`, `d.items()`" },
          { term: "Accumulator", md: "initialise, update, use after the loop" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 12 preview",
      kicker: "15",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Data", md: "`names = [\"Ada\", \"Bo\", \"Cy\", \"Di\"]`, `hours = [6, 0, 8, 5]`." },
          { title: "Loop with zip", md: "Print `name: hours` for everyone with more than 0 hours." },
          { title: "After the loop", md: "Print total hours and the number of people who worked." },
          { title: "Check", md: "`Ada: 6`, `Cy: 8`, `Di: 5`, then `19` and `3`." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 12 (while, break, continue)", md: "How would you keep asking for a password until it is right, when you do not know how many attempts it takes?" },
      ],
    },
  ],
  takeaways: [
    "`for item in collection:` runs the indented block once per item.",
    "`range(stop)` starts at 0 and excludes `stop`; the optional third value is the step.",
    "`enumerate` gives positions; `zip` pairs sequences and stops at the shortest.",
    "Create accumulators **before** the loop, update them inside, use them after.",
    "The loop variable keeps its last value; rebinding it does not change the list.",
    "Never add or remove items of a list while looping over it: loop over a copy.",
  ],
});
