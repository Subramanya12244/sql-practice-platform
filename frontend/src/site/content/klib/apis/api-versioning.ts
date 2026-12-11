import { defineConceptNote } from "../../../lib/klib/types";

/** C2 (klib stage 2). Gap note: API versioning, compatibility and deprecation. */
export default defineConceptNote({
  version: 1,
  id: "api-versioning",
  subject: "apis",
  category: "API design",
  title: "API versioning and backward compatibility",
  difficulty: "Intermediate",
  summary: "Additive changes keep an API compatible; breaking changes need a new version (in the path, a header or the media type), a deprecation period announced with Deprecation and Sunset headers, and clients that read tolerantly.",
  keywords: ["api versioning", "breaking change", "backward compatibility", "v1", "v2", "media type versioning", "deprecation header", "sunset header", "tolerant reader", "semantic versioning", "contract"],
  tags: ["versioning", "compatibility", "deprecation", "api-design"],
  estMinutes: 15,
  topics: ["api-versioning"],
  prerequisites: ["klib:api-rest-architecture", "klib:api-headers"],
  related: ["klib:api-openapi", "klib:api-url-path-query-params", "klib:api-status-codes", "klib:api-request-bodies", "note:etl-data-validation"],
  status: "published",
  covers: { tags: ["versioning", "schema drift", "contracts"], notes: ["etl-data-validation", "python-api-integration"] },

  learn: [
    "Which changes are backward compatible (additive) and which break existing clients.",
    "The three common places to put a version: URI path, a request header or the media type, and query parameters, with their trade-offs.",
    "How servers announce retirement with the `Deprecation` (RFC 9745) and `Sunset` (RFC 8594) headers.",
    "How a tolerant reader on the client side survives additive changes without a new version.",
  ],
  definition:
    "**API versioning** is how a provider changes an API's contract without breaking the clients that depend on it. Compatible (additive) changes ship within the current version; an incompatible (**breaking**) change ships as a new version that runs alongside the old one until the old one is **deprecated** and finally **sunset** (switched off). The version can be named in the URI path (`/v2/orders`), in a header or media type parameter, or in a query parameter.",
  why:
    "Clients are deployed independently of the API and often cannot upgrade on the provider's schedule: a nightly pipeline, a mobile app in users' pockets, a partner's integration. Renaming a field or changing its type silently breaks them. Explicit versions, announced deprecations and compatible-by-default changes let both sides evolve without coordinated big-bang releases, and let a data engineer detect in advance that a source is about to change.",
  analogy:
    "A railway timetable: adding a new train does not disturb anyone, but moving the 8:05 to 8:20 breaks commuters' plans. So the operator publishes the new timetable months ahead, prints \"this timetable expires on 1 April\" on the old one, and runs both until the switch date. Seasoned commuters only read the lines for their own train and ignore the rest.",
  howItWorks: [
    {
      heading: "Breaking or not?",
      blocks: [
        { type: "table", columns: ["Change", "Compatible?", "Why"], rows: [
          ["Add an optional response field", "Yes (for tolerant readers)", "Old clients ignore it."],
          ["Add an optional request parameter", "Yes", "Old requests still valid."],
          ["Add a new endpoint", "Yes", "Nothing existing changes."],
          ["Remove or rename a field", "No", "Clients that read it fail or get null."],
          ["Change a type or format (`\"120.00\"` to `120`)", "No", "Parsing and arithmetic break."],
          ["Make an optional request field required", "No", "Old requests now fail validation."],
          ["Change meaning or units (cents vs euros)", "No, and silent", "Values parse but are wrong."],
          ["Add a new enum value", "Risky", "Clients with exhaustive checks may reject it."],
        ], caption: "\"Compatible\" assumes clients follow the tolerant-reader rule below." },
      ],
    },
    {
      heading: "Where the version goes",
      blocks: [
        { type: "bullets", items: [
          "**URI path** `/v2/orders/42`: visible, easy to route, cache and test in a browser. The version becomes part of the resource identifier, so the same order has two URIs.",
          "**Header or media type** `Accept: application/vnd.example.order+json; version=2`: URIs stay stable and versions can differ per representation, but it is less visible and caches must vary on the header (`Vary: Accept`).",
          "**Query parameter** `/orders/42?api-version=2`: easy to add, but mixes versioning with filtering and is easy to forget.",
        ] },
        { type: "callout", tone: "tip", title: "Pick one and document it", md: "None of these is standardised as *the* way. Consistency matters more than the choice: one scheme across the API, written in its OpenAPI description, with a stated deprecation policy." },
      ],
    },
    {
      heading: "Deprecation and sunset",
      blocks: [
        { type: "steps", items: [
          { title: "Release v2 alongside v1", md: "Both versions serve traffic; document what changed and how to migrate." },
          { title: "Announce deprecation", md: "v1 responses carry `Deprecation: @1767225600` (RFC 9745, a Unix timestamp: from 2026-01-01T00:00:00Z the resource is deprecated) and a `Link` to the successor or migration guide." },
          { title: "Announce the sunset", md: "`Sunset: Thu, 01 Apr 2027 00:00:00 GMT` (RFC 8594) says when v1 is expected to stop responding.", tone: "warning" },
          { title: "Retire", md: "After the sunset date the old version may answer 410 Gone or 404. Monitor who still calls it before switching off.", tone: "result" },
        ] },
        { type: "callout", tone: "definition", title: "Tolerant reader", md: "Clients read only the fields they need, ignore unknown fields and treat unknown enum values gracefully. Then additive changes never require a new version. Validate what you use, not the exact shape of everything." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "timeline",
        title: "Lifecycle of an API version",
        desc: "v1 is released, later v2 is released alongside it, v1 is marked deprecated with the Deprecation header, a Sunset date is announced, and after the sunset v1 returns 410 Gone while v2 continues.",
        provenance: "conceptual",
        direction: "right",
        nodes: [
          { id: "v1", label: "v1 released", sub: "/v1/orders", tone: "definition" },
          { id: "v2", label: "v2 released", sub: "breaking change ships as v2", tone: "result" },
          { id: "dep", label: "v1 deprecated", sub: "Deprecation + Link headers", tone: "warning" },
          { id: "sun", label: "Sunset announced", sub: "Sunset: <HTTP-date>", tone: "warning" },
          { id: "off", label: "v1 retired", sub: "410 Gone; v2 only" },
        ],
        edges: [
          { from: "v1", to: "v2" },
          { from: "v2", to: "dep" },
          { from: "dep", to: "sun" },
          { from: "sun", to: "off" },
        ],
        steps: [
          { label: "v1 in service", show: ["v1"] },
          { label: "v2 runs alongside v1", show: ["v2"] },
          { label: "v1 responses announce deprecation and the sunset date", show: ["dep", "sun"] },
          { label: "v1 switched off after the sunset", show: ["off"] },
        ],
      },
    },
    {
      type: "comparison",
      title: "Where to put the version",
      columns: [{ title: "URI path /v2/..." }, { title: "Header / media type" }, { title: "Query ?api-version=2" }],
      rows: [
        { label: "Visibility and testing", cells: ["High: in every URL and log line", "Low: hidden in headers", "Medium"] },
        { label: "Stable resource URI", cells: ["No: one URI per version", "Yes", "Mostly (query differs)"] },
        { label: "HTTP caching", cells: ["Simple: different URIs", "Needs `Vary` on the header", "Simple: different URIs"] },
        { label: "Routing in gateways", cells: ["Simple prefix match", "Header-based rules", "Parameter rules"] },
      ],
      note: "Trade-offs, not a ranking; many public APIs use the path for major versions.",
    },
  ],
  syntax: {
    lang: "http",
    template: "HTTP/1.1 200 OK\nDeprecation: {deprecation}\nSunset: {sunset}\nLink: <{successor}>; rel=\"successor-version\"",
    parts: [
      { key: "deprecation", label: "Deprecation", md: "RFC 9745: `@` plus a Unix timestamp; the resource is (or will be) deprecated from that moment.", tone: "warning" },
      { key: "sunset", label: "Sunset", md: "RFC 8594: an HTTP-date after which the resource is expected to become unresponsive.", tone: "warning" },
      { key: "successor", label: "successor link", md: "Where to migrate. RFC 9745 also defines `rel=\"deprecation\"` for a link to human-readable deprecation documentation.", optional: true, tone: "result" },
    ],
  },
  examples: [
    {
      title: "A real server with /v1 and /v2 that announces v1's deprecation",
      lang: "python",
      code: String.raw`import json, threading, urllib.error, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer

ORDER = {"id": 42, "customer": "Asha", "total_cents": 12000, "currency": "EUR"}

def v1(o):
    return {"id": o["id"], "customer_name": o["customer"], "total": "%.2f" % (o["total_cents"] / 100)}

def v2(o):
    return {"id": o["id"], "customer": {"name": o["customer"]},
            "total": {"amount": "%.2f" % (o["total_cents"] / 100), "currency": o["currency"]}}

class Api(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_GET(self):
        version = self.path.lstrip("/").partition("/")[0]
        shape = {"v1": v1, "v2": v2}.get(version)
        if shape is None:
            self.send_error(404)
            return
        body = json.dumps(shape(ORDER)).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        if version == "v1":
            self.send_header("Deprecation", "@1767225600")
            self.send_header("Sunset", "Thu, 01 Apr 2027 00:00:00 GMT")
            self.send_header("Link", '</v2/orders/42>; rel="successor-version"')
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

server = HTTPServer(("127.0.0.1", 0), Api)
threading.Thread(target=server.serve_forever, daemon=True).start()
base = "http://127.0.0.1:%d" % server.server_port

for path in ["/v1/orders/42", "/v2/orders/42", "/v3/orders/42"]:
    try:
        with urllib.request.urlopen(base + path, timeout=5) as r:
            print(r.status, path, json.loads(r.read()))
            for name in ("Deprecation", "Sunset", "Link"):
                if r.headers[name]:
                    print("    " + name + ":", r.headers[name])
    except urllib.error.HTTPError as err:
        print(err.code, path, "unknown version")
server.shutdown()`,
      run: "cpython",
      output: { kind: "text", text: "200 /v1/orders/42 {'id': 42, 'customer_name': 'Asha', 'total': '120.00'}\n    Deprecation: @1767225600\n    Sunset: Thu, 01 Apr 2027 00:00:00 GMT\n    Link: </v2/orders/42>; rel=\"successor-version\"\n200 /v2/orders/42 {'id': 42, 'customer': {'name': 'Asha'}, 'total': {'amount': '120.00', 'currency': 'EUR'}}\n404 /v3/orders/42 unknown version" },
      walkthrough: [
        { lines: [4, 4], md: "One stored order. Both versions are *views* of the same data: the storage does not fork per version." },
        { lines: [6, 11], md: "v1 returns a flat shape with `total` as a string; v2 nests the customer and adds a currency. Renaming `customer_name` and changing `total` to an object are breaking changes, so they ship as v2." },
        { lines: [16, 21], md: "The first path segment selects the version; an unknown version gets 404." },
        { lines: [25, 28], md: "Only v1 responses carry `Deprecation` (RFC 9745 timestamp form), `Sunset` (RFC 8594 HTTP-date) and a `Link` to the successor." },
        { lines: [37, 45], md: "Three real requests: v1 works but announces its retirement, v2 has the new shape, v3 does not exist." },
      ],
    },
    {
      title: "Strict reader vs tolerant reader when the API adds a field",
      lang: "python",
      code: String.raw`import json

old = '{"id": 42, "customer_name": "Asha", "total": "120.00"}'
new = '{"id": 42, "customer_name": "Asha", "total": "120.00", "channel": "web"}'
EXPECTED = {"id", "customer_name", "total"}

def strict_reader(text):
    doc = json.loads(text)
    if set(doc) != EXPECTED:
        raise ValueError("unexpected fields: " + ", ".join(sorted(set(doc) - EXPECTED)))
    return doc["id"], doc["total"]

def tolerant_reader(text):
    doc = json.loads(text)
    return doc["id"], doc["total"]

for label, text in [("before", old), ("after adding channel", new)]:
    for reader in (strict_reader, tolerant_reader):
        try:
            print(f"{label:21} {reader.__name__:15} ->", reader(text))
        except ValueError as exc:
            print(f"{label:21} {reader.__name__:15} -> ERROR", exc)`,
      run: "cpython",
      output: { kind: "text", text: "before                strict_reader   -> (42, '120.00')\nbefore                tolerant_reader -> (42, '120.00')\nafter adding channel  strict_reader   -> ERROR unexpected fields: channel\nafter adding channel  tolerant_reader -> (42, '120.00')" },
      walkthrough: [
        { lines: [3, 5], md: "The same response before and after the provider adds an optional `channel` field, a compatible change." },
        { lines: [7, 11], md: "The strict reader demands exactly the known fields, so the additive change breaks it." },
        { lines: [13, 15], md: "The tolerant reader takes only the two fields it uses and ignores the rest. It would still fail loudly (KeyError) if `total` were removed, which is the breaking change you want to notice." },
        { lines: [17, 22], md: "Run both readers on both payloads." },
      ],
    },
    {
      title: "Media-type versioning on the wire",
      lang: "http",
      code: `GET /orders/42 HTTP/1.1
Host: api.example.test
Accept: application/vnd.example.order+json; version=2

HTTP/1.1 200 OK
Content-Type: application/vnd.example.order+json; version=2
Vary: Accept`,
      run: "none",
      outputNote: "Illustrative message pair, not executed. `vnd.example` is a placeholder vendor tree (RFC 6838); real APIs document their own media types and parameters.",
      walkthrough: [
        { lines: [1, 3], md: "The URI stays `/orders/42`; the client asks for version 2 of the representation in `Accept`." },
        { lines: [5, 7], md: "The server confirms the version in `Content-Type` and sends `Vary: Accept` so caches keep v1 and v2 responses apart." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Shipping a breaking change in the same version",
      wrong: { md: "Renaming `customer_name` to `customer` in `/v1/orders` because \"the new name is clearer\"." },
      right: { md: "Add `customer` alongside `customer_name` (compatible), or ship the rename in `/v2` and deprecate v1 with a sunset date." },
      why: "Every client that reads `customer_name` breaks on deploy, with no warning and no way to opt out.",
    },
    {
      title: "Strict parsing of every response field",
      wrong: { lang: "python", code: "assert set(doc) == {\"id\", \"customer_name\", \"total\"}" },
      right: { lang: "python", code: "order_id, total = doc[\"id\"], doc[\"total\"]  # read what you need, ignore the rest" },
      why: "Providers add fields without a new version; a strict client turns a compatible change into an outage.",
    },
    {
      title: "Changing units or meaning silently",
      wrong: { md: "`total` switches from euros (`\"120.00\"`) to cents (`12000`) under the same name." },
      right: { md: "Introduce a new field (`total_cents`) or a new version, and document the change." },
      why: "Values still parse, so nothing fails, but every downstream sum is wrong by a factor of 100.",
    },
  ],
  whenToUse: [
    "A public or partner API whose clients you cannot upgrade in lock-step.",
    "A breaking change that cannot be expressed additively (type change, removal, changed meaning).",
    "Data pipelines that consume third-party APIs: watch for `Deprecation` and `Sunset` headers and alert on them.",
  ],
  whenNotToUse: [
    "Do not create a new version for additive changes: add optional fields and endpoints instead.",
    "For an internal API with one client deployed together with the server, coordinated changes may be simpler than running several versions.",
  ],
  interview: [
    { q: "What is a breaking change in an API?", a: "Any change that makes a previously valid client fail or misbehave: removing or renaming a field, changing a type, format or unit, making an optional input required, or changing semantics. Adding optional fields, parameters or endpoints is normally compatible for tolerant clients.", level: "Beginner" },
    { q: "Path versioning vs header versioning?", a: "Path versioning (`/v2/...`) is visible, easy to route, cache and debug, but gives one resource several URIs. Header or media-type versioning keeps URIs stable and is more aligned with content negotiation, but is less discoverable and requires `Vary` for caching. Either works if used consistently and documented.", level: "Intermediate" },
    { q: "How does a server announce that an endpoint will be removed?", a: "With the `Deprecation` response header (RFC 9745, a timestamp such as `@1767225600`) and the `Sunset` header (RFC 8594, an HTTP-date for when it stops responding), plus links to the successor or documentation, changelog entries and direct notice to known consumers.", level: "Intermediate" },
    { q: "What is the tolerant reader pattern?", a: "A client reads only what it needs, ignores unknown fields and handles unknown enum values gracefully. It lets the provider make additive changes without breaking anyone, while still failing loudly when a field the client uses disappears.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "day:e134", label: "Daily lesson (engineer day 134): Schema checks and data contracts", href: "/daily/engineer/day/134" },
    { entryId: "day:e104", label: "Daily lesson (engineer day 104): Parsing JSON responses (schema drift, safe access)", href: "/daily/engineer/day/104" },
    { entryId: "note:etl-data-validation", label: "Theory note: Data validation in ETL", href: "/notes/etl-data-validation" },
  ],
  practice: [
    { kind: "python-exercise", ref: "nested-get", href: "/practice/python/nested-get", label: "Safe Nested Lookup (read fields tolerantly)" },
    { kind: "python-exercise", ref: "validate-schema-dict", href: "/practice/python/validate-schema-dict", label: "Validate Records Against A Schema Spec" },
    { kind: "daily", ref: "e134", href: "/daily/engineer/day/134", label: "Day 134: Schema checks and data contracts" },
  ],
  revision: [
    "Additive = compatible (new optional fields, params, endpoints). Remove/rename/retype/re-mean = breaking.",
    "Breaking change, new version: path `/v2`, header/media type, or query parameter. Pick one, document it.",
    "Retire with `Deprecation` (RFC 9745) and `Sunset` (RFC 8594) headers, plus a successor link.",
    "Clients: tolerant reader. Read what you use, ignore unknown fields.",
  ],
  keyTerms: [
    { term: "Backward compatible", md: "A change after which every existing valid client still works unchanged." },
    { term: "Sunset", md: "The point after which a deprecated resource is expected to stop responding (RFC 8594 header)." },
    { term: "Tolerant reader", md: "A client that ignores what it does not understand and uses only what it needs." },
  ],
  references: [
    "RFC 9745 (The Deprecation HTTP Response Header Field)",
    "RFC 8594 (The Sunset HTTP Header Field)",
    "RFC 5829 (Link Relation Types for Simple Version Navigation): successor-version",
    "RFC 9110 (HTTP Semantics): content negotiation, Vary, 410 Gone",
    "RFC 6838 (Media Type Specifications and Registration Procedures)",
    "RFC 8288 (Web Linking)",
  ],
});
