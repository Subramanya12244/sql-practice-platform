import { defineConceptNote } from "../../../lib/klib/types";

/** C4 (devtools). Conceptual: no performance numbers by design. */
export default defineConceptNote({
  version: 1,
  id: "dev-backend-architecture",
  subject: "devtools",
  category: "Backend architecture",
  title: "Backend architecture: layers, stateless services, caches and queues",
  difficulty: "Intermediate",
  summary: "A typical backend splits code into layers, keeps its web instances stateless behind a load balancer, stores sessions and data in shared services, and moves slow work to queues and background workers.",
  keywords: ["backend architecture", "layered architecture", "stateless", "session", "cache-aside", "message queue", "background worker", "load balancer", "horizontal scaling", "idempotency"],
  tags: ["architecture", "backend", "scaling"],
  estMinutes: 20,
  topics: ["dev-backend-architecture"],
  prerequisites: ["klib:api-http-fundamentals"],
  related: ["klib:dev-fastapi", "klib:dev-docker", "klib:dev-cloud-fundamentals", "note:etl-architecture", "note:cloud-compute"],
  status: "published",
  covers: { notes: ["etl-architecture"] },

  learn: [
    "How a request moves through the API, service and data-access layers, and why each layer has one job.",
    "What makes a service stateless and why that is the precondition for running many copies.",
    "Where sessions live when any instance can receive the next request.",
    "How cache-aside caching works, and why invalidation is the hard part.",
    "Why slow or unreliable work goes through a queue to a background worker, and what that requires (idempotency).",
  ],
  definition:
    "**Backend architecture** is the arrangement of server-side components and the rules between them. The common baseline is: a **load balancer** in front of several identical, **stateless** application instances; inside each instance, code split into **layers** (HTTP/API, business logic, data access); and shared **stateful** services behind them: a database (the source of truth), a **cache** for repeated reads, and a **queue** that hands slow work to **background workers**.",
  why:
    "One process on one machine works until it does not: traffic grows, a deploy needs a restart, a machine fails, or a slow task (sending email, generating a report) blocks web requests. Separating stateless request handling from shared state lets you add or replace instances freely, survive the loss of one, and keep responses fast by deferring slow work. Layers keep the code testable and changeable as the system grows.",
  analogy:
    "A restaurant: waiters (stateless app instances) take orders and any waiter can serve any table because the order is written on a ticket (shared session/database), not remembered. Slow dishes go on the kitchen rail (a queue) for cooks (workers), and popular desserts are pre-plated in the fridge (a cache).",
  howItWorks: [
    {
      heading: "Layers inside one service",
      blocks: [
        { type: "steps", items: [
          { title: "API / presentation layer", md: "Parses the HTTP request, validates input, authenticates, maps the result to a status code and JSON. No SQL here.", tone: "definition" },
          { title: "Service / business-logic layer", md: "The rules: \"an order needs stock\", \"apply the discount\". Plain functions or classes that know nothing about HTTP.", tone: "advanced" },
          { title: "Data-access layer (repository)", md: "Reads and writes the database or other stores. The only place that knows table names and queries.", tone: "result" },
        ] },
        { type: "prose", md: "Each layer only calls the one below it. Business rules can then be unit-tested without a web server, and the database can be swapped for a test database without touching the rules." },
      ],
    },
    {
      heading: "Stateless instances and where sessions go",
      blocks: [
        { type: "prose", md: "A service is **stateless** when it keeps nothing between requests in its own memory or local disk that a later request depends on. Then the load balancer can send each request to any instance, and instances can be added, restarted or replaced at any time." },
        { type: "bullets", items: [
          "**Server-side sessions**: the browser holds only a session id cookie; the session data lives in a shared store (Redis or a database table) every instance can read.",
          "**Token sessions**: the client sends a signed token (for example a JWT) that carries the claims; any instance verifies the signature without a lookup. Revoking tokens early needs extra machinery.",
          "**Sticky sessions** (the balancer pins a user to one instance) hide the problem instead of solving it: that instance's restart logs everyone on it out.",
        ] },
      ],
    },
    {
      heading: "Caching: cache-aside",
      blocks: [
        { type: "prose", md: "The app first looks in the cache; on a **miss** it reads the database, stores the value with a **TTL** (time to live) and returns it. On a write it updates the database and **deletes** (invalidates) the cached key so the next read reloads it. Caches exist at several levels: browser and CDN (HTTP caching headers), in the app (shared cache such as Redis), and inside the database itself." },
        { type: "callout", tone: "warning", title: "A cache is a copy", md: "Every cache can serve stale data. Decide per key how stale is acceptable, invalidate on write, and never treat the cache as the only copy of anything." },
      ],
    },
    {
      heading: "Queues and background workers",
      blocks: [
        { type: "prose", md: "When work is slow or calls unreliable third parties, the API puts a **message** on a queue and immediately answers (often `202 Accepted`). Separate **worker** processes take messages and do the work, retrying failures; messages that keep failing go to a **dead-letter queue** for inspection. This decouples the web tier from the slow tier, absorbs bursts, and lets each side scale independently." },
        { type: "callout", tone: "definition", title: "At-least-once means duplicates", md: "Most queues deliver a message **at least once**: after a crash or timeout the same message can be processed twice. Workers must be **idempotent**, for example by recording processed message ids or using upserts." },
      ],
    },
    {
      heading: "Horizontal scaling",
      blocks: [
        { type: "prose", md: "**Scaling up** (vertical) gives one machine more CPU and memory; **scaling out** (horizontal) adds more instances behind the load balancer. Stateless app instances scale out easily. The shared stateful parts are harder: databases usually scale with read replicas, caching, connection pooling and, much later, partitioning. A load balancer also runs **health checks** and stops sending traffic to an instance that fails them." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "architecture",
        title: "A stateless web tier with shared state behind it",
        desc: "Clients reach a load balancer that spreads requests across three identical stateless API instances. The instances read and write a shared database, a shared cache that also holds sessions, and publish slow jobs to a queue. A background worker consumes the queue and writes results to the database; failed messages go to a dead-letter queue.",
        provenance: "conceptual",
        direction: "right",
        groups: [
          { id: "edge", label: "Edge", tone: "graphite" },
          { id: "app", label: "Stateless app tier (scale out)", tone: "definition" },
          { id: "state", label: "Shared state", tone: "result" },
          { id: "async", label: "Asynchronous work", tone: "advanced", style: "dashed" },
        ],
        nodes: [
          { id: "client", label: "Clients", sub: "browser, mobile, other services", shape: "actor", group: "edge" },
          { id: "lb", label: "Load balancer", sub: "health checks, TLS", shape: "pill", group: "edge" },
          { id: "a1", label: "API instance 1", shape: "service", tone: "definition", group: "app" },
          { id: "a2", label: "API instance 2", shape: "service", tone: "definition", group: "app" },
          { id: "a3", label: "API instance 3", shape: "service", tone: "definition", group: "app" },
          { id: "cache", label: "Cache + sessions", sub: "e.g. Redis, TTL", shape: "db", group: "state" },
          { id: "db", label: "Database", sub: "source of truth", shape: "db", tone: "result", group: "state" },
          { id: "queue", label: "Job queue", sub: "at-least-once", shape: "queue", group: "async" },
          { id: "worker", label: "Background worker", sub: "retries, idempotent", shape: "service", tone: "advanced", group: "async" },
          { id: "dlq", label: "Dead-letter queue", shape: "queue", tone: "warning", group: "async" },
        ],
        edges: [
          { from: "client", to: "lb", label: "HTTPS" },
          { from: "lb", to: "a1" },
          { from: "lb", to: "a2" },
          { from: "lb", to: "a3" },
          { from: "a2", to: "cache", label: "read first" },
          { from: "a2", to: "db", label: "on miss / writes" },
          { from: "a2", to: "queue", label: "publish job", kind: "async" },
          { from: "queue", to: "worker", label: "consume", kind: "async" },
          { from: "worker", to: "db", label: "write result" },
          { from: "worker", to: "dlq", label: "after max retries", style: "dashed", tone: "warning" },
        ],
        steps: [
          { label: "Step 1: the load balancer picks any healthy instance", show: ["client", "lb", "a1", "a2", "a3"] },
          { label: "Step 2: the instance checks the cache, then the database", show: ["cache", "db"] },
          { label: "Step 3: slow work is queued and the API answers at once", show: ["queue"] },
          { label: "Step 4: workers process jobs; poison messages go to the DLQ", show: ["worker", "dlq"] },
        ],
      },
    },
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "Layers a request passes through inside one instance",
        desc: "An HTTP request enters the API layer, which calls the service layer, which calls the repository, which queries the database; the result flows back up and leaves as an HTTP response.",
        provenance: "conceptual",
        direction: "down",
        nodes: [
          { id: "req", label: "HTTP request", shape: "pill" },
          { id: "api", label: "API layer", sub: "parse, validate, auth, status codes", tone: "definition" },
          { id: "svc", label: "Service layer", sub: "business rules, no HTTP", tone: "advanced" },
          { id: "repo", label: "Repository", sub: "queries, transactions", tone: "result" },
          { id: "db", label: "Database", shape: "db" },
        ],
        edges: [
          { from: "req", to: "api" },
          { from: "api", to: "svc", label: "plain data" },
          { from: "svc", to: "repo", label: "domain calls" },
          { from: "repo", to: "db", label: "SQL" },
        ],
      },
    },
  ],
  examples: [
    {
      title: "Why in-memory sessions break behind a load balancer",
      lang: "python",
      code: `import itertools

class Instance:
    def __init__(self, name, sessions):
        self.name = name
        self.sessions = sessions  # where this instance looks up sessions

    def handle(self, session_id, action):
        if action == "login":
            self.sessions[session_id] = {"user": "asha"}
            return f"{self.name}: logged in"
        session = self.sessions.get(session_id)
        if session is None:
            return f"{self.name}: 401 not logged in"
        return f"{self.name}: hello {session['user']}"

def run(label, instances):
    balancer = itertools.cycle(instances)  # round-robin load balancer
    print(label)
    for action in ["login", "profile", "profile"]:
        print("  " + next(balancer).handle("s-1", action))

run("Sessions in each instance's memory:", [Instance("app-1", {}), Instance("app-2", {})])
shared = {}  # stands in for Redis or a sessions table
run("Sessions in a shared store:", [Instance("app-1", shared), Instance("app-2", shared)])`,
      run: "cpython",
      output: {
        kind: "text",
        text: `Sessions in each instance's memory:
  app-1: logged in
  app-2: 401 not logged in
  app-1: hello asha
Sessions in a shared store:
  app-1: logged in
  app-2: hello asha
  app-1: hello asha`,
      },
      walkthrough: [
        { lines: [3, 15], md: "An `Instance` is one copy of the app. It stores and looks up sessions in whatever dict it is given." },
        { lines: [17, 21], md: "`itertools.cycle` is a round-robin load balancer: request 1 goes to app-1, request 2 to app-2, request 3 back to app-1." },
        { lines: [23, 23], md: "Each instance has its own dict: the login lands on app-1, so app-2 has never heard of session `s-1` and answers 401. The user appears to be logged out every other request." },
        { lines: [24, 25], md: "Both instances share one store, so any instance can serve any request. The instances themselves are now stateless." },
      ],
    },
    {
      title: "Cache-aside reads and a background queue",
      lang: "python",
      code: `import queue
import threading

DATABASE = {"p1": "Kettle", "p2": "Mug"}
cache = {}
db_reads = 0

def get_product(pid):  # cache-aside: look in the cache, fall back to the database
    global db_reads
    if pid in cache:
        return cache[pid], "cache hit"
    db_reads += 1
    cache[pid] = DATABASE[pid]
    return cache[pid], "miss, read database"

for pid in ["p1", "p1", "p2", "p1"]:
    print(pid, *get_product(pid))
DATABASE["p1"] = "Steel kettle"   # a write...
cache.pop("p1", None)             # ...invalidates the cached copy
print("p1", *get_product("p1"))
print("database reads:", db_reads)

jobs = queue.Queue()
sent = []

def worker():  # a background worker drains the queue
    while (order := jobs.get()) is not None:
        sent.append(f"receipt emailed for {order}")

t = threading.Thread(target=worker)
t.start()
for order in ["o-101", "o-102"]:
    jobs.put(order)
    print("API answered 202 Accepted for", order)
jobs.put(None)  # tell the worker to stop
t.join()
print(*sent, sep="\\n")`,
      run: "cpython",
      output: {
        kind: "text",
        text: `p1 Kettle miss, read database
p1 Kettle cache hit
p2 Mug miss, read database
p1 Kettle cache hit
p1 Steel kettle miss, read database
database reads: 3
API answered 202 Accepted for o-101
API answered 202 Accepted for o-102
receipt emailed for o-101
receipt emailed for o-102`,
      },
      walkthrough: [
        { lines: [8, 14], md: "Cache-aside: return the cached value on a hit; on a miss read the source of truth and populate the cache. (A real cache such as Redis would also set a TTL.)" },
        { lines: [16, 17], md: "Four reads cause only two database reads: the repeated `p1` reads are hits." },
        { lines: [18, 20], md: "The write changes the database and deletes the cached key; without the delete the next read would return the stale \"Kettle\"." },
        { lines: [23, 28], md: "`queue.Queue` stands in for a message broker; `worker` is the background consumer. `None` is a stop signal for this demo." },
        { lines: [30, 34], md: "The API side only enqueues and answers immediately; the slow \"email\" happens in the worker." },
        { lines: [35, 37], md: "`join` waits for the worker to finish, then the processed jobs are printed." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Keeping state in the instance",
      wrong: { md: "Sessions, uploaded files or rate-limit counters held in process memory or on the instance's local disk." },
      right: { md: "Put shared state in shared services: sessions in Redis or the database, files in object storage, counters in the cache." },
      why: "The next request may hit another instance, and instances are replaced on every deploy or failure.",
    },
    {
      title: "Updating the database but not the cache",
      wrong: { md: "`UPDATE products ...` and nothing else, so readers keep the old cached value until its TTL expires (or forever without a TTL)." },
      right: { md: "Write to the database, then delete the cached key (or update it), and always set a TTL as a safety net." },
      why: "The cache is a copy; without invalidation it silently serves stale data.",
    },
    {
      title: "Non-idempotent queue consumers",
      wrong: { md: "A worker that charges a card each time it sees a `charge` message." },
      right: { md: "Record the message (or payment) id and skip ids already processed; use upserts or unique constraints." },
      why: "At-least-once delivery means retries and redeliveries happen; duplicates must be harmless.",
    },
    {
      title: "Business logic in the HTTP handler",
      wrong: { md: "Route functions that parse JSON, run SQL, apply pricing rules and format responses all in one place." },
      right: { md: "Handlers call a service function; the service calls a repository. Each piece can be tested alone." },
      why: "Mixed layers cannot be tested without a server and a database, and every change touches everything.",
    },
  ],
  whenToUse: [
    "Any service that must survive the loss of one machine or be deployed without downtime: make it stateless and run several copies.",
    "Repeated reads of data that changes rarely and can be slightly stale: add a cache with a TTL and invalidation.",
    "Work that is slow, bursty or depends on third parties (emails, reports, webhooks, imports): put it on a queue.",
  ],
  whenNotToUse: [
    "A small internal tool with few users: one process and one database is easier to run and debug; add pieces when a real need appears.",
    "Do not cache data that must always be exact (account balances at the moment of payment) unless reads go back to the source of truth.",
    "Do not add a queue for work that the user must see finished in the same request.",
  ],
  interview: [
    { q: "What does it mean for a service to be stateless, and why does it matter?", a: "It keeps no data between requests in its own memory or disk that later requests depend on; all such state lives in shared stores. Any instance can then handle any request, so you can scale out, deploy with rolling restarts and survive instance failures.", level: "Beginner" },
    { q: "How would you handle user sessions with several app instances?", a: "Either server-side sessions (cookie with a session id, data in a shared store such as Redis or a database) or signed tokens that any instance can verify. Avoid relying on sticky sessions, which break when that instance restarts.", level: "Intermediate" },
    { q: "Explain cache-aside and its main risk.", a: "Read: try the cache, on a miss load from the database and store it with a TTL. Write: update the database, then invalidate the key. The risk is stale or inconsistent data (race between a read refilling and a write invalidating), so choose TTLs per key and never treat the cache as the source of truth.", level: "Intermediate" },
    { q: "Why use a message queue between an API and a worker?", a: "To decouple them: the API stays fast and available while slow work happens later, bursts are buffered, workers scale independently and failed jobs retry or go to a dead-letter queue. The cost is eventual completion and the need for idempotent consumers.", level: "Intermediate" },
    { q: "Vertical vs horizontal scaling?", a: "Vertical: a bigger machine; simple but has a ceiling and a single point of failure. Horizontal: more instances behind a load balancer; needs stateless instances, and the shared database becomes the part to protect with caching, replicas and pooling.", level: "Beginner" },
  ],
  deeperReading: [
    { entryId: "note:etl-architecture", label: "Theory note: ETL architecture (layers and stages in pipelines)", href: "/notes/etl-architecture" },
    { entryId: "note:cloud-compute", label: "Theory note: cloud compute (VMs, containers, serverless)", href: "/notes/cloud-compute" },
    { entryId: "day:e101", label: "Daily e101: understand REST APIs", href: "/daily/engineer/day/101" },
  ],
  practice: [
    { kind: "python-exercise", ref: "lru-cache-class", href: "/practice/python/lru-cache-class", label: "Python: LRU cache class" },
    { kind: "python-exercise", ref: "retry-with-dead-letter-queue", href: "/practice/python/retry-with-dead-letter-queue", label: "Python: message processor with retries and a DLQ" },
    { kind: "python-exercise", ref: "rate-limiter-class", href: "/practice/python/rate-limiter-class", label: "Python: build a RateLimiter class" },
  ],
  revision: [
    "Layers: API (HTTP) to service (rules) to repository (data); each calls only the one below.",
    "Stateless instance = nothing kept between requests; state lives in shared stores.",
    "Sessions: shared store or signed tokens; sticky sessions only hide the problem.",
    "Cache-aside: read cache, miss then DB then fill with TTL; on write invalidate.",
    "Queues decouple slow work; delivery is at-least-once, so consumers must be idempotent; poison messages go to a DLQ.",
    "Scale out stateless tiers; protect the database with caching, replicas and pooling.",
  ],
  keyTerms: [
    { term: "Load balancer", md: "Distributes incoming requests across healthy instances and removes failing ones based on health checks." },
    { term: "TTL", md: "Time to live: how long a cached entry is valid before it expires." },
    { term: "Dead-letter queue", md: "A queue that receives messages that failed processing too many times, for later inspection." },
    { term: "Idempotent", md: "Running an operation twice has the same effect as running it once." },
  ],
  references: [
    "The Twelve-Factor App: VI. Processes (stateless processes)",
    "RFC 9111 (HTTP Caching)",
    "Martin Fowler, Patterns of Enterprise Application Architecture: Layered architecture, Repository",
  ],
});
