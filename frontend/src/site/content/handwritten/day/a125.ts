import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a125.md (Daily analyst day 125). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a125",
  sourceHash: "d841a14af15d",
  title: "Day 125: Power Query in Power BI: Applied Steps, common transformations, merges, dependencies, parameters and query folding",
  summary: "Power Query records every cleaning action as an Applied Step written in M and replays it on refresh; the common transformations each have a pandas twin, a row count after every step catches merges that multiply rows, staging queries and Reference set a dependency graph refreshed in topological order, parameters replace hard-coded values, and query folding pushes filters to the source until a step breaks it.",
  author: "TA04",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX2", notes: ["lead: fixed overlapping walkthrough steps in the unmatched-keys example ([5,7]/[6,8] -> [5,5]/[6,6]/[7,8]) per HTA04 [minor].", "HX2 re-check: walkthrough now [3,4], [5,5], [6,6], [7,8], equal to HTA04's right text. Counted the rendered code from 1: 1 import, 2 blank, 3 sales, 4 customers, 5 left merge, 6 inner merge, 7 print(left), 8 print rows; no range overlaps and none covers the blank line 2. Gate day:a125 passed; static/PDF dl-fix-2 clean. DOM: dl-fix-2 desktop+mobile scan has bad:[] and overflow 0 for this day in light and dark.", "Content: read side by side with daily/days/a125.md in full; every ##/### heading taught. Gate (handwrittenNotes, incl. sourceHash and verbatim code) passed. All 5 printed python run/local blocks of the source re-run with ./.venv-daily/bin/python -I: stdout identical to the printed output. Script check: each omittedCode block's hidden prefix is only the imports and the unchanged generator (make_model, messy_inputs, clean_sales), and each excerpt is its exact verbatim tail; every annotation and walkthrough line ref lands on the intended code line. Toy merge table (3 orders -> 5 rows) is labelled Illustrative and is arithmetically right. Dependency diagram arrows point from a query to its users, as the caption says, and match Example 4. New example (left 3 rows vs inner 2) re-run by the gate: identical.", "Visual (text evidence only): static check (TN_LABEL=daily-analyst-04) 9 drawn diagrams, broken/longLines/crowded all empty. PDF 18 pages: every heading and every code first/last line present, no out-of-page text, no overlaps, no blank pages. Diagram specs read: edges follow the real data or control flow, node values on provenance-real figures match the lesson output, tones consistent. The Products node in the dependency diagram has no edges, which is right: it has no dependencies.", "[minor] visual, merges-multiply / example 'The reverse effect: unmatched keys in a left merge', walkthrough | step 2 `{ lines: [5, 7], md: \"Left merge: the row **stays**, with a null (`NaN`) in the new column.\" }` and step 3 `{ lines: [6, 8], md: \"Inner merge **drops** it: 2 rows instead of 3.\" }` overlap: step 2 highlights line 6 (the inner merge) and step 3 highlights line 7 (the print of the left result) | `{ lines: [5, 5], md: \"Left merge: the row **stays**, with a null (`NaN`) in the new column.\" }, { lines: [6, 6], md: \"Inner merge **drops** it.\" }, { lines: [7, 8], md: \"Line 7 prints the left result (order 3 kept with `NaN`); line 8: 3 rows for left, 2 for inner.\" }`", "DOM (lead's scan qa/tn/daily-analyst-04-visual-{desktop,mobile}.json, light and dark): status 200, overflow 0, switcher present, one h1, no heading skips, no empty, clipped or overlapping SVG, no contrast findings, no console errors. No screenshots taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Describe the Power Query Editor and the idea of **Applied Steps**, and read the M text each step produces.",
          "Apply the common transformations (remove duplicates, filter rows, change type, trim text, add a column, merge queries, group by) and **predict the row count** after each.",
          "Explain query dependencies, staging queries and **Reference versus Duplicate**, and work out a refresh order from a dependency list.",
          "Use a **parameter** to change a filter without editing steps, and explain what **query folding** is and what breaks it.",
        ] },
      ],
    },
    {
      id: "applied-steps",
      heading: "The Power Query Editor and Applied Steps",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "The Power Query Editor and Applied Steps"],
      blocks: [
        { type: "callout", tone: "definition", title: "Power Query", md: "The data preparation tool inside Power BI (the same engine as in Excel, Days 98 and 99), opened with `Transform data`. Left: the list of **queries**, one per table. Right: the selected query's **Applied Steps**, one named step per action, in order." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Applied Steps: each step takes the previous step's output",
            desc: "Source reads the file, Promoted makes the first row the headers, Typed sets the column types, Distinct removes duplicate rows, Positive keeps quantity above zero. Each step's input is the previous step's output; clicking an earlier step shows the data at that point. On refresh Power BI replays every step on the new data; the source file is never changed.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "s", label: "Source", sub: "read the file", shape: "db" },
              { id: "p", label: "Promoted", sub: "headers", tone: "definition" },
              { id: "t", label: "Typed", sub: "column types", tone: "definition" },
              { id: "d", label: "Distinct", sub: "no duplicates", tone: "definition" },
              { id: "f", label: "Positive", sub: "quantity > 0", tone: "result" },
            ],
            edges: [
              { from: "s", to: "p" },
              { from: "p", to: "t" },
              { from: "t", to: "d" },
              { from: "d", to: "f" },
            ],
            caption: "Refresh **replays** every step on the new data: repeatable, and nothing is changed in the source file.",
          },
        },
        { type: "glossary", items: [
          { term: "M language", md: "every step written as text: formula bar or `Advanced Editor`" },
          { term: "`let ... in`", md: "each line in `let` is a named step referring to the previous one; the name after `in` is the result" },
        ] },
      ],
    },
    {
      id: "transformations",
      heading: "The common transformations",
      kicker: "3",
      layout: "wide",
      covers: ["The common transformations"],
      blocks: [
        { type: "table", columns: ["Power Query step", "M function", "pandas equivalent"], rows: [
          ["Remove duplicates (keeps the first of each identical row)", "`Table.Distinct`", "`drop_duplicates()`"],
          ["Filter rows", "`Table.SelectRows`", "boolean mask `df[df.col > 0]`"],
          ["Change type (text, whole, decimal, date): set it **early**", "`Table.TransformColumnTypes`", "`pd.to_datetime`, `astype`"],
          ["Trim, Clean, Capitalize Each Word", "`Text.Trim`, `Text.Proper`", "`str.strip()`, `str.title()`"],
          ["Add custom column, e.g. revenue = quantity x unit_price", "`Table.AddColumn`", "`df.assign(...)`"],
          ["Merge queries: a join on a key, then expand columns", "`Table.NestedJoin`", "`merge(how=\"left\")`"],
          ["Group by", "`Table.Group`", "`groupby().agg()`"],
          ["Parameter", "named query with `IsParameterQuery`", "function argument"],
        ], caption: "Each step has a pandas twin." },
        {
          type: "compare",
          left: { title: "Looks the same to a human", tone: "warning", blocks: [{ type: "code", lang: "text", code: "\"  customer 03 \"" }] },
          right: { title: "After Trim + Capitalize", tone: "result", blocks: [{ type: "code", lang: "text", code: "\"Customer 03\"" }] },
          verdict: "The examples print the **row count after every step**: the most useful check, because it shows at once whether a step removed or multiplied rows.",
        },
      ],
    },
    {
      id: "merges-multiply",
      heading: "Merges can multiply rows",
      kicker: "4",
      layout: "two-col",
      covers: ["Merges can multiply rows"],
      blocks: [
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["order", "customer_id"], rows: [["A", 1], ["B", 1], ["C", 2]], caption: "Sales" },
            { type: "table", columns: ["customer_id", "name"], rows: [[1, "Ann"], [1, "Ann"], [2, "Bo"]], caption: "Customers: key 1 twice", highlightRows: [1], tone: "warning" },
          ],
          op: "left merge on customer_id",
          opLang: "text",
          output: { type: "table", columns: ["order", "customer_id", "name"], rows: [["A", 1, "Ann"], ["A", 1, "Ann"], ["B", 1, "Ann"], ["B", 1, "Ann"], ["C", 2, "Bo"]], highlightRows: [1, 3], tone: "warning" },
          caption: "Illustrative: a key that is not unique on the right **duplicates every matching left row**, and revenue totals inflate (3 orders become 5 rows). Example 2 shows it on the real data.",
        },
        { type: "bullets", style: "arrow", items: [
          "Power Query shows the merge first as a **nested table column**: check the row count has not changed after you expand it.",
          "A **one-to-many relationship** in the model (Day 126) is usually a better way to combine a fact and a dimension than merging into one wide table.",
        ] },
        { type: "example", example: {
          title: "The reverse effect: unmatched keys in a left merge",
          lang: "python",
          code: "import pandas as pd\n\nsales = pd.DataFrame({\"order_id\": [1, 2, 3], \"customer_id\": [10, 20, 99]})\ncustomers = pd.DataFrame({\"customer_id\": [10, 20], \"country\": [\"UK\", \"Spain\"]})\nleft = sales.merge(customers, on=\"customer_id\", how=\"left\")\ninner = sales.merge(customers, on=\"customer_id\", how=\"inner\")\nprint(left.to_string(index=False))\nprint(\"left rows:\", len(left), \"| inner rows:\", len(inner))",
          run: "cpython",
          output: { kind: "text", text: " order_id  customer_id country\n        1           10      UK\n        2           20   Spain\n        3           99     NaN\nleft rows: 3 | inner rows: 2" },
          walkthrough: [
            { lines: [3, 4], md: "Order 3 points at customer 99, which is not in the dimension." },
            { lines: [5, 5], md: "Left merge: the row **stays**, with a null (`NaN`) in the new column." },
            { lines: [6, 6], md: "Inner merge **drops** it." },
            { lines: [7, 8], md: "Line 7 prints the left result (order 3 kept with `NaN`); line 8: 3 rows for left, 2 for inner." },
          ],
        } },
      ],
    },
    {
      id: "dependencies",
      heading: "Query dependencies and staging",
      kicker: "5",
      layout: "wide",
      covers: ["Query dependencies and staging"],
      blocks: [
        {
          type: "compare",
          left: { title: "`Reference`", tone: "result", blocks: [{ type: "prose", md: "A new query that **starts from the output** of the first: changes in the first flow into it." }] },
          right: { title: "`Duplicate`", tone: "warning", blocks: [{ type: "prose", md: "**Copies the steps**: the copy no longer follows the original." }] },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Query Dependencies: a staging query feeds the clean queries",
            desc: "Sales_raw is a staging query that only reads the file, with Enable load turned off. Sales references Sales_raw. Sales_by_country references Sales and Customers. Customers and Products have no dependencies. Arrows point from a query to the queries that use it, which is also the refresh order.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "raw", label: "Sales_raw", sub: "staging, load off", tone: "warning", shape: "db" },
              { id: "sales", label: "Sales", sub: "clean", tone: "definition" },
              { id: "cust", label: "Customers", tone: "definition" },
              { id: "prod", label: "Products", tone: "definition" },
              { id: "bc", label: "Sales_by_country", tone: "result" },
            ],
            edges: [
              { from: "raw", to: "sales", label: "Reference" },
              { from: "sales", to: "bc" },
              { from: "cust", to: "bc" },
            ],
            caption: "Power BI refreshes a query only **after** the queries it depends on: a **topological order** of this graph. A circular reference (A refers to B, B refers to A) is an error. Same graph as Example 4.",
          },
        },
      ],
    },
    {
      id: "parameters",
      heading: "Parameters",
      kicker: "6",
      layout: "two-col",
      covers: ["Parameters"],
      blocks: [
        { type: "callout", tone: "definition", title: "Parameter", md: "A named value (a date, text or number with a current value) created in `Manage parameters`. A step refers to it by name, e.g. keep `order_date` on or after `StartDate`." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Change the value once, every query follows",
            desc: "The parameter StartDate is used by the filter step of several queries. Changing its value once changes all of them; in the Power BI Service a parameter value can be changed for a published dataset.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "p", label: "StartDate", sub: "2025-07-01", tone: "advanced", shape: "pill" },
              { id: "q1", label: "Sales: filter step", tone: "definition" },
              { id: "q2", label: "another query", tone: "definition" },
            ],
            edges: [
              { from: "p", to: "q1", label: "used by" },
              { from: "p", to: "q2", label: "used by" },
            ],
          },
        },
        { type: "margin", md: "Replaces hard-coded values scattered through steps, such as a year or a folder path that differs between a developer's computer and the server." },
      ],
    },
    {
      id: "query-folding",
      heading: "Query folding",
      kicker: "7",
      layout: "wide",
      covers: ["Query folding"],
      blocks: [
        { type: "callout", tone: "definition", title: "Query folding", md: "With a **database** source, Power Query may translate your steps into **one SQL query** the database runs, so only the result comes back." },
        {
          type: "compare",
          left: { title: "Folded", tone: "result", blocks: [
            { type: "flow", direction: "right", nodes: [
              { id: "pq", label: "Power Query", tone: "definition" },
              { id: "db", label: "database", sub: "runs the WHERE", shape: "db" },
              { id: "rows", label: "matching rows only", tone: "result" },
            ], edges: [
              { from: "pq", to: "db", label: "SQL with WHERE" },
              { from: "db", to: "rows" },
            ] },
          ] },
          right: { title: "Not folded", tone: "warning", blocks: [
            { type: "flow", direction: "right", nodes: [
              { id: "db2", label: "database", shape: "db" },
              { id: "all", label: "every row", sub: "downloaded", tone: "warning" },
              { id: "loc", label: "filter on your PC", tone: "warning" },
            ], edges: [
              { from: "db2", to: "all" },
              { from: "all", to: "loc" },
            ] },
          ] },
          verdict: "A folded filter sends `WHERE order_date >= '2025-07-01'` to the server. Folding is why the same query can be fast on one source and slow on another.",
        },
        { type: "comparison", title: "What folds", rowHeader: "Step", columns: [{ title: "Folds?" }], rows: [
          { label: "Filter rows, remove columns, simple type changes", cells: ["usually"], verdict: "good" },
          { label: "Merges between tables on the same server", cells: ["usually"], verdict: "good" },
          { label: "A custom function, `Table.Buffer`", cells: ["**breaks the fold**: every later step runs locally"], verdict: "bad" },
          { label: "Any step on a CSV source", cells: ["never: no server to translate to"], verdict: "neutral" },
        ], note: "Right-click a step, `View Native Query`: greyed out means folding stopped at or before that step. Put filtering and column removal **first**." },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "8",
      layout: "two-col",
      covers: ["Why it matters"],
      blocks: [
        { type: "comparison", title: "Three common failures and what catches them", rowHeader: "Failure", columns: [{ title: "Caught by" }], rows: [
          { label: "A merge that multiplies rows", cells: ["row count after each step"] },
          { label: "A type change never applied", cells: ["row count after each step (and type checks)"] },
          { label: "A filter in the wrong place that takes minutes", cells: ["understanding folding"] },
        ], note: "Clean, repeatable queries decide whether a report can be trusted and **refreshed unattended**." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "text", code: "let\n    Source = Csv.Document(File.Contents(\"C:\\PowerBI\\sales_raw.csv\"), [Delimiter=\",\", Columns=6, Encoding=65001, QuoteStyle=QuoteStyle.None]),\n    Promoted = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),\n    Typed = Table.TransformColumnTypes(Promoted, {{\"order_id\", Int64.Type}, {\"order_date\", type date}, {\"customer_id\", Int64.Type}, {\"product_id\", Int64.Type}, {\"quantity\", Int64.Type}, {\"unit_price\", type number}}),\n    Distinct = Table.Distinct(Typed),\n    Positive = Table.SelectRows(Distinct, each [quantity] > 0),\n    Recent = Table.SelectRows(Positive, each [order_date] >= StartDate),\n    WithRevenue = Table.AddColumn(Recent, \"revenue\", each [quantity] * [unit_price], type number)\nin\n    WithRevenue", caption: "M text for this lesson's cleaning pipeline (CSV source; the file path is an example).", annotations: [
          { line: 2, note: "Read the CSV." },
          { line: 4, note: "Types set early." },
          { line: 5, note: "Remove duplicates." },
          { line: 6, note: "Keep positive quantities." },
          { line: 7, note: "Filter by the `StartDate` parameter." },
          { line: 8, note: "Custom column: revenue." },
          { line: 10, note: "The result." },
        ] },
        { type: "code", lang: "text", code: "#date(2025, 7, 1) meta [IsParameterQuery = true, Type = \"Date\", IsParameterQueryRequired = true]", caption: "A parameter is itself a query: its M text in the Advanced Editor." },
        { type: "code", lang: "text", code: "Merged = Table.NestedJoin(WithRevenue, {\"customer_id\"}, Customers, {\"customer_id\"}, \"Cust\", JoinKind.LeftOuter),\nExpanded = Table.ExpandTableColumn(Merged, \"Cust\", {\"customer_name\", \"country\"}),\nGrouped = Table.Group(Expanded, {\"country\"}, {{\"orders\", each Table.RowCount(_), Int64.Type}, {\"revenue\", each List.Sum([revenue]), type number}})", caption: "Merge, expand, group.", annotations: [
          { line: 1, note: "Left outer join to Customers: a nested table column `Cust`." },
          { line: 2, note: "Expand the columns you need." },
          { line: 3, note: "Orders (row count) and revenue per country." },
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: Applied Steps with a row count after each",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Applied Steps with a row count after each"],
      blocks: [
        { type: "code", lang: "python", code: "import numpy as np\nimport pandas as pd\n\n\ndef make_model():\n    rng = np.random.default_rng(7)\n    customers = pd.DataFrame({\n        \"customer_id\": np.arange(1, 41),\n        \"customer_name\": [f\"Customer {i:02d}\" for i in range(1, 41)],\n        \"country\": rng.choice([\"UK\", \"Germany\", \"France\", \"Spain\"], size=40),\n        \"segment\": rng.choice([\"Consumer\", \"Corporate\", \"Small Business\"], size=40, p=[0.5, 0.3, 0.2]),\n    })\n    names = [\"Desk\", \"Chair\", \"Bookcase\", \"Laptop\", \"Monitor\", \"Phone\", \"Notebook\", \"Pen Set\", \"Stapler\", \"Printer\", \"Lamp\", \"Cabinet\"]\n    categories = [\"Furniture\", \"Furniture\", \"Furniture\", \"Technology\", \"Technology\", \"Technology\",\n                  \"Office Supplies\", \"Office Supplies\", \"Office Supplies\", \"Technology\", \"Furniture\", \"Furniture\"]\n    products = pd.DataFrame({\n        \"product_id\": np.arange(1, 13),\n        \"product_name\": names,\n        \"category\": categories,\n        \"unit_cost\": rng.integers(5, 120, size=12),\n    })\n    sales = pd.DataFrame({\n        \"order_id\": np.arange(1001, 1401),\n        \"order_date\": pd.Timestamp(\"2025-01-01\") + pd.to_timedelta(rng.integers(0, 365, 400), unit=\"D\"),\n        \"customer_id\": rng.integers(1, 41, 400),\n        \"product_id\": rng.integers(1, 13, 400),\n        \"quantity\": rng.integers(1, 8, 400),\n    })\n    cost = products.set_index(\"product_id\")[\"unit_cost\"]\n    sales[\"unit_price\"] = (cost[sales[\"product_id\"]].to_numpy() * (1.3 + 0.5 * rng.random(400))).round(2)\n    sales = sales.sort_values([\"order_date\", \"order_id\"]).reset_index(drop=True)\n    dates = pd.date_range(\"2025-01-01\", \"2025-12-31\", freq=\"D\")\n    calendar = pd.DataFrame({\n        \"date\": dates,\n        \"year\": dates.year,\n        \"quarter\": dates.quarter,\n        \"month_number\": dates.month,\n        \"month_name\": dates.strftime(\"%B\"),\n    })\n    return sales, customers, products, calendar\n\ndef messy_inputs():\n    sales, customers, products, calendar = make_model()\n    raw = sales.copy()\n    raw[\"order_date\"] = raw[\"order_date\"].dt.strftime(\"%Y-%m-%d\")\n    raw.loc[[10, 50, 90], \"quantity\"] = -1\n    raw = pd.concat([raw, raw.iloc[[3, 33, 133, 233, 283, 333]]], ignore_index=True)\n    cust = customers.copy()\n    cust.loc[[2, 12], \"customer_name\"] = [\"  customer 03 \", \"CUSTOMER 13\"]\n    return raw, cust, products\ndef clean_sales(raw, start=None):\n    steps = [(\"Source\", len(raw))]\n    df = raw.drop_duplicates()\n    steps.append((\"Removed Duplicates\", len(df)))\n    df = df[df[\"quantity\"] > 0]\n    steps.append((\"Filtered Rows: quantity > 0\", len(df)))\n    df = df.assign(order_date=pd.to_datetime(df[\"order_date\"]))\n    steps.append((\"Changed Type: order_date\", len(df)))\n    if start is not None:\n        df = df[df[\"order_date\"] >= pd.Timestamp(start)]\n        steps.append((f\"Filtered Rows: order_date >= {start}\", len(df)))\n    df = df.assign(revenue=(df[\"quantity\"] * df[\"unit_price\"]).round(2))\n    steps.append((\"Added Custom: revenue\", len(df)))\n    return df.reset_index(drop=True), steps\n\nraw, customers, products = messy_inputs()\nclean, steps = clean_sales(raw)\nfor name, rows in steps:\n    print(f\"{name:32} {rows:>4} rows\")\nprint(\"revenue total:\", round(float(clean[\"revenue\"].sum()), 2))", caption: "The raw table has **406 rows**: 400 orders, six exact duplicates, three negative quantities and dates stored as text. `make_model` is Day 124's generator; `make_model`, `messy_inputs` and `clean_sales` are reused unchanged by Examples 2, 3 and 5.", annotations: [
          { line: 45, note: "Dates stored as text." },
          { line: 46, note: "Three impossible quantities." },
          { line: 47, note: "Six exact duplicate rows appended." },
          { line: 49, note: "Two messy customer names (used in Example 2)." },
          { line: 53, note: "Removed Duplicates." },
          { line: 55, note: "Filtered Rows." },
          { line: 57, note: "Changed Type." },
          { line: 59, note: "Optional parameter filter (Example 5)." },
          { line: 62, note: "Added Custom: revenue." },
        ] },
        { type: "code", lang: "text", code: "Source                            406 rows\nRemoved Duplicates                400 rows\nFiltered Rows: quantity > 0       397 rows\nChanged Type: order_date          397 rows\nAdded Custom: revenue             397 rows\nrevenue total: 157068.17", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "array", name: "rows after each step", values: [406, 400, 397, 397, 397], dtype: "int", highlight: { cells: [[1], [2]], tone: "result" }, caption: "Source 406, Removed Duplicates 400 (-6), Filtered Rows 397 (-3), Changed Type and Added Custom 397: type changes and new columns never change the count. Revenue total 157,068.17 (lesson output)." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: merge queries and the row-multiplication trap",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 2: Merge queries and the row-multiplication trap"],
      blocks: [
        { type: "code", lang: "python", code: "raw, customers, products = messy_inputs()\nclean, steps = clean_sales(raw)\ncustomers = customers.assign(customer_name=customers[\"customer_name\"].str.strip().str.title())\nprint(\"names fixed:\", customers.loc[[2, 12], \"customer_name\"].tolist())\n\nmerged = clean.merge(customers, on=\"customer_id\", how=\"left\")\nprint(\"rows before:\", len(clean), \"| after merge:\", len(merged), \"| unmatched:\", int(merged[\"country\"].isna().sum()))\n\nduplicated_dim = pd.concat([customers, customers.iloc[[0]]], ignore_index=True)\nbad = clean.merge(duplicated_dim, on=\"customer_id\", how=\"left\")\nprint(\"with a duplicate dimension row:\", len(bad), \"rows, revenue\", round(float(bad[\"revenue\"].sum()), 2),\n      \"vs correct\", round(float(clean[\"revenue\"].sum()), 2))", caption: "Excerpt: in the lesson this follows the imports and the same three functions as Example 1.", annotations: [
          { line: 3, note: "Trim + proper case on the dimension." },
          { line: 6, note: "Left outer join on a unique key." },
          { line: 9, note: "Accidentally repeat customer 1." },
          { line: 10, note: "The same merge on the broken dimension." },
        ] },
        { type: "code", lang: "text", code: "names fixed: ['Customer 03', 'Customer 13']\nrows before: 397 | after merge: 397 | unmatched: 0\nwith a duplicate dimension row: 402 rows, revenue 158865.43 vs correct 157068.17", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "comparison", title: "Same merge, two dimensions", rowHeader: "Dimension", columns: [{ title: "Rows" }, { title: "Revenue" }], rows: [
          { label: "Unique key", cells: ["397 (unchanged, 0 unmatched)", "157,068.17"], verdict: "good" },
          { label: "Customer 1 twice", cells: ["402: every order of customer 1 doubled", "158,865.43: inflated"], verdict: "bad" },
        ], note: "Lesson output." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: group by country",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 3: Group by country"],
      blocks: [
        { type: "code", lang: "python", code: "raw, customers, products = messy_inputs()\nclean, steps = clean_sales(raw)\nmerged = clean.merge(customers, on=\"customer_id\", how=\"left\")\ngrouped = merged.groupby(\"country\", as_index=False).agg(orders=(\"order_id\", \"count\"), revenue=(\"revenue\", \"sum\")).round(0)\nprint(grouped.to_string(index=False))\nprint(\"orders add up to:\", int(grouped[\"orders\"].sum()))", caption: "Excerpt after the same imports and functions. Power Query's Group By and pandas `groupby` give the same table.", annotations: [
          { line: 4, note: "Orders and revenue per country." },
          { line: 6, note: "The merge kept every row, so the counts add up to 397." },
        ] },
        { type: "code", lang: "text", code: "country  orders  revenue\n France     115  46068.0\nGermany      93  38954.0\n  Spain     132  51904.0\n     UK      57  20141.0\norders add up to: 397", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "dataframe", name: "revenue by country", columns: ["orders", "revenue"], index: ["France", "Germany", "Spain", "UK"], rows: [[115, 46068.0], [93, 38954.0], [132, 51904.0], [57, 20141.0]], highlight: { rows: [2], tone: "result" }, caption: "The data behind a bar chart of revenue by country; 115 + 93 + 132 + 57 = 397 (lesson output)." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: dependencies and refresh order",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 4: Dependencies and refresh order"],
      blocks: [
        { type: "code", lang: "python", code: "def refresh_order(depends_on):\n    done, order = set(), []\n    remaining = dict(depends_on)\n    while remaining:\n        ready = sorted(q for q, deps in remaining.items() if all(d in done for d in deps))\n        if not ready:\n            raise ValueError(\"circular reference among: \" + \", \".join(sorted(remaining)))\n        for q in ready:\n            order.append(q)\n            done.add(q)\n            del remaining[q]\n    return order\n\n\nqueries = {\n    \"Sales_raw\": [],\n    \"Customers\": [],\n    \"Products\": [],\n    \"Sales\": [\"Sales_raw\"],\n    \"Sales_by_country\": [\"Sales\", \"Customers\"],\n}\nprint(refresh_order(queries))\nqueries[\"Customers\"] = [\"Sales_by_country\"]\ntry:\n    refresh_order(queries)\nexcept ValueError as error:\n    print(error)", caption: "Each query lists what it refers to. `Sales_raw` is the staging query whose load is disabled.", annotations: [
          { line: 5, note: "Ready = every dependency already refreshed (sorted for a stable order)." },
          { line: 6, note: "Nothing ready but queries remain: a cycle." },
          { line: 20, note: "The summary query depends on two others." },
          { line: 23, note: "Make Customers depend on the summary: a circle." },
        ] },
        { type: "code", lang: "text", code: "['Customers', 'Products', 'Sales_raw', 'Sales', 'Sales_by_country']\ncircular reference among: Customers, Sales_by_country", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "steps", items: [
          { title: "Round 1: Customers, Products, Sales_raw", md: "no dependencies" },
          { title: "Round 2: Sales", md: "Sales_raw is done" },
          { title: "Round 3: Sales_by_country", md: "Sales and Customers are done", tone: "result" },
          { title: "After the change", md: "Customers and Sales_by_country wait for each other: `circular reference among: Customers, Sales_by_country`", tone: "warning" },
        ] },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: a parameter and query folding",
      kicker: "14",
      layout: "two-col",
      covers: ["Example 5: A parameter and query folding"],
      blocks: [
        { type: "code", lang: "python", code: "import sqlite3\n\nraw, customers, products = messy_inputs()\nfor start in [\"2025-01-01\", \"2025-07-01\"]:\n    clean, steps = clean_sales(raw, start=start)\n    print(f\"StartDate {start}: {len(clean)} rows\")\n\nclean, _ = clean_sales(raw)\ncon = sqlite3.connect(\":memory:\")\nclean.assign(order_date=clean[\"order_date\"].dt.strftime(\"%Y-%m-%d\")).to_sql(\"sales\", con, index=False)\nfolded = con.execute(\"SELECT order_id FROM sales WHERE order_date >= '2025-07-01'\").fetchall()\neverything = con.execute(\"SELECT order_id, order_date FROM sales\").fetchall()\nlocal = [row for row in everything if row[1] >= \"2025-07-01\"]\ncon.close()\nprint(\"folded: rows transferred\", len(folded))\nprint(\"not folded: rows transferred\", len(everything), \"then kept\", len(local))", caption: "Excerpt after the same imports and functions. An in-memory `sqlite3` database stands in for a server (Power Query folds into the source's own SQL dialect).", annotations: [
          { line: 4, note: "The parameter is a function argument: change it, the row count follows." },
          { line: 11, note: "Folded: the database filters; only matches are transferred." },
          { line: 12, note: "Not folded: download every row ..." },
          { line: 13, note: "... then filter locally." },
        ] },
        { type: "code", lang: "text", code: "StartDate 2025-01-01: 397 rows\nStartDate 2025-07-01: 209 rows\nfolded: rows transferred 209\nnot folded: rows transferred 397 then kept 209", caption: "Output shown in the lesson (re-run here: identical)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Rows transferred for StartDate 2025-07-01",
            desc: "The cleaned table has 397 rows. Folded, the database applies the filter and transfers 209 rows. Not folded, it transfers all 397 rows and the filter keeps 209 locally. Same result, almost twice the transfer.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "t", label: "sales table", sub: "397 rows", shape: "db" },
              { id: "f", label: "folded", sub: "209 transferred", tone: "result" },
              { id: "n", label: "not folded", sub: "397 transferred", tone: "warning" },
              { id: "k", label: "209 rows kept", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "t", to: "f", label: "WHERE in SQL" },
              { from: "t", to: "n", label: "SELECT all" },
              { from: "f", to: "k" },
              { from: "n", to: "k", label: "filter locally" },
            ],
            caption: "Lesson output; with StartDate 2025-01-01 all 397 rows pass.",
          },
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "15",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Power Query on the job", rowHeader: "Use", columns: [{ title: "Technique" }, { title: "Why" }], rows: [
          { label: "Repeatable monthly cleaning", cells: ["Applied Steps (Ex. 1)", "recorded once, replayed on every refresh: replaces a manual spreadsheet routine"] },
          { label: "Safe joins in data prep", cells: ["row count after a merge (Ex. 2)", "catches a duplicated customer before the finance report double counts revenue"] },
          { label: "Pipeline design", cells: ["staging + clean + summary queries (Ex. 4)", "raw data apart from business logic; a readable dependency diagram"] },
          { label: "Environment switching", cells: ["`StartDate` or server-name parameter (Ex. 5)", "test on a small window, run production on the full range, no edited steps"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "16",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "comparison", title: "Common mistakes", rowHeader: "Mistake", columns: [{ title: "Symptom", tone: "warning" }, { title: "Fix", tone: "result" }], rows: [
          { label: "Changing types after other steps", cells: ["errors in later steps or `Error` cells", "set types early"], verdict: "bad" },
          { label: "Merging on a non-unique key", cells: ["more rows after the merge, inflated revenue", "check key uniqueness and row counts, or use a model relationship"], verdict: "bad" },
          { label: "`Duplicate` where `Reference` is meant", cells: ["a fix to the first query does not reach the copy", "reference the original query"], verdict: "bad" },
          { label: "A fold-breaking step placed early", cells: ["a slow refresh that downloads the whole table", "filter and remove columns first; check `View Native Query`"], verdict: "bad" },
        ] },
        { type: "glossary", items: [
          { term: "M functions", md: "`Table.Distinct`, `Table.SelectRows`, `Table.TransformColumnTypes`, `Table.AddColumn`, `Table.NestedJoin`, `Table.Group`" },
          { term: "checks", md: "row counts after each step; unmatched and multiplied rows on merges" },
          { term: "design", md: "staging query, `Reference`, `Enable load` off, Query Dependencies view" },
          { term: "folding", md: "filters and column removal usually fold; CSV sources never do" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 126 preview",
      kicker: "17",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "On a later day, without the lesson", md: "write `clean_table(raw)` for any messy table: return the cleaned table and a list of `(step, rows)` pairs." },
          { title: "Write the matching M query", md: "as text." },
          { title: "Check", md: "the last row count equals `len(clean)`; removing one cleaning step changes the final count as expected.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 126 (star schema)", md: "Facts and dimensions, relationships, and why wide flat tables cause trouble. In today's cleaned table, list which columns describe the **orders** and which describe **customers or products**." },
      ],
    },
  ],
  takeaways: [
    "Applied Steps record every action in order, in M text, and are replayed on refresh.",
    "Check the row count after each step; merges can multiply rows and filters can remove too many.",
    "Staging queries with load disabled, plus `Reference`, keep raw and clean data separate.",
    "Refresh order is a topological order of the dependency graph; circular references are errors.",
    "Parameters replace hard-coded values; folding pushes work to the source, and some steps break it.",
  ],
  omittedCode: [
    { index: 5, reason: "Repeats the imports and the make_model, messy_inputs and clean_sales functions of Example 1 (block 3) unchanged; the merge lines after them are shown verbatim as an excerpt." },
    { index: 7, reason: "Repeats the imports and the make_model, messy_inputs and clean_sales functions of Example 1 (block 3) unchanged; the group-by lines after them are shown verbatim as an excerpt." },
    { index: 11, reason: "Repeats the imports and the make_model, messy_inputs and clean_sales functions of Example 1 (block 3) unchanged; the parameter and folding lines after them are shown verbatim as an excerpt." },
  ],
});
