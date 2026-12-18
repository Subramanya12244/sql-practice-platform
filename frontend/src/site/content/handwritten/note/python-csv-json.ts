import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/python/python-csv-json.md (/notes/python-csv-json). Converter D1. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:python-csv-json",
  sourceHash: "3c241a1e30b6",
  title: "CSV and JSON: parse, type, validate, write",
  summary: "Read and write CSV with the csv module (quoting, every value a string), convert JSON with json.loads/dumps (dates need default=str), use JSON Lines for streams, and do the same at DataFrame level with pandas.",
  author: "D1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H1", notes: ["Content: all source headings + 4 interview ### taught (the three Examples sub-blocks sit in sections csv-quoting/json-dates/json-normalize); CSV/JSON/JSON Lines definitions, 5-step how-it-works, all 5 common mistakes, best practices and 4 exercises match the source. Syntax block verbatim with correct annotation lines; the 4 python examples verbatim as cpython examples, outputs run and matching (CSV writer \\r\\n line ending confirmed byte-for-byte). Additions verified by running: json.dumps raises TypeError on date and Decimal without default; practical df after coerce shows NaN/<NA>/NaT exactly as in the transform input. JSON->Python type map correct. Mermaid (raw CSV/API JSON -> parse/flatten -> validate -> clean/rejects) redrawn with same nodes and edges. Takeaways = Quick revision verbatim (6/6).", "Visual: screenshots legible in light/dark at 1280 and 390; contrast flags on margin notes are the known engine defect. PDF 10 pages, no issues."] },
  sections: [
    {
      id: "three-formats",
      heading: "Three formats you meet most",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "prose", md: "CSV comes from spreadsheets and database exports, JSON from APIs and event streams. Both look simple; both hide traps: **quoted commas**, **everything-is-a-string**, **deeply nested fields**." },
        {
          type: "comparison",
          title: "CSV vs JSON vs JSON Lines",
          columns: [{ title: "Shape" }, { title: "Python tool" }, { title: "Trap" }],
          rows: [
            { label: "CSV", cells: ["rows of delimited text", "`csv` module (quoting, escaping)", "every value is read as a **string**"] },
            { label: "JSON", cells: ["nested objects, arrays, strings, numbers, booleans, null", "`json.loads` / `json.dumps`", "nesting must be flattened for tables"] },
            { label: "JSON Lines (NDJSON)", cells: ["one JSON object per line", "read line by line", "not one JSON document: no `json.load`"], verdict: "good" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "json.loads maps JSON types to Python types",
            desc: "A JSON object becomes a dict, an array a list, a string a str, a number an int or float, true/false become True/False, and null becomes None. json.dumps goes the other way.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "obj", label: "{ } object", tone: "definition" },
              { id: "arr", label: "[ ] array", tone: "definition" },
              { id: "nul", label: "null", tone: "definition" },
              { id: "tf", label: "true / false", tone: "definition" },
              { id: "dict", label: "dict", tone: "result" },
              { id: "list", label: "list", tone: "result" },
              { id: "none", label: "None", tone: "result" },
              { id: "bool", label: "True / False", tone: "result" },
            ],
            edges: [
              { from: "obj", to: "dict", label: "loads" },
              { from: "arr", to: "list", label: "loads" },
              { from: "nul", to: "none", label: "loads" },
              { from: "tf", to: "bool", label: "loads" },
            ],
            caption: "Strings → `str`, numbers → `int` / `float`. No JSON type for dates: they arrive as strings.",
          },
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "Why it matters and how it works",
      kicker: "2",
      covers: ["Why it matters", "How it works"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "python", code: "line.split(\",\")   # breaks on \"Smith, John\"" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "python", code: "csv.DictReader(f)   # knows the quoting rules" }] },
          verdict: "Quoted fields can contain commas, quotes and newlines.",
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Splitting CSV lines on `\",\"` breaks on quoted values like `\"Smith, John\"`.",
            "Types must be **cast and validated** after reading CSV.",
            "API responses must be **flattened** before loading into a relational table.",
          ],
        },
        {
          type: "steps",
          items: [
            { title: "`csv.reader` yields lists; `csv.DictReader` yields dicts", md: "keyed by the header row." },
            { title: "`csv.writer` / `DictWriter` quote when needed", md: "values containing the delimiter, quotes or newlines." },
            { title: "`json.loads`: object → `dict`, array → `list`, `null` → `None`" },
            { title: "`json.dumps` cannot serialize `datetime` or `Decimal`", md: "without a `default` function.", tone: "warning" },
            { title: "pandas does the same at DataFrame level", md: "`read_csv`, `read_json`, `json_normalize`, **with type inference**.", tone: "result" },
          ],
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and configuration",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "import csv, json\nimport pandas as pd\n\ncsv.DictReader(f, delimiter=\",\", quotechar='\"')\ncsv.DictWriter(f, fieldnames=[...]).writeheader()\n\njson.loads(text);  json.dumps(obj, indent=2, default=str, ensure_ascii=False)\njson.load(f);      json.dump(obj, f)\n\npd.read_csv(src, dtype={\"zip\": \"string\"}, parse_dates=[\"order_date\"], na_values=[\"\", \"N/A\"])\npd.read_json(src, lines=True)          # JSON Lines\npd.json_normalize(records, sep=\"_\")    # flatten nested JSON\ndf.to_csv(dst, index=False);  df.to_json(dst, orient=\"records\", lines=True)",
          annotations: [
            { line: 4, note: "Header row becomes the dict keys." },
            { line: 5, note: "Write the header once, then rows." },
            { line: 7, note: "`default=str` handles dates; `ensure_ascii=False` keeps non-ASCII text readable." },
            { line: 8, note: "`load`/`dump` (no s) read/write file objects." },
            { line: 10, note: "Keep IDs/zip codes as strings; parse dates; mark extra null tokens." },
            { line: 11, note: "`lines=True` = JSON Lines." },
            { line: 13, note: "`index=False`: do not write the row index." },
          ],
        },
      ],
    },
    {
      id: "csv-quoting",
      heading: "Example: CSV with quoting",
      kicker: "4",
      covers: ["Examples"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["raw CSV line"], rows: [["1,\"Smith, John\",Berlin"], ["2,\"Say \"\"hi\"\"\",London"]] }],
          op: "csv.DictReader(io.StringIO(text))",
          opLang: "python",
          output: { type: "table", columns: ["id", "name", "city"], rows: [["'1'", "'Smith, John'", "'Berlin'"], ["'2'", "'Say \"hi\"'", "'London'"]], highlightCols: [1] },
          caption: "Quotes protect the comma; doubled quotes `\"\"` become one `\"`. Every value, even `id`, is a **string**.",
        },
        {
          type: "example",
          example: {
            title: "Read and write CSV in memory with io.StringIO",
            lang: "python",
            code: "import csv, io\n\ntext = 'id,name,city\\n1,\"Smith, John\",Berlin\\n2,\"Say \"\"hi\"\"\",London\\n'\nfor row in csv.DictReader(io.StringIO(text)):\n    print(row)\n\nout = io.StringIO()\nwriter = csv.DictWriter(out, fieldnames=[\"id\", \"name\"])\nwriter.writeheader()\nwriter.writerow({\"id\": 3, \"name\": \"O'Neil, Pat\"})\nprint(out.getvalue())",
            run: "cpython",
            output: { kind: "text", text: "{'id': '1', 'name': 'Smith, John', 'city': 'Berlin'}\n{'id': '2', 'name': 'Say \"hi\"', 'city': 'London'}\nid,name\r\n3,\"O'Neil, Pat\"" },
            walkthrough: [
              { lines: [3, 5], md: "`io.StringIO` stands in for a real file; `DictReader` handles the quoting." },
              { lines: [7, 11], md: "`DictWriter` quotes the value that contains a comma." },
            ],
          },
        },
        { type: "margin", tone: "warning", md: "`csv` writes `\\r\\n` line endings by default; open real files with `newline=\"\"` so Windows gets no blank rows." },
      ],
    },
    {
      id: "json-dates",
      heading: "Example: JSON round trip with dates",
      kicker: "5",
      covers: [],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A date survives dumps as text, not as a date",
            desc: "The Python dict holds a date object. json.dumps with default=str turns it into the string 1996-07-04. json.loads gives back a dict whose order_date is a str: the type is lost and must be parsed again.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "py", label: "dict", sub: "order_date = date(1996, 7, 4)" },
              { id: "txt", label: "JSON text", sub: "\"order_date\": \"1996-07-04\"", tone: "definition", shape: "note" },
              { id: "back", label: "dict again", sub: "order_date is a str", tone: "warning" },
            ],
            edges: [
              { from: "py", to: "txt", label: "dumps(default=str)" },
              { from: "txt", to: "back", label: "loads" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "default=str serializes the date; loads returns a string",
            lang: "python",
            code: "import json\nfrom datetime import date\n\norder = {\"order_id\": 10248, \"order_date\": date(1996, 7, 4), \"items\": [{\"sku\": 11, \"qty\": 12}]}\ntext = json.dumps(order, default=str)\nprint(text)\nback = json.loads(text)\nprint(back[\"items\"][0][\"qty\"], type(back[\"order_date\"]).__name__)   # 12 str",
            run: "cpython",
            output: { kind: "text", text: "{\"order_id\": 10248, \"order_date\": \"1996-07-04\", \"items\": [{\"sku\": 11, \"qty\": 12}]}\n12 str" },
            walkthrough: [
              { lines: [4, 5], md: "Without `default=str`, `dumps` raises `TypeError` on the date." },
              { lines: [7, 8], md: "Nested access works as plain dict/list indexing; the date came back as `str`." },
            ],
          },
        },
      ],
    },
    {
      id: "json-normalize",
      heading: "Example: flatten nested JSON with pandas",
      kicker: "6",
      covers: [],
      blocks: [
        {
          type: "example",
          example: {
            title: "json_normalize: parent columns and a child table",
            lang: "python",
            code: "import pandas as pd\n\nrecords = [\n    {\"id\": 1, \"customer\": {\"id\": \"ALFKI\", \"country\": \"Germany\"}, \"lines\": [{\"sku\": 1}, {\"sku\": 2}]},\n    {\"id\": 2, \"customer\": {\"id\": \"ANATR\", \"country\": \"Mexico\"}, \"lines\": [{\"sku\": 3}]},\n]\nprint(pd.json_normalize(records, sep=\"_\")[[\"id\", \"customer_id\", \"customer_country\"]])\nprint(pd.json_normalize(records, record_path=\"lines\", meta=[\"id\"]))",
            run: "cpython",
            output: { kind: "text", text: "   id customer_id customer_country\n0   1       ALFKI          Germany\n1   2       ANATR           Mexico\n   sku id\n0    1  1\n1    2  1\n2    3  2" },
            walkthrough: [
              { lines: [7, 7], md: "Nested `customer` becomes `customer_id`, `customer_country` (`sep=\"_\"`)." },
              { lines: [8, 8], md: "`record_path` explodes `lines`; `meta` copies the parent `id` onto each child row." },
            ],
          },
        },
        { type: "dataframe", name: "json_normalize(records, record_path=\"lines\", meta=[\"id\"])", columns: ["sku", "id"], index: [0, 1, 2], rows: [[1, 1], [2, 1], [3, 2]], highlight: { cols: [1], tone: "definition" }, caption: "Child rows keyed by the parent id (values from the real run above)." },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: parse, type, validate, write",
      kicker: "7",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Raw CSV and API JSON converge on one validation step",
            desc: "Raw CSV is parsed and cast to types; API JSON has its nested fields flattened. Both go through validation, which writes a clean table or JSON Lines and sends failures to a rejects output.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "rawcsv", label: "Raw CSV", shape: "db" },
              { id: "rawjson", label: "API JSON", shape: "db" },
              { id: "parse", label: "Parse and cast types" },
              { id: "flatten", label: "Flatten nested fields" },
              { id: "validate", label: "Validate", shape: "diamond", tone: "warning" },
              { id: "clean", label: "Clean table or JSON Lines", tone: "result" },
              { id: "rejects", label: "Rejects", tone: "warning" },
            ],
            edges: [
              { from: "rawcsv", to: "parse" },
              { from: "rawjson", to: "flatten" },
              { from: "parse", to: "validate" },
              { from: "flatten", to: "validate" },
              { from: "validate", to: "clean", label: "pass" },
              { from: "validate", to: "rejects", label: "fail" },
            ],
          },
        },
        { type: "margin", tone: "result", md: "Keep raw files unchanged; write cleaned output to a new location." },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: dirty CSV → JSON Lines + rejects",
      kicker: "8",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "dataframe", name: "df after read_csv + to_datetime(errors=\"coerce\")", columns: ["order_id", "customer_id", "order_date", "amount"], index: [0, 1, 2, 3], rows: [[10248, "VINET", "1996-07-04", 440.0], [10249, "TOMSP", "1996-07-05", "NaN"], [10250, "<NA>", "1996-07-08", 1552.6], [10251, "VICTE", "NaT", 654.06]], highlight: { cells: [[1, 3], [2, 1], [3, 2]], tone: "warning" } }],
          op: "bad = customer_id.isna() | order_date.isna() | amount.isna()",
          opLang: "python",
          output: { type: "table", columns: ["order_id", "goes to"], rows: [[10248, "good → JSON Lines"], [10249, "rejects (amount N/A)"], [10250, "rejects (no customer)"], [10251, "rejects (bad date)"]], highlightRows: [0], tone: "result" },
          caption: "`na_values=[\"N/A\"]` and `errors=\"coerce\"` turn bad values into missing values, so one mask finds them all.",
        },
        {
          type: "example",
          example: {
            title: "Read, cast, validate, split, write",
            lang: "python",
            code: "import io\nimport json\nimport pandas as pd\n\nraw = \"\"\"order_id,customer_id,order_date,amount\n10248,VINET,1996-07-04,440.00\n10249,TOMSP,1996-07-05,N/A\n10250,,1996-07-08,1552.60\n10251,VICTE,not-a-date,654.06\n\"\"\"\n\ndf = pd.read_csv(io.StringIO(raw), dtype={\"customer_id\": \"string\"}, na_values=[\"N/A\"])\ndf[\"order_date\"] = pd.to_datetime(df[\"order_date\"], errors=\"coerce\")\n\nbad = df[\"customer_id\"].isna() | df[\"order_date\"].isna() | df[\"amount\"].isna()\ngood, rejects = df[~bad], df[bad]\n\njsonl = good.assign(order_date=good[\"order_date\"].dt.strftime(\"%Y-%m-%d\")).to_json(orient=\"records\", lines=True)\nprint(jsonl)\nprint(rejects.to_csv(index=False))\n\nfirst = json.loads(jsonl.splitlines()[0])\nprint(first[\"order_id\"], first[\"amount\"])",
            run: "cpython",
            output: { kind: "text", text: "{\"order_id\":10248,\"customer_id\":\"VINET\",\"order_date\":\"1996-07-04\",\"amount\":440.0}\n\norder_id,customer_id,order_date,amount\n10249,TOMSP,1996-07-05,\n10250,,1996-07-08,1552.6\n10251,VICTE,,654.06\n\n10248 440.0" },
            walkthrough: [
              { lines: [12, 12], md: "`customer_id` stays a string; `N/A` becomes missing." },
              { lines: [13, 13], md: "Unparseable dates become `NaT` instead of raising." },
              { lines: [15, 16], md: "One boolean mask splits good rows from rejects." },
              { lines: [18, 20], md: "Dates formatted back to text for JSON Lines; rejects written as CSV." },
              { lines: [22, 23], md: "Each JSON Lines line parses on its own." },
            ],
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "9",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "python", code: "json.load(f)   # on a JSON Lines file" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "python", code: "rows = [json.loads(line) for line in f]" }] },
          verdict: "A JSON Lines file is many JSON documents, one per line.",
        },
        {
          type: "bullets", style: "cross",
          items: [
            "Forgetting `newline=\"\"` when writing CSV: **blank rows on Windows**.",
            "Trusting type inference: IDs and zip codes become numbers; mixed columns become `object`.",
            "Ignoring encodings and byte order marks: `encoding=\"utf-8-sig\"` for Excel exports.",
            "**Floats for money**: use `Decimal` or integer cents.",
            "`json.load` on a JSON Lines file (it is not one JSON document).",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and best practices",
      kicker: "10",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "comparison",
          title: "Large files",
          columns: [{ title: "Do" }, { title: "Gain" }],
          rows: [
            { label: "Stream", cells: ["`csv.reader` or `pd.read_csv(chunksize=...)`", "constant memory"], verdict: "good" },
            { label: "Read less", cells: ["`usecols` and `dtype` in `read_csv`", "less memory and parsing time"], verdict: "good" },
            { label: "Intermediate storage", cells: ["Parquet", "typed, columnar, compressed"], verdict: "good" },
            { label: "Raw zone", cells: ["keep raw files unchanged; write cleaned output elsewhere", "replayable"], verdict: "good" },
            { label: "Checks", cells: ["validate row counts in and out", "no silent loss"], verdict: "good" },
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "11",
      covers: [
        "Exercises",
        "Interview questions",
        "What is the difference between csv.reader and csv.DictReader?",
        "How do you load nested JSON from an API into a table?",
        "How do you handle a CSV file too big for memory?",
        "How do you serialize a datetime to JSON?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Why not `line.split(\",\")`?", md: "Quoted fields can contain commas, quotes and newlines; the `csv` module handles the quoting rules." },
            { title: "`json.dumps({\"d\": datetime.now()})` fails: two fixes", md: "`default=str` (or a function returning `isoformat()`), or convert the value yourself before dumping." },
            { title: "Zip `\"01234\"` loses its leading zero in pandas", md: "`read_csv` infers an integer. Pass `dtype={\"zip\": \"string\"}`." },
            { title: "Why JSON Lines over one big array?", md: "Each line is independent: stream, split and append without parsing the whole file." },
            { title: "`csv.reader` vs `csv.DictReader`?", md: "`reader` yields lists; `DictReader` yields dicts keyed by the header: clearer and robust to column order changes." },
            { title: "Nested API JSON into a table?", md: "`json_normalize` with `record_path` for child arrays and `meta` for parent keys, or raw JSON in a `jsonb` column extracted with SQL." },
            { title: "CSV too big for memory?", md: "`pd.read_csv(..., chunksize=100_000)` or the `csv` module per chunk, or bulk load with PostgreSQL `COPY`." },
            { title: "Datetime to JSON?", md: "An ISO 8601 string: `json.dumps(obj, default=str)` or `value.isoformat()`." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Use the `csv` module, never manual splitting.",
    "CSV values are strings; cast and validate them.",
    "`json.loads` and `dumps`; `default=str` for dates.",
    "JSON Lines: one object per line, streamable.",
    "`json_normalize` flattens nested records.",
    "Set `dtype` for IDs and codes in `read_csv`.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 4, reason: "Mermaid flowchart source; redrawn as the architecture diagram in section 7 with the same nodes and edges." }],
});
