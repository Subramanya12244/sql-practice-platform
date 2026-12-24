import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a130.md (Daily analyst day 130). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a130",
  sourceHash: "93ce31ce5002",
  title: "Day 130: DAX 2: CALCULATE and filter context",
  summary: "Filter context is the set of filters a measure sees (headings, slicers, filter panes, clicks, carried through relationships); CALCULATE evaluates an expression in a changed context where a column filter replaces the existing filter on that column, ALL removes filters for share-of-total denominators, FILTER iterates rows for complex conditions, and context transition turns the current row into filters, each reproduced with a pandas function over a dictionary of selections.",
  author: "TA05",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTA05", notes: ["Content: read side by side with daily/days/a130.md in full. sourceHash gate passed. All 5 printed python run blocks re-run with ./.venv-daily/bin/python -I: outputs identical. Script check: every non-output source block is in the note verbatim; every excerpt is an exact suffix and its hidden prefix equals the fully shown generator. All annotation and walkthrough line refs land on the right code line. new cpython example (replace vs combine on 4 rows) re-run: identical. Converter correction (Common mistakes 2, ALL table row): ALL(Sales) removes filters on the expanded Sales table, which includes the Products and Customers columns, so the share becomes a share of the grand total. Right per documented DAX semantics (SQLBI 'Expanded tables in DAX': the expanded Sales contains Product columns). Not executed (no Power BI here); the note shows no number for it, so nothing untested is presented as run.", "Visual (text evidence only): static check 6 drawn diagrams, no broken, longLines or crowded entries. PDF 13 pages: every heading and every code first/last line present, no out-of-page text, no blank pages, no overlaps. Diagram specs read: edges follow the real filter or data flow; values on provenance-real figures match the lesson output.", "Limitation: the lead's DOM JSON (daily-analyst-05-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast, heading order and console errors were not checked from the DOM. No screenshots taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Describe **filter context** as the set of filters a measure sees, and list where they come from.",
          "Write measures with `CALCULATE` that **add, replace or remove** filters.",
          "Use `ALL` to remove filters for a **share of total**, and `FILTER` for conditions on rows.",
          "Predict the effect of **context transition** when a measure is used inside a row context.",
          "Reproduce each measure with a pandas function that treats a filter context as a **dictionary of selected values**.",
        ] },
      ],
    },
    {
      id: "filter-context",
      heading: "Filter context",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Filter context"],
      blocks: [
        { type: "callout", tone: "definition", title: "Filter context", md: "The set of filters in force on the model at the moment a measure is evaluated. It is why a measure returns a different number in each cell (the promise of Day 129)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Where the filters come from and where they go",
            desc: "Matrix headings or a chart axis, slicers, the Filters pane at visual, page or report level, and clicks on other visuals all add filters. A filter on Products[category] restricts Products; the relationship carries it to Sales, so only those products' sales remain. SUM(Sales[Revenue]) then adds up the surviving rows.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "headings, slicers,", sub: "filter panes, clicks", shape: "note" },
              { id: "prod", label: "Products", sub: "category = Hardware", tone: "advanced", shape: "db" },
              { id: "sales", label: "Sales", sub: "rows still visible", tone: "definition", shape: "db" },
              { id: "m", label: "SUM(Sales[Revenue])", sub: "adds what is left", tone: "result" },
            ],
            edges: [
              { from: "src", to: "prod", label: "filter" },
              { from: "prod", to: "sales", label: "relationship" },
              { from: "sales", to: "m" },
            ],
          },
        },
        { type: "margin", md: "Mental model: a spreadsheet of the whole model with **some rows hidden**. The filter context hides rows; the measure adds up what is left. It has no idea which cell it is drawing." },
      ],
    },
    {
      id: "calculate",
      heading: "CALCULATE: changing the filter context",
      kicker: "3",
      layout: "two-col",
      covers: ["CALCULATE: changing the filter context"],
      blocks: [
        { type: "prose", md: "`CALCULATE(<expression>, <filter>, ...)` starts from the current context, applies the filter arguments, then evaluates: \"what would this number be if the filters were different?\". The most important function in DAX." },
        { type: "code", lang: "text", code: "Hardware Revenue = CALCULATE([Total Revenue], Products[category] = \"Hardware\")", caption: "A boolean filter argument on `Products[category]` (from the lesson)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Same column: replaced. Other columns: kept",
            desc: "The matrix cell Software by UK has the filters category = Software and country = UK. Hardware Revenue applies category = Hardware, which replaces the Software filter on the same column and keeps the UK filter. The result is Hardware sold to UK customers, 4005.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "cell", label: "cell filters", sub: "Software + UK", shape: "note" },
              { id: "calc", label: "CALCULATE", sub: "category = Hardware", tone: "advanced" },
              { id: "new", label: "new filters", sub: "Hardware + UK", tone: "definition" },
              { id: "res", label: "4005.0", sub: "not the empty overlap", tone: "result" },
            ],
            edges: [
              { from: "cell", to: "calc" },
              { from: "calc", to: "new", label: "replace category" },
              { from: "new", to: "res", label: "evaluate" },
            ],
            caption: "Value from Example 2 (lesson output). Beginners expect \"Software and Hardware\", which is empty.",
          },
        },
        { type: "example", example: {
          title: "Replace, not combine, on four rows",
          lang: "python",
          code: "import pandas as pd\n\nfact = pd.DataFrame({\n    \"category\": [\"Hardware\", \"Software\", \"Hardware\", \"Services\"],\n    \"country\": [\"UK\", \"UK\", \"Spain\", \"UK\"],\n    \"revenue\": [100.0, 40.0, 70.0, 25.0],\n})\n\ndef measure(ctx):\n    d = fact\n    for col, vals in ctx.items():\n        d = d[d[col].isin(vals)]\n    return float(d[\"revenue\"].sum())\n\ncell = {\"category\": [\"Software\"], \"country\": [\"UK\"]}\nreplaced = {**cell, \"category\": [\"Hardware\"]}\nboth = fact[\"category\"].isin([\"Software\"]) & fact[\"category\"].isin([\"Hardware\"])\nprint(\"cell:\", measure(cell))\nprint(\"CALCULATE (replace):\", measure(replaced))\nprint(\"expected by beginners (both):\", float(fact.loc[both, \"revenue\"].sum()))",
          run: "cpython",
          output: { kind: "text", text: "cell: 40.0\nCALCULATE (replace): 100.0\nexpected by beginners (both): 0.0" },
          walkthrough: [
            { lines: [9, 13], md: "The lesson's dictionary model of a measure, on four rows." },
            { lines: [16, 16], md: "A boolean filter argument: same key, new value; `country` is untouched." },
            { lines: [17, 17], md: "What beginners expect: both categories at once. No row is in both, so 0." },
          ],
        } },
      ],
    },
    {
      id: "all",
      heading: "ALL: removing filters",
      kicker: "4",
      layout: "two-col",
      covers: ["ALL: removing filters"],
      blocks: [
        { type: "table", columns: ["Modifier", "Removes"], rows: [
          ["`ALL(Products)`", "every filter on the `Products` table"],
          ["`ALL(Products[category])`", "only the filter on that column"],
          ["`ALL(Sales)`", "filters on the fact table and, through its expanded table, on the dimensions it relates to"],
        ] },
        { type: "code", lang: "text", code: "Revenue Share = DIVIDE([Total Revenue], CALCULATE([Total Revenue], ALL(Products)))", caption: "Share of total: the denominator runs with the product filters removed (from the lesson).", annotations: [
          { line: 1, note: "Numerator: current context. Denominator: `ALL(Products)`." },
        ] },
        { type: "callout", tone: "result", title: "Filters not removed still apply", md: "With a country slicer, the share becomes a share of **that country's** revenue, usually what the reader wants (Example 3)." },
      ],
    },
    {
      id: "filter",
      heading: "FILTER: conditions on rows",
      kicker: "5",
      layout: "two-col",
      covers: ["FILTER: conditions on rows"],
      blocks: [
        { type: "prose", md: "`Products[category] = \"Hardware\"` is shorthand for a filter of allowed values. For conditions on **several columns or a measure**, write `FILTER(<table>, <condition>)`: an **iterator** that goes row by row and returns the rows where the condition is true. Its power and its cost both come from that." },
        { type: "code", lang: "text", code: "Large Order Revenue = CALCULATE([Total Revenue], FILTER(Sales, Sales[Revenue] > 300))", caption: "From the lesson." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "FILTER inside CALCULATE",
            desc: "FILTER iterates the Sales rows visible in the current context, 400 with no other filters, keeps the 56 rows whose revenue is above 300, and CALCULATE uses them as the filter. Total Revenue then sums them to 22155.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "vis", label: "visible Sales rows", sub: "400, no other filter", shape: "db" },
              { id: "it", label: "FILTER", sub: "Revenue > 300 per row", tone: "advanced" },
              { id: "kept", label: "56 rows", tone: "definition" },
              { id: "sum", label: "22155.0", sub: "[Total Revenue]", tone: "result" },
            ],
            edges: [
              { from: "vis", to: "it", label: "row by row" },
              { from: "it", to: "kept", label: "true rows" },
              { from: "kept", to: "sum", label: "CALCULATE" },
            ],
            caption: "Counts from Example 4 (lesson output). `FILTER(Sales, ...)` sees only visible rows; `FILTER(ALL(Sales[Revenue]), Sales[Revenue] > 300)` ignores the current filters, which is what a one-column boolean condition does for you.",
          },
        },
      ],
    },
    {
      id: "context-transition",
      heading: "Row context and context transition",
      kicker: "6",
      layout: "two-col",
      covers: ["Row context and context transition"],
      blocks: [
        {
          type: "compare",
          left: { title: "Row context only", tone: "warning", blocks: [{ type: "prose", md: "In a `Customers` column, `SUM(Sales[Revenue])` ignores which customer the row is: a row context is **not a filter**. Every row shows the **total of all sales**: the most common first surprise in DAX." }] },
          right: { title: "Context transition", tone: "result", blocks: [{ type: "prose", md: "`CALCULATE(SUM(Sales[Revenue]))` converts the current row into **filters** on its columns; the relationship carries them to `Sales`. A measure reference does the same (implicit `CALCULATE`): `Customers[Customer Revenue] = [Total Revenue]`." }] },
          verdict: "pandas version: a `groupby` on the customer (Example 5).",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Context transition for one customer row",
            desc: "Inside the Customers row for customer 1, CALCULATE turns the row into the filter customer_id = 1. The relationship carries it to Sales, and the sum covers only customer 1's sales: 397.50.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "row", label: "Customers row", sub: "customer_id = 1", tone: "advanced" },
              { id: "flt", label: "filter", sub: "customer_id = 1", tone: "definition" },
              { id: "s", label: "Sales", sub: "customer 1's rows", shape: "db" },
              { id: "v", label: "397.5", tone: "result" },
            ],
            edges: [
              { from: "row", to: "flt", label: "CALCULATE" },
              { from: "flt", to: "s", label: "relationship" },
              { from: "s", to: "v", label: "SUM" },
            ],
            caption: "Customer 1's value from Example 5 (lesson output).",
          },
        },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "7",
      covers: ["Why it matters"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Share of total, year-to-date, top N and \"versus all\" all rely on `CALCULATE`: one measure can compare a selection to its own baseline.",
          "Misconception: `CALCULATE` **adds** to the filters. It **overrides** filters on the same column, **removes** them with `ALL`, and only otherwise adds.",
        ] },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "text", code: "CALCULATE(<expression>, <filter1>, <filter2>, ...)\nFILTER(<table>, <condition>)\nALL(<table or column>, ...)", caption: "The first argument is the expression (usually a measure); each later one is a filter: a boolean test on one column, a table from `FILTER` or `ALL`, or another modifier (from the lesson)." },
        { type: "table", columns: ["Function", "What it does"], rows: [
          ["`CALCULATE(expr, filters)`", "Evaluates `expr` in the current filter context changed by the filters."],
          ["`FILTER(table, condition)`", "Returns the rows of `table` for which the condition is true."],
          ["`ALL(table or column)`", "Returns all rows or values and so removes filters on them."],
          ["Boolean filter `Products[category] = \"Hardware\"`", "Replaces the filter on that column with the given values."],
        ] },
        { type: "code", lang: "python", code: "def revenue(ctx):            # ctx maps a column to the allowed values\n    d = fact\n    for col, vals in ctx.items():\n        d = d[d[col].isin(vals)]\n    return d[\"revenue\"].sum()", caption: "The lesson's pandas model: the context is a dictionary.", annotations: [
          { line: 1, note: "`ctx` maps a column to its allowed values." },
          { line: 4, note: "Each selection hides the rows outside it." },
          { line: 5, note: "The measure adds up what is left." },
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: a filter context is a set of selections",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: A filter context is a set of selections"],
      blocks: [
        { type: "code", lang: "python", code: "import numpy as np\nimport pandas as pd\n\nrng = np.random.default_rng(7)\ncountries = [\"UK\", \"Germany\", \"France\", \"Spain\"]\ncats = [\"Hardware\", \"Software\", \"Services\"]\ncustomers = pd.DataFrame({\n    \"customer_id\": range(1, 41),\n    \"customer_name\": [f\"Customer {i:02d}\" for i in range(1, 41)],\n    \"country\": [countries[i % 4] for i in range(40)],\n    \"segment\": [[\"Retail\", \"Corporate\"][(i // 4) % 2] for i in range(40)],\n})\nproducts = pd.DataFrame({\n    \"product_id\": range(1, 13),\n    \"product_name\": [f\"Product {i:02d}\" for i in range(1, 13)],\n    \"category\": [cats[i % 3] for i in range(12)],\n    \"unit_cost\": [float(10 + 5 * i) for i in range(12)],\n})\nn = 400\nsales = pd.DataFrame({\n    \"order_id\": range(1, n + 1),\n    \"order_date\": pd.to_datetime(\"2025-01-01\") + pd.to_timedelta(rng.integers(0, 365, n), unit=\"D\"),\n    \"customer_id\": rng.integers(1, 41, n),\n    \"product_id\": rng.integers(1, 13, n),\n    \"quantity\": rng.integers(1, 6, n),\n})\nsales[\"unit_price\"] = (sales[\"product_id\"].map(products.set_index(\"product_id\")[\"unit_cost\"]) * 1.5).round(2)\ncalendar = pd.DataFrame({\"date\": pd.date_range(\"2025-01-01\", \"2025-12-31\")})\ncalendar[\"year\"] = calendar[\"date\"].dt.year\ncalendar[\"quarter\"] = calendar[\"date\"].dt.quarter\ncalendar[\"month_number\"] = calendar[\"date\"].dt.month\ncalendar[\"month_name\"] = calendar[\"date\"].dt.strftime(\"%B\")\nsales[\"revenue\"] = sales[\"quantity\"] * sales[\"unit_price\"]\nfact = (sales.merge(customers, on=\"customer_id\").merge(products, on=\"product_id\")\n        .merge(calendar, left_on=\"order_date\", right_on=\"date\"))\ndef revenue(ctx):\n    d = fact\n    for col, vals in ctx.items():\n        d = d[d[col].isin(vals)]\n    return round(float(d[\"revenue\"].sum()), 2)\n\nprint(revenue({}))\nprint(revenue({\"category\": [\"Software\"]}))\nprint(revenue({\"category\": [\"Software\"], \"country\": [\"UK\"]}))", caption: "Lines 1 to 35: the same seeded model as Day 129. Lines 36 to 40: the measure as a function of a context dictionary.", annotations: [
          { line: 4, note: "Seeded generator: every run gives the same data." },
          { line: 36, note: "One function for every cell." },
          { line: 42, note: "No filters: the model total." },
          { line: 43, note: "A matrix row for Software." },
          { line: 44, note: "Plus a UK slicer." },
        ] },
        { type: "code", lang: "text", code: "67132.5\n20835.0\n4725.0", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "comparison", title: "One measure, three contexts", columns: [{ title: "ctx" }, { title: "revenue" }], rows: [
          { label: "grand total cell", cells: ["`{}`", "67,132.50"] },
          { label: "Software row", cells: ["`{category: [Software]}`", "20,835.00"] },
          { label: "Software row, UK slicer", cells: ["`{category: [Software], country: [UK]}`", "4,725.00"] },
        ], note: "The measure never changed; only the dictionary did (lesson output)." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: CALCULATE replaces a filter on the same column",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 2: CALCULATE replaces a filter on the same column"],
      blocks: [
        { type: "code", lang: "python", code: "def calculate(ctx, **changes):\n    new = dict(ctx)\n    for col, vals in changes.items():\n        if vals is None:\n            new.pop(col, None)      # ALL on that column\n        else:\n            new[col] = vals         # replace the selection\n    return revenue(new)\n\ncell = {\"category\": [\"Software\"], \"country\": [\"UK\"]}\nprint(revenue(cell))\nprint(calculate(cell, category=[\"Hardware\"]))", caption: "After the model and `revenue` function of Example 1 (its lines 1 to 41). `calculate` copies the context and sets the selection, as a boolean filter argument does.", annotations: [
          { line: 2, note: "Copy: the outer context is not changed." },
          { line: 5, note: "`None` plays `ALL` on that column." },
          { line: 7, note: "Otherwise the selection is replaced." },
          { line: 12, note: "`Hardware Revenue` in the Software by UK cell." },
        ] },
        { type: "code", lang: "text", code: "4725.0\n4005.0", caption: "Output shown in the lesson (re-run here: identical). 4,005.00 is the Hardware by UK figure from Day 129." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: ALL gives a share of total",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: ALL gives a share of total"],
      blocks: [
        { type: "code", lang: "python", code: "def revenue(ctx):\n    d = fact\n    for col, vals in ctx.items():\n        d = d[d[col].isin(vals)]\n    return float(d[\"revenue\"].sum())\n\nrows = []\nfor cat in [\"Hardware\", \"Services\", \"Software\"]:\n    num = revenue({\"category\": [cat]})\n    den = revenue({})\n    rows.append((cat, num, den, num / den))\nprint(pd.DataFrame(rows, columns=[\"category\", \"revenue\", \"all_revenue\", \"share\"]).round(4).to_string(index=False))\n\nuk_den = revenue({\"country\": [\"UK\"]})\nprint(round(revenue({\"category\": [\"Hardware\"], \"country\": [\"UK\"]}) / uk_den, 4))", caption: "After the model code of Example 1 (its lines 1 to 35); here `revenue` returns the unrounded sum.", annotations: [
          { line: 9, note: "Numerator: the category filter." },
          { line: 10, note: "Denominator: `ALL(Products)`, an empty context here." },
          { line: 14, note: "A UK slicer: the country filter is not on `Products`, so it stays." },
        ] },
        { type: "code", lang: "text", code: "category  revenue  all_revenue  share\nHardware  23227.5      67132.5 0.3460\nServices  23070.0      67132.5 0.3436\nSoftware  20835.0      67132.5 0.3104\n0.2851", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "dataframe", name: "Revenue Share", columns: ["revenue", "all_revenue", "share"], index: ["Hardware", "Services", "Software"], rows: [[23227.5, 67132.5, 0.346], [23070.0, 67132.5, 0.3436], [20835.0, 67132.5, 0.3104]], highlight: { cols: [2], tone: "result" }, caption: "Hardware: 34.6% when formatted as a percentage. With a UK slicer: 4,005.00 / 14,047.50 = **0.2851** (lesson output)." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: FILTER iterates rows",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 4: FILTER iterates rows"],
      blocks: [
        { type: "code", lang: "python", code: "large = fact[fact[\"revenue\"] > 300]\nprint(len(large), round(float(large[\"revenue\"].sum()), 2))\nprint(large.groupby(\"category\")[\"revenue\"].agg([\"count\", \"sum\"]).round(2).to_string())", caption: "After the model code of Example 1 (its lines 1 to 35).", annotations: [
          { line: 1, note: "The rows `FILTER(Sales, Sales[Revenue] > 300)` keeps." },
          { line: 3, note: "The matrix rows: the category filter on top of the condition." },
        ] },
        { type: "code", lang: "text", code: "56 22155.0\n          count     sum\ncategory               \nHardware     22  8497.5\nServices     16  6682.5\nSoftware     18  6975.0", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "margin", md: "56 rows, 22,155.00 in total; Hardware's row gives 8,497.50. The visual's filters **and** the `FILTER` condition both apply." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: context transition in a calculated column",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 5: Context transition in a calculated column"],
      blocks: [
        { type: "code", lang: "text", code: "Customers[Wrong Revenue] = SUM(Sales[Revenue])\nCustomers[Customer Revenue] = CALCULATE(SUM(Sales[Revenue]))", caption: "Two columns on `Customers` (from the lesson).", annotations: [
          { line: 1, note: "Row context only: the same total on every row." },
          { line: 2, note: "Context transition: each row becomes a filter." },
        ] },
        { type: "code", lang: "python", code: "total = round(float(sales[\"revenue\"].sum()), 2)\nwrong = pd.Series(total, index=customers[\"customer_id\"])\nright = sales.groupby(\"customer_id\")[\"revenue\"].sum().round(2)\nprint(pd.DataFrame({\"wrong_revenue\": wrong, \"customer_revenue\": right}).head(3).to_string())\nprint(round(float(right.sum()), 2), float(right.max()), int(right.idxmax()))", caption: "After the model code of Example 1 (its lines 1 to 35).", annotations: [
          { line: 2, note: "Without `CALCULATE`: the total repeated per customer." },
          { line: 3, note: "With the transition: a `groupby` on the customer." },
        ] },
        { type: "code", lang: "text", code: "             wrong_revenue  customer_revenue\ncustomer_id                                 \n1                  67132.5             397.5\n2                  67132.5             900.0\n3                  67132.5            1507.5\n67132.5 3195.0 13", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "dataframe", name: "Customers", columns: ["Wrong Revenue", "Customer Revenue"], index: [1, 2, 3], rows: [[67132.5, 397.5], [67132.5, 900.0], [67132.5, 1507.5]], highlight: { cols: [1], tone: "result" }, caption: "Customer values add up to the total, 67,132.50; the largest is customer 13 with 3,195.00 (lesson output)." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "CALCULATE on the job", columns: [{ title: "Built with" }, { title: "Lesson link" }], rows: [
          { label: "Share of total", cells: ["`ALL`; still responds to a country slicer", "Example 3"] },
          { label: "Segment definitions", cells: ["\"Large order revenue\" or \"Corporate revenue\" with `FILTER` and boolean filters: a segment against the total, no new table", "Example 4"] },
          { label: "Customer attributes", cells: ["lifetime revenue by context transition, then banded into tiers for a slicer", "Example 5"] },
          { label: "Benchmarks in one visual", cells: ["\"versus Hardware\" or \"versus all\": `CALCULATE` replaces or removes the grouping filter", "Example 2"] },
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
        { type: "bullets", style: "cross", items: [
          "Expecting `CALCULATE([m], Products[category] = \"Hardware\")` to give blank in the Software row. It replaces the filter and returns Hardware.",
          "Removing more filters than intended: `ALL(Sales)` also clears filters on `Products` and `Customers` (the expanded fact table), so a share ignores a country slicer too. Name the table or column that holds the filter.",
          "`SUM(Sales[Revenue])` in a calculated column: the same total on every row. Wrap it in `CALCULATE` or use a measure.",
          "`FILTER` over a large table when a boolean column condition would do: slower and harder to read.",
          "Forgetting that `ALL` also removes slicer selections on that table, so a share can ignore a slicer unintentionally.",
        ] },
        { type: "glossary", items: [
          { term: "filter context", md: "headings, slicers, filter panes, through relationships." },
          { term: "CALCULATE", md: "`CALCULATE(expr, filters)`; same-column filters are replaced." },
          { term: "ALL", md: "`ALL(table)` or `ALL(column)` removes filters; share = measure / `CALCULATE(measure, ALL(...))`." },
          { term: "FILTER", md: "`FILTER(table, condition)` iterates; context transition: row becomes filter." },
          { term: "pandas model", md: "a dictionary of selected values per column." },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 131 preview",
      kicker: "16",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Without the lesson", md: "write the DAX for `Software Revenue`, `Category Share` and `Revenue over 300`." },
          { title: "Reproduce", md: "the three numbers for the Services row with the dictionary-based `revenue` function." },
          { title: "Check", md: "Services revenue 23,070.00; share of the total 0.3436.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 131 (time intelligence)", md: "YTD, previous period, same period last year and rolling periods are all `CALCULATE` with a changed date filter. Write down the date filter of the March cell of a monthly matrix, and how you would change it to show February." },
      ],
    },
  ],
  takeaways: [
    "Filter context is the set of filters from headings, slicers and filter panes, carried through relationships.",
    "`CALCULATE` evaluates an expression in a changed context: a filter on a column replaces the existing filter on that column.",
    "`ALL` removes filters from a table or column; it is the usual denominator of a share.",
    "`FILTER` iterates rows and returns those that pass a condition.",
    "Context transition turns the current row into filters; measure references do it automatically.",
  ],
  omittedCode: [
    { index: 8, reason: "Repeats the model and revenue function of Example 1 (block 5, its first 41 lines) unchanged; the calculate helper and its calls are shown verbatim as an excerpt." },
    { index: 11, reason: "Repeats the model code of Example 1 (block 5) unchanged up to the revenue function; from that function (with its unrounded return) to the end the block is shown verbatim as an excerpt." },
    { index: 14, reason: "Repeats the model code of Example 1 (block 5, its first 35 lines) unchanged; the FILTER lines after it are shown verbatim as an excerpt." },
    { index: 17, reason: "Repeats the model code of Example 1 (block 5, its first 35 lines) unchanged; the context-transition lines after it are shown verbatim as an excerpt." },
  ],
});
