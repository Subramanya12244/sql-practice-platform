import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a129.md (Daily analyst day 129). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a129",
  sourceHash: "3b3cc0de3a88",
  title: "Day 129: DAX 1: measures, calculated columns, aggregations and formatting",
  summary: "A DAX calculated column is computed per row at refresh and stored, a measure is computed on demand for each visual cell under its filter context; explicit named measures built from SUM, AVERAGE, COUNTROWS, DISTINCTCOUNT and DIVIDE replace risky implicit sums, ratios are built from sums rather than averages, and number formats change only the display, with every figure reproduced in pandas.",
  author: "TA05",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX1", notes: ["lead: fixed example-4 Software row verdict (bad -> neutral) per HTA05 [minor].", "Content: read side by side with daily/days/a129.md in full. sourceHash gate passed. All 5 printed python run blocks re-run with ./.venv-daily/bin/python -I: outputs identical. Script check: every non-output source block is in the note verbatim; every excerpt is an exact suffix and its hidden prefix equals the fully shown generator. All annotation and walkthrough line refs land on the right code line. new cpython example (formatted text sorts as text) re-run: identical; COUNT wording ('non-blank values of a column') is correct for current DAX.", "Visual (text evidence only): static check 5 drawn diagrams, no broken, longLines or crowded entries. PDF 14 pages: every heading and every code first/last line present, no out-of-page text, no blank pages; one overlap p4 ('can be precomputed' x 'property to', edge labels of the 'Three questions' fan-out): known engine defect PARKED.md #2, does not fail the note. Diagram specs read: edges follow the real filter or data flow; values on provenance-real figures match the lesson output.", "[minor] example-4 / comparison \"Weighted against unweighted\", row Software | `verdict: \"bad\"` | `verdict: \"neutral\"` (or no verdict). Both Software figures are correct; only their order is reversed, so a 'bad' mark misleads.", "Limitation: the lead's DOM JSON (daily-analyst-05-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast, heading order and console errors were not checked from the DOM. No screenshots taken.", "HX1 re-check: diff = review block plus the one verdict only. Software row now 'neutral' (not 'bad'): 55.71 vs 54.29 is just the reversed order, as the note text says; the other rows have no verdict. gate handwrittenNotes day:a129 passed; static and PDF checks passed (dl-fix-1); DOM visual JSON dl-fix-1-visual-desktop/mobile.json was not present at check time (limitation, not blocking a content-only fix)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Tell a **calculated column** from a **measure**, and choose the right one for a given need.",
          "Write explicit measures with `SUM`, `AVERAGE`, `COUNTROWS`, `DISTINCTCOUNT` and `DIVIDE` on the sample model.",
          "Say why an **implicit measure** (dragging a column into a visual) is a risk and why explicit measures are preferred.",
          "Apply a **number format** to a measure without changing its value.",
          "Verify what a measure returns in a visual by reproducing it with a pandas `groupby`.",
        ] },
      ],
    },
    {
      id: "sample-model",
      heading: "The sample model",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "The sample model"],
      blocks: [
        {
          type: "er",
          tables: [
            { name: "Sales", note: "fact: 400 orders in 2025", columns: [
              { name: "order_id", type: "int", pk: true },
              { name: "order_date", type: "date", fk: { table: "Calendar", column: "date" } },
              { name: "customer_id", type: "int", fk: { table: "Customers", column: "customer_id" } },
              { name: "product_id", type: "int", fk: { table: "Products", column: "product_id" } },
              { name: "quantity", type: "int" },
              { name: "unit_price", type: "float" },
            ] },
            { name: "Customers", note: "40 customers", columns: [
              { name: "customer_id", type: "int", pk: true },
              { name: "customer_name", type: "text" },
              { name: "country", type: "text" },
              { name: "segment", type: "text" },
            ] },
            { name: "Products", note: "12 products", columns: [
              { name: "product_id", type: "int", pk: true },
              { name: "product_name", type: "text" },
              { name: "category", type: "text" },
              { name: "unit_cost", type: "float" },
            ] },
            { name: "Calendar", columns: [
              { name: "date", type: "date", pk: true },
              { name: "year", type: "int" },
              { name: "quarter", type: "int" },
              { name: "month_number", type: "int" },
              { name: "month_name", type: "text" },
            ] },
          ],
          relations: [
            { from: { table: "Sales", column: "customer_id" }, to: { table: "Customers", column: "customer_id" }, label: "* to 1" },
            { from: { table: "Sales", column: "product_id" }, to: { table: "Products", column: "product_id" }, label: "* to 1" },
            { from: { table: "Sales", column: "order_date" }, to: { table: "Calendar", column: "date" }, label: "* to 1" },
          ],
          focus: ["Sales"],
          caption: "The model of every Power BI day in this phase (Days 126 to 128). Power BI Desktop is Windows-only and the Service runs in a browser, so the DAX here is shown as text and every number is reproduced in pandas with a seeded generator.",
        },
      ],
    },
    {
      id: "dax",
      heading: "DAX in one paragraph",
      kicker: "3",
      covers: ["DAX in one paragraph"],
      blocks: [
        { type: "callout", tone: "definition", title: "DAX (Data Analysis Expressions)", md: "The formula language of Power BI. Looks like an Excel formula but works on **whole columns and tables** of the model, not cells. A formula defines a **calculated column**, a **measure** or a **calculated table**; this lesson covers the first two. They look alike and behave very differently: mixing them up is the most common first-week mistake." },
      ],
    },
    {
      id: "column-vs-measure",
      heading: "Calculated column and measure",
      kicker: "4",
      layout: "wide",
      covers: ["Calculated column: computed per row, stored in the table", "Measure: computed on demand, not stored"],
      blocks: [
        {
          type: "compare",
          left: { title: "Calculated column", tone: "definition", blocks: [
            { type: "code", lang: "text", code: "Revenue = Sales[quantity] * Sales[unit_price]" },
            { type: "bullets", style: "dot", items: ["Evaluated **once per row** at load or refresh.", "**Stored** like an imported column: takes memory; usable on an axis, in a slicer or a filter.", "Has a **row context**: `Sales[quantity]` is this row's quantity.", "pandas: `sales[\"revenue\"] = sales[\"quantity\"] * sales[\"unit_price\"]`."] },
          ] },
          right: { title: "Measure", tone: "advanced", blocks: [
            { type: "code", lang: "text", code: "Total Revenue = SUM(Sales[Revenue])" },
            { type: "bullets", style: "dot", items: ["Evaluated **every time a visual needs it**, for the cell it is drawing.", "Only the **formula** is saved; nothing per row.", "Depends on the **filter context**: row and column of the visual, slicers, page and report filters.", "pandas: closer to a function of a filtered DataFrame that returns one number."] },
          ] },
          verdict: "Same formula, different answer in every cell: the context changes, not the formula. Day 130 develops it.",
        },
        {
          type: "diagram",
          spec: {
            kind: "lanes",
            title: "When each one is computed",
            desc: "Column lane: at refresh, the formula runs for every Sales row and the result is stored in the table. Measure lane: when a visual draws a cell, the cell's filters select the surviving Sales rows, then the measure aggregates them into one number for that cell.",
            provenance: "conceptual",
            direction: "right",
            lanes: [{ id: "col", label: "Calculated column" }, { id: "meas", label: "Measure" }],
            nodes: [
              { id: "refresh", label: "model refresh", lane: "col", shape: "pill" },
              { id: "perrow", label: "formula per row", sub: "row context", lane: "col", tone: "definition" },
              { id: "stored", label: "stored column", sub: "takes memory", lane: "col", shape: "db" },
              { id: "cell", label: "visual draws a cell", lane: "meas", shape: "pill" },
              { id: "filter", label: "filter context", sub: "rows that survive", lane: "meas", tone: "advanced" },
              { id: "number", label: "one number", sub: "not stored", lane: "meas", tone: "result" },
            ],
            edges: [
              { from: "refresh", to: "perrow" },
              { from: "perrow", to: "stored" },
              { from: "cell", to: "filter" },
              { from: "filter", to: "number", label: "aggregate" },
            ],
          },
        },
        { type: "margin", md: "`RELATED` follows the relationship from the current `Sales` row to the one side: `Cost = Sales[quantity] * RELATED(Products[unit_cost])`, the job of a pandas `merge` or `map`." },
      ],
    },
    {
      id: "choosing",
      heading: "Choosing between them",
      kicker: "5",
      layout: "two-col",
      covers: ["Choosing between them"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Three questions pick the tool",
            desc: "First ask whether the value can be computed upstream in the source query or Power Query; if so do it there. Otherwise, a property of a single row used to slice, group or filter is a calculated column, and an aggregate that should react to selections is a measure.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "q", label: "a new value", sub: "what is it?", shape: "diamond" },
              { id: "up", label: "upstream", sub: "source or Power Query", tone: "result" },
              { id: "col", label: "calculated column", sub: "e.g. price band", tone: "definition" },
              { id: "meas", label: "measure", sub: "e.g. revenue, ratio", tone: "advanced" },
            ],
            edges: [
              { from: "q", to: "up", label: "can be precomputed" },
              { from: "q", to: "col", label: "row property to slice" },
              { from: "q", to: "meas", label: "reacts to selections" },
            ],
            caption: "A source column compresses better and refreshes with the data.",
          },
        },
        { type: "callout", tone: "warning", title: "Never a summed column instead of a measure", md: "A stored ratio cannot be re-aggregated correctly. A calculated column should rarely be the first choice." },
      ],
    },
    {
      id: "implicit-explicit",
      heading: "Implicit and explicit measures",
      kicker: "6",
      layout: "two-col",
      covers: ["Implicit and explicit measures"],
      blocks: [
        {
          type: "compare",
          left: { title: "Implicit", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["Drag `unit_price` into a visual: \"Sum of unit_price\".", "The summary is a guess; summing a price makes no sense.", "Sum, Average or Count sits in a visual setting nobody sees in the model."] }] },
          right: { title: "Explicit", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["Written and named: `Total Revenue`.", "One definition for every visual; reusable in other measures.", "Carries a format; visible to other report authors."] }] },
        },
        { type: "comparison", title: "How to refer to each", columns: [{ title: "Written as" }, { title: "Example" }], rows: [
          { label: "Measure", cells: ["square brackets, **no** table name", "`[Total Revenue]`"] },
          { label: "Column", cells: ["**always** with the table name", "`Sales[Revenue]`"] },
        ] },
      ],
    },
    {
      id: "aggregations",
      heading: "Aggregations and DIVIDE",
      kicker: "7",
      layout: "two-col",
      covers: ["Aggregations and DIVIDE"],
      blocks: [
        { type: "bullets", style: "arrow", items: [
          "`SUM`, `AVERAGE`, `MIN`, `MAX`; `COUNT` (non-blank values of a column), `COUNTROWS` (rows of a table), `DISTINCTCOUNT` (distinct values).",
          "`DIVIDE(numerator, denominator)` returns **blank** when the denominator is zero or blank, not an error; an optional third argument is the alternative result.",
        ] },
        {
          type: "compare",
          left: { title: "AVERAGE(Sales[unit_price])", tone: "warning", blocks: [{ type: "prose", md: "Unweighted mean of the row prices: every row counts the same." }] },
          right: { title: "DIVIDE([Total Revenue], [Units])", tone: "result", blocks: [{ type: "prose", md: "Price actually paid per unit, **weighted by quantity**." }] },
          verdict: "Different things; choosing the wrong one is a real reporting error (Example 4).",
        },
      ],
    },
    {
      id: "formatting",
      heading: "Formatting",
      kicker: "8",
      layout: "two-col",
      covers: ["Formatting"],
      blocks: [
        { type: "compare",
          left: { title: "Format property", tone: "result", blocks: [{ type: "prose", md: "Measure tools ribbon: whole number, currency, percentage, decimal places. **Display only**: the value used by other measures is unchanged." }] },
          right: { title: "FORMAT()", tone: "warning", blocks: [{ type: "prose", md: "Returns **text**: no longer summed or sorted as a number. Keep it for labels." }] },
        },
        { type: "example", example: {
          title: "Formatted text sorts as text (a Python analogy)",
          lang: "python",
          code: "shares = [0.095, 0.346, 1.0]\nlabels = [format(s, \".1%\") for s in shares]\nprint(labels, type(labels[0]).__name__)\nprint(\"sorted as text:\", sorted(labels))\nprint(\"sorted as numbers:\", [format(s, \".1%\") for s in sorted(shares)])",
          run: "cpython",
          output: { kind: "text", text: "['9.5%', '34.6%', '100.0%'] str\nsorted as text: ['100.0%', '34.6%', '9.5%']\nsorted as numbers: ['9.5%', '34.6%', '100.0%']" },
          walkthrough: [
            { lines: [2, 3], md: "Like DAX `FORMAT`, Python's `format` turns each number into a string." },
            { lines: [4, 4], md: "Strings sort character by character: 100.0% comes first." },
            { lines: [5, 5], md: "Sort the numbers, format at the end: the format-property way." },
          ],
        } },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "9",
      covers: ["Why it matters"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Almost every report is a set of measures: a library of **explicit, named, formatted** measures means two analysts' reports agree.",
          "Misconception: a calculated column \"is faster\" or \"more flexible\". It is **stored, static and blind to filters**: the wrong tool for any number that should respond to a slicer.",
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
        { type: "code", lang: "text", code: "Column Name = <row expression>\nMeasure Name = <aggregation expression>\nRatio = DIVIDE(<numerator>, <denominator>, <alternate if zero>)", caption: "Both are typed as `Name = expression`: a column from Table tools, New column; a measure from Home, New measure (from the lesson).", annotations: [
          { line: 1, note: "Row expression: calculated column." },
          { line: 2, note: "Aggregation: measure." },
          { line: 3, note: "Safe ratio with an optional alternate result." },
        ] },
        { type: "table", columns: ["Function", "Returns"], rows: [
          ["`SUM(Table[Col])`", "The sum of a numeric column in the current filter context."],
          ["`AVERAGE(Table[Col])`", "The unweighted mean of the column's values."],
          ["`COUNTROWS(Table)`", "The number of rows of the table that survive the filters."],
          ["`DISTINCTCOUNT(Table[Col])`", "The number of different values in the column."],
          ["`DIVIDE(a, b, alt)`", "`a / b`, or blank (or `alt`) when `b` is zero or blank."],
          ["`RELATED(Table[Col])`", "The value of a column on the one side of a relationship, for the current row."],
          ["`FORMAT(value, \"0.0%\")`", "Text, not a number."],
        ] },
        { type: "code", lang: "python", code: "fact.groupby(\"category\")[\"revenue\"].sum()\nfact.groupby(\"category\")[\"order_id\"].nunique()", caption: "The pandas counterparts of this lesson.", annotations: [
          { line: 1, note: "`SUM` per category." },
          { line: 2, note: "`DISTINCTCOUNT` of orders per category." },
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: a calculated column is a row-wise computation",
      kicker: "11",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: A calculated column is a row-wise computation"],
      blocks: [
        { type: "code", lang: "text", code: "Revenue = Sales[quantity] * Sales[unit_price]\nCost = Sales[quantity] * RELATED(Products[unit_cost])", caption: "The calculated columns (from the lesson).", annotations: [
          { line: 2, note: "`RELATED`: from each sale to its product's cost." },
        ] },
        { type: "code", lang: "python", code: "import numpy as np\nimport pandas as pd\n\nrng = np.random.default_rng(7)\ncountries = [\"UK\", \"Germany\", \"France\", \"Spain\"]\ncats = [\"Hardware\", \"Software\", \"Services\"]\ncustomers = pd.DataFrame({\n    \"customer_id\": range(1, 41),\n    \"customer_name\": [f\"Customer {i:02d}\" for i in range(1, 41)],\n    \"country\": [countries[i % 4] for i in range(40)],\n    \"segment\": [[\"Retail\", \"Corporate\"][(i // 4) % 2] for i in range(40)],\n})\nproducts = pd.DataFrame({\n    \"product_id\": range(1, 13),\n    \"product_name\": [f\"Product {i:02d}\" for i in range(1, 13)],\n    \"category\": [cats[i % 3] for i in range(12)],\n    \"unit_cost\": [float(10 + 5 * i) for i in range(12)],\n})\nn = 400\nsales = pd.DataFrame({\n    \"order_id\": range(1, n + 1),\n    \"order_date\": pd.to_datetime(\"2025-01-01\") + pd.to_timedelta(rng.integers(0, 365, n), unit=\"D\"),\n    \"customer_id\": rng.integers(1, 41, n),\n    \"product_id\": rng.integers(1, 13, n),\n    \"quantity\": rng.integers(1, 6, n),\n})\nsales[\"unit_price\"] = (sales[\"product_id\"].map(products.set_index(\"product_id\")[\"unit_cost\"]) * 1.5).round(2)\ncalendar = pd.DataFrame({\"date\": pd.date_range(\"2025-01-01\", \"2025-12-31\")})\ncalendar[\"year\"] = calendar[\"date\"].dt.year\ncalendar[\"quarter\"] = calendar[\"date\"].dt.quarter\ncalendar[\"month_number\"] = calendar[\"date\"].dt.month\ncalendar[\"month_name\"] = calendar[\"date\"].dt.strftime(\"%B\")\nsales[\"revenue\"] = sales[\"quantity\"] * sales[\"unit_price\"]\nfact = (sales.merge(customers, on=\"customer_id\").merge(products, on=\"product_id\")\n        .merge(calendar, left_on=\"order_date\", right_on=\"date\"))\nfact[\"cost\"] = fact[\"quantity\"] * fact[\"unit_cost\"]\nprint(fact[[\"order_id\", \"quantity\", \"unit_price\", \"revenue\", \"unit_cost\", \"cost\"]].head(3).to_string(index=False))\nprint(len(fact), round(float(fact[\"revenue\"].sum()), 2), round(float(fact[\"cost\"].sum()), 2))", caption: "The seeded model (lines 1 to 35) is the start of every example; `fact` is the flat pandas picture of the model.", annotations: [
          { line: 4, note: "Seeded generator: every run gives the same data." },
          { line: 27, note: "Unit price = product cost × 1.5." },
          { line: 33, note: "The `Revenue` calculated column." },
          { line: 34, note: "Merges: the job `RELATED` does along relationships." },
          { line: 36, note: "The `Cost` calculated column." },
          { line: 38, note: "Rows, total revenue, total cost." },
        ] },
        { type: "code", lang: "text", code: " order_id  quantity  unit_price  revenue  unit_cost  cost\n        1         4        97.5    390.0       65.0 260.0\n        2         5        37.5    187.5       25.0 125.0\n        3         5        90.0    450.0       60.0 300.0\n400 67132.5 44755.0", caption: "Output shown in the lesson (re-run here: identical)." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["order_id", "quantity", "unit_price", "unit_cost"], rows: [[1, 4, 97.5, 65.0], [2, 5, 37.5, 25.0], [3, 5, 90.0, 60.0]] }],
          op: "Revenue = quantity × unit_price; Cost = quantity × RELATED(unit_cost)",
          opLang: "text",
          output: { type: "table", columns: ["order_id", "revenue", "cost"], rows: [[1, 390.0, 260.0], [2, 187.5, 125.0], [3, 450.0, 300.0]], highlightCols: [1, 2] },
          caption: "Row values: they exist whether or not anyone looks at a visual. Totals over 400 rows: revenue 67,132.50, cost 44,755.00 (lesson output).",
        },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: a measure changes with the filter context",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 2: A measure changes with the filter context"],
      blocks: [
        { type: "code", lang: "text", code: "Total Revenue = SUM(Sales[Revenue])", caption: "One formula for every cell of a matrix with `Products[category]` on rows and `Customers[country]` on columns." },
        { type: "code", lang: "python", code: "m = fact.pivot_table(index=\"category\", columns=\"country\", values=\"revenue\", aggfunc=\"sum\", margins=True, margins_name=\"Total\")\nprint(m.round(2).to_string())\nprint(round(float(fact.loc[(fact[\"category\"] == \"Hardware\") & (fact[\"country\"] == \"UK\"), \"revenue\"].sum()), 2))", caption: "After the model code of Example 1 (its lines 1 to 35).", annotations: [
          { line: 1, note: "The matrix; `margins` adds the Total row and column." },
          { line: 3, note: "One cell by hand: Hardware and UK only." },
        ] },
        { type: "code", lang: "text", code: "country    France  Germany    Spain       UK    Total\ncategory                                             \nHardware   5925.0   6120.0   7177.5   4005.0  23227.5\nServices   6187.5   6487.5   5077.5   5317.5  23070.0\nSoftware   4882.5   6840.0   4387.5   4725.0  20835.0\nTotal     16995.0  19447.5  16642.5  14047.5  67132.5\n4005.0", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "dataframe", name: "[Total Revenue] by category and country", columns: ["France", "Germany", "Spain", "UK", "Total"], index: ["Hardware", "Services", "Software", "Total"], rows: [[5925.0, 6120.0, 7177.5, 4005.0, 23227.5], [6187.5, 6487.5, 5077.5, 5317.5, 23070.0], [4882.5, 6840.0, 4387.5, 4725.0, 20835.0], [16995.0, 19447.5, 16642.5, 14047.5, 67132.5]], highlight: { cells: [[0, 3], [0, 4], [3, 4]], tone: "result" }, caption: "Hardware × UK: two filters, **4,005.00**. Hardware × Total: category filter only, **23,227.50**. Total × Total: no filter, **67,132.50**. Margins = the measure under fewer filters (lesson output)." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: implicit sum versus explicit average",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 3: Implicit sum versus explicit average"],
      blocks: [
        { type: "code", lang: "text", code: "Average Unit Price = AVERAGE(Sales[unit_price])", caption: "An explicit measure states what is intended (from the lesson)." },
        { type: "code", lang: "python", code: "t = fact.groupby(\"category\")[\"unit_price\"].agg(implicit_sum=\"sum\", average_unit_price=\"mean\").round(2)\nprint(t.to_string())", caption: "After the model code of Example 1 (its lines 1 to 35).", annotations: [
          { line: 1, note: "What dragging the column gives (sum) beside what was meant (mean)." },
        ] },
        { type: "code", lang: "text", code: "          implicit_sum  average_unit_price\ncategory                                  \nHardware        7440.0               51.31\nServices        8010.0               62.09\nSoftware        6840.0               54.29", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "margin", md: "Hardware's implicit sum, **7,440.00**, grows with the number of orders and means nothing; the explicit average is **51.31**. A named measure stops an author silently switching Average to Sum.", tone: "warning" },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: ratio of sums versus average of a column",
      kicker: "14",
      layout: "two-col",
      covers: ["Example 4: Ratio of sums versus average of a column"],
      blocks: [
        { type: "code", lang: "text", code: "Units = SUM(Sales[quantity])\nPrice per Unit = DIVIDE([Total Revenue], [Units])", caption: "Units and a weighted price; a measure refers to other measures in brackets (from the lesson)." },
        { type: "code", lang: "python", code: "g = fact.groupby(\"category\").agg(revenue=(\"revenue\", \"sum\"), units=(\"quantity\", \"sum\"))\ng[\"price_per_unit\"] = (g[\"revenue\"] / g[\"units\"]).round(2)\ng[\"simple_average\"] = fact.groupby(\"category\")[\"unit_price\"].mean().round(2)\nprint(g.round(2).to_string())\n\ndef divide(a, b, alt=None):\n    return alt if b == 0 else a / b\n\nprint(divide(10, 4), divide(10, 0), divide(10, 0, 0))", caption: "After the model code of Example 1 (its lines 1 to 35).", annotations: [
          { line: 2, note: "`Price per Unit`: ratio of two sums." },
          { line: 3, note: "The plain `AVERAGE` of row prices." },
          { line: 6, note: "Copies the `DIVIDE` rule: alternate (or blank) instead of an error." },
        ] },
        { type: "code", lang: "text", code: "          revenue  units  price_per_unit  simple_average\ncategory                                                \nHardware  23227.5    455           51.05           51.31\nServices  23070.0    373           61.85           62.09\nSoftware  20835.0    374           55.71           54.29\n2.5 None 0", caption: "Output shown in the lesson (re-run here: identical). `None` stands for blank." },
        { type: "comparison", title: "Weighted against unweighted", columns: [{ title: "price_per_unit" }, { title: "simple_average" }], rows: [
          { label: "Hardware", cells: ["51.05", "51.31"] },
          { label: "Services", cells: ["61.85", "62.09"] },
          { label: "Software", cells: ["55.71", "54.29"], verdict: "neutral" },
        ], note: "Orders with more units count more in the weighted figure; for Software the order of the two figures is reversed. With no rows after filtering, `Units` is blank and `DIVIDE` returns blank: the card shows nothing, not an error (lesson output)." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: distinct counts and a combined measure",
      kicker: "15",
      layout: "two-col",
      covers: ["Example 5: Distinct counts and a combined measure"],
      blocks: [
        { type: "code", lang: "text", code: "Orders = DISTINCTCOUNT(Sales[order_id])\nAverage Order Value = DIVIDE([Total Revenue], [Orders])", caption: "A count and a measure built from two measures (from the lesson)." },
        { type: "code", lang: "python", code: "g = fact.groupby(\"category\").agg(revenue=(\"revenue\", \"sum\"), orders=(\"order_id\", \"nunique\"))\ng[\"aov\"] = g[\"revenue\"] / g[\"orders\"]\nprint(g.round(2).to_string())\nprint(f\"{g['revenue'].sum():,.2f}\", f\"{g.loc['Hardware', 'revenue'] / g['revenue'].sum():.1%}\")\nprint(round(float(g[\"revenue\"].sum() / g[\"orders\"].sum()), 2), round(float(g[\"aov\"].mean()), 2))", caption: "After the model code of Example 1 (its lines 1 to 35).", annotations: [
          { line: 1, note: "`DISTINCTCOUNT(Sales[order_id])` is `nunique`." },
          { line: 4, note: "Display formats: thousands separator and a percentage; the numbers stay numbers." },
          { line: 5, note: "Overall AOV on totals against the mean of the category AOVs." },
        ] },
        { type: "code", lang: "text", code: "          revenue  orders     aov\ncategory                         \nHardware  23227.5     145  160.19\nServices  23070.0     129  178.84\nSoftware  20835.0     126  165.36\n67,132.50 34.6%\n167.83 168.13", caption: "Output shown in the lesson (re-run here: identical)." },
        {
          type: "compare",
          left: { title: "Measure on totals", tone: "result", blocks: [{ type: "prose", md: "67,132.50 / 400 orders = **167.83**" }] },
          right: { title: "Average of the 3 category AOVs", tone: "warning", blocks: [{ type: "prose", md: "(160.19 + 178.84 + 165.36) / 3 = **168.13**" }] },
          verdict: "An average of averages is not a measure computed on totals (lesson output).",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "16",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Measures on the job", columns: [{ title: "What it gives" }, { title: "Lesson link" }], rows: [
          { label: "Reusable measure library", cells: ["`Total Revenue`, `Total Cost`, `Gross Margin` defined once in a shared model: every report shows the same figures", "Examples 2, 5"] },
          { label: "Slicer-aware KPIs", cells: ["an `Average Order Value` card re-computes for any country or category", "Example 5"] },
          { label: "Safer ratios", cells: ["`DIVIDE` prevents error cards; ratios of sums avoid the weighted-average error", "Example 4"] },
          { label: "Model audits", cells: ["start by finding implicit measures and columns summed when they should not be", "Example 3"] },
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
        { type: "bullets", style: "cross", items: [
          "A calculated column for a total or a ratio: one fixed value per row that the visual then sums or averages wrongly. Write a measure.",
          "Summing a price or a percentage column: a large meaningless number. Use `AVERAGE` or a weighted measure.",
          "`A / B` instead of `DIVIDE(A, B)`: an infinity or error card when a filter leaves no rows.",
          "`Sales[Total Revenue]` for a measure, or a column without its table name. Measures are `[Total Revenue]`; columns `Sales[Revenue]`.",
          "`FORMAT` inside a measure that other measures or a chart axis use: the value becomes text.",
        ] },
        { type: "glossary", items: [
          { term: "column vs measure", md: "column = row context, stored; measure = filter context, on demand." },
          { term: "functions", md: "`SUM`, `AVERAGE`, `COUNTROWS`, `DISTINCTCOUNT`, `DIVIDE`, `RELATED`." },
          { term: "explicit", md: "named and reusable; implicit measures are visual settings." },
          { term: "ratios", md: "ratio of sums, not average of ratios." },
          { term: "format", md: "format property for numbers; `FORMAT()` for text labels." },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 130 preview",
      kicker: "18",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "On paper", md: "the DAX for `Total Revenue`, `Units`, `Price per Unit` and `Orders`, and why each is a measure, not a column." },
          { title: "In pandas", md: "rebuild the Hardware figures (revenue, units, orders, price per unit) on this lesson's model code." },
          { title: "Check", md: "23,227.50 revenue, 455 units, 145 orders, 51.05 per unit.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 130 (CALCULATE and filter context)", md: "Look at the Example 2 matrix: in one sentence each, which filters apply to the Hardware × UK cell and to the Total × Total cell?" },
      ],
    },
  ],
  takeaways: [
    "A calculated column is evaluated per row at refresh and stored; a measure per visual cell at query time, stored only as a formula.",
    "A measure depends on filter context: the same formula returns different numbers in different cells.",
    "Write explicit, named measures; avoid dragging raw columns into visuals.",
    "Use `DIVIDE` for ratios and build ratios from sums, not by averaging a ratio column.",
    "Formatting changes the display only; `FORMAT` turns a number into text.",
  ],
  omittedCode: [
    { index: 8, reason: "Repeats the model code of Example 1 (block 5, its first 35 lines) unchanged; the pivot-table lines after it are shown verbatim as an excerpt." },
    { index: 11, reason: "Repeats the model code of Example 1 (block 5, its first 35 lines) unchanged; the implicit-sum and average lines after it are shown verbatim as an excerpt." },
    { index: 14, reason: "Repeats the model code of Example 1 (block 5, its first 35 lines) unchanged; the price-per-unit and divide-helper lines after it are shown verbatim as an excerpt." },
    { index: 17, reason: "Repeats the model code of Example 1 (block 5, its first 35 lines) unchanged; the distinct-count and average-order-value lines after it are shown verbatim as an excerpt." },
  ],
});
