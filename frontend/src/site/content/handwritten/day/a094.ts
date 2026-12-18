import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a094.md (Daily analyst day 94). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a094",
  sourceHash: "082ffda74663",
  title: "Day 94: Excel lookups: VLOOKUP, XLOOKUP, INDEX/MATCH, exact and approximate match",
  summary: "A lookup finds a key in a reference table and brings a value back, the spreadsheet join: VLOOKUP and its approximate-match default, XLOOKUP with separate columns and search modes, INDEX with MATCH in any direction, approximate matches on sorted bands, and where Excel differs from pandas merge, map and merge_asof.",
  author: "F3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP2b", notes: ["Content: passed. sourceHash matches; read side by side with daily/days/a094.md in full; values, formulas and code verbatim and correct; the note fixes the lesson's swapped ID | Name header in Example 3. Info only: the approximate-match timeline edge b70 -> v is labelled 'falls back to 70', against the arrow; the timeline renderer neither draws nor describes edges, so readers never see it. Tidy it if the file is edited again.", "Visual: passed. 1280 and 390 px, light and dark: HTTP 200, 0 console errors, 0 horizontal overflow, 0 clipped SVG text, 0 contrast failures (qa/p2b-visual-desktop.json, qa/p2b-visual-mobile.json); every drawn figure screenshotted (qa/screens/P2b) and read. PDF 14 pages: all 20 section headings present, no out-of-page text, no blank pages (qa/p2b-pdf.json). Engine-wide only (not failed): raw markdown in SVG table cells and node subs, mid-token wraps at 390 px (B2s 7)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Explain what a lookup does; write an exact-match `VLOOKUP` (column index and the fourth argument).",
          "Write `XLOOKUP` with a not-found message, a lookup to the left and a search from the last match; know which versions have it.",
          "Combine `INDEX` and `MATCH` to look up in any direction.",
          "Choose exact vs approximate match; use approximate on a sorted table of thresholds.",
          "Replicate lookups with pandas `merge`, `merge_asof`, `map`, and state where Excel and pandas differ.",
        ] },
      ],
    },
    {
      id: "what-a-lookup-is",
      heading: "What a lookup is",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "What a lookup is"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A lookup: take the key, find it in the reference table, bring the answer back",
            desc: "An order row holds a product code (the lookup value). The price list holds each code once in its lookup range and the price in its return range. The lookup finds the code and returns the price to the order row. It is the spreadsheet version of a SQL left join or a pandas merge.",
            provenance: "conceptual",
            direction: "right",
            groups: [{ id: "ref", label: "price list (reference table)", tone: "definition", style: "dashed" }],
            nodes: [
              { id: "order", label: "order row", sub: "Code = P2 (lookup value)", shape: "doc" },
              { id: "keys", label: "lookup range", sub: "Code column: P1, P2, P3, P4", group: "ref", tone: "definition" },
              { id: "vals", label: "return range", sub: "Price column", group: "ref", tone: "definition" },
              { id: "ans", label: "25.00", sub: "price brought back", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "order", to: "keys", label: "find P2" },
              { from: "keys", to: "vals", label: "same row" },
              { from: "vals", to: "ans", label: "return" },
            ],
            caption: "Excel lookup ≈ SQL **left join** ≈ pandas **merge**.",
          },
        },
        { type: "callout", tone: "warning", title: "Unique keys", md: "A price list with the same product code twice has **no single right answer**." },
      ],
    },
    {
      id: "exact-vs-approximate",
      heading: "Exact and approximate match",
      kicker: "3",
      layout: "wide",
      covers: ["Exact and approximate match"],
      blocks: [
        { type: "comparison", title: "Two kinds of match", columns: [{ title: "Finds" }, { title: "No match" }, { title: "Use for" }], rows: [
          { label: "Exact", cells: ["a key **equal** to the value", "`#N/A` (not available)", "codes, IDs, names"] },
          { label: "Approximate", cells: ["the **largest key ≤** the value", "`#N/A` only below the first key", "ranges: tax bands, grade starts"] },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "Approximate match on grade starts: 73 falls in the band that starts at 70",
            desc: "Bands start at 0, 50, 70 and 90, sorted ascending. A score of 73 takes the largest start that is not greater than 73, which is 70. If the starts were not sorted, the result could be wrong without any error.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "b0", label: "0" },
              { id: "b50", label: "50" },
              { id: "b70", label: "70", sub: "largest start ≤ 73", tone: "result" },
              { id: "v", label: "score 73", shape: "pill", tone: "definition" },
              { id: "b90", label: "90" },
            ],
            edges: [
              { from: "b0", to: "b50" },
              { from: "b50", to: "b70" },
              { from: "b70", to: "v", label: "falls back to 70", style: "dashed" },
              { from: "v", to: "b90" },
            ],
            notes: [{ target: "b0", md: "Keys **must be sorted** smallest to largest, or answers go wrong silently.", tone: "warning", side: "bottom" }],
          },
        },
        {
          type: "compare",
          left: { title: "=VLOOKUP(A2, Prices, 2)", tone: "warning", blocks: [{ type: "prose", md: "4th argument omitted = **approximate**. Looks right on a small sorted sample, wrong on real data." }] },
          right: { title: "=VLOOKUP(A2, Prices, 2, FALSE)", tone: "result", blocks: [{ type: "prose", md: "`FALSE` (or 0) = **exact**." }] },
          verdict: "`VLOOKUP` uses an approximate match unless you tell it not to.",
        },
      ],
    },
    {
      id: "vlookup",
      heading: "VLOOKUP",
      kicker: "4",
      covers: ["VLOOKUP"],
      blocks: [
        {
          type: "dataframe",
          name: "$F$2:$G$10 (table_array)",
          columns: ["col 1 = F (Code: searched)", "col 2 = G (Price)"],
          rows: [["P1", 10.0], ["P2", 25.0], ["P3", 7.5], ["P4", 40.0]],
          highlight: { cells: [[1, 0], [1, 1]], tone: "result" },
          caption: "`=VLOOKUP(B2, $F$2:$G$10, 2, FALSE)` with B2 = P2: search the **first column**, return column **2** of that row → 25. `$` keeps the table fixed on fill-down (Day 92).",
        },
        { type: "comparison", title: "Three weaknesses (why newer functions exist)", columns: [{ title: "Effect" }], rows: [
          { label: "Key must be in the first column", cells: ["cannot look to the **left**"], verdict: "bad" },
          { label: "Column number is a hard-coded count", cells: ["insert a column → silently returns the **wrong** column"], verdict: "bad" },
          { label: "Repeated keys", cells: ["returns only the **first** match"], verdict: "bad" },
        ] },
      ],
    },
    {
      id: "xlookup",
      heading: "XLOOKUP",
      kicker: "5",
      covers: ["XLOOKUP"],
      blocks: [
        { type: "callout", tone: "definition", title: "XLOOKUP(lookup_value, lookup_array, return_array, [if_not_found], [match_mode], [search_mode])", md: "Search column and answer column are **separate ranges**; exact match is the default. Needs **Excel 2021 or Microsoft 365** (not 2019 or earlier). `=XLOOKUP(B2, Prices[Code], Prices[Price], \"not listed\")`" },
        { type: "comparison", title: "Optional arguments", columns: [{ title: "Values" }], rows: [
          { label: "`if_not_found`", cells: ["readable text instead of `#N/A`"] },
          { label: "`match_mode`", cells: ["0 exact · -1 exact or next smaller · 1 exact or next larger · 2 wildcards"] },
          { label: "`search_mode`", cells: ["1 from the first item (default) · -1 from the last: most recent match in a date-sorted list"] },
        ] },
        { type: "bullets", style: "check", items: ["Can look **left**.", "Inserting columns does not break it."] },
      ],
    },
    {
      id: "index-match",
      heading: "INDEX and MATCH",
      kicker: "6",
      covers: ["INDEX and MATCH"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "MATCH finds the position, INDEX fetches the item at that position",
            desc: "MATCH(B2, F2:F10, 0) returns the position of the key in the search column, counted from 1. INDEX(G2:G10, position) returns the item at that position in the answer column. Because the two columns are separate, the pair works in any direction and survives inserted columns, in every Excel version.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "key", label: "B2", sub: "key", shape: "pill" },
              { id: "match", label: "MATCH(B2, F2:F10, 0)", sub: "→ position k (from 1)", tone: "definition" },
              { id: "index", label: "INDEX(G2:G10, k)", sub: "→ k-th item", tone: "definition" },
              { id: "ans", label: "answer", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "key", to: "match" },
              { from: "match", to: "index", label: "k" },
              { from: "index", to: "ans" },
            ],
          },
        },
        { type: "comparison", title: "MATCH match_type", columns: [{ title: "Finds" }, { title: "Keys sorted" }], rows: [
          { label: "`0`", cells: ["exact", "any order"] },
          { label: "`1`", cells: ["largest value ≤ key (like approximate `VLOOKUP`)", "ascending"] },
          { label: "`-1`", cells: ["smallest value ≥ key", "descending"] },
        ], note: "Works in **every** Excel version: the right choice when a file must open in older versions." },
      ],
    },
    {
      id: "excel-vs-pandas",
      heading: "How Excel behaves compared with pandas",
      kicker: "7",
      layout: "wide",
      covers: ["How Excel behaves compared with pandas"],
      blocks: [
        { type: "comparison", title: "Lookup vs merge", columns: [{ title: "Excel lookup" }, { title: "pandas merge" }], rows: [
          { label: "Text case", cells: ["**ignored**: `\"north\"` finds `\"North\"`", "case-sensitive"] },
          { label: "Duplicate keys", cells: ["first match only", "one row per match: **multiplies rows**"] },
          { label: "Missing key", cells: ["`#N/A`", "`NaN`"] },
          { label: "`\"101\"` vs `101`", cells: ["`#N/A` (different types, look identical)", "`ValueError` on incompatible column types"] },
          { label: "Trailing space", cells: ["fails", "fails"] },
        ] },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "8",
      covers: ["Why it matters"],
      blocks: [
        { type: "prose", md: "Lookups combine tables: a category to a product, a region to a customer, a rate to a date." },
        { type: "bullets", style: "cross", items: ["duplicate key", "text number", "hidden space", "approximate match where exact was meant"] },
        { type: "margin", tone: "warning", md: "Most \"the numbers do not match\" problems in a workbook are one of these four lookup problems." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "text", code: "=VLOOKUP(lookup_value, table_array, col_index_num, FALSE)\n=XLOOKUP(lookup_value, lookup_array, return_array, \"not found\", 0, 1)\n=INDEX(return_array, MATCH(lookup_value, lookup_array, 0))", annotations: [
          { line: 1, note: "`FALSE` = exact; leave it out → approximate." },
          { line: 2, note: "Only the first three arguments are required." },
          { line: 3, note: "`0` = exact." },
        ] },
        { type: "table", columns: ["Function", "Returns"], rows: [
          ["`VLOOKUP(v, table, n, FALSE)`", "Column `n` of the row whose first column equals `v`; `#N/A` if none."],
          ["`VLOOKUP(v, table, n, TRUE)`", "Same, largest key not greater than `v` (sorted ascending)."],
          ["`XLOOKUP(v, keys, values, nf)`", "Matching item of `values`, or `nf`."],
          ["`MATCH(v, keys, 0)`", "Position (from 1) of the exact match; `#N/A` if none."],
          ["`INDEX(values, k)`", "The `k`th item of `values`."],
          ["`IFNA(f, v)`", "`f` unless it is `#N/A`, then `v`."],
        ] },
        { type: "glossary", items: [
          { term: "exact lookup", md: "`left.merge(right, on=\"Code\", how=\"left\")` or `s.map(series)`" },
          { term: "approximate lookup", md: "`pd.merge_asof(left, right, on=\"Key\")`" },
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: an exact VLOOKUP and its merge",
      kicker: "10",
      layout: "wide",
      covers: ["Learn by example", "Example 1: An exact VLOOKUP and its merge"],
      blocks: [
        { type: "code", lang: "text", code: "=VLOOKUP(B2, $F$2:$G$5, 2, FALSE)\n=XLOOKUP(B2, $F$2:$F$5, $G$2:$G$5)\n=INDEX($G$2:$G$5, MATCH(B2, $F$2:$F$5, 0))", caption: "Price list P1 10.00, P2 25.00, P3 7.50, P4 40.00 in `F2:G5`. All three return the same price.", annotations: [{ line: 2, note: "No `if_not_found` → `#N/A` for P9 too." }] },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["Order", "Code"], rows: [[1, "P2"], [2, "P1"], [3, "P4"], [4, "P9"]] },
            { type: "table", columns: ["Code", "Price"], rows: [["P1", 10.0], ["P2", 25.0], ["P3", 7.5], ["P4", 40.0]] },
          ],
          op: "orders.merge(prices, on=\"Code\", how=\"left\")",
          opLang: "python",
          output: { type: "table", columns: ["Order", "Code", "Price"], rows: [[1, "P2", 25.0], [2, "P1", 10.0], [3, "P4", 40.0], [4, "P9", "NaN (Excel: #N/A)"]], highlightRows: [3] },
          caption: "Output values from the lesson. `how=\"left\"` keeps order 4; the default `inner` would drop it.",
        },
        { type: "code", lang: "python", code: "import pandas as pd\n\nprices = pd.DataFrame({\"Code\": [\"P1\", \"P2\", \"P3\", \"P4\"], \"Price\": [10.0, 25.0, 7.5, 40.0]})\norders = pd.DataFrame({\"Order\": [1, 2, 3, 4], \"Code\": [\"P2\", \"P1\", \"P4\", \"P9\"]})\nout = orders.merge(prices, on=\"Code\", how=\"left\")\nprint(out.to_string(index=False))\nprint(orders[\"Code\"].map(prices.set_index(\"Code\")[\"Price\"]).tolist())", annotations: [
          { line: 5, note: "Left merge = lookup for every order." },
          { line: 7, note: "`map` with a Series: the same lookup for one column." },
        ] },
        { type: "code", lang: "text", code: " Order Code  Price\n     1   P2   25.0\n     2   P1   10.0\n     3   P4   40.0\n     4   P9    NaN\n[25.0, 10.0, 40.0, nan]", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: duplicates, case and spaces",
      kicker: "11",
      layout: "wide",
      covers: ["Example 2: Duplicates, case and spaces"],
      blocks: [
        {
          type: "compare",
          left: { title: "Excel VLOOKUP(..., FALSE)", tone: "definition", blocks: [{ type: "table", columns: ["lookup", "result"], rows: [["\"P2\"", "25 (first match)"], ["\"p2\"", "25 (case ignored)"], ["\"p2 \"", "#N/A (space)"]] }] },
          right: { title: "pandas merge", tone: "warning", blocks: [{ type: "table", columns: ["Code", "Price"], rows: [["P2", 25.0], ["P2", 26.0], ["p2", "NaN"], ["p2 ", "NaN"]], highlightRows: [1] }] },
          verdict: "Price list has `P2` twice (25, 26). The duplicate **doubles** the first order into two rows; `p2` and `p2 ` find nothing because pandas matches exactly. Values from the lesson.",
        },
        { type: "code", lang: "python", code: "import pandas as pd\n\nprices = pd.DataFrame({\"Code\": [\"P1\", \"P2\", \"P2\"], \"Price\": [10, 25, 26]})\norders = pd.DataFrame({\"Code\": [\"P2\", \"p2\", \"p2 \"]})\nprint(orders.merge(prices, on=\"Code\", how=\"left\").to_string(index=False))\n\nfirst = prices.drop_duplicates(\"Code\", keep=\"first\").assign(key=lambda d: d[\"Code\"].str.lower())\norders[\"key\"] = orders[\"Code\"].str.strip().str.lower()\nprint(orders.merge(first[[\"key\", \"Price\"]], on=\"key\", how=\"left\")[\"Price\"].tolist())", annotations: [
          { line: 7, note: "Copy Excel: keep the first duplicate, compare lower case." },
          { line: 8, note: "`strip()` goes **beyond** Excel, which would need `TRIM` in the formula." },
        ] },
        { type: "code", lang: "text", code: "Code  Price\n  P2   25.0\n  P2   26.0\n  p2    NaN\n p2     NaN\n[25, 25, 25]", caption: "Output shown in the lesson." },
        { type: "margin", md: "Excel fix: `=VLOOKUP(TRIM(B2), ...)` or clean the data." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: XLOOKUP, left lookups and the last match",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 3: XLOOKUP, left lookups and the last match"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "XLOOKUP looks left: search ID (column B), return Name (column A)",
            desc: "The employee table has Name in column A and ID in column B. XLOOKUP(9, B2:B3, A2:A3, \"no such ID\") searches the ID column and returns Grace from the Name column to its left, which VLOOKUP cannot do.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "v", label: "9", sub: "lookup value", shape: "pill" },
              { id: "ids", label: "B2:B3 (ID)", sub: "7, 9", tone: "definition" },
              { id: "names", label: "A2:A3 (Name)", sub: "Ada, Grace (left of ID)", tone: "definition" },
              { id: "out", label: "Grace", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "v", to: "ids", label: "search" },
              { from: "ids", to: "names", label: "same position, to the left" },
              { from: "names", to: "out" },
            ],
          },
        },
        { type: "code", lang: "text", code: "=XLOOKUP(9, B2:B3, A2:A3, \"no such ID\")\n=XLOOKUP(5, B2:B3, A2:A3, \"no such ID\")\n=XLOOKUP(7, LogID, LogStatus, \"none\", 0, -1)", annotations: [
          { line: 1, note: "Left lookup → Grace." },
          { line: 2, note: "ID 5 absent → the message." },
          { line: 3, note: "search_mode -1: last (most recent) status for ID 7." },
        ] },
        { type: "code", lang: "python", code: "import pandas as pd\n\nemp = pd.DataFrame({\"Name\": [\"Ada\", \"Grace\"], \"ID\": [7, 9]})\nprint(emp.set_index(\"ID\")[\"Name\"].get(9, \"no such ID\"))\nprint(emp.set_index(\"ID\")[\"Name\"].get(5, \"no such ID\"))\n\nlog = pd.DataFrame({\"ID\": [7, 9, 7], \"Status\": [\"new\", \"open\", \"closed\"]})\nprint(log.loc[log[\"ID\"] == 7, \"Status\"].iloc[0])\nprint(log.loc[log[\"ID\"] == 7, \"Status\"].iloc[-1])\nprint(log.drop_duplicates(\"ID\", keep=\"last\").set_index(\"ID\")[\"Status\"].to_dict())", annotations: [
          { line: 4, note: "`get(key, default)` = `if_not_found`." },
          { line: 9, note: "`iloc[-1]` = search mode -1." },
          { line: 10, note: "Table version: keep the last per ID **before** a merge (merge has no search mode)." },
        ] },
        { type: "code", lang: "text", code: "Grace\nno such ID\nnew\nclosed\n{9: 'open', 7: 'closed'}", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: INDEX and MATCH step by step",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 4: INDEX and MATCH step by step"],
      blocks: [
        { type: "code", lang: "text", code: "=MATCH(\"Grace\", B2:B4, 0)         gives 2\n=INDEX(C2:C4, 2)                  gives the second item of C2:C4\n=INDEX(C2:C4, MATCH(\"Grace\", B2:B4, 0))" },
        {
          type: "dataframe",
          name: "B2:C4",
          columns: ["position", "B (name)", "C (salary)"],
          rows: [[1, "Ada", 50], [2, "Grace", 62], [3, "Alan", 58]],
          highlight: { rows: [1], tone: "result" },
          caption: "`MATCH(\"Grace\", B2:B4, 0)` → 2; `INDEX(C2:C4, 2)` → 62.",
        },
        { type: "code", lang: "python", code: "names = [\"Ada\", \"Grace\", \"Alan\"]\nsalary = [50, 62, 58]\n\npos = names.index(\"Grace\") + 1\nprint(pos)\nprint(salary[pos - 1])\nprint(salary[names.index(\"Grace\")])\ntry:\n    names.index(\"Zed\")\nexcept ValueError:\n    print(\"not found\")", annotations: [
          { line: 4, note: "0-based index + 1 = `MATCH`'s 1-based position." },
          { line: 9, note: "`ValueError` plays the role of `#N/A`; Excel: `IFNA(..., \"not found\")`." },
        ] },
        { type: "code", lang: "text", code: "2\n62\n62\nnot found", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: approximate match on bands",
      kicker: "14",
      layout: "wide",
      covers: ["Example 5: Approximate match on bands"],
      blocks: [
        { type: "code", lang: "text", code: "=VLOOKUP(B2, $F$2:$G$4, 2, TRUE)\n=XLOOKUP(B2, $F$2:$F$4, $G$2:$G$4, , -1)\n=INDEX($G$2:$G$4, MATCH(B2, $F$2:$F$4, 1))", caption: "Bands From 0 / 1000 / 5000, Rate 0% / 2% / 5%, sorted ascending.", annotations: [
          { line: 1, note: "`TRUE` = approximate." },
          { line: 2, note: "match_mode -1: exact or next smaller." },
          { line: 3, note: "match_type 1: largest ≤." },
        ] },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["Amount"], rows: [[-5], [999], [1000], [4999], [5000]] },
            { type: "table", columns: ["From", "Rate"], rows: [[0, 0.0], [1000, 0.02], [5000, 0.05]] },
          ],
          op: "pd.merge_asof(sales, bands, left_on=\"Amount\", right_on=\"From\", direction=\"backward\")",
          opLang: "python",
          output: { type: "table", columns: ["Amount", "Rate"], rows: [[-5, "NaN (Excel: #N/A)"], [999, 0.0], [1000, 0.02], [4999, 0.02], [5000, 0.05]], highlightRows: [2, 4] },
          caption: "From the lesson's output. An amount **exactly on** a threshold falls in that band; -5 is below the first band.",
        },
        { type: "code", lang: "python", code: "import pandas as pd\n\nbands = pd.DataFrame({\"From\": [0, 1000, 5000], \"Rate\": [0.0, 0.02, 0.05]})\nsales = pd.DataFrame({\"Amount\": [999, 1000, 4999, 5000, -5]}).sort_values(\"Amount\")\nout = pd.merge_asof(sales, bands, left_on=\"Amount\", right_on=\"From\", direction=\"backward\")\nprint(out[[\"Amount\", \"Rate\"]].to_string(index=False))", annotations: [
          { line: 4, note: "Both inputs must be sorted." },
          { line: 5, note: "`backward`: last band whose start ≤ amount." },
        ] },
        { type: "code", lang: "text", code: " Amount  Rate\n     -5   NaN\n    999  0.00\n   1000  0.02\n   4999  0.02\n   5000  0.05", caption: "Output shown in the lesson." },
        { type: "margin", tone: "warning", md: "Make the first band start low enough to cover every possible value." },
      ],
    },
    {
      id: "example-6",
      heading: "Example 6: a text number defeats a lookup",
      kicker: "15",
      layout: "two-col",
      covers: ["Example 6: A text number defeats a lookup"],
      blocks: [
        { type: "code", lang: "python", code: "import pandas as pd\n\na = pd.DataFrame({\"ID\": [\"101\", \"102\"], \"Name\": [\"Ada\", \"Grace\"]})\nb = pd.DataFrame({\"ID\": [101, 102], \"City\": [\"Oslo\", \"Rome\"]})\ntry:\n    a.merge(b, on=\"ID\")\nexcept ValueError as e:\n    print(type(e).__name__)\nb[\"ID\"] = b[\"ID\"].astype(str)\nprint(a.merge(b, on=\"ID\").to_string(index=False))", annotations: [
          { line: 3, note: "Keys stored as **text**." },
          { line: 4, note: "Keys stored as **numbers**." },
          { line: 9, note: "Same type on both sides → the join works." },
        ] },
        { type: "code", lang: "text", code: "ValueError\n ID  Name City\n101   Ada Oslo\n102 Grace Rome", caption: "Output shown in the lesson." },
        {
          type: "compare",
          left: { title: "Excel", tone: "warning", blocks: [{ type: "prose", md: "No message: just `#N/A`. Warning sign: left-aligned keys with a green triangle." }] },
          right: { title: "Fix (both tools)", tone: "result", blocks: [{ type: "prose", md: "Convert both keys to one type: `VALUE` or `--` in the formula, Text to Columns for a column; `astype` in pandas." }] },
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "16",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Lookups at work", columns: [{ title: "Tool" }, { title: "Job" }], rows: [
          { label: "Enriching transactions", cells: ["exact `XLOOKUP` + not-found message", "category, region, unit cost; missing master data visible (Ex. 1, 3)"] },
          { label: "Banded calculations", cells: ["approximate match on a sorted table", "commission, tax, discount tiers (Ex. 5)"] },
          { label: "Reconciling two lists", cells: ["`MATCH` + `IFNA`", "items missing from the other list (Ex. 4)"] },
          { label: "Auditing a join", cells: ["row counts before/after merge", "duplicate keys multiply rows; Excel would hide them (Ex. 2)"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "17",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "prose", md: "`=VLOOKUP(B2, F2:G10, 2)`: approximate by default, and the range drifts on fill-down." }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "prose", md: "`=VLOOKUP(B2, $F$2:$G$10, 2, FALSE)`" }] },
        },
        { type: "bullets", style: "cross", items: [
          "Hard-coded column number, then a column inserted: wrong field returned.",
          "Text number or trailing-space key read as \"missing data\".",
          "pandas merge with duplicate keys: more rows than before.",
          "Inner `merge` where a left lookup was intended: unmatched rows silently dropped.",
        ] },
        { type: "glossary", items: [
          { term: "Exact", md: "`=VLOOKUP(v, table, n, FALSE)`, `=XLOOKUP(v, keys, values, \"none\")`, `=INDEX(values, MATCH(v, keys, 0))`" },
          { term: "Approximate", md: "sorted keys, `TRUE`, `MATCH(v, keys, 1)`, `merge_asof(direction=\"backward\")`" },
          { term: "#N/A", md: "not found; `IFNA` or `if_not_found`" },
          { term: "Before looking up", md: "check type, spaces and duplicates" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 95 preview",
      kicker: "18",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Build", md: "Price table of five products (one code repeated), eight orders (one product missing)." },
          { title: "Excel", md: "`VLOOKUP`, `XLOOKUP` and `INDEX`/`MATCH` versions." },
          { title: "pandas", md: "`merge` and `map` versions." },
          { title: "Check", md: "Rows after merge = number of orders; explain why not when the price table has a duplicate key." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 95 (conditional aggregation)", md: "Recall `groupby` with `sum`, `count`, `mean`; count by hand the rows and total amount for one region of a small table. Coming: `SUMIFS`, `COUNTIFS`, `AVERAGEIFS`, dynamic arrays." },
      ],
    },
  ],
  takeaways: [
    "A lookup finds a key in one column and returns a value from another: the spreadsheet join.",
    "`VLOOKUP` defaults to approximate match: write `FALSE` for exact.",
    "`XLOOKUP` (2021 / 365): exact by default, separate columns, not-found text, search direction.",
    "`INDEX`/`MATCH` works in every version and in any direction.",
    "Approximate matches need keys sorted ascending and a first key that covers every value.",
    "Excel lookups ignore case and return the first match; `merge` is case-sensitive and returns every match.",
  ],
});
