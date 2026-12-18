import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d013.md (Daily day 13). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d013",
  sourceHash: "129fc38eb5b0",
  title: "Day 13: Nested loops and the standard loop patterns",
  summary: "A nested loop runs its inner loop completely for every outer pass, so passes multiply; with grids, combinations and lists of lists it combines the standard patterns (accumulate, count, filter, transform, maximum, search), builds new results without changing the source, and needs a flag because break leaves only one level.",
  author: "F2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H5r", notes: ["Content: side-by-side read; 14 annotation and walkthrough line refs counted, correct; revision answers [3, 4, 9, 2, 6], [6, 6, -1], 9 run in CPython and match.", "Nits (not failing): `break-one-level` flow has no not-found exit; `patterns` walkthrough [3, 8] spans the interleaved `best_wrong` lines 5-6; dataframe highlights row 2 without a stated reason.", "Visual: preview build (VITE_DF_DUAL_PREVIEW=1) scanned at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no overflow, switcher present, no clipped or overlapping SVG text, axe contrast clean; every diagram screenshotted (docs/dual-format/qa/screens/H5r); PDF renders, every heading present, no out-of-page text or overlaps."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Write a loop inside another loop and predict how many times the inner block runs.",
          "Build grids, tables and combinations of two sequences with nested loops.",
          "Apply the standard patterns: accumulate, count, filter, find the maximum, search with an early exit.",
          "Build a new list or dictionary from existing data **without changing the original**.",
          "Stop an inner loop with `break`, knowing it does **not** stop the outer loop.",
        ] },
      ],
    },
    {
      id: "loop-inside-a-loop",
      heading: "A loop inside a loop",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "A loop inside a loop"],
      blocks: [
        { type: "callout", tone: "definition", title: "Nested loop", md: "A loop inside the block of another loop. The outer loop runs its block once per item; **each time, the inner loop starts fresh and runs completely**." },
        { type: "code", lang: "text", code: "for outer_item in outer_collection:\n    for inner_item in inner_collection:\n        block" },
        {
          type: "dataframe",
          name: "row * col (Example 1)",
          columns: ["col 1", "col 2", "col 3", "col 4"],
          index: ["row 1", "row 2", "row 3"],
          rows: [[1, 2, 3, 4], [2, 4, 6, 8], [3, 6, 9, 12]],
          highlight: { rows: [1], tone: "result" },
          caption: "**Counting rule**: 3 outer passes × 4 inner passes = **12** runs of the inner block. Clock picture: the minute hand (inner) goes all the way round for every step of the hour hand (outer); the inner variable changes fastest. Values from Example 1's output.",
        },
        { type: "comparison", title: "Indentation decides the level", columns: [{ title: "Runs" }], rows: [
          { label: "indented **once** (outer block)", cells: ["once per **outer** pass"] },
          { label: "indented **twice** (inner block)", cells: ["on **every inner** pass"] },
        ], note: "A `print()` at the wrong level gives a table that is not the expected shape (see Common mistakes)." },
      ],
    },
    {
      id: "grids-combinations",
      heading: "Grids and combinations",
      kicker: "3",
      covers: ["Grids and combinations"],
      blocks: [
        { type: "bullets", style: "arrow", items: [
          "**Grid**: rows = outer loop, columns = inner loop.",
          "**Combinations**: every size with every colour of a product.",
          "**List of lists**: outer loop through rows, inner loop through the cells of the current row.",
        ] },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["sizes"], rows: [["S"], ["M"], ["L"]] },
            { type: "table", columns: ["colors"], rows: [["red"], ["blue"]] },
          ],
          op: "for size in sizes: for color in colors",
          opLang: "python",
          output: { type: "table", columns: ["combos (3 × 2 = 6)"], rows: [["S-red"], ["S-blue"], ["M-red"], ["M-blue"], ["L-red"], ["L-blue"]] },
          caption: "The inner variable (`color`) changes fastest. Values from Example 2's output.",
        },
      ],
    },
    {
      id: "patterns",
      heading: "The standard loop patterns",
      kicker: "4",
      layout: "wide",
      covers: ["The standard loop patterns"],
      blocks: [
        { type: "comparison", title: "Almost every loop is one of these (accumulator before the loop, Day 11)", columns: [{ title: "Inside the loop" }, { title: "Start with" }], rows: [
          { label: "**Accumulate**", cells: ["`total += x`", "`0`"] },
          { label: "**Count**", cells: ["`if x > 10: count += 1`", "`0`"] },
          { label: "**Filter**", cells: ["`if x > 10: result.append(x)`", "`[]`"] },
          { label: "**Transform** (map)", cells: ["`result.append(x * 2)`", "`[]`"] },
          { label: "**Maximum / minimum**", cells: ["replace the best so far when a better item appears", "`None` or the first item, **not** 0"] },
          { label: "**Search**", cells: ["stop at the first match with `break`, or set a found flag", "`found = False`"] },
        ], note: "Nested: for each order, for each line of the order, add up the amounts that pass a test." },
        {
          type: "example",
          example: {
            title: "Why a maximum must not start at 0",
            lang: "python",
            code: "temps = [-4, -9, -2]\nbest_wrong = 0\nbest = None\nfor t in temps:\n    if t > best_wrong:\n        best_wrong = t\n    if best is None or t > best:\n        best = t\nprint(best_wrong, best)",
            run: "cpython",
            output: { kind: "text", text: "0 -2" },
            walkthrough: [
              { lines: [2, 2], md: "Starting at 0: no negative value is ever larger, so the result stays 0, which is not in the data." },
              { lines: [3, 8], md: "Starting with `None`: the first item becomes the best, then better items replace it." },
            ],
          },
        },
      ],
    },
    {
      id: "break-one-level",
      heading: "break only leaves one level",
      kicker: "5",
      covers: ["break only leaves one level"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Inner break stops the inner loop only; a flag stops the outer one",
            desc: "When the inner loop finds the target it sets found_at and breaks, which returns control to the outer loop's block. The outer block then checks the flag: if found_at is not None it breaks too, leaving both loops; otherwise the outer loop moves to the next row.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "outer", label: "outer loop: next row", shape: "diamond" },
              { id: "inner", label: "inner loop: next cell", shape: "diamond" },
              { id: "hit", label: "match: found_at = (r, c); break", tone: "result" },
              { id: "flag", label: "found_at is not None?", shape: "diamond", tone: "definition" },
              { id: "done", label: "after both loops", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "outer", to: "inner", label: "start fresh" },
              { from: "inner", to: "hit", label: "== target" },
              { from: "hit", to: "flag", label: "inner loop left" },
              { from: "inner", to: "flag", label: "row exhausted" },
              { from: "flag", to: "done", label: "yes: second break" },
              { from: "flag", to: "outer", label: "no", style: "dashed" },
            ],
          },
        },
        { type: "bullets", style: "arrow", items: [
          "`break` ends the **nearest** loop around it; the outer loop carries on.",
          "To stop everything: set a flag (`found = True`) before the `break` and test it in the outer loop (Example 5),",
          "or move the search into a function (Day 14) that returns as soon as it finds the answer.",
        ] },
      ],
    },
    {
      id: "results-and-cost",
      heading: "Building results without changing the source; cost",
      kicker: "6",
      covers: ["Building results without changing the source", "Cost"],
      blocks: [
        { type: "steps", items: [
          { title: "Create", md: "a new, empty result **before** the loop: list, dictionary or number." },
          { title: "Fill", md: "it during the loop." },
          { title: "Leave the input alone", md: "No changing a list while looping over it (Day 11); the original stays available for another pass. From a list of dictionaries you often build a smaller list of dictionaries or a dictionary of totals.", tone: "result" },
        ] },
        { type: "comparison", title: "Nested loops multiply work", columns: [{ title: "Inner passes" }], rows: [
          { label: "5 × 5", cells: ["25 checks"] },
          { label: "1,000 × 1,000", cells: ["a million"] },
          { label: "10,000 × 10,000", cells: ["100 million: noticeable time"], verdict: "bad" },
        ], note: "Fine for small data. When the inner loop only asks \"is it present?\", a set or dictionary lookup (Days 9, 10) replaces it; later tools: pandas." },
      ],
    },
    {
      id: "worked-trace",
      heading: "A worked trace of two loops",
      kicker: "7",
      covers: ["A worked trace of two loops"],
      blocks: [
        {
          type: "trace",
          code: "for i in range(2):\n    for j in range(3):\n        print(i, j)",
          steps: [
            { line: 1, vars: { i: "0" }, note: "Outer pass 1 starts the inner loop." },
            { line: 3, vars: { i: "0", j: "0" }, note: "prints `0 0`" },
            { line: 3, vars: { i: "0", j: "1" }, note: "prints `0 1`" },
            { line: 3, vars: { i: "0", j: "2" }, note: "prints `0 2`; inner loop finished." },
            { line: 1, vars: { i: "1", j: "2" }, note: "Only now does `i` move on; `j` still holds its last value until the inner loop restarts." },
            { line: 3, vars: { i: "1", j: "0" }, note: "Inner loop restarted **fresh**: `1 0`, then `1 1`, `1 2`." },
          ],
          caption: "The lesson's trace. A value that must restart per row (a row total) is set to 0 **between** the two `for` lines.",
        },
        {
          type: "example",
          example: {
            title: "The traced loops, run",
            lang: "python",
            code: "for i in range(2):\n    for j in range(3):\n        print(i, j)",
            run: "cpython",
            output: { kind: "text", text: "0 0\n0 1\n0 2\n1 0\n1 1\n1 2" },
            walkthrough: [{ lines: [1, 3], md: "2 × 3 = 6 lines; `j` changes fastest." }],
          },
        },
        { type: "prose", md: "**Why it matters:** many questions involve two collections (every order against every customer, every row against every column). A nested loop expresses them directly, and it is the first place where data size matters." },
        {
          type: "example",
          example: {
            title: "Replacing the inner search with a dictionary lookup",
            lang: "python",
            code: "customers = [\n    {\"id\": 1, \"city\": \"Leeds\"},\n    {\"id\": 2, \"city\": \"York\"},\n    {\"id\": 3, \"city\": \"Hull\"},\n]\ncity_by_id = {}\nfor customer in customers:\n    city_by_id[customer[\"id\"]] = customer[\"city\"]\nfor order_customer in [2, 9, 1]:\n    print(order_customer, city_by_id.get(order_customer, \"unknown\"))",
            run: "cpython",
            output: { kind: "text", text: "2 York\n9 unknown\n1 Leeds" },
            walkthrough: [
              { lines: [6, 8], md: "One pass builds an id → city dictionary." },
              { lines: [9, 10], md: "Each order then needs one lookup, not a loop over all customers. Same answers as Example 6." },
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
        { type: "code", lang: "text", code: "for row in table:\n    for cell in row:\n        ...\n\nresult = []\nfor item in items:\n    if condition(item):\n        result.append(item)       # filter\n\nbest = None\nfor item in items:\n    if best is None or item > best:\n        best = item               # maximum\n\nfound = False\nfor item in items:\n    if item == target:\n        found = True\n        break                     # search with early exit" },
        { type: "table", columns: ["Tool", "Use in this lesson"], rows: [
          ["`range(n)`", "the number of rows or columns"],
          ["`len(items)`", "the size of a row or table"],
          ["`list.append(x)`", "build a result list"],
          ["`max(items)`, `min(items)`, `sum(items)`", "built-in versions of the maximum, minimum and accumulate patterns"],
          ["`print(..., end=\"\")`", "stay on the same line while printing a row"],
        ] },
        { type: "bullets", style: "arrow", items: [
          "Each nesting level adds four more spaces of indentation.",
          "Loop variable names must differ between the loops, otherwise the inner one overwrites the outer one.",
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: a multiplication table, combinations",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: A multiplication table", "Example 2: Combinations"],
      blocks: [
        { type: "code", lang: "python", code: "for row in range(1, 4):\n    for col in range(1, 5):\n        print(row * col, end=\" \")\n    print()", caption: "Example 1", annotations: [
          { line: 3, note: "Inner block: 3 × 4 = 12 runs." },
          { line: 4, note: "Indented once: ends each row, 3 runs." },
        ] },
        { type: "code", lang: "text", code: "1 2 3 4 \n2 4 6 8 \n3 6 9 12 ", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "sizes = [\"S\", \"M\", \"L\"]\ncolors = [\"red\", \"blue\"]\ncombos = []\nfor size in sizes:\n    for color in colors:\n        combos.append(size + \"-\" + color)\nprint(combos)\nprint(len(combos))", caption: "Example 2", annotations: [{ line: 6, note: "Every size with every colour." }] },
        { type: "code", lang: "text", code: "['S-red', 'S-blue', 'M-red', 'M-blue', 'L-red', 'L-blue']\n6", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: walking a table, filter and transform",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: Walking a table (list of lists)", "Example 4: Filtering and transforming"],
      blocks: [
        { type: "code", lang: "python", code: "scores = [\n    [70, 85, 90],\n    [60, 75, 80],\n    [95, 88, 92],\n]\nrow_totals = []\nbest = None\nfor row in scores:\n    total = 0\n    for value in row:\n        total += value\n        if best is None or value > best:\n            best = value\n    row_totals.append(total)\nprint(row_totals)\nprint(\"best:\", best)", caption: "Example 3", annotations: [
          { line: 7, note: "Maximum over the whole table: before both loops." },
          { line: 9, note: "Row total: inside the outer loop, before the inner one, so each row starts fresh." },
          { line: 14, note: "Once per row." },
        ] },
        { type: "code", lang: "text", code: "[245, 215, 275]\nbest: 95", caption: "Output shown in the lesson." },
        {
          type: "array",
          name: "scores",
          values: [[70, 85, 90], [60, 75, 80], [95, 88, 92]],
          highlight: { cells: [[2, 0]], tone: "result" },
          caption: "Row sums 245, 215, 275; best 95 (highlighted). From the lesson's output.",
        },
        { type: "code", lang: "python", code: "prices = [12.5, 3.0, 45.0, 8.25, 60.0]\nexpensive = []\ndiscounted = []\nfor price in prices:\n    if price >= 10:\n        expensive.append(price)\n    discounted.append(round(price * 0.9, 2))\nprint(expensive)\nprint(discounted)\nprint(prices)", caption: "Example 4", annotations: [
          { line: 5, note: "Filter: only some items." },
          { line: 7, note: "Transform: every item, changed." },
          { line: 10, note: "Source untouched." },
        ] },
        { type: "code", lang: "text", code: "[12.5, 45.0, 60.0]\n[11.25, 2.7, 40.5, 7.42, 54.0]\n[12.5, 3.0, 45.0, 8.25, 60.0]", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: search with a flag, matching records",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 5: Search, and break at one level", "Example 6: Matching records between two lists"],
      blocks: [
        { type: "code", lang: "python", code: "grid = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]\ntarget = 5\nfound_at = None\nfor r in range(len(grid)):\n    for c in range(len(grid[r])):\n        if grid[r][c] == target:\n            found_at = (r, c)\n            break\n    if found_at is not None:\n        break\nprint(found_at)", caption: "Example 5", annotations: [
          { line: 8, note: "Stops the inner loop only." },
          { line: 9, note: "The flag stops the outer one." },
        ] },
        { type: "code", lang: "text", code: "(1, 1)", caption: "Output shown in the lesson. Without the second `break` the outer loop would scan the remaining rows (wasted work, and could overwrite `found_at`)." },
        { type: "code", lang: "python", code: "customers = [\n    {\"id\": 1, \"city\": \"Leeds\"},\n    {\"id\": 2, \"city\": \"York\"},\n    {\"id\": 3, \"city\": \"Hull\"},\n]\norders = [\n    {\"order\": 101, \"customer\": 2, \"total\": 30.0},\n    {\"order\": 102, \"customer\": 9, \"total\": 12.5},\n    {\"order\": 103, \"customer\": 1, \"total\": 55.0},\n]\nreport = []\nfor order in orders:\n    city = \"unknown\"\n    for customer in customers:\n        if customer[\"id\"] == order[\"customer\"]:\n            city = customer[\"city\"]\n            break\n    report.append({\"order\": order[\"order\"], \"city\": city})\nprint(report)", caption: "Example 6", annotations: [
          { line: 13, note: "Default **before** the inner loop: the key to the pattern." },
          { line: 17, note: "First match found: stop searching customers." },
        ] },
        { type: "code", lang: "text", code: "[{'order': 101, 'city': 'York'}, {'order': 102, 'city': 'unknown'}, {'order': 103, 'city': 'Leeds'}]", caption: "Output shown in the lesson." },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["order", "customer"], rows: [[101, 2], [102, 9], [103, 1]] },
            { type: "table", columns: ["id", "city"], rows: [[1, "Leeds"], [2, "York"], [3, "Hull"]] },
          ],
          op: "for each order, search customers for id == customer",
          opLang: "text",
          output: { type: "table", columns: ["order", "city"], rows: [[101, "York"], [102, "unknown"], [103, "Leeds"]], highlightRows: [1] },
          caption: "The plain-Python idea behind a SQL join; order 102 has no match and keeps the default. Values from the lesson's output.",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "12",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Nested loops and patterns at work", columns: [{ title: "Pattern" }, { title: "Job" }], rows: [
          { label: "Joining two sources by hand", cells: ["matching loop (Example 6)", "shows what a SQL join does"] },
          { label: "Report tables", cells: ["rows × cells", "totals per row and per column, as in a spreadsheet"] },
          { label: "Clean datasets", cells: ["filter + transform", "select valid rows, convert values before analysis"] },
          { label: "First match", cells: ["search + `break`", "saves time on large files"] },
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
          type: "example",
          example: {
            title: "Mistake: the row-ending print() inside the inner loop",
            lang: "python",
            code: "for row in range(1, 3):\n    for col in range(1, 4):\n        print(row * col, end=\" \")\n        print()",
            run: "cpython",
            output: { kind: "text", text: "1 \n2 \n3 \n2 \n4 \n6 " },
            walkthrough: [{ lines: [4, 4], md: "Indented twice, so it ends the line after **every cell**. Align it with the inner `for` (Example 1)." }],
          },
        },
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "prose", md: "`total = 0` before the outer loop · `best = 0` · `for x in a: for x in b:` · inner `break` to stop everything · no default before a search" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "prose", md: "`total = 0` inside the outer loop · `best = None` or the first item · different names · a flag (Example 5) · reset the default before each inner loop" }] },
        },
        { type: "glossary", items: [
          { term: "Nesting", md: "`for ...:` then an indented `for ...:`; passes multiply" },
          { term: "Patterns", md: "accumulate, count, filter, transform, max, search" },
          { term: "Results", md: "new result before the loop; source untouched" },
          { term: "break", md: "inner `break` stops the inner loop only" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 14 preview",
      kicker: "14",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Data", md: "`rows = [[3, -1, 4], [-5, 9, 2], [6, 0, -7]]`." },
          { title: "Build", md: "`positives` (reading order), `row_sums`, and the largest value (start with `None`)." },
          { title: "Check", md: "`[3, 4, 9, 2, 6]`, `[6, 6, -1]`, `9`." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 14 (functions)", md: "Take one pattern, e.g. the filter in Example 4, and list which values change from one use to another: those become a function's **parameters**." },
      ],
    },
  ],
  takeaways: [
    "The inner loop runs completely for every outer pass: passes multiply (3 × 4 = 12).",
    "Indentation decides which loop a statement belongs to.",
    "Patterns: accumulate, count, filter, transform, maximum/minimum (start with `None`), search.",
    "Create results before the loop; never change the list you are looping over.",
    "`break` leaves only the nearest loop; use a flag to leave both.",
    "When an inner loop only searches, a set or dictionary lookup keeps the cost low.",
  ],
});
