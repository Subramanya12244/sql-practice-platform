import { defineConceptNote } from "../../../lib/klib/types";

/** C2 (klib stage 2). Gap note: request content, media types (JSON, form, multipart), Content-Type / Content-Length and 415. */
export default defineConceptNote({
  version: 1,
  id: "api-request-bodies",
  subject: "apis",
  category: "Requests and responses",
  title: "Request bodies and content types: JSON, forms and multipart",
  difficulty: "Beginner",
  summary: "A request body carries data to the server, and its Content-Type header says how to read it: JSON for structured API data, URL-encoded forms for flat fields, multipart for files.",
  keywords: ["request body", "content-type", "content-length", "json", "application/json", "x-www-form-urlencoded", "multipart/form-data", "file upload", "415", "media type", "payload"],
  tags: ["http", "request-bodies", "json", "content-type"],
  estMinutes: 15,
  topics: ["api-request-bodies", "api-json"],
  prerequisites: ["klib:api-http-fundamentals", "klib:api-headers"],
  related: ["klib:api-url-path-query-params", "klib:api-status-codes", "klib:api-openapi", "klib:api-rest-architecture"],
  status: "published",
  covers: { tags: ["json", "request body", "content-type"], notes: ["python-api-integration", "python-csv-json", "jsonb"] },

  learn: [
    "Which requests carry a body (POST, PUT, PATCH) and which should not (GET, HEAD).",
    "How `Content-Type` and `Content-Length` describe the body so the server can parse it.",
    "The three body formats you meet in APIs: JSON, URL-encoded forms and multipart/form-data.",
    "What 400 and 415 mean when the server cannot read what you sent.",
  ],
  definition:
    "A **request body** (RFC 9110 calls it *content*) is the sequence of bytes after the headers of a request. The **`Content-Type`** header names its media type (for example `application/json`), and **`Content-Length`** gives its size in bytes (or the body is sent in chunks). The server picks a parser from the media type; the bytes alone do not say what they are.",
  why:
    "Creating an order, uploading a CSV, sending a webhook or posting a token request all put data in the body. If the client labels the body wrongly, or encodes it in a format the server does not expect, the request fails with 400 or 415, or worse, the server reads the wrong values (every form field arrives as a string). Knowing the three formats lets you read an API's documentation, choose the right client argument (`json=`, `data=`, `files=` in requests) and debug the failure from the raw message.",
  analogy:
    "The body is a parcel and `Content-Type` is the label on the box: \"fragile, glass\" tells the receiver to open it carefully. A box of glasses labelled \"books\" may be opened the wrong way. Multipart is a box with several labelled inner packets, one per field or file.",
  howItWorks: [
    {
      heading: "Which methods carry a body",
      blocks: [
        { type: "bullets", items: [
          "**POST, PUT, PATCH**: the body is the point (the data to create, replace or change).",
          "**GET, HEAD**: content has no defined meaning (RFC 9110 §9.3.1); put read options in the query string instead.",
          "**DELETE**: content has no generally defined meaning; avoid relying on it.",
          "Responses carry bodies too and use the same `Content-Type` rules; the server's choice can follow your `Accept` header.",
        ] },
      ],
    },
    {
      heading: "The three formats",
      blocks: [
        { type: "table", columns: ["Content-Type", "Looks like", "Typical use", "Values arrive as"], rows: [
          ["application/json", "{\"sku\": \"A1\", \"qty\": 2}", "API create/update, nested data", "JSON types: string, number, true/false, null, array, object"],
          ["application/x-www-form-urlencoded", "sku=A1&qty=2", "HTML forms, OAuth token requests", "strings only (repeatable keys)"],
          ["multipart/form-data; boundary=...", "parts separated by a boundary line", "file uploads plus fields", "one part per field; each part has its own headers"],
        ], caption: "JSON is RFC 8259 (UTF-8 on the wire), forms follow the WHATWG URL standard's urlencoded format, multipart/form-data is RFC 7578." },
        { type: "callout", tone: "definition", title: "The boundary", md: "In multipart, the `boundary` parameter of `Content-Type` is a string that must not occur inside any part. Each part starts with `--boundary`, and the body ends with `--boundary--`. Client libraries choose it for you." },
      ],
    },
    {
      heading: "When the server cannot read the body",
      blocks: [
        { type: "bullets", items: [
          "**415 Unsupported Media Type**: the server does not accept this `Content-Type` for this endpoint (send what the docs ask for).",
          "**400 Bad Request**: the label is right but the bytes are malformed (for example invalid JSON).",
          "**422 Unprocessable Content**: well-formed and understood, but the values fail validation (for example `qty: -3`).",
          "**413 Content Too Large**: the body is over the server's size limit.",
        ] },
        { type: "callout", tone: "warning", title: "Validate on the server", md: "A body is untrusted input. Parse with a real parser, check types and ranges, cap the size, and never pass body values straight into SQL or shell commands." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "How a server reads a request body",
        desc: "The server reads Content-Type, picks a parser for JSON, form or multipart, answers 415 for an unknown type and 400 when parsing fails, otherwise validates and processes the values.",
        provenance: "conceptual",
        direction: "right",
        nodes: [
          { id: "req", label: "POST /orders", sub: "headers + body bytes", shape: "pill" },
          { id: "ctype", label: "Content-Type?", shape: "diamond", tone: "definition" },
          { id: "json", label: "JSON parser", sub: "application/json" },
          { id: "form", label: "form parser", sub: "x-www-form-urlencoded" },
          { id: "multi", label: "multipart parser", sub: "split on boundary" },
          { id: "e415", label: "415 Unsupported Media Type", tone: "warning" },
          { id: "e400", label: "400 Bad Request", sub: "malformed bytes", tone: "warning" },
          { id: "ok", label: "validate, then process", sub: "422 if values invalid", tone: "result" },
        ],
        edges: [
          { from: "req", to: "ctype" },
          { from: "ctype", to: "json", label: "json" },
          { from: "ctype", to: "form", label: "form" },
          { from: "ctype", to: "multi", label: "multipart" },
          { from: "ctype", to: "e415", label: "other", tone: "warning", style: "dashed" },
          { from: "json", to: "e400", label: "parse error", tone: "warning", style: "dashed" },
          { from: "json", to: "ok" },
          { from: "form", to: "ok" },
          { from: "multi", to: "ok" },
        ],
        steps: [
          { label: "The request arrives and the server reads Content-Type", show: ["req", "ctype"] },
          { label: "A parser is chosen by media type", show: ["json", "form", "multi"] },
          { label: "Unknown type: 415; malformed bytes: 400", show: ["e415", "e400"] },
          { label: "Parsed values are validated and processed", show: ["ok"] },
        ],
      },
    },
    {
      type: "compare",
      left: { title: "Same order as JSON", tone: "definition", blocks: [
        { type: "code", lang: "text", code: "Content-Type: application/json\nContent-Length: 23\n\n{\"sku\": \"A1\", \"qty\": 2}", caption: "`qty` stays a number." },
      ] },
      right: { title: "Same order as a form", tone: "graphite", blocks: [
        { type: "code", lang: "text", code: "Content-Type: application/x-www-form-urlencoded\nContent-Length: 12\n\nsku=A1&qty=2", caption: "`qty` arrives as the string \"2\"." },
      ] },
      verdict: "Prefer JSON for API data with types or nesting; use forms only where the endpoint asks for them (HTML forms, OAuth token endpoints).",
    },
  ],
  syntax: {
    lang: "http",
    template: "{method} {target} HTTP/1.1\nContent-Type: {mediatype}\nContent-Length: {length}\n\n{body}",
    parts: [
      { key: "method", label: "method", md: "POST, PUT or PATCH." },
      { key: "target", label: "target", md: "The resource or collection, for example `/orders`." },
      { key: "mediatype", label: "media type", md: "`application/json`, `application/x-www-form-urlencoded` or `multipart/form-data; boundary=...`.", tone: "definition" },
      { key: "length", label: "length", md: "Body size in **bytes** (not characters). Libraries compute it; HTTP/1.1 may use chunked transfer instead.", optional: true },
      { key: "body", label: "body", md: "The encoded bytes, exactly as the media type describes.", tone: "result" },
    ],
  },
  examples: [
    {
      title: "One endpoint, five bodies: JSON, form, multipart, bad JSON, wrong type",
      lang: "python",
      code: String.raw`import json, threading, urllib.request, urllib.error
from email.parser import BytesParser
from email.policy import HTTP
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlencode

class Orders(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_POST(self):
        raw = self.rfile.read(int(self.headers["Content-Length"]))
        ctype = self.headers.get_content_type()
        if ctype == "application/json":
            try:
                got = json.loads(raw)
            except ValueError:
                return self.reply(400, {"error": "body is not valid JSON"})
        elif ctype == "application/x-www-form-urlencoded":
            got = parse_qs(raw.decode("ascii"))
        elif ctype == "multipart/form-data":
            head = b"Content-Type: " + self.headers["Content-Type"].encode() + b"\r\n\r\n"
            parts = BytesParser(policy=HTTP).parsebytes(head + raw).iter_parts()
            got = {p.get_param("name", header="content-disposition"): p.get_filename() or p.get_content() for p in parts}
        else:
            return self.reply(415, {"error": "unsupported " + ctype})
        self.reply(200, {"bytes": len(raw), "parsed": got})
    def reply(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

server = HTTPServer(("127.0.0.1", 0), Orders)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/orders"

def post(body, ctype):
    req = urllib.request.Request(url, data=body, method="POST", headers={"Content-Type": ctype})
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())

B = "df-boundary-7"
multipart = (
    f"--{B}\r\n"
    'Content-Disposition: form-data; name="note"\r\n\r\n'
    "rush order\r\n"
    f"--{B}\r\n"
    'Content-Disposition: form-data; name="file"; filename="items.csv"\r\n'
    "Content-Type: text/csv\r\n\r\n"
    "sku,qty\nA1,2\r\n"
    f"--{B}--\r\n"
).encode()
cases = [
    ("JSON", json.dumps({"sku": "A1", "qty": 2}).encode(), "application/json"),
    ("form", urlencode({"sku": "A1", "qty": 2}).encode(), "application/x-www-form-urlencoded"),
    ("multipart", multipart, "multipart/form-data; boundary=" + B),
    ("bad JSON", b"{sku: A1}", "application/json"),
    ("XML", b"<order/>", "application/xml"),
]
for label, body, ctype in cases:
    status, result = post(body, ctype)
    print(f"{label:9} -> {status} {result}")
server.shutdown()`,
      run: "cpython",
      output: { kind: "text", text: "JSON      -> 200 {'bytes': 23, 'parsed': {'sku': 'A1', 'qty': 2}}\nform      -> 200 {'bytes': 12, 'parsed': {'sku': ['A1'], 'qty': ['2']}}\nmultipart -> 200 {'bytes': 219, 'parsed': {'note': 'rush order', 'file': 'items.csv'}}\nbad JSON  -> 400 {'error': 'body is not valid JSON'}\nXML       -> 415 {'error': 'unsupported application/xml'}" },
      walkthrough: [
        { lines: [10, 12], md: "The server reads exactly `Content-Length` bytes, then takes the media type from `Content-Type` (without parameters such as `boundary`)." },
        { lines: [13, 17], md: "JSON: parse with `json.loads`; malformed bytes become **400**, because the label was right but the content is broken." },
        { lines: [18, 19], md: "Form: `parse_qs` returns a list per key (keys may repeat), and every value is a string." },
        { lines: [20, 23], md: "Multipart: the standard library's MIME parser splits the parts on the boundary; for the file part we report its filename." },
        { lines: [24, 25], md: "Any other media type is refused with **415 Unsupported Media Type**." },
        { lines: [39, 45], md: "The client sends raw bytes with an explicit `Content-Type`; urllib adds `Content-Length` for a bytes body. Error statuses arrive as `HTTPError`, whose body we still read." },
        { lines: [47, 57], md: "A hand-built multipart body: each part starts with `--boundary`, has its own headers and a blank line, and the body ends with `--boundary--`." },
        { lines: [58, 67], md: "Compare the output: JSON keeps `2` as a number, the form gives `['2']` as a string, and the two broken requests get 400 and 415." },
      ],
    },
    {
      title: "The same bodies with requests",
      lang: "python",
      code: `import requests

url = "https://api.example.test/orders"
requests.post(url, json={"sku": "A1", "qty": 2}, timeout=10)          # JSON
requests.post(url, data={"sku": "A1", "qty": 2}, timeout=10)          # form
with open("items.csv", "rb") as f:
    requests.post(url, data={"note": "rush order"},
                  files={"file": ("items.csv", f, "text/csv")}, timeout=10)  # multipart`,
      run: "none",
      outputNote: "Illustrative: `api.example.test` is a reserved example host and `requests` is a third-party package, so this is not executed. Each argument sets `Content-Type` for you: `json=` gives `application/json`, `data=` with a dict gives `application/x-www-form-urlencoded`, and `files=` gives `multipart/form-data` with a generated boundary.",
      walkthrough: [
        { lines: [4, 4], md: "`json=` serialises the dict and sets `Content-Type: application/json`." },
        { lines: [5, 5], md: "`data=` with a dict URL-encodes it as a form. Using `data=json.dumps(...)` without a header sends JSON text with no JSON label, a classic source of 415." },
        { lines: [6, 8], md: "`files=` switches to multipart; the file is opened in binary mode and sent as one part with its filename and type." },
      ],
    },
  ],
  mistakes: [
    {
      title: "JSON text without the JSON label",
      wrong: { lang: "python", code: "requests.post(url, data=json.dumps(order))  # no Content-Type: application/json" },
      right: { lang: "python", code: "requests.post(url, json=order)" },
      why: "Without the header the server cannot know the bytes are JSON; strict servers answer 415, lenient ones may treat it as a form and read nothing.",
    },
    {
      title: "Expecting numbers and booleans from a form",
      wrong: { md: "Reading `qty` from a form body and comparing it with `2` (integer)." },
      right: { md: "Convert and validate every form value on the server, or use JSON when types matter." },
      why: "URL-encoded forms carry only strings: `qty=2` arrives as \"2\", and `active=false` is the non-empty (truthy) string \"false\".",
    },
    {
      title: "Setting Content-Type for multipart by hand",
      wrong: { lang: "python", code: "requests.post(url, files=files, headers={\"Content-Type\": \"multipart/form-data\"})" },
      right: { lang: "python", code: "requests.post(url, files=files)  # library adds the boundary" },
      why: "The header must include the `boundary` parameter that matches the body. A hand-written header without it makes the body unparseable.",
    },
  ],
  whenToUse: [
    "JSON for creating or updating API resources, especially with nested objects, arrays, numbers or booleans.",
    "URL-encoded forms when the endpoint requires them, for example OAuth 2.0 token requests (RFC 6749 §4.1.3).",
    "Multipart when you upload files, alone or together with ordinary fields.",
  ],
  whenNotToUse: [
    "Do not send a body with GET to pass filters: use query parameters.",
    "Do not base64-encode large files into a JSON field when the API accepts multipart or a raw binary upload: it inflates the size by about a third and must be held in memory.",
  ],
  interview: [
    { q: "What is the difference between application/json and application/x-www-form-urlencoded?", a: "JSON (RFC 8259) is a structured text format with typed values and nesting. URL-encoded forms are flat `key=value&key=value` pairs where every value is a string and keys may repeat. The server chooses its parser from `Content-Type`.", level: "Beginner" },
    { q: "When do you get 415 versus 400 versus 422?", a: "415: the server does not accept that media type. 400: the media type is accepted but the bytes are malformed (invalid JSON). 422: the content parses but its values fail validation.", level: "Beginner" },
    { q: "How does multipart/form-data separate fields?", a: "With a boundary string declared in the `Content-Type` parameter. Each part starts with `--boundary`, has its own headers (`Content-Disposition` with the field name and optional filename, optional `Content-Type`), a blank line and its bytes; the body ends with `--boundary--` (RFC 7578).", level: "Intermediate" },
    { q: "Is Content-Length the number of characters?", a: "No, it is the number of bytes of the encoded body. A JSON body with non-ASCII text in UTF-8 has more bytes than characters. HTTP/1.1 can omit it and use chunked transfer coding.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "day:e102", label: "Daily lesson (engineer day 102): HTTP methods and status codes", href: "/daily/engineer/day/102" },
    { entryId: "day:e104", label: "Daily lesson (engineer day 104): Parsing JSON responses", href: "/daily/engineer/day/104" },
    { entryId: "note:python-csv-json", label: "Theory note: CSV and JSON in Python", href: "/notes/python-csv-json" },
    { entryId: "note:python-api-integration", label: "Theory note: API integration in Python", href: "/notes/python-api-integration" },
  ],
  practice: [
    { kind: "daily", ref: "e104", href: "/daily/engineer/day/104", label: "Day 104: Parsing JSON responses" },
    { kind: "python-exercise", ref: "flatten-json-records", href: "/practice/python/flatten-json-records", label: "Flatten nested JSON records" },
    { kind: "visual-tool", ref: "api", href: "/visual/api", label: "API Request and Response Studio" },
  ],
  revision: [
    "Body = bytes after the headers; `Content-Type` says how to read them, `Content-Length` how many bytes.",
    "JSON: typed and nested. Form: flat strings. Multipart: parts split by a boundary, for files.",
    "415 = media type not accepted; 400 = malformed bytes; 422 = values invalid.",
    "No meaningful body on GET/HEAD: use query parameters.",
  ],
  keyTerms: [
    { term: "Media type", md: "A label such as `application/json` that names a data format (registered with IANA, RFC 6838)." },
    { term: "Boundary", md: "The separator string of a multipart body, declared in the `Content-Type` header." },
    { term: "Chunked transfer", md: "HTTP/1.1 way to send a body in pieces when its total length is not known in advance." },
  ],
  references: [
    "RFC 9110 (HTTP Semantics): §8.3 Content-Type, §8.6 Content-Length, §15.5.16 415",
    "RFC 8259 (The JavaScript Object Notation (JSON) Data Interchange Format)",
    "RFC 7578 (Returning Values from Forms: multipart/form-data)",
    "WHATWG URL Standard: application/x-www-form-urlencoded",
    "RFC 6838 (Media Type Specifications and Registration Procedures)",
  ],
});
