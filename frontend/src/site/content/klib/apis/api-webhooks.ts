import { defineConceptNote } from "../../../lib/klib/types";

/** C2 (klib stage 2). Gap note: webhooks (push delivery), HMAC signatures, retries, replay protection and idempotent receivers. */
export default defineConceptNote({
  version: 1,
  id: "api-webhooks",
  subject: "apis",
  category: "Integration patterns",
  title: "Webhooks: push delivery, HMAC signatures, retries and replay protection",
  difficulty: "Intermediate",
  summary: "A webhook is an HTTP POST the provider sends to your URL when an event happens; the receiver verifies an HMAC signature over the raw body, rejects stale timestamps, ignores duplicate event ids and answers 2xx quickly.",
  keywords: ["webhook", "webhooks", "callback url", "hmac", "hmac-sha256", "signature verification", "replay attack", "event id", "at-least-once", "push", "compare_digest", "shared secret"],
  tags: ["webhooks", "hmac", "security", "event-driven", "idempotency"],
  estMinutes: 18,
  topics: ["api-webhooks"],
  prerequisites: ["klib:api-request-bodies", "klib:api-status-codes", "klib:api-idempotency"],
  related: ["klib:api-authentication", "klib:api-retries-rate-limits", "klib:api-headers", "klib:api-oauth2"],
  status: "published",
  covers: { tags: ["webhooks", "hmac", "signature verification"], notes: ["etl-streaming-fundamentals", "etl-idempotency", "etl-error-handling"] },

  learn: [
    "How webhooks invert the usual direction: the provider calls you when an event happens, instead of you polling.",
    "How an HMAC-SHA256 signature over the raw body proves the request came from the provider and was not changed.",
    "How a signed timestamp and an event-id store stop replayed and duplicate deliveries.",
    "Why the receiver should answer 2xx fast and do the real work asynchronously.",
  ],
  definition:
    "A **webhook** is a user-registered HTTP endpoint that a provider calls, usually with `POST` and a JSON body, whenever an event of interest occurs (an order is paid, a file lands, a job finishes). Delivery is typically **at least once**: the provider retries until your endpoint answers with a 2xx status, so the same event can arrive more than once. Because the URL is reachable from the internet, each request carries a **signature**, commonly an HMAC (RFC 2104) of the body computed with a secret shared between provider and receiver.",
  why:
    "Polling an API every minute to ask \"anything new?\" wastes requests, hits rate limits and still reacts late. Webhooks deliver the change when it happens. The cost moves to the receiver: anyone who learns the URL can post fake events, an attacker can re-send a captured genuine request, and the provider's retries produce duplicates. A pipeline that ingests webhooks must therefore verify, deduplicate and acknowledge correctly, or it will load forged or double-counted data.",
  analogy:
    "Instead of phoning the post office every hour to ask whether a parcel has arrived (polling), you give them your address and they deliver it (webhook). You still check the courier's seal (signature) and the date on the delivery slip (timestamp), and if the same parcel number turns up twice, you sign for it but do not unpack it again (event-id dedup).",
  howItWorks: [
    {
      heading: "Registration and delivery",
      blocks: [
        { type: "steps", items: [
          { title: "Register", md: "You give the provider an HTTPS URL and choose event types; the provider gives you a signing secret (store it like a password)." },
          { title: "Event happens", md: "The provider builds a JSON body with an **event id**, a type and the data, signs it, and `POST`s it to your URL." },
          { title: "Receive", md: "Your endpoint verifies the request, records the event, and answers **2xx** quickly." },
          { title: "Retry", md: "No response, a timeout or a non-2xx status makes the provider retry later, usually with growing delays, for a limited period." },
        ] },
        { type: "callout", tone: "tip", title: "Header names vary", md: "Providers name their signature, timestamp and id headers differently and may sign slightly different strings. Always follow the provider's documentation; the example below uses its own `X-Webhook-*` names." },
      ],
    },
    {
      heading: "Signature: HMAC over the raw bytes",
      blocks: [
        { type: "prose", md: "The sender computes `HMAC-SHA256(secret, timestamp + \".\" + raw_body)` and sends the hex digest in a header. The receiver recomputes it over the **exact bytes it received**, before parsing JSON, and compares the two with a **constant-time** comparison (`hmac.compare_digest`). A match proves the sender knew the secret and that neither body nor timestamp changed." },
        { type: "callout", tone: "warning", title: "Do not re-serialise before verifying", md: "`json.dumps(json.loads(body))` can change spacing, key order or number formatting, so the HMAC will not match. Verify the raw bytes, then parse." },
      ],
    },
    {
      heading: "Replays and duplicates",
      blocks: [
        { type: "bullets", items: [
          "**Replay**: an attacker re-sends a captured, validly signed request. Because the timestamp is inside the signed string, the receiver can reject requests older than a tolerance window (a few minutes).",
          "**Duplicate**: the provider itself re-delivers an event (your 2xx was lost, or it timed out). Store processed **event ids** and acknowledge a repeat with 2xx without processing it again: the receiver becomes idempotent.",
          "Out of order: retries mean events can arrive in a different order than they happened; use the event's own timestamp or version, not arrival order.",
        ] },
      ],
    },
    {
      heading: "Respond fast, work later",
      blocks: [
        { type: "prose", md: "Verify, persist the raw event (or put it on a queue), and return `2xx` immediately; transform and load in a background worker. Slow handlers cause provider timeouts, which cause retries, which cause duplicates. Return `4xx` for requests you will never accept (bad signature) and `5xx` only when you want the provider to retry." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "sequence",
        title: "Webhook delivery with a lost acknowledgement and a retry",
        desc: "The provider posts a signed event; the receiver verifies, stores and processes it, but the 204 is lost; the provider retries the same event id, and the receiver recognises it and acknowledges without processing again.",
        provenance: "conceptual",
        lanes: [
          { id: "provider", label: "Provider" },
          { id: "receiver", label: "Your webhook endpoint" },
          { id: "store", label: "Event store / queue" },
        ],
        nodes: [
          { id: "provider", label: "Provider", sub: "signs with shared secret", lane: "provider", shape: "service" },
          { id: "receiver", label: "Webhook endpoint", sub: "verify, dedup, ack", lane: "receiver", shape: "service" },
          { id: "store", label: "Event store", sub: "processed event ids", lane: "store", shape: "db" },
        ],
        edges: [
          { id: "d1", from: "provider", to: "receiver", label: "POST event evt_1 + timestamp + signature", kind: "message" },
          { id: "v1", from: "receiver", to: "store", label: "signature OK, fresh: save evt_1", kind: "message", tone: "result" },
          { id: "a1", from: "receiver", to: "provider", label: "204 (lost on the network)", kind: "return", style: "dashed", tone: "warning" },
          { id: "d2", from: "provider", to: "receiver", label: "retry: same evt_1", kind: "message" },
          { id: "v2", from: "receiver", to: "store", label: "evt_1 already seen", kind: "message" },
          { id: "a2", from: "receiver", to: "provider", label: "200, not processed again", kind: "return", tone: "result" },
        ],
        steps: [
          { label: "Signed delivery", show: ["provider", "receiver", "store", "d1"] },
          { label: "Verify signature and timestamp, record the event", show: ["v1"] },
          { label: "The acknowledgement is lost", show: ["a1"] },
          { label: "Provider retries the same event", show: ["d2"] },
          { label: "Receiver sees a duplicate id and only acknowledges", show: ["v2", "a2"] },
        ],
      },
    },
    {
      type: "comparison",
      title: "Polling vs webhooks",
      columns: [{ title: "Polling" }, { title: "Webhooks", tone: "result" }],
      rows: [
        { label: "Who starts the request", cells: ["you, on a schedule", "the provider, on each event"] },
        { label: "Latency", cells: ["up to one polling interval", "close to event time"] },
        { label: "Wasted requests", cells: ["many empty polls", "none when nothing happens"] },
        { label: "You must run", cells: ["a scheduler", "a public HTTPS endpoint"] },
        { label: "Security work", cells: ["outbound auth only", "verify signatures, replay window, dedup"], verdict: "neutral" },
        { label: "Missed events", cells: ["next poll catches up", "rely on retries; reconcile with a periodic poll"] },
      ],
    },
  ],
  examples: [
    {
      title: "A real webhook receiver: HMAC check, replay window, duplicate ids",
      lang: "python",
      code: String.raw`import hashlib, hmac, json, threading, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, HTTPServer

SECRET = b"whsec-demo-not-a-real-secret"
NOW = 1_700_000_000   # injected clock (Unix seconds), fixed so the output repeats
TOLERANCE = 300       # accept timestamps within 5 minutes
seen, processed = set(), []

def sign(ts, body):
    return "sha256=" + hmac.new(SECRET, ts.encode() + b"." + body, hashlib.sha256).hexdigest()

class Receiver(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"]))
        ts = self.headers.get("X-Webhook-Timestamp", "")
        if not hmac.compare_digest(sign(ts, body), self.headers.get("X-Webhook-Signature", "")):
            return self.ack(401)
        if not ts.isdigit() or abs(NOW - int(ts)) > TOLERANCE:
            return self.ack(400)
        event_id = self.headers["X-Webhook-Id"]
        if event_id in seen:
            return self.ack(200)
        seen.add(event_id)
        processed.append(json.loads(body)["type"])
        self.ack(204)
    def ack(self, code):
        self.send_response(code)
        self.send_header("Content-Length", "0")
        self.end_headers()

server = HTTPServer(("127.0.0.1", 0), Receiver)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/hooks/orders"

def deliver(label, event_id, ts, body, signature=None):
    headers = {"Content-Type": "application/json", "X-Webhook-Id": event_id,
               "X-Webhook-Timestamp": ts, "X-Webhook-Signature": signature or sign(ts, body)}
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            status = r.status
    except urllib.error.HTTPError as e:
        status = e.code
    print(f"{label:22} -> {status}")

paid = json.dumps({"id": "evt_1", "type": "order.paid", "order": 42}).encode()
deliver("genuine delivery", "evt_1", str(NOW - 2), paid)
deliver("provider retry", "evt_1", str(NOW - 2), paid)
forged = paid.replace(b"42", b"43")
deliver("tampered body", "evt_9", str(NOW), forged, signature=sign(str(NOW), paid))
deliver("wrong secret", "evt_8", str(NOW), paid, signature="sha256=" + "0" * 64)
deliver("replay from 1 h ago", "evt_7", str(NOW - 3600), paid)
refund = json.dumps({"id": "evt_2", "type": "order.refunded", "order": 42}).encode()
deliver("second event", "evt_2", str(NOW), refund)
print("processed:", processed)
server.shutdown()`,
      run: "cpython",
      output: { kind: "text", text: "genuine delivery       -> 204\nprovider retry         -> 200\ntampered body          -> 401\nwrong secret           -> 401\nreplay from 1 h ago    -> 400\nsecond event           -> 204\nprocessed: ['order.paid', 'order.refunded']" },
      walkthrough: [
        { lines: [4, 7], md: "The shared secret, an **injected clock** (a fixed Unix time, so the replay check gives the same result on every run; real code uses `time.time()`), the tolerance window, and the store of seen event ids." },
        { lines: [9, 10], md: "The signed string is `timestamp + \".\" + raw body`, so neither part can be changed without breaking the HMAC-SHA256." },
        { lines: [16, 19], md: "Read the raw bytes and verify **before** parsing. `hmac.compare_digest` takes the same time however many leading characters match, so an attacker cannot guess the signature byte by byte from response timings. Bad signature: **401**." },
        { lines: [20, 21], md: "The timestamp is trusted only because it is signed. Outside the window it is a replay: **400**, and the provider should not retry it." },
        { lines: [22, 27], md: "Dedup by event id: a repeat is acknowledged with **200** but not processed. A new event is recorded and acknowledged with **204**. In production the id store is a database table with a unique key, written in the same transaction as the event." },
        { lines: [37, 46], md: "The sender side: it signs the timestamp and body with the same secret and posts JSON with the three headers." },
        { lines: [48, 57], md: "Six deliveries: genuine, a retry of the same id, a body changed after signing, a guessed signature, a validly signed but hour-old request, and a second genuine event. Only two events are processed." },
      ],
    },
    {
      title: "The same verification in a web framework (sketch)",
      lang: "python",
      code: `@app.post("/hooks/orders")
async def orders_hook(request):
    body = await request.body()                     # raw bytes, not parsed JSON
    ts = request.headers["X-Webhook-Timestamp"]
    if not hmac.compare_digest(sign(ts, body), request.headers["X-Webhook-Signature"]):
        return Response(status_code=401)
    if abs(time.time() - int(ts)) > 300:
        return Response(status_code=400)
    await queue.put(body)                           # persist, process in a worker
    return Response(status_code=202)`,
      run: "none",
      outputNote: "Illustrative: framework-style pseudocode (`app`, `Response` and `queue` are placeholders, not a specific library's API). It shows the order of operations: raw body, constant-time signature check, replay window, enqueue, fast 2xx.",
      walkthrough: [
        { lines: [3, 3], md: "Take the raw body bytes; parsing first would break the signature check." },
        { lines: [5, 8], md: "Signature first, then the timestamp window, exactly as in the executed example." },
        { lines: [9, 10], md: "Hand the event to a queue and answer `202 Accepted` at once; dedup and loading happen in the worker." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Comparing signatures with ==",
      wrong: { lang: "python", code: "if expected == received:\n    process(body)" },
      right: { lang: "python", code: "if hmac.compare_digest(expected, received):\n    process(body)" },
      why: "`==` can stop at the first differing character, so timing reveals how much of a guess is right. `hmac.compare_digest` is designed to avoid that timing leak.",
    },
    {
      title: "Processing every delivery",
      wrong: { md: "Inserting a row for each webhook request received." },
      right: { md: "Insert with the event id as a unique key (or check a processed-ids table) and acknowledge duplicates without reprocessing." },
      why: "Delivery is at least once: retries after a lost acknowledgement or a timeout re-send the same event, which would double-count revenue or orders.",
    },
    {
      title: "Doing the heavy work before answering",
      wrong: { md: "Calling three other APIs and loading the warehouse inside the webhook handler, then returning 200." },
      right: { md: "Verify, persist or enqueue, return 2xx, and process in a background worker." },
      why: "Slow responses hit the provider's timeout, which triggers retries and duplicates, and may get your endpoint disabled.",
    },
    {
      title: "Trusting an unsigned or unchecked timestamp",
      wrong: { md: "Verifying the HMAC over the body only, and reading the timestamp from an unsigned header." },
      right: { md: "Include the timestamp in the signed string (or use the scheme the provider defines) and enforce a tolerance window." },
      why: "If the timestamp is not covered by the signature, an attacker can replay an old request with a fresh timestamp.",
    },
  ],
  whenToUse: [
    "You need to react to events in another system soon after they happen (payments, form submissions, file arrivals, CI results).",
    "Polling would waste most requests because events are rare, or would hit rate limits.",
    "The provider offers webhooks with signatures and retries, and you can run a public HTTPS endpoint.",
  ],
  whenNotToUse: [
    "You cannot expose a public endpoint (strict network rules, laptop-only jobs): poll instead, or use a managed queue the provider can publish to.",
    "You need a complete, ordered history: webhooks can arrive late, out of order or not at all after retries run out; reconcile with a periodic full or incremental pull.",
  ],
  interview: [
    { q: "How do you verify that a webhook really came from the provider?", a: "Recompute the HMAC (for example HMAC-SHA256) of the signed string, usually timestamp plus raw body, with the shared secret, and compare it with the signature header using a constant-time comparison. Do it on the raw bytes before parsing. Serve the endpoint over HTTPS.", level: "Intermediate" },
    { q: "What stops a replay attack on a webhook endpoint?", a: "A timestamp covered by the signature plus a tolerance window (reject anything older than a few minutes), and a store of processed event ids so a replay inside the window is not processed twice.", level: "Intermediate" },
    { q: "Why must a webhook receiver be idempotent?", a: "Providers deliver at least once and retry when they do not get a 2xx in time, so the same event can arrive several times. Deduplicating by event id makes repeated deliveries harmless.", level: "Beginner" },
    { q: "What status code should a webhook handler return?", a: "A 2xx as soon as the event is verified and safely stored (200, 202 or 204). Return 4xx for requests you will never accept, such as a bad signature, and 5xx only when you want the provider to retry because you could not store the event.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "day:e107", label: "Daily lesson (engineer day 107): Rate limits and retries, idempotent retries", href: "/daily/engineer/day/107" },
    { entryId: "day:e108", label: "Daily lesson (engineer day 108): Error handling for APIs, dead-letter records", href: "/daily/engineer/day/108" },
    { entryId: "note:etl-idempotency", label: "Theory note: idempotency in ETL", href: "/notes/etl-idempotency" },
    { entryId: "note:etl-streaming-fundamentals", label: "Theory note: streaming fundamentals (events, at-least-once)", href: "/notes/etl-streaming-fundamentals" },
  ],
  practice: [
    { kind: "python-exercise", ref: "retry-with-dead-letter-queue", href: "/practice/python/retry-with-dead-letter-queue", label: "Message processor with retries and a DLQ" },
    { kind: "python-exercise", ref: "idempotent-upsert", href: "/practice/python/idempotent-upsert", label: "Idempotent upsert into a dict table" },
    { kind: "daily", ref: "e108", href: "/daily/engineer/day/108", label: "Day 108: Error handling for APIs" },
  ],
  revision: [
    "Webhook = provider POSTs to your URL on each event; delivery is at least once.",
    "Verify HMAC-SHA256 over timestamp + raw body with `hmac.compare_digest`, before parsing.",
    "Reject timestamps outside a short window (replay); dedup by event id (retries).",
    "Persist or enqueue, answer 2xx fast, process later. 4xx = never retry, 5xx = please retry.",
  ],
  keyTerms: [
    { term: "HMAC", md: "Hash-based Message Authentication Code (RFC 2104): a keyed hash proving integrity and knowledge of a shared secret." },
    { term: "At-least-once delivery", md: "Every event is delivered one or more times; duplicates are possible, loss is retried." },
    { term: "Replay attack", md: "Re-sending a captured valid request to make the receiver act on it again." },
  ],
  references: [
    "RFC 2104 (HMAC: Keyed-Hashing for Message Authentication)",
    "FIPS 180-4 (Secure Hash Standard, SHA-256)",
    "RFC 9110 (HTTP Semantics): POST, 2xx/4xx/5xx status classes",
    "Python documentation: hmac.compare_digest",
  ],
});
