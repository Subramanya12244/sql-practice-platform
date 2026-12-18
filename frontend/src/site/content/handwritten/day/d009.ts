import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d009.md (Daily day 9). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d009",
  sourceHash: "eb78bb99c9ae",
  title: "Day 9: Tuples, unpacking and sets",
  summary: "A tuple is a fixed, immutable record you can unpack into names; a set holds each value once with fast membership tests and union, intersection and difference; together with lists they give three containers to choose between.",
  author: "F2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H5r", notes: ["Content: side-by-side read; 5 example code blocks and the syntax block verbatim; all 13 annotation/walkthrough line refs correct; revision task ([8, 16], [4, 15, 23, 42], 8, 1 [2, 3, 4]) and tuple/unpacking errors run in CPython and match.", "Nits (not failing): `changing-a-set` table marks `s.remove(x)` verdict \"bad\", but the lesson only says it raises KeyError when absent; the `s.update(other)` row has a \"(same)\" cell.", "Visual: preview build (VITE_DF_DUAL_PREVIEW=1) scanned at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no overflow, switcher present, no clipped or overlapping SVG text, axe contrast clean; every diagram screenshotted (docs/dual-format/qa/screens/H5r); PDF renders, every heading present, no out-of-page text or overlaps."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Create tuples, read their items, and explain why a tuple cannot be changed.",
          "Unpack a tuple (or a list) into several names: swap two values, collect the rest with `*`.",
          "Create sets and use them to remove duplicates from a list.",
          "Combine sets with union, intersection and difference.",
          "Choose between a **list**, a **tuple** and a **set** for a given piece of data.",
        ] },
      ],
    },
    {
      id: "tuples",
      heading: "Tuples: a fixed group of values",
      kicker: "2",
      covers: ["Understand", "Tuples: a fixed group of values"],
      blocks: [
        { type: "callout", tone: "definition", title: "Tuple (`tuple`)", md: "An **ordered** collection like a list, but **immutable**: items cannot be replaced, added or removed. Written with commas, usually in round brackets: `point = (3, 7)`." },
        { type: "array", name: "point", values: [3, 7], caption: "Indexing and slicing work as for lists: `point[0]` is `3`, `point[::-1]` is `(7, 3)`." },
        {
          type: "compare",
          left: { title: "Not a tuple", tone: "warning", blocks: [{ type: "prose", md: "`(5)` is just the **number** 5 in brackets." }] },
          right: { title: "One-item tuple", tone: "result", blocks: [{ type: "prose", md: "`(5,)`: the trailing comma makes it a tuple. Empty tuple: `()`." }] },
        },
        { type: "bullets", style: "arrow", items: [
          "**Why fixed?** It signals one record with a fixed shape: a point `(x, y)`, a date `(2025, 3, 14)`, a row `(\"Ada\", 36, \"London\")`.",
          "Safe to share, and allowed where lists are not, e.g. as dictionary keys (Day 10).",
          "Changing one: `TypeError: 'tuple' object does not support item assignment`.",
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Immutability is not deep: the tuple fixes its references, not the objects",
            desc: "A tuple record holds two references: one to the string Ada and one to a list of scores. The tuple cannot be made to point at different items, but the list it points at can still change, for example by append.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "t", label: "record (tuple)", sub: "slot 0 · slot 1 fixed", tone: "definition" },
              { id: "s", label: "\"Ada\"", sub: "str: immutable" },
              { id: "l", label: "[90, 85, 70]", sub: "list: still mutable", tone: "warning" },
              { id: "bad", label: "record[0] = \"Bo\"", sub: "TypeError", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "t", to: "s", label: "slot 0" },
              { from: "t", to: "l", label: "slot 1" },
              { from: "bad", to: "t", label: "refused", style: "dashed" },
            ],
            caption: "Misconception from the lesson: immutability does **not** go \"all the way down\". Values are from the example below.",
          },
        },
        {
          type: "example",
          example: {
            title: "A tuple holding a list: the list can still change",
            lang: "python",
            code: "record = (\"Ada\", [90, 85])\nrecord[1].append(70)\nprint(record)\ntry:\n    record[0] = \"Bo\"\nexcept TypeError as e:\n    print(\"TypeError:\", e)",
            run: "cpython",
            output: { kind: "text", text: "('Ada', [90, 85, 70])\nTypeError: 'tuple' object does not support item assignment" },
            walkthrough: [
              { lines: [2, 3], md: "The list inside changes; the tuple still points at the same list." },
              { lines: [4, 7], md: "Replacing a slot of the tuple itself is refused." },
            ],
          },
        },
      ],
    },
    {
      id: "unpacking",
      heading: "Unpacking",
      kicker: "3",
      covers: ["Unpacking"],
      blocks: [
        { type: "callout", tone: "definition", title: "Unpacking", md: "Assigning the items of a tuple (or any sequence) to **several names in one statement**." },
        { type: "code", lang: "text", code: "name, age, city = (\"Ada\", 36, \"London\")", caption: "Syntax from the lesson: one name per item." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Unpacking: each position goes to one name, left to right",
            desc: "The tuple (\"Ada\", 36, \"London\") has three items. name receives position 0, age position 1, city position 2. With first, *rest a starred name collects the remaining items into a list.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "tup", label: "(\"Ada\", 36, \"London\")", sub: "3 items", shape: "pill" },
              { id: "n", label: "name", sub: "\"Ada\"", tone: "definition" },
              { id: "a", label: "age", sub: "36", tone: "definition" },
              { id: "c", label: "city", sub: "\"London\"", tone: "definition" },
            ],
            edges: [
              { from: "tup", to: "n", label: "[0]" },
              { from: "tup", to: "a", label: "[1]" },
              { from: "tup", to: "c", label: "[2]" },
            ],
          },
        },
        { type: "comparison", title: "Counts must match, unless one name has a star", columns: [{ title: "Result" }], rows: [
          { label: "`a, b = (1, 2)`", cells: ["`a = 1`, `b = 2`"], verdict: "good" },
          { label: "`a, b = (1, 2, 3)`", cells: ["`ValueError: too many values to unpack`"], verdict: "bad" },
          { label: "`a, b, c = (1, 2)`", cells: ["`ValueError: not enough values to unpack`"], verdict: "bad" },
          { label: "`first, *rest = [10, 20, 30, 40]`", cells: ["`first = 10`, `rest = [20, 30, 40]` (always a list)"], verdict: "good" },
        ] },
        { type: "margin", md: "A function that \"returns two values\" really returns **one tuple** (Day 14)." },
      ],
    },
    {
      id: "sets",
      heading: "Sets: unique values",
      kicker: "4",
      covers: ["Sets: unique values"],
      blocks: [
        { type: "callout", tone: "definition", title: "Set (`set`)", md: "An **unordered** collection of **unique** values in curly brackets: `{3, 1, 2}`. Adding a value already present changes nothing." },
        {
          type: "transform",
          inputs: [{ type: "array", name: "list", values: [3, 1, 3, 2, 1] }],
          op: "set([3, 1, 3, 2, 1])",
          opLang: "python",
          output: { type: "table", columns: ["set: each value once"], rows: [["{1, 2, 3}"]] },
          caption: "Duplicates collapse. A set has **no positions**: `s[0]` is a `TypeError`, and the printed order is not something to rely on.",
        },
        { type: "bullets", style: "dot", items: [
          "**Fast membership:** `x in s` stays fast even for very large sets; a list is searched item by item.",
          "**Empty set:** `set()`. `{}` is an empty **dictionary**.",
          "**Items must be immutable:** numbers, strings, tuples yes; lists no.",
        ] },
      ],
    },
    {
      id: "changing-a-set",
      heading: "Changing a set",
      kicker: "5",
      covers: ["Changing a set"],
      blocks: [
        { type: "comparison", title: "Set methods", columns: [{ title: "Value present" }, { title: "Value absent" }], rows: [
          { label: "`s.add(x)`", cells: ["nothing changes", "inserts `x`"] },
          { label: "`s.discard(x)`", cells: ["removes `x`", "does nothing", ], verdict: "good" },
          { label: "`s.remove(x)`", cells: ["removes `x`", "raises `KeyError`"], verdict: "bad" },
          { label: "`s.update(other)`", cells: ["adds every value of another collection", "(same)"] },
        ], note: "`len()` and `in` work as with lists." },
      ],
    },
    {
      id: "set-operations",
      heading: "Set operations",
      kicker: "6",
      layout: "wide",
      covers: ["Set operations"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Two guest lists: monday and tuesday (Example 4)",
            desc: "monday = Ann, Bo, Cy, Di. tuesday = Bo, Di, Ed. Only monday: Ann and Cy (monday - tuesday). Both: Bo and Di (monday & tuesday). Only tuesday: Ed (tuesday - monday). Union is all five; symmetric difference is Ann, Cy, Ed.",
            provenance: "conceptual",
            groups: [
              { id: "mon", label: "monday", tone: "definition" },
              { id: "both", label: "both: monday & tuesday", tone: "result" },
              { id: "tue", label: "tuesday", tone: "advanced" },
            ],
            nodes: [
              { id: "ann", label: "Ann", group: "mon" },
              { id: "cy", label: "Cy", group: "mon" },
              { id: "bo", label: "Bo", group: "both", tone: "result" },
              { id: "di", label: "Di", group: "both", tone: "result" },
              { id: "ed", label: "Ed", group: "tue" },
            ],
            edges: [],
            caption: "Venn picture as three zones. Left zone = `monday - tuesday`, middle = `&`, right = `tuesday - monday`; left + right = `^`; all zones = `|`.",
          },
        },
        { type: "table", columns: ["Operation", "Operator", "Method", "Meaning", "Example 4 result"], rows: [
          ["Union", "`a | b`", "`a.union(b)`", "everything in either set", "`['Ann', 'Bo', 'Cy', 'Di', 'Ed']`"],
          ["Intersection", "`a & b`", "`a.intersection(b)`", "only what is in both", "`['Bo', 'Di']`"],
          ["Difference", "`a - b`", "`a.difference(b)`", "in `a` but not in `b`", "`['Ann', 'Cy']`"],
          ["Symmetric difference", "`a ^ b`", "", "in exactly one of them", "`['Ann', 'Cy', 'Ed']`"],
        ], caption: "Results are the sorted outputs printed in the lesson's Example 4." },
      ],
    },
    {
      id: "dedup-and-choosing",
      heading: "Deduplication, and choosing a container",
      kicker: "7",
      covers: ["Deduplication, and its catch", "Choosing a type"],
      blocks: [
        {
          type: "compare",
          left: { title: "`list(set(items))`", tone: "warning", blocks: [{ type: "prose", md: "Removes duplicates, but the set **forgets the original order**." }] },
          right: { title: "`sorted(set(items))`", tone: "result", blocks: [{ type: "prose", md: "Removes duplicates and gives a **stable** (sorted) order." }] },
          verdict: "Keeping the *first-seen* order needs a different technique, which comes later in the course.",
        },
        {
          type: "example",
          example: {
            title: "Answer to Day 8's preparation question",
            lang: "python",
            code: "items = [3, 1, 3, 2, 1]\nprint(sorted(set(items)))\nprint(len(items), len(set(items)))",
            run: "cpython",
            output: { kind: "text", text: "[1, 2, 3]\n5 3" },
            walkthrough: [{ lines: [2, 3], md: "Five items, three distinct values." }],
          },
        },
        { type: "comparison", title: "Which container?", columns: [{ title: "Ordered" }, { title: "Changeable" }, { title: "Duplicates" }, { title: "Use for" }], rows: [
          { label: "**list** `[ ]`", cells: ["yes", "yes", "allowed", "an ordered sequence you will change"] },
          { label: "**tuple** `( )`", cells: ["yes", "no", "allowed", "a small fixed record"] },
          { label: "**set** `{ }`", cells: ["no", "yes (add/discard)", "never", "uniqueness, fast \"is it in there?\" checks"] },
        ] },
      ],
    },
    {
      id: "worked-trace",
      heading: "A worked trace: the swap and hashing",
      kicker: "8",
      covers: ["A worked trace of unpacking and sets"],
      blocks: [
        {
          type: "trace",
          code: "a = 1\nb = 2\na, b = b, a",
          steps: [
            { line: 1, vars: { a: "1" } },
            { line: 2, vars: { a: "1", b: "2" } },
            { line: 3, vars: { "right side": "(2, 1)", a: "1", b: "2" }, note: "Python first builds the tuple `(2, 1)` from the **old** values." },
            { line: 3, vars: { a: "2", b: "1" }, note: "Only then are the names assigned. One-at-a-time assignment would lose the old `a`." },
          ],
          caption: "The lesson's trace of `a, b = b, a`.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How a set answers x in s: hashing, like a book index",
            desc: "Each value is turned into a number, its hash, that says where to look. Python jumps straight to that place instead of reading every item, which is why membership is fast. A value that could change would be filed in the wrong place, so set items must be immutable.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "x", label: "x", sub: "value to look up", shape: "pill" },
              { id: "h", label: "hash(x)", sub: "a number", tone: "definition" },
              { id: "slot", label: "one place to look", sub: "no scan of every item", tone: "result" },
              { id: "why", label: "items must be immutable", sub: "a changed value would sit in the wrong place", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "x", to: "h", label: "turn into number" },
              { from: "h", to: "slot", label: "go straight there" },
              { from: "slot", to: "why", style: "dotted" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Set surprises from the trace section",
            lang: "python",
            code: "print(sorted(set(\"hello\")))\nprint({\"hello\"})\nprint({1, 2} == {2, 1})\nprint(type({}), type(set()))\ntry:\n    {[1, 2]}\nexcept TypeError as e:\n    print(\"TypeError:\", e)",
            run: "cpython",
            output: { kind: "text", text: "['e', 'h', 'l', 'o']\n{'hello'}\nTrue\n<class 'dict'> <class 'set'>\nTypeError: cannot use 'list' as a set element (unhashable type: 'list')" },
            walkthrough: [
              { lines: [1, 1], md: "`set(\"hello\")` is the set of **characters**; one `l` survives." },
              { lines: [2, 2], md: "Braces around the string: a set holding one string." },
              { lines: [3, 3], md: "Equal sets: same items, order irrelevant." },
              { lines: [4, 4], md: "`{}` is a dict; the empty set is `set()`." },
              { lines: [5, 8], md: "A list cannot be a set item. Python 3.14 words the error this way; the lesson quotes the shorter older form `unhashable type: 'list'`." },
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
        { type: "code", lang: "text", code: "t = (1, 2, 3)        t = 1, 2, 3        single = (5,)\na, b, c = t          first, *rest = t\ns = {1, 2, 3}        empty = set()      s = set(items)\ns.add(x)   s.discard(x)   s.remove(x)   s.update(items)\na | b      a & b      a - b      a ^ b\nx in s     len(s)     sorted(s)" },
        { type: "table", columns: ["Tool", "What it returns"], rows: [
          ["`tuple(items)`", "a tuple with the same items"],
          ["`t.count(x)`, `t.index(x)`", "how many times `x` occurs, or its first position"],
          ["`set(items)`", "a set of the unique items"],
          ["`a.union(b)`, `a.intersection(b)`, `a.difference(b)` (or the operators)", "a new set"],
          ["`s.add(x)`, `s.discard(x)`, `s.update(o)`", "`None` (the set is changed)"],
          ["`a.issubset(b)`", "`True` if every item of `a` is in `b`"],
          ["`sorted(s)`", "a new sorted list of the items"],
        ] },
        { type: "bullets", style: "arrow", items: [
          "Tuple items are read with indexes and slices; they cannot be assigned.",
          "Unpacking needs the same number of names as items, unless one name has a star.",
          "`set()` makes an empty set; `{}` is an empty dictionary.",
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: tuples and unpacking",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Tuples and immutability", "Example 2: Unpacking"],
      blocks: [
        { type: "code", lang: "python", code: "point = (3, 7)\nprint(point[0], point[-1], len(point))\nprint(point[::-1])\nsingle = (5,)\nprint(type(single), type((5)))\nlonger = point + (9,)\nprint(longer, point)", caption: "Example 1", annotations: [
          { line: 5, note: "`(5)` is an `int`; the comma makes the tuple." },
          { line: 6, note: "A **new** tuple; `point` unchanged." },
        ] },
        { type: "code", lang: "text", code: "3 7 2\n(7, 3)\n<class 'tuple'> <class 'int'>\n(3, 7, 9) (3, 7)", caption: "Output shown in the lesson. `point[0] = 9` would raise `TypeError: 'tuple' object does not support item assignment`." },
        { type: "code", lang: "python", code: "record = (\"Ada\", 36, \"London\")\nname, age, city = record\nprint(name, age, city)\na, b = 1, 2\na, b = b, a\nprint(a, b)\nfirst, *rest = [10, 20, 30, 40]\nprint(first, rest)\n*start, last = \"abcd\"\nprint(start, last)", caption: "Example 2", annotations: [
          { line: 5, note: "`b, a` is built as a tuple before any name changes." },
          { line: 7, note: "Star collects the rest into a list." },
          { line: 9, note: "Star can come first; a string unpacks into characters." },
        ] },
        { type: "code", lang: "text", code: "Ada 36 London\n2 1\n10 [20, 30, 40]\n['a', 'b', 'c'] d", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: deduplicate and combine",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Sets remove duplicates", "Example 4: Set operations"],
      blocks: [
        { type: "code", lang: "python", code: "emails = [\"a@x.com\", \"b@x.com\", \"a@x.com\", \"c@x.com\", \"b@x.com\"]\nunique = set(emails)\nprint(len(emails), len(unique))\nprint(sorted(unique))\nprint(\"b@x.com\" in unique, \"z@x.com\" in unique)\nunique.add(\"d@x.com\")\nunique.add(\"a@x.com\")\nunique.discard(\"c@x.com\")\nprint(sorted(unique))", caption: "Example 3", annotations: [
          { line: 4, note: "Sort before printing: set order is not reliable." },
          { line: 7, note: "Already present: nothing changes." },
          { line: 8, note: "`discard` is safe even if absent." },
        ] },
        { type: "code", lang: "text", code: "5 3\n['a@x.com', 'b@x.com', 'c@x.com']\nTrue False\n['a@x.com', 'b@x.com', 'd@x.com']", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: "monday = {\"Ann\", \"Bo\", \"Cy\", \"Di\"}\ntuesday = {\"Bo\", \"Di\", \"Ed\"}\nprint(sorted(monday | tuesday))\nprint(sorted(monday & tuesday))\nprint(sorted(monday - tuesday))\nprint(sorted(tuesday - monday))\nprint(sorted(monday ^ tuesday))\nprint({\"Bo\"}.issubset(monday))", caption: "Example 4 (drawn as the Venn zones in section 6)", annotations: [
          { line: 5, note: "Difference is not symmetric: compare line 6." },
        ] },
        { type: "code", lang: "text", code: "['Ann', 'Bo', 'Cy', 'Di', 'Ed']\n['Bo', 'Di']\n['Ann', 'Cy']\n['Ed']\n['Ann', 'Cy', 'Ed']\nTrue", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: comparing two customer lists",
      kicker: "12",
      covers: ["Example 5: Comparing two customer lists"],
      blocks: [
        { type: "prose", md: "Which customers bought in **both** months, which are **new**, which were **lost**?" },
        { type: "code", lang: "python", code: "january = [\"C01\", \"C02\", \"C03\", \"C02\", \"C04\"]\nfebruary = [\"C02\", \"C04\", \"C05\", \"C06\", \"C05\"]\njan, feb = set(january), set(february)\nprint(\"Both:\", sorted(jan & feb))\nprint(\"New:\", sorted(feb - jan))\nprint(\"Lost:\", sorted(jan - feb))\nprint(\"Active in total:\", len(jan | feb))", annotations: [
          { line: 3, note: "Unpacking + deduplication in one line." },
          { line: 5, note: "In February, not January: new." },
          { line: 6, note: "In January, not February: lost." },
        ] },
        { type: "code", lang: "text", code: "Both: ['C02', 'C04']\nNew: ['C05', 'C06']\nLost: ['C01', 'C03']\nActive in total: 6", caption: "Output shown in the lesson." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Customer reconciliation with set operations",
            desc: "January's list becomes the set jan (C01, C02, C03, C04) and February's the set feb (C02, C04, C05, C06). jan & feb gives the retained customers, feb - jan the new ones, jan - feb the lost ones, and len(jan | feb) the 6 active in total.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "jan", label: "jan", sub: "{C01, C02, C03, C04}", tone: "definition" },
              { id: "feb", label: "feb", sub: "{C02, C04, C05, C06}", tone: "advanced" },
              { id: "both", label: "jan & feb", sub: "Both: C02, C04", tone: "result" },
              { id: "new", label: "feb - jan", sub: "New: C05, C06", tone: "result" },
              { id: "lost", label: "jan - feb", sub: "Lost: C01, C03", tone: "warning" },
            ],
            edges: [
              { from: "jan", to: "both" }, { from: "feb", to: "both" },
              { from: "feb", to: "new" }, { from: "jan", to: "new", style: "dashed", label: "minus" },
              { from: "jan", to: "lost" }, { from: "feb", to: "lost", style: "dashed", label: "minus" },
            ],
            caption: "Values from the lesson's printed output.",
          },
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Tuples and sets at work", columns: [{ title: "Tool" }, { title: "Job" }], rows: [
          { label: "Distinct values", cells: ["`len(set(column))`", "how many different customers, products or countries"] },
          { label: "Comparing two sources", cells: ["`&` and `-`", "ids in both systems, or missing from one (reconciliation)"] },
          { label: "Fast validity checks", cells: ["`if code in valid_codes:`", "check each record against a set of allowed values"] },
          { label: "Fixed records", cells: ["tuple + unpacking", "rows like `(order_id, amount)` not edited by accident, turned into named values"] },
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
          left: { title: "Wrong", tone: "warning", blocks: [
            { type: "prose", md: "`(5)` · `{}` for an empty set · `s[0]` · `{[1, 2]}` · `a, b = (1, 2, 3)`" },
          ] },
          right: { title: "Right", tone: "result", blocks: [
            { type: "prose", md: "`(5,)` · `set()` · `sorted(s)[0]` · `{(1, 2)}` · match the count or use `*`" },
          ] },
        },
        { type: "bullets", style: "cross", items: [
          "`s[0]` → `TypeError: 'set' object is not subscriptable`. Convert with `sorted(s)` first.",
          "Relying on set order: it may differ from what you expect or from another run. Sort before printing.",
          "`{[1, 2]}` → `TypeError: unhashable type: 'list'` (lesson's wording). Use a tuple `(1, 2)`.",
          "`a, b = (1, 2, 3)` → `ValueError: too many values to unpack`.",
        ] },
        { type: "glossary", items: [
          { term: "Tuple", md: "`(a, b)`, fixed, `(x,)` for one item" },
          { term: "Unpack", md: "`a, b = t`; swap `a, b = b, a`; `first, *rest = items`" },
          { term: "Set", md: "unique, unordered, `set()` for empty, fast `in`" },
          { term: "Operators", md: "`|` union, `&` both, `-` only left, `^` only one" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 10 preview",
      kicker: "15",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Two lists", md: "`a = [4, 8, 15, 16, 23, 42, 8]`, `b = [8, 16, 32, 64, 16]`." },
          { title: "Set results", md: "Print sorted values in both, sorted values only in `a`, and the number of distinct values across both." },
          { title: "Unpack", md: "Unpack `(1, 2, 3, 4)` into `first` and `rest`; print both." },
          { title: "Check", md: "`[8, 16]`, `[4, 15, 23, 42]`, `8`; then `1` and `[2, 3, 4]`." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 10 (dictionaries)", md: "Take the row `(\"Ada\", 36, \"London\")` and write down what each position means. A dictionary lets you ask for the age **by name** instead of remembering it is position 1." },
      ],
    },
  ],
  takeaways: [
    "A tuple is an immutable ordered group; a list is mutable. One item: `(x,)`.",
    "Unpacking assigns several names at once; a starred name collects the rest into a list.",
    "`a, b = b, a` works because the right side becomes a tuple first.",
    "A set stores each value once, has no order and tests membership fast (hashing).",
    "`|`, `&`, `-`, `^`: union, intersection, difference, symmetric difference.",
    "`sorted(set(items))` removes duplicates and gives a stable order; `set()` is the empty set.",
  ],
});
