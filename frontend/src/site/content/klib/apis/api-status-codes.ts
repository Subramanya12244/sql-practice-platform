import { defineConceptNote } from "../../../lib/klib/types";

/** C2 (klib stage 2). Visual entry note: long-form theory lives in Daily e102, e107 and e108 (linked, not copied). */
export default defineConceptNote({
  version: 1,
  id: "api-status-codes",
  subject: "apis",
  category: "HTTP fundamentals",
  title: "HTTP status codes: the classes and the codes that matter",
  difficulty: "Beginner",
  summary: "A three-digit status code tells the client how the server handled a request: the first digit gives the class (1xx to 5xx) and a small set of codes drives what a client should do next.",
  keywords: ["status code", "http status", "2xx", "4xx", "5xx", "401 vs 403", "404", "409", "422", "429", "503", "error handling", "problem details"],
  tags: ["http", "status-codes", "error-handling"],
  estMinutes: 15,
  topics: ["api-status-codes", "api-error-handling"],
  prerequisites: ["klib:api-http-fundamentals"],
  related: ["klib:api-retries-rate-limits", "klib:api-authentication", "klib:api-idempotency", "klib:api-headers", "klib:api-rest-architecture"],
  status: "published",
  covers: { tags: ["status codes", "429 handling", "error handling"], notes: ["python-api-integration", "etl-error-handling"] },

  learn: [
    "What each status class (1xx, 2xx, 3xx, 4xx, 5xx) means and who has to act.",
    "The codes a client must tell apart: 200/201/204, 304, 400, 401 vs 403, 404, 409, 422, 429, 500/502/503/504.",
    "Which errors are worth retrying and which are permanent until the request changes.",
    "How to read the status and its headers (Location, WWW-Authenticate, Retry-After) from Python.",
  ],
  definition:
    "An HTTP **status code** is the three-digit integer in the first line of every response. RFC 9110 groups codes by their first digit: **1xx** informational, **2xx** successful, **3xx** redirection, **4xx** client error and **5xx** server error. A client that does not recognise a code must treat it like the `x00` code of its class, so an unknown `499` is handled as `400`.",
  why:
    "Code that only checks \"did it work?\" cannot recover well. A pipeline should stop and alert on 401 (bad credentials), skip or quarantine on 404 or 422 (bad input), wait and retry on 429 or 503 (temporary), and never retry a non-idempotent request blindly after a 500. The status code is the cheapest, most reliable signal for that decision; the body only adds detail.",
  analogy:
    "A status code is the stamp on a returned parcel: *delivered* (2xx), *moved, see new address* (3xx), *your label is wrong* (4xx: fix it before sending again), or *our depot is closed* (5xx: try later). You decide what to do from the stamp before reading the letter inside.",
  howItWorks: [
    {
      heading: "Five classes, five owners",
      blocks: [
        { type: "table", columns: ["Class", "Meaning", "Who acts", "Typical client reaction"], rows: [
          ["1xx", "Informational, interim response", "protocol layer", "Usually invisible to application code (`100 Continue`, `103 Early Hints`)."],
          ["2xx", "The request succeeded", "nobody", "Use the result."],
          ["3xx", "Further action needed, usually a redirect", "client library", "Follow `Location`, or use the cached copy on 304."],
          ["4xx", "The request is wrong for this server or state", "the caller", "Fix the request; do not retry unchanged (except 408, 429)."],
          ["5xx", "The server failed to fulfil a valid request", "the server", "Retry later if the request is idempotent; alert if it persists."],
        ] },
      ],
    },
    {
      heading: "The codes that matter",
      blocks: [
        { type: "bullets", items: [
          "**200 OK**: result in the body. **201 Created**: a new resource; `Location` gives its URI. **204 No Content**: success with no body (common for DELETE or PUT).",
          "**301 / 308**: moved permanently; **302 / 307**: moved temporarily. 307 and 308 guarantee the method and body are kept; with 301 and 302 clients historically changed POST to GET.",
          "**304 Not Modified**: answer to a conditional GET (`If-None-Match`, `If-Modified-Since`); reuse your cached copy (RFC 9111).",
          "**400 Bad Request**: malformed syntax or parameters. **404 Not Found**: no current representation for the target. **405 Method Not Allowed**: must include an `Allow` header.",
          "**409 Conflict**: the request conflicts with the resource's current state (duplicate, version clash). **412 Precondition Failed**: an `If-Match` / `If-Unmodified-Since` condition was false.",
          "**415 Unsupported Media Type**: the server cannot read that `Content-Type`. **422 Unprocessable Content**: well-formed but semantically invalid (failed validation).",
          "**429 Too Many Requests** (RFC 6585): rate limited; may carry `Retry-After`.",
          "**500** unexpected server error; **502 Bad Gateway** a proxy got an invalid upstream response; **503 Service Unavailable** temporary overload or maintenance (may carry `Retry-After`); **504 Gateway Timeout** a proxy timed out waiting upstream.",
        ] },
      ],
    },
    {
      heading: "401 versus 403",
      blocks: [
        { type: "compare",
          left: { title: "401 Unauthorized", tone: "definition", blocks: [
            { type: "prose", md: "The request lacks **valid authentication**. The server must send `WWW-Authenticate` describing how to authenticate. Sending (correct) credentials may succeed." },
          ] },
          right: { title: "403 Forbidden", tone: "warning", blocks: [
            { type: "prose", md: "The server **understood who you are** (or does not care) and refuses. Re-sending the same credentials will not help; you need different permissions." },
          ] },
          verdict: "401 = \"who are you?\"; 403 = \"I know, and no\". Some APIs answer 404 instead of 403 to avoid revealing that a resource exists; RFC 9110 allows that.",
        },
      ],
    },
    {
      heading: "Error bodies",
      blocks: [
        { type: "prose", md: "The status says *what kind* of failure; the body says *what exactly*. RFC 9457 defines a standard JSON error body, `application/problem+json`, with `type`, `title`, `status`, `detail` and `instance` members, plus any extension fields such as a list of invalid parameters." },
        { type: "callout", tone: "tip", title: "Decide on the status, log the body", md: "Branch on the status code (and `Retry-After`), not on the wording of `detail`, which servers may change at any time." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "What a client does with each status class",
        desc: "A response arrives. 2xx: use the result. 3xx: follow Location or reuse the cache on 304. 4xx: fix the request, except 429 which means wait and retry. 5xx: retry later only if the request is idempotent, otherwise alert.",
        provenance: "conceptual",
        direction: "down",
        nodes: [
          { id: "resp", label: "Response arrives", sub: "read the status first", shape: "pill" },
          { id: "cls", label: "First digit?", shape: "diamond" },
          { id: "ok", label: "2xx: use the result", sub: "201 → read Location", tone: "result" },
          { id: "redir", label: "3xx: follow Location", sub: "304 → reuse cache", tone: "definition" },
          { id: "c4", label: "4xx: is it 429 (or 408)?", shape: "diamond", tone: "warning" },
          { id: "fix", label: "Fix the request", sub: "401 creds · 404/422 data", tone: "warning" },
          { id: "s5", label: "5xx: idempotent request?", shape: "diamond", tone: "warning" },
          { id: "retry", label: "Wait, then retry", sub: "Retry-After or backoff", tone: "advanced" },
          { id: "alert", label: "Stop and alert", sub: "check before resending", tone: "warning" },
        ],
        edges: [
          { from: "resp", to: "cls" },
          { from: "cls", to: "ok", label: "2" },
          { from: "cls", to: "redir", label: "3" },
          { from: "cls", to: "c4", label: "4" },
          { from: "cls", to: "s5", label: "5" },
          { from: "c4", to: "retry", label: "yes" },
          { from: "c4", to: "fix", label: "no" },
          { from: "s5", to: "retry", label: "yes" },
          { from: "s5", to: "alert", label: "no" },
        ],
        steps: [
          { label: "Read the status line before the body", show: ["resp", "cls"] },
          { label: "2xx and 3xx: success or follow-up", show: ["ok", "redir"] },
          { label: "4xx: the caller must change something (429 is the exception)", show: ["c4", "fix"] },
          { label: "5xx: retry only when repeating is safe", show: ["s5", "retry", "alert"] },
        ],
      },
    },
    {
      type: "comparison",
      title: "Retry or not?",
      columns: [{ title: "Codes" }, { title: "Retry unchanged?" }, { title: "What to do instead" }],
      rows: [
        { label: "Bad request", cells: ["400, 404, 405, 415, 422", "No", "Fix the input; quarantine the record"], verdict: "bad" },
        { label: "Auth", cells: ["401, 403", "No", "Refresh or fix credentials (401); request access (403)"], verdict: "bad" },
        { label: "State", cells: ["409, 412", "No", "Re-read the resource, then decide"], verdict: "neutral" },
        { label: "Throttled / unavailable", cells: ["408, 429, 503", "Yes, after waiting", "Honour Retry-After, else back off with jitter"], verdict: "good" },
        { label: "Server / gateway", cells: ["500, 502, 504", "Only if idempotent", "Use an Idempotency-Key for POST; cap attempts"], verdict: "neutral" },
      ],
      note: "A common client policy, not a rule of the standard. Always check the API's own documentation.",
    },
  ],
  syntax: {
    lang: "http",
    template: "{version} {code} {reason}\n{headers}\n\n{body}",
    parts: [
      { key: "version", label: "version", md: "`HTTP/1.1` in the text format; HTTP/2 and HTTP/3 send only the code (`:status`)." },
      { key: "code", label: "status code", md: "Three digits; the first gives the class. This is what code should branch on.", tone: "definition" },
      { key: "reason", label: "reason phrase", md: "Human text such as `Not Found`. Optional, may differ between servers; never parse it." },
      { key: "headers", label: "headers", md: "Status-specific fields: `Location` (201, 3xx), `WWW-Authenticate` (401), `Allow` (405), `Retry-After` (429, 503)." },
      { key: "body", label: "body", md: "Optional detail, ideally `application/problem+json` (RFC 9457).", optional: true },
    ],
  },
  examples: [
    {
      title: "Reading real status codes and their headers with urllib",
      lang: "python",
      code: String.raw`import json, threading, urllib.error, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer

class Api(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def reply(self, code, reason, headers=(), body=None):
        self.send_response(code, reason)
        for name, value in headers:
            self.send_header(name, value)
        data = json.dumps(body).encode() if body else b""
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if self.path == "/orders/42":
            self.reply(200, "OK", body={"id": 42})
        elif self.path == "/admin" and "Authorization" not in self.headers:
            self.reply(401, "Unauthorized", [("WWW-Authenticate", "Bearer")])
        elif self.path == "/admin":
            self.reply(403, "Forbidden")
        elif self.path == "/report":
            self.reply(429, "Too Many Requests", [("Retry-After", "30")])
        else:
            self.reply(404, "Not Found")
    def do_POST(self):
        size = int(self.headers["Content-Length"])
        order = json.loads(self.rfile.read(size))
        if order.get("qty", 0) < 1:
            problem = {"title": "Invalid order", "status": 422, "detail": "qty must be >= 1"}
            self.reply(422, "Unprocessable Content", [("Content-Type", "application/problem+json")], problem)
        else:
            self.reply(201, "Created", [("Location", "/orders/43")], {"id": 43})
    def do_DELETE(self):
        self.reply(204, "No Content")

server = HTTPServer(("127.0.0.1", 0), Api)
threading.Thread(target=server.serve_forever, daemon=True).start()
base = "http://127.0.0.1:%d" % server.server_port

def call(method, path, body=None, headers=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(base + path, data=data, method=method, headers=headers or {})
    try:
        resp = urllib.request.urlopen(req, timeout=5)
    except urllib.error.HTTPError as err:
        resp = err
    with resp:
        extra = {k: resp.headers[k] for k in ("Location", "WWW-Authenticate", "Retry-After") if resp.headers[k]}
        print(method, path, "->", resp.status, resp.reason, *([extra] if extra else []))

call("GET", "/orders/42")
call("POST", "/orders", {"sku": "A1", "qty": 2})
call("POST", "/orders", {"sku": "A1", "qty": 0})
call("DELETE", "/orders/42")
call("GET", "/orders/999")
call("GET", "/admin")
call("GET", "/admin", headers={"Authorization": "Bearer viewer-token"})
call("GET", "/report")
server.shutdown()`,
      run: "cpython",
      output: { kind: "text", text: "GET /orders/42 -> 200 OK\nPOST /orders -> 201 Created {'Location': '/orders/43'}\nPOST /orders -> 422 Unprocessable Content\nDELETE /orders/42 -> 204 No Content\nGET /orders/999 -> 404 Not Found\nGET /admin -> 401 Unauthorized {'WWW-Authenticate': 'Bearer'}\nGET /admin -> 403 Forbidden\nGET /report -> 429 Too Many Requests {'Retry-After': '30'}" },
      walkthrough: [
        { lines: [7, 14], md: "`reply` sends a status line with an explicit reason phrase, any extra headers, `Content-Length` and an optional JSON body." },
        { lines: [15, 25], md: "GET routes: 200 for a known order, 401 with `WWW-Authenticate` when no credentials are sent, 403 when credentials are sent but not allowed, 429 with `Retry-After`, and 404 for everything else." },
        { lines: [26, 33], md: "POST validates the order: `qty < 1` gives 422 with an RFC 9457 problem body; a valid order gives 201 and a `Location` header pointing at the new resource." },
        { lines: [34, 35], md: "DELETE succeeds with 204: no body at all." },
        { lines: [41, 50], md: "urllib raises `HTTPError` for 4xx and 5xx. The error object is itself a response, so the same code reads `status`, `reason` and headers for both success and failure." },
        { lines: [52, 59], md: "Eight calls, eight different outcomes. Note the 401/403 pair: the only difference is whether an `Authorization` header was sent." },
      ],
    },
    {
      title: "A 422 response with a Problem Details body",
      lang: "http",
      code: `HTTP/1.1 422 Unprocessable Content
Content-Type: application/problem+json

{
  "type": "https://api.example.test/problems/validation",
  "title": "Invalid order",
  "status": 422,
  "detail": "qty must be >= 1",
  "invalid_params": [{"name": "qty", "reason": "must be >= 1"}]
}`,
      run: "none",
      outputNote: "Illustrative message (not executed). `type`, `title`, `status` and `detail` are RFC 9457 members; `invalid_params` is an example extension member, which the RFC allows.",
      walkthrough: [
        { lines: [1, 2], md: "The status line carries the decision; `application/problem+json` announces a standard error body." },
        { lines: [4, 10], md: "`type` is a URI identifying the problem kind, `title` a short summary, `detail` this occurrence. Extra members carry machine-readable specifics." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Returning 200 with an error inside the body",
      wrong: { lang: "http", code: "HTTP/1.1 200 OK\nContent-Type: application/json\n\n{\"ok\": false, \"error\": \"order not found\"}" },
      right: { lang: "http", code: "HTTP/1.1 404 Not Found\nContent-Type: application/problem+json\n\n{\"title\": \"Order not found\", \"status\": 404}" },
      why: "Caches, proxies, monitoring and client retry logic all read the status code. A 200 error looks like success to every one of them and may even be cached.",
    },
    {
      title: "Retrying every non-2xx response",
      wrong: { md: "`while status != 200: retry()`: a 400 or 401 loops forever and a retried POST after 500 may create duplicates." },
      right: { md: "Retry only 408, 429, 503 (and 500/502/504 for idempotent requests), with a cap on attempts; fail fast on other 4xx." },
      why: "A 4xx means the request itself is wrong: sending it again unchanged gives the same answer and wastes rate-limit budget.",
    },
    {
      title: "Using 403 for a missing or expired token",
      wrong: { md: "Answering a request without a valid token with `403 Forbidden`." },
      right: { md: "Answer `401 Unauthorized` with `WWW-Authenticate`; keep 403 for authenticated callers who lack permission." },
      why: "Clients use 401 as the signal to refresh or re-acquire a token. A 403 tells them retrying with credentials is pointless.",
    },
  ],
  whenToUse: [
    "Writing the error-handling branch of any API client or pipeline extractor: branch on the class, then on the specific codes listed here.",
    "Designing an endpoint: pick the most specific standard code so generic clients and tools behave correctly.",
    "Reading logs and dashboards: the share of 4xx versus 5xx tells you whether callers or the service are at fault.",
  ],
  whenNotToUse: [
    "Do not invent non-standard codes (for example 299 or 460) for application states; use a standard code plus a Problem Details body.",
    "Do not encode business outcomes that succeeded (\"order accepted but backordered\") as errors; that is a 2xx with information in the body.",
  ],
  interview: [
    { q: "What is the difference between 401 and 403?", a: "401 means the request has no valid authentication; the server sends `WWW-Authenticate` and the client may retry with credentials. 403 means the server refuses even though it knows (or does not need) the identity; new credentials for the same identity will not help.", level: "Beginner" },
    { q: "When would you return 409 versus 422?", a: "409 Conflict when the request clashes with the resource's current state, such as creating a duplicate or updating a stale version. 422 Unprocessable Content when the body is well-formed but fails validation, such as a negative quantity. 400 stays for malformed syntax.", level: "Intermediate" },
    { q: "Which status codes should a client retry?", a: "408, 429 and 503 after waiting (honour `Retry-After`), and 500/502/504 only if the request is idempotent or carries an idempotency key. Other 4xx codes need the request to change first. Always cap attempts and back off with jitter.", level: "Intermediate" },
    { q: "Why do 307 and 308 exist when 302 and 301 already did?", a: "Historically user agents changed a redirected POST into a GET for 301 and 302. 307 (temporary) and 308 (permanent) forbid changing the method and body, so a redirected POST stays a POST.", level: "Advanced" },
  ],
  deeperReading: [
    { entryId: "day:e102", label: "Daily lesson (engineer day 102): HTTP methods and status codes", href: "/daily/engineer/day/102" },
    { entryId: "day:e107", label: "Daily lesson (engineer day 107): Rate limits and retries (429 in depth)", href: "/daily/engineer/day/107" },
    { entryId: "day:e108", label: "Daily lesson (engineer day 108): Error handling for APIs", href: "/daily/engineer/day/108" },
    { entryId: "note:etl-error-handling", label: "Theory note: error handling in ETL pipelines", href: "/notes/etl-error-handling" },
    { entryId: "tool:api", label: "Interactive: API Request and Response Studio", href: "/visual/api" },
  ],
  practice: [
    { kind: "daily", ref: "e102", href: "/daily/engineer/day/102", label: "Day 102: HTTP methods and status codes" },
    { kind: "daily", ref: "e108", href: "/daily/engineer/day/108", label: "Day 108: Error handling for APIs" },
    { kind: "python-exercise", ref: "retry-with-backoff", href: "/practice/python/retry-with-backoff", label: "Retry with exponential backoff" },
    { kind: "visual-tool", ref: "api", href: "/visual/api", label: "API Request and Response Studio" },
  ],
  revision: [
    "1xx info · 2xx success · 3xx redirect · 4xx caller's fault · 5xx server's fault. Unknown code = x00 of its class.",
    "201 + Location for creates; 204 = success, no body; 304 = use your cached copy.",
    "401 = not (validly) authenticated, send WWW-Authenticate; 403 = authenticated but not allowed.",
    "409 state conflict · 422 failed validation · 429 slow down (Retry-After).",
    "Retry 429/503 after waiting; retry 5xx only when idempotent; never loop on other 4xx.",
  ],
  keyTerms: [
    { term: "Reason phrase", md: "The optional human-readable text after the code (`Not Found`). Clients must ignore it for logic." },
    { term: "Problem Details", md: "RFC 9457 JSON error format, media type `application/problem+json`." },
  ],
  references: [
    "RFC 9110 (HTTP Semantics), §15 Status Codes",
    "RFC 9111 (HTTP Caching): 304 Not Modified and conditional requests",
    "RFC 6585 (Additional HTTP Status Codes): 429 Too Many Requests",
    "RFC 9457 (Problem Details for HTTP APIs)",
  ],
});
