import { defineConceptNote } from "../../../lib/klib/types";

/** C2 (klib stage 2). Gap note: URL anatomy, path parameters vs query parameters, percent-encoding. */
export default defineConceptNote({
  version: 1,
  id: "api-url-path-query-params",
  subject: "apis",
  category: "Requests and responses",
  title: "URL anatomy: path parameters vs query parameters",
  difficulty: "Beginner",
  summary: "A URL names a resource with its path, where path parameters identify which item, and refines the request with query parameters for filters, sorting and paging; both must be percent-encoded correctly.",
  keywords: ["url", "uri", "path parameter", "query parameter", "query string", "percent-encoding", "url encoding", "urlencode", "fragment", "endpoint", "route"],
  tags: ["urls", "query-parameters", "path-parameters", "http"],
  estMinutes: 12,
  topics: ["api-path-parameters", "api-query-parameters"],
  prerequisites: ["klib:api-http-fundamentals"],
  related: ["klib:api-filtering-sorting", "klib:api-pagination", "klib:api-rest-architecture", "klib:api-request-bodies", "klib:api-authentication"],
  status: "published",
  covers: { tags: ["query parameters", "default arguments", "pagination"], notes: ["python-api-integration"] },

  learn: [
    "The parts of a URL (RFC 3986): scheme, authority, path, query, fragment.",
    "When a value belongs in the path (identity) and when in the query (options).",
    "How to build and parse query strings safely with `urllib.parse`.",
    "Percent-encoding, repeated keys, and why the fragment never reaches the server.",
  ],
  definition:
    "A **URL** has the form `scheme://authority/path?query#fragment` (RFC 3986). A **path parameter** is a variable segment of the path that identifies a resource, such as `42` in `/orders/42`. A **query parameter** is a `key=value` pair in the query string after `?`, joined with `&`, that modifies the request without changing which resource is named, such as `?status=open&limit=20`.",
  why:
    "Every API call starts with a URL, and small URL mistakes are common pipeline bugs: an unencoded `&` in a search term silently splits one parameter into two, a filter put in the path breaks caching and routing, a date with `+` turns into a space. Knowing the convention (identity in the path, options in the query) also lets you read an unfamiliar API's documentation quickly.",
  analogy:
    "The path is a postal address down to the flat number (`/customers/7/orders`); the query is the note on the parcel (\"only open orders, newest first, 20 at a time\"). Change the address and you reach a different home; change the note and you get a different selection from the same home.",
  howItWorks: [
    {
      heading: "Anatomy of a URL",
      blocks: [
        { type: "code", lang: "text", code: "https://api.example.test:443/v1/customers/7/orders?status=open&sort=-created_at&limit=20#top", caption: "One URL, five parts.", annotations: [
          { line: 1, note: "`https` scheme · `api.example.test:443` authority (host and port) · `/v1/customers/7/orders` path · `status=open&sort=-created_at&limit=20` query · `top` fragment" },
        ] },
        { type: "bullets", items: [
          "**Scheme**: protocol, `https` (default port 443) or `http` (80).",
          "**Authority**: host and optional port (and, rarely, `user@`; never put passwords there).",
          "**Path**: hierarchical segments separated by `/`. Templates in docs look like `/customers/{customer_id}/orders`.",
          "**Query**: after `?`; by convention `key=value` pairs joined by `&` (the HTML form encoding). Order is not meaningful to most APIs.",
          "**Fragment**: after `#`; used by the client only. It is **not sent** in the HTTP request.",
        ] },
      ],
    },
    {
      heading: "Path or query? A simple rule",
      blocks: [
        { type: "compare",
          left: { title: "Path parameter", tone: "definition", blocks: [
            { type: "bullets", items: ["Identifies **which** resource: `/orders/42`, `/customers/7/orders`.", "Required: without it the URL names something else.", "Missing item: 404."] },
          ] },
          right: { title: "Query parameter", tone: "result", blocks: [
            { type: "bullets", items: ["Refines **how much / which subset**: `?status=open`, `?sort=-created_at`, `?limit=20&cursor=...`.", "Usually optional, with documented defaults.", "No matches: 200 with an empty list."] },
          ] },
          verdict: "Identity in the path, options in the query. Request data for creating or changing things goes in the body.",
        },
      ],
    },
    {
      heading: "Encoding",
      blocks: [
        { type: "prose", md: "Only a limited set of characters may appear literally in a URL. Others are **percent-encoded** as `%` plus two hex digits of each UTF-8 byte: a space is `%20`, `&` is `%26`, `é` is `%C3%A9`. In query strings built with form encoding a space may also be `+`, so a literal `+` must be sent as `%2B`. Let a library encode: `urllib.parse.urlencode(params)` for queries and `urllib.parse.quote(segment, safe=\"\")` for a path segment." },
        { type: "callout", tone: "warning", title: "Repeated keys", md: "`?tag=a&tag=b` is legal and common for multi-value filters. Parse with `parse_qs` (a list per key) rather than a plain dict, which would keep only one value. Some APIs use `tag=a,b` instead: follow the documentation." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "How a server splits a URL into route, path parameter and query",
        desc: "The URL path /customers/7/orders is matched against the route template /customers/{id}/orders, giving id = 7; the query string status=open&limit=2 is parsed into filters; the fragment stays in the client.",
        provenance: "conceptual",
        direction: "right",
        nodes: [
          { id: "url", label: "/customers/7/orders?status=open&limit=2#top", shape: "pill" },
          { id: "frag", label: "#top", sub: "kept by the client, not sent", tone: "warning", shape: "note" },
          { id: "route", label: "/customers/{id}/orders", sub: "route template", tone: "definition" },
          { id: "pp", label: "id = 7", sub: "path parameter: which resource", tone: "definition" },
          { id: "qp", label: "status=open, limit=2", sub: "query: which subset", tone: "result" },
          { id: "handler", label: "list_orders(7, status, limit)", sub: "handler", shape: "box" },
        ],
        edges: [
          { from: "url", to: "frag", label: "client strips", style: "dashed" },
          { from: "url", to: "route", label: "match path" },
          { from: "route", to: "pp", label: "capture" },
          { from: "url", to: "qp", label: "parse query" },
          { from: "pp", to: "handler" },
          { from: "qp", to: "handler" },
        ],
        steps: [
          { label: "The client drops the fragment before sending", show: ["url", "frag"] },
          { label: "The path matches a route and yields the path parameter", show: ["route", "pp"] },
          { label: "The query string becomes filters and paging options", show: ["qp"] },
          { label: "Both reach the handler", show: ["handler"] },
        ],
      },
    },
  ],
  syntax: {
    lang: "text",
    template: "{scheme}://{host}/{collection}/{id}?{key}={value}&{key2}={value2}#{fragment}",
    parts: [
      { key: "scheme", label: "scheme", md: "`https` for APIs." },
      { key: "host", label: "authority", md: "Host name and optional `:port`." },
      { key: "collection", label: "path segment", md: "A fixed part of the route, e.g. `orders`." },
      { key: "id", label: "path parameter", md: "A variable segment that identifies one resource. Encode with `quote(value, safe=\"\")`.", tone: "definition" },
      { key: "key", label: "query parameter", md: "Optional `key=value` pairs after `?`, joined with `&`. Build with `urlencode`.", optional: true, tone: "result" },
      { key: "fragment", label: "fragment", md: "Client-side only; never sent to the server.", optional: true },
    ],
  },
  examples: [
    {
      title: "Build, parse and encode URLs with urllib.parse",
      lang: "python",
      code: String.raw`from urllib.parse import urlsplit, parse_qs, urlencode, quote, urlunsplit

url = "https://api.example.test/v1/customers/7/orders?status=open&tag=gift&tag=rush&limit=20#top"
parts = urlsplit(url)
print("scheme  :", parts.scheme)
print("host    :", parts.hostname)
print("path    :", parts.path)
print("query   :", parse_qs(parts.query))
print("fragment:", parts.fragment)

customer_id = parts.path.split("/")[3]
print("path parameter customer_id =", customer_id)

search = {"q": "salt & pepper", "since": "2026-01-01T00:00:00+05:30", "limit": 2}
print(urlencode(search))
print("naive :", "q=" + search["q"])
print("path segment:", quote("reports/2026 Q1", safe=""))

new = urlunsplit(("https", "api.example.test", "/v1/products", urlencode(search), ""))
print(new)`,
      run: "cpython",
      output: { kind: "text", text: "scheme  : https\nhost    : api.example.test\npath    : /v1/customers/7/orders\nquery   : {'status': ['open'], 'tag': ['gift', 'rush'], 'limit': ['20']}\nfragment: top\npath parameter customer_id = 7\nq=salt+%26+pepper&since=2026-01-01T00%3A00%3A00%2B05%3A30&limit=2\nnaive : q=salt & pepper\npath segment: reports%2F2026%20Q1\nhttps://api.example.test/v1/products?q=salt+%26+pepper&since=2026-01-01T00%3A00%3A00%2B05%3A30&limit=2" },
      walkthrough: [
        { lines: [3, 9], md: "`urlsplit` separates the five parts; `parse_qs` turns the query into a dict of lists, so the repeated `tag` keeps both values." },
        { lines: [11, 12], md: "The path parameter is just a segment: index 3 of `['', 'v1', 'customers', '7', 'orders']`. Frameworks do this with route templates." },
        { lines: [14, 15], md: "`urlencode` percent-encodes each value: the space becomes `+`, `&` becomes `%26`, `:` becomes `%3A`, and the `+` in the time zone becomes `%2B` so it is not read back as a space." },
        { lines: [16, 16], md: "Plain string concatenation would leave `& pepper` in the URL, which a server parses as a second, empty parameter named ` pepper`." },
        { lines: [17, 17], md: "For a path segment use `quote(..., safe=\"\")` so a `/` inside the value cannot create an extra segment; spaces become `%20` in paths." },
        { lines: [19, 20], md: "`urlunsplit` assembles a URL from parts without manual string building." },
      ],
    },
    {
      title: "What the server receives: path and query, never the fragment",
      lang: "python",
      code: String.raw`import json, re, threading, urllib.error, urllib.request
from urllib.parse import urlsplit, parse_qs
from http.server import BaseHTTPRequestHandler, HTTPServer

ORDERS = {7: [{"id": 1, "status": "open"}, {"id": 2, "status": "paid"}, {"id": 3, "status": "open"}]}
ROUTE = re.compile(r"^/customers/(?P<customer_id>\d+)/orders$")

class Api(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_GET(self):
        target = urlsplit(self.path)
        match = ROUTE.match(target.path)
        query = parse_qs(target.query)
        if not match or int(match["customer_id"]) not in ORDERS:
            code, payload = 404, {"error": "not found"}
        else:
            rows = ORDERS[int(match["customer_id"])]
            if "status" in query:
                rows = [r for r in rows if r["status"] in query["status"]]
            limit = int(query.get("limit", ["50"])[0])
            code, payload = 200, {"received": self.path, "data": rows[:limit]}
        body = json.dumps(payload).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(body)

server = HTTPServer(("127.0.0.1", 0), Api)
threading.Thread(target=server.serve_forever, daemon=True).start()
base = "http://127.0.0.1:%d" % server.server_port

for path in ["/customers/7/orders?status=open&limit=1#top", "/customers/7/orders", "/customers/9/orders?status=open"]:
    try:
        with urllib.request.urlopen(base + path, timeout=5) as r:
            print(r.status, json.loads(r.read()))
    except urllib.error.HTTPError as e:
        print(e.code, json.loads(e.read()))
server.shutdown()`,
      run: "cpython",
      output: { kind: "text", text: "200 {'received': '/customers/7/orders?status=open&limit=1', 'data': [{'id': 1, 'status': 'open'}]}\n200 {'received': '/customers/7/orders', 'data': [{'id': 1, 'status': 'open'}, {'id': 2, 'status': 'paid'}, {'id': 3, 'status': 'open'}]}\n404 {'error': 'not found'}" },
      walkthrough: [
        { lines: [6, 6], md: "A route template as a regular expression: the named group captures the path parameter, and `\\d+` accepts only digits." },
        { lines: [12, 14], md: "The server splits its request target into path and query and matches the route." },
        { lines: [15, 16], md: "An unknown customer id in the **path** is a missing resource: 404." },
        { lines: [18, 22], md: "**Query** parameters only narrow the result: filter by status, then apply `limit` with a default. The response echoes the exact target the server received." },
        { lines: [33, 38], md: "The first URL carries `#top`, but the echoed `received` value has no fragment: urllib, like browsers, never sends it. Without a query the full list comes back; customer 9 gives 404 even with a valid query." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Building query strings by concatenation",
      wrong: { lang: "python", code: "url = base + \"/search?q=\" + term + \"&limit=\" + str(limit)" },
      right: { lang: "python", code: "url = base + \"/search?\" + urlencode({\"q\": term, \"limit\": limit})" },
      why: "A term containing `&`, `=`, `#`, `+` or a space corrupts the query or changes its meaning. `urlencode` (or `requests`' `params=`) encodes every value.",
    },
    {
      title: "Putting filters in the path",
      wrong: { lang: "text", code: "GET /orders/status/open/limit/20" },
      right: { lang: "text", code: "GET /orders?status=open&limit=20" },
      why: "The path should name a resource. Optional, combinable options in the path multiply routes, break the documented defaults and make caching and docs harder.",
    },
    {
      title: "Secrets in the query string",
      wrong: { lang: "text", code: "GET /orders?api_key=sk_live_..." },
      right: { lang: "text", code: "GET /orders\nAuthorization: Bearer <token>" },
      why: "URLs, including the query, are written to access logs, proxies and browser history. Credentials belong in headers.",
    },
  ],
  whenToUse: [
    "Path parameters for ids and hierarchy: `/customers/{customer_id}/orders/{order_id}`.",
    "Query parameters for filtering, sorting, field selection, pagination and search terms.",
    "`urllib.parse` (or `requests` `params=`) whenever a value comes from data or user input.",
  ],
  whenNotToUse: [
    "Do not send large or structured inputs (a list of 5,000 ids, a JSON document) in the query string: URLs have practical length limits. Use a POST body for a search request.",
    "Do not put credentials or personal data in any part of the URL.",
  ],
  interview: [
    { q: "When do you use a path parameter and when a query parameter?", a: "Path parameters identify the resource (`/orders/42`); without them the URL names something else, and a missing item is 404. Query parameters refine the request on the same resource: filters, sorting, paging, search; they are usually optional with defaults, and no matches is a 200 with an empty list.", level: "Beginner" },
    { q: "Why must query values be URL-encoded?", a: "Characters such as `&`, `=`, `#`, `+`, `?` and spaces have structural meaning in a URL. Unencoded, they split or end the query or change a value (`+` decodes as a space in form encoding). Percent-encoding makes the value travel literally.", level: "Beginner" },
    { q: "Is the URL fragment sent to the server?", a: "No. The fragment (after `#`) is processed by the client only; HTTP clients strip it before sending the request target.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "day:e101", label: "Daily lesson (engineer day 101): parts of a URL", href: "/daily/engineer/day/101" },
    { entryId: "day:e103", label: "Daily lesson (engineer day 103): API requests with Python (query parameters)", href: "/daily/engineer/day/103" },
    { entryId: "note:python-api-integration", label: "Theory note: API integration in Python", href: "/notes/python-api-integration" },
  ],
  practice: [
    { kind: "python-exercise", ref: "pagination-params", href: "/practice/python/pagination-params", label: "Pagination Parameters (defaults, validation, clamping)" },
    { kind: "daily", ref: "e103", href: "/daily/engineer/day/103", label: "Day 103: API requests with Python" },
    { kind: "visual-tool", ref: "api", href: "/visual/api", label: "API Request and Response Studio: build a URL with parameters" },
  ],
  revision: [
    "`scheme://host/path?query#fragment`; the fragment is never sent.",
    "Path = which resource (404 if missing). Query = which subset/how (200, maybe empty).",
    "Encode with `urlencode` / `quote(safe=\"\")`; never concatenate raw values.",
    "Repeated keys are legal: parse with `parse_qs` (lists).",
    "No secrets in URLs.",
  ],
  keyTerms: [
    { term: "Route template", md: "A path pattern with placeholders, e.g. `/customers/{customer_id}/orders`, that a server matches requests against." },
    { term: "Percent-encoding", md: "Writing a byte as `%` plus two hex digits so reserved or non-ASCII characters can appear in a URL." },
  ],
  references: [
    "RFC 3986 (Uniform Resource Identifier: Generic Syntax)",
    "RFC 9110 (HTTP Semantics), §4 Identifiers in HTTP",
    "WHATWG URL Standard: application/x-www-form-urlencoded",
    "Python 3 documentation: urllib.parse",
  ],
});
