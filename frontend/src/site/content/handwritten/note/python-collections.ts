import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/python/python-collections.md (/notes/python-collections). Converter D1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:python-collections",
  sourceHash: "7e7b7bab51d6",
  title: "Lists, tuples, sets and dicts: pick the right container",
  summary: "The four built-in containers, why sets and dicts give O(1) lookups (hash tables), and how Counter, defaultdict and a dict lookup replace GROUP BY and joins in small in-memory transforms.",
  author: "D1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H1r", notes: ["Content FAIL 1 (section 'inside', flow diagram 'Set / dict lookup: the key's hash picks the slot'): the start node is `\"ALFKI\" in totals` and the end node is `value 180.0`. A membership test returns `True`, not the value; `totals[\"ALFKI\"]` returns 180.0. Fix: label the key node `totals[\"ALFKI\"]` (lookup), or keep `\"ALFKI\" in totals` and end at `True`.", "Content FAIL 2 (section 'counter-defaultdict', trace caption): 'a GROUP BY customer SUM(amount) in five lines' is wrong; the traced loop is 3 lines (4 with print in the source). Fix the wording, e.g. 'in three lines'.", "Otherwise checked and OK: all headings + 4 interview ### taught; definitions, O(1)/O(n), hash table/dynamic array, mistakes and performance match the source; syntax block verbatim; examples 1,3 verbatim; all 4 cpython examples run and match; table and trace values correct; Mermaid hash-join redrawn with same nodes plus the documented seen set; takeaways = Quick revision verbatim (5/5).", "Visual: passed. Mobile clipped label 'items (list = dynamic array)' (array block, section 'inside') is the known engine defect; the label is author-written and a bit long (28 chars), shortening it to 'items' with the explanation in the caption would avoid it, but it is not a content-caused failure. PDF 10 pages, no issues.", "X1: fixed lookup diagram start node to totals[\"ALFKI\"], caption line count to three, and shortened array label to \"items (a list)\" on 2026-12-16; awaiting QA re-check", "H1r: re-checked X1 fixes, all resolved"] },
  sections: [
    {
      id: "four-containers",
      heading: "Four containers, one job each",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Rule of thumb", md: "Records are **dicts**, batches are **lists**, keys are **tuples**, seen-IDs are **sets**. Picking the right container is most of writing fast pipeline code." },
        {
          type: "comparison",
          title: "list · tuple · set · dict",
          columns: [{ title: "Ordered?" }, { title: "Mutable?" }, { title: "Rule" }, { title: "Literal" }],
          rows: [
            { label: "`list`", cells: ["yes", "yes", "ordered, mutable sequence", "`[1, 2, 3]`"] },
            { label: "`tuple`", cells: ["yes", "**no**", "hashable if its items are", "`(\"ALFKI\", 1997)`"] },
            { label: "`set`", cells: ["no", "yes", "unique hashable items", "`{1, 2, 3}`"] },
            { label: "`dict`", cells: ["insertion order (3.7+)", "yes", "key → value; keys hashable", "`{\"id\": 1}`"] },
          ],
        },
      ],
    },
    {
      id: "inside",
      heading: "Why it matters: what is inside",
      kicker: "2",
      covers: ["Why it matters", "How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Set / dict lookup: the key's hash picks the slot",
            desc: "To find the key ALFKI, Python computes hash of the key, maps it to one slot of the hash table and checks that slot directly, without scanning other entries. A list instead compares items one by one from the start.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "key", label: "totals[\"ALFKI\"]", sub: "key (must be hashable)" },
              { id: "hash", label: "hash(key)", sub: "an integer", tone: "definition" },
              { id: "slot", label: "slot in the table", sub: "jump straight there", tone: "result" },
              { id: "val", label: "value 180.0", tone: "result" },
            ],
            edges: [
              { from: "key", to: "hash" },
              { from: "hash", to: "slot", label: "picks" },
              { from: "slot", to: "val", label: "average O(1)" },
            ],
          },
        },
        { type: "array", name: "items (a list)", values: [1, 2, 3, 4], dtype: "slots 0..3", caption: "A list is a **dynamic array** (a resizable block of slots): index and append are fast; insert at the front and `in` search are slow (shift / scan every slot)." },
        {
          type: "comparison",
          title: "Why the choice matters",
          columns: [{ title: "list" }, { title: "set / dict", tone: "result" }],
          rows: [
            { label: "Membership `x in c`", cells: ["O(n): linear scan", "O(1): hash table"], verdict: "good" },
            { label: "Keys", cells: ["any value", "**immutable (hashable)** only, because the hash must not change"] },
          ],
          note: "Dict lookups replace SQL **joins** in small in-memory transforms; `Counter` and `defaultdict` replace **`GROUP BY`** for quick aggregates.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax at a glance",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "items = [1, 2, 3]; items.append(4); items[0]; items[-1]; items[1:3]\npair = (\"ALFKI\", 1997)\nids = {1, 2, 3}; ids.add(4); a | b; a & b; a - b\nrow = {\"id\": 1}; row[\"id\"]; row.get(\"x\", default); row.items()",
          annotations: [
            { line: 1, note: "Append, first item, last item, slice (end excluded)." },
            { line: 2, note: "Tuple: a fixed pair, usable as a key." },
            { line: 3, note: "Union, intersection, difference." },
            { line: 4, note: "`.get` returns a default instead of raising `KeyError`." },
          ],
        },
        {
          type: "example",
          example: {
            title: "Set operators and order-preserving dedup",
            lang: "python",
            code: "a = {1, 2, 3}\nb = {3, 4}\nprint(\"a | b =\", a | b)\nprint(\"a & b =\", a & b)\nprint(\"a - b =\", a - b)\nprint(list(dict.fromkeys([3, 1, 3, 2])))",
            run: "cpython",
            output: { kind: "text", text: "a | b = {1, 2, 3, 4}\na & b = {3}\na - b = {1, 2}\n[3, 1, 2]" },
            walkthrough: [
              { lines: [3, 5], md: "`|` everything in either, `&` in both, `-` in `a` but not `b`." },
              { lines: [6, 6], md: "`dict.fromkeys` keeps the first occurrence of each key, in order." },
            ],
          },
        },
      ],
    },
    {
      id: "counter-defaultdict",
      heading: "Example: Counter, defaultdict, set difference",
      kicker: "4",
      covers: ["Examples"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Count, total and find new customers",
            lang: "python",
            code: "from collections import Counter, defaultdict\n\norders = [(\"ALFKI\", 120.0), (\"ANATR\", 40.0), (\"ALFKI\", 60.0), (\"BONAP\", 15.5)]\n\nprint(Counter(c for c, _ in orders).most_common(1))\ntotals = defaultdict(float)\nfor customer, amount in orders:\n    totals[customer] += amount\nprint(dict(totals))\n\nseen_ids = {\"ALFKI\", \"ANATR\"}\nprint({\"BONAP\", \"ALFKI\"} - seen_ids)   # new customers",
            run: "cpython",
            output: { kind: "text", text: "[('ALFKI', 2)]\n{'ALFKI': 180.0, 'ANATR': 40.0, 'BONAP': 15.5}\n{'BONAP'}" },
            walkthrough: [
              { lines: [5, 5], md: "`Counter` counts customers; `most_common(1)` = the top one." },
              { lines: [6, 9], md: "`defaultdict(float)` starts each new key at `0.0`, so `+=` never raises `KeyError`." },
              { lines: [11, 12], md: "Set difference = customers not seen before." },
            ],
          },
        },
        {
          type: "trace",
          code: "totals = defaultdict(float)\nfor customer, amount in orders:\n    totals[customer] += amount",
          steps: [
            { line: 1, vars: { totals: "{}" } },
            { line: 3, vars: { customer: "'ALFKI'", amount: "120.0", totals: "{'ALFKI': 120.0}" }, note: "Missing key: starts at `float()` = 0.0." },
            { line: 3, vars: { customer: "'ANATR'", amount: "40.0", totals: "{'ALFKI': 120.0, 'ANATR': 40.0}" } },
            { line: 3, vars: { customer: "'ALFKI'", amount: "60.0", totals: "{'ALFKI': 180.0, 'ANATR': 40.0}" }, note: "Existing key: accumulates." },
            { line: 3, vars: { customer: "'BONAP'", amount: "15.5", totals: "{'ALFKI': 180.0, 'ANATR': 40.0, 'BONAP': 15.5}" } },
          ],
          caption: "The grouping loop, step by step: a `GROUP BY customer SUM(amount)` in three lines.",
        },
      ],
    },
    {
      id: "hash-join",
      heading: "Architecture: a dict as an in-memory hash join",
      kicker: "5",
      layout: "wide",
      covers: ["Architecture", "Practical example"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Build a dict from the lookup table, probe it per order",
            desc: "Customer rows are turned into a dict keyed by id. Each order row looks up its customer_id in that dict; the result is an enriched record. A seen set skips duplicate order ids.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "dim", label: "Customer rows", shape: "db" },
              { id: "lookup", label: "Dict keyed by id", sub: "by_id = {c[\"id\"]: c ...}", tone: "definition" },
              { id: "facts", label: "Order rows", shape: "db" },
              { id: "seen", label: "seen set", sub: "skip duplicate order_id", tone: "warning" },
              { id: "enrich", label: "Look up each order", sub: "by_id.get(id, {})" },
              { id: "out", label: "Enriched records", tone: "result" },
            ],
            edges: [
              { from: "dim", to: "lookup", label: "build once" },
              { from: "facts", to: "seen" },
              { from: "seen", to: "enrich", label: "new ids only" },
              { from: "lookup", to: "enrich", label: "O(1) probe" },
              { from: "enrich", to: "out" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "In-memory hash join and dedup",
            lang: "python",
            code: "customers = [{\"id\": \"ALFKI\", \"country\": \"Germany\"}, {\"id\": \"BONAP\", \"country\": \"France\"}]\norders = [\n    {\"order_id\": 1, \"customer_id\": \"ALFKI\"},\n    {\"order_id\": 1, \"customer_id\": \"ALFKI\"},   # duplicate\n    {\"order_id\": 2, \"customer_id\": \"BONAP\"},\n    {\"order_id\": 3, \"customer_id\": \"ZZZZZ\"},   # orphan\n]\nby_id = {c[\"id\"]: c for c in customers}\nseen = set()\nfor o in orders:\n    if o[\"order_id\"] in seen:\n        continue\n    seen.add(o[\"order_id\"])\n    country = by_id.get(o[\"customer_id\"], {}).get(\"country\")\n    print(o[\"order_id\"], o[\"customer_id\"], country)",
            run: "cpython",
            output: { kind: "text", text: "1 ALFKI Germany\n2 BONAP France\n3 ZZZZZ None" },
            walkthrough: [
              { lines: [8, 8], md: "Build the lookup dict once (a dict comprehension)." },
              { lines: [9, 13], md: "`seen` set: skip an order id already processed." },
              { lines: [14, 14], md: "Chained `.get`: an orphan customer gives `{}` then `None`, not a `KeyError` (a left join)." },
            ],
          },
        },
        {
          type: "table",
          columns: ["order row", "in seen?", "by_id lookup", "printed"],
          rows: [["1 ALFKI", "no", "Germany", "1 ALFKI Germany"], ["1 ALFKI (dup)", "**yes: skip**", "-", "-"], ["2 BONAP", "no", "France", "2 BONAP France"], ["3 ZZZZZ (orphan)", "no", "missing → {}", "3 ZZZZZ None"]],
          caption: "Row by row decisions; the printed column matches the real output above.",
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "6",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "b = a copies the name, not the list",
            desc: "Names a and b both point at one list object, so appending through b changes what a shows. c = a.copy() points at a second list object that stays unchanged.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "a", label: "a", shape: "pill", tone: "definition" },
              { id: "b", label: "b", shape: "pill", tone: "warning" },
              { id: "l1", label: "list object", sub: "[1, 2, 3]" },
              { id: "c", label: "c", shape: "pill", tone: "result" },
              { id: "l2", label: "another list object", sub: "[1, 2]", tone: "result" },
            ],
            edges: [
              { from: "a", to: "l1" },
              { from: "b", to: "l1", label: "b = a (same object)" },
              { from: "c", to: "l2", label: "a.copy()" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Alias versus copy",
            lang: "python",
            code: "a = [1, 2]\nb = a          # second name, same list\nc = a.copy()   # new list\nb.append(3)\nprint(a, b, c)\nprint(a is b, a is c)",
            run: "cpython",
            output: { kind: "text", text: "[1, 2, 3] [1, 2, 3] [1, 2]\nTrue False" },
            walkthrough: [
              { lines: [2, 3], md: "`b` is a second name for the same list; `c` is a new list." },
              { lines: [4, 6], md: "Appending through `b` shows up in `a`; `is` confirms identity." },
            ],
          },
        },
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "python", code: "if x in big_list:   # inside a loop: O(n) each time" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "python", code: "big_set = set(big_list)   # once; then x in big_set is O(1)" }] },
          verdict: "Convert to a set before repeated membership tests.",
        },
        {
          type: "bullets", style: "cross",
          items: [
            "`d[key]` on a missing key raises **`KeyError`**: use `.get()` or `defaultdict`.",
            "**Mutable default containers** shared across function calls.",
            "Copying with `b = a` (same object): use `a.copy()` or `copy.deepcopy`.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and best practices",
      kicker: "7",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "comparison",
          title: "Cost of common operations",
          columns: [{ title: "Cost" }, { title: "Better choice" }],
          rows: [
            { label: "`x in set` / `key in dict`", cells: ["O(1)", "-"], verdict: "good" },
            { label: "`x in list`", cells: ["O(n)", "a set"], verdict: "bad" },
            { label: "`list.append(x)`", cells: ["amortised O(1)", "-"], verdict: "good" },
            { label: "`list.insert(0, x)`", cells: ["O(n)", "`collections.deque`"], verdict: "bad" },
          ],
          note: "Use **tuples for composite keys**: `(customer_id, year)`.",
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "8",
      covers: [
        "Exercises",
        "Interview questions",
        "What is the difference between a list and a tuple?",
        "How do you deduplicate while preserving order?",
        "Why is set lookup faster than list lookup?",
        "When would you use defaultdict?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Remove duplicates from `[3, 1, 3, 2]`, keep order", md: "`list(dict.fromkeys([3, 1, 3, 2]))` gives `[3, 1, 2]`." },
            { title: "Can a list be a dict key?", md: "No, lists are unhashable. Use a tuple." },
            { title: "Count words in a list of strings in one line", md: "`Counter(words)`." },
            { title: "List vs tuple?", md: "Lists are mutable; tuples are immutable and hashable, so they can be dict keys or set items." },
            { title: "Dedup while preserving order?", md: "`list(dict.fromkeys(items))`, since dicts keep insertion order." },
            { title: "Why is set lookup faster than list lookup?", md: "Sets are hash tables (average O(1)); lists need a linear scan." },
            { title: "When would you use defaultdict?", md: "For grouping or accumulating without checking whether a key exists first." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "list = ordered mutable, tuple = immutable, set = unique, dict = mapping.",
    "Hashable keys only in sets/dicts.",
    "`Counter` counts, `defaultdict` groups.",
    "Dict lookup = in-memory hash join.",
    "`dict.fromkeys` dedups keeping order.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn as the hash-join diagram in section 5 with the same nodes plus the dedup set." }],
});
