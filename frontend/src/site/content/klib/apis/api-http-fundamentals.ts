import { defineConceptNote } from "../../../lib/klib/types";

/** C2 (klib stage 2). Gap note: HTTP message anatomy, methods, versions and the role of TLS. */
export default defineConceptNote({
  version: 1,
  id: "api-http-fundamentals",
  subject: "apis",
  category: "HTTP fundamentals",
  title: "HTTP fundamentals: messages, methods, versions and HTTPS",
  difficulty: "Beginner",
  summary: "HTTP is a stateless request/response protocol: a client sends a method, a target and headers, the server answers with a status code, headers and an optional body, and HTTPS wraps the exchange in TLS.",
  keywords: ["http", "https", "http message", "request line", "status line", "http methods", "http/1.1", "http/2", "http/3", "tls", "quic", "stateless"],
  tags: ["http", "http-methods", "tls", "protocols"],
  estMinutes: 18,
  topics: ["api-http-fundamentals", "api-http-methods"],
  prerequisites: ["klib:api-client-server"],
  related: ["klib:api-request-response-lifecycle", "klib:api-headers", "klib:api-status-codes", "klib:api-rest-architecture", "klib:api-idempotency"],
  status: "published",
  covers: { tags: ["http", "http methods", "headers"], notes: ["python-api-integration"] },

  learn: [
    "The four parts of every HTTP message: start line, header fields, an empty line and an optional body.",
    "What the common methods mean (GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS) and which are safe or idempotent.",
    "What changes between HTTP/1.1, HTTP/2 and HTTP/3, and what stays the same.",
    "What HTTPS adds (TLS: encryption, integrity, server authentication) and what it does not hide.",
  ],
  definition:
    "**HTTP** (Hypertext Transfer Protocol) is a stateless, application-level request/response protocol. A client sends a **request** (method, target URI, header fields, optional content) and the server returns exactly one final **response** (status code, header fields, optional content). RFC 9110 defines the meaning of methods, status codes and fields; RFC 9112, 9113 and 9114 define how HTTP/1.1, HTTP/2 and HTTP/3 put those messages on the wire.",
  why:
    "Almost every API a data engineer touches (SaaS sources, cloud services, internal microservices, webhooks) speaks HTTP. Reading a raw message tells you exactly what was asked and answered: which method, which headers, which status. That is what you need when a pipeline gets an unexpected 401, a retry duplicates data, or a proxy strips a header. Knowing that the semantics are identical across HTTP versions also stops you from blaming the protocol version for an application bug.",
  analogy:
    "An HTTP request is a form posted to a service desk: the *method* is the box you tick (\"read\", \"create\", \"replace\"), the *target* is the record number, the *headers* are the details stapled to the front (who you are, what format you can read), and the *body* is the attachment. The desk sends back a slip with a numbered outcome (the status code) and maybe a document. The desk remembers nothing between visits: every form must carry everything it needs.",
  howItWorks: [
    {
      heading: "Anatomy of a message",
      blocks: [
        { type: "prose", md: "In HTTP/1.1 a message is text: a **start line**, zero or more **header fields** (`Name: value`), an **empty line**, then the optional **body**. Lines end with CRLF (`\\r\\n`). The request start line is `METHOD target HTTP-version`; the response start line is `HTTP-version status-code reason-phrase`." },
        { type: "bullets", style: "number", items: [
          "Request line: `GET /orders/42 HTTP/1.1`",
          "Headers: `Host: api.example.test`, `Accept: application/json`",
          "Empty line: the headers are finished.",
          "Body: absent for this GET; a POST would carry JSON here and describe it with `Content-Type` and `Content-Length`.",
        ] },
        { type: "callout", tone: "definition", title: "Host is mandatory in HTTP/1.1", md: "One IP address can serve many sites, so every HTTP/1.1 request must send `Host`. HTTP/2 and HTTP/3 carry the same information in the `:authority` pseudo-header." },
      ],
    },
    {
      heading: "Methods and their promises",
      blocks: [
        { type: "prose", md: "RFC 9110 gives each method two properties. **Safe**: the client does not ask for any state change (GET, HEAD, OPTIONS, TRACE). **Idempotent**: sending the same request once or many times has the same intended effect on the server (all safe methods, plus PUT and DELETE). POST and PATCH are neither by default, which is why a blind retry of a POST can create a duplicate." },
        { type: "table", columns: ["Method", "Meaning", "Safe", "Idempotent", "Body"], rows: [
          ["GET", "Read a representation", "yes", "yes", "no (not defined)"],
          ["HEAD", "GET without the body (headers only)", "yes", "yes", "no"],
          ["POST", "Process the enclosed content (often: create)", "no", "no", "yes"],
          ["PUT", "Create or replace the target with the content", "no", "yes", "yes"],
          ["PATCH", "Apply a partial change (RFC 5789)", "no", "no", "yes"],
          ["DELETE", "Remove the target", "no", "yes", "rarely"],
          ["OPTIONS", "Ask which methods/options the target supports", "yes", "yes", "rarely"],
        ], caption: "Safe and idempotent per RFC 9110 §9.2. A server can still implement a method badly; these are the promises clients rely on." },
      ],
    },
    {
      heading: "HTTP/1.1, HTTP/2, HTTP/3: same meaning, different wire format",
      blocks: [
        { type: "bullets", items: [
          "**HTTP/1.1** (RFC 9112): text messages over TCP. Connections are persistent, but a connection carries one request/response at a time, so clients open several connections for parallelism.",
          "**HTTP/2** (RFC 9113): binary frames over one TCP connection; many requests run as independent **streams** at once (multiplexing) and headers are compressed (HPACK). A lost TCP packet still stalls every stream on that connection.",
          "**HTTP/3** (RFC 9114): the HTTP/2 ideas over **QUIC** (RFC 9000), which runs on UDP with TLS 1.3 built in. Loss on one stream does not block the others, and connection setup needs fewer round trips.",
        ] },
        { type: "callout", tone: "tip", title: "What does not change", md: "Methods, status codes, header meanings and caching rules come from RFC 9110/9111 and are the same in every version. Your client library usually negotiates the version for you." },
      ],
    },
    {
      heading: "HTTPS: HTTP inside TLS",
      blocks: [
        { type: "prose", md: "`https://` means the HTTP messages travel inside a **TLS** connection (TLS 1.3 is RFC 8446). TLS gives three things: **confidentiality** (the method, path, query, headers and body are encrypted), **integrity** (tampering is detected) and **server authentication** (the certificate proves the server owns the hostname, checked against trusted certificate authorities)." },
        { type: "callout", tone: "warning", title: "What TLS does not hide or fix", md: "The server's IP address and, usually, the hostname (sent in the TLS SNI extension) are visible to the network. TLS protects data in transit only: secrets in URLs still end up in server logs and browser history, and TLS says nothing about whether the server's application is trustworthy." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "sequence",
        title: "One HTTP/1.1 exchange, message by message",
        desc: "The client opens a connection, sends a request line, headers, an empty line and no body; the server replies with a status line, headers, an empty line and a JSON body.",
        provenance: "conceptual",
        lanes: [
          { id: "client", label: "Client" },
          { id: "server", label: "Server" },
        ],
        nodes: [
          { id: "client", label: "Client", sub: "curl, browser, Python", lane: "client", shape: "actor" },
          { id: "server", label: "Server", sub: "api.example.test", lane: "server", shape: "service" },
        ],
        edges: [
          { id: "req", from: "client", to: "server", label: "GET /orders/42 HTTP/1.1", kind: "message", tone: "definition" },
          { id: "hdr", from: "client", to: "server", label: "Host, Accept: application/json", kind: "message" },
          { id: "end", from: "client", to: "server", label: "empty line (no body)", kind: "message", style: "dashed" },
          { id: "status", from: "server", to: "client", label: "HTTP/1.1 200 OK", kind: "return", tone: "result" },
          { id: "rhdr", from: "server", to: "client", label: "Content-Type, Content-Length", kind: "return" },
          { id: "body", from: "server", to: "client", label: "{\"id\": 42, \"status\": \"shipped\"}", kind: "return", tone: "result" },
        ],
        steps: [
          { label: "Request line: method, target, version", show: ["client", "server", "req"] },
          { label: "Header fields, then the empty line", show: ["hdr", "end"] },
          { label: "Status line with the status code", show: ["status"] },
          { label: "Response headers describe the body", show: ["rhdr"] },
          { label: "The body (the representation)", show: ["body"] },
        ],
      },
    },
    {
      type: "comparison",
      title: "HTTP versions at a glance",
      columns: [{ title: "HTTP/1.1" }, { title: "HTTP/2" }, { title: "HTTP/3", tone: "advanced" }],
      rows: [
        { label: "Transport", cells: ["TCP (+ TLS for https)", "TCP + TLS in practice", "QUIC over UDP, TLS 1.3 built in"] },
        { label: "Format", cells: ["Text lines", "Binary frames", "Binary frames"] },
        { label: "Parallel requests", cells: ["One at a time per connection", "Many streams per connection", "Many streams, independent loss recovery"] },
        { label: "Header compression", cells: ["None", "HPACK", "QPACK"] },
        { label: "Semantics (methods, codes, fields)", cells: ["RFC 9110", "RFC 9110", "RFC 9110"], verdict: "good" },
      ],
      note: "Conceptual comparison of the specifications; no performance figures are implied.",
    },
  ],
  interactive: [{ widget: "api-request-lifecycle", caption: "Step through a request from URL to response and see where the HTTP message is built and read." }],
  syntax: {
    lang: "http",
    template: "{method} {target} {version}\n{headers}\n\n{body}",
    parts: [
      { key: "method", label: "method", md: "What to do: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`." },
      { key: "target", label: "request target", md: "Usually the path and query: `/orders?status=open`." },
      { key: "version", label: "version", md: "`HTTP/1.1` in the text format. HTTP/2 and HTTP/3 carry the same data as binary frames." },
      { key: "headers", label: "header fields", md: "One `Name: value` per line; names are case-insensitive. `Host` is required in HTTP/1.1." },
      { key: "body", label: "content", md: "Optional. Described by `Content-Type` and `Content-Length`.", optional: true, tone: "result" },
    ],
  },
  examples: [
    {
      title: "A real raw HTTP/1.1 exchange over a socket",
      lang: "python",
      code: String.raw`import json, socket, threading
from http.server import BaseHTTPRequestHandler, HTTPServer

class Orders(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *args):
        pass
    def do_GET(self):
        body = json.dumps({"id": 42, "status": "shipped"}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

server = HTTPServer(("127.0.0.1", 0), Orders)
threading.Thread(target=server.serve_forever, daemon=True).start()

request = (
    "GET /orders/42 HTTP/1.1\r\n"
    "Host: api.example.test\r\n"
    "Accept: application/json\r\n"
    "Connection: close\r\n"
    "\r\n"
)
with socket.create_connection(server.server_address) as sock:
    sock.sendall(request.encode("ascii"))
    raw = b""
    while chunk := sock.recv(4096):
        raw += chunk
server.shutdown()

head, _, body = raw.decode().partition("\r\n\r\n")
for line in head.split("\r\n"):
    if not line.startswith(("Date:", "Server:")):
        print(line)
print()
print(body)`,
      run: "cpython",
      output: { kind: "text", text: "HTTP/1.1 200 OK\nContent-Type: application/json\nContent-Length: 31\n\n{\"id\": 42, \"status\": \"shipped\"}" },
      walkthrough: [
        { lines: [4, 14], md: "A tiny local server. `protocol_version = \"HTTP/1.1\"` makes it answer with an HTTP/1.1 status line; `do_GET` sends status 200, two header fields and a JSON body." },
        { lines: [16, 17], md: "Port 0 lets the OS pick a free port on 127.0.0.1; the server runs in a background thread so the same script can be the client." },
        { lines: [19, 25], md: "The request is written by hand: request line, `Host`, `Accept`, `Connection: close`, then the empty line (`\\r\\n\\r\\n`) that ends the headers. No body for a GET." },
        { lines: [26, 30], md: "Send the bytes and read until the server closes the connection." },
        { lines: [33, 38], md: "Split head from body at the first empty line. `Date` and `Server` are dropped only so the printed output is the same on every run; the server did send them." },
      ],
    },
    {
      title: "The same request with curl -v",
      lang: "bash",
      code: `curl -v https://api.example.test/orders/42 -H "Accept: application/json"`,
      run: "none",
      output: { kind: "text", text: "> GET /orders/42 HTTP/2\n> Host: api.example.test\n> Accept: application/json\n>\n< HTTP/2 200\n< content-type: application/json\n<\n{\"id\": 42, \"status\": \"shipped\"}" },
      outputNote: "Illustrative: `api.example.test` is a reserved example name, so this does not run. Lines starting with `>` are what curl sent, `<` what it received; real curl also prints the TLS handshake and more headers. Over HTTP/2 curl shows the version as `HTTP/2` and header names in lower case.",
      walkthrough: [
        { lines: [1, 1], md: "`-v` (verbose) prints the request and response headers; `-H` adds a header field. With `https://` curl negotiates TLS first, then usually HTTP/2." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Sending a body with GET to pass filters",
      wrong: { lang: "http", code: "GET /orders HTTP/1.1\nHost: api.example.test\nContent-Type: application/json\n\n{\"status\": \"open\"}" },
      right: { lang: "http", code: "GET /orders?status=open HTTP/1.1\nHost: api.example.test" },
      why: "RFC 9110 gives content in a GET request no defined meaning; proxies, caches and some servers drop or reject it. Put read filters in the query string.",
    },
    {
      title: "Using GET for an action that changes data",
      wrong: { lang: "http", code: "GET /orders/42/cancel HTTP/1.1" },
      right: { lang: "http", code: "POST /orders/42/cancellation HTTP/1.1" },
      why: "GET is safe: crawlers, link previews and prefetchers may call it freely, and caches may serve a stored response. State changes belong to POST, PUT, PATCH or DELETE.",
    },
    {
      title: "Believing HTTPS hides everything",
      wrong: { md: "Putting an API key in `?api_key=...` because \"the connection is encrypted\"." },
      right: { md: "Send credentials in a header such as `Authorization`, and keep URLs free of secrets." },
      why: "TLS encrypts the URL on the wire, but URLs are written to server and proxy access logs, browser history and Referer headers.",
    },
  ],
  whenToUse: [
    "Debugging any API call: read the raw request and response (curl -v, your client's debug log) before guessing.",
    "Choosing a method for a new endpoint: pick by the safe/idempotent promise you want to give clients.",
    "Explaining a failure across a proxy, load balancer or CDN: every hop speaks the same HTTP semantics.",
  ],
  whenNotToUse: [
    "Do not hand-write raw HTTP in production code: use a maintained client (urllib, requests, httpx) that handles framing, TLS and redirects correctly.",
    "Do not pick an HTTP version per request in application code; let the client and server negotiate it.",
  ],
  interview: [
    { q: "What is the difference between a safe and an idempotent method?", a: "Safe means the client asks for no state change (GET, HEAD, OPTIONS). Idempotent means repeating the request has the same intended effect as sending it once (all safe methods plus PUT and DELETE). Every safe method is idempotent; PUT and DELETE are idempotent but not safe; POST and PATCH are neither by default.", level: "Beginner" },
    { q: "What does it mean that HTTP is stateless?", a: "Each request is understood on its own: the server keeps no conversation state between requests by protocol. Anything needed (credentials, the resource id, a cursor) travels in the request. Applications add state on top with cookies, tokens or server-side sessions.", level: "Beginner" },
    { q: "What did HTTP/2 and HTTP/3 change?", a: "The wire format and transport, not the meaning. HTTP/2 uses binary frames and multiplexes many streams over one TCP connection with HPACK header compression. HTTP/3 maps the same model onto QUIC over UDP, so packet loss on one stream does not stall the others. Methods, status codes and headers are unchanged (RFC 9110).", level: "Intermediate" },
    { q: "What does TLS protect in an HTTPS request?", a: "Confidentiality and integrity of the whole HTTP message (method, path, query, headers, body) and authentication of the server via its certificate. It does not hide the IP address or usually the hostname (SNI), and it does not stop secrets in URLs from being logged at the server.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "day:e101", label: "Daily lesson (engineer day 101): Understand REST APIs", href: "/daily/engineer/day/101" },
    { entryId: "day:e102", label: "Daily lesson (engineer day 102): HTTP methods and status codes", href: "/daily/engineer/day/102" },
    { entryId: "note:python-api-integration", label: "Theory note: API integration in Python", href: "/notes/python-api-integration" },
    { entryId: "tool:api", label: "Interactive: API Request and Response Studio", href: "/visual/api" },
  ],
  practice: [
    { kind: "daily", ref: "e102", href: "/daily/engineer/day/102", label: "Day 102: HTTP methods and status codes (guided and independent tasks)" },
    { kind: "visual-tool", ref: "api", href: "/visual/api", label: "API Request and Response Studio" },
  ],
  revision: [
    "Message = start line + header fields + empty line + optional body.",
    "Safe: GET, HEAD, OPTIONS. Idempotent: those plus PUT, DELETE. POST and PATCH: neither.",
    "HTTP/1.1 text over TCP; HTTP/2 binary streams over TCP; HTTP/3 over QUIC/UDP. Same semantics (RFC 9110).",
    "HTTPS = HTTP inside TLS: encrypted, tamper-evident, server authenticated. IP and usually hostname still visible.",
  ],
  keyTerms: [
    { term: "Representation", md: "The data a response carries about a resource (for example a JSON document), described by `Content-Type`." },
    { term: "Multiplexing", md: "Running several request/response streams over one connection at the same time (HTTP/2, HTTP/3)." },
    { term: "TLS", md: "Transport Layer Security: the protocol behind `https://` that encrypts and authenticates the connection." },
  ],
  references: [
    "RFC 9110 (HTTP Semantics)",
    "RFC 9112 (HTTP/1.1)",
    "RFC 9113 (HTTP/2)",
    "RFC 9114 (HTTP/3)",
    "RFC 9000 (QUIC)",
    "RFC 8446 (TLS 1.3)",
    "RFC 5789 (PATCH Method for HTTP)",
  ],
});
