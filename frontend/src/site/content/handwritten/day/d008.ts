import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d008.md (Daily day 8). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d008",
  sourceHash: "fe1abcbd8663",
  title: "Day 8: Lists: indexing, changing, slicing, sorting and copying",
  summary: "A list is an ordered, mutable collection: read items by index, change it with append, insert, remove, pop and del, slice it into new lists, sort it in place or into a new list, and copy it explicitly because assignment only adds a second name.",
  author: "F1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H1", notes: ["Read source and note side by side in full. All Understand subsections are taught: what a list is and mutability, indexing, the change methods and return values, the queue model, slicing, sorting, copying and shallow copy, why it matters, and the worked trace with the empty-list and nested-list habits. Also checked: the syntax block, the returns table, real-world applications, all 5 common mistakes, revision notes, the revision task and the Day 9 prep. Key takeaways were carried faithfully.", "All 13 source code blocks appear verbatim. Every source 'python run' block was rerun with .venv-daily python -I and reproduces the printed output.", "Both added cpython examples (nested/shallow copy, trace with index) were run: outputs match. Also run and correct: the error texts for [3, 'a'].sort(), remove of a missing value and None iteration, str item assignment raising TypeError, and the revision-task check values.", "Visual: screenshots OK."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Create a list, read items with positive and negative indexes, measure it with `len()`.",
          "Add and remove items with `append()`, `insert()`, `remove()`, `pop()`, `del`, and predict how the others move.",
          "Slice a list into a new list with start, stop and step.",
          "Sort in place with `sort()` or get a new sorted list with `sorted()`.",
          "Explain that assignment does **not** copy a list; copy with `copy()` or a full slice.",
        ] },
      ],
    },
    {
      id: "what-a-list-is",
      heading: "What a list is",
      kicker: "2",
      covers: ["Understand", "What a list is"],
      blocks: [
        { type: "callout", tone: "definition", title: "List (`list`)", md: "An **ordered collection** in square brackets, commas between items: `prices = [12.5, 8, 30]`. One name holds many values, such as a column of data (every order total in a day)." },
        { type: "array", name: "prices", values: [12.5, 8, 30], caption: "`len(prices)` is 3. Empty list: `[]`. Items may be of any (even mixed) type; in data work usually one kind." },
        {
          type: "compare",
          left: { title: "String (Day 4): immutable", tone: "warning", blocks: [{ type: "prose", md: "`word[0] = \"P\"` → `TypeError`; you build a new string." }] },
          right: { title: "List: mutable", tone: "result", blocks: [{ type: "prose", md: "`prices[0] = 15` changes **the list itself**; no new list is made." }] },
        },
      ],
    },
    {
      id: "indexing",
      heading: "Indexing",
      kicker: "3",
      covers: ["Indexing"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "names: indexes from 0, negative from -1, exactly like strings",
            desc: "In names = [\"Ada\", \"Grace\", \"Linus\"], Ada is index 0 or -3, Grace is 1 or -2, Linus is 2 or -1. names[3] does not exist and raises IndexError: list index out of range.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "i0", label: "\"Ada\"", sub: "0 · -3", tone: "definition" },
              { id: "i1", label: "\"Grace\"", sub: "1 · -2" },
              { id: "i2", label: "\"Linus\"", sub: "2 · -1", tone: "definition" },
              { id: "bad", label: "names[3]", sub: "IndexError: list index out of range", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "i0", to: "i1" },
              { from: "i1", to: "i2" },
              { from: "i2", to: "bad", style: "dotted", label: "past the end" },
            ],
          },
        },
        { type: "margin", md: "Last valid index = `len(names) - 1`, or simply `-1`." },
      ],
    },
    {
      id: "changing",
      heading: "Changing a list",
      kicker: "4",
      layout: "wide",
      covers: ["Changing a list"],
      blocks: [
        { type: "comparison", title: "Four methods (plus del) cover most changes", columns: [{ title: "Does" }, { title: "Returns" }], rows: [
          { label: "`append(x)`", cells: ["adds `x` at the end", "`None`"] },
          { label: "`insert(i, x)`", cells: ["puts `x` at index `i`; later items shift **right**", "`None`"] },
          { label: "`remove(x)`", cells: ["deletes the **first** item equal to `x`; `ValueError` if none", "`None`"] },
          { label: "`pop(i)` / `pop()`", cells: ["removes the item at `i` (default: last)", "**the removed item**"] },
          { label: "`del names[i]`", cells: ["removes the item at `i`", "nothing"] },
        ] },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["0", "1", "2", "3", "4"], rows: [["email", "report", "call", "report", "lunch"]], highlightCols: [1] }],
          op: "tasks.remove(\"report\")",
          opLang: "python",
          output: { type: "table", columns: ["0", "1", "2", "3"], rows: [["email", "call", "report", "lunch"]] },
          caption: "Queue of people: someone leaves the middle, everyone behind steps forward and their numbers drop by one. Only the **first** `\"report\"` goes (Example 2).",
        },
        {
          type: "compare",
          left: { title: "Bug", tone: "warning", blocks: [{ type: "code", lang: "python", code: "names = names.append(\"Zoe\")" }, { type: "prose", md: "List changed, then the name is overwritten with `None`." }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "python", code: "names.append(\"Zoe\")" }, { type: "prose", md: "Call the method on its own line." }] },
        },
      ],
    },
    {
      id: "slicing",
      heading: "Slicing",
      kicker: "5",
      covers: ["Slicing"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "array", name: "scores", values: [55, 70, 82, 91, 64, 78], highlight: { cells: [[1], [3]], tone: "result" } }],
          op: "scores[1:5:2]",
          opLang: "python",
          output: { type: "array", values: [70, 91] },
          caption: "From index 1 up to (not including) 5, step 2: indexes 1 and 3. A slice is a **new list** (Example 3).",
        },
        { type: "comparison", title: "Slice shapes (same rules as strings)", columns: [{ title: "Gives" }], rows: [
          { label: "`items[:3]`", cells: ["first three"] },
          { label: "`items[-2:]`", cells: ["last two"] },
          { label: "`items[::-1]`", cells: ["reversed copy"] },
          { label: "`items[4:100]`", cells: ["no error past the end: just fewer items"] },
        ] },
      ],
    },
    {
      id: "sorting",
      heading: "Sorting",
      kicker: "6",
      covers: ["Sorting"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "sorted() returns a new list; sort() changes the list and returns None",
            desc: "sorted(scores) leaves scores alone and returns a new sorted list. scores.sort() reorders scores itself and returns None, so ranked = scores.sort() stores None.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "scores", sub: "[55, 70, 82, 91, 64, 78]", shape: "pill" },
              { id: "new", label: "new list", sub: "sorted(scores)", tone: "result" },
              { id: "same", label: "scores reordered", sub: "scores.sort()", tone: "definition" },
              { id: "none", label: "None", sub: "what sort() returns", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "src", to: "new", label: "original untouched" },
              { from: "src", to: "same", label: "in place" },
              { from: "same", to: "none", label: "return value", style: "dashed" },
            ],
          },
        },
        { type: "bullets", style: "dot", items: [
          "Both accept `reverse=True` for descending order.",
          "Numbers by value; strings by character codes: capitals before lowercase.",
          "Mixed numbers and strings cannot be sorted: `TypeError`.",
          "Want a result to assign? `sorted()`, never `ranked = scores.sort()`.",
        ] },
      ],
    },
    {
      id: "copying",
      heading: "Copying, and the misconception about assignment",
      kicker: "7",
      layout: "wide",
      covers: ["Copying, and the misconception about assignment"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "b = a: two name tags on one box; a.copy(): a second box",
            desc: "After b = a, both names refer to the same list object, so b.append(4) is visible through a, and a is b is True. c = a.copy() creates a separate list; appending to c does not affect a, and a is c is False.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "a", label: "a", shape: "pill", tone: "definition" },
              { id: "b", label: "b", shape: "pill", tone: "definition" },
              { id: "l1", label: "[1, 2, 3, 4]", sub: "one list object" },
              { id: "c", label: "c", shape: "pill", tone: "definition" },
              { id: "l2", label: "[1, 2, 3, 4, 5]", sub: "separate list (copy)", tone: "result" },
            ],
            edges: [
              { id: "ea", from: "a", to: "l1" },
              { id: "eb", from: "b", to: "l1", label: "b = a (no copy)" },
              { id: "ec", from: "c", to: "l2", label: "c = a.copy()" },
            ],
            steps: [
              { label: "a = [1, 2, 3]; b = a: same box", show: ["a", "b", "l1", "ea", "eb"] },
              { label: "b.append(4) shows through a: a is b → True", show: ["l1"] },
              { label: "c = a.copy(); c.append(5): a unchanged, a is c → False", show: ["c", "l2", "ec"] },
            ],
            caption: "State from Example 5's output.",
          },
        },
        { type: "callout", tone: "definition", title: "Shallow copy", md: "`scores.copy()` or `scores[:]` makes a **new outer list holding the same items**: enough for numbers and strings. If the items are lists, the inner lists are still shared." },
        {
          type: "example",
          example: {
            title: "Nested lists: index twice, and see that a shallow copy shares inner lists",
            lang: "python",
            code: "grid = [[1, 2], [3, 4]]\nprint(grid[1][0])\nshallow = grid.copy()\nshallow.append([5, 6])\nshallow[0][0] = 99\nprint(grid)\nprint(shallow)",
            run: "cpython",
            output: { kind: "text", text: "3\n[[99, 2], [3, 4]]\n[[99, 2], [3, 4], [5, 6]]" },
            walkthrough: [
              { lines: [2, 2], md: "`grid[1]` is the second inner list; `[0]` its first item → 3." },
              { lines: [4, 4], md: "Appending to the outer copy does **not** affect `grid`." },
              { lines: [5, 7], md: "Changing an inner list **does**: both outer lists hold the same inner list." },
            ],
          },
        },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "8",
      covers: ["Why it matters"],
      blocks: [
        { type: "prose", md: "Most data arrives as **sequences**: rows, values in a column, names in a file. Lists are the first tool for holding them; the next days build on them." },
        { type: "margin", md: "Day 9 adds tuples (unchangeable lists) and sets (each value once)." },
      ],
    },
    {
      id: "worked-trace",
      heading: "A worked trace",
      kicker: "9",
      covers: ["A worked trace"],
      blocks: [
        {
          type: "trace",
          code: "tasks = [\"a\", \"b\", \"c\"]\ntasks.insert(1, \"x\")\ntasks.pop()\ntasks.remove(\"a\")",
          steps: [
            { line: 1, vars: { tasks: "['a', 'b', 'c']", "index of 'b'": "1" } },
            { line: 2, vars: { tasks: "['a', 'x', 'b', 'c']", "index of 'b'": "2" }, note: "\"x\" takes position 1; \"b\" and \"c\" move right." },
            { line: 3, vars: { tasks: "['a', 'x', 'b']", "index of 'b'": "2" }, note: "Last item removed; `\"c\"` is returned." },
            { line: 4, vars: { tasks: "['x', 'b']", "index of 'b'": "1" }, note: "\"x\" is now index 0." },
          ],
          caption: "The lesson's trace. A stored index can end up pointing at a different item: recompute positions after adding or removing.",
        },
        {
          type: "example",
          example: {
            title: "The same trace, run and printed",
            lang: "python",
            code: "tasks = [\"a\", \"b\", \"c\"]\ntasks.insert(1, \"x\")\nprint(tasks, tasks.index(\"b\"))\nremoved = tasks.pop()\nprint(tasks, removed, tasks.index(\"b\"))\ntasks.remove(\"a\")\nprint(tasks, tasks.index(\"b\"))",
            run: "cpython",
            output: { kind: "text", text: "['a', 'x', 'b', 'c'] 2\n['a', 'x', 'b'] c 2\n['x', 'b'] 1" },
            walkthrough: [
              { lines: [2, 3], md: "After `insert`, \"b\" sits at index 2." },
              { lines: [4, 5], md: "`pop()` returns `\"c\"`." },
              { lines: [6, 7], md: "After `remove`, \"b\" is back at index 1." },
            ],
          },
        },
        { type: "bullets", style: "arrow", items: [
          "Check a list is not empty before `items[0]` or `items[-1]`: an empty list raises `IndexError: list index out of range`.",
          "Lists can hold lists: `grid = [[1, 2], [3, 4]]`, `grid[1][0]` is `3`.",
        ] },
        { type: "array", name: "grid", values: [[1, 2], [3, 4]], highlight: { cells: [[1, 0]], tone: "result" }, caption: "`grid[1][0]`: row 1, item 0." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "10",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "text", code: "items = [a, b, c]            # create\nitems[i]                      # read the item at index i (negative counts from the end)\nitems[i] = value              # replace an item\nitems.append(x)               # add at the end\nitems.insert(i, x)            # add at position i\nitems.remove(x)               # delete first item equal to x\nitems.pop()  /  items.pop(i)  # remove and return an item\nitems[start:stop:step]        # slice: a new list\nitems.sort(reverse=False)     # sort in place\nsorted(items)                 # new sorted list\nitems.copy()  /  items[:]     # shallow copy" },
        { type: "table", columns: ["Function or method", "What it returns"], rows: [
          ["`len(items)`", "the number of items"],
          ["`items.append(x)`, `insert`, `remove`, `sort`", "`None` (the list is changed)"],
          ["`items.pop(i)`", "the removed item"],
          ["`sorted(items)`", "a new sorted list"],
          ["`items.index(x)`", "the index of the first item equal to `x`"],
          ["`items.count(x)`", "how many items equal `x`"],
          ["`sum(items)`, `min(items)`, `max(items)`", "total, smallest, largest of numbers"],
          ["`x in items`", "`True` if some item equals `x`"],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Learn by example: create, change, remove",
      kicker: "11",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Create, index and change", "Example 2: Removing items"],
      blocks: [
        { type: "code", lang: "python", code: "names = [\"Ada\", \"Grace\", \"Linus\"]\nprint(names[0], names[-1], len(names))\nnames[1] = \"Margaret\"\nnames.append(\"Guido\")\nnames.insert(1, \"Alan\")\nprint(names)\nprint(len(names))", caption: "Example 1", annotations: [
          { line: 3, note: "Replace in place." },
          { line: 5, note: "Pushes \"Margaret\" and later names right." },
        ] },
        { type: "code", lang: "text", code: "Ada Linus 3\n['Ada', 'Alan', 'Margaret', 'Linus', 'Guido']\n5", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "tasks = [\"email\", \"report\", \"call\", \"report\", \"lunch\"]\ntasks.remove(\"report\")\nprint(tasks)\nlast = tasks.pop()\nprint(last, tasks)\nsecond = tasks.pop(1)\nprint(second, tasks)\ndel tasks[0]\nprint(tasks)\nprint(\"lunch\" in tasks)", caption: "Example 2", annotations: [
          { line: 2, note: "Only the first \"report\"." },
          { line: 4, note: "Returns what it removed." },
          { line: 8, note: "`del`: removes, returns nothing." },
        ] },
        { type: "code", lang: "text", code: "['email', 'call', 'report', 'lunch']\nlunch ['email', 'call', 'report']\ncall ['email', 'report']\n['report']\nFalse", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: slicing and sorting",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 3: Slicing", "Example 4: Sorting, in place and not"],
      blocks: [
        { type: "code", lang: "python", code: "scores = [55, 70, 82, 91, 64, 78]\nprint(scores[:3])\nprint(scores[-2:])\nprint(scores[1:5:2])\nprint(scores[::-1])\nprint(scores[4:100])\nprint(scores)", caption: "Example 3", annotations: [
          { line: 6, note: "Past the end: no error." },
          { line: 7, note: "Original unchanged." },
        ] },
        { type: "code", lang: "text", code: "[55, 70, 82]\n[64, 78]\n[70, 91]\n[78, 64, 91, 82, 70, 55]\n[64, 78]\n[55, 70, 82, 91, 64, 78]", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "scores = [55, 70, 82, 91, 64, 78]\nranked = sorted(scores, reverse=True)\nprint(ranked)\nprint(scores)\nresult = scores.sort()\nprint(result)\nprint(scores)\nwords = [\"banana\", \"Cherry\", \"apple\"]\nwords.sort()\nprint(words)", caption: "Example 4", annotations: [
          { line: 2, note: "New list, descending." },
          { line: 5, note: "In place; returns `None`." },
          { line: 9, note: "Capitals sort first." },
        ] },
        { type: "code", lang: "text", code: "[91, 82, 78, 70, 64, 55]\n[55, 70, 82, 91, 64, 78]\nNone\n[55, 64, 70, 78, 82, 91]\n['Cherry', 'apple', 'banana']", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: assignment vs copy, a small report",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 5: Assignment is not a copy", "Example 6: A small report"],
      blocks: [
        { type: "code", lang: "python", code: "a = [1, 2, 3]\nb = a\nb.append(4)\nprint(a, b, a is b)\nc = a.copy()\nc.append(5)\nprint(a, c, a is c)\nd = a[:]\nd[0] = 99\nprint(a, d)", caption: "Example 5", annotations: [
          { line: 2, note: "Second name, same list." },
          { line: 5, note: "Separate list." },
          { line: 8, note: "Full slice: also separate." },
        ] },
        { type: "code", lang: "text", code: "[1, 2, 3, 4] [1, 2, 3, 4] True\n[1, 2, 3, 4] [1, 2, 3, 4, 5] False\n[1, 2, 3, 4] [99, 2, 3, 4]", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "daily_sales = [120, 340, -1, 95, 410, 275, 180]\ndaily_sales.remove(-1)\ntop3 = sorted(daily_sales, reverse=True)[:3]\naverage = sum(daily_sales) / len(daily_sales)\nprint(\"Top 3:\", top3)\nprint(\"Average:\", round(average, 1))\nprint(\"Best day index:\", daily_sales.index(max(daily_sales)))", caption: "Example 6", annotations: [
          { line: 2, note: "Drop the invalid value." },
          { line: 3, note: "New sorted list, then a slice: top three." },
          { line: 7, note: "Index in the cleaned list (after removal)." },
        ] },
        { type: "code", lang: "text", code: "Top 3: [410, 340, 275]\nAverage: 236.7\nBest day index: 3", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Lists at work", columns: [{ title: "Tool" }, { title: "Job" }], rows: [
          { label: "A column of values", cells: ["`sum`, `len`, `sorted`, slices", "total, average, \"top 5\" report"] },
          { label: "Queues of work", cells: ["`append()` + `pop(0)`", "records waiting to be processed"] },
          { label: "Leaderboards", cells: ["`sorted(..., reverse=True)[:n]`", "best n without disturbing the source"] },
          { label: "Safe experiments", cells: ["`copy()`", "clean or reorder a working copy; raw data intact"] },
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
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "prose", md: "`names[len(names)]` → `IndexError: list index out of range`" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "prose", md: "`names[len(names) - 1]` or `names[-1]`" }] },
        },
        { type: "bullets", style: "cross", items: [
          "`names = names.append(\"x\")` → `names` is `None`; the next use fails (`TypeError: 'NoneType' object is not iterable` or similar).",
          "Thinking `b = a` copies: use `a.copy()`.",
          "`remove` of a missing value → `ValueError: list.remove(x): x not in list`; check `x in items` first.",
          "`[3, \"a\"].sort()` → `TypeError: '<' not supported between instances of 'str' and 'int'`.",
        ] },
        { type: "glossary", items: [
          { term: "Basics", md: "`[ ]`, index from 0, negative from the end, `len()`" },
          { term: "Change", md: "`append`, `insert`, `remove`, `pop`, `del`" },
          { term: "Slice", md: "`[start:stop:step]` makes a new list" },
          { term: "Sort", md: "`sort()` in place returns `None`; `sorted()` returns a list" },
          { term: "Copy", md: "`.copy()` or `[:]`" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 9 preview",
      kicker: "16",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Copy and sort", md: "From `temps = [18, 22, 15, 30, 25, 22]`: separate copy, sorted descending." },
          { title: "Remove and slice", md: "Remove the first 22 from the copy; print original, copy, top three of the copy." },
          { title: "Check", md: "Original still `[18, 22, 15, 30, 25, 22]`; copy `[30, 25, 22, 18, 15]`; top three `[30, 25, 22]`." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 9 (tuples and sets)", md: "Take `[3, 1, 3, 2, 1]`: how would you remove the duplicates with only today's tools?" },
      ],
    },
  ],
  takeaways: [
    "A list is ordered and mutable; indexes from 0, negative from the end.",
    "`append`, `insert`, `remove`, `sort` change the list and return `None`; `pop` returns the item.",
    "A slice is a new list and never raises `IndexError`.",
    "`sort()` works in place; `sorted()` returns a new list.",
    "`b = a` shares one list; `copy()` or `[:]` makes a separate (shallow) one.",
  ],
});
