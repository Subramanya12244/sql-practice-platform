import { defineConceptNote } from "../../../lib/klib/types";

/** C2 (klib stage 2). Gap note: idempotency in HTTP APIs (RFC 9110 method properties, Idempotency-Key, safe retries). */
export default defineConceptNote({
  version: 1,
  id: "api-idempotency",
  subject: "apis",
  category: "Reliability",
  title: "Idempotency in APIs: safe methods, Idempotency-Key and safe retries",
  difficulty: "Intermediate",
  summary: "An operation is idempotent when doing it twice has the same effect as doing it once; GET, PUT and DELETE are idempotent by definition, and an Idempotency-Key lets a client retry a POST without creating duplicates.",
  keywords: ["idempotency", "idempotent", "idempotency-key", "safe methods", "retry", "duplicate requests", "exactly once", "at least once", "post retry", "deduplication", "422", "409"],
  tags: ["idempotency", "retries", "reliability", "http-methods"],
  estMinutes: 16,
  topics: ["api-idempotency", "api-retries-and-timeouts", "api-http-methods"],
  prerequisites: ["klib:api-http-fundamentals", "klib:api-status-codes"],
  related: ["klib:api-retries-rate-limits", "klib:api-webhooks", "klib:api-rest-architecture", "klib:api-headers"],
  status: "published",
  covers: { tags: ["idempotency", "idempotent retries", "retries"], notes: ["etl-idempotency", "etl-retries", "python-api-integration"] },

  learn: [
    "What idempotent and safe mean for HTTP methods (RFC 9110) and why the difference matters for retries.",
    "Why a timeout on a POST is dangerous: the server may already have done the work.",
    "How an Idempotency-Key works on the server: store the result per key, replay it on a retry, refuse a reused key with a different body.",
    "How to design clients and endpoints so that retries are harmless.",
  ],
  definition:
    "A request is **idempotent** when sending it once or many times has the same **intended effect on the server** (RFC 9110 §9.2.2). GET, HEAD, OPTIONS and TRACE (the *safe* methods) plus PUT and DELETE are idempotent by definition; POST and PATCH are not. For non-idempotent operations, many APIs accept an **`Idempotency-Key`** request header: a unique value the client sends with one logical operation, so the server can recognise a retry and return the stored result instead of doing the work again. The header is a widely used convention and the subject of an IETF HTTPAPI working-group draft, not yet an RFC.",
  why:
    "Networks fail in the worst place: after the server has created the order or charged the card, but before the response reaches the client. The client sees a timeout and cannot tell whether the work happened. Retrying a non-idempotent request may duplicate it; not retrying may lose it. Idempotency removes the dilemma: if a retry is harmless, the client can always retry. It is the same idea that makes ETL loads safe to re-run, applied to a single API call.",
  analogy:
    "A lift call button is idempotent: pressing it five times brings one lift. A vending machine's \"buy\" button is not: press twice, pay twice. An idempotency key is like a numbered order ticket: if you hand the same ticket to the counter again, they give you the coffee they already made instead of making a second one.",
  howItWorks: [
    {
      heading: "Idempotent is about effect, not response",
      blocks: [
        { type: "bullets", items: [
          "`PUT /accounts/7/limit` with `{\"limit\": 500}` sets the limit to 500 every time: idempotent.",
          "`DELETE /orders/42` removes order 42; a second call may answer 404 instead of 204, but the server state is the same: still idempotent.",
          "`POST /payments` creates a new payment each time: not idempotent.",
          "`PATCH` with `{\"op\": \"increment\"}` is not idempotent; a PATCH that sets a field to a value can be, but clients cannot assume it.",
        ] },
        { type: "callout", tone: "definition", title: "Safe vs idempotent", md: "**Safe** (GET, HEAD, OPTIONS, TRACE): the client asks for no state change at all. **Idempotent**: state may change, but repeating changes nothing more. Every safe method is idempotent; PUT and DELETE are idempotent without being safe. RFC 9110 §9.2.2 allows clients to retry idempotent requests automatically after a connection failure." },
      ],
    },
    {
      heading: "How a server implements Idempotency-Key",
      blocks: [
        { type: "steps", items: [
          { title: "Client creates the key once per logical operation", md: "For example a UUID generated when the user clicks \"Pay\", reused for every retry of that same payment." },
          { title: "Server looks the key up", md: "New key: do the work, then store the key with a fingerprint of the request body and the response (status and body), atomically with the work." },
          { title: "Same key, same body", md: "Return the stored response without doing the work again." },
          { title: "Same key, different body", md: "Refuse: the client is misusing the key. The IETF draft suggests **422**; some APIs use 409 or 400." },
          { title: "Same key while the first request is still running", md: "Refuse with **409 Conflict** so two workers cannot both do the work." },
          { title: "Expire keys", md: "Keep keys for a documented period (hours to days), then delete them." },
        ] },
        { type: "callout", tone: "warning", title: "Store the key and the effect together", md: "If the payment row is committed but the key record is not (or the other way round), a crash between the two breaks the guarantee. Write both in one database transaction, or make the key a unique column of the created row." },
      ],
    },
    {
      heading: "Making retries safe without a header",
      blocks: [
        { type: "bullets", items: [
          "Prefer **PUT to a client-chosen id** (`PUT /orders/{uuid}`) over `POST /orders` when the API allows it: the id is the idempotency key.",
          "Use **natural keys and upserts** on the receiving side (`INSERT ... ON CONFLICT DO NOTHING/UPDATE`).",
          "For reads in a pipeline, store a page **after** it succeeds, so a retried page is not appended twice.",
        ] },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "sequence",
        title: "A lost response and a keyed retry",
        desc: "The client posts a payment with an Idempotency-Key; the server creates it and stores the key, but the response is lost; the client retries with the same key and the server replays the stored 201 without creating a second payment.",
        provenance: "conceptual",
        lanes: [
          { id: "client", label: "Client" },
          { id: "api", label: "Payments API" },
          { id: "db", label: "Database" },
        ],
        nodes: [
          { id: "client", label: "Client", sub: "key = 7f3c-order-43", lane: "client", shape: "actor" },
          { id: "api", label: "Payments API", lane: "api", shape: "service" },
          { id: "db", label: "Database", sub: "payments + idempotency keys", lane: "db", shape: "db" },
        ],
        edges: [
          { id: "m1", from: "client", to: "api", label: "POST /payments, Idempotency-Key: 7f3c-order-43", kind: "message" },
          { id: "m2", from: "api", to: "db", label: "insert pay-3 + key, one transaction", kind: "message", tone: "result" },
          { id: "m3", from: "api", to: "client", label: "201 lost: client sees a timeout", kind: "return", style: "dashed", tone: "warning" },
          { id: "m4", from: "client", to: "api", label: "retry: same key, same body", kind: "message" },
          { id: "m5", from: "api", to: "db", label: "key found, body fingerprint matches", kind: "message" },
          { id: "m6", from: "api", to: "client", label: "201 pay-3 (stored response replayed)", kind: "return", tone: "result" },
        ],
        steps: [
          { label: "First attempt carries a fresh key", show: ["client", "api", "db", "m1"] },
          { label: "Work and key are stored together", show: ["m2"] },
          { label: "The response is lost", show: ["m3"] },
          { label: "The client retries with the same key", show: ["m4", "m5"] },
          { label: "The stored result is returned; no duplicate", show: ["m6"] },
        ],
      },
    },
    {
      type: "comparison",
      title: "Retrying after a timeout",
      columns: [{ title: "POST without a key", tone: "warning" }, { title: "POST with Idempotency-Key", tone: "result" }, { title: "PUT to a client-chosen id", tone: "result" }],
      rows: [
        { label: "Retry after lost response", cells: ["creates a duplicate", "replays the stored result", "rewrites the same resource"], verdict: "good" },
        { label: "Who provides uniqueness", cells: ["nobody", "the key (client) + key store (server)", "the resource id"] },
        { label: "Server work needed", cells: ["none", "key store, fingerprint, expiry", "upsert by id"] },
        { label: "Key reused with other data", cells: ["n/a", "refused (422 / 409)", "overwrites (that is what PUT means)"] },
      ],
    },
  ],
  interactive: [{ widget: "api-retry-backoff", caption: "Retry a failing request with backoff and see why only idempotent or keyed requests are safe to repeat." }],
  syntax: {
    lang: "http",
    template: "POST {collection} HTTP/1.1\nContent-Type: application/json\nIdempotency-Key: {key}\n\n{body}",
    parts: [
      { key: "collection", label: "collection", md: "A non-idempotent create, for example `/payments`." },
      { key: "key", label: "idempotency key", md: "Unique per **logical operation** (a UUID is typical); identical on every retry of that operation; never reused for a different one.", tone: "definition" },
      { key: "body", label: "body", md: "Must be byte-for-byte the same on retries; the server compares a fingerprint of it.", tone: "warning" },
    ],
  },
  examples: [
    {
      title: "A lost response, a naive retry and a keyed retry against a real local server",
      lang: "python",
      code: String.raw`import hashlib, json, threading, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, HTTPServer

payments, by_key = [], {}
drop_next_response = [False]  # simulate a network failure after the server did the work

class Payments(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"]))
        key = self.headers.get("Idempotency-Key")
        fingerprint = hashlib.sha256(body).hexdigest()
        if key in by_key:
            saved_fp, status, saved = by_key[key]
            if saved_fp != fingerprint:
                return self.reply(422, {"error": "Idempotency-Key reused with a different body"})
            return self.reply(status, saved)
        payment = {"id": f"pay-{len(payments) + 1}", **json.loads(body)}
        payments.append(payment)
        if key is not None:
            by_key[key] = (fingerprint, 201, payment)
        if drop_next_response[0]:
            drop_next_response[0] = False
            return  # the work is done, but no response is sent
        self.reply(201, payment)
    def reply(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

server = HTTPServer(("127.0.0.1", 0), Payments)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/payments"

def create(order, key=None, attempts=3):
    headers = {"Content-Type": "application/json"}
    if key:
        headers["Idempotency-Key"] = key
    for attempt in range(1, attempts + 1):
        req = urllib.request.Request(url, data=json.dumps(order).encode(), headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=5) as r:
                return f"attempt {attempt}: {r.status} {json.loads(r.read())}"
        except urllib.error.HTTPError as e:
            return f"attempt {attempt}: {e.code} {json.loads(e.read())}"
        except OSError as e:
            print(f"  attempt {attempt}: {type(e).__name__}, retrying")

print("1. POST without a key, first response lost")
drop_next_response[0] = True
print(" ", create({"order": 42, "amount": 100}))
print("   payments stored:", len(payments))
print("2. POST with Idempotency-Key, first response lost")
drop_next_response[0] = True
print(" ", create({"order": 43, "amount": 50}, key="7f3c-order-43"))
print("   payments stored:", len(payments))
print("3. Same key, different body")
print(" ", create({"order": 43, "amount": 999}, key="7f3c-order-43"))
print("final:", [p["id"] + " order " + str(p["order"]) for p in payments])
server.shutdown()`,
      run: "cpython",
      output: { kind: "text", text: "1. POST without a key, first response lost\n  attempt 1: RemoteDisconnected, retrying\n  attempt 2: 201 {'id': 'pay-2', 'order': 42, 'amount': 100}\n   payments stored: 2\n2. POST with Idempotency-Key, first response lost\n  attempt 1: RemoteDisconnected, retrying\n  attempt 2: 201 {'id': 'pay-3', 'order': 43, 'amount': 50}\n   payments stored: 3\n3. Same key, different body\n  attempt 1: 422 {'error': 'Idempotency-Key reused with a different body'}\nfinal: ['pay-1 order 42', 'pay-2 order 42', 'pay-3 order 43']" },
      walkthrough: [
        { lines: [4, 5], md: "Server state: the payments table, the key store (`key -> fingerprint, status, response`), and a switch that drops the next response to imitate a connection failure **after** the work is done." },
        { lines: [11, 18], md: "Key lookup first. A known key with the same body fingerprint replays the stored response; with a different body it is refused with **422**." },
        { lines: [19, 22], md: "A new request does the work and, if it carried a key, stores key and result together. (A real server writes both in one transaction.)" },
        { lines: [23, 26], md: "The failure injection: the payment exists, but the handler returns without answering, so the client's connection is closed with no response." },
        { lines: [39, 51], md: "A client that retries on connection errors (`OSError`), up to three attempts. `HTTPError` is caught first because it is also an `OSError` but means the server did answer." },
        { lines: [53, 56], md: "Scenario 1: the naive retry of a key-less POST creates a **second** payment for order 42." },
        { lines: [57, 60], md: "Scenario 2: the retry carries the same key, so the server replays `201 pay-3` and the count only grows by one." },
        { lines: [61, 63], md: "Scenario 3: reusing the key for different data is rejected, and the final list shows the duplicate from scenario 1 only." },
      ],
    },
    {
      title: "Client pattern with requests: one key per operation",
      lang: "python",
      code: `import uuid, requests

key = str(uuid.uuid4())                       # once per logical payment
for attempt in range(3):
    try:
        r = requests.post("https://api.example.test/payments",
                          json={"order": 43, "amount": 50},
                          headers={"Idempotency-Key": key}, timeout=10)
        break
    except (requests.ConnectionError, requests.Timeout):
        continue                              # same key on every retry`,
      run: "none",
      outputNote: "Illustrative: `api.example.test` is a reserved example host and `requests` is a third-party package. Whether a provider accepts `Idempotency-Key`, and for how long it keeps keys, is defined in that provider's documentation. Combine with backoff between attempts (see the retries note).",
      walkthrough: [
        { lines: [3, 3], md: "The key is created **outside** the retry loop: a new key per attempt would defeat the purpose." },
        { lines: [6, 9], md: "The same body and the same key are sent on every attempt." },
        { lines: [10, 11], md: "Only connection errors and timeouts are retried here; a 4xx answer is a real answer and is not retried blindly." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Generating a new key on each retry",
      wrong: { lang: "python", code: "for attempt in range(3):\n    headers = {\"Idempotency-Key\": str(uuid.uuid4())}\n    post(url, body, headers)" },
      right: { lang: "python", code: "headers = {\"Idempotency-Key\": str(uuid.uuid4())}\nfor attempt in range(3):\n    post(url, body, headers)" },
      why: "The server recognises a retry only by the key. A fresh key makes every attempt look like a new operation, so duplicates come back.",
    },
    {
      title: "Retrying every failed POST automatically",
      wrong: { md: "An HTTP client configured to retry all methods on timeout, including POST without a key." },
      right: { md: "Retry automatically only idempotent methods (GET, HEAD, PUT, DELETE, OPTIONS) or requests that carry an idempotency key." },
      why: "A timeout does not tell you whether the server did the work; repeating a non-idempotent request can repeat its effect.",
    },
    {
      title: "Thinking DELETE is not idempotent because the second call returns 404",
      wrong: { md: "\"The first DELETE returned 204 and the second 404, so DELETE is not idempotent.\"" },
      right: { md: "Idempotency is about the server state: after one or two DELETEs the order is gone either way." },
      why: "RFC 9110 defines idempotency by the intended effect on the server, not by identical responses.",
    },
  ],
  whenToUse: [
    "Any create or charge operation (payments, orders, emails, tickets) that a client may need to retry after a timeout.",
    "Pipelines that write to an API and must be safe to re-run after a partial failure.",
    "Designing a new API: accept an idempotency key on POST, or let clients PUT to an id they choose.",
  ],
  whenNotToUse: [
    "Safe reads (GET) do not need a key: they are already idempotent.",
    "Do not use a key to merge *different* operations (for example \"one key per customer\"): a key identifies one logical operation, and reusing it for new data is an error.",
  ],
  interview: [
    { q: "Which HTTP methods are idempotent?", a: "Per RFC 9110: GET, HEAD, OPTIONS and TRACE (the safe methods) plus PUT and DELETE. POST and PATCH are not idempotent by definition.", level: "Beginner" },
    { q: "A POST timed out. Should the client retry?", a: "Only if the retry is harmless. The server may have completed the work before the connection broke. If the API supports an idempotency key, retry with the same key; otherwise check whether the resource was created (for example by a client reference) before creating it again.", level: "Intermediate" },
    { q: "How would you implement Idempotency-Key on the server?", a: "Store the key with a fingerprint of the request and the final response, in the same transaction as the side effect (or as a unique column on the created row). On a repeat with the same fingerprint, return the stored response; with a different fingerprint, reject (422 or 409); while the first request is in progress, return 409. Expire keys after a documented period.", level: "Advanced" },
    { q: "Is idempotency the same as exactly-once delivery?", a: "No. Networks give at-most-once or at-least-once delivery. Idempotent processing makes at-least-once delivery behave like exactly-once *effects*, because duplicates do no further harm.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "day:e102", label: "Daily lesson (engineer day 102): HTTP methods and idempotency", href: "/daily/engineer/day/102" },
    { entryId: "day:e107", label: "Daily lesson (engineer day 107): Rate limits, retries, idempotent retries", href: "/daily/engineer/day/107" },
    { entryId: "note:etl-idempotency", label: "Theory note: idempotent ETL loads", href: "/notes/etl-idempotency" },
    { entryId: "note:etl-retries", label: "Theory note: retry mechanisms", href: "/notes/etl-retries" },
  ],
  practice: [
    { kind: "python-exercise", ref: "idempotent-upsert", href: "/practice/python/idempotent-upsert", label: "Idempotent upsert into a dict table" },
    { kind: "python-exercise", ref: "idempotent-batch-ledger", href: "/practice/python/idempotent-batch-ledger", label: "Idempotent batch loads with a content ledger" },
    { kind: "python-exercise", ref: "retry-with-backoff", href: "/practice/python/retry-with-backoff", label: "Retry with exponential backoff" },
    { kind: "daily", ref: "e107", href: "/daily/engineer/day/107", label: "Day 107: Rate limits and retries" },
  ],
  revision: [
    "Idempotent = same effect once or many times. Safe = no state change requested.",
    "Idempotent: GET, HEAD, OPTIONS, TRACE, PUT, DELETE. Not: POST, PATCH.",
    "Idempotency-Key: one key per logical operation, same key on retries; server replays the stored result.",
    "Same key + different body: refuse (422 per the draft; some APIs 409). In-flight duplicate: 409.",
    "Store the key and the side effect atomically.",
  ],
  keyTerms: [
    { term: "Idempotency key", md: "A client-generated unique value that identifies one logical operation across retries." },
    { term: "Request fingerprint", md: "A hash of the request body (and relevant fields) stored with the key to detect misuse." },
    { term: "At-least-once", md: "Delivery that may repeat; combined with idempotent processing it yields exactly-once effects." },
  ],
  references: [
    "RFC 9110 (HTTP Semantics): §9.2.1 Safe Methods, §9.2.2 Idempotent Methods",
    "IETF HTTPAPI working group Internet-Draft: The Idempotency-Key HTTP Header Field (work in progress)",
    "RFC 5789 (PATCH Method for HTTP)",
  ],
});
