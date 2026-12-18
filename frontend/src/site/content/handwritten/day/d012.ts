import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d012.md (Daily day 12). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d012",
  sourceHash: "015cbe17dcc5",
  title: "Day 12: while loops, sentinels, break, continue and loop else",
  summary: "A while loop repeats as long as its condition is true, so it needs a set-up, a test and a change; sentinel loops read until a stop value, break leaves a loop, continue skips a pass, a loop's else runs only when no break happened, and for is preferred when a collection or count is known.",
  author: "F2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H5r", notes: ["Content: side-by-side read; 6 example code blocks, stdin blocks and syntax block verbatim; annotation and trace line refs correct; 0.1 added ten times = 0.9999999999999999 run in CPython (backs \"11 steps\"); trace 50.0 to 0.78125 matches; revision task largest 9, count 3.", "Nits (not failing): while diagram pill \"continue after the block\" can be read as the `continue` keyword (\"carry on after the loop\"); loop-else diagram does not draw the empty-list path; Example 6 condensed trace pins the \"Wrong, try again.\" steps on line 2.", "Visual: preview build (VITE_DF_DUAL_PREVIEW=1) scanned at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no overflow, switcher present, no clipped or overlapping SVG text, axe contrast clean; every diagram screenshotted (docs/dual-format/qa/screens/H5r); PDF renders, every heading present, no out-of-page text or overlaps."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Write a `while` loop whose condition decides when to stop, and trace its variables step by step.",
          "Read a series of inputs until a **sentinel** value ends the loop.",
          "Leave a loop early with `break`; skip to the next pass with `continue`.",
          "Use a loop's `else` clause to detect that the loop finished **without** a `break`.",
          "Spot and fix an infinite loop; choose between `for` and `while`.",
        ] },
      ],
    },
    {
      id: "repeat-while",
      heading: "Repeat while something is true",
      kicker: "2",
      covers: ["Understand", "Repeat while something is true"],
      blocks: [
        { type: "callout", tone: "definition", title: "`while` loop", md: "Repeats its block **as long as a condition is true**. Use it when you do not know the number of repetitions in advance: ask for a password until correct, read lines until `quit`, halve a number until it is small." },
        { type: "code", lang: "text", code: "while condition:\n    block" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A while loop tests its condition before every pass",
            desc: "Python checks the condition. If it is true, the block runs and the condition is checked again. If it is false, including at the very start, the loop ends and the program continues after the block; zero passes is not an error.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "test", label: "condition true?", sub: "checked before every pass", shape: "diamond" },
              { id: "block", label: "run the block", sub: "must change what the condition uses", tone: "definition" },
              { id: "after", label: "continue after the block", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "test", to: "block", label: "true" },
              { from: "block", to: "test", label: "check again", style: "dashed" },
              { from: "test", to: "after", label: "false (even at the start: 0 passes)" },
            ],
            caption: "The lesson's picture: a **door guard** checks a rule each time you approach; while the rule holds, you go round again.",
          },
        },
      ],
    },
    {
      id: "three-parts",
      heading: "The three parts of a safe while loop",
      kicker: "3",
      covers: ["The three parts of a safe while loop"],
      blocks: [
        { type: "steps", items: [
          { title: "Set up", md: "A variable **before** the loop so the condition can be evaluated: `count = 0`.", tone: "definition" },
          { title: "Test", md: "Use it in the condition: `while count < 3:`." },
          { title: "Change", md: "Change it **inside** the block so the condition can become false: `count += 1`.", tone: "result" },
        ] },
        { type: "callout", tone: "warning", title: "Infinite loop", md: "If the block never changes anything the condition depends on, the condition stays true forever: the program hangs. Terminal: **Ctrl+C**. Browser: the Stop button or reload. Trace the loop before you run it." },
        { type: "margin", md: "Ask every time: *what changes each pass, and does it move towards the condition becoming false?*" },
      ],
    },
    {
      id: "sentinel",
      heading: "Sentinel loops",
      kicker: "4",
      covers: ["Sentinel loops"],
      blocks: [
        { type: "callout", tone: "definition", title: "Sentinel", md: "A special value that means **stop**, such as the text `\"done\"` or an empty line." },
        { type: "code", lang: "text", code: "line = input()\nwhile line != \"done\":\n    handle(line)\n    line = input()", caption: "The standard shape from the lesson.", annotations: [
          { line: 1, note: "First read: gives the test something to check (set up)." },
          { line: 2, note: "Test for the sentinel **before** using the value." },
          { line: 4, note: "Second read: the \"change\" step." },
        ] },
        { type: "prose", md: "Alternative: a loop that runs forever **on purpose**, `while True:`, ending with `break` when the sentinel arrives (Example 6)." },
      ],
    },
    {
      id: "break-continue",
      heading: "break and continue",
      kicker: "5",
      layout: "wide",
      covers: ["break and continue"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "break leaves the nearest loop; continue ends only the current pass",
            desc: "Inside a loop pass, break jumps to the first line after the loop. continue jumps back to the loop's condition check, or to the next item in a for loop, skipping the rest of the block.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "top", label: "loop check / next item", shape: "diamond" },
              { id: "body", label: "pass: rest of the block" },
              { id: "brk", label: "break", sub: "found it / stop signal", tone: "warning", shape: "pill" },
              { id: "cnt", label: "continue", sub: "skip this item", tone: "advanced", shape: "pill" },
              { id: "out", label: "first line after the loop", tone: "result" },
            ],
            edges: [
              { from: "top", to: "body", label: "run" },
              { from: "body", to: "top", label: "end of pass", style: "dashed" },
              { from: "body", to: "brk" },
              { from: "brk", to: "out", label: "leave now" },
              { from: "body", to: "cnt" },
              { from: "cnt", to: "top", label: "next pass", style: "dashed" },
              { from: "top", to: "out", label: "done" },
            ],
          },
        },
        {
          type: "compare",
          left: { title: "Hangs: update after continue", tone: "warning", blocks: [
            { type: "prose", md: "In a `while` loop, `continue` jumps straight to the condition. An update such as `i += 1` placed **after** the `continue` is skipped, so the condition never changes." },
          ] },
          right: { title: "Safe: update before continue", tone: "result", blocks: [
            { type: "prose", md: "Change the loop variable **first**, then decide whether to `continue`." },
          ] },
          verdict: "A classic way to create an infinite loop (not run here: it would hang).",
        },
      ],
    },
    {
      id: "loop-else",
      heading: "The else clause of a loop",
      kicker: "6",
      covers: ["The else clause of a loop"],
      blocks: [
        { type: "callout", tone: "definition", title: "Loop `else`", md: "Runs **only if the loop ended normally**, without a `break`. Read it as **\"no break happened\"**, not \"otherwise\". Works on `for` and `while`." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Search with loop else: found → break skips else; exhausted → else runs",
            desc: "The loop checks each item. If an item matches, it prints found and breaks, which skips the else block. If the items run out with no break, the else block runs and reports not found.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "chk", label: "item == target?", shape: "diamond" },
              { id: "found", label: "print found; break", tone: "result" },
              { id: "more", label: "more items?", shape: "diamond" },
              { id: "else", label: "else: not in list", sub: "only when no break", tone: "warning" },
              { id: "end", label: "after the loop", shape: "pill" },
            ],
            edges: [
              { from: "chk", to: "found", label: "yes" },
              { from: "found", to: "end", label: "else skipped" },
              { from: "chk", to: "more", label: "no" },
              { from: "more", to: "chk", label: "yes", style: "dashed" },
              { from: "more", to: "else", label: "no" },
              { from: "else", to: "end" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "No break at all: else runs even after many passes",
            lang: "python",
            code: "for s in range(3):\n    print(\"Row\", s)\nelse:\n    print(\"no break: else runs\")",
            run: "cpython",
            output: { kind: "text", text: "Row 0\nRow 1\nRow 2\nno break: else runs" },
            walkthrough: [{ lines: [3, 4], md: "The body ran three times; `else` still runs because nothing broke out." }],
          },
        },
      ],
    },
    {
      id: "for-or-while",
      heading: "for or while, and why it matters",
      kicker: "7",
      covers: ["for or while?", "Why it matters"],
      blocks: [
        { type: "comparison", title: "Choosing the loop", columns: [{ title: "`for`", tone: "result" }, { title: "`while`", tone: "definition" }], rows: [
          { label: "Use when", cells: ["you have a collection or a known count", "the number of passes depends on something that changes (input, a converging value)"] },
          { label: "Infinite-loop risk", cells: ["none", "yes: needs set-up, test, change"] },
          { label: "Rewrite?", cells: ["any `for` can become a `while`", "not every `while` can become a `for`"] },
        ], note: "Prefer `for` when it fits." },
        { type: "bullets", style: "arrow", items: [
          "Pipelines **retry** operations until they succeed.",
          "Readers process lines **until the end** of a stream.",
          "Algorithms repeat **until a measure is small enough**. All are `while` loops with a clear stop rule.",
        ] },
      ],
    },
    {
      id: "trace-and-decimals",
      heading: "A worked trace, and a trap with decimals",
      kicker: "8",
      layout: "wide",
      covers: ["A worked trace, and a trap with decimals"],
      blocks: [
        {
          type: "trace",
          code: "value = 100\nwhile value >= 1:\n    value = value / 2",
          steps: [
            { line: 1, vars: { value: "100" } },
            { line: 3, vars: { pass: "1", value: "50.0" } },
            { line: 3, vars: { pass: "2", value: "25.0" } },
            { line: 3, vars: { pass: "3", value: "12.5" } },
            { line: 3, vars: { pass: "4", value: "6.25" } },
            { line: 3, vars: { pass: "5", value: "3.125" } },
            { line: 3, vars: { pass: "6", value: "1.5625" } },
            { line: 3, vars: { pass: "7", value: "0.78125" }, note: "Test `0.78125 >= 1` is false: loop ends." },
          ],
          caption: "The lesson's trace: the value moves steadily towards making the condition false, as a safe loop must.",
        },
        {
          type: "compare",
          left: { title: "Never stops", tone: "warning", blocks: [{ type: "code", lang: "python", code: "while x != 1.0:" }, { type: "prose", md: "Adding 0.1 never lands exactly on 1.0: 0.1 cannot be stored exactly (Day 6). A step can **jump over** the exact value." }] },
          right: { title: "Stops", tone: "result", blocks: [{ type: "code", lang: "python", code: "while x < 1.0:" }, { type: "prose", md: "Test with `<`, `<=`, `>`, `>=` when the variable changes by steps, or count whole steps with an integer." }] },
        },
        {
          type: "example",
          example: {
            title: "The decimal trap, made safe with a counter",
            lang: "python",
            code: "x = 0.0\nsteps = 0\nwhile x != 1.0 and steps < 20:\n    x += 0.1\n    steps += 1\nprint(steps, x)\nx = 0.0\nsteps = 0\nwhile x < 1.0:\n    x += 0.1\n    steps += 1\nprint(steps, x)",
            run: "cpython",
            output: { kind: "text", text: "20 2.0000000000000004\n11 1.0999999999999999" },
            walkthrough: [
              { lines: [3, 6], md: "`!=` never became false; only the safety counter (max 20 tries) stopped it." },
              { lines: [9, 12], md: "`<` stops. Note it took **11** steps, not 10: after ten additions `x` is just below 1.0. That is why counting whole steps with an integer is the exact option." },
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
        { type: "code", lang: "text", code: "while condition:\n    block                  # must change something the condition uses\n\nwhile True:\n    ...\n    if stop_signal:\n        break              # leave the loop now\n\nfor/while ...:\n    if skip_this:\n        continue           # go to the next pass\nelse:\n    block                  # runs only when no break happened" },
        { type: "table", columns: ["Keyword", "Effect"], rows: [
          ["`while cond:`", "repeat while `cond` is truthy; test before each pass"],
          ["`break`", "leave the nearest loop immediately"],
          ["`continue`", "skip the rest of this pass"],
          ["loop `else:`", "run when the loop ends without `break`"],
          ["`input()`", "read one line of text (the sentinel pattern uses it)"],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: counting and an unknown length",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: A counting loop", "Example 2: A loop whose length is not known in advance"],
      blocks: [
        { type: "code", lang: "python", code: "count = 1\nwhile count <= 4:\n    print(\"pass\", count)\n    count += 1\nprint(\"finished with count =\", count)", caption: "Example 1", annotations: [
          { line: 1, note: "Set up." },
          { line: 2, note: "Test." },
          { line: 4, note: "Change." },
        ] },
        { type: "code", lang: "text", code: "pass 1\npass 2\npass 3\npass 4\nfinished with count = 5", caption: "Output shown in the lesson. `count` is 5 after the loop: that is the value that made the test false." },
        { type: "code", lang: "python", code: "value = 100\nsteps = 0\nwhile value >= 1:\n    value = value / 2\n    steps += 1\nprint(steps, value)", caption: "Example 2: how many halvings before the value drops below 1? A `for` loop cannot answer without knowing the count.", annotations: [{ line: 5, note: "Count the passes as you go." }] },
        { type: "code", lang: "text", code: "7 0.78125", caption: "Output shown in the lesson (matches the trace in section 8)." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: a sentinel loop, break and continue",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: A sentinel loop with input", "Example 4: break and continue"],
      blocks: [
        { type: "code", lang: "python", code: "total = 0\ncount = 0\nline = input()\nwhile line != \"done\":\n    total += int(line)\n    count += 1\n    line = input()\nprint(\"count:\", count)\nprint(\"total:\", total)", caption: "Example 3", annotations: [
          { line: 3, note: "Read before the loop." },
          { line: 5, note: "Only reached after the sentinel test, so `int(\"done\")` never runs." },
          { line: 7, note: "Read again at the end of each pass." },
        ] },
        { type: "code", lang: "text", code: "10\n25\n7\ndone", caption: "Input lines (`stdin`) given in the lesson." },
        { type: "code", lang: "text", code: "count: 3\ntotal: 42", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "readings = [12, -1, 15, 0, 18, 999, 20]\ngood = []\nfor r in readings:\n    if r == 999:\n        print(\"stop signal\")\n        break\n    if r < 0:\n        continue\n    good.append(r)\nprint(good)", caption: "Example 4", annotations: [
          { line: 6, note: "999: leave the loop; 20 is never read." },
          { line: 8, note: "-1: skip, no deep `if` nesting needed." },
        ] },
        { type: "code", lang: "text", code: "stop signal\n[12, 15, 0, 18]", caption: "Output shown in the lesson." },
        {
          type: "transform",
          inputs: [{ type: "array", name: "readings", values: [12, -1, 15, 0, 18, 999, 20], highlight: { cells: [[1], [5], [6]], tone: "warning" } }],
          op: "continue on r < 0, break on 999",
          opLang: "text",
          output: { type: "array", name: "good", values: [12, 15, 0, 18] },
          caption: "-1 skipped by `continue`; 999 ends the loop, so 20 is never reached (values from the lesson's output).",
        },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: search with else, limited tries",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 5: A search with the loop else", "Example 6: Validate input with a limited number of tries"],
      blocks: [
        { type: "code", lang: "python", code: "names = [\"Ada\", \"Bo\", \"Cy\"]\ntarget = \"Di\"\nfor name in names:\n    if name == target:\n        print(\"found\", name)\n        break\nelse:\n    print(target, \"not in list\")\ntarget = \"Bo\"\nfor name in names:\n    if name == target:\n        print(\"found\", name)\n        break\nelse:\n    print(target, \"not in list\")", caption: "Example 5", annotations: [
          { line: 7, note: "Aligned with `for`, not with `if`." },
          { line: 13, note: "Found: `break` skips the `else`." },
        ] },
        { type: "code", lang: "text", code: "Di not in list\nfound Bo", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "secret = \"python\"\ntries = 0\nwhile True:\n    guess = input().strip().lower()\n    tries += 1\n    if guess == secret:\n        print(\"Correct after\", tries, \"tries\")\n        break\n    if tries == 3:\n        print(\"No more tries\")\n        break\n    print(\"Wrong, try again\")", caption: "Example 6", annotations: [
          { line: 3, note: "Forever on purpose; two `break`s end it." },
          { line: 4, note: "`strip().lower()` turns `  PYTHON` into `python`." },
          { line: 9, note: "Safeguard: at most three tries." },
        ] },
        { type: "code", lang: "text", code: "java\nSql\n  PYTHON", caption: "Input lines (`stdin`) given in the lesson." },
        { type: "code", lang: "text", code: "Wrong, try again\nWrong, try again\nCorrect after 3 tries", caption: "Output shown in the lesson." },
        {
          type: "trace",
          code: "guess = input().strip().lower()\ntries += 1\nif guess == secret: break\nif tries == 3: break",
          steps: [
            { line: 2, vars: { guess: "'java'", tries: "1" }, note: "Wrong, try again." },
            { line: 2, vars: { guess: "'sql'", tries: "2" }, note: "Wrong, try again." },
            { line: 3, vars: { guess: "'python'", tries: "3" }, note: "Match: `Correct after 3 tries`, break." },
          ],
          caption: "Example 6 pass by pass (a condensed view of its loop body; values follow from the given input and the printed output).",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "while, break and continue at work", columns: [{ title: "Tool" }, { title: "Job" }], rows: [
          { label: "Reading until the end", cells: ["sentinel loop", "a stream or file line by line until empty or an end marker"] },
          { label: "Retrying", cells: ["counter + `break`", "a flaky pipeline step until success or max attempts"] },
          { label: "Searching", cells: ["`break` + loop `else`", "first matching record, or report that nothing matched"] },
          { label: "Skipping bad rows", cells: ["`continue`", "blank or malformed rows, no wrapping `if`"] },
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
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "prose", md: "No `count += 1` · update after `continue` · read the sentinel once · `int(line)` before testing for `\"done\"` · loop `else` read as \"otherwise\"" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "prose", md: "Set up, test, **change** · update before `continue` · read again at the end of the block · test for the sentinel first · `else` = no break" }] },
        },
        { type: "bullets", style: "cross", items: [
          "`int(\"done\")` → `ValueError: invalid literal for int() with base 10: 'done'`.",
          "Off-by-one: from 0, `while count < 3` runs 3 times; `<= 3` runs 4. Trace by hand.",
        ] },
        { type: "glossary", items: [
          { term: "while", md: "`while cond:` with setup, test, change" },
          { term: "Sentinel", md: "read, test, handle, read again" },
          { term: "Jumps", md: "`break` leaves; `continue` skips; loop `else` means no break" },
          { term: "Infinite loop", md: "stop with Ctrl+C, then fix the update" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 13 preview",
      kicker: "15",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Read", md: "Whole numbers from `input()` until the line `stop`." },
          { title: "Filter", md: "Ignore negatives with `continue`." },
          { title: "Report", md: "Print the largest number read and how many valid numbers there were." },
          { title: "Check", md: "Input `4`, `-2`, `9`, `7`, `stop` → largest `9`, count `3`." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 13 (nested loops)", md: "How would you print a 3 × 3 multiplication table? You need one loop for the rows and another for the columns." },
      ],
    },
  ],
  takeaways: [
    "`while` repeats as long as its condition is true; the test runs before each pass.",
    "Set up, test and **change** the loop variable, or the loop never ends.",
    "Sentinel loop: read before the loop and again at the end of each pass, or `while True` + `break`.",
    "`break` leaves the loop; `continue` skips to the next pass; loop `else` runs only when there was no `break`.",
    "With stepped decimals test with `<`/`>`, never `!=`; add a max-tries counter as a safety net.",
    "Prefer `for` when you have a collection or a fixed count.",
  ],
});
