import { defineHandwrittenNote } from "../../../lib/dual/types";

const SALES_COLS = ["Date", "Region", "Product", "Qty", "Amount"];
const SALES_ROWS: (string | number)[][] = [
  ["2025-01-05", "North", "Pen", 3, 30],
  ["2025-01-20", "South", "Pen", 1, 10],
  ["2025-02-03", "North", "Book", 2, 40],
  ["2025-02-14", "East", "Book", 5, 100],
  ["2025-03-02", "North", "Pen", 4, 40],
  ["2025-03-15", "South", "Book", 1, 20],
  ["2025-03-28", "East", "Pen", 2, 20],
];

/** Handwritten counterpart of content/daily/days/a096.md (Daily analyst day 96). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a096",
  sourceHash: "019567177ec9",
  title: "Day 96: PivotTables: Rows, Columns, Values, grouping, calculated fields, slicers and refresh",
  summary: "A PivotTable summarises a source Table through a pivot cache: fields dragged into Rows, Columns, Values and Filters build the grid, Value Field Settings choose the summary, dates and numbers group into periods and ranges, calculated fields work on totals, slicers filter, and nothing changes until a refresh; each step is replicated with pandas pivot_table and groupby.",
  author: "F3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP2b", notes: ["Content: passed. sourceHash matches; read side by side with daily/days/a096.md in full. Pivot cache and refresh, the four areas, Count default on text or blanks, Show Values As, date and number grouping, calculated field as a ratio of sums (North 110/9 = 12.22 vs 13.33), slicers and GETPIVOTDATA all match the lesson; every printed value and highlight is correct; all source code verbatim; every annotation line checked by splitting the code; the cache and refresh sequence diagram has the right edge order.", "Visual: passed. 1280 and 390 px, light and dark: HTTP 200, 0 console errors, 0 horizontal overflow, 0 clipped SVG text, 0 contrast failures (qa/p2b-visual-desktop.json, qa/p2b-visual-mobile.json); every drawn figure screenshotted (qa/screens/P2b) and read. PDF 17 pages: all 20 section headings present, no out-of-page text, no blank pages (qa/p2b-pdf.json). Engine-wide only (not failed): raw markdown in SVG table cells and node subs, mid-token wraps at 390 px (B2s 7)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Build a PivotTable from an Excel Table with the **Rows, Columns, Values and Filters** areas.",
          "Change the summary (Sum, Count, Average, % of total) and say why a Values field sometimes defaults to **Count**.",
          "Group dates into months, quarters, years and numbers into ranges.",
          "Add a calculated field and explain why it works on **totals**, not row by row.",
          "Use slicers, refresh after data changes, and replicate each step with `pivot_table` and `groupby`.",
        ] },
      ],
    },
    {
      id: "what-a-pivot-does",
      heading: "What a PivotTable does",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "What a PivotTable does"],
      blocks: [
        { type: "callout", tone: "definition", title: "PivotTable", md: "An **interactive summary** of a table: choose the row labels, the column labels and what is added up, and Excel builds the grid. The drag-and-drop version of Day 95's one-`SUMIFS`-per-cell grid and of pandas `pivot_table` / `groupby`." },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Source Table → hidden pivot cache → PivotTable",
            desc: "When a pivot is made, Excel copies the source, ideally an Excel Table with a clean header row and no blank columns, into a hidden pivot cache. The pivot reads the cache, not the sheet, so it shows old numbers until Refresh re-reads the source into the cache.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "Source: Excel Table", sub: "clean header, no blank columns; grows (Day 91)", shape: "db" },
              { id: "cache", label: "Pivot cache", sub: "hidden copy made at creation", shape: "db", tone: "definition" },
              { id: "pivot", label: "PivotTable", sub: "reads the cache", tone: "result" },
              { id: "refresh", label: "Refresh", sub: "re-read the source", shape: "pill", tone: "warning" },
            ],
            edges: [
              { id: "e1", from: "src", to: "cache", label: "copied once" },
              { id: "e2", from: "cache", to: "pivot", label: "summarised" },
              { id: "e3", from: "refresh", to: "cache", label: "updates", style: "dashed" },
            ],
            notes: [{ target: "src", md: "A column with no header name stops a pivot from being created.", tone: "warning", side: "bottom" }],
          },
        },
        { type: "comparison", title: "PivotTable vs formulas", columns: [{ title: "PivotTable" }, { title: "SUMIFS / pandas" }], rows: [
          { label: "Built by", cells: ["dragging fields", "writing formulas / code"] },
          { label: "Change the shape", cells: ["seconds", "rewrite"] },
          { label: "Recalculates when data changes", cells: ["**no**: refresh", "`SUMIFS` yes; pandas when rerun"] },
        ] },
      ],
    },
    {
      id: "building-one",
      heading: "Building one",
      kicker: "3",
      layout: "wide",
      covers: ["Building one"],
      blocks: [
        { type: "steps", items: [
          { title: "Click inside the Table", md: "Insert, then PivotTable." },
          { title: "Accept the proposal", md: "The Table as source, a new worksheet as the place." },
          { title: "Drag fields into the four areas", md: "PivotTable Fields pane lists the column names." },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The four areas of the Fields pane",
            desc: "Region dragged into Rows gives one row per region. Product into Columns gives one column per product. Amount into Values gives the summed amount. A field in Filters adds a drop-down above the pivot that restricts the whole report. Grand totals appear on the right and at the bottom.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "fields", label: "Fields pane", sub: "Date, Region, Product, Qty, Amount", shape: "doc" },
              { id: "rows", label: "Rows: Region", sub: "one row per distinct value", tone: "definition" },
              { id: "cols", label: "Columns: Product", sub: "one column per distinct value", tone: "definition" },
              { id: "vals", label: "Values: Sum of Amount", sub: "numbers to summarise", tone: "result" },
              { id: "filt", label: "Filters", sub: "drop-down over the whole report" },
              { id: "grid", label: "two-way grid + grand totals", sub: "switch off on the Design tab", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "fields", to: "rows" },
              { from: "fields", to: "cols" },
              { from: "fields", to: "vals" },
              { from: "fields", to: "filt" },
              { from: "rows", to: "grid" },
              { from: "cols", to: "grid" },
              { from: "vals", to: "grid" },
            ],
          },
        },
      ],
    },
    {
      id: "summarising-values",
      heading: "Summarising values",
      kicker: "4",
      covers: ["Summarising values"],
      blocks: [
        { type: "comparison", title: "Value Field Settings", columns: [{ title: "Options" }], rows: [
          { label: "Summarize Values By", cells: ["Sum, Count (non-empty), Count Numbers, Average, Max, Min, Product"] },
          { label: "Show Values As", cells: ["% of Grand Total, % of Column Total, % of Row Total, difference from previous item: presentation only"] },
          { label: "Same field twice", cells: ["once as a sum, once as a percentage"] },
        ] },
        {
          type: "compare",
          left: { title: "Every cell numeric", tone: "result", blocks: [{ type: "prose", md: "Excel defaults to **Sum of Amount**." }] },
          right: { title: "One text number or blank", tone: "warning", blocks: [{ type: "prose", md: "Excel defaults to **Count of Amount**: a count of rows, not a total (Day 91's text-number problem)." }] },
          verdict: "Fix: repair the data, then refresh. Not the label.",
        },
      ],
    },
    {
      id: "grouping",
      heading: "Grouping",
      kicker: "5",
      covers: ["Grouping"],
      blocks: [
        { type: "comparison", title: "Right-click → Group", columns: [{ title: "How" }, { title: "Watch out" }], rows: [
          { label: "Dates", cells: ["Months, Quarters, Years (combinable); adds helper fields `Months`, `Quarters`, `Years`", "Months **without** Years merges January of different years; text dates or blanks cannot be grouped"] },
          { label: "Numbers", cells: ["start, end, step (e.g. 100 → 0-99, 100-199…)", ""] },
          { label: "Text items", cells: ["select several → Group Selection (manual)", ""] },
        ], note: "Recent Excel versions may group a date field automatically." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["Date", "Amount"], rows: [["2025-01-05", 30], ["2025-01-20", 10], ["2025-02-03", 40], ["2025-02-14", 100], ["2025-03-02", 40], ["2025-03-15", 20], ["2025-03-28", 20]] }],
          op: "Group Date by Months (and Years)",
          opLang: "text",
          output: { type: "table", columns: ["Month", "Sum of Amount"], rows: [["2025-01", 40], ["2025-02", 140], ["2025-03", 80]] },
          caption: "Totals from Example 3's output.",
        },
      ],
    },
    {
      id: "calculated-fields",
      heading: "Calculated fields",
      kicker: "6",
      covers: ["Calculated fields"],
      blocks: [
        { type: "callout", tone: "definition", title: "Calculated field", md: "A field defined by a formula on other fields, e.g. `=Amount/Qty` (PivotTable Analyze → Fields, Items & Sets → Calculated Field). Evaluated on the **summed** values. Field names and arithmetic only: no cell references, no lookups." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Sum first, then divide: a ratio of totals",
            desc: "In a pivot row where Amount sums to 200 and Qty sums to 10, the calculated field Amount/Qty is 200/10 = 20, the weighted average price. It is not the average of each row's price, and the two disagree whenever quantities differ.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "rows", label: "rows of one pivot item", shape: "doc" },
              { id: "sa", label: "Sum of Amount = 200", tone: "definition" },
              { id: "sq", label: "Sum of Qty = 10", tone: "definition" },
              { id: "cf", label: "200 / 10 = 20", sub: "weighted average price", tone: "result" },
              { id: "no", label: "NOT mean of row prices", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "rows", to: "sa", label: "sum" },
              { from: "rows", to: "sq", label: "sum" },
              { from: "sa", to: "cf" },
              { from: "sq", to: "cf" },
              { from: "rows", to: "no", style: "dotted" },
            ],
          },
        },
      ],
    },
    {
      id: "slicers-filters",
      heading: "Slicers and filters",
      kicker: "7",
      covers: ["Slicers and filters"],
      blocks: [
        { type: "comparison", title: "Ways to filter a pivot", columns: [{ title: "How" }, { title: "Note" }], rows: [
          { label: "Filters area", cells: ["drop-down above the pivot", "state hidden in the drop-down"] },
          { label: "Slicer", cells: ["PivotTable Analyze → Insert Slicer → tick Region", "visible buttons; `Ctrl` selects several"] },
          { label: "Report Connections", cells: ["one slicer → several pivots", "one click filters a dashboard (Day 97)"] },
          { label: "Timeline", cells: ["the date version of a slicer", ""] },
        ] },
      ],
    },
    {
      id: "refreshing",
      heading: "Refreshing",
      kicker: "8",
      covers: ["Refreshing"],
      blocks: [
        {
          type: "compare",
          left: { title: "Source = Excel Table", tone: "result", blocks: [{ type: "prose", md: "Refresh picks up **new rows**." }] },
          right: { title: "Source = plain range", tone: "warning", blocks: [{ type: "prose", md: "Rows under the range are **not** included until you change the data source." }] },
        },
        { type: "bullets", style: "arrow", items: [
          "Right-click → Refresh, or Data → Refresh All (`Ctrl+Alt+F5`): every pivot and connection.",
          "A refresh can reset column widths: untick \"Autofit column widths on update\".",
          "Pivot cells are **output**: typing over one is refused.",
          "Formulas on a pivot: `GETPIVOTDATA`, inserted when you click a pivot cell while typing `=`.",
        ] },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "9",
      covers: ["Why it matters"],
      blocks: [
        { type: "prose", md: "The fastest way to answer \"what happened, by what\". Checking a pivot against `SUMIFS` or `groupby` proves a summary is complete." },
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "prose", md: "\"The pivot is always up to date.\"" }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "prose", md: "It is only as current as the **last refresh**." }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "10",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "table", columns: ["Area or setting", "What it does"], rows: [
          ["Rows", "One row per distinct value."],
          ["Columns", "One column per distinct value."],
          ["Values", "Field to summarise: Sum, Count, Average…"],
          ["Filters", "Drop-down above the pivot that filters everything."],
          ["Value Field Settings", "Summary function and Show Values As."],
          ["Group", "Dates (months, quarters, years) or numbers (start, end, step)."],
          ["Calculated Field", "Formula on fields, evaluated on their totals."],
          ["Slicer / Timeline", "Buttons that filter one or several pivots."],
          ["Refresh / Refresh All", "Re-read the source into the pivot cache."],
        ], caption: "No formula builds a pivot: it is built in the Fields pane." },
        { type: "code", lang: "text", code: "=GETPIVOTDATA(\"Amount\", $A$3, \"Region\", \"North\")", annotations: [{ line: 1, note: "Data field, any cell of the pivot, then field/item pairs." }] },
        { type: "code", lang: "python", code: "df.pivot_table(index=\"Region\", columns=\"Product\", values=\"Amount\", aggfunc=\"sum\", margins=True)\ndf.groupby(\"Region\")[\"Amount\"].agg([\"sum\", \"count\", \"mean\"])", caption: "pandas counterparts (a `df` with these columns is assumed).", annotations: [
          { line: 1, note: "index = Rows, columns = Columns, values + aggfunc = Values, `margins` = Grand Totals." },
          { line: 2, note: "Several summaries of one field." },
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: Rows, Columns and Values",
      kicker: "11",
      layout: "wide",
      covers: ["Learn by example", "Example 1: Rows, Columns and Values"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "table", columns: SALES_COLS, rows: SALES_ROWS }],
          op: "Rows: Region · Columns: Product · Values: Sum of Amount",
          opLang: "text",
          output: { type: "table", columns: ["Region", "Book", "Pen", "Grand Total"], rows: [["East", 100, 20, 120], ["North", 40, 70, 110], ["South", 20, 10, 30], ["Grand Total", 160, 100, 260]], highlightRows: [1] },
          caption: "Rows in, summary out (values from the lesson's output). North: 40 books + 70 pens = 110; grand total 260.",
        },
        { type: "code", lang: "python", code: "import pandas as pd\n\nsales = pd.DataFrame({\n    \"Date\": pd.to_datetime([\"2025-01-05\", \"2025-01-20\", \"2025-02-03\", \"2025-02-14\", \"2025-03-02\", \"2025-03-15\", \"2025-03-28\"]),\n    \"Region\": [\"North\", \"South\", \"North\", \"East\", \"North\", \"South\", \"East\"],\n    \"Product\": [\"Pen\", \"Pen\", \"Book\", \"Book\", \"Pen\", \"Book\", \"Pen\"],\n    \"Qty\": [3, 1, 2, 5, 4, 1, 2],\n    \"Amount\": [30, 10, 40, 100, 40, 20, 20],\n})\npt = sales.pivot_table(index=\"Region\", columns=\"Product\", values=\"Amount\", aggfunc=\"sum\", margins=True, margins_name=\"Grand Total\", fill_value=0)\nprint(pt.to_string())", annotations: [
          { line: 10, note: "`margins=True` = Grand Totals; `fill_value=0` for empty combinations." },
        ] },
        { type: "code", lang: "text", code: "Product      Book  Pen  Grand Total\nRegion                             \nEast          100   20          120\nNorth          40   70          110\nSouth          20   10           30\nGrand Total   160  100          260", caption: "Output shown in the lesson." },
        { type: "comparison", title: "Small differences", columns: [{ title: "PivotTable" }, { title: "pivot_table" }], rows: [
          { label: "No rows for a combination", cells: ["empty cell (or \"For empty cells show\")", "`NaN` unless `fill_value`"] },
          { label: "Row order", cells: ["alphabetical by default", "alphabetical by default"] },
        ] },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: Value Field Settings",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 2: Value Field Settings"],
      blocks: [
        { type: "code", lang: "python", code: "import pandas as pd\n\nsales = pd.DataFrame({\n    \"Region\": [\"North\", \"South\", \"North\", \"East\", \"North\", \"South\", \"East\"],\n    \"Amount\": [30, 10, 40, 100, 40, 20, 20],\n})\ng = sales.groupby(\"Region\")[\"Amount\"].agg(Sum=\"sum\", Count=\"count\", Average=\"mean\")\ng[\"PctOfTotal\"] = (g[\"Sum\"] / g[\"Sum\"].sum() * 100).round(1)\nprint(g.round(2).to_string())\n\n# one amount typed as text: what the pivot would count\namounts = pd.Series([30, 10, \"40\", 100])\nnumeric = amounts[amounts.map(lambda v: isinstance(v, (int, float)))]\nprint(len(amounts), len(numeric), numeric.sum())", annotations: [
          { line: 7, note: "Each Value Field Setting = one more aggregation." },
          { line: 8, note: "Show Values As: % of Grand Total." },
          { line: 12, note: "`\"40\"` is text." },
        ] },
        { type: "code", lang: "text", code: "        Sum  Count  Average  PctOfTotal\nRegion                                 \nEast    120      2    60.00        46.2\nNorth   110      3    36.67        42.3\nSouth    30      2    15.00        11.5\n4 3 140", caption: "Output shown in the lesson." },
        {
          type: "compare",
          left: { title: "Default: Count of Amount", tone: "warning", blocks: [{ type: "prose", md: "One text cell → the pivot shows **4** for the column." }] },
          right: { title: "Sum chosen by hand", tone: "definition", blocks: [{ type: "prose", md: "Adds the three numbers only: **140**. pandas needs `pd.to_numeric` to repair the column." }] },
        },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: grouping dates and numbers",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 3: Grouping dates and numbers"],
      blocks: [
        { type: "code", lang: "python", code: "import pandas as pd\n\nsales = pd.DataFrame({\n    \"Date\": pd.to_datetime([\"2025-01-05\", \"2025-01-20\", \"2025-02-03\", \"2025-02-14\", \"2025-03-02\", \"2025-03-15\", \"2025-03-28\"]),\n    \"Amount\": [30, 10, 40, 100, 40, 20, 20],\n})\nby_month = sales.groupby(sales[\"Date\"].dt.to_period(\"M\"))[\"Amount\"].sum()\nprint(by_month.to_string())\nprint(sales[\"Date\"].dt.quarter.value_counts().to_dict())\n\nbins = pd.cut(sales[\"Amount\"], bins=[0, 50, 100, 150], right=False)\nprint(sales.groupby(bins, observed=False)[\"Amount\"].agg([\"count\", \"sum\"]).to_string())", annotations: [
          { line: 7, note: "`to_period(\"M\")` keeps the year = Months **and** Years in Excel." },
          { line: 9, note: "Group by Quarters." },
          { line: 11, note: "Group numbers: start 0, step 50; `right=False` includes the lower bound." },
        ] },
        { type: "code", lang: "text", code: "Date\n2025-01     40\n2025-02    140\n2025-03     80\nFreq: M\n{1: 7}\n            count  sum\nAmount                \n[0, 50)         6  160\n[50, 100)       0    0\n[100, 150)      1  100", caption: "Output shown in the lesson." },
        {
          type: "transform",
          inputs: [{ type: "array", name: "Amount", values: [30, 10, 40, 100, 40, 20, 20] }],
          op: "Group by 50, starting at 0",
          opLang: "text",
          output: { type: "table", columns: ["range", "count", "sum"], rows: [["[0, 50)", 6, 160], ["[50, 100)", 0, 0], ["[100, 150)", 1, 100]] },
          caption: "100 falls in [100, 150): the lower bound is included, as in Excel's number grouping. All seven orders are in quarter 1.",
        },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: a calculated field is a ratio of sums",
      kicker: "14",
      layout: "two-col",
      covers: ["Example 4: A calculated field is a ratio of sums"],
      blocks: [
        { type: "code", lang: "python", code: "import pandas as pd\n\nsales = pd.DataFrame({\n    \"Region\": [\"North\", \"South\", \"North\", \"East\", \"North\", \"South\", \"East\"],\n    \"Qty\": [3, 1, 2, 5, 4, 1, 2],\n    \"Amount\": [30, 10, 40, 100, 40, 20, 20],\n})\ng = sales.groupby(\"Region\")[[\"Amount\", \"Qty\"]].sum()\ng[\"CalculatedField\"] = (g[\"Amount\"] / g[\"Qty\"]).round(2)\nsales[\"Price\"] = sales[\"Amount\"] / sales[\"Qty\"]\ng[\"MeanOfRowPrices\"] = sales.groupby(\"Region\")[\"Price\"].mean().round(2)\nprint(g.to_string())", annotations: [
          { line: 9, note: "Calculated field `AvgPrice = Amount/Qty`: sum, then divide." },
          { line: 10, note: "A `Price` column on the Table, averaged: the other number." },
        ] },
        { type: "code", lang: "text", code: "        Amount  Qty  CalculatedField  MeanOfRowPrices\nRegion                                               \nEast       120    7            17.14            15.00\nNorth      110    9            12.22            13.33\nSouth       30    2            15.00            15.00", caption: "Output shown in the lesson." },
        {
          type: "compare",
          left: { title: "Calculated field (North)", tone: "result", blocks: [{ type: "prose", md: "110 / 9 = **12.22**: weighted average price." }] },
          right: { title: "Mean of row prices (North)", tone: "warning", blocks: [{ type: "prose", md: "(10 + 20 + 10) / 3 = **13.33**: needs a `Price` column in the Table, averaged in the pivot." }] },
        },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: slicer and refresh",
      kicker: "15",
      layout: "two-col",
      covers: ["Example 5: Slicer and refresh"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "sequence",
            title: "A new row stays invisible to the pivot until Refresh",
            desc: "The slicer filters to North: the pivot shows 70. A North order of 25 is added to the Table, but the pivot reads the cache and still shows 70. After Refresh the cache is re-read and North shows 95. Clearing the slicer shows all regions.",
            provenance: "conceptual",
            lanes: [{ id: "tbl", label: "Table" }, { id: "cache", label: "pivot cache" }, { id: "pv", label: "pivot (slicer North)" }],
            nodes: [
              { id: "t1", label: "30, 10, 40", lane: "tbl" },
              { id: "c1", label: "copy", lane: "cache" },
              { id: "p1", label: "North 70", lane: "pv" },
              { id: "t2", label: "+ North 25", lane: "tbl", tone: "warning" },
              { id: "p2", label: "still North 70", lane: "pv", tone: "warning" },
              { id: "c2", label: "Refresh: re-read", lane: "cache", tone: "definition" },
              { id: "p3", label: "North 95", lane: "pv", tone: "result" },
            ],
            edges: [
              { from: "t1", to: "c1", kind: "message" },
              { from: "c1", to: "p1", kind: "message" },
              { from: "t2", to: "p2", label: "no change", style: "dotted" },
              { from: "t2", to: "c2", kind: "message", label: "Refresh" },
              { from: "c2", to: "p3", kind: "message" },
            ],
          },
        },
        { type: "code", lang: "python", code: "import pandas as pd\n\nsales = pd.DataFrame({\"Region\": [\"North\", \"South\", \"North\"], \"Amount\": [30, 10, 40]})\ncache = sales.copy()\ndef pivot(df, region=None):\n    d = df if region is None else df[df[\"Region\"] == region]\n    return d.groupby(\"Region\")[\"Amount\"].sum().to_dict()\n\nprint(pivot(cache, \"North\"))\nsales.loc[len(sales)] = [\"North\", 25]\nprint(pivot(cache, \"North\"))\ncache = sales.copy()\nprint(pivot(cache, \"North\"))\nprint(pivot(cache))", annotations: [
          { line: 4, note: "`cache` plays the pivot cache." },
          { line: 5, note: "`region` plays the slicer." },
          { line: 12, note: "The refresh." },
          { line: 14, note: "Slicer cleared: all regions." },
        ] },
        { type: "code", lang: "text", code: "{'North': 70}\n{'North': 70}\n{'North': 95}\n{'North': 95, 'South': 10}", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "16",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "PivotTables at work", columns: [{ title: "How" }, { title: "From" }], rows: [
          { label: "Fast ad-hoc answers", cells: ["revenue by region and product in under a minute; drag again for the next question", "Ex. 1"] },
          { label: "Monthly / quarterly reporting", cells: ["group the date field into months and years → trend table for a chart", "Ex. 3"] },
          { label: "Reconciliation", cells: ["pivot grand total vs `SUM` of source vs `SUMIFS`: a dropped row shows (e.g. a text number)", "Ex. 2"] },
          { label: "Unit economics", cells: ["calculated field: weighted average price or margin per region", "Ex. 4"] },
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
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "prose", md: "Reading \"Count of Amount\" as a total; grouping by Months only." }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "prose", md: "Fix the text/blank in the source and refresh; group Months **and** Years." }] },
        },
        { type: "bullets", style: "cross", items: [
          "Plain-range source: new rows missing after refresh.",
          "Expecting a calculated field to average row ratios.",
          "Typing over a pivot cell, or formulas on visible cell addresses that move: use `GETPIVOTDATA`.",
          "Forgetting to refresh after correcting the source.",
        ] },
        { type: "glossary", items: [
          { term: "Areas", md: "Rows, Columns, Values, Filters; Insert → PivotTable; Fields pane" },
          { term: "Value Field Settings", md: "summary function and Show Values As" },
          { term: "Group", md: "months, quarters, years; numbers by step" },
          { term: "Calculated Field", md: "ratio of sums" },
          { term: "Slicer / Refresh All", md: "filters / re-reads the source" },
          { term: "pandas", md: "`pivot_table(index, columns, values, aggfunc, margins=True)`" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 97 preview",
      kicker: "18",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Layout on paper", md: "\"Monthly revenue by region\": what goes in Rows, Columns, Values, Filters, and which grouping." },
          { title: "pandas", md: "Same grid with `pivot_table`." },
          { title: "Check", md: "Grand total = sum of Amount; one calculated ratio = sum of Amount / sum of Qty." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 97 (charts and dashboards)", md: "For Example 3's monthly totals (40, 140, 80), decide in one sentence: column, line or pie, and why." },
      ],
    },
  ],
  takeaways: [
    "A PivotTable summarises a source Table with Rows, Columns, Values and Filters, reading a pivot cache.",
    "Values default to Count when the field holds text or blanks: fix the data, then refresh.",
    "Group dates by Months **and** Years; numbers by start, end and step.",
    "A calculated field divides summed fields: a ratio of totals, not an average of row ratios.",
    "A pivot is only as current as its last refresh; a Table source picks up new rows.",
    "Check a pivot against `SUMIFS` or `pivot_table(..., margins=True)`.",
  ],
});
