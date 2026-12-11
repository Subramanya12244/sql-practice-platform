import { defineConceptNote } from "../../../lib/klib/types";

/** C2 (klib stage 2). Gap note: filtering, sorting and field selection in collection endpoints. */
export default defineConceptNote({
  version: 1,
  id: "api-filtering-sorting",
  subject: "apis",
  category: "Collections and queries",
  title: "Filtering, sorting and field selection in REST APIs",
  difficulty: "Intermediate",
  summary: "Collection endpoints take filter, sort and field-selection query parameters; a good server allow-lists every name, ends every sort with a unique tie-breaker and rejects what it does not understand with 400.",
  keywords: ["filtering", "sorting", "sort parameter", "field selection", "sparse fieldsets", "query parameters", "allow-list", "tie-breaker", "stable sort", "order by injection"],
  tags: ["filtering", "sorting", "query-parameters", "collections"],
  estMinutes: 15,
  topics: ["api-filtering-and-sorting", "api-query-parameters"],
  prerequisites: ["klib:api-url-path-query-params", "klib:api-rest-architecture"],
  related: ["klib:api-pagination", "klib:api-status-codes", "klib:api-versioning", "klib:api-openapi", "note:limit-offset"],
  status: "published",
  covers: { tags: ["query parameters", "filtering", "sorting", "pagination"], notes: ["python-api-integration", "limit-offset"] },

  learn: [
    "The common query conventions for filters (`status=open`, `min_total=100`), sorting (`sort=-total,id`) and field selection (`fields=id,total`).",
    "Why every sort needs a unique tie-breaker, especially with pagination.",
    "How allow-listing parameter and column names prevents injection and silent mistakes.",
    "How filters and sort order interact with cursors, and what a server should do with an unknown parameter.",
  ],
  definition:
    "**Filtering** narrows a collection to the items that match conditions, **sorting** fixes the order in which they are returned, and **field selection** (sparse fieldsets) limits which properties of each item come back. In HTTP APIs all three are usually expressed as **query parameters** on a collection URI such as `GET /orders?status=open&sort=-total&fields=id,total`. No RFC standardises their names; each API documents its own convention, ideally in its OpenAPI description.",
  why:
    "Without server-side filters a client downloads the whole collection and throws most of it away, which wastes the rate limit and the network. Without a defined sort, two identical requests can return items in a different order, and paginated extraction then repeats or skips rows. Without strict validation, a typo such as `stauts=open` is silently ignored and the client receives every order while believing it received only open ones.",
  analogy:
    "A library catalogue search: the filters are the boxes you fill in (author, year), the sort is \"newest first, then by title\" so two books from the same year always come out in the same order, and field selection is asking the librarian for just the titles instead of the full record cards. A good librarian tells you when you fill in a box the catalogue does not have.",
  howItWorks: [
    {
      heading: "Common conventions",
      blocks: [
        { type: "table", columns: ["Need", "Typical form", "Notes"], rows: [
          ["Equality filter", "`?status=open`", "One parameter per filterable field."],
          ["Range filter", "`?min_total=100&max_total=500` or `?created_after=2026-01-01`", "Explicit names are easier to validate than an operator language."],
          ["Several values", "`?status=open,shipped` or `?status=open&status=shipped`", "Document which form you accept; parsers treat them differently."],
          ["Sort", "`?sort=-total,id`", "Comma-separated keys, `-` for descending; applied left to right."],
          ["Field selection", "`?fields=id,total`", "Smaller responses; the server still controls what is visible."],
        ], caption: "Conventions vary between APIs; these are common, not standard. Always read the API's own documentation." },
        { type: "callout", tone: "tip", title: "Filter language vs explicit parameters", md: "Some APIs accept a small expression language (`?filter=total gt 100`). It is flexible but needs a real parser and careful limits. Explicit, typed parameters are simpler to validate, document and cache." },
      ],
    },
    {
      heading: "Sort: always end with a unique key",
      blocks: [
        { type: "prose", md: "Sorting by `total` alone leaves orders with equal totals in an unspecified order: the database may return them differently on each call. Append a unique key (usually `id`) as the last sort key so the order is **total** (every pair of items has a defined order). The server can add the tie-breaker itself when the client leaves it out." },
        { type: "bullets", style: "arrow", items: [
          "`sort=total` → server sorts by `total, id`.",
          "`sort=-total` → `total DESC, id ASC`.",
          "Cursor pagination encodes the last item's sort values (`total`, `id`), so the next page starts exactly after it.",
        ] },
      ],
    },
    {
      heading: "Validate: allow-list names, type-check values, reject the unknown",
      blocks: [
        { type: "prose", md: "Every parameter name, sortable field and selectable field is checked against a fixed **allow-list** on the server. Values are parsed into their types (an integer for `min_total`). Anything unknown or malformed gets **400 Bad Request** with a body that names the problem (for example an RFC 9457 problem details document). Never build `ORDER BY` or column lists by pasting user text into SQL: identifiers cannot be bound as parameters, so map allowed names to fixed column names instead." },
        { type: "callout", tone: "warning", title: "Cursors are tied to the query", md: "A cursor produced for `status=open&sort=-total` describes a position in *that* ordered result. If the client changes the filter or sort and reuses the cursor, the position is meaningless. Encode the filter and sort in the cursor (or sign it) and answer 400 when they do not match." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "How a server answers GET /orders?status=open&sort=-total",
        desc: "The query string is parsed, every name is checked against allow-lists (unknown names give 400), then filters run, the sort gets a unique tie-breaker, the page is cut and only the selected fields are returned.",
        provenance: "conceptual",
        direction: "down",
        nodes: [
          { id: "parse", label: "Parse query string", sub: "status=open, sort=-total", shape: "pill" },
          { id: "check", label: "Names and values allowed?", shape: "diamond", tone: "definition" },
          { id: "bad", label: "400 Bad Request", sub: "detail: unknown parameter", tone: "warning" },
          { id: "filter", label: "Apply filters", sub: "WHERE status = 'open'" },
          { id: "sort", label: "Sort + tie-breaker", sub: "ORDER BY total DESC, id", tone: "definition" },
          { id: "page", label: "Cut one page", sub: "limit + cursor" },
          { id: "fields", label: "Project fields", sub: "fields=id,total" },
          { id: "ok", label: "200 OK + JSON", tone: "result" },
        ],
        edges: [
          { from: "parse", to: "check" },
          { from: "check", to: "bad", label: "no", tone: "warning" },
          { from: "check", to: "filter", label: "yes" },
          { from: "filter", to: "sort" },
          { from: "sort", to: "page" },
          { from: "page", to: "fields" },
          { from: "fields", to: "ok" },
        ],
        steps: [
          { label: "Parse the query string into names and values", show: ["parse", "check"] },
          { label: "Unknown names or bad values stop here with 400", show: ["bad"] },
          { label: "Filter, then sort with a unique tie-breaker", show: ["filter", "sort"] },
          { label: "Cut the page and keep only the selected fields", show: ["page", "fields", "ok"] },
        ],
      },
    },
    {
      type: "comparison",
      title: "Lenient vs strict parameter handling",
      columns: [{ title: "Lenient (ignore unknown)", tone: "warning" }, { title: "Strict (400 on unknown)", tone: "result" }],
      rows: [
        { label: "Typo `stauts=open`", cells: ["Returns every order; client never notices", "400 names the bad parameter"], verdict: "good" },
        { label: "`sort=password`", cells: ["Error deep in the database, or a leak of ordering by a hidden column", "400: field not sortable"], verdict: "good" },
        { label: "Adding new filters later", cells: ["Old servers silently ignore them", "Old servers reject them clearly"], verdict: "neutral" },
      ],
      note: "Strict validation is a design choice the API documents; many public APIs choose it for filters and sort keys.",
    },
  ],
  interactive: [{ widget: "api-pagination", caption: "Page through a sorted collection and see why the sort must end with a unique key." }],
  syntax: {
    lang: "http",
    template: "GET /{collection}?{filters}&sort={sort}&fields={fields}&limit={limit}",
    parts: [
      { key: "collection", label: "collection", md: "The resource collection, for example `orders`." },
      { key: "filters", label: "filters", md: "Allow-listed, typed conditions: `status=open&min_total=100`.", optional: true },
      { key: "sort", label: "sort keys", md: "Comma-separated, `-` for descending. The server appends a unique tie-breaker.", optional: true, tone: "definition" },
      { key: "fields", label: "field selection", md: "Which properties to return. Unknown fields give 400.", optional: true },
      { key: "limit", label: "page size", md: "Bounded by a server maximum; combine with a cursor for the next page.", optional: true, tone: "advanced" },
    ],
  },
  examples: [
    {
      title: "A real server that filters, sorts with a tie-breaker and rejects unknown names",
      lang: "python",
      code: String.raw`import json, threading, urllib.error, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlsplit

ORDERS = [
    {"id": 1, "status": "open", "total": 120, "customer": "Asha"},
    {"id": 2, "status": "shipped", "total": 80, "customer": "Ben"},
    {"id": 3, "status": "open", "total": 80, "customer": "Chen"},
    {"id": 4, "status": "open", "total": 300, "customer": "Dara"},
    {"id": 5, "status": "cancelled", "total": 45, "customer": "Eli"},
]
FILTERS = {"status", "min_total"}
SORTABLE = {"id", "total", "customer"}
FIELDS = {"id", "status", "total", "customer"}

def select(query):
    q = {k: v[-1] for k, v in parse_qs(query).items()}
    unknown = set(q) - FILTERS - {"sort", "fields"}
    if unknown:
        raise ValueError("unknown parameter: " + ", ".join(sorted(unknown)))
    rows = ORDERS
    if "status" in q:
        rows = [r for r in rows if r["status"] == q["status"]]
    if "min_total" in q:
        rows = [r for r in rows if r["total"] >= int(q["min_total"])]
    keys = [k for k in q.get("sort", "id").split(",") if k]
    for key in keys:
        if key.lstrip("-") not in SORTABLE:
            raise ValueError("cannot sort by: " + key)
    if "id" not in [k.lstrip("-") for k in keys]:
        keys.append("id")
    for key in reversed(keys):
        rows = sorted(rows, key=lambda r: r[key.lstrip("-")], reverse=key.startswith("-"))
    fields = q.get("fields", "id,status,total,customer").split(",")
    if set(fields) - FIELDS:
        raise ValueError("unknown field: " + ", ".join(sorted(set(fields) - FIELDS)))
    return [{f: r[f] for f in fields} for r in rows]

class Api(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_GET(self):
        try:
            status, payload = 200, {"data": select(urlsplit(self.path).query)}
        except ValueError as exc:
            status, payload = 400, {"title": "Bad Request", "detail": str(exc)}
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/problem+json" if status == 400 else "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

server = HTTPServer(("127.0.0.1", 0), Api)
threading.Thread(target=server.serve_forever, daemon=True).start()
base = "http://127.0.0.1:%d" % server.server_port

def get(path):
    try:
        with urllib.request.urlopen(base + path, timeout=5) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as err:
        return err.code, json.loads(err.read())

for path in ["/orders?status=open&sort=-total",
             "/orders?sort=total",
             "/orders?min_total=80&sort=-total&fields=id,total",
             "/orders?stauts=open",
             "/orders?sort=password"]:
    status, payload = get(path)
    if status == 200:
        rows = payload["data"]
        print(status, path, rows if "fields=" in path else [r["id"] for r in rows])
    else:
        print(status, path, payload["detail"])
server.shutdown()`,
      run: "cpython",
      output: { kind: "text", text: "200 /orders?status=open&sort=-total [4, 1, 3]\n200 /orders?sort=total [5, 2, 3, 1, 4]\n200 /orders?min_total=80&sort=-total&fields=id,total [{'id': 4, 'total': 300}, {'id': 1, 'total': 120}, {'id': 2, 'total': 80}, {'id': 3, 'total': 80}]\n400 /orders?stauts=open unknown parameter: stauts\n400 /orders?sort=password cannot sort by: password" },
      walkthrough: [
        { lines: [5, 14], md: "Five orders and three **allow-lists**: which parameters filter, which fields may be sorted on, which fields may be returned." },
        { lines: [16, 20], md: "Parse the query string. Any name that is not a known filter, `sort` or `fields` raises an error, which becomes a 400." },
        { lines: [21, 25], md: "Filters run first. `int(...)` type-checks `min_total`; a non-number also raises `ValueError` and becomes a 400." },
        { lines: [26, 31], md: "Sort keys are checked against `SORTABLE`, then `id` is appended when missing so ties (orders 2 and 3 both total 80) always come back in the same order." },
        { lines: [32, 33], md: "Python's sort is stable, so sorting by the keys from last to first gives a correct multi-key sort; `-` means descending." },
        { lines: [34, 37], md: "Field selection, also allow-listed, then each row is projected to the chosen fields." },
        { lines: [39, 52], md: "The handler turns a `ValueError` into 400 with a small problem-details body; success is 200 with `data`." },
        { lines: [65, 75], md: "Five real requests. The tie between orders 2 and 3 is broken by `id` in both directions, the typo `stauts` and the non-sortable `password` are rejected instead of silently ignored." },
      ],
    },
    {
      title: "The same query with requests (params= builds the query string)",
      lang: "python",
      code: `import requests

resp = requests.get(
    "https://api.example.test/orders",
    params={"status": "open", "sort": "-total", "fields": "id,total", "limit": 50},
    timeout=(3.05, 10),
)
resp.raise_for_status()
print(resp.url)
print(resp.json()["data"][:2])`,
      run: "none",
      output: { kind: "text", text: "https://api.example.test/orders?status=open&sort=-total&fields=id%2Ctotal&limit=50\n[{'id': 4, 'total': 300}, {'id': 1, 'total': 120}]" },
      outputNote: "Illustrative: `api.example.test` is a reserved example name and `requests` is not in the verified harness. `params=` percent-encodes values, so the comma in `fields` is sent as `%2C`, which servers decode back to a comma.",
      walkthrough: [
        { lines: [3, 7], md: "Pass filters, sort and fields as a dict; never concatenate them into the URL by hand." },
        { lines: [8, 10], md: "`raise_for_status()` turns a 400 for a bad parameter into an exception instead of quietly treating the error body as data." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Pasting the sort parameter into SQL",
      wrong: { lang: "python", code: "sql = \"SELECT * FROM orders ORDER BY \" + request.args[\"sort\"]" },
      right: { lang: "python", code: "COLUMNS = {\"total\": \"total\", \"created\": \"created_at\"}\nkey = request.args.get(\"sort\", \"created\")\nif key not in COLUMNS:\n    abort(400)\nsql = f\"SELECT * FROM orders ORDER BY {COLUMNS[key]}, id\"" },
      why: "Identifiers in `ORDER BY` cannot be bind parameters, so raw user text there is SQL injection. Map allowed names to fixed column names and reject the rest.",
    },
    {
      title: "Sorting by a non-unique key",
      wrong: { lang: "http", code: "GET /orders?sort=total&limit=2" },
      right: { lang: "http", code: "GET /orders?sort=total,id&limit=2" },
      why: "Orders with the same total can come back in a different order on each request, so pages overlap or skip items. End every sort with a unique key, or have the server add one.",
    },
    {
      title: "Silently ignoring unknown parameters",
      wrong: { md: "`GET /orders?stauts=open` returns every order with 200." },
      right: { md: "Return 400 with a detail such as \"unknown parameter: stauts\"." },
      why: "A typo then looks like a successful, filtered request, and a pipeline loads far more data than intended.",
    },
  ],
  whenToUse: [
    "Any collection endpoint that can return more items than one client needs.",
    "Incremental extraction: filter by an updated-after timestamp, sort by `(updated_at, id)`, paginate with a cursor.",
    "Mobile or bandwidth-limited clients: field selection shrinks responses.",
  ],
  whenNotToUse: [
    "Do not expose an open-ended filter language or arbitrary sort on unindexed columns without limits: one request can force a full scan.",
    "Complex search (full text, relevance ranking, many nested conditions) usually belongs in a dedicated search endpoint with a request body, not a long query string.",
  ],
  interview: [
    { q: "Why should a sort parameter always end with a unique key?", a: "Items with equal sort values have no defined order, so the database may return them differently between requests. With pagination that causes duplicates and gaps. Appending a unique key such as `id` makes the order total and repeatable.", level: "Beginner" },
    { q: "How do you prevent injection through sort or field parameters?", a: "Allow-list every name and map it to a fixed column. Identifiers cannot be passed as bind parameters, so user text must never be concatenated into `ORDER BY` or the select list. Unknown names get 400.", level: "Intermediate" },
    { q: "Should an API ignore unknown query parameters?", a: "For filters and sort keys, rejecting them with 400 is safer: a typo otherwise widens the result silently. Some APIs ignore unknown parameters for forward compatibility; whichever rule is chosen should be documented.", level: "Intermediate" },
    { q: "How do filters and sorting interact with cursor pagination?", a: "A cursor encodes a position in one specific filtered and sorted result, typically the last item's sort values plus its id. Changing the filter or sort invalidates it, so the server should bind the cursor to the query (encode or sign it) and reject mismatches.", level: "Advanced" },
  ],
  deeperReading: [
    { entryId: "day:e103", label: "Daily lesson (engineer day 103): API requests with Python (query parameters)", href: "/daily/engineer/day/103" },
    { entryId: "day:e106", label: "Daily lesson (engineer day 106): Pagination", href: "/daily/engineer/day/106" },
    { entryId: "note:limit-offset", label: "Theory note: LIMIT and OFFSET in SQL", href: "/notes/limit-offset" },
    { entryId: "note:python-api-integration", label: "Theory note: API integration in Python", href: "/notes/python-api-integration" },
  ],
  practice: [
    { kind: "python-exercise", ref: "pagination-params", href: "/practice/python/pagination-params", label: "Pagination Parameters (validate and clamp query inputs)" },
    { kind: "python-exercise", ref: "cursor-api-extract", href: "/practice/python/cursor-api-extract", label: "Extract All Pages From A Cursor API" },
    { kind: "daily", ref: "e103", href: "/daily/engineer/day/103", label: "Day 103: API requests with Python" },
  ],
  revision: [
    "Filters, sort and fields are query parameters on the collection URI; names are per-API conventions.",
    "`sort=-total,id`: comma-separated keys, `-` descending, always end with a unique key.",
    "Allow-list every parameter, sortable field and selectable field; 400 for anything unknown.",
    "Never paste sort/field names into SQL; map to fixed columns.",
    "A cursor belongs to one filter + sort; changing either invalidates it.",
  ],
  keyTerms: [
    { term: "Sparse fieldset", md: "Returning only the fields the client asked for (`fields=id,total`)." },
    { term: "Tie-breaker", md: "A unique last sort key that gives items with equal sort values a fixed order." },
    { term: "Allow-list", md: "The fixed set of names a server accepts; anything else is rejected." },
  ],
  references: [
    "RFC 3986 (URI Generic Syntax): the query component",
    "RFC 9110 (HTTP Semantics)",
    "RFC 9457 (Problem Details for HTTP APIs)",
    "WHATWG URL Standard: application/x-www-form-urlencoded parsing",
    "OWASP SQL Injection Prevention Cheat Sheet",
  ],
});
