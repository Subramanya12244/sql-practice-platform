import { defineConceptNote } from "../../../lib/klib/types";

/** C2 (klib stage 2). Visual entry note: the long-form theory is Daily e101/e102 (linked in deeperReading, not copied). */
export default defineConceptNote({
  version: 1,
  id: "api-rest-architecture",
  subject: "apis",
  category: "REST and API design",
  title: "REST architecture: resources, uniform interface and statelessness",
  difficulty: "Beginner",
  summary: "REST is an architectural style: the server exposes resources identified by URIs, clients manipulate them through representations with a small uniform set of methods, and every request is self-contained.",
  keywords: ["rest", "restful", "resource", "collection", "uniform interface", "stateless", "hateoas", "hypermedia", "crud", "fielding", "representation"],
  tags: ["rest", "api-design", "http-methods", "resources"],
  estMinutes: 14,
  topics: ["api-rest-architecture", "api-http-methods"],
  prerequisites: ["klib:api-client-server", "klib:api-http-fundamentals"],
  related: ["klib:api-status-codes", "klib:api-url-path-query-params", "klib:api-idempotency", "klib:api-versioning", "klib:api-openapi", "klib:api-pagination"],
  status: "published",
  covers: { tags: ["rest", "resources", "endpoints"], notes: ["python-api-integration"] },

  learn: [
    "The six REST constraints from Fielding's dissertation and what each one buys.",
    "How resources, collections and URIs are modelled, and how methods map to create/read/update/delete.",
    "Which status codes and headers a resource API returns for each operation (201 + Location, 204, 404, 405 + Allow).",
    "Why many APIs called \"REST\" are really HTTP + JSON APIs, and why that is usually fine.",
  ],
  definition:
    "**REST** (Representational State Transfer) is an architectural style defined by Roy Fielding (2000) as a set of constraints: client-server, stateless, cacheable, uniform interface, layered system and optional code-on-demand. A **resource** is anything worth naming (an order, a customer, a list of orders); it is identified by a URI and exchanged as **representations** (for example JSON), and clients act on it through the standard HTTP methods rather than custom operations.",
  why:
    "A uniform interface means a client that knows HTTP already knows how to read (`GET`), create (`POST`), replace (`PUT`) and remove (`DELETE`) any resource of the API, and so do caches, proxies and monitoring tools. Statelessness lets the server scale horizontally: any instance can answer any request. For a data engineer this predictability is what makes extraction code reusable from one API to the next: the same pagination loop, the same retry rules for idempotent methods, the same status-code handling.",
  analogy:
    "A REST API is a library catalogue. Every book and every shelf has a call number (the URI). You do not ask the librarian for custom favours; you use the same few slips for every item: *show me*, *add this*, *replace this*, *withdraw this*. Each slip carries your card and the call number, so any librarian on duty can serve you.",
  howItWorks: [
    {
      heading: "The constraints, in one line each",
      blocks: [
        { type: "bullets", style: "number", items: [
          "**Client-server**: UI and data storage are separated, so each side can evolve independently.",
          "**Stateless**: each request carries everything needed to understand it; the server keeps no session context between requests.",
          "**Cacheable**: responses say whether and how long they may be reused (`Cache-Control`, `ETag`), removing repeated work.",
          "**Uniform interface**: resource identification by URI, manipulation through representations, self-descriptive messages, and hypermedia (links) that tell the client what it can do next.",
          "**Layered system**: a client cannot tell whether it talks to the origin or to a proxy, gateway or CDN in between.",
          "**Code-on-demand** (optional): the server may send code for the client to run, such as JavaScript.",
        ] },
      ],
    },
    {
      heading: "Resources, collections and the method mapping",
      blocks: [
        { type: "prose", md: "Name resources with nouns and let the method carry the verb. A **collection** (`/orders`) contains **items** (`/orders/42`); a sub-collection (`/customers/7/orders`) expresses ownership. The URI identifies *what*, the method says *what to do*." },
        { type: "table", columns: ["Operation", "Request", "Typical success response"], rows: [
          ["List", "GET /orders", "200 with an array (often paginated)"],
          ["Read one", "GET /orders/42", "200 with the item, 404 if absent"],
          ["Create (server picks id)", "POST /orders", "201 Created + Location: /orders/43"],
          ["Replace or create at a known id", "PUT /orders/42", "200 or 204 (replaced), 201 (created)"],
          ["Partial update", "PATCH /orders/42", "200 with the item, or 204"],
          ["Delete", "DELETE /orders/42", "204 No Content (404 if it never existed)"],
        ], caption: "Status codes per RFC 9110. A method the resource does not support returns 405 with an `Allow` header listing the ones it does." },
      ],
    },
    {
      heading: "\"REST\" in practice",
      blocks: [
        { type: "callout", tone: "tip", title: "Most APIs are \"REST-ish\"", md: "Fielding treats hypermedia (links in responses that drive the client) as required. Most public APIs labelled REST skip it: clients build URLs from documentation instead. Calling these *HTTP + JSON* or *resource-oriented* APIs is more precise. They still benefit from the other constraints." },
        { type: "callout", tone: "warning", title: "Stateless does not mean no data", md: "The server stores resources (orders in a database). Statelessness is about **conversation** state: the server must not need to remember the previous request to understand the next one. A token or cursor in the request satisfies it; a server-side \"current page\" per client does not." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "conceptmap",
        title: "REST: one resource, one URI, uniform methods",
        desc: "The orders collection and an order item are resources identified by URIs; GET, POST, PUT, PATCH and DELETE act on them and return representations in JSON; layered intermediaries such as caches sit between client and server.",
        provenance: "conceptual",
        nodes: [
          { id: "client", label: "Client", shape: "actor" },
          { id: "cache", label: "Cache / gateway", sub: "layered system", shape: "service", tone: "advanced" },
          { id: "coll", label: "/orders", sub: "collection resource", tone: "definition" },
          { id: "item", label: "/orders/42", sub: "item resource", tone: "definition" },
          { id: "rep", label: "JSON representation", sub: "{\"id\": 42, ...}", shape: "doc", tone: "result" },
          { id: "db", label: "Order store", shape: "db" },
        ],
        edges: [
          { from: "client", to: "cache", label: "stateless request", kind: "message" },
          { from: "cache", to: "coll", label: "GET list, POST create" },
          { from: "cache", to: "item", label: "GET, PUT, PATCH, DELETE" },
          { from: "coll", to: "item", label: "contains", kind: "relates", style: "dashed" },
          { from: "item", to: "rep", label: "transferred as" },
          { from: "item", to: "db", label: "state lives here", kind: "relates", style: "dotted" },
        ],
        steps: [
          { label: "Client sends a self-contained request", show: ["client", "cache"] },
          { label: "URIs identify the collection and its items", show: ["coll", "item"] },
          { label: "Representations move, not the resource itself", show: ["rep"] },
          { label: "Resource state is stored by the server", show: ["db"] },
        ],
      },
    },
    {
      type: "comparison",
      title: "RPC-style vs resource-oriented endpoints",
      columns: [{ title: "RPC-style (verbs in URLs)", tone: "warning" }, { title: "Resource-oriented", tone: "result" }],
      rows: [
        { label: "Read", cells: ["`POST /getOrder` with `{\"id\": 42}`", "`GET /orders/42`"], verdict: "good" },
        { label: "Create", cells: ["`POST /createOrder`", "`POST /orders` → 201 + Location"], verdict: "good" },
        { label: "Cancel", cells: ["`GET /cancelOrder?id=42`", "`PATCH /orders/42` `{\"status\": \"cancelled\"}` or `POST /orders/42/cancellation`"], verdict: "good" },
        { label: "Caching and retries", cells: ["Opaque to caches and clients", "GET cacheable; PUT/DELETE safe to retry"], verdict: "good" },
      ],
      note: "RPC styles (gRPC, JSON-RPC) are legitimate designs; the problem is mixing verbs into URLs while claiming HTTP semantics.",
    },
  ],
  interactive: [{ widget: "api-request-lifecycle", caption: "Follow one resource request through the client, network and server, and see the representation come back." }],
  examples: [
    {
      title: "A tiny resource API: CRUD on /orders with real status codes",
      lang: "python",
      code: String.raw`import json, threading, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, HTTPServer

ORDERS = {1: {"id": 1, "item": "keyboard", "qty": 1}}

class OrdersAPI(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def reply(self, status, data=None, headers=()):
        body = json.dumps(data).encode() if data is not None else b""
        self.send_response(status)
        for name, value in headers:
            self.send_header(name, value)
        if body:
            self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def route(self):
        parts = self.path.strip("/").split("/")
        if parts == ["orders"]:
            return "collection", None
        if len(parts) == 2 and parts[0] == "orders" and parts[1].isdigit():
            return "item", int(parts[1])
        return None, None
    def read_json(self):
        return json.loads(self.rfile.read(int(self.headers["Content-Length"])))
    def do_GET(self):
        kind, oid = self.route()
        if kind == "collection":
            return self.reply(200, list(ORDERS.values()))
        if kind == "item" and oid in ORDERS:
            return self.reply(200, ORDERS[oid])
        self.reply(404, {"error": "not found"})
    def do_POST(self):
        kind, _ = self.route()
        if kind != "collection":
            return self.reply(405, {"error": "use PUT on an item"}, [("Allow", "GET, PUT, DELETE")])
        new_id = max(ORDERS) + 1
        ORDERS[new_id] = {"id": new_id, **self.read_json()}
        self.reply(201, ORDERS[new_id], [("Location", f"/orders/{new_id}")])
    def do_PUT(self):
        kind, oid = self.route()
        if kind != "item":
            return self.reply(405, {"error": "use POST on the collection"}, [("Allow", "GET, POST")])
        created = oid not in ORDERS
        ORDERS[oid] = {"id": oid, **self.read_json()}
        self.reply(201 if created else 200, ORDERS[oid])
    def do_DELETE(self):
        kind, oid = self.route()
        if kind == "item" and ORDERS.pop(oid, None):
            return self.reply(204)
        self.reply(404, {"error": "not found"})

server = HTTPServer(("127.0.0.1", 0), OrdersAPI)
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}"

def call(method, path, data=None):
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(base + path, data=body, method=method,
                                 headers={"Content-Type": "application/json"} if body else {})
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            status, headers, raw = r.status, r.headers, r.read()
    except urllib.error.HTTPError as e:
        status, headers, raw = e.code, e.headers, e.read()
    extra = {k: headers[k] for k in ("Location", "Allow") if headers[k]}
    parts = [f"{method:6} {path:9} -> {status}", extra, json.loads(raw) if raw else None]
    print(*[p for p in parts if p])

call("GET", "/orders")
call("POST", "/orders", {"item": "mouse", "qty": 2})
call("PUT", "/orders/2", {"item": "mouse", "qty": 3})
call("GET", "/orders/2")
call("DELETE", "/orders/2")
call("GET", "/orders/2")
call("POST", "/orders/1", {"qty": 5})
server.shutdown()`,
      run: "cpython",
      output: { kind: "text", text: "GET    /orders   -> 200 [{'id': 1, 'item': 'keyboard', 'qty': 1}]\nPOST   /orders   -> 201 {'Location': '/orders/2'} {'id': 2, 'item': 'mouse', 'qty': 2}\nPUT    /orders/2 -> 200 {'id': 2, 'item': 'mouse', 'qty': 3}\nGET    /orders/2 -> 200 {'id': 2, 'item': 'mouse', 'qty': 3}\nDELETE /orders/2 -> 204\nGET    /orders/2 -> 404 {'error': 'not found'}\nPOST   /orders/1 -> 405 {'Allow': 'GET, PUT, DELETE'} {'error': 'use PUT on an item'}" },
      walkthrough: [
        { lines: [4, 4], md: "The server's resource state: one order in a dictionary. It belongs to the resource, not to any client conversation." },
        { lines: [9, 18], md: "`reply` writes a status, optional extra headers and a JSON body. A 204 response has no body at all." },
        { lines: [19, 25], md: "Routing by URI shape: `/orders` is the collection, `/orders/<number>` an item. The method, not the path, says what to do." },
        { lines: [28, 34], md: "GET reads: the collection returns a list, an item returns itself, an unknown id returns 404." },
        { lines: [35, 41], md: "POST to the collection creates an item: the **server** picks the id and returns 201 with a `Location` header pointing at the new resource. POST to an item is refused with 405 and an `Allow` header, as RFC 9110 requires." },
        { lines: [42, 48], md: "PUT to an item replaces it with the sent representation (200), or creates it at that id (201). Sending the same PUT twice leaves the same state: PUT is idempotent." },
        { lines: [49, 53], md: "DELETE removes the item and answers 204; deleting again finds nothing and answers 404." },
        { lines: [59, 70], md: "The client helper sends each request with urllib; `HTTPError` carries the 4xx responses, which are still normal HTTP answers. Only `Location`, `Allow` and the body are printed." },
        { lines: [72, 78], md: "The calls walk the life cycle of order 2: create, replace, read, delete, read again (404), then a method the item does not allow (405)." },
      ],
    },
    {
      title: "The same life cycle as raw HTTP",
      lang: "http",
      code: `POST /orders HTTP/1.1
Host: api.example.test
Content-Type: application/json

{"item": "mouse", "qty": 2}

HTTP/1.1 201 Created
Location: /orders/2
Content-Type: application/json

{"id": 2, "item": "mouse", "qty": 2}`,
      run: "none",
      outputNote: "Illustrative message pair (request, then response) matching the executed example above; `api.example.test` is a reserved example name.",
      walkthrough: [
        { lines: [1, 5], md: "The request names the collection and carries the new item's representation." },
        { lines: [7, 11], md: "201 Created, with `Location` telling the client the URI of the resource the server just made." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Verbs in the URL",
      wrong: { lang: "http", code: "POST /orders/42/delete HTTP/1.1" },
      right: { lang: "http", code: "DELETE /orders/42 HTTP/1.1" },
      why: "The method already is the verb. A custom verb hides the operation from caches, clients and retry logic that understand DELETE as idempotent.",
    },
    {
      title: "Returning 200 with an error inside",
      wrong: { lang: "http", code: "HTTP/1.1 200 OK\n\n{\"success\": false, \"error\": \"order not found\"}" },
      right: { lang: "http", code: "HTTP/1.1 404 Not Found\n\n{\"error\": \"order not found\"}" },
      why: "Self-descriptive messages: the status code is the machine-readable outcome. Clients, monitoring and retry logic read it before the body.",
    },
    {
      title: "Keeping conversation state on the server",
      wrong: { md: "`GET /orders/next-page` where the server remembers each client's position." },
      right: { md: "`GET /orders?cursor=eyJpZCI6NDJ9` where the request carries the position." },
      why: "Server-side per-client state breaks statelessness: the next request may hit another instance, and the position is lost on restart.",
    },
  ],
  whenToUse: [
    "Exposing data that maps naturally to nouns (orders, customers, invoices) to many different clients.",
    "Public or cross-team APIs where caches, gateways and generic HTTP tooling should understand the traffic.",
    "Extraction targets for pipelines: resource APIs make pagination, retries and incremental loads predictable.",
  ],
  whenNotToUse: [
    "Chatty internal service-to-service calls with strict schemas and streaming needs, where an RPC framework may fit better.",
    "Clients that need to shape deeply nested reads in one round trip; a query language API (for example GraphQL) is an alternative.",
    "Pure commands with no resource behind them; model them honestly (for example `POST /reports/export` returning a job resource) rather than forcing CRUD.",
  ],
  interview: [
    { q: "What makes an API RESTful?", a: "Following Fielding's constraints: client-server, stateless requests, cacheable responses, a uniform interface (URIs identify resources, representations are exchanged, messages are self-descriptive, hypermedia drives state), a layered system, and optionally code-on-demand. In everyday use it usually means resource-oriented URIs with standard HTTP methods and status codes.", level: "Beginner" },
    { q: "PUT vs PATCH vs POST?", a: "POST asks the target (often a collection) to process the content, typically creating a new resource whose id the server chooses; it is not idempotent. PUT replaces the resource at a known URI with the sent representation and is idempotent. PATCH applies a partial change and is not idempotent in general.", level: "Beginner" },
    { q: "What is HATEOAS, and do most APIs use it?", a: "Hypermedia as the engine of application state: responses contain links describing the next possible actions, so clients follow links instead of building URLs. It is part of Fielding's uniform interface, but most public HTTP APIs document URL patterns instead and include few or no links.", level: "Intermediate" },
    { q: "Why does statelessness help scaling?", a: "Because no request depends on memory from a previous one, any server instance can handle any request, instances can be added or replaced freely, and load balancers need no session affinity.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "day:e101", label: "Daily lesson (engineer day 101): Understand REST APIs", href: "/daily/engineer/day/101" },
    { entryId: "day:e102", label: "Daily lesson (engineer day 102): HTTP methods and status codes", href: "/daily/engineer/day/102" },
    { entryId: "note:python-api-integration", label: "Theory note: API integration in Python", href: "/notes/python-api-integration" },
    { entryId: "tool:api", label: "Interactive: API Request and Response Studio", href: "/visual/api" },
  ],
  practice: [
    { kind: "daily", ref: "e101", href: "/daily/engineer/day/101", label: "Day 101: Understand REST APIs (guided and independent tasks)" },
    { kind: "daily", ref: "e102", href: "/daily/engineer/day/102", label: "Day 102: HTTP methods and status codes" },
    { kind: "project", ref: "rest-api-to-postgres", href: "/projects-lab/rest-api-to-postgres", label: "Project: REST API to PostgreSQL" },
    { kind: "visual-tool", ref: "api", href: "/visual/api", label: "API Request and Response Studio" },
  ],
  revision: [
    "REST = constraints: client-server, stateless, cacheable, uniform interface, layered, optional code-on-demand.",
    "Nouns in URIs, verbs in methods: `/orders` collection, `/orders/42` item.",
    "POST collection → 201 + Location; PUT item → replace (idempotent); DELETE → 204; unsupported method → 405 + Allow.",
    "Stateless = no conversation memory on the server; resource data is still stored.",
    "Most \"REST\" APIs skip hypermedia: HTTP + JSON, resource-oriented.",
  ],
  keyTerms: [
    { term: "Resource", md: "Any named thing the API exposes, identified by a URI." },
    { term: "Representation", md: "A snapshot of a resource in some format (JSON, CSV) sent in a request or response." },
    { term: "HATEOAS", md: "Hypermedia as the engine of application state: responses carry links to the next actions." },
  ],
  references: [
    "Roy T. Fielding, Architectural Styles and the Design of Network-based Software Architectures (2000), chapter 5: REST",
    "RFC 9110 (HTTP Semantics)",
    "RFC 3986 (URI Generic Syntax)",
    "RFC 9111 (HTTP Caching)",
  ],
});
