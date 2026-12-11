import { defineConceptNote } from "../../../lib/klib/types";

/** C2 (klib stage 2). Visual entry note: the long-form lesson is Daily e105 (and a163 for analysts); this note links it. */
export default defineConceptNote({
  version: 1,
  id: "api-authentication",
  subject: "apis",
  category: "Authentication and security",
  title: "API authentication: API keys, bearer tokens and OAuth",
  difficulty: "Beginner",
  summary: "An API proves who is calling with a credential sent on every request: an API key, a bearer token or a token obtained through OAuth 2.0, always in a header and never in the URL.",
  keywords: ["api authentication", "api key", "bearer token", "authorization header", "www-authenticate", "401", "403", "oauth", "credentials", "secrets"],
  tags: ["authentication", "api-keys", "bearer-tokens", "security"],
  estMinutes: 14,
  topics: ["api-authentication", "api-keys", "api-bearer-tokens"],
  prerequisites: ["klib:api-headers", "klib:api-status-codes"],
  related: ["klib:api-oauth2", "klib:api-http-fundamentals", "klib:api-webhooks", "klib:api-url-path-query-params"],
  status: "published",
  covers: { tags: ["authentication", "api keys", "bearer tokens"], notes: ["python-api-integration", "cloud-iam", "cloud-security"] },

  learn: [
    "The difference between authentication (who are you) and authorization (what may you do), and how 401 and 403 express them.",
    "How API keys, bearer tokens and OAuth-issued tokens compare in lifetime, scope and risk.",
    "Where credentials belong in a request (the `Authorization` header or a documented key header) and why never in the URL.",
    "How to keep credentials out of code, logs and error messages.",
  ],
  definition:
    "**API authentication** is how a server establishes which client sent a request. Because HTTP is stateless, the client attaches a **credential** to every request, normally in the `Authorization` header (`Authorization: Bearer <token>`, RFC 6750) or in a provider-specific header for an **API key**. If the credential is missing or invalid the server answers **401 Unauthorized** with a `WWW-Authenticate` challenge; if it is valid but lacks permission, **403 Forbidden**.",
  why:
    "Every real data source behind an API is protected. A pipeline that handles credentials carelessly leaks them into Git history, logs and URLs, and a leaked key often carries the full rights of an account. Knowing the schemes lets you pick the right one, read a provider's documentation quickly, and debug the two most common failures (401 and 403) without guessing.",
  analogy:
    "An API key is a door code shared by everyone in an office: simple, long-lived, and anyone who overhears it can get in. A bearer token is a visitor badge from reception: it expires at the end of the day and opens only certain floors (its scopes). OAuth is the reception procedure that hands out the badges.",
  howItWorks: [
    {
      heading: "Authentication vs authorization, 401 vs 403",
      blocks: [
        { type: "compare",
          left: { title: "401 Unauthorized", tone: "warning", blocks: [
            { type: "prose", md: "*Who are you?* The credential is missing, malformed, expired or unknown. The response must carry `WWW-Authenticate` naming the scheme the server accepts (for example `Bearer realm=\"orders\"`)." },
          ] },
          right: { title: "403 Forbidden", tone: "warning", blocks: [
            { type: "prose", md: "*You may not.* The server knows who you are, but this identity is not allowed to do this. Sending the same credential again will not help; you need more permission (a wider scope or role)." },
          ] },
          verdict: "Despite its name, 401 is about **authentication**; 403 is about **authorization** (RFC 9110 §15.5.2 and §15.5.4).",
        },
      ],
    },
    {
      heading: "Three common schemes",
      blocks: [
        { type: "bullets", items: [
          "**API key**: a long random string issued to an account or application, sent on every request in a header the provider documents. Simple; usually long-lived and broad, so rotation and least privilege are your job.",
          "**Bearer token** (RFC 6750): `Authorization: Bearer <token>`. Whoever *bears* the token is treated as the owner, so it is protected like a password. Usually short-lived (minutes to hours) and limited by scopes.",
          "**OAuth 2.0** (RFC 6749): not a token format but the framework that *issues* access tokens: client credentials for machine-to-machine pipelines, authorization code (with PKCE) when an app acts for a user.",
        ] },
        { type: "callout", tone: "tip", title: "Opaque tokens", md: "Some tokens are JWTs with readable claims, but a client should treat any access token as an opaque string: send it, and track when it expires. Only the server decides what it means." },
      ],
    },
    {
      heading: "Where credentials go, and where they never go",
      blocks: [
        { type: "callout", tone: "warning", title: "Never in the URL", md: "A key in `?api_key=...` is written to server access logs, proxy logs, browser history, `Referer` headers and error messages. TLS encrypts it on the wire but not in those places. RFC 6750 §2.3 also advises against putting bearer tokens in the query string." },
        { type: "bullets", style: "check", items: [
          "Send it in a header over HTTPS only.",
          "Load it from an environment variable or a secrets manager, never from source code.",
          "Mask it in logs (show at most the last few characters).",
          "Give each pipeline its own credential with the narrowest scope, so you can rotate or revoke one without breaking the others.",
        ] },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "sequence",
        title: "A 401 challenge, then an authenticated retry",
        desc: "The client calls without a credential and gets 401 with WWW-Authenticate: Bearer. It obtains a token, retries with Authorization: Bearer and receives 200. A read-only token trying a DELETE receives 403.",
        provenance: "conceptual",
        lanes: [
          { id: "client", label: "Client (pipeline)" },
          { id: "api", label: "API server" },
        ],
        nodes: [
          { id: "client", label: "Client", sub: "holds a token", lane: "client", shape: "actor" },
          { id: "api", label: "API server", sub: "checks credential and scope", lane: "api", shape: "service" },
        ],
        edges: [
          { id: "m1", from: "client", to: "api", label: "GET /orders/42 (no credential)", kind: "message" },
          { id: "r1", from: "api", to: "client", label: "401 + WWW-Authenticate: Bearer", kind: "return", tone: "warning" },
          { id: "m2", from: "client", to: "api", label: "GET /orders/42 + Authorization: Bearer", kind: "message", tone: "definition" },
          { id: "r2", from: "api", to: "client", label: "200 OK + JSON", kind: "return", tone: "result" },
          { id: "m3", from: "client", to: "api", label: "DELETE /orders/42 (read-only token)", kind: "message" },
          { id: "r3", from: "api", to: "client", label: "403 insufficient_scope", kind: "return", tone: "warning" },
        ],
        steps: [
          { label: "No credential: the server challenges with 401", show: ["client", "api", "m1", "r1"] },
          { label: "Valid bearer token: 200", show: ["m2", "r2"] },
          { label: "Valid identity, missing permission: 403", show: ["m3", "r3"] },
        ],
      },
    },
    {
      type: "comparison",
      title: "API key vs bearer token vs OAuth-issued token",
      columns: [{ title: "API key" }, { title: "Static bearer token" }, { title: "OAuth access token", tone: "result" }],
      rows: [
        { label: "Where sent", cells: ["Provider header, e.g. `X-Api-Key`", "`Authorization: Bearer`", "`Authorization: Bearer`"] },
        { label: "Lifetime", cells: ["Until rotated (often long)", "Varies; often long", "Short, with `expires_in`"], verdict: "neutral" },
        { label: "Permissions", cells: ["Often the whole account", "Fixed when issued", "Scopes requested per grant"] },
        { label: "Best fit", cells: ["Simple server-to-server", "Personal or service tokens", "Delegated access, machine clients"] },
        { label: "If leaked", cells: ["Valid until someone revokes it", "Valid until expiry or revocation", "Valid only until expiry"], verdict: "good" },
      ],
      note: "Typical properties; each provider documents its own lifetimes and header names.",
    },
  ],
  interactive: [{ widget: "api-auth-flow", caption: "Walk through obtaining a token and sending it, and see which mistakes produce 401 and which produce 403." }],
  syntax: {
    lang: "http",
    template: "Authorization: {scheme} {credentials}",
    parts: [
      { key: "scheme", label: "scheme", md: "Case-insensitive name: `Bearer` (RFC 6750) or `Basic` (RFC 7617, base64 of `user:password`, only over HTTPS)." },
      { key: "credentials", label: "credentials", md: "The token or encoded credentials. Treat it as a secret: never log or print it in full.", tone: "warning" },
    ],
  },
  examples: [
    {
      title: "A real 401 / 403 / 200 decision with bearer tokens",
      lang: "python",
      code: String.raw`import threading, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, HTTPServer

TOKENS = {"tok-read": {"orders:read"}, "tok-admin": {"orders:read", "orders:write"}}

class Api(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def reply(self, status, challenge=None):
        self.send_response(status)
        if challenge:
            self.send_header("WWW-Authenticate", challenge)
        self.send_header("Content-Length", "0")
        self.end_headers()
    def check(self, needed):
        scheme, _, token = self.headers.get("Authorization", "").partition(" ")
        if scheme.lower() != "bearer" or not token:
            return self.reply(401, 'Bearer realm="orders"')
        scopes = TOKENS.get(token)
        if scopes is None:
            return self.reply(401, 'Bearer realm="orders", error="invalid_token"')
        if needed not in scopes:
            return self.reply(403, 'Bearer error="insufficient_scope", scope="' + needed + '"')
        self.reply(200 if self.command == "GET" else 204)
    def do_GET(self):
        self.check("orders:read")
    def do_DELETE(self):
        self.check("orders:write")

server = HTTPServer(("127.0.0.1", 0), Api)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = "http://127.0.0.1:%d/orders/42" % server.server_port

def call(method, token=None):
    req = urllib.request.Request(url, method=method)
    if token:
        req.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.status, ""
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get("WWW-Authenticate", "")

for method, token in [("GET", None), ("GET", "tok-wrong"), ("GET", "tok-read"),
                      ("DELETE", "tok-read"), ("DELETE", "tok-admin")]:
    status, challenge = call(method, token)
    print(f"{method:<6} {str(token):<9} -> {status} {challenge}".rstrip())
server.shutdown()`,
      run: "cpython",
      output: { kind: "text", text: "GET    None      -> 401 Bearer realm=\"orders\"\nGET    tok-wrong -> 401 Bearer realm=\"orders\", error=\"invalid_token\"\nGET    tok-read  -> 200\nDELETE tok-read  -> 403 Bearer error=\"insufficient_scope\", scope=\"orders:write\"\nDELETE tok-admin -> 204" },
      walkthrough: [
        { lines: [4, 4], md: "Two demo tokens with different scopes. A real server would look tokens up in its authorization server or validate a signed token." },
        { lines: [15, 18], md: "Missing or non-Bearer credential: **401** with a `WWW-Authenticate` challenge naming the accepted scheme (RFC 6750 §3)." },
        { lines: [19, 21], md: "Unknown token: still **401**, now with `error=\"invalid_token\"`." },
        { lines: [22, 23], md: "Known token without the needed scope: **403** with `error=\"insufficient_scope\"`. Retrying with the same token cannot succeed." },
        { lines: [24, 24], md: "Authenticated and authorized: 200 for the read, 204 No Content for the delete." },
        { lines: [34, 43], md: "The client puts the token in the `Authorization` header. urllib raises `HTTPError` for 4xx, so the status and challenge are read from the exception." },
        { lines: [45, 48], md: "Five calls cover every branch; the output shows status and challenge for each." },
      ],
    },
    {
      title: "Why a key in the URL leaks: read the server's access log",
      lang: "python",
      code: String.raw`import threading, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer

access_log = []

class Api(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        access_log.append(self.requestline)   # what an access log records
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Length", "0")
        self.end_headers()

server = HTTPServer(("127.0.0.1", 0), Api)
threading.Thread(target=server.serve_forever, daemon=True).start()
base = "http://127.0.0.1:%d" % server.server_port

urllib.request.urlopen(base + "/orders?api_key=sk_demo_123456", timeout=5).close()
req = urllib.request.Request(base + "/orders", headers={"X-Api-Key": "sk_demo_123456"})
urllib.request.urlopen(req, timeout=5).close()
server.shutdown()

for line in access_log:
    print(line)
print("key visible in log lines:", sum("sk_demo" in line for line in access_log))`,
      run: "cpython",
      output: { kind: "text", text: "GET /orders?api_key=sk_demo_123456 HTTP/1.1\nGET /orders HTTP/1.1\nkey visible in log lines: 1" },
      walkthrough: [
        { lines: [6, 8], md: "`log_message` is called once per request; here it records the request line, which is what typical access logs store." },
        { lines: [18, 18], md: "First call: the key travels in the query string." },
        { lines: [19, 20], md: "Second call: the same key travels in a header." },
        { lines: [23, 25], md: "Only the query-string key appears in the log. Logs are copied, shipped and kept far longer than requests." },
      ],
    },
    {
      title: "Sending credentials with curl and requests",
      lang: "bash",
      code: `# API key in a documented header (name varies by provider)
curl https://api.example.test/orders -H "X-Api-Key: $ORDERS_API_KEY"
# Bearer token
curl https://api.example.test/orders -H "Authorization: Bearer $ORDERS_TOKEN"
# Python requests equivalent:
#   requests.get(url, headers={"Authorization": f"Bearer {os.environ['ORDERS_TOKEN']}"}, timeout=10)`,
      run: "none",
      outputNote: "Illustrative: `api.example.test` is a reserved example host, so these commands do not run. Credentials come from environment variables, so they are not stored in the shell script or the code.",
      walkthrough: [
        { lines: [1, 2], md: "An API key in a header. Check the provider's documentation for the exact header name." },
        { lines: [3, 4], md: "A bearer token in the standard `Authorization` header." },
        { lines: [5, 6], md: "The same with the `requests` library, reading the token from the environment and always setting a timeout." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Putting the key in the query string",
      wrong: { lang: "http", code: "GET /orders?api_key=sk_live_... HTTP/1.1" },
      right: { lang: "http", code: "GET /orders HTTP/1.1\nAuthorization: Bearer <token>" },
      why: "URLs are logged by servers and proxies and kept in history; headers are not logged by default. The example above shows the difference in a real access log.",
    },
    {
      title: "Committing the secret with the code",
      wrong: { lang: "python", code: "API_KEY = \"sk_live_8f2...\"  # in pipeline.py" },
      right: { lang: "python", code: "API_KEY = os.environ[\"ORDERS_API_KEY\"]  # set by the scheduler or a secrets manager" },
      why: "Git history keeps the secret even after you delete the line. Load credentials at run time and rotate any key that was ever committed.",
    },
    {
      title: "Retrying a 403 or treating it like a 401",
      wrong: { md: "Refreshing the token and retrying in a loop when the API answers 403." },
      right: { md: "On 401, refresh or re-obtain the token once and retry. On 403, stop and report: the identity needs more permission." },
      why: "403 means the server accepted who you are and refused the action. A new token with the same scopes changes nothing.",
    },
  ],
  whenToUse: [
    "API keys: simple server-to-server calls where the provider offers nothing else; keep one key per pipeline.",
    "Bearer tokens from OAuth client credentials: machine clients that should get short-lived, scoped access.",
    "OAuth authorization code with PKCE: an application that acts for a user who must approve access.",
  ],
  whenNotToUse: [
    "Do not use HTTP Basic or any credential over plain `http://`; the credential is readable by anyone on the path.",
    "Do not use a long-lived personal key in a shared production pipeline; ask for a service identity with its own credential.",
  ],
  interview: [
    { q: "What is the difference between 401 and 403?", a: "401 Unauthorized means the request lacks valid authentication (missing, expired or unknown credential) and must include a `WWW-Authenticate` challenge. 403 Forbidden means the server understood who you are but refuses the action; re-authenticating with the same identity will not help.", level: "Beginner" },
    { q: "Why should an API key never be in the URL?", a: "URLs end up in access logs, proxy logs, browser history, `Referer` headers and error reports. TLS encrypts the URL in transit but not in those stores. Send keys in a header.", level: "Beginner" },
    { q: "API key or OAuth token: which would you choose for a pipeline?", a: "Prefer OAuth client credentials when the provider supports them: tokens are short-lived and scoped, so a leak has a limited window. An API key is acceptable when it is the only option, if it is stored in a secrets manager, scoped narrowly and rotated.", level: "Intermediate" },
    { q: "What does \"bearer\" mean in a bearer token?", a: "Whoever holds the token can use it; there is no extra proof of possession (RFC 6750). It must therefore travel only over TLS and be stored and logged as carefully as a password.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "day:e105", label: "Daily lesson (engineer day 105): API authentication", href: "/daily/engineer/day/105" },
    { entryId: "day:a163", label: "Daily lesson (analyst day 163): REST API data, authentication and pagination", href: "/daily/analyst/day/163" },
    { entryId: "day:e122", label: "Daily lesson (engineer day 122): Configuration and secrets", href: "/daily/engineer/day/122" },
    { entryId: "note:python-api-integration", label: "Theory note: API integration in Python (auth headers)", href: "/notes/python-api-integration" },
    { entryId: "note:cloud-iam", label: "Theory note: cloud identity and access management", href: "/notes/cloud-iam" },
  ],
  practice: [
    { kind: "daily", ref: "e105", href: "/daily/engineer/day/105", label: "Day 105: API authentication (guided and independent tasks)" },
    { kind: "daily", ref: "a163", href: "/daily/analyst/day/163", label: "Analyst day 163: authentication and pagination" },
    { kind: "project", ref: "rest-api-to-postgres", href: "/projects-lab/rest-api-to-postgres", label: "Project: REST API to PostgreSQL" },
    { kind: "visual-tool", ref: "api", href: "/visual/api", label: "API Request and Response Studio" },
  ],
  revision: [
    "Authentication = who you are (401). Authorization = what you may do (403).",
    "401 must carry `WWW-Authenticate`; 403 will not succeed on retry with the same identity.",
    "API key: simple, long-lived, broad. Bearer token: short-lived, scoped. OAuth: the framework that issues tokens.",
    "Credentials go in headers over HTTPS, from env vars or a secrets manager; never in URLs, code or logs.",
  ],
  keyTerms: [
    { term: "Credential", md: "The secret a client presents to prove its identity: API key, token, or username and password." },
    { term: "Scope", md: "A named permission attached to a token, such as `orders:read`." },
    { term: "WWW-Authenticate", md: "Response header sent with 401 that names the authentication scheme(s) the server accepts." },
  ],
  references: [
    "RFC 9110 (HTTP Semantics): §11 HTTP Authentication, §15.5.2 401, §15.5.4 403",
    "RFC 6750 (OAuth 2.0 Bearer Token Usage)",
    "RFC 6749 (The OAuth 2.0 Authorization Framework)",
    "RFC 7617 (The Basic HTTP Authentication Scheme)",
  ],
});
