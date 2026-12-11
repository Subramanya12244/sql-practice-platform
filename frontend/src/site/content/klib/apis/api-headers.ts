import { defineConceptNote } from "../../../lib/klib/types";

/** C2 (klib stage 2). Gap note: HTTP header fields for content, auth, negotiation and caching. */
export default defineConceptNote({
  version: 1,
  id: "api-headers",
  subject: "apis",
  category: "HTTP fundamentals",
  title: "HTTP headers: content type, auth, negotiation and caching",
  difficulty: "Beginner",
  summary: "Header fields are the name-value metadata of an HTTP message: they say what the body is, who is asking, which formats are acceptable, and whether a cached copy is still valid.",
  keywords: ["http headers", "header fields", "content-type", "accept", "authorization", "etag", "if-none-match", "cache-control", "304 not modified", "content negotiation", "user-agent", "location"],
  tags: ["http", "headers", "caching", "content-negotiation"],
  estMinutes: 15,
  topics: ["api-headers"],
  prerequisites: ["klib:api-http-fundamentals"],
  related: ["klib:api-request-bodies", "klib:api-authentication", "klib:api-status-codes", "klib:api-retries-rate-limits", "klib:api-pagination"],
  status: "published",
  covers: { tags: ["headers"], notes: ["python-api-integration"] },

  learn: [
    "How header fields are written and why their names are case-insensitive.",
    "The request headers you set as a client (Accept, Authorization, Content-Type, User-Agent) and the response headers you read (Content-Type, Location, ETag, Retry-After, Link).",
    "How content negotiation works with Accept and 406.",
    "How conditional requests (ETag + If-None-Match → 304) and Cache-Control save bandwidth.",
  ],
  definition:
    "An **HTTP header field** is a `Name: value` line of metadata sent with a request or response (RFC 9110 §5). Field names are case-insensitive; a field may appear once or be a comma-separated list. Headers describe the message and its body (`Content-Type`, `Content-Length`), the client and its credentials (`User-Agent`, `Authorization`), preferences (`Accept`), and caching and conditions (`Cache-Control`, `ETag`, `If-None-Match`).",
  why:
    "Many API bugs are header bugs: a POST rejected with 415 because `Content-Type` was missing, a 401 because the token went in the wrong field, a CSV returned instead of JSON because `Accept` was not sent, a client that re-downloads a large unchanged file every hour because it ignores `ETag`. Headers are also where APIs put pagination links (`Link`), back-off instructions (`Retry-After`) and the URL of a new resource (`Location`).",
  analogy:
    "Headers are the outside of an envelope: addressee, sender, \"fragile\", \"reply in English\", \"do not deliver if already received\". The postal service reads the envelope; only the recipient opens the letter (the body).",
  howItWorks: [
    {
      heading: "The headers that matter most",
      blocks: [
        { type: "table", columns: ["Header", "Sent in", "Meaning"], rows: [
          ["Host", "request", "Target host (and port). Required in HTTP/1.1."],
          ["Accept", "request", "Media types the client can use, e.g. `application/json`."],
          ["Authorization", "request", "Credentials, e.g. `Bearer <token>` (RFC 6750)."],
          ["User-Agent", "request", "Identifies the client software; useful in provider logs."],
          ["Content-Type", "both", "Media type of the body, e.g. `application/json`."],
          ["Content-Length", "both", "Body size in bytes."],
          ["Location", "response", "URL of a created resource (201) or redirect target (3xx)."],
          ["ETag", "response", "Opaque version tag of the representation."],
          ["If-None-Match", "request", "\"Only send it if the ETag changed\" (conditional GET)."],
          ["Cache-Control", "both", "Caching rules: `max-age=60`, `no-store`, `private` (RFC 9111)."],
          ["Retry-After", "response", "Seconds (or a date) to wait, with 429/503."],
          ["WWW-Authenticate", "response", "How to authenticate, sent with 401."],
          ["Link", "response", "Related URLs such as the next page (RFC 8288)."],
        ], caption: "Not exhaustive. Providers add their own fields (rate-limit counters, request ids) whose names differ: read their documentation." },
      ],
    },
    {
      heading: "Content negotiation",
      blocks: [
        { type: "prose", md: "The client lists acceptable formats in `Accept`, optionally weighted with `q` values (`Accept: application/json, text/csv;q=0.5`). The server picks one and states its choice in `Content-Type`. If it can produce none of them it may answer **406 Not Acceptable** (or ignore `Accept` and send its default). The same pattern exists for languages (`Accept-Language`) and compression (`Accept-Encoding` / `Content-Encoding`)." },
      ],
    },
    {
      heading: "Conditional requests and caching",
      blocks: [
        { type: "steps", items: [
          { title: "First GET", md: "Server returns 200, the body and `ETag: \"v7\"` (and maybe `Cache-Control: max-age=60`)." },
          { title: "Fresh copy?", md: "While `max-age` has not passed, a cache may reuse the stored response without asking." },
          { title: "Revalidate", md: "Later the client sends `If-None-Match: \"v7\"`." },
          { title: "304 or 200", md: "Unchanged: **304 Not Modified**, no body, keep the stored copy. Changed: 200 with the new body and a new ETag." },
        ] },
        { type: "callout", tone: "tip", title: "Custom headers", md: "The old `X-` prefix for custom fields is deprecated (RFC 6648). Use a clear name such as `Request-Id` or the provider's documented field." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "sequence",
        title: "Conditional GET with ETag and If-None-Match",
        desc: "The client fetches a report and receives an ETag; on the next fetch it sends If-None-Match with that tag and the server replies 304 with no body, because nothing changed.",
        provenance: "conceptual",
        lanes: [
          { id: "client", label: "Client" },
          { id: "server", label: "Server" },
        ],
        nodes: [
          { id: "client", label: "Client", sub: "keeps body + ETag", lane: "client", shape: "actor" },
          { id: "server", label: "Server", lane: "server", shape: "service" },
        ],
        edges: [
          { id: "g1", from: "client", to: "server", label: "GET /report  Accept: application/json", kind: "message" },
          { id: "r1", from: "server", to: "client", label: "200 OK  ETag: \"v7\"  + body", kind: "return", tone: "result" },
          { id: "g2", from: "client", to: "server", label: "GET /report  If-None-Match: \"v7\"", kind: "message", tone: "definition" },
          { id: "r2", from: "server", to: "client", label: "304 Not Modified (no body)", kind: "return", tone: "result" },
        ],
        steps: [
          { label: "First request: full body plus a version tag", show: ["client", "server", "g1", "r1"] },
          { label: "Next request: send the tag back", show: ["g2"] },
          { label: "Unchanged: 304, reuse the stored body", show: ["r2"] },
        ],
      },
    },
  ],
  interactive: [{ widget: "api-request-lifecycle", caption: "Watch which headers the client adds and which ones the server returns at each step." }],
  syntax: {
    lang: "http",
    template: "{name}: {value}",
    parts: [
      { key: "name", label: "field name", md: "Case-insensitive token: `Content-Type`, `content-type` and `CONTENT-TYPE` are the same field. HTTP/2 and HTTP/3 send names in lower case." },
      { key: "value", label: "field value", md: "Text; many fields allow a comma-separated list (`Accept: application/json, text/csv;q=0.5`). Leading and trailing spaces are ignored.", tone: "result" },
    ],
  },
  examples: [
    {
      title: "Content negotiation and a real 304 with ETag",
      lang: "python",
      code: String.raw`import hashlib, json, threading, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, HTTPServer

REPORT = [{"region": "north", "sales": 120}, {"region": "south", "sales": 95}]

class Reports(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_GET(self):
        accept = self.headers.get("Accept", "*/*")
        if "application/json" in accept or "*/*" in accept:
            body, ctype = json.dumps(REPORT).encode(), "application/json"
        elif "text/csv" in accept:
            rows = ["region,sales"] + ["%s,%d" % (r["region"], r["sales"]) for r in REPORT]
            body, ctype = "\n".join(rows).encode(), "text/csv"
        else:
            self.send_response(406)
            self.end_headers()
            return
        etag = '"%s"' % hashlib.sha256(body).hexdigest()[:8]
        if self.headers.get("If-None-Match") == etag:
            self.send_response(304)
            self.send_header("ETag", etag)
            self.end_headers()
            return
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("ETag", etag)
        self.send_header("Cache-Control", "max-age=60")
        self.end_headers()
        self.wfile.write(body)

server = HTTPServer(("127.0.0.1", 0), Reports)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = "http://127.0.0.1:%d/report" % server.server_port

def get(headers):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=5) as r:
            return r.status, r.headers, r.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.headers, ""

status, h, body = get({"Accept": "application/json"})
print(status, h["content-type"], "| etag", h["ETag"], "|", h["Cache-Control"])
print(body)
status, h, body = get({"Accept": "text/csv"})
print(status, h["Content-Type"])
print(body)
status, _, _ = get({"Accept": "image/png"})
print(status, "for Accept: image/png")
json_etag = get({"Accept": "application/json"})[1]["ETag"]
status, h, body = get({"Accept": "application/json", "If-None-Match": json_etag})
print(status, "with If-None-Match | body bytes:", len(body))
server.shutdown()`,
      run: "cpython",
      output: { kind: "text", text: "200 application/json | etag \"83cd7127\" | max-age=60\n[{\"region\": \"north\", \"sales\": 120}, {\"region\": \"south\", \"sales\": 95}]\n200 text/csv\nregion,sales\nnorth,120\nsouth,95\n406 for Accept: image/png\n304 with If-None-Match | body bytes: 0" },
      walkthrough: [
        { lines: [9, 19], md: "Content negotiation: the server reads `Accept` and picks JSON or CSV, or answers 406 when it can produce neither." },
        { lines: [20, 25], md: "The ETag is derived from the body bytes. If the client's `If-None-Match` equals it, the server sends 304 with no body." },
        { lines: [26, 31], md: "Otherwise 200 with `Content-Type`, `ETag` and a `Cache-Control` freshness lifetime." },
        { lines: [37, 42], md: "urllib raises `HTTPError` for every non-2xx status (304 and 406 included); the helper returns the code and headers either way." },
        { lines: [44, 45], md: "`h[\"content-type\"]` in lower case still finds `Content-Type`: header names are case-insensitive, and Python's header object follows that rule." },
        { lines: [47, 51], md: "The same URL returns CSV for `Accept: text/csv` and 406 for a format the server cannot produce." },
        { lines: [52, 54], md: "A conditional GET with the JSON ETag gets 304 and zero body bytes: nothing was re-sent." },
      ],
    },
    {
      title: "Setting headers with requests (equivalent)",
      lang: "python",
      code: `import requests

session = requests.Session()
session.headers.update({"Accept": "application/json", "User-Agent": "orders-pipeline/1.0"})
resp = session.get("https://api.example.test/report",
                   headers={"Authorization": "Bearer <token from env>"}, timeout=(3, 10))
print(resp.status_code, resp.headers.get("Content-Type"), resp.headers.get("ETag"))`,
      run: "none",
      outputNote: "Illustrative and not executed: `requests` is a third-party library not guaranteed in the example harness, and `api.example.test` is a reserved name. It does the same as the urllib example: session-wide headers plus a per-request `Authorization`. Load the token from an environment variable, never hard-code it.",
      walkthrough: [
        { lines: [3, 4], md: "Headers set on a `Session` are sent with every request it makes." },
        { lines: [5, 6], md: "Per-request headers are merged on top; `timeout=(3, 10)` sets the connect and read timeouts." },
        { lines: [7, 7], md: "`resp.headers` is case-insensitive too." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Sending JSON without Content-Type",
      wrong: { lang: "python", code: "urllib.request.Request(url, data=json.dumps(order).encode(), method=\"POST\")" },
      right: { lang: "python", code: "urllib.request.Request(url, data=json.dumps(order).encode(), method=\"POST\",\n                       headers={\"Content-Type\": \"application/json\"})" },
      why: "urllib labels a body as `application/x-www-form-urlencoded` by default; a JSON API may reply 415 Unsupported Media Type or misparse it. (requests sets JSON's type for you when you pass `json=`.)",
    },
    {
      title: "Comparing header names case-sensitively",
      wrong: { lang: "python", code: "if raw_headers_dict[\"Content-Type\"] == \"application/json\": ..." },
      right: { lang: "python", code: "ctype = response.headers.get(\"content-type\", \"\")\nif ctype.split(\";\")[0].strip() == \"application/json\": ..." },
      why: "HTTP/2 servers send `content-type` in lower case, and the value may carry parameters such as `; charset=utf-8`. Use the client's case-insensitive header object and compare only the media type.",
    },
    {
      title: "Logging the Authorization header",
      wrong: { md: "Writing every request header to the pipeline log for debugging." },
      right: { md: "Redact `Authorization`, `Cookie`, `Proxy-Authorization` and API-key headers before logging." },
      why: "Logs are copied, shipped and kept for a long time; a logged bearer token is a leaked credential.",
    },
  ],
  whenToUse: [
    "Always send `Accept` and, with a body, `Content-Type` so both sides agree on the format.",
    "Use `ETag`/`If-None-Match` (or `Last-Modified`/`If-Modified-Since`) when polling a resource that rarely changes.",
    "Read `Location`, `Retry-After` and `Link` instead of guessing URLs and wait times.",
  ],
  whenNotToUse: [
    "Do not put large or structured data in headers; servers and proxies limit header size. Use the body.",
    "Do not invent custom headers for things a standard field already covers (auth, content type, caching).",
  ],
  interview: [
    { q: "What is the difference between Content-Type and Accept?", a: "`Content-Type` describes the body actually present in this message. `Accept` is a request preference: which media types the client wants in the response. A POST of JSON that expects JSON back sends both as `application/json`.", level: "Beginner" },
    { q: "How does an ETag reduce traffic?", a: "The server tags each version of a representation. The client stores the body and tag and later sends `If-None-Match: <tag>`. If the resource is unchanged the server replies 304 Not Modified with no body, and the client reuses its copy.", level: "Intermediate" },
    { q: "Are HTTP header names case-sensitive?", a: "No. Field names are case-insensitive (RFC 9110 §5.1); HTTP/2 and HTTP/3 transmit them in lower case. Values may be case-sensitive depending on the field (a token, for example).", level: "Beginner" },
  ],
  deeperReading: [
    { entryId: "day:e102", label: "Daily lesson (engineer day 102): HTTP methods, status codes and headers", href: "/daily/engineer/day/102" },
    { entryId: "day:e105", label: "Daily lesson (engineer day 105): API authentication (Authorization header)", href: "/daily/engineer/day/105" },
    { entryId: "note:python-api-integration", label: "Theory note: API integration in Python", href: "/notes/python-api-integration" },
    { entryId: "tool:api", label: "Interactive: API Request and Response Studio", href: "/visual/api" },
  ],
  practice: [
    { kind: "daily", ref: "e102", href: "/daily/engineer/day/102", label: "Day 102: HTTP methods and status codes" },
    { kind: "daily", ref: "e105", href: "/daily/engineer/day/105", label: "Day 105: API authentication" },
    { kind: "visual-tool", ref: "api", href: "/visual/api", label: "API Request and Response Studio: inspect headers" },
  ],
  revision: [
    "`Name: value`; names case-insensitive; lower case on HTTP/2 and HTTP/3.",
    "Client sets Accept, Authorization, Content-Type (with a body), User-Agent.",
    "Client reads Content-Type, Location, ETag, Retry-After, Link, WWW-Authenticate.",
    "ETag + If-None-Match → 304 with no body; Cache-Control sets freshness (RFC 9111).",
    "Never log credentials headers.",
  ],
  keyTerms: [
    { term: "Media type", md: "A format label such as `application/json` or `text/csv`, used in `Content-Type` and `Accept`." },
    { term: "Conditional request", md: "A request with `If-None-Match` or `If-Modified-Since` that the server may answer with 304 instead of a full body." },
  ],
  references: [
    "RFC 9110 (HTTP Semantics), §5 Fields, §8 Representation Data, §12 Content Negotiation, §13 Conditional Requests",
    "RFC 9111 (HTTP Caching)",
    "RFC 6750 (Bearer Token Usage)",
    "RFC 8288 (Web Linking)",
    "RFC 6648 (Deprecating the \"X-\" Prefix)",
  ],
});
