import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a124.md (Daily analyst day 124). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a124",
  sourceHash: "c410e994698d",
  title: "Day 124: Power BI basics: Desktop and Service, the three views, connectors, Import vs DirectQuery, column profiling and post-load checks",
  summary: "Power BI Desktop authors and the Service shares; data arrives through a connector and a preview where you choose Load or Transform data, each table is stored by Import or DirectQuery, column profiling shows types, empties and distinct counts before loading, and row counts, key uniqueness, orphans and date coverage are checked after loading, each step mirrored in pandas.",
  author: "TA04",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTA04", notes: ["Content: read side by side with daily/days/a124.md in full; every ##/### heading taught. Gate (handwrittenNotes, incl. sourceHash and verbatim code) passed. All 4 printed python run/local blocks of the source re-run with ./.venv-daily/bin/python -I: stdout identical to the printed output. Script check: each omittedCode block's hidden prefix is only the imports and the unchanged generator, and each excerpt is its exact verbatim tail; every annotation and walkthrough line ref lands on the intended code line. ER block columns and types match make_model; the three many-to-one links are the ones Example 4 checks. New examples (text dates sort alphabetically; orphan count 0 -> 1) re-run by the gate: identical.", "Visual (text evidence only): static check (TN_LABEL=daily-analyst-04) 10 drawn diagrams, broken/longLines/crowded all empty. PDF 17 pages: every heading and every code first/last line present, no out-of-page text, no overlaps, no blank pages. Diagram specs read: edges follow the real data or control flow, node values on provenance-real figures match the lesson output, tones consistent.", "DOM (lead's scan qa/tn/daily-analyst-04-visual-{desktop,mobile}.json, light and dark): status 200, overflow 0, switcher present, one h1, no heading skips, no empty, clipped or overlapping SVG, no contrast findings, no console errors. No screenshots taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Describe the Power BI workflow (**Desktop to Service**) and the job of the **Report, Table and Model** views.",
          "Connect to a CSV file, an Excel workbook and a database; choose between `Load` and `Transform data`, and between **Import** and **DirectQuery**.",
          "Read the **column profiling** information in the preview and use it to decide what to fix before loading.",
          "Check a loaded model for **row counts, key integrity and date coverage**, and replicate those checks in pandas.",
        ] },
      ],
    },
    {
      id: "what-power-bi-is",
      heading: "What Power BI is",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "What Power BI is"],
      blocks: [
        { type: "callout", tone: "definition", title: "Power BI", md: "Microsoft's business intelligence product: tools for **loading** data, **modelling** it, building **interactive reports** and **sharing** them." },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "The usual flow: author in Desktop, share in the Service",
            desc: "In Power BI Desktop, the free Windows authoring application, you get data, clean it, model it, write measures and build visuals. Then you publish to the Power BI Service, the cloud site at app.powerbi.com that runs in any browser, to share with colleagues, schedule refreshes and build dashboards from report tiles.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "desk", label: "Desktop (Windows)", tone: "definition" },
              { id: "svc", label: "Service (browser)", tone: "result" },
            ],
            nodes: [
              { id: "get", label: "get data", group: "desk" },
              { id: "clean", label: "clean", group: "desk" },
              { id: "model", label: "model + measures", group: "desk" },
              { id: "vis", label: "build visuals", group: "desk" },
              { id: "share", label: "share", sub: "with colleagues", group: "svc" },
              { id: "refresh", label: "scheduled refresh", group: "svc" },
              { id: "dash", label: "dashboards", sub: "from report tiles", group: "svc" },
            ],
            edges: [
              { from: "get", to: "clean" },
              { from: "clean", to: "model" },
              { from: "model", to: "vis" },
              { from: "vis", to: "share", label: "Publish" },
              { from: "share", to: "refresh", style: "dashed" },
              { from: "share", to: "dash", style: "dashed" },
            ],
            caption: "Desktop runs only on Windows: Mac users use a Windows machine, a virtual machine or the browser Service, which can also create and edit reports with fewer modelling features.",
          },
        },
        {
          type: "er",
          tables: [
            { name: "Sales", note: "fact", columns: [
              { name: "order_id", type: "int", pk: true },
              { name: "order_date", type: "date", fk: { table: "Calendar", column: "date" } },
              { name: "customer_id", type: "int", fk: { table: "Customers", column: "customer_id" } },
              { name: "product_id", type: "int", fk: { table: "Products", column: "product_id" } },
              { name: "quantity", type: "int" },
              { name: "unit_price", type: "number" },
            ] },
            { name: "Customers", note: "dimension", columns: [
              { name: "customer_id", type: "int", pk: true },
              { name: "customer_name", type: "text" },
              { name: "country", type: "text" },
              { name: "segment", type: "text" },
            ] },
            { name: "Products", note: "dimension", columns: [
              { name: "product_id", type: "int", pk: true },
              { name: "product_name", type: "text" },
              { name: "category", type: "text" },
              { name: "unit_cost", type: "int" },
            ] },
            { name: "Calendar", note: "date table", columns: [
              { name: "date", type: "date", pk: true },
              { name: "year", type: "int" },
              { name: "quarter", type: "int" },
              { name: "month_number", type: "int" },
              { name: "month_name", type: "text" },
            ] },
          ],
          relations: [
            { from: { table: "Sales", column: "customer_id" }, to: { table: "Customers", column: "customer_id" }, label: "many to one" },
            { from: { table: "Sales", column: "product_id" }, to: { table: "Products", column: "product_id" }, label: "many to one" },
            { from: { table: "Sales", column: "order_date" }, to: { table: "Calendar", column: "date" }, label: "many to one" },
          ],
          focus: ["Sales"],
          caption: "The phase's sample model (columns as listed in the lesson). **Revenue = quantity x unit_price.** Desktop is not available in the browser lessons, so every step is shown as text and every number checked with pandas. The key links are what Example 4's orphan and date checks test.",
        },
      ],
    },
    {
      id: "three-views",
      heading: "The three views",
      kicker: "3",
      layout: "two-col",
      covers: ["The three views"],
      blocks: [
        { type: "table", columns: ["View", "Shows"], rows: [
          ["**Report**", "the canvas: visuals (charts, tables, cards) and slicers"],
          ["**Table** (was Data view)", "the rows of one table as loaded: values and column formats"],
          ["**Model**", "each table as a box with its columns; relationships as lines"],
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Working across the views is a loop",
            desc: "You notice a wrong total in Report view, find the cause in Table view, for instance a text column where numbers were expected, and fix the relationship or data type in Model view or in the query. Then check the report again.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "r", label: "Report view", sub: "a wrong total", tone: "warning" },
              { id: "t", label: "Table view", sub: "text, not numbers", tone: "definition" },
              { id: "m", label: "Model view or query", sub: "fix relationship or type", tone: "result" },
            ],
            edges: [
              { from: "r", to: "t", label: "find the cause" },
              { from: "t", to: "m", label: "fix it" },
              { from: "m", to: "r", label: "check again", style: "dashed" },
            ],
          },
        },
        { type: "margin", md: "Menu names change between releases: learn the ideas (get data, transform, model, report), not ribbon positions." },
      ],
    },
    {
      id: "connectors",
      heading: "Getting data: connectors",
      kicker: "4",
      layout: "two-col",
      covers: ["Getting data: connectors"],
      blocks: [
        { type: "callout", tone: "definition", title: "Connector", md: "The component that knows how to read **one kind of source**: `Text/CSV`, `Excel workbook`, `SQL Server` and other databases (server name + credentials), `Web` (a URL), `Folder` (many files at once). Opened from Home > `Get data`." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From Get data to the model",
            desc: "Get data, choose a connector, and the navigator or preview shows a sample of rows. If the preview looks right, Load puts the data into the model as it is. If anything is wrong, such as a date read as text or a leading blank row, Transform data opens the Power Query Editor to clean it first (Day 125).",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "get", label: "Get data", sub: "pick a connector", shape: "pill" },
              { id: "prev", label: "navigator / preview", sub: "sample of rows", tone: "definition" },
              { id: "ok", label: "looks right?", shape: "diamond" },
              { id: "load", label: "Load", sub: "into the model as is", tone: "result" },
              { id: "tr", label: "Transform data", sub: "Power Query (Day 125)", tone: "warning" },
            ],
            edges: [
              { from: "get", to: "prev" },
              { from: "prev", to: "ok" },
              { from: "ok", to: "load", label: "yes" },
              { from: "ok", to: "tr", label: "date as text, blank row" },
            ],
          },
        },
      ],
    },
    {
      id: "storage-mode",
      heading: "Import and DirectQuery",
      kicker: "5",
      layout: "two-col",
      covers: ["Import and DirectQuery"],
      blocks: [
        {
          type: "compare",
          left: { title: "Import", tone: "result", blocks: [
            { type: "flow", direction: "down", nodes: [
              { id: "src", label: "source", shape: "db" },
              { id: "copy", label: "in-memory copy", sub: "compressed", tone: "definition" },
              { id: "vis", label: "visuals", tone: "result" },
            ], edges: [
              { from: "src", to: "copy", label: "on refresh" },
              { from: "copy", to: "vis", label: "every read" },
            ] },
            { type: "prose", md: "Fast, full modelling features. Shows the data **as of the last refresh**." },
          ] },
          right: { title: "DirectQuery", tone: "advanced", blocks: [
            { type: "flow", direction: "down", nodes: [
              { id: "vis2", label: "visual displayed", tone: "advanced" },
              { id: "q", label: "query sent", tone: "definition" },
              { id: "db", label: "source database", shape: "db" },
            ], edges: [
              { from: "vis2", to: "q" },
              { from: "q", to: "db", label: "each time" },
            ] },
            { type: "prose", md: "Numbers are **current**, but each interaction waits for the database and some features are limited." },
          ] },
          verdict: "Each table has a **storage mode**. Import is the default for a small model and most analyst work; DirectQuery is for data too large to import or that must be up to the minute.",
        },
      ],
    },
    {
      id: "column-profiling",
      heading: "Column profiling and why it matters",
      kicker: "6",
      layout: "two-col",
      covers: ["Column profiling and why it matters"],
      blocks: [
        { type: "comparison", title: "Power Query profiling (View tab) and its pandas twin", rowHeader: "Power Query", columns: [{ title: "Shows" }, { title: "pandas (EDA phase)" }], rows: [
          { label: "Column quality", cells: ["share of valid, error and empty values", "`isna`"] },
          { label: "Column distribution", cells: ["distinct and unique counts", "`nunique`"] },
          { label: "Column profile", cells: ["statistics and a value histogram for the selected column", "`describe`"] },
        ] },
        { type: "steps", items: [
          { title: "Types", md: "is `order_date` a Date?" },
          { title: "Empties", md: "a key column with nulls will break relationships.", tone: "warning" },
          { title: "Distinct counts", md: "a dimension key must be **unique**, or the relationship fails or totals inflate (Day 127 shows why).", tone: "warning" },
        ] },
      ],
    },
    {
      id: "misconception",
      heading: "Common misconception",
      kicker: "7",
      layout: "two-col",
      covers: ["Common misconception"],
      blocks: [
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["The loaded model **is** the source.", "Fix a wrong number in the visual."] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["It is a **copy** from the last refresh, with the query's type changes applied.", "The next refresh discards hand fixes: correct the data or the query."] }] },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Report disagrees with the source: check in this order",
            desc: "First check the refresh time, then the query steps, then the relationships.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "a", label: "1. refresh time", tone: "definition" },
              { id: "b", label: "2. query steps", tone: "definition" },
              { id: "c", label: "3. relationships", tone: "definition" },
            ],
            edges: [
              { from: "a", to: "b" },
              { from: "b", to: "c" },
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
        { type: "callout", tone: "result", title: "Most wrong numbers come from the first steps", md: "A date loaded as text, a key with duplicates, rows lost in a filter. Checking **row counts, keys and date coverage** straight after loading takes minutes and prevents hours of debugging. The checks in this lesson are the ones to run on **any** new model." },
        { type: "example", example: {
          title: "A date loaded as text sorts alphabetically",
          lang: "python",
          code: "import pandas as pd\n\ntext = pd.Series([\"02/01/2025\", \"10/01/2025\", \"01/02/2025\"])\nprint(\"sorted as text:\", text.sort_values().tolist())\ndates = pd.to_datetime(text, format=\"%d/%m/%Y\")\nprint(\"sorted as dates:\", dates.sort_values().dt.strftime(\"%d %b\").tolist())",
          run: "cpython",
          output: { kind: "text", text: "sorted as text: ['01/02/2025', '02/01/2025', '10/01/2025']\nsorted as dates: ['02 Jan', '10 Jan', '01 Feb']" },
          walkthrough: [
            { lines: [3, 4], md: "Day/month text: `01/02/2025` (1 February) sorts **first**, before 2 January." },
            { lines: [5, 6], md: "Typed as dates, the order is right: 2 Jan, 10 Jan, 1 Feb." },
          ],
        } },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "text", code: "Home > Get data > Text/CSV > choose sales.csv\nPreview: check delimiter, data types, header row\nTransform data   (clean first)   or   Load   (as is)\nModel view: confirm each table, then create relationships\nReport view: add visuals\nHome > Publish > choose a workspace   (to the Power BI Service)", caption: "Power BI Desktop steps are menu actions: the sequence for a CSV file.", annotations: [
          { line: 2, note: "Look at the preview before deciding." },
          { line: 3, note: "Clean first, or load as is." },
          { line: 6, note: "Share through the Service." },
        ] },
        { type: "code", lang: "text", code: "let\n    Source = Csv.Document(File.Contents(\"C:\\PowerBI\\sales.csv\"), [Delimiter=\",\", Columns=6, Encoding=65001, QuoteStyle=QuoteStyle.None]),\n    #\"Promoted Headers\" = Table.PromoteHeaders(Source, [PromoteAllScalars=true]),\n    #\"Changed Type\" = Table.TransformColumnTypes(#\"Promoted Headers\", {{\"order_id\", Int64.Type}, {\"order_date\", type date}, {\"customer_id\", Int64.Type}, {\"product_id\", Int64.Type}, {\"quantity\", Int64.Type}, {\"unit_price\", type number}})\nin\n    #\"Changed Type\"", caption: "The Power Query (M) text Desktop writes for the CSV connector. The file path is only an example.", annotations: [
          { line: 1, note: "`let`: each following line is a named step whose result feeds the next." },
          { line: 2, note: "Read the file with its delimiter and encoding." },
          { line: 3, note: "First row becomes the headers." },
          { line: 4, note: "Set a type per column: `order_date` as `type date`." },
          { line: 6, note: "After `in`: the query's result." },
        ] },
        { type: "code", lang: "python", code: "df = pd.read_csv(io.StringIO(text), parse_dates=[\"order_date\"])", caption: "The pandas equivalent used in the examples." },
        { type: "table", columns: ["Power BI item", "Meaning", "pandas check"], rows: [
          ["Get data connector", "Reads one kind of source", "`read_csv`, `read_excel`, `read_sql`"],
          ["Load / Transform data", "Load as is / clean first", "assign the DataFrame / apply cleaning steps"],
          ["Import / DirectQuery", "Copy data into the model / query the source live", "in-memory DataFrame / live query"],
          ["Column quality", "Valid, error, empty share", "`df.isna().mean()`"],
          ["Column distribution", "Distinct and unique counts", "`df[col].nunique()`"],
          ["Table view", "Rows of one table", "`df.head()`"],
          ["Model view", "Tables and relationships", "key uniqueness and orphan checks"],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: the four tables as CSV files",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: The four tables as CSV files"],
      blocks: [
        { type: "code", lang: "python", code: "import numpy as np\nimport pandas as pd\n\n\ndef make_model():\n    rng = np.random.default_rng(7)\n    customers = pd.DataFrame({\n        \"customer_id\": np.arange(1, 41),\n        \"customer_name\": [f\"Customer {i:02d}\" for i in range(1, 41)],\n        \"country\": rng.choice([\"UK\", \"Germany\", \"France\", \"Spain\"], size=40),\n        \"segment\": rng.choice([\"Consumer\", \"Corporate\", \"Small Business\"], size=40, p=[0.5, 0.3, 0.2]),\n    })\n    names = [\"Desk\", \"Chair\", \"Bookcase\", \"Laptop\", \"Monitor\", \"Phone\", \"Notebook\", \"Pen Set\", \"Stapler\", \"Printer\", \"Lamp\", \"Cabinet\"]\n    categories = [\"Furniture\", \"Furniture\", \"Furniture\", \"Technology\", \"Technology\", \"Technology\",\n                  \"Office Supplies\", \"Office Supplies\", \"Office Supplies\", \"Technology\", \"Furniture\", \"Furniture\"]\n    products = pd.DataFrame({\n        \"product_id\": np.arange(1, 13),\n        \"product_name\": names,\n        \"category\": categories,\n        \"unit_cost\": rng.integers(5, 120, size=12),\n    })\n    sales = pd.DataFrame({\n        \"order_id\": np.arange(1001, 1401),\n        \"order_date\": pd.Timestamp(\"2025-01-01\") + pd.to_timedelta(rng.integers(0, 365, 400), unit=\"D\"),\n        \"customer_id\": rng.integers(1, 41, 400),\n        \"product_id\": rng.integers(1, 13, 400),\n        \"quantity\": rng.integers(1, 8, 400),\n    })\n    cost = products.set_index(\"product_id\")[\"unit_cost\"]\n    sales[\"unit_price\"] = (cost[sales[\"product_id\"]].to_numpy() * (1.3 + 0.5 * rng.random(400))).round(2)\n    sales = sales.sort_values([\"order_date\", \"order_id\"]).reset_index(drop=True)\n    dates = pd.date_range(\"2025-01-01\", \"2025-12-31\", freq=\"D\")\n    calendar = pd.DataFrame({\n        \"date\": dates,\n        \"year\": dates.year,\n        \"quarter\": dates.quarter,\n        \"month_number\": dates.month,\n        \"month_name\": dates.strftime(\"%B\"),\n    })\n    return sales, customers, products, calendar\n\nimport io\n\ntables = dict(zip([\"Sales\", \"Customers\", \"Products\", \"Calendar\"], make_model()))\ncsv_text = {name: df.to_csv(index=False) for name, df in tables.items()}\nfor name, text in csv_text.items():\n    lines = text.strip().splitlines()\n    print(f\"{name:10} lines {len(lines):>4}  header: {lines[0]}\")", caption: "A seeded generator: 40 customers, 12 products, 400 orders in 2025 and a 365-day calendar. CSV text stands in for the files you would connect to. `make_model` is reused unchanged by Examples 2 to 4.", annotations: [
          { line: 6, note: "Seeded: the same model every run." },
          { line: 30, note: "Price = product cost x a 1.3 to 1.8 markup." },
          { line: 32, note: "Calendar: every day of 2025." },
          { line: 45, note: "Each table as CSV text." },
          { line: 48, note: "Line count includes one header line." },
        ] },
        { type: "code", lang: "text", code: "Sales      lines  401  header: order_id,order_date,customer_id,product_id,quantity,unit_price\nCustomers  lines   41  header: customer_id,customer_name,country,segment\nProducts   lines   13  header: product_id,product_name,category,unit_cost\nCalendar   lines  366  header: date,year,quarter,month_number,month_name", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "dataframe", name: "lines per CSV", columns: ["lines", "data rows"], index: ["Sales", "Customers", "Products", "Calendar"], rows: [[401, 400], [41, 40], [13, 12], [366, 365]], caption: "Lines minus the header line = rows (lesson output)." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: what the preview infers",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 2: What the preview infers"],
      blocks: [
        { type: "code", lang: "python", code: "tables = dict(zip([\"Sales\", \"Customers\", \"Products\", \"Calendar\"], make_model()))\ncsv_text = {name: df.to_csv(index=False) for name, df in tables.items()}\nsales = pd.read_csv(io.StringIO(csv_text[\"Sales\"]))\nprint(\"without parsing:\", {c: (\"number\" if pd.api.types.is_numeric_dtype(sales[c]) else \"text\") for c in sales.columns})\nsales = pd.read_csv(io.StringIO(csv_text[\"Sales\"]), parse_dates=[\"order_date\"])\nprint(\"order_date is a date:\", pd.api.types.is_datetime64_any_dtype(sales[\"order_date\"]))\nprint(\"rows:\", len(sales), \"| columns:\", len(sales.columns))", caption: "Excerpt: in the lesson this follows the imports, the same `make_model` generator and `import io`. Reading CSV text back is what the Text/CSV connector does for its preview: split lines, first row as headers, guess a type per column.", annotations: [
          { line: 3, note: "No type hints: pandas guesses." },
          { line: 4, note: "Print each column's type family (portable, not machine-specific dtype names)." },
          { line: 5, note: "Tell pandas which column is a date." },
        ] },
        { type: "code", lang: "text", code: "without parsing: {'order_id': 'number', 'order_date': 'text', 'customer_id': 'number', 'product_id': 'number', 'quantity': 'number', 'unit_price': 'number'}\norder_date is a date: True\nrows: 400 | columns: 6", caption: "Output shown in the lesson (re-run here: identical)." },
        {
          type: "compare",
          left: { title: "Without parsing", tone: "warning", blocks: [{ type: "prose", md: "`order_date`: **text**; every other column: number." }] },
          right: { title: "`parse_dates=[\"order_date\"]`", tone: "result", blocks: [{ type: "prose", md: "`order_date` is a date; 400 rows, 6 columns." }] },
          verdict: "Power BI's type detection can be wrong for unusual formats too: **check the types**.",
        },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: column quality and distribution",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 3: Column quality and distribution"],
      blocks: [
        { type: "code", lang: "python", code: "tables = dict(zip([\"Sales\", \"Customers\", \"Products\", \"Calendar\"], make_model()))\ncsv_text = {name: df.to_csv(index=False) for name, df in tables.items()}\nsales = pd.read_csv(io.StringIO(csv_text[\"Sales\"]), parse_dates=[\"order_date\"])\nprofile = pd.DataFrame({\n    \"valid %\": ((1 - sales.isna().mean()) * 100).round(0),\n    \"distinct\": sales.nunique(),\n    \"unique\": sales.nunique() == len(sales),\n})\nprint(profile.to_string())", caption: "Excerpt after the same imports and generator: the Power Query profile, built with pandas.", annotations: [
          { line: 5, note: "Column quality: share of non-empty values." },
          { line: 6, note: "Column distribution: distinct count." },
          { line: 7, note: "Unique when distinct = rows." },
        ] },
        { type: "code", lang: "text", code: "             valid %  distinct  unique\norder_id       100.0       400    True\norder_date     100.0       237   False\ncustomer_id    100.0        40   False\nproduct_id     100.0        12   False\nquantity       100.0         7   False\nunit_price     100.0       390   False", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "dataframe", name: "Sales profile", columns: ["valid %", "distinct", "unique"], index: ["order_id", "order_date", "customer_id", "product_id", "quantity", "unit_price"], rows: [[100.0, 400, true], [100.0, 237, false], [100.0, 40, false], [100.0, 12, false], [100.0, 7, false], [100.0, 390, false]], highlight: { rows: [0, 2], tone: "result" }, caption: "`order_id` is unique (a fact key); `customer_id` repeats (40 values): what the **one-to-many** relationship will rely on (lesson output)." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: post-load checks on the whole model",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 4: Post-load checks on the whole model"],
      blocks: [
        { type: "code", lang: "python", code: "tables = dict(zip([\"Sales\", \"Customers\", \"Products\", \"Calendar\"], make_model()))\ncsv_text = {name: df.to_csv(index=False) for name, df in tables.items()}\nloaded = {name: pd.read_csv(io.StringIO(text), parse_dates=[\"order_date\"] if name == \"Sales\" else [\"date\"] if name == \"Calendar\" else None)\n          for name, text in csv_text.items()}\n\n\ndef model_checks(t):\n    sales, customers, products, calendar = t[\"Sales\"], t[\"Customers\"], t[\"Products\"], t[\"Calendar\"]\n    return {\n        \"rows\": {k: len(v) for k, v in t.items()},\n        \"customer key unique\": bool(customers[\"customer_id\"].is_unique),\n        \"product key unique\": bool(products[\"product_id\"].is_unique),\n        \"orphan customers\": int((~sales[\"customer_id\"].isin(customers[\"customer_id\"])).sum()),\n        \"orphan products\": int((~sales[\"product_id\"].isin(products[\"product_id\"])).sum()),\n        \"dates outside calendar\": int((~sales[\"order_date\"].isin(calendar[\"date\"])).sum()),\n    }\n\n\nfor key, value in model_checks(loaded).items():\n    print(f\"{key}: {value}\")\nrevenue = (loaded[\"Sales\"][\"quantity\"] * loaded[\"Sales\"][\"unit_price\"]).sum()\nprint(\"total revenue:\", round(float(revenue), 2))", caption: "Excerpt after the same imports and generator. `model_checks` returns a dict, so the same checks can run after every refresh.", annotations: [
          { line: 3, note: "Load each table with its date column parsed." },
          { line: 11, note: "Dimension keys must be unique." },
          { line: 13, note: "Sales keys missing from the dimension: a blank group in Power BI." },
          { line: 15, note: "Every order date inside the Calendar." },
        ] },
        { type: "code", lang: "text", code: "rows: {'Sales': 400, 'Customers': 40, 'Products': 12, 'Calendar': 365}\ncustomer key unique: True\nproduct key unique: True\norphan customers: 0\norphan products: 0\ndates outside calendar: 0\ntotal revenue: 158823.32", caption: "Output shown in the lesson (re-run here: identical)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Three checks that catch most load problems",
            desc: "After loading: dimension keys unique (True for customers and products), no orphan keys in Sales (0 and 0), and no order dates outside the calendar (0). Row counts 400, 40, 12, 365; total revenue 158823.32.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "l", label: "loaded model", sub: "400 / 40 / 12 / 365 rows", shape: "db" },
              { id: "u", label: "keys unique", sub: "True, True", tone: "result" },
              { id: "o", label: "orphan keys", sub: "0 customers, 0 products", tone: "result" },
              { id: "d", label: "dates outside calendar", sub: "0", tone: "result" },
            ],
            edges: [
              { from: "l", to: "u", label: "1" },
              { from: "l", to: "o", label: "2" },
              { from: "l", to: "d", label: "3" },
            ],
            caption: "Lesson output; total revenue 158,823.32.",
          },
        },
        { type: "example", example: {
          title: "An orphan row is caught by the check",
          lang: "python",
          code: "import pandas as pd\n\ncustomers = pd.DataFrame({\"customer_id\": [1, 2, 3]})\nsales = pd.DataFrame({\"order_id\": [1001, 1002, 1003], \"customer_id\": [1, 3, 3]})\norphans = lambda: int((~sales[\"customer_id\"].isin(customers[\"customer_id\"])).sum())\nprint(\"orphans before:\", orphans())\nsales.loc[len(sales)] = [1004, 99]\nprint(\"orphans after adding customer 99:\", orphans())\nprint(\"key unique:\", customers[\"customer_id\"].is_unique)",
          run: "cpython",
          output: { kind: "text", text: "orphans before: 0\norphans after adding customer 99: 1\nkey unique: True" },
          walkthrough: [
            { lines: [3, 4], md: "A dimension with keys 1 to 3; every sale points at one of them." },
            { lines: [5, 6], md: "The orphan check from Example 4: 0." },
            { lines: [7, 8], md: "Add a sale for customer 99, which does not exist: the count becomes 1 (the revision task's test)." },
          ],
        } },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Power BI basics on the job", rowHeader: "Situation", columns: [{ title: "Tool" }, { title: "Why" }], rows: [
          { label: "Onboarding a new source", cells: ["preview + column quality (Ex. 2, 3)", "decide whether to transform before loading, not find blank rows in a finished report"] },
          { label: "Refresh monitoring", cells: ["row counts + orphan checks (Ex. 4)", "compared after each scheduled refresh to catch a source that changed shape"] },
          { label: "Import or DirectQuery", cells: ["storage mode", "10-million-row table: freshness vs speed; a monthly spreadsheet: import"] },
          { label: "Handover documentation", cells: ["Model view", "tables, rows, keys and relationships: page one of a report's documentation"] },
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
        { type: "comparison", title: "Common mistakes", rowHeader: "Mistake", columns: [{ title: "Symptom", tone: "warning" }, { title: "Fix", tone: "result" }], rows: [
          { label: "Date column loaded as text", cells: ["dates sort alphabetically; time features missing", "change the type to Date in Power Query before loading"], verdict: "bad" },
          { label: "Dimension key with duplicates", cells: ["no one-to-many relationship, or inflated totals", "remove duplicates or use the correct key"], verdict: "bad" },
          { label: "Number fixed in a visual", cells: ["the correction disappears at the next refresh", "correct it in the query or the source"], verdict: "bad" },
          { label: "Assuming today's data", cells: ["a stakeholder quotes a figure that is a day old", "show the last refresh time; know the storage mode"], verdict: "bad" },
        ] },
        { type: "glossary", items: [
          { term: "Desktop / Service", md: "authoring (Windows) / sharing (browser)" },
          { term: "Get data", md: "then `Load` or `Transform data`" },
          { term: "profiling", md: "column quality, distribution and profile = `isna`, `nunique`, `describe`" },
          { term: "checks", md: "unique keys, no orphans, dates inside the calendar, row counts" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 125 preview",
      kicker: "16",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "On a later day, without the lesson", md: "write `model_checks(tables)` for any set of fact and dimension tables." },
          { title: "Include", md: "row counts, key uniqueness, orphan keys and date coverage." },
          { title: "Test it", md: "add one orphan row to the fact table and confirm the orphan count becomes 1.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 125 (Power Query)", md: "Transformations, query dependencies, parameters and query folding. Open any CSV in a text editor, find one issue that needs cleaning (a blank row, inconsistent case, a text date) and note the step you would apply." },
      ],
    },
  ],
  takeaways: [
    "Desktop (Windows) is for authoring; the Service (browser) is for sharing and refresh.",
    "Views: Report for visuals, Table for rows, Model for tables and relationships.",
    "A connector reads one source type; the preview offers `Load` or `Transform data`.",
    "Import copies data into the model; DirectQuery queries the source live.",
    "After loading, check types, key uniqueness, orphans and date coverage.",
  ],
  omittedCode: [
    { index: 5, reason: "Repeats the imports and the make_model generator of Example 1 (block 3) unchanged; the read-back lines after it are shown verbatim as an excerpt." },
    { index: 7, reason: "Repeats the imports and the make_model generator of Example 1 (block 3) unchanged; the profile lines after it are shown verbatim as an excerpt." },
    { index: 9, reason: "Repeats the imports and the make_model generator of Example 1 (block 3) unchanged; the model-check lines after it are shown verbatim as an excerpt." },
  ],
});
