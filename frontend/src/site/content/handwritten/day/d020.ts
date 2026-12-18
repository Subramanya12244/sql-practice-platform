import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d020.md (Daily day 20). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d020",
  sourceHash: "03f7d932d735",
  title: "Day 20: CSV and JSON",
  summary: "CSV and JSON are text with structure: the csv module parses quoted fields that split(\",\") breaks, DictReader and DictWriter work by column name and always read strings, json.loads/dumps convert text and json.load/dump use files, and nested JSON is flattened into one row per inner item.",
  author: "F5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H5r", notes: ["Content: side-by-side read; 8 code blocks verbatim; line refs correct; json.dumps(set) TypeError and revision average 82.33 run in CPython and match.", "Nits (not failing): transform op `for order in orders: for item in order[\"items\"]: rows.append({...})` is tagged opLang python but is not valid Python on one line; \"datetime, set\" row says \"converted to text first\" (a set is usually converted to a list).", "Visual: preview build (VITE_DF_DUAL_PREVIEW=1) scanned at 390 px and 1280 px, light and dark, reduced motion: 200, no console errors, no overflow, switcher present, no clipped or overlapping SVG text, axe contrast clean; every diagram screenshotted (docs/dual-format/qa/screens/H5r); PDF renders, every heading present, no out-of-page text or overlaps."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Read CSV into rows with `csv.reader` and into dictionaries with `csv.DictReader`, then convert text to numbers.",
          "Write rows and dictionaries with `csv.writer` and `csv.DictWriter`, including a header line.",
          "Explain why `csv` is safer than `split(\",\")`, using quoted fields.",
          "Convert between Python values and JSON text with `json.loads`, `json.dumps`, `json.load`, `json.dump`.",
          "Walk nested JSON and flatten it into table-like rows.",
        ] },
      ],
    },
    {
      id: "tables-as-text",
      heading: "Tables as text: no types",
      kicker: "2",
      covers: ["Understand", "Tables as text", "Common misconception"],
      blocks: [
        { type: "comparison", title: "Two text formats", columns: [{ title: "CSV" }, { title: "JSON" }], rows: [
          { label: "stores", cells: ["a table: one record per line, fields split by commas, usually a **header** line", "structured data: objects, lists, strings, numbers, booleans, null"] },
          { label: "typical use", cells: ["exports between systems", "web APIs and configuration"] },
          { label: "new today", cells: ["parsing text into Python values and back", "same"] },
        ], note: "Both are ordinary text files: everything from Day 19 applies." },
        { type: "callout", tone: "warning", title: "Text carries no types", md: "The CSV field `42` is just the characters `4` and `2`: a reader **always returns strings**. Convert with `int()` or `float()`. An empty field is `\"\"`, not `None` and not `0`." },
        {
          type: "example",
          example: {
            title: "Unconverted strings sort and sum wrongly",
            lang: "python",
            code: "print(sorted([\"9\", \"10\", \"2\"]), sorted([9, 10, 2]))\nprint(\"10\" < \"9\")\ntry:\n    print(sum([\"10\", \"9\"]))\nexcept TypeError as e:\n    print(\"TypeError:\", e)",
            run: "cpython",
            output: { kind: "text", text: "['10', '2', '9'] [2, 9, 10]\nTrue\nTypeError: unsupported operand type(s) for +: 'int' and 'str'" },
            walkthrough: [
              { lines: [1, 2], md: "Strings compare character by character: `\"10\"` sorts before `\"9\"` (the lesson's misconception)." },
              { lines: [3, 6], md: "Summing strings fails outright." },
            ],
          },
        },
      ],
    },
    {
      id: "why-not-split",
      heading: "Why not split on commas",
      kicker: "3",
      layout: "wide",
      covers: ["Why not split on commas"],
      blocks: [
        {
          type: "compare",
          left: { title: "`line.split(\",\")`", tone: "warning", blocks: [
            { type: "table", columns: ["field 0", "field 1", "field 2"], rows: [["'1'", "'\"Lopez'", "' Ana\"'"]] },
            { type: "prose", md: "Cuts the quoted field into pieces." },
          ] },
          right: { title: "`csv.reader`", tone: "result", blocks: [
            { type: "table", columns: ["field 0", "field 1"], rows: [["'1'", "'Lopez, Ana'"]] },
            { type: "prose", md: "Two fields, quotes removed." },
          ] },
          verdict: "Input line `1,\"Lopez, Ana\"` (Example 1's printed output). Quoted fields may also hold doubled quotes or line breaks; when writing, `csv` quotes only where needed. Always use it for CSV.",
        },
      ],
    },
    {
      id: "readers",
      heading: "csv.reader and DictReader",
      kicker: "4",
      covers: ["csv.reader and DictReader"],
      blocks: [
        { type: "comparison", title: "Two readers", columns: [{ title: "Yields" }, { title: "Header" }], rows: [
          { label: "`csv.reader(f)`", cells: ["each line as a **list** of strings", "just the first list: skip it with `next(reader)`"] },
          { label: "`csv.DictReader(f)`", cells: ["each record as a **dict** keyed by column name", "read for you, kept in `.fieldnames`"], verdict: "good" },
        ], note: "Names beat positions such as `row[2]` and survive reordered columns. Values are still strings." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "DictReader pairs each line with the header by position",
            desc: "The first line name,qty is read once and kept as fieldnames. Each later line is split into fields and paired with those names by position. The header itself is never yielded. A short line gets None for missing keys; extra fields go into a list under the key None.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "hdr", label: "name,qty", sub: "first line", shape: "doc" },
              { id: "fn", label: "fieldnames", sub: "['name', 'qty']", tone: "definition" },
              { id: "line", label: "Ana,3", sub: "a later line", shape: "doc" },
              { id: "row", label: "{'name': 'Ana', 'qty': '3'}", sub: "yielded to the loop", tone: "result" },
            ],
            edges: [
              { from: "hdr", to: "fn", label: "read once" },
              { from: "line", to: "row", label: "split, pair by position" },
              { from: "fn", to: "row", label: "keys" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Wrong field counts become odd dictionaries, not errors",
            lang: "python",
            code: "import csv\nimport io\n\ntext = \"name,qty\\nAna,3\\nBo\\nCy,4,extra\\n\"\nreader = csv.DictReader(io.StringIO(text))\nprint(reader.fieldnames)\nfor row in reader:\n    print(row)",
            run: "cpython",
            output: { kind: "text", text: "['name', 'qty']\n{'name': 'Ana', 'qty': '3'}\n{'name': 'Bo', 'qty': None}\n{'name': 'Cy', 'qty': '4', None: ['extra']}" },
            walkthrough: [
              { lines: [5, 6], md: "`io.StringIO` makes a file-like object from a string; the header becomes `fieldnames`." },
              { lines: [7, 8], md: "Too few fields: `None` values. Too many: a list under the key `None`." },
            ],
          },
        },
        { type: "margin", md: "Opening a real file? Pass `newline=\"\"` so `csv` handles line endings itself." },
      ],
    },
    {
      id: "writers",
      heading: "csv.writer and DictWriter",
      kicker: "5",
      covers: ["csv.writer and DictWriter"],
      blocks: [
        { type: "steps", items: [
          { title: "Create", md: "`csv.writer(f)` for lists, or `csv.DictWriter(f, fieldnames=[...])`: the column order is explicit." },
          { title: "Header", md: "`writeheader()` once (DictWriter)." },
          { title: "Rows", md: "`writerow(...)` or `writerows(...)`." },
          { title: "Options", md: "`lineterminator=\"\\n\"` (default `\"\\r\\n\"`), `delimiter=\";\"` or a tab." },
        ] },
        {
          type: "example",
          example: {
            title: "A semicolon delimiter, auto-quoting and the extra-key error",
            lang: "python",
            code: "import csv\nimport io\n\nbuf = io.StringIO()\nw = csv.DictWriter(buf, fieldnames=[\"a\", \"b\"], delimiter=\";\", lineterminator=\"\\n\")\nw.writeheader()\nw.writerow({\"a\": 1, \"b\": \"x;y\"})\nprint(buf.getvalue(), end=\"\")\ntry:\n    w.writerow({\"a\": 1, \"c\": 2})\nexcept ValueError as e:\n    print(\"ValueError:\", e)",
            run: "cpython",
            output: { kind: "text", text: "a;b\n1;\"x;y\"\nValueError: dict contains fields not in fieldnames: 'c'" },
            walkthrough: [
              { lines: [7, 8], md: "The value contains the delimiter, so it is quoted." },
              { lines: [9, 12], md: "A key not in `fieldnames` raises `ValueError`." },
            ],
          },
        },
      ],
    },
    {
      id: "json-values",
      heading: "JSON and Python values",
      kicker: "6",
      layout: "wide",
      covers: ["JSON and Python values"],
      blocks: [
        { type: "table", columns: ["JSON", "Python"], rows: [
          ["object", "`dict`"], ["array", "`list`"], ["string", "`str`"], ["number", "`int` or `float`"], ["`true` / `false`", "`True` / `False`"], ["`null`", "`None`"],
        ], caption: "The mapping from the lesson." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Four functions: the s means string",
            desc: "json.loads parses JSON text into Python values and json.dumps produces text. json.load reads Python values from a file object and json.dump writes JSON text into a file object.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "text", label: "JSON text (str)", shape: "doc" },
              { id: "py", label: "Python values", sub: "dict, list, str, ...", tone: "definition", shape: "service" },
              { id: "file", label: "file object", sub: "open(...)", shape: "db" },
            ],
            edges: [
              { from: "text", to: "py", label: "loads" },
              { from: "py", to: "text", label: "dumps(indent=2, sort_keys=True)" },
              { from: "file", to: "py", label: "load" },
              { from: "py", to: "file", label: "dump" },
            ],
          },
        },
        { type: "comparison", title: "What a round trip changes", columns: [{ title: "Goes in" }, { title: "Comes back" }], rows: [
          { label: "dict key `1`", cells: ["`{1: \"one\"}`", "`{'1': 'one'}`: JSON keys are strings"], verdict: "bad" },
          { label: "tuple", cells: ["`(\"a\", \"b\")`", "`['a', 'b']`: no tuple type"], verdict: "bad" },
          { label: "`datetime`, set", cells: ["no JSON type", "`TypeError` unless converted to text first"], verdict: "bad" },
          { label: "invalid text", cells: ["`{'a': 1}`", "`json.JSONDecodeError`, a subclass of `ValueError`"], verdict: "bad" },
        ] },
        {
          type: "example",
          example: {
            title: "Dates must become text; load wants a file",
            lang: "python",
            code: "import json\nfrom datetime import date\nprint(json.loads(\"[true, false, null, 1.5, \\\"s\\\", {\\\"k\\\": [1]}]\"))\ntry:\n    json.dumps({\"d\": date(2026, 1, 1)})\nexcept TypeError as e:\n    print(\"TypeError:\", e)\nprint(json.dumps({\"d\": date(2026, 1, 1).isoformat()}))\ntry:\n    json.load(\"{}\")\nexcept AttributeError as e:\n    print(\"AttributeError:\", e)\nprint(issubclass(json.JSONDecodeError, ValueError))",
            run: "cpython",
            output: { kind: "text", text: "[True, False, None, 1.5, 's', {'k': [1]}]\nTypeError: Object of type date is not JSON serializable\n{\"d\": \"2026-01-01\"}\nAttributeError: 'str' object has no attribute 'read'\nTrue" },
            walkthrough: [
              { lines: [3, 3], md: "Every JSON type mapped to Python." },
              { lines: [4, 8], md: "A date raises `TypeError`; `.isoformat()` turns it into text first." },
              { lines: [9, 12], md: "`load` (no s) expects a file object: passing a string is the lesson's `AttributeError`." },
            ],
          },
        },
      ],
    },
    {
      id: "nested-data",
      heading: "Nested data and flattening",
      kicker: "7",
      layout: "wide",
      covers: ["Nested data"],
      blocks: [
        { type: "bullets", style: "arrow", items: [
          "Reach in with chained indexing: `order[\"customer\"][\"city\"]`; loop over inner lists.",
          "**Flattening**: one flat row per innermost item, outer values copied onto each row.",
          "Optional key? `dict.get(key, default)`: a missing key in `[]` raises `KeyError`.",
        ] },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["id", "city", "items"], rows: [[1, "Oslo", "[A×2, B×1]"], [2, "Rome", "[A×5]"], [3, "Oslo", "[]"]] }],
          op: "for order in orders: for item in order[\"items\"]: rows.append({...})",
          opLang: "python",
          output: { type: "table", columns: ["order_id", "city", "sku", "qty"], rows: [[1, "Oslo", "A", 2], [1, "Oslo", "B", 1], [2, "Rome", "A", 5]] },
          caption: "Example 6: three nested orders become three flat rows; order 3 has no items, so it adds none (lesson output: `3 rows from 3 orders`).",
        },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "8",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The first stage of nearly every data project",
            desc: "Raw CSV and JSON are read reliably, types are converted explicitly, nested API data is flattened, and clean output is written for a table.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "raw", label: "raw CSV / JSON", sub: "exports, API responses", shape: "doc" },
              { id: "read", label: "parse", sub: "csv / json modules" },
              { id: "conv", label: "convert types", sub: "int(), float()", tone: "definition" },
              { id: "flat", label: "flatten nested", sub: "one row per item" },
              { id: "out", label: "clean output", sub: "table, database", tone: "result", shape: "db" },
            ],
            edges: [
              { from: "raw", to: "read" },
              { from: "read", to: "conv" },
              { from: "conv", to: "flat" },
              { from: "flat", to: "out" },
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
        { type: "code", lang: "python", code: `import csv

reader = csv.DictReader(f)
writer = csv.DictWriter(f, fieldnames=["a", "b"], lineterminator="\\n")
writer.writeheader()
writer.writerow({"a": 1, "b": 2})`, caption: "Read and write CSV. `f`: opened with `newline=\"\"`, or `io.StringIO`.", annotations: [
          { line: 4, note: "`fieldnames` fixes the column order" },
        ] },
        { type: "code", lang: "python", code: `import json

value = json.loads(text)
text = json.dumps(value, indent=2, sort_keys=True)`, caption: "Convert JSON." },
        { type: "table", columns: ["Call", "Returns"], rows: [
          ["`csv.reader(f)`", "An iterator of lists of strings."],
          ["`csv.DictReader(f)`", "An iterator of dictionaries; `.fieldnames` holds the header."],
          ["`csv.writer(f).writerow(seq)`", "Writes one line."],
          ["`csv.DictWriter(f, fieldnames)`", "A writer for dictionaries; `writeheader()`, `writerow()`, `writerows()`."],
          ["`json.loads(s)` / `json.dumps(v)`", "Python value / JSON text."],
          ["`json.load(f)` / `json.dump(v, f)`", "Python value read from a file / writes JSON text into a file."],
          ["`d.get(key, default)`", "The value, or the default when the key is missing."],
          ["`io.StringIO(text)`", "A file-like object over a string; `.getvalue()` returns what was written."],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: split vs csv, DictReader with conversion",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Why split(\",\") is not enough", "Example 2: DictReader and type conversion"],
      blocks: [
        { type: "code", lang: "python", code: `import csv
import io

text = 'id,name\\n1,"Lopez, Ana"\\n2,Bo\\n'
print(text.splitlines()[1].split(","))
for row in csv.reader(io.StringIO(text)):
    print(row)`, caption: "Example 1", annotations: [
          { line: 5, note: "naive split: three pieces" },
          { line: 6, note: "csv: two fields, quotes removed, all strings" },
        ] },
        { type: "code", lang: "text", code: "['1', '\"Lopez', ' Ana\"']\n['id', 'name']\n['1', 'Lopez, Ana']\n['2', 'Bo']", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `import csv
import io

text = """product,qty,price
pen,10,1.5
book,3,12.0
bag,,40.0
"""
total = 0
for row in csv.DictReader(io.StringIO(text)):
    qty = int(row["qty"]) if row["qty"] else 0
    line = qty * float(row["price"])
    total += line
    print(row["product"], qty, line)
print("total", total)`, caption: "Example 2", annotations: [
          { line: 7, note: "empty `qty` field: the string `\"\"`" },
          { line: 11, note: "explicit conversion, with a decision for empty: 0" },
          { line: 12, note: "`float()` before multiplying" },
        ] },
        { type: "code", lang: "text", code: "pen 10 15.0\nbook 3 36.0\nbag 0 0.0\ntotal 51.0", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: DictWriter, JSON round trip",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Writing CSV with DictWriter", "Example 4: JSON round trip"],
      blocks: [
        { type: "code", lang: "python", code: `import csv
import io

rows = [
    {"city": "Berlin", "sales": 1200, "note": "ok"},
    {"city": "Lisbon", "sales": 950, "note": "late, partial"},
]
buffer = io.StringIO()
writer = csv.DictWriter(buffer, fieldnames=["city", "sales", "note"], lineterminator="\\n")
writer.writeheader()
writer.writerows(rows)
print(buffer.getvalue(), end="")`, caption: "Example 3", annotations: [
          { line: 6, note: "a comma inside a value" },
          { line: 8, note: "a real file: `open(\"out.csv\", \"w\", newline=\"\", encoding=\"utf-8\")`" },
          { line: 9, note: "`fieldnames` fixes the order" },
        ] },
        { type: "code", lang: "text", code: "city,sales,note\nBerlin,1200,ok\nLisbon,950,\"late, partial\"", caption: "Output shown in the lesson: quoted automatically." },
        { type: "code", lang: "python", code: `import json

data = {"id": 7, "tags": ("a", "b"), "active": True, "manager": None}
text = json.dumps(data, sort_keys=True)
print(text)
back = json.loads(text)
print(back)
print(back["tags"] == ("a", "b"), back["tags"] == ["a", "b"])
print(json.loads(json.dumps({1: "one"})))
print(json.dumps({"b": [1, 2], "a": {"x": 1}}, indent=2, sort_keys=True))`, caption: "Example 4", annotations: [
          { line: 4, note: "`True`/`None` become `true`/`null`" },
          { line: 8, note: "the tuple came back as a list" },
          { line: 9, note: "integer key came back as a string" },
          { line: 10, note: "readable, stable text" },
        ] },
        { type: "code", lang: "text", code: "{\"active\": true, \"id\": 7, \"manager\": null, \"tags\": [\"a\", \"b\"]}\n{'active': True, 'id': 7, 'manager': None, 'tags': ['a', 'b']}\nFalse True\n{'1': 'one'}\n{\n  \"a\": {\n    \"x\": 1\n  },\n  \"b\": [\n    1,\n    2\n  ]\n}", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: files, errors, nesting; JSON to CSV",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 5: Files, errors and nested access", "Example 6: JSON to CSV, a flattening pipeline"],
      blocks: [
        { type: "code", lang: "python", code: `import json

order = {"id": 1, "customer": {"name": "Ana", "city": "Oslo"}, "items": [{"sku": "A", "qty": 2}, {"sku": "B", "qty": 1}]}
with open("order.json", "w", encoding="utf-8") as f:
    json.dump(order, f)
with open("order.json", encoding="utf-8") as f:
    loaded = json.load(f)
print(loaded["customer"]["city"])
print(sum(item["qty"] for item in loaded["items"]))
print(loaded["customer"].get("phone", "unknown"))
try:
    json.loads("{'a': 1}")
except ValueError as error:
    print(type(error).__name__)`, caption: "Example 5", annotations: [
          { line: 5, note: "`dump`/`load`: file versions" },
          { line: 8, note: "chained keys into the nested object" },
          { line: 10, note: "`get` default for an absent key" },
          { line: 12, note: "single quotes are not JSON" },
        ] },
        { type: "code", lang: "text", code: "Oslo\n3\nunknown\nJSONDecodeError", caption: "Output shown in the lesson." },
        { type: "code", lang: "python", code: `import csv
import io
import json

text = """[
  {"id": 1, "city": "Oslo", "items": [{"sku": "A", "qty": 2}, {"sku": "B", "qty": 1}]},
  {"id": 2, "city": "Rome", "items": [{"sku": "A", "qty": 5}]},
  {"id": 3, "city": "Oslo", "items": []}
]"""
rows = []
for order in json.loads(text):
    for item in order["items"]:
        rows.append({"order_id": order["id"], "city": order["city"], "sku": item["sku"], "qty": item["qty"]})

out = io.StringIO()
writer = csv.DictWriter(out, fieldnames=["order_id", "city", "sku", "qty"], lineterminator="\\n")
writer.writeheader()
writer.writerows(rows)
print(out.getvalue(), end="")
print(len(rows), "rows from 3 orders")`, caption: "Example 6", annotations: [
          { line: 11, note: "outer loop: orders" },
          { line: 12, note: "inner loop: items" },
          { line: 13, note: "outer values copied onto each row" },
        ] },
        { type: "code", lang: "text", code: "order_id,city,sku,qty\n1,Oslo,A,2\n1,Oslo,B,1\n2,Rome,A,5\n3 rows from 3 orders", caption: "Output shown in the lesson." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "CSV and JSON at work", columns: [{ title: "Tool" }, { title: "Job" }], rows: [
          { label: "Loading exports", cells: ["`DictReader` + conversion (Examples 1, 2)", "a supplier's daily CSV, quoted names included"] },
          { label: "Files for other teams", cells: ["`DictWriter` (Example 3)", "fixed column order: downstream columns never move"] },
          { label: "API responses", cells: ["`json.loads`, nested access, flattening (Examples 5, 6)", "rows ready for a database or data frame"] },
          { label: "Configuration, checkpoints", cells: ["`json.dump` / `json.load`", "settings and last processed position"] },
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
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "summing or sorting unconverted values (`\"10\" < \"9\"`)",
            "`split(\",\")` on quoted data",
            "no `newline=\"\"` when writing: blank lines on Windows",
            "`json.load(text)`: `'str' object has no attribute 'read'`",
            "`json.loads(\"{'a': 1}\")`",
            "extra key into `DictWriter`: `ValueError`",
            "`d[\"missing\"]`: `KeyError`",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`int()` / `float()` first",
            "the `csv` module",
            "`open(..., newline=\"\")`",
            "`loads` for strings, `load` for files",
            "double quotes: `{\"a\": 1}`",
            "keys match `fieldnames`",
            "`d.get(\"missing\", default)`",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Read CSV", md: "`for row in csv.DictReader(f)`: row is a dict of strings" },
          { term: "Write CSV", md: "`w = csv.DictWriter(f, fieldnames=[...])`, `w.writeheader()`, `w.writerows(rows)`" },
          { term: "JSON", md: "`json.loads(s)`, `json.dumps(v, indent=2)`, `json.load(f)`, `json.dump(v, f)`" },
          { term: "Mapping", md: "object is dict, array is list, `null` is `None`" },
          { term: "Nested", md: "`d.get(\"k\", default)` for optional keys; flatten outer then inner" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 21 preview",
      kicker: "15",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Data", md: "`name,score` then `ada,90`, `bo,72`, `\"cy, jr\",85` in an `io.StringIO`." },
          { title: "Read", md: "`DictReader`, scores to `int`." },
          { title: "JSON", md: "`json.dumps(rows, sort_keys=True)`, parse back, print the average." },
          { title: "Check", md: "`\"cy, jr\"` stays one name; average rounds to `82.33`." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 21 (exceptions and logging)", md: "Run `int(\"abc\")` in the REPL, read the full message and note the exception name at the end." },
      ],
    },
  ],
  takeaways: [
    "The `csv` module handles quoting; `split(\",\")` does not.",
    "Every CSV value read is a string until you convert it: `\"10\" < \"9\"`.",
    "`DictReader`/`DictWriter` work by column name; open CSV files with `newline=\"\"`; `io.StringIO` for in-memory text.",
    "`loads`/`dumps` work on text, `load`/`dump` on files.",
    "JSON turns tuples into lists and int keys into strings; dates and sets need converting first.",
    "Flatten nested data outer loop then inner, copying outer values onto each row.",
  ],
});
