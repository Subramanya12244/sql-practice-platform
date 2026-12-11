import { defineConceptNote } from "../../../lib/klib/types";

/** C2 (klib stage 2). Gap note: the client-server model behind every web API. */
export default defineConceptNote({
  version: 1,
  id: "api-client-server",
  subject: "apis",
  category: "HTTP fundamentals",
  title: "Client-server architecture: how programs talk over the web",
  difficulty: "Beginner",
  summary: "In the client-server model a client starts every conversation by sending a request, and a server that listens on a known address answers it; web APIs, browsers and data pipelines all follow this pattern.",
  keywords: ["client server", "client-server model", "server", "client", "request response", "stateless server", "load balancer", "three-tier", "web api"],
  tags: ["client-server", "architecture", "http"],
  estMinutes: 12,
  topics: ["api-client-server-architecture"],
  prerequisites: ["note:python-fundamentals"],
  related: ["klib:api-http-fundamentals", "klib:api-request-response-lifecycle", "klib:api-rest-architecture", "klib:api-webhooks"],
  status: "published",
  covers: { tags: ["clients and servers"], notes: ["python-api-integration"] },

  learn: [
    "What the client and server roles are, and why the client always speaks first.",
    "How one server serves many clients, and why servers try to stay stateless.",
    "The usual tiers behind an API: load balancer, application servers, database.",
    "How client-server differs from peer-to-peer and from push styles such as webhooks.",
  ],
  definition:
    "**Client-server** is a model in which a **server** program listens on a known network address and offers a service, and a **client** program connects to it and sends **requests**. The server processes each request and sends back a **response**. The roles describe who starts the conversation, not what hardware runs it: a laptop script, a phone app or another server can all be clients.",
  why:
    "Every API integration you build is a client: your extraction script asks a SaaS server for orders, a dashboard asks a database server for rows. Knowing that the server only reacts to requests explains why you must poll (or register a webhook) to learn about new data, why the server cannot \"remember\" your previous call unless you send something that identifies it, and why a busy API sits behind load balancers and rate limits.",
  analogy:
    "A restaurant: the kitchen (server) waits for orders; diners (clients) place them through a waiter and get a dish back. The kitchen never walks up to a table unasked, many tables share one kitchen, and each order slip must say what is wanted because the cook does not remember yesterday's visit.",
  howItWorks: [
    {
      heading: "Roles, addresses and the request-response cycle",
      blocks: [
        { type: "steps", items: [
          { title: "The server listens", md: "It binds to an address and port, for example `api.example.test:443`, and waits." },
          { title: "The client connects and sends a request", md: "It resolves the name, opens a connection and sends an HTTP request." },
          { title: "The server processes it", md: "Routing, authentication, business logic, database reads or writes." },
          { title: "The server responds", md: "A status code, headers and usually a JSON body. The client decides what to do next." },
        ] },
        { type: "callout", tone: "definition", title: "Roles, not machines", md: "An application server is a server to your browser and a **client** of its database. Most systems are chains of client-server hops." },
      ],
    },
    {
      heading: "One server, many clients: why stateless helps",
      blocks: [
        { type: "prose", md: "A server handles requests from many clients at once (threads, processes or an event loop). If it keeps no per-client conversation state in memory, **any** copy of the server can answer **any** request. That is what lets a load balancer spread traffic over several identical instances and replace a failed one. State that must survive (orders, sessions, carts) lives in a shared store such as a database, and the client sends an identifier (a token, an id, a cursor) with every request." },
      ],
    },
    {
      heading: "Other ways to connect",
      blocks: [
        { type: "bullets", items: [
          "**Peer-to-peer**: every node is both client and server (file sharing, some sync tools). No central server to scale or fail.",
          "**Push via webhooks**: the provider becomes a client of *your* server and calls it when an event happens. Still client-server, with the roles swapped.",
          "**Long-lived connections** (WebSocket, server-sent events): the client opens one connection and the server can send messages over it later.",
        ] },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "architecture",
        title: "Clients, a load balancer, stateless app servers and a database",
        desc: "Three kinds of client send requests to a load balancer, which forwards each one to any of two identical application servers; both read and write the same database.",
        provenance: "conceptual",
        direction: "right",
        groups: [
          { id: "clients", label: "Clients", style: "dashed" },
          { id: "backend", label: "Server side", tone: "definition" },
        ],
        nodes: [
          { id: "browser", label: "Browser", group: "clients", shape: "actor" },
          { id: "script", label: "Python pipeline", group: "clients", shape: "actor" },
          { id: "mobile", label: "Mobile app", group: "clients", shape: "actor" },
          { id: "lb", label: "Load balancer", sub: "one public address", group: "backend", shape: "service" },
          { id: "app1", label: "App server 1", sub: "stateless", group: "backend", shape: "service" },
          { id: "app2", label: "App server 2", sub: "stateless", group: "backend", shape: "service" },
          { id: "db", label: "Database", sub: "shared state", group: "backend", shape: "db", tone: "result" },
        ],
        edges: [
          { id: "e1", from: "browser", to: "lb", label: "HTTPS request", kind: "message" },
          { id: "e2", from: "script", to: "lb", label: "HTTPS request", kind: "message" },
          { id: "e3", from: "mobile", to: "lb", label: "HTTPS request", kind: "message" },
          { id: "e4", from: "lb", to: "app1", label: "forward", kind: "flow" },
          { id: "e5", from: "lb", to: "app2", label: "forward", kind: "flow" },
          { id: "e6", from: "app1", to: "db", label: "SQL", kind: "flow" },
          { id: "e7", from: "app2", to: "db", label: "SQL", kind: "flow" },
        ],
        steps: [
          { label: "Many clients start requests", show: ["browser", "script", "mobile", "lb", "e1", "e2", "e3"] },
          { label: "The load balancer picks any healthy instance", show: ["app1", "app2", "e4", "e5"] },
          { label: "Shared state lives in the database, not in the instances", show: ["db", "e6", "e7"] },
        ],
      },
    },
  ],
  interactive: [{ widget: "api-request-lifecycle", caption: "Follow one request from the client to the server and back." }],
  examples: [
    {
      title: "One server, several clients, no memory between requests",
      lang: "python",
      code: String.raw`import json, threading, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

class Greeter(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_GET(self):
        who = self.headers.get("X-Client-Name", "anonymous")
        body = json.dumps({"hello": who, "path": self.path}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(body)

server = ThreadingHTTPServer(("127.0.0.1", 0), Greeter)
threading.Thread(target=server.serve_forever, daemon=True).start()
base = "http://127.0.0.1:%d" % server.server_port

results = {}
def client(name, send_name):
    headers = {"X-Client-Name": name} if send_name else {}
    req = urllib.request.Request(base + "/greeting", headers=headers)
    with urllib.request.urlopen(req, timeout=5) as r:
        results[(name, send_name)] = json.loads(r.read())

jobs = [threading.Thread(target=client, args=(n, s))
        for n, s in [("asha", True), ("ben", True), ("asha", False)]]
for t in jobs:
    t.start()
for t in jobs:
    t.join()
server.shutdown()

for key in sorted(results):
    print(key, "->", results[key])`,
      run: "cpython",
      output: { kind: "text", text: "('asha', False) -> {'hello': 'anonymous', 'path': '/greeting'}\n('asha', True) -> {'hello': 'asha', 'path': '/greeting'}\n('ben', True) -> {'hello': 'ben', 'path': '/greeting'}" },
      walkthrough: [
        { lines: [4, 13], md: "The server's whole knowledge of a request is the request itself: it reads the `X-Client-Name` header and echoes it. It keeps nothing between calls." },
        { lines: [15, 17], md: "`ThreadingHTTPServer` handles each connection in its own thread, so several clients are served at the same time. Port 0 picks a free port." },
        { lines: [19, 24], md: "Each client builds its own request; `send_name` decides whether it identifies itself." },
        { lines: [26, 32], md: "Three clients run concurrently. The third is the same person as the first but sends no name." },
        { lines: [34, 35], md: "Results are printed in sorted order so the output does not depend on thread timing. Asha's second call, sent without a name, gets `anonymous`: the server did not remember her, because identity must travel with every request." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Expecting the server to push new data to a plain client",
      wrong: { md: "Waiting for an API to \"tell\" your script that new orders exist, without polling or a webhook." },
      right: { md: "Poll on a schedule with an incremental filter (for example `updated_since`), or register a webhook endpoint the provider can call." },
      why: "In request-response HTTP the server only answers requests; it cannot open a conversation with a client that is not listening.",
    },
    {
      title: "Keeping session state in one server's memory",
      wrong: { md: "Storing a user's progress in a Python dict inside one app instance." },
      right: { md: "Store it in a shared database or cache and send an id or token with each request." },
      why: "Behind a load balancer the next request may land on another instance, and a restart loses the dict.",
    },
  ],
  whenToUse: [
    "A service that many consumers read or change (APIs, databases, file stores).",
    "When you need central control of data, security and versioning in one place.",
    "When consumers come and go and should not need to know about each other.",
  ],
  whenNotToUse: [
    "When the consumer must react instantly to events: add webhooks, a message queue or a streaming connection instead of tight polling.",
    "Pure peer-to-peer sharing where no central party should hold the data.",
  ],
  interview: [
    { q: "What defines the client and the server in client-server architecture?", a: "Who initiates. The server listens on a known address and responds; the client opens the connection and sends requests. The same program can be a server to one party and a client of another (an app server is a client of its database).", level: "Beginner" },
    { q: "Why are API servers usually designed to be stateless?", a: "So any instance can handle any request. That allows horizontal scaling behind a load balancer and makes instances replaceable. Durable state moves to shared stores, and clients send identifiers or tokens with each request.", level: "Intermediate" },
    { q: "How does a webhook fit the client-server model?", a: "The roles swap for that call: the provider acts as a client and sends an HTTP request to an endpoint you run as a server, when an event happens. It is still request-response.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "day:e101", label: "Daily lesson (engineer day 101): Understand REST APIs (clients and servers)", href: "/daily/engineer/day/101" },
    { entryId: "note:cloud-networking", label: "Theory note: cloud networking (load balancers, networks)", href: "/notes/cloud-networking" },
    { entryId: "tool:api", label: "Interactive: API Request and Response Studio", href: "/visual/api" },
  ],
  practice: [
    { kind: "daily", ref: "e101", href: "/daily/engineer/day/101", label: "Day 101: Understand REST APIs" },
    { kind: "visual-tool", ref: "api", href: "/visual/api", label: "API Request and Response Studio" },
  ],
  revision: [
    "Server listens; client initiates; one response per request.",
    "Roles, not machines: an app server is a client of its database.",
    "Stateless servers scale behind a load balancer; state lives in shared stores.",
    "Need push? Webhooks (provider becomes the client) or a long-lived connection.",
  ],
  keyTerms: [
    { term: "Load balancer", md: "A component that receives client traffic on one address and forwards each request to one of several server instances." },
    { term: "Stateless server", md: "A server that keeps no per-client conversation state between requests." },
  ],
  references: ["RFC 9110 (HTTP Semantics), §3 Terminology and Core Concepts", "Fielding, R. (2000), Architectural Styles and the Design of Network-based Software Architectures, ch. 3 and 5"],
});
