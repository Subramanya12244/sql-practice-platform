import { defineConceptNote } from "../../../lib/klib/types";

/** C2 (klib stage 2). Visual entry note: long-form theory lives in Daily e106 and a163 (linked, not copied). */
export default defineConceptNote({
  version: 1,
  id: "api-pagination",
  subject: "apis",
  category: "API design patterns",
  title: "API pagination: offset, page and cursor (keyset)",
  difficulty: "Intermediate",
  summary: "Pagination splits a large collection into pages; offset and page numbers are simple but drift when data changes, while cursor (keyset) pagination resumes after the last item seen and stays stable.",
  keywords: ["pagination", "offset", "limit", "page number", "cursor", "keyset", "next link", "link header", "has_more", "stopping condition"],
  tags: ["pagination", "api-design", "extraction"],
  estMinutes: 16,
  topics: ["api-pagination", "api-query-parameters"],
  prerequisites: ["klib:api-url-path-query-params", "klib:api-headers"],
  related: ["klib:api-filtering-sorting", "klib:api-retries-rate-limits", "klib:api-rest-architecture", "note:etl-extraction", "note:limit-offset"],
  status: "published",
  covers: { tags: ["pagination", "cursor pagination", "page limit", "dedup across pages"], notes: ["python-api-integration", "etl-extraction", "limit-offset"] },

  learn: [
    "The three common styles: offset/limit, page number/size and cursor (keyset), and the query parameters each uses.",
    "Why offset pages skip or repeat items when the data changes between requests, and why a cursor does not.",
    "How a client finds the next page: a `next` link in the body, an RFC 8288 `Link` header, or `has_more` plus a cursor.",
    "The stopping conditions and safety limits an extraction loop needs.",
  ],
  definition:
    "**Pagination** is returning a collection in bounded chunks. With **offset/limit** the client asks for `limit` items after skipping `offset`; **page/size** is the same idea counted in pages. With **cursor** (keyset) pagination the server returns an opaque token that encodes where the last page ended (typically the sort key of its last item), and the next request asks for items *after* that position.",
  why:
    "No API can return millions of rows in one response: memory, timeouts and fairness all forbid it. Every extractor therefore loops over pages, and the loop is where data quietly goes wrong: rows inserted or deleted mid-extraction shift offset pages, so records are duplicated or missed without any error. Knowing the styles tells you which one gives a consistent extract and how to stop the loop correctly.",
  analogy:
    "Offset pagination is \"give me books 21 to 30 on this shelf\": if someone shelves a new book at the front, book 21 is now a different book. Cursor pagination is a bookmark: \"continue after *The Hobbit*\", which stays right however many books are added before it.",
  howItWorks: [
    {
      heading: "Three styles, side by side",
      blocks: [
        { type: "table", columns: ["Style", "Request", "Server work", "Stable when data changes?"], rows: [
          ["Offset / limit", "`?offset=20&limit=10`", "Sort, skip 20, return 10 (skipping still reads the skipped rows)", "No"],
          ["Page / size", "`?page=3&per_page=10`", "Same as offset = (page - 1) × size", "No"],
          ["Cursor (keyset)", "`?limit=10&cursor=eyJpZCI6MzB9`", "Seek `WHERE id > 30 ORDER BY id LIMIT 10` on an index", "Yes, for a unique, ordered key"],
        ] },
        { type: "callout", tone: "definition", title: "Cursors are opaque", md: "The client must not build or parse a cursor; it only echoes the value the server returned. That lets the server change what the cursor encodes without breaking clients." },
      ],
    },
    {
      heading: "Finding the next page",
      blocks: [
        { type: "bullets", items: [
          "A `next` URL or `next_cursor` field in the response body, often with `has_more: true/false`.",
          "An RFC 8288 **`Link`** header: `Link: </orders?cursor=abc&limit=3>; rel=\"next\"`. Relative URIs are resolved against the request URL.",
          "Offset APIs sometimes return a `total` count, which costs the server a full count and is out of date as soon as data changes.",
        ] },
      ],
    },
    {
      heading: "Stopping and safety",
      blocks: [
        { type: "steps", items: [
          { title: "Stop on the server's signal", md: "No `next` link, `has_more` false, or an empty cursor. An empty page is a fallback signal, not the main one." },
          { title: "Guard against loops", md: "Stop if the same cursor comes back twice, and cap the number of pages so a bug cannot run forever." },
          { title: "Deduplicate by key", md: "Even with cursors, retries can replay a page; keep records in a dict keyed by id." },
          { title: "Respect rate limits", md: "Many pages means many requests: handle 429 and `Retry-After` inside the loop." },
        ] },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "sequence",
        title: "Following cursor pages until there is no next link",
        desc: "The client requests the first page, the server returns 3 items and a Link header with rel next; the client follows it, gets 3 more and another link; the last page has 1 item and no Link header, so the client stops.",
        provenance: "conceptual",
        lanes: [
          { id: "client", label: "Extractor" },
          { id: "api", label: "Orders API" },
        ],
        nodes: [
          { id: "client", label: "Extractor", sub: "Python loop", lane: "client", shape: "actor" },
          { id: "api", label: "Orders API", sub: "ORDER BY id", lane: "api", shape: "service" },
        ],
        edges: [
          { id: "r1", from: "client", to: "api", label: "GET /orders?limit=3", kind: "message" },
          { id: "p1", from: "api", to: "client", label: "ids 1-3 · Link: cursor after 3", kind: "return", tone: "result" },
          { id: "r2", from: "client", to: "api", label: "GET next link (after id 3)", kind: "message" },
          { id: "p2", from: "api", to: "client", label: "ids 4-6 · Link: cursor after 6", kind: "return", tone: "result" },
          { id: "r3", from: "client", to: "api", label: "GET next link (after id 6)", kind: "message" },
          { id: "p3", from: "api", to: "client", label: "id 7 · no Link header", kind: "return", tone: "warning" },
        ],
        steps: [
          { label: "First page: no cursor yet", show: ["client", "api", "r1", "p1"] },
          { label: "Follow rel=\"next\" exactly as given", show: ["r2", "p2"] },
          { label: "Last page has no next link: stop", show: ["r3", "p3"] },
        ],
      },
    },
    {
      type: "comparison",
      title: "Offset versus cursor",
      columns: [{ title: "Offset / page" }, { title: "Cursor (keyset)", tone: "result" }],
      rows: [
        { label: "Jump to page 50", cells: ["Yes", "No, only next (and sometimes previous)"], verdict: "neutral" },
        { label: "Insert or delete during extraction", cells: ["Items repeat or are skipped", "No repeats or gaps for a unique sort key"], verdict: "good" },
        { label: "Deep pages", cells: ["Server still reads every skipped row", "Index seek from the last key"], verdict: "good" },
        { label: "Client complexity", cells: ["Compute the next offset", "Echo the returned cursor"], verdict: "neutral" },
        { label: "Best for", cells: ["UI with page numbers, small static sets", "Exports, sync jobs, feeds, large or changing data"] },
      ],
    },
  ],
  interactive: [{ widget: "api-pagination", caption: "Page through a changing collection with offset and with a cursor, and watch which rows are skipped or repeated." }],
  syntax: {
    lang: "http",
    template: "GET /orders?limit={limit}&cursor={cursor} HTTP/1.1\n\nHTTP/1.1 200 OK\nLink: <{next}>; rel=\"next\"",
    parts: [
      { key: "limit", label: "page size", md: "How many items per page. Servers clamp it to a maximum." },
      { key: "cursor", label: "cursor", md: "Opaque position token from the previous response. Omitted on the first request.", optional: true, tone: "definition" },
      { key: "next", label: "next link", md: "URI of the next page (RFC 8288 Web Linking). Absent on the last page.", tone: "result" },
    ],
  },
  examples: [
    {
      title: "Following real Link headers from a cursor-paginated server",
      lang: "python",
      code: String.raw`import base64, json, re, threading, urllib.parse, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer

ORDERS = [{"id": i, "total": i * 10} for i in range(1, 8)]

def encode(last_id):
    return base64.urlsafe_b64encode(json.dumps({"after": last_id}).encode()).decode()

def decode(cursor):
    return json.loads(base64.urlsafe_b64decode(cursor))["after"]

class Orders(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_GET(self):
        query = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
        limit = min(int(query.get("limit", ["3"])[0]), 100)
        after = decode(query["cursor"][0]) if "cursor" in query else 0
        page = [o for o in ORDERS if o["id"] > after][:limit]
        body = json.dumps({"data": page}).encode()
        self.send_response(200)
        if page and page[-1]["id"] < ORDERS[-1]["id"]:
            nxt = "/orders?" + urllib.parse.urlencode({"limit": limit, "cursor": encode(page[-1]["id"])})
            self.send_header("Link", '<%s>; rel="next"' % nxt)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

server = HTTPServer(("127.0.0.1", 0), Orders)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = "http://127.0.0.1:%d/orders?limit=3" % server.server_port

seen, pages = {}, 0
while url and pages < 50:
    with urllib.request.urlopen(url, timeout=5) as resp:
        data = json.loads(resp.read())["data"]
        link = resp.headers.get("Link", "")
    pages += 1
    for order in data:
        seen[order["id"]] = order
    match = re.search(r'<([^>]*)>;\s*rel="next"', link)
    url = urllib.parse.urljoin(url, match.group(1)) if match else None
    print("page", pages, [o["id"] for o in data], "next:", match.group(1) if match else None)
server.shutdown()
print("collected", len(seen), "orders in", pages, "requests")`,
      run: "cpython",
      output: { kind: "text", text: "page 1 [1, 2, 3] next: /orders?limit=3&cursor=eyJhZnRlciI6IDN9\npage 2 [4, 5, 6] next: /orders?limit=3&cursor=eyJhZnRlciI6IDZ9\npage 3 [7] next: None\ncollected 7 orders in 3 requests" },
      walkthrough: [
        { lines: [4, 10], md: "Seven orders sorted by id. The cursor is the last id seen, wrapped in base64 JSON so clients treat it as an opaque token." },
        { lines: [15, 19], md: "The server clamps `limit` to 100, decodes the cursor and seeks to items with `id > after`: keyset pagination, not skipping." },
        { lines: [22, 24], md: "A `Link` header with `rel=\"next\"` is sent only while more items remain. Its URI is relative, as RFC 8288 allows." },
        { lines: [34, 35], md: "The loop runs while there is a next URL, with a hard cap of 50 pages as a safety net." },
        { lines: [39, 40], md: "Records go into a dict keyed by id, so a replayed page cannot create duplicates." },
        { lines: [41, 43], md: "Parse `rel=\"next\"` and resolve it against the current URL with `urljoin`. No link means the last page: the loop ends." },
      ],
    },
    {
      title: "Why offset pages repeat rows when data changes (simulation)",
      lang: "python",
      code: String.raw`rows = [50, 40, 30, 20, 10]          # ids, newest first

def offset_page(offset, limit):
    return rows[offset:offset + limit]

def keyset_page(before_id, limit):
    return [r for r in rows if before_id is None or r < before_id][:limit]

first = offset_page(0, 2)
first_k = keyset_page(None, 2)
rows.insert(0, 60)                   # a new row arrives between requests
second = offset_page(2, 2)
second_k = keyset_page(first_k[-1], 2)

print("offset :", first, "+", second)
print("keyset :", first_k, "+", second_k)`,
      run: "cpython",
      output: { kind: "text", text: "offset : [50, 40] + [40, 30]\nkeyset : [50, 40] + [30, 20]" },
      walkthrough: [
        { lines: [1, 7], md: "A newest-first list of ids and two page functions: offset slices by position, keyset continues after the last id seen." },
        { lines: [9, 11], md: "Both styles fetch page one (ids 50 and 40), then a new row 60 is inserted at the front." },
        { lines: [12, 13], md: "Offset page two starts at position 2, which now holds 40 again. Keyset asks for ids below 40 and gets 30 and 20." },
        { lines: [15, 16], md: "Offset returned 40 twice; with a delete instead of an insert it would have skipped a row. Keyset is unaffected." },
      ],
    },
    {
      title: "The same loop with requests (illustrative)",
      lang: "python",
      code: `import requests

url = "https://api.example.test/orders?limit=100"
with requests.Session() as session:
    while url:
        resp = session.get(url, timeout=(3.05, 30))
        resp.raise_for_status()
        yield_rows(resp.json()["data"])
        url = resp.links.get("next", {}).get("url")`,
      run: "none",
      outputNote: "Illustrative: not executed (requests is not in the verified environment and the host is a reserved example name). `resp.links` is requests' parsed form of the `Link` header; `yield_rows` stands for your own handling.",
      walkthrough: [
        { lines: [4, 6], md: "A session reuses the connection across pages; the timeout tuple is (connect, read) seconds." },
        { lines: [9, 9], md: "`resp.links` parses `Link` into a dict keyed by `rel`; a missing `next` ends the loop." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Stopping only on an empty page",
      wrong: { md: "`while True: page = get(offset); if not page: break` with no other check." },
      right: { md: "Stop on the server's signal (no next link, `has_more` false), and cap the page count." },
      why: "Some APIs return a short last page and then an error, or keep returning the last page for an out-of-range offset; the loop either costs an extra request or never ends.",
    },
    {
      title: "Paginating without a deterministic order",
      wrong: { lang: "http", code: "GET /orders?sort=created_at&offset=100&limit=100" },
      right: { lang: "http", code: "GET /orders?sort=created_at,id&limit=100&cursor=..." },
      why: "Rows with equal `created_at` can come back in any order between requests, so pages overlap or miss rows. Always end the sort with a unique key.",
    },
    {
      title: "Building or editing the cursor yourself",
      wrong: { md: "Decoding the base64 cursor and incrementing the id inside it." },
      right: { md: "Echo the cursor or next link exactly as the server sent it." },
      why: "The cursor format is the server's private detail; it can change without notice and may be signed or encrypted.",
    },
  ],
  whenToUse: [
    "Cursor pagination for exports, incremental syncs, feeds and any large or frequently changing collection.",
    "Offset/page numbers when users need to jump to a page and the data set is small or rarely changes.",
    "Following `Link` headers or `next` URLs whenever the API provides them, instead of computing the next request yourself.",
  ],
  whenNotToUse: [
    "Do not paginate a small, bounded collection (a list of 12 regions) just for uniformity.",
    "Do not rely on offset pagination for a full extraction of live data; use a cursor or an incremental `updated_since` filter.",
  ],
  interview: [
    { q: "Why can offset pagination return duplicates or miss rows?", a: "Offsets are positions in the current sorted result. If a row is inserted before the current position between two requests, every later row shifts down by one and the next page repeats a row; a delete shifts them up and a row is skipped.", level: "Intermediate" },
    { q: "How does cursor (keyset) pagination work?", a: "The server sorts by a unique key (or a key plus a unique tie-breaker), returns the page plus a cursor encoding the last key, and the next request asks for rows after that key: `WHERE (created_at, id) > (:c, :i) ORDER BY created_at, id LIMIT n`. With an index this is a seek, not a skip.", level: "Intermediate" },
    { q: "What are the trade-offs of cursor pagination?", a: "No random access to page N and no cheap total count; the sort order must be fixed and include a unique key. In return pages are stable under inserts and deletes and deep pages cost the same as the first.", level: "Intermediate" },
    { q: "How do you make a pagination loop safe in a pipeline?", a: "Follow the server's next signal, cap the number of pages, stop if a cursor repeats, deduplicate by primary key, handle 429/5xx with retries inside the loop, and persist the last cursor so a failed run can resume.", level: "Advanced" },
  ],
  deeperReading: [
    { entryId: "day:e106", label: "Daily lesson (engineer day 106): Pagination", href: "/daily/engineer/day/106" },
    { entryId: "day:a163", label: "Daily lesson (analyst day 163): authentication and pagination", href: "/daily/analyst/day/163" },
    { entryId: "note:etl-extraction", label: "Theory note: extraction (keyset extraction)", href: "/notes/etl-extraction" },
    { entryId: "note:limit-offset", label: "Theory note: LIMIT and OFFSET in SQL", href: "/notes/limit-offset" },
    { entryId: "tool:api", label: "Interactive: API Request and Response Studio (pagination)", href: "/visual/api" },
  ],
  practice: [
    { kind: "python-exercise", ref: "collect-paginated-results", href: "/practice/python/collect-paginated-results", label: "Collect paginated results" },
    { kind: "python-exercise", ref: "cursor-api-extract", href: "/practice/python/cursor-api-extract", label: "Extract all pages from a cursor API" },
    { kind: "python-exercise", ref: "rate-limited-cursor-extract", href: "/practice/python/rate-limited-cursor-extract", label: "Rate-limited cursor pagination extract" },
    { kind: "python-exercise", ref: "pagination-params", href: "/practice/python/pagination-params", label: "Pagination parameters" },
    { kind: "daily", ref: "e106", href: "/daily/engineer/day/106", label: "Day 106: Pagination" },
    { kind: "project", ref: "rest-api-to-postgres", href: "/projects-lab/rest-api-to-postgres", label: "Project: REST API to PostgreSQL" },
  ],
  revision: [
    "Offset/limit and page/size: simple, random access, but rows shift when data changes.",
    "Cursor (keyset): continue after the last key; stable and cheap at depth; next-only.",
    "Next page from: body `next`/`has_more`, or `Link: <...>; rel=\"next\"` (RFC 8288).",
    "Sort must end with a unique key; treat cursors as opaque.",
    "Loop safety: server stop signal, page cap, repeated-cursor check, dedup by id.",
  ],
  keyTerms: [
    { term: "Keyset pagination", md: "Fetching the next page with a condition on the sort key of the last row seen instead of an offset." },
    { term: "Cursor", md: "An opaque token from the server that marks a position in the result." },
    { term: "Link header", md: "RFC 8288 header listing related URIs with a relation type such as `next`, `prev`, `first`, `last`." },
  ],
  references: [
    "RFC 8288 (Web Linking): the Link header and relation types",
    "RFC 9110 (HTTP Semantics)",
    "RFC 3986 (URI Generic Syntax): resolving relative references",
  ],
});
