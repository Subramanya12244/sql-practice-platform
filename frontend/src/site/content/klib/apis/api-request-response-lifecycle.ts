import { defineConceptNote } from "../../../lib/klib/types";

/** C2 (klib stage 2). Gap note: everything that happens between typing a URL and reading the JSON. */
export default defineConceptNote({
  version: 1,
  id: "api-request-response-lifecycle",
  subject: "apis",
  category: "HTTP fundamentals",
  title: "The request and response lifecycle: DNS to JSON",
  difficulty: "Beginner",
  summary: "One API call passes through name resolution, a TCP (or QUIC) connection, a TLS handshake, the HTTP request, the server's routing, auth, handler and database, and finally the response the client parses.",
  keywords: ["request lifecycle", "dns", "tcp handshake", "tls handshake", "keep-alive", "reverse proxy", "middleware", "routing", "serialization", "connection reuse"],
  tags: ["http", "lifecycle", "dns", "tls", "networking"],
  estMinutes: 15,
  topics: ["api-request-and-response-lifecycle"],
  prerequisites: ["klib:api-client-server", "klib:api-http-fundamentals"],
  related: ["klib:api-headers", "klib:api-status-codes", "klib:api-retries-rate-limits", "klib:api-authentication"],
  status: "published",
  covers: { tags: ["timeouts", "sessions"], notes: ["python-api-integration", "cloud-networking"] },

  learn: [
    "The client-side steps: URL parsing, DNS, connection, TLS, sending the request.",
    "The server-side steps: proxy or load balancer, routing, middleware (auth, limits), handler, database, serialization.",
    "Where each kind of failure or delay happens (DNS error, connect timeout, read timeout, 4xx, 5xx).",
    "Why reusing a connection (keep-alive, a session object) skips the expensive first steps.",
  ],
  definition:
    "The **request-response lifecycle** is the ordered set of steps one HTTP call goes through: the client resolves the host name (DNS), opens a transport connection (TCP, or QUIC for HTTP/3), negotiates TLS for `https`, and sends the request; the server side passes it through proxies, routing and middleware to a handler that may query a database, then serializes a response that travels back for the client to parse.",
  why:
    "When a pipeline call fails or is slow, the fix depends on *which step* failed. A DNS error, a connect timeout, a TLS certificate error, a 401 from auth middleware, a 504 from a proxy and a slow SQL query all look like \"the API is broken\" from far away. Mapping the lifecycle lets you read the exception or status code and know where to look, which timeouts to set, and what is safe to retry.",
  analogy:
    "Sending a parcel: look up the address (DNS), drive to the depot (connect), show ID at the gate (TLS), hand over the parcel with its label (request), the depot sorts it to the right desk (routing), a clerk checks your authorization (middleware), someone fetches the goods from the warehouse (database) and a receipt comes back (response).",
  howItWorks: [
    {
      heading: "Client side: before the first byte of HTTP",
      blocks: [
        { type: "steps", items: [
          { title: "Parse the URL", md: "Scheme, host, port (default 443 for https), path and query." },
          { title: "Resolve the name (DNS)", md: "The host name becomes one or more IP addresses; resolvers cache answers for their TTL." },
          { title: "Open a connection", md: "TCP three-way handshake (SYN, SYN-ACK, ACK). HTTP/3 uses QUIC over UDP instead." },
          { title: "TLS handshake (https)", md: "Agree keys, verify the server certificate against the host name. TLS 1.3 needs one round trip for a new connection." },
          { title: "Send the request", md: "Request line or frames, headers, body." },
        ] },
      ],
    },
    {
      heading: "Server side: from the edge to the database and back",
      blocks: [
        { type: "steps", items: [
          { title: "Edge: load balancer or reverse proxy", md: "Often terminates TLS, then forwards to an app instance. If no instance answers in time the proxy returns 502 or 504." },
          { title: "Routing", md: "Method + path select a handler (`GET /orders/{id}`). No match: 404; wrong method: 405." },
          { title: "Middleware", md: "Authentication (401/403), rate limiting (429), body parsing and validation (400/415/422), logging." },
          { title: "Handler and database", md: "Business logic, SQL query or other service calls. Unexpected errors here become 500." },
          { title: "Serialize and respond", md: "Build JSON, set `Content-Type`, `Content-Length`, status code; send." },
        ] },
      ],
    },
    {
      heading: "Back at the client, and the next request",
      blocks: [
        { type: "prose", md: "The client reads the status line and headers, then the body, and parses it (`json.loads`). With **persistent connections** (default in HTTP/1.1, and multiplexing in HTTP/2/3) the next request to the same host reuses the open connection and skips DNS, TCP and TLS. In Python `requests.Session` or `http.client.HTTPConnection` keep the connection open; a fresh `urllib.request.urlopen` call per request does not." },
        { type: "callout", tone: "warning", title: "Two different timeouts", md: "A **connect timeout** covers reaching the server (DNS, TCP, TLS). A **read timeout** covers waiting for response bytes once connected. Without a timeout a client can wait forever on a stuck server." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "sequence",
        title: "GET /orders/42 over HTTPS, end to end",
        desc: "Client asks DNS for the address, opens TCP, completes TLS, sends the request to the load balancer, which forwards to the app; the app's auth middleware passes, the handler queries the database, and the JSON response flows back.",
        provenance: "conceptual",
        lanes: [
          { id: "client", label: "Client" },
          { id: "dns", label: "DNS resolver" },
          { id: "lb", label: "Load balancer" },
          { id: "app", label: "App server" },
          { id: "db", label: "Database" },
        ],
        nodes: [
          { id: "client", label: "Client", lane: "client", shape: "actor" },
          { id: "dns", label: "DNS resolver", lane: "dns", shape: "service" },
          { id: "lb", label: "Load balancer", sub: "TLS ends here", lane: "lb", shape: "service" },
          { id: "app", label: "App server", sub: "router + middleware", lane: "app", shape: "service" },
          { id: "db", label: "Database", lane: "db", shape: "db" },
        ],
        edges: [
          { id: "q", from: "client", to: "dns", label: "A/AAAA? api.example.test", kind: "message" },
          { id: "a", from: "dns", to: "client", label: "IP address", kind: "return" },
          { id: "tcp", from: "client", to: "lb", label: "TCP handshake", kind: "message", style: "dashed" },
          { id: "tls", from: "client", to: "lb", label: "TLS handshake, certificate check", kind: "message", style: "dashed" },
          { id: "req", from: "client", to: "lb", label: "GET /orders/42 + Authorization", kind: "message", tone: "definition" },
          { id: "fwd", from: "lb", to: "app", label: "forward request", kind: "message" },
          { id: "sql", from: "app", to: "db", label: "SELECT ... WHERE id = 42", kind: "message" },
          { id: "row", from: "db", to: "app", label: "1 row", kind: "return" },
          { id: "resp", from: "app", to: "lb", label: "200 OK + JSON", kind: "return", tone: "result" },
          { id: "back", from: "lb", to: "client", label: "200 OK + JSON", kind: "return", tone: "result" },
        ],
        steps: [
          { label: "DNS: name to IP address", show: ["client", "dns", "q", "a"] },
          { label: "Connect: TCP, then TLS", show: ["lb", "tcp", "tls"] },
          { label: "The HTTP request reaches the edge", show: ["req"] },
          { label: "Forwarded to an app instance (routing, auth)", show: ["app", "fwd"] },
          { label: "The handler queries the database", show: ["db", "sql", "row"] },
          { label: "The response travels back", show: ["resp", "back"] },
        ],
      },
    },
    {
      type: "table",
      columns: ["Step", "Typical failure", "What the client sees"],
      rows: [
        ["DNS", "Unknown host, resolver down", "Name-resolution error (`URLError` / `gaierror`)"],
        ["TCP connect", "Host down, port closed, firewall", "Connection refused or connect timeout"],
        ["TLS", "Expired or wrong-host certificate", "Certificate verification error"],
        ["Edge proxy", "No healthy upstream, upstream too slow", "502 Bad Gateway / 504 Gateway Timeout"],
        ["Routing", "Unknown path or method", "404 / 405"],
        ["Middleware", "Bad credentials, limit exceeded, bad body", "401, 403, 429, 400, 415, 422"],
        ["Handler / DB", "Bug, constraint violation, overload", "500 / 409 / 503"],
      ],
      caption: "Where each failure originates. Codes are the usual choice per RFC 9110; individual APIs vary.",
    },
  ],
  interactive: [{ widget: "api-request-lifecycle", caption: "Step through each stage of a request and see what can fail at each one." }],
  examples: [
    {
      title: "Tracing one request through router, middleware, handler and database",
      lang: "python",
      code: String.raw`import json, sqlite3, threading, http.client
from http.server import BaseHTTPRequestHandler, HTTPServer

db = sqlite3.connect(":memory:", check_same_thread=False)
db.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, status TEXT)")
db.execute("INSERT INTO orders VALUES (42, 'shipped')")
trace, peers = [], set()

class Api(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *args):
        pass
    def reply(self, code, payload):
        body = json.dumps(payload).encode()
        trace.append("server: serialize -> %d" % code)
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def do_GET(self):
        peers.add(self.client_address)
        trace.append("server: route GET " + self.path)
        if self.headers.get("Authorization") != "Bearer demo-token":
            trace.append("server: auth middleware rejects")
            return self.reply(401, {"error": "missing or bad token"})
        trace.append("server: auth middleware passes")
        order_id = int(self.path.rsplit("/", 1)[1])
        row = db.execute("SELECT id, status FROM orders WHERE id = ?", (order_id,)).fetchone()
        trace.append("server: database returned %d row(s)" % (row is not None))
        if row is None:
            return self.reply(404, {"error": "not found"})
        self.reply(200, {"id": row[0], "status": row[1]})

server = HTTPServer(("127.0.0.1", 0), Api)
threading.Thread(target=server.serve_forever, daemon=True).start()

conn = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=5)
for token in ["wrong", "demo-token"]:
    trace.clear()
    conn.request("GET", "/orders/42", headers={"Authorization": "Bearer " + token})
    resp = conn.getresponse()
    data = json.loads(resp.read())
    print("\n".join(trace))
    print("client: got", resp.status, resp.reason, data)
    print()
print("both requests used one TCP connection:", len(peers) == 1)
conn.close()
server.shutdown()`,
      run: "cpython",
      output: { kind: "text", text: "server: route GET /orders/42\nserver: auth middleware rejects\nserver: serialize -> 401\nclient: got 401 Unauthorized {'error': 'missing or bad token'}\n\nserver: route GET /orders/42\nserver: auth middleware passes\nserver: database returned 1 row(s)\nserver: serialize -> 200\nclient: got 200 OK {'id': 42, 'status': 'shipped'}\n\nboth requests used one TCP connection: True" },
      walkthrough: [
        { lines: [4, 7], md: "An in-memory SQLite table stands in for the database; `trace` records each server-side stage and `peers` the client address (IP and port) of each request." },
        { lines: [10, 10], md: "`HTTP/1.1` makes the server keep the connection open after each response (the module's default is HTTP/1.0, which closes it)." },
        { lines: [13, 20], md: "Serialization: turn the result into JSON, set status and headers (`Content-Length` lets the client find the end of the body on an open connection), send." },
        { lines: [21, 23], md: "Routing: method + path reached this handler; the client address is recorded." },
        { lines: [24, 27], md: "Middleware: the auth check runs before any business logic. A bad token stops the request here with 401, and the database is never touched." },
        { lines: [28, 33], md: "Handler: parse the path parameter, run a parameterized query, return 404 or 200." },
        { lines: [38, 46], md: "One `HTTPConnection` sends both requests. The client prints the server trace and then what it received." },
        { lines: [47, 47], md: "Both requests arrived from the same client address and port, so the second call reused the open connection and skipped connection setup." },
      ],
    },
    {
      title: "Seeing the client-side stages with curl timing variables",
      lang: "bash",
      code: `curl -s -o /dev/null https://api.example.test/orders/42 \\
  -w "dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} first_byte=%{time_starttransfer} total=%{time_total}\\n"`,
      run: "none",
      outputNote: "Illustrative and not executed: `api.example.test` is a reserved example name, and real timings depend on the network, so no numbers are shown. Each `-w` variable is cumulative from the start: DNS done, TCP connected, TLS done, first response byte, end.",
      walkthrough: [
        { lines: [1, 1], md: "`-s` silences progress, `-o /dev/null` discards the body." },
        { lines: [2, 2], md: "`-w` prints curl's timing variables, one per lifecycle stage, so you can see whether DNS, connection, TLS or the server's processing is slow." },
      ],
    },
  ],
  mistakes: [
    {
      title: "No timeout on API calls",
      wrong: { lang: "python", code: "urllib.request.urlopen(url)" },
      right: { lang: "python", code: "urllib.request.urlopen(url, timeout=10)" },
      why: "Without a timeout a stuck connection or a server that never answers blocks the pipeline indefinitely. Set one on every call (requests: `timeout=(connect, read)`).",
    },
    {
      title: "A new connection for every request in a loop",
      wrong: { md: "Calling `requests.get(...)` 500 times for 500 pages of the same host." },
      right: { md: "Create one `requests.Session()` (or one `http.client.HTTPConnection`) and reuse it for all pages." },
      why: "Each new connection repeats DNS, TCP and TLS. A session keeps the connection open and also shares headers and cookies.",
    },
    {
      title: "Treating every failure as \"retry\"",
      wrong: { md: "Retrying on 401, 404 and certificate errors as well as on timeouts." },
      right: { md: "Retry transient steps (connect timeout, 502/503/504, 429) with backoff; fix configuration errors (DNS name, certificate, credentials, path)." },
      why: "Knowing which lifecycle step failed tells you whether a retry can ever succeed.",
    },
  ],
  whenToUse: [
    "Diagnosing an API failure: place the exception or status code on the lifecycle first.",
    "Choosing timeouts and retry rules for a client.",
    "Explaining latency: separate network setup from server processing time.",
  ],
  whenNotToUse: [
    "You do not need to manage DNS, TCP or TLS yourself in normal code: the HTTP client library does it. Use this model to reason, not to re-implement.",
  ],
  interview: [
    { q: "Walk through what happens when a client calls GET https://api.example.test/orders/42.", a: "Parse the URL; resolve the host via DNS; open a TCP connection (QUIC for HTTP/3); do the TLS handshake and verify the certificate; send the request. On the server a load balancer or proxy forwards it, the router picks the handler, middleware authenticates and rate-limits, the handler queries the database and serializes JSON; the response returns and the client parses it. The connection may be kept open for the next request.", level: "Beginner" },
    { q: "What is the difference between a connect timeout and a read timeout?", a: "A connect timeout limits how long establishing the connection may take (reaching the host, TCP and TLS). A read timeout limits how long the client waits for data once connected, for example while the server runs a slow query.", level: "Intermediate" },
    { q: "Where does a 504 come from, compared with a 500?", a: "A 504 Gateway Timeout comes from a proxy or gateway that did not get a timely response from the upstream server; a 500 comes from the server that handled the request and hit an unexpected error.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "day:e101", label: "Daily lesson (engineer day 101): Understand REST APIs", href: "/daily/engineer/day/101" },
    { entryId: "day:e103", label: "Daily lesson (engineer day 103): API requests with Python (timeouts, sessions)", href: "/daily/engineer/day/103" },
    { entryId: "note:cloud-networking", label: "Theory note: cloud networking", href: "/notes/cloud-networking" },
    { entryId: "tool:api", label: "Interactive: API Request and Response Studio", href: "/visual/api" },
  ],
  practice: [
    { kind: "visual-tool", ref: "api", href: "/visual/api", label: "API Request and Response Studio: follow a request step by step" },
    { kind: "daily", ref: "e103", href: "/daily/engineer/day/103", label: "Day 103: API requests with Python" },
    { kind: "daily", ref: "e108", href: "/daily/engineer/day/108", label: "Day 108: Error handling for APIs" },
  ],
  revision: [
    "Client: URL → DNS → TCP/QUIC → TLS → request.",
    "Server: proxy/LB → router (404/405) → middleware (401/403/429/4xx) → handler + DB (500) → serialize.",
    "Reuse connections (keep-alive, sessions) to skip DNS, TCP and TLS.",
    "Always set timeouts: connect and read are different.",
  ],
  keyTerms: [
    { term: "Reverse proxy", md: "A server in front of the application that receives client requests and forwards them (often terminating TLS)." },
    { term: "Middleware", md: "Code that runs for every request before or after the handler: auth, rate limits, parsing, logging." },
    { term: "Persistent connection", md: "A connection kept open for several requests (HTTP/1.1 keep-alive, HTTP/2/3 streams)." },
  ],
  references: [
    "RFC 9110 (HTTP Semantics)",
    "RFC 9112 (HTTP/1.1), §9 Connection Management",
    "RFC 1034 / RFC 1035 (Domain Name System)",
    "RFC 9293 (Transmission Control Protocol)",
    "RFC 8446 (TLS 1.3)",
  ],
});
