import { defineConceptNote } from "../../../lib/klib/types";

/** C2 (klib stage 2). Visual entry note; long-form theory lives in Daily e103, e107 and e108 (linked, not copied). */
export default defineConceptNote({
  version: 1,
  id: "api-retries-rate-limits",
  subject: "apis",
  category: "Reliability",
  title: "Timeouts, retries, backoff and rate limits",
  difficulty: "Intermediate",
  summary: "Every API call needs a timeout; transient failures (timeouts, 429, 502-504) are retried a bounded number of times with exponential backoff and jitter, honouring Retry-After, and only when repeating the request is safe.",
  keywords: ["retry", "timeout", "connect timeout", "read timeout", "exponential backoff", "jitter", "full jitter", "retry-after", "429", "503", "rate limit", "thundering herd"],
  tags: ["retries", "timeouts", "rate-limiting", "backoff", "reliability"],
  estMinutes: 16,
  topics: ["api-rate-limiting", "api-retries-and-timeouts", "api-error-handling"],
  prerequisites: ["klib:api-status-codes", "klib:api-http-fundamentals"],
  related: ["klib:api-idempotency", "klib:api-pagination", "klib:api-request-response-lifecycle", "note:etl-retries", "note:etl-error-handling"],
  status: "published",
  covers: { tags: ["retries", "exponential backoff", "429 handling", "sliding-window rate limit", "rate limit"], notes: ["etl-retries", "python-api-integration", "etl-error-handling"] },

  learn: [
    "Why every call needs a timeout, and the difference between a connect timeout and a read timeout.",
    "Which failures are worth retrying (timeouts, 429, 502, 503, 504) and which are not (400, 401, 403, 404, 422).",
    "How exponential backoff with full jitter and a cap is computed, and why `Retry-After` wins when present.",
    "Why only idempotent requests (or requests with an idempotency key) may be retried blindly.",
  ],
  definition:
    "A **timeout** bounds how long a client waits for a connection or a response. A **retry** repeats a failed request; **exponential backoff** makes the wait grow (`base * 2^attempt`, capped), and **jitter** randomises it so many clients do not retry in lockstep. A **rate limit** is the server's cap on requests per period; when it is exceeded the server answers **429 Too Many Requests** (RFC 6585), optionally with **Retry-After** (RFC 9110), which gives a number of seconds or an HTTP-date.",
  why:
    "Networks drop packets, servers restart and providers throttle. A call without a timeout can hang a pipeline forever; a call without retries fails a whole run because of one brief blip; a call with naive retries (immediate, unlimited, all clients at once) turns a small outage into a self-inflicted overload. Correct timeouts and bounded, jittered retries make extraction resilient while staying polite to the API.",
  analogy:
    "Calling a busy help line: you hang up if nobody answers within a minute (timeout), you call back later rather than redialling instantly (backoff), you pick a slightly random time so you do not collide with everyone else who was cut off (jitter), and if the recording says \"call back in 10 minutes\" you do exactly that (Retry-After). You give up after a few attempts and escalate.",
  howItWorks: [
    {
      heading: "Timeouts: connect vs read",
      blocks: [
        { type: "bullets", items: [
          "**Connect timeout**: how long to wait to establish the TCP (and TLS) connection. Short, because a healthy server accepts quickly.",
          "**Read timeout**: how long to wait for the server to send data once connected. Longer, sized to the slowest legitimate response.",
          "In `requests` the tuple `timeout=(connect, read)` sets both; in `urllib.request.urlopen(..., timeout=s)` one value applies to the connection attempt and to each blocking read.",
        ] },
        { type: "callout", tone: "warning", title: "No timeout is a bug", md: "Without a timeout most clients wait indefinitely on a stalled connection. A read timeout is not a total-time limit either: a server that trickles bytes can keep resetting it, so long jobs also need an overall deadline." },
      ],
    },
    {
      heading: "What to retry",
      blocks: [
        { type: "table", columns: ["Failure", "Retry?", "Why"], rows: [
          ["Connection error, timeout", "Yes, if the request is idempotent", "Transient; but the server may have processed a POST before the reply was lost."],
          ["429 Too Many Requests", "Yes, after Retry-After or backoff", "You exceeded a rate limit; slow down."],
          ["503 Service Unavailable", "Yes, after Retry-After or backoff", "Temporary overload or maintenance."],
          ["502 / 504 gateway errors", "Usually yes (idempotent only)", "A proxy could not reach or wait for the origin."],
          ["500 Internal Server Error", "Sometimes, few attempts", "May be a bug that fails every time."],
          ["400, 401, 403, 404, 409, 422", "No", "The request itself is wrong; repeating it gives the same answer."],
        ] },
        { type: "callout", tone: "definition", title: "Idempotency decides", md: "GET, HEAD, PUT and DELETE are idempotent (RFC 9110), so repeating them is safe. A POST that timed out may already have created the order: retry it only with an idempotency key the server deduplicates on." },
      ],
    },
    {
      heading: "Backoff, jitter and Retry-After",
      blocks: [
        { type: "steps", items: [
          { title: "Exponential ceiling", md: "`ceiling = min(cap, base * 2 ** attempt)`: 0.5 s, 1 s, 2 s, 4 s, 8 s, 8 s ... with base 0.5 and cap 8." },
          { title: "Full jitter", md: "`wait = random.uniform(0, ceiling)`: clients that failed together spread their retries out instead of returning as one wave (the thundering herd)." },
          { title: "Retry-After wins", md: "If the response carries `Retry-After`, wait that long: seconds (`120`) or an HTTP-date (`Wed, 21 Oct 2026 07:28:00 GMT`). The server knows its own recovery time.", tone: "result" },
          { title: "Bound it", md: "Stop after a maximum number of attempts or a total deadline, then fail loudly or send the item to a dead-letter store." },
        ] },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "sequence",
        title: "A client recovering from 429 and 503",
        desc: "The first request gets 429 with Retry-After: 2, so the client waits 2 seconds. The second gets 503 without Retry-After, so the client waits a jittered backoff. The third succeeds with 200.",
        provenance: "conceptual",
        lanes: [
          { id: "client", label: "Client" },
          { id: "api", label: "API" },
        ],
        nodes: [
          { id: "client", label: "Client", sub: "retry loop", lane: "client", shape: "actor" },
          { id: "api", label: "API", sub: "rate limited", lane: "api", shape: "service" },
        ],
        edges: [
          { id: "r1", from: "client", to: "api", label: "GET /orders (attempt 1)", kind: "message" },
          { id: "a1", from: "api", to: "client", label: "429 Too Many Requests, Retry-After: 2", kind: "return", tone: "warning" },
          { id: "w1", from: "client", to: "client", label: "wait 2 s (Retry-After)", kind: "async", style: "dashed" },
          { id: "r2", from: "client", to: "api", label: "GET /orders (attempt 2)", kind: "message" },
          { id: "a2", from: "api", to: "client", label: "503 Service Unavailable", kind: "return", tone: "warning" },
          { id: "w2", from: "client", to: "client", label: "wait uniform(0, 1 s) (full jitter)", kind: "async", style: "dashed" },
          { id: "r3", from: "client", to: "api", label: "GET /orders (attempt 3)", kind: "message" },
          { id: "a3", from: "api", to: "client", label: "200 OK", kind: "return", tone: "result" },
        ],
        steps: [
          { label: "Rate limited: 429 with Retry-After", show: ["client", "api", "r1", "a1"] },
          { label: "Wait exactly what the server asked", show: ["w1"] },
          { label: "Temporary failure without a hint", show: ["r2", "a2"] },
          { label: "Wait a jittered exponential backoff", show: ["w2"] },
          { label: "Success", show: ["r3", "a3"] },
        ],
      },
    },
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "Should this failed request be retried?",
        desc: "Retry only when the request is safe to repeat, the failure is transient, and attempts remain; the wait comes from Retry-After or jittered backoff. Otherwise fail or dead-letter.",
        provenance: "conceptual",
        direction: "down",
        nodes: [
          { id: "fail", label: "Request failed", shape: "pill", tone: "warning" },
          { id: "idem", label: "Idempotent or has Idempotency-Key?", shape: "diamond" },
          { id: "transient", label: "Timeout, 429, 502, 503, 504?", shape: "diamond" },
          { id: "left", label: "Attempts or deadline left?", shape: "diamond" },
          { id: "wait", label: "Wait: Retry-After, else jittered backoff", tone: "definition" },
          { id: "retry", label: "Send again", tone: "result" },
          { id: "stop", label: "Fail loudly / dead-letter", tone: "warning" },
        ],
        edges: [
          { from: "fail", to: "idem" },
          { from: "idem", to: "transient", label: "yes" },
          { from: "idem", to: "stop", label: "no" },
          { from: "transient", to: "left", label: "yes" },
          { from: "transient", to: "stop", label: "no" },
          { from: "left", to: "wait", label: "yes" },
          { from: "left", to: "stop", label: "no" },
          { from: "wait", to: "retry" },
        ],
      },
    },
  ],
  interactive: [{ widget: "api-retry-backoff", caption: "Change base, cap and jitter and watch how retry waits spread out across many clients." }],
  examples: [
    {
      title: "A real retry loop against a server that answers 429, then 503, then 200",
      lang: "python",
      code: String.raw`import json, random, threading, urllib.error, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer

script = [(429, {"Retry-After": "2"}), (503, {}), (200, {})]
calls = []

class Flaky(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_GET(self):
        status, headers = script[min(len(calls), len(script) - 1)]
        calls.append(status)
        body = json.dumps({"ok": status == 200}).encode()
        self.send_response(status)
        for name, value in headers.items():
            self.send_header(name, value)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

RETRYABLE = {429, 502, 503, 504}

def get_with_retries(url, sleep, rng, attempts=5, base=0.5, cap=8.0):
    for attempt in range(attempts):
        try:
            with urllib.request.urlopen(url, timeout=5) as r:
                return r.status, json.loads(r.read())
        except urllib.error.HTTPError as err:
            if err.code not in RETRYABLE or attempt == attempts - 1:
                raise
            header = err.headers.get("Retry-After")
            if header is not None and header.isdigit():
                wait = float(header)
            else:
                wait = rng.uniform(0, min(cap, base * 2 ** attempt))
            source = "Retry-After" if header else "full jitter"
            print(f"attempt {attempt + 1}: {err.code}, wait {wait:.2f}s ({source})")
            sleep(wait)

server = HTTPServer(("127.0.0.1", 0), Flaky)
threading.Thread(target=server.serve_forever, daemon=True).start()
waits = []
url = "http://127.0.0.1:%d/orders" % server.server_port
status, payload = get_with_retries(url, waits.append, random.Random(7))
server.shutdown()
print("final:", status, payload)
print("server saw:", calls, "| total wait:", round(sum(waits), 2))`,
      run: "cpython",
      output: { kind: "text", text: "attempt 1: 429, wait 2.00s (Retry-After)\nattempt 2: 503, wait 0.32s (full jitter)\nfinal: 200 {'ok': True}\nserver saw: [429, 503, 200] | total wait: 2.32" },
      walkthrough: [
        { lines: [4, 20], md: "A scripted local server: the first call gets 429 with `Retry-After: 2`, the second 503 with no hint, every later call 200. `calls` records what the server actually saw." },
        { lines: [22, 22], md: "Only transient statuses are retryable. A 400 or 404 is re-raised at once." },
        { lines: [24, 28], md: "Every attempt has a timeout. A real client would also catch `urllib.error.URLError` and `TimeoutError` here and retry them for idempotent requests." },
        { lines: [30, 31], md: "Give up on non-retryable codes or when the attempts are used up, so the caller sees the real error." },
        { lines: [32, 36], md: "Prefer `Retry-After` (seconds form here); otherwise full jitter: a random wait between 0 and the capped exponential ceiling." },
        { lines: [37, 39], md: "`sleep` is injected: the demo passes `waits.append`, so it records the waits instead of really sleeping, and `random.Random(7)` makes the jitter repeatable." },
        { lines: [41, 48], md: "Three real HTTP requests reach the server; the client waits 2 s as asked, then a jittered value below 1 s, then succeeds." },
      ],
    },
    {
      title: "Parsing Retry-After (seconds or HTTP-date) and a full-jitter schedule",
      lang: "python",
      code: String.raw`import random
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

def retry_after_seconds(value, now):
    value = value.strip()
    if value.isdigit():
        return int(value)
    when = parsedate_to_datetime(value)
    return max(0, int((when - now).total_seconds()))

now = datetime(2026, 10, 21, 7, 27, 0, tzinfo=timezone.utc)
print(retry_after_seconds("120", now))
print(retry_after_seconds("Wed, 21 Oct 2026 07:28:00 GMT", now))
print(retry_after_seconds("Wed, 21 Oct 2026 07:20:00 GMT", now))

rng = random.Random(7)
for attempt in range(5):
    ceiling = min(8.0, 0.5 * 2 ** attempt)
    wait = rng.uniform(0, ceiling)
    print(f"attempt {attempt}: ceiling {ceiling:4.1f}s, full-jitter wait {wait:.2f}s")`,
      run: "cpython",
      output: { kind: "text", text: "120\n60\n0\nattempt 0: ceiling  0.5s, full-jitter wait 0.16s\nattempt 1: ceiling  1.0s, full-jitter wait 0.15s\nattempt 2: ceiling  2.0s, full-jitter wait 1.30s\nattempt 3: ceiling  4.0s, full-jitter wait 0.29s\nattempt 4: ceiling  8.0s, full-jitter wait 4.29s" },
      walkthrough: [
        { lines: [5, 10], md: "RFC 9110 allows `Retry-After` as delay-seconds or an HTTP-date. Digits are seconds; otherwise parse the date and subtract the current time. A date in the past means \"retry now\" (0)." },
        { lines: [12, 15], md: "`now` is fixed so the output is repeatable; real code uses `datetime.now(timezone.utc)`. 07:28:00 is 60 s after 07:27:00." },
        { lines: [17, 21], md: "The exponential ceiling doubles from 0.5 s and is capped at 8 s; each wait is a seeded random value below its ceiling." },
      ],
    },
    {
      title: "Separate connect and read timeouts with requests",
      lang: "python",
      code: `import requests

try:
    resp = requests.get("https://api.example.test/orders", timeout=(3.05, 30))
    resp.raise_for_status()
except requests.exceptions.ConnectTimeout:
    print("could not connect in 3.05 s: retry later")
except requests.exceptions.ReadTimeout:
    print("connected, but no response in 30 s")`,
      run: "none",
      outputNote: "Illustrative: `api.example.test` is a reserved example name and `requests` is not in the verified harness, so nothing is printed here. The tuple is (connect, read) in seconds; a single number sets both.",
      walkthrough: [
        { lines: [4, 4], md: "`timeout=(3.05, 30)`: fail fast if the server cannot be reached, but allow a slow report endpoint up to 30 s between bytes." },
        { lines: [6, 9], md: "The two timeouts raise different exceptions, so the client can log and react to them differently." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Calling an API without a timeout",
      wrong: { lang: "python", code: "urllib.request.urlopen(url)" },
      right: { lang: "python", code: "urllib.request.urlopen(url, timeout=10)" },
      why: "Without a timeout the default is usually to wait indefinitely, so one stalled connection hangs the whole pipeline.",
    },
    {
      title: "Retrying immediately and forever",
      wrong: { lang: "python", code: "while True:\n    try:\n        return fetch()\n    except Exception:\n        pass" },
      right: { lang: "python", code: "for attempt in range(5):\n    try:\n        return fetch()\n    except TransientError:\n        sleep(rng.uniform(0, min(8, 0.5 * 2 ** attempt)))\nraise RuntimeError(\"gave up after 5 attempts\")" },
      why: "Instant, unbounded retries hammer a struggling server, burn the rate limit and hide permanent errors (400, 401) that will never succeed.",
    },
    {
      title: "Retrying a POST blindly after a timeout",
      wrong: { md: "`POST /payments` times out, the client sends it again and the customer is charged twice." },
      right: { md: "Send an `Idempotency-Key` header with a unique value per logical operation and reuse it on the retry, or check the server state before resending." },
      why: "A timeout says nothing about whether the server processed the request. POST is not idempotent (RFC 9110).",
    },
    {
      title: "Ignoring Retry-After",
      wrong: { md: "On 429, retrying after a fixed 100 ms." },
      right: { md: "Wait the `Retry-After` value; fall back to jittered backoff only when it is absent or unreadable." },
      why: "The server is telling you when capacity returns; retrying sooner just earns more 429s.",
    },
  ],
  whenToUse: [
    "Every outbound HTTP call: always set a timeout.",
    "Retries with backoff and jitter for idempotent reads and for writes protected by an idempotency key.",
    "Client-side throttling (a request budget per second) when the API documents its rate limit, so 429s become rare.",
  ],
  whenNotToUse: [
    "Do not retry client errors (400, 401, 403, 404, 422): fix the request instead.",
    "Do not stack retries at several layers (library, your code, the orchestrator) without bounds; attempts multiply.",
    "Do not retry non-idempotent writes without an idempotency key or a state check.",
  ],
  interview: [
    { q: "Why add jitter to exponential backoff?", a: "Clients that failed at the same moment would otherwise retry at the same moments too, hitting the recovering server in synchronised waves (thundering herd). Randomising each wait, for example uniformly between 0 and the exponential ceiling (full jitter), spreads the load.", level: "Intermediate" },
    { q: "Which HTTP errors should a client retry?", a: "Transient ones: connection errors and timeouts, 429, 503, and usually 502/504, always with backoff and a maximum. Not 4xx client errors such as 400, 401, 403, 404 or 422, which will fail the same way again. Writes only if they are idempotent or carry an idempotency key.", level: "Beginner" },
    { q: "What is Retry-After and what formats can it take?", a: "A response header (RFC 9110) that tells the client how long to wait before retrying, sent with 429, 503 or 3xx. It is either a number of seconds (`Retry-After: 120`) or an HTTP-date. When present it should override the client's own backoff.", level: "Beginner" },
    { q: "What is the difference between a connect timeout and a read timeout?", a: "Connect timeout limits establishing the connection; read timeout limits the wait for data once connected, typically per socket read. Neither alone bounds total time, so long operations also need an overall deadline.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "day:e107", label: "Daily lesson (engineer day 107): Rate limits and retries", href: "/daily/engineer/day/107" },
    { entryId: "day:e103", label: "Daily lesson (engineer day 103): API requests with Python (timeouts, sessions)", href: "/daily/engineer/day/103" },
    { entryId: "day:e108", label: "Daily lesson (engineer day 108): Error handling for APIs", href: "/daily/engineer/day/108" },
    { entryId: "note:etl-retries", label: "Theory note: Retry mechanisms in ETL", href: "/notes/etl-retries" },
    { entryId: "tool:api", label: "Interactive: API Request and Response Studio (retries and backoff)", href: "/visual/api" },
  ],
  practice: [
    { kind: "python-exercise", ref: "retry-with-backoff", href: "/practice/python/retry-with-backoff", label: "Retry with Exponential Backoff" },
    { kind: "python-exercise", ref: "rate-limited-cursor-extract", href: "/practice/python/rate-limited-cursor-extract", label: "Rate Limited Cursor Pagination Extract" },
    { kind: "python-exercise", ref: "rate-limiter-class", href: "/practice/python/rate-limiter-class", label: "Build a RateLimiter Class" },
    { kind: "python-exercise", ref: "metrics-retry-decorator", href: "/practice/python/metrics-retry-decorator", label: "Decorator For Retries And Call Metrics" },
    { kind: "daily", ref: "e107", href: "/daily/engineer/day/107", label: "Day 107: Rate limits and retries" },
    { kind: "visual-tool", ref: "api", href: "/visual/api", label: "API Request and Response Studio" },
  ],
  revision: [
    "Always set a timeout: connect (short) and read (sized to the slowest valid response).",
    "Retry transient failures only: timeouts, 429, 503, usually 502/504. Never 400/401/403/404/422.",
    "Wait = Retry-After if present, else uniform(0, min(cap, base * 2^attempt)).",
    "Bound attempts and total time; then fail loudly or dead-letter.",
    "Retry writes only if idempotent or protected by an Idempotency-Key.",
  ],
  keyTerms: [
    { term: "Exponential backoff", md: "Waiting longer after each failed attempt, typically doubling up to a cap." },
    { term: "Full jitter", md: "Choosing each wait uniformly at random between 0 and the backoff ceiling." },
    { term: "Thundering herd", md: "Many clients retrying at the same instant and overloading the server again." },
    { term: "Retry-After", md: "Response header with seconds or an HTTP-date telling the client when to retry." },
  ],
  references: [
    "RFC 9110 (HTTP Semantics): Retry-After, 503, idempotent methods",
    "RFC 6585 (Additional HTTP Status Codes): 429 Too Many Requests",
    "Python 3 documentation: urllib.request, email.utils.parsedate_to_datetime, random",
    "requests documentation: Timeouts",
  ],
});
