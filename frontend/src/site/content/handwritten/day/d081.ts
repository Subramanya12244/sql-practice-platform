import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d081.md (Daily day 81). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d081",
  sourceHash: "134234b57765",
  title: "Day 81: merge and join types",
  summary: "pd.merge pairs rows of two tables by key value: how decides what happens to rows without a partner (inner, left, right, outer), left_on/right_on and suffixes handle differently named keys and clashing columns, validate and row counts catch the duplicate keys that multiply rows, and indicator=True labels each row's origin for anti-joins.",
  author: "TC10",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC10", notes: ["Content: passed. sourceHash matches shasum -a 1 of the printed source; read side by side with daily/days/d081.md in full; every ##/### heading is in covers (none omitted); all source fences verbatim (scripted compare); every source python run block re-run on .venv-daily/bin/python -I (pandas 2.3.3, numpy 2.5.5) and matches the printed output, so the 're-run here: identical' captions are true; added example(s) re-run: output matches and the handwrittenNotes gate passes; every annotation and walkthrough line reference checked against the code lines. Checked: join-types conceptmap (provenance real) keys and row counts 3/4/4/5 from Example 2; relates edges imply no direction; 7 nodes, labels at most 17 chars, fine for 390 px by spec (DOM evidence see Visual line). Duplicate-key flow 3 orders, 5 rows, 100 to 170 from Example 4; anti-join flow from Example 5; added run (object vs int64 ValueError, key spelling 0 then 1, 2 x 3 = 6 rows with name_x/name_y) matches. Added advice 'right: rarely, swap the tables and use left' is correct.","Visual: passed. Evidence is text only (no screenshots): dualQaStaticTn (0 broken refs, 0 label lines over 24 chars, 0 crowded diagrams) and dualQaPdfTn (every heading and code first/last line present; 0 out-of-page, 0 overlaps, 0 blank pages); diagram specs read for edge direction, labels and tones. DOM scan (qa/tn/daily-common-10-visual-{desktop,mobile}.json, checked 13:08 and 13:09 UTC): 390 and 1280 px, light and dark: HTTP 200, 0 horizontal overflow, switcher present, 0 empty SVGs, 0 clipped labels, 0 SVG overlaps, one h1 and no heading skips, 0 contrast failures, 0 console errors; batch 'bad' list empty."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Combine two tables on a key with `pd.merge`, choosing `inner`, `left`, `right` or `outer` for the question.",
          "Join on columns with different names (`left_on`, `right_on`) and handle clashing names with `suffixes`.",
          "Prove a merge did not multiply or lose rows with `validate` and row counts.",
          "Use `indicator=True` to see which rows matched and to find unmatched rows (an anti-join).",
        ] },
      ],
    },
    {
      id: "why-combine",
      heading: "Why tables are combined",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Why tables are combined"],
      blocks: [
        {
          type: "er",
          tables: [
            { name: "orders", columns: [{ name: "order_id", type: "int", pk: true }, { name: "customer_id", type: "int", fk: { table: "customers", column: "customer_id" } }, { name: "amount", type: "int" }] },
            { name: "customers", columns: [{ name: "customer_id", type: "int", pk: true }, { name: "name", type: "text" }] },
          ],
          relations: [{ from: { table: "orders", column: "customer_id" }, to: { table: "customers", column: "customer_id" }, label: "many to one" }],
          caption: "The tables of Examples 1 and 2. Orders hold `customer_id`; names live in customers. Revenue by customer needs both: a **merge** (SQL joins, Days 40 and 41).",
        },
        { type: "callout", tone: "definition", title: "Merge", md: "Matches rows of two tables on one or more **key** columns: a left row is paired with **every** right row that has the same key value. The result is wider, with columns from both." },
        { type: "callout", tone: "tip", title: "Analogy", md: "Two stacks of index cards: for each left card, find right cards with the same customer number and staple each pair. What you do with cards that find **no partner** is what distinguishes the join types." },
      ],
    },
    {
      id: "join-types",
      heading: "The four join types",
      kicker: "3",
      layout: "wide",
      covers: ["The four join types"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Which keys survive each join (Example 2's data)",
            desc: "Orders have customer ids 1, 1, 2 and 9. Customers have ids 1, 2 and 3. Keys 1 and 2 are in both tables. Key 9 is only in orders, the left table. Key 3 is only in customers, the right table. inner keeps keys 1 and 2 (3 rows), left adds 9 (4 rows), right adds 3 (4 rows), outer keeps all (5 rows).",
            provenance: "real",
            nodes: [
              { id: "l", label: "left only: 9", sub: "order 104", tone: "warning" },
              { id: "b", label: "both: 1, 2", sub: "orders 101-103", tone: "result" },
              { id: "r", label: "right only: 3", sub: "Cy, never ordered", tone: "warning" },
              { id: "inner", label: "inner: 3 rows", shape: "pill" },
              { id: "left", label: "left: 4 rows", shape: "pill" },
              { id: "right", label: "right: 4 rows", shape: "pill" },
              { id: "outer", label: "outer: 5 rows", shape: "pill" },
            ],
            edges: [
              { from: "b", to: "inner", kind: "relates" },
              { from: "b", to: "left", kind: "relates" },
              { from: "l", to: "left", kind: "relates" },
              { from: "b", to: "right", kind: "relates" },
              { from: "r", to: "right", kind: "relates" },
              { from: "b", to: "outer", kind: "relates" },
              { from: "l", to: "outer", kind: "relates" },
              { from: "r", to: "outer", kind: "relates" },
            ],
            caption: "Row counts from Example 2's output. Unmatched sides are filled with `NaN`.",
          },
        },
        { type: "comparison", title: "`how=`", rowHeader: "Join", columns: [{ title: "Keeps" }, { title: "Use when" }], rows: [
          { label: "`inner` (default)", cells: ["only keys in both tables", "you really want the overlap"], verdict: "bad" },
          { label: "`left`", cells: ["every left row; `NaN` where no match", "main table on the left, the other adds attributes"], verdict: "good" },
          { label: "`right`", cells: ["every right row (mirror image)", "rarely: swap the tables and use `left`"], verdict: "neutral" },
          { label: "`outer`", cells: ["every row of both", "comparing two lists"], verdict: "neutral" },
        ], note: "`inner` is the **dangerous default** for reporting: orders with an unknown customer silently vanish from revenue." },
      ],
    },
    {
      id: "keys-and-suffixes",
      heading: "Keys with different names, and clashing columns",
      kicker: "4",
      covers: ["Keys with different names, and clashing columns"],
      blocks: [
        { type: "comparison", title: "Two naming problems", rowHeader: "Problem", columns: [{ title: "Fix" }, { title: "Result" }], rows: [
          { label: "key `cust` vs `id`", cells: ["`left_on=\"cust\", right_on=\"id\"`", "both key columns kept: drop one afterwards"] },
          { label: "both have `created`", cells: ["`suffixes=(\"_order\", \"_person\")`", "readable names instead of `_x`, `_y`"] },
        ], note: "Renaming columns before the merge (Day 73) also works." },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["order_id", "cust", "created"], rows: [[1, 10, "2024-01-05"], [2, 20, "2024-02-10"]] },
            { type: "table", columns: ["id", "name", "created"], rows: [[10, "Ada", "2023-06-01"], [20, "Bo", "2023-09-15"]] },
          ],
          op: "merge(left_on=\"cust\", right_on=\"id\", suffixes=...).drop(columns=\"id\")",
          opLang: "python",
          output: { type: "table", columns: ["order_id", "cust", "created_order", "name", "created_person"], rows: [[1, 10, "2024-01-05", "Ada", "2023-06-01"], [2, 20, "2024-02-10", "Bo", "2023-09-15"]] },
          caption: "Example 3's output.",
        },
      ],
    },
    {
      id: "validate",
      heading: "Row multiplication and validate",
      kicker: "5",
      layout: "wide",
      covers: ["Row multiplication and validate"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A duplicated key multiplies rows",
            desc: "In Example 4 customer 1 appears twice in customers. Orders 101 and 103 belong to customer 1, so each matches both customer rows and appears twice. Three orders become five rows and revenue rises from 100 to 170 without an error. A key that appears m times on the left and n times on the right gives m times n rows.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "o", label: "3 orders", sub: "cust 1, 2, 1; total 100", shape: "db" },
              { id: "c", label: "customers", sub: "id 1 twice", tone: "warning", shape: "db" },
              { id: "m", label: "left merge", tone: "definition" },
              { id: "res", label: "5 rows", sub: "total 170", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "o", to: "m" },
              { from: "c", to: "m" },
              { from: "m", to: "res", label: "no error" },
            ],
            caption: "Example 4's output: `3 5 170 100`. Per key: m left rows times n right rows.",
          },
        },
        { type: "comparison", title: "`validate=`", rowHeader: "Value", columns: [{ title: "Checks" }], rows: [
          { label: "`\"many_to_one\"`", cells: ["right key unique: orders (many) to customers (one); else `MergeError`"], verdict: "good" },
          { label: "`\"one_to_one\"`", cells: ["both keys unique"] },
          { label: "`\"one_to_many\"`", cells: ["left key unique"] },
          { label: "`\"many_to_many\"`", cells: ["nothing: a declaration of intent"] },
        ], note: "Second defence: after a left merge, compare `len(result)` with `len(left)`. A difference means the right key was not unique." },
      ],
    },
    {
      id: "indicator",
      heading: "indicator: where each row came from",
      kicker: "6",
      layout: "wide",
      covers: ["indicator: where each row came from"],
      blocks: [
        {
          type: "dataframe",
          name: "outer merge, indicator=True (Example 2)",
          columns: ["customer_id", "order_id", "_merge"],
          rows: [[1, 101.0, "both"], [1, 102.0, "both"], [2, 103.0, "both"], [3, null, "right_only"], [9, 104.0, "left_only"]],
          highlight: { rows: [3, 4], tone: "warning" },
          caption: "Customer 3 never ordered; order 104 has an unknown customer. `order_id` became float because of the `NaN`.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Anti-join: left merge, keep left_only",
            desc: "Merge customers with orders using a left merge and indicator=True, then keep the rows whose _merge is left_only. They are the customers with no order: Bo and Di in Example 5.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "cu", label: "customers", sub: "Ada, Bo, Cy, Di", shape: "db" },
              { id: "mg", label: "left merge", sub: "indicator=True", tone: "definition" },
              { id: "f", label: "_merge == left_only", tone: "definition", shape: "diamond" },
              { id: "out", label: "['Bo', 'Di']", sub: "never ordered", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "cu", to: "mg" },
              { from: "mg", to: "f" },
              { from: "f", to: "out", label: "keep" },
            ],
            caption: "Day 41's anti-join. The quickest merge check, and a common data quality step.",
          },
        },
      ],
    },
    {
      id: "misconception",
      heading: "Common misconception and why it matters",
      kicker: "7",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        { type: "compare",
          left: { title: "Belief", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "a merge pairs rows by **position**, like pasting tables side by side",
            "`how=\"left\"` guarantees the left table's row count",
          ] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "it pairs by **key value**; input row order is irrelevant",
            "no left row is lost, but duplicate right keys **add** rows; only a unique right key keeps the count",
          ] }] },
        },
        {
          type: "example",
          example: {
            title: "Key types, key spelling, m times n, run",
            lang: "python",
            code: "import pandas as pd\n\nleft = pd.DataFrame({\"key\": [\"1\", \"2\"], \"v\": [10, 20]})\nright = pd.DataFrame({\"key\": [1, 2], \"w\": [\"a\", \"b\"]})\ntry:\n    left.merge(right, on=\"key\")\nexcept ValueError as e:\n    print(\"ValueError:\", str(e).split(\". \")[0])\ncodes = pd.DataFrame({\"code\": [\"A-01\"], \"x\": [1]})\nref = pd.DataFrame({\"code\": [\"a-01\"], \"y\": [2]})\nprint(len(codes.merge(ref, on=\"code\")))\nref[\"code\"] = ref[\"code\"].str.upper()\nprint(len(codes.merge(ref, on=\"code\")))\na = pd.DataFrame({\"k\": [1, 1], \"name\": [\"p\", \"q\"]})\nb = pd.DataFrame({\"k\": [1, 1, 1], \"name\": [\"r\", \"s\", \"t\"]})\nm = a.merge(b, on=\"k\")\nprint(m.columns.tolist(), len(m))",
            run: "cpython",
            output: { kind: "text", text: "ValueError: You are trying to merge on object and int64 columns for key 'key'\n0\n1\n['k', 'name_x', 'name_y'] 6" },
            walkthrough: [
              { lines: [3, 8], md: "Text `\"1\"` against number `1`: pandas refuses with `ValueError` (message cut at its first sentence)." },
              { lines: [9, 11], md: "`\"A-01\"` against `\"a-01\"`: no error, simply 0 matches." },
              { lines: [12, 13], md: "Cleaning the key gives the match." },
              { lines: [14, 17], md: "Key 1 twice on the left, three times on the right: 2 x 3 = 6 rows, and the clashing `name` becomes `name_x`, `name_y`." },
            ],
          },
        },
        { type: "callout", tone: "result", title: "Why it matters", md: "Joins are where most silent analytics errors appear: an inner join drops customers, a duplicated key doubles revenue, a spelling mismatch leaves every row unmatched. Habit: **state `how`, pass `validate`, check counts or `_merge`**." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: "pd.merge(left, right, on=\"key\", how=\"left\")\npd.merge(left, right, left_on=\"a\", right_on=\"b\", how=\"inner\", suffixes=(\"_l\", \"_r\"))\npd.merge(left, right, on=\"key\", how=\"outer\", indicator=True)\npd.merge(left, right, on=\"key\", how=\"left\", validate=\"many_to_one\")\nleft.merge(right, on=\"key\")      # the same call as a method", caption: "`on`: a key in both tables, or a list for a composite key. `validate` raises `pandas.errors.MergeError` when the relationship is not what you declared.", annotations: [
          { line: 1, note: "enrichment: no main row lost" },
          { line: 3, note: "adds `_merge`" },
          { line: 4, note: "right key must be unique" },
        ] },
        { type: "table", columns: ["Option", "Effect"], rows: [
          ["`how=\"inner\"`", "only keys in both tables (default)"],
          ["`how=\"left\"` / `\"right\"`", "all rows of one table, `NaN` where unmatched"],
          ["`how=\"outer\"`", "all rows of both tables"],
          ["`left_on`, `right_on`", "key columns with different names"],
          ["`suffixes=(\"_a\", \"_b\")`", "names for clashing non-key columns"],
          ["`validate=\"many_to_one\"`", "error if right key is not unique"],
          ["`indicator=True`", "adds `_merge`: `left_only`, `right_only`, `both`"],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: inner against left, all four with the indicator",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Inner against left", "Example 2: All four join types with the indicator"],
      blocks: [
        { type: "code", lang: "python", code: "import pandas as pd\ncustomers = pd.DataFrame({\"customer_id\": [1, 2, 3], \"name\": [\"Ada\", \"Bo\", \"Cy\"]})\norders = pd.DataFrame({\"order_id\": [101, 102, 103, 104], \"customer_id\": [1, 1, 2, 9], \"amount\": [50, 20, 30, 70]})\ninner = orders.merge(customers, on=\"customer_id\", how=\"inner\")\nleft = orders.merge(customers, on=\"customer_id\", how=\"left\")\nprint(inner.to_string(index=False))\nprint(left.to_string(index=False))\nprint(inner[\"amount\"].sum(), left[\"amount\"].sum())", caption: "Example 1: customer 3 has no orders; order 104's customer 9 is unknown.", annotations: [
          { line: 4, note: "drops order 104" },
          { line: 5, note: "keeps it with `NaN` name" },
          { line: 8, note: "revenue 100 vs 170" },
        ] },
        { type: "code", lang: "text", code: " order_id  customer_id  amount name\n      101            1      50  Ada\n      102            1      20  Ada\n      103            2      30   Bo\n order_id  customer_id  amount name\n      101            1      50  Ada\n      102            1      20  Ada\n      103            2      30   Bo\n      104            9      70  NaN\n100 170", caption: "Output shown in the lesson (re-run here on pandas 2.3.3: identical). The inner join lost order 104 and its 70." },
        { type: "code", lang: "python", code: "import pandas as pd\ncustomers = pd.DataFrame({\"customer_id\": [1, 2, 3], \"name\": [\"Ada\", \"Bo\", \"Cy\"]})\norders = pd.DataFrame({\"order_id\": [101, 102, 103, 104], \"customer_id\": [1, 1, 2, 9], \"amount\": [50, 20, 30, 70]})\nfor how in [\"inner\", \"left\", \"right\", \"outer\"]:\n    print(how, len(orders.merge(customers, on=\"customer_id\", how=how)))\nboth = orders.merge(customers, on=\"customer_id\", how=\"outer\", indicator=True)\nprint(both.sort_values([\"customer_id\", \"order_id\"])[[\"customer_id\", \"order_id\", \"_merge\"]].to_string(index=False))", caption: "Example 2", annotations: [
          { line: 5, note: "row count per join type" },
          { line: 6, note: "outer + origin label" },
        ] },
        { type: "code", lang: "text", code: "inner 3\nleft 4\nright 4\nouter 5\n customer_id  order_id     _merge\n           1     101.0       both\n           1     102.0       both\n           2     103.0       both\n           3       NaN right_only\n           9     104.0  left_only", caption: "Output shown in the lesson (re-run here: identical)." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: suffixes, duplicate keys and validate",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: Different key names and suffixes", "Example 4: Duplicate keys multiply rows, validate catches them"],
      blocks: [
        { type: "code", lang: "python", code: "import pandas as pd\norders = pd.DataFrame({\"order_id\": [1, 2], \"cust\": [10, 20], \"created\": [\"2024-01-05\", \"2024-02-10\"]})\npeople = pd.DataFrame({\"id\": [10, 20], \"name\": [\"Ada\", \"Bo\"], \"created\": [\"2023-06-01\", \"2023-09-15\"]})\nm = orders.merge(people, left_on=\"cust\", right_on=\"id\", suffixes=(\"_order\", \"_person\")).drop(columns=\"id\")\nprint(m.to_string(index=False))", caption: "Example 3", annotations: [
          { line: 4, note: "different key names, readable suffixes, drop the extra key" },
        ] },
        { type: "code", lang: "text", code: " order_id  cust created_order name created_person\n        1    10    2024-01-05  Ada     2023-06-01\n        2    20    2024-02-10   Bo     2023-09-15", caption: "Output shown in the lesson (re-run here: identical). Without `suffixes`: `created_x`, `created_y`." },
        { type: "code", lang: "python", code: "import pandas as pd\nfrom pandas.errors import MergeError\ncustomers = pd.DataFrame({\"customer_id\": [1, 1, 2], \"name\": [\"Ada\", \"Ada (old)\", \"Bo\"]})\norders = pd.DataFrame({\"order_id\": [101, 102, 103], \"customer_id\": [1, 2, 1], \"amount\": [50, 30, 20]})\nm = orders.merge(customers, on=\"customer_id\", how=\"left\")\nprint(len(orders), len(m), m[\"amount\"].sum(), orders[\"amount\"].sum())\ntry:\n    orders.merge(customers, on=\"customer_id\", how=\"left\", validate=\"many_to_one\")\nexcept MergeError:\n    print(\"MergeError: customers.customer_id is not unique\")", caption: "Example 4", annotations: [
          { line: 3, note: "customer 1 twice" },
          { line: 6, note: "3 orders, 5 rows; 100 became 170" },
          { line: 8, note: "the same merge, declared many-to-one" },
        ] },
        { type: "code", lang: "text", code: "3 5 170 100\nMergeError: customers.customer_id is not unique", caption: "Output shown in the lesson (re-run here: identical). `validate` turns the silent bug into an error." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: anti-join and a reconciliation check",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 5: Anti-join and a reconciliation check"],
      blocks: [
        { type: "code", lang: "python", code: "import pandas as pd\ncustomers = pd.DataFrame({\"customer_id\": [1, 2, 3, 4], \"name\": [\"Ada\", \"Bo\", \"Cy\", \"Di\"]})\norders = pd.DataFrame({\"order_id\": [101, 102, 103], \"customer_id\": [1, 1, 3], \"amount\": [50, 20, 30]})\ncheck = customers.merge(orders, on=\"customer_id\", how=\"left\", indicator=True)\nnever = check[check[\"_merge\"] == \"left_only\"][\"name\"].tolist()\nprint(\"never ordered:\", never)\nsafe = orders.merge(customers, on=\"customer_id\", how=\"left\", validate=\"many_to_one\")\nprint(len(safe) == len(orders), safe[\"amount\"].sum() == orders[\"amount\"].sum())", caption: "Example 5", annotations: [
          { line: 4, note: "customers on the left this time" },
          { line: 5, note: "no order rows: left_only" },
          { line: 8, note: "count and total unchanged" },
        ] },
        { type: "code", lang: "text", code: "never ordered: ['Bo', 'Di']\nTrue True", caption: "Output shown in the lesson (re-run here: identical). Customers 2 and 4 (Bo, Di) have no orders." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "12",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Merges at work", columns: [{ title: "Tool" }, { title: "Why" }], rows: [
          { label: "Enriching facts", cells: ["`left` merge with customers, products", "revenue by city or category misses no order line"] },
          { label: "Gaps between systems", cells: ["`outer` + `indicator=True`", "count `left_only` / `right_only` to reconcile source and warehouse"] },
          { label: "Guarding a pipeline", cells: ["`validate=\"many_to_one\"` on every lookup", "a duplicated dimension row stops the job"] },
          { label: "No activity", cells: ["anti-join (Ex. 5)", "list for a re-engagement campaign"] },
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
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "default inner join: fewer rows, lower revenue",
            "totals grow after a merge",
            "`name_x` and `name_y` appear",
            "everything unmatched: text `\"1\"` vs number `1`, or `\"A-01\"` vs `\"a-01\"`",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`how=\"left\"` and check `len`",
            "`validate=\"many_to_one\"`, or `drop_duplicates` on the lookup table first",
            "`suffixes` or rename beforehand",
            "compare `dtypes`, clean the keys",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Join types", md: "`inner` both, `left` all left, `right` all right, `outer` all" },
          { term: "Guard", md: "`validate=\"many_to_one\"` guards the right key; compare `len` before and after" },
          { term: "`_merge`", md: "`left_only`, `right_only`, `both`" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 82 preview",
      kicker: "14",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Build", md: "Customers (4 rows) and orders (5 rows): one customer with no orders, one order with an unknown customer." },
          { title: "Predict", md: "By hand: rows for inner, left, right and outer." },
          { title: "Check", md: "Run the four `pd.merge` calls; the counts must match your predictions." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 82 (concat, pivot, reshaping)", md: "Picture monthly sales per product with **one column per month**, then the same data with **one row per product and month**." },
      ],
    },
  ],
  takeaways: [
    "A merge pairs rows by key value; `how` decides what happens to rows without a partner.",
    "The default `inner` drops unmatched rows silently; use `left` with the main table on the left for enrichment.",
    "Non-unique keys multiply rows (m x n per key): state the relationship with `validate` and compare counts.",
    "`indicator=True` and `_merge` show where rows came from and give the anti-join.",
  ],
});
