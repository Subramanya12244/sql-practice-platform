import { defineConceptNote } from "../../../lib/klib/types";

/** C2 (klib stage 2). Gap note: OAuth 2.0 grants (authorization code + PKCE, client credentials), scopes, access and refresh tokens. */
export default defineConceptNote({
  version: 1,
  id: "api-oauth2",
  subject: "apis",
  category: "Authentication and security",
  title: "OAuth 2.0: authorization code with PKCE, client credentials, scopes and tokens",
  difficulty: "Intermediate",
  summary: "OAuth 2.0 lets a client get a short-lived, scoped access token from an authorization server instead of handling a user's password: authorization code with PKCE when acting for a user, client credentials for machine-to-machine jobs.",
  keywords: ["oauth", "oauth 2.0", "oauth2", "pkce", "authorization code", "client credentials", "access token", "refresh token", "scope", "token endpoint", "authorization server", "code verifier", "code challenge"],
  tags: ["oauth", "authentication", "authorization", "tokens", "security"],
  estMinutes: 22,
  topics: ["api-oauth-2", "api-authentication", "api-bearer-tokens"],
  prerequisites: ["klib:api-authentication", "klib:api-headers", "klib:api-request-bodies"],
  related: ["klib:api-status-codes", "klib:api-http-fundamentals", "klib:api-webhooks", "klib:api-url-path-query-params"],
  status: "published",
  covers: { tags: ["oauth", "oauth 2.0", "access token", "refresh token"], notes: ["python-api-integration", "cloud-iam", "cloud-security"] },

  learn: [
    "The four OAuth 2.0 roles: resource owner, client, authorization server and resource server.",
    "How the authorization code grant with PKCE works, step by step, and what PKCE protects against.",
    "When to use the client credentials grant (pipelines, services) and why it has no user and usually no refresh token.",
    "What scopes, access tokens and refresh tokens are, and which older grants you should no longer use.",
  ],
  definition:
    "**OAuth 2.0** (RFC 6749) is an *authorization framework*: it defines how a **client** application obtains an **access token** from an **authorization server**, with the approval of the **resource owner** (a user) or on its own behalf, and then uses that token to call a **resource server** (the API). The token is usually sent as a bearer token (`Authorization: Bearer ...`, RFC 6750) and is limited by **scopes** and an expiry time.",
  why:
    "Without OAuth, an app that reads your calendar or a pipeline that pulls from a SaaS API would need a password or a permanent all-powerful key. OAuth replaces that with tokens that are short-lived, limited to named permissions and revocable, while the password stays with the authorization server. As a data engineer you will mostly meet the client credentials grant (a scheduled job authenticating as itself) and the authorization code grant (a tool connecting on behalf of a person).",
  analogy:
    "A hotel key card. You show your passport once at reception (the authorization server); reception gives you a card (access token) that opens only your room and the gym (scopes) until checkout (expiry). Door locks (the resource server) never see your passport; they only check the card. If the card stops working you go back to reception, not to the door.",
  howItWorks: [
    {
      heading: "Roles and endpoints",
      blocks: [
        { type: "glossary", items: [
          { term: "Resource owner", md: "The user who can grant access to their data." },
          { term: "Client", md: "The application that wants access: a web app, a mobile app, a CLI or a pipeline." },
          { term: "Authorization server", md: "Authenticates the user or client and issues tokens. Has an **authorization endpoint** (browser) and a **token endpoint** (back channel)." },
          { term: "Resource server", md: "The API that accepts access tokens and enforces their scopes." },
        ] },
        { type: "callout", tone: "definition", title: "Confidential vs public clients", md: "A **confidential** client (server-side app, pipeline) can keep a client secret. A **public** client (single-page app, mobile app, CLI) cannot, because its code runs on the user's device. PKCE exists so public clients can use the code grant safely; current guidance (RFC 9700) recommends it for every client." },
      ],
    },
    {
      heading: "Authorization code grant with PKCE",
      blocks: [
        { type: "steps", items: [
          { title: "Client makes a secret", md: "Generate a random `code_verifier` (43–128 characters) and derive `code_challenge = BASE64URL(SHA-256(code_verifier))` (method `S256`, RFC 7636). Also generate a random `state`." },
          { title: "Browser goes to the authorization endpoint", md: "`GET /authorize?response_type=code&client_id=...&redirect_uri=...&scope=orders:read&state=...&code_challenge=...&code_challenge_method=S256`." },
          { title: "User signs in and consents", md: "This happens on the authorization server's page; the client never sees the password." },
          { title: "Redirect back with a code", md: "The server redirects to `redirect_uri?code=...&state=...`. The client checks that `state` matches (CSRF protection)." },
          { title: "Client exchanges the code", md: "Back channel `POST /token` (form body) with `grant_type=authorization_code`, the `code`, the `redirect_uri` and the original `code_verifier`. The server hashes the verifier and compares it with the stored challenge.", tone: "definition" },
          { title: "Tokens", md: "The response is JSON: `access_token`, `token_type` (`Bearer`), `expires_in`, often `refresh_token` and the granted `scope`.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "What PKCE stops", md: "An attacker who intercepts the authorization `code` (for example through a malicious app registered for the same redirect scheme) cannot redeem it, because they do not have the `code_verifier`, which never left the client." },
      ],
    },
    {
      heading: "Client credentials grant (machine to machine)",
      blocks: [
        { type: "prose", md: "No user is involved: the client authenticates with its own credentials (client id and secret via HTTP Basic, or a stronger method such as a signed JWT assertion or mutual TLS) and asks for scopes directly: `POST /token` with `grant_type=client_credentials&scope=orders:read`. RFC 6749 §4.4.3 says a refresh token *should not* be included; the client simply requests a new access token when the old one expires." },
      ],
    },
    {
      heading: "Scopes, access tokens and refresh tokens",
      blocks: [
        { type: "bullets", items: [
          "**Scope**: a space-separated list of permission names the client asks for (`orders:read invoices:read`). The server may grant fewer; read the `scope` in the response.",
          "**Access token**: short-lived credential sent to the API on every call. Treat it as opaque: some are JWTs, some are random strings.",
          "**Refresh token**: longer-lived credential sent **only to the token endpoint** (`grant_type=refresh_token`) to get a new access token without asking the user again. Servers increasingly **rotate** it: each use returns a new refresh token and invalidates the old one.",
          "An expired or revoked access token makes the API answer **401** with `WWW-Authenticate: Bearer error=\"invalid_token\"`; a token without the needed scope gets **403** `insufficient_scope` (RFC 6750 §3.1).",
        ] },
        { type: "callout", tone: "warning", title: "Grants you should not use", md: "The **implicit** grant (token returned in the URL fragment) and the **resource owner password credentials** grant (the client collects the user's password) are deprecated by the OAuth 2.0 Security Best Current Practice (RFC 9700). Use authorization code with PKCE instead." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "sequence",
        title: "Authorization code grant with PKCE",
        desc: "The client sends the user's browser to the authorization server with a code challenge; after sign-in the server redirects back with a code; the client exchanges code plus verifier for tokens at the token endpoint and calls the API with the access token.",
        provenance: "conceptual",
        lanes: [
          { id: "user", label: "User + browser" },
          { id: "client", label: "Client app" },
          { id: "auth", label: "Authorization server" },
          { id: "api", label: "Resource server (API)" },
        ],
        nodes: [
          { id: "user", label: "User + browser", lane: "user", shape: "actor" },
          { id: "client", label: "Client app", sub: "holds code_verifier", lane: "client", shape: "service" },
          { id: "auth", label: "Authorization server", sub: "/authorize, /token", lane: "auth", shape: "service" },
          { id: "api", label: "API", sub: "checks token + scope", lane: "api", shape: "service" },
        ],
        edges: [
          { id: "e1", from: "client", to: "user", label: "redirect to /authorize + code_challenge, state", kind: "message" },
          { id: "e2", from: "user", to: "auth", label: "GET /authorize (sign in, consent)", kind: "message" },
          { id: "e3", from: "auth", to: "user", label: "302 to redirect_uri?code=...&state=...", kind: "return" },
          { id: "e4", from: "user", to: "client", label: "code + state (client checks state)", kind: "message" },
          { id: "e5", from: "client", to: "auth", label: "POST /token: code + code_verifier", kind: "message", tone: "definition" },
          { id: "e6", from: "auth", to: "client", label: "access_token, refresh_token, expires_in", kind: "return", tone: "result" },
          { id: "e7", from: "client", to: "api", label: "GET /orders, Authorization: Bearer ...", kind: "message" },
          { id: "e8", from: "api", to: "client", label: "200 OK (or 401 / 403)", kind: "return", tone: "result" },
        ],
        steps: [
          { label: "Client derives the challenge and redirects the browser", show: ["user", "client", "auth", "api", "e1"] },
          { label: "User signs in at the authorization server", show: ["e2"] },
          { label: "Server redirects back with a one-time code", show: ["e3", "e4"] },
          { label: "Back channel: code + verifier for tokens", show: ["e5", "e6"] },
          { label: "Client calls the API with the access token", show: ["e7", "e8"] },
        ],
      },
    },
    {
      type: "comparison",
      title: "Which grant?",
      columns: [{ title: "Authorization code + PKCE", tone: "result" }, { title: "Client credentials", tone: "definition" }, { title: "Implicit / password", tone: "warning" }],
      rows: [
        { label: "Acts for", cells: ["a user", "the client itself", "a user"] },
        { label: "Typical client", cells: ["web, mobile, CLI, BI connector", "pipeline, cron job, backend service", "legacy apps"] },
        { label: "User password seen by client", cells: ["never", "no user", "password grant: yes"] },
        { label: "Refresh token", cells: ["commonly", "should not be issued", "varies"] },
        { label: "Status", cells: ["recommended", "recommended for M2M", "deprecated (RFC 9700)"], verdict: "neutral" },
      ],
    },
  ],
  interactive: [{ widget: "api-auth-flow", caption: "Walk through the code grant with PKCE and the client credentials grant, and see which mistakes end in invalid_grant, 401 or 403." }],
  syntax: {
    lang: "http",
    template: "POST {token_endpoint} HTTP/1.1\nContent-Type: application/x-www-form-urlencoded\n{client_auth}\n\ngrant_type={grant}&{grant_params}",
    parts: [
      { key: "token_endpoint", label: "token endpoint", md: "The authorization server's token URL, for example `/oauth/token`." },
      { key: "client_auth", label: "client authentication", md: "Confidential clients: `Authorization: Basic base64(client_id:client_secret)` or another registered method. Public clients send only `client_id` in the body.", optional: true, tone: "warning" },
      { key: "grant", label: "grant type", md: "`authorization_code`, `client_credentials` or `refresh_token`.", tone: "definition" },
      { key: "grant_params", label: "grant parameters", md: "Code grant: `code`, `redirect_uri`, `code_verifier`. Client credentials: `scope`. Refresh: `refresh_token`." },
    ],
  },
  examples: [
    {
      title: "PKCE S256 with the RFC 7636 test vector",
      lang: "python",
      code: String.raw`import base64, hashlib, secrets

def s256(verifier):
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")

# Test vector from RFC 7636 Appendix B
verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
print("verifier :", verifier, len(verifier))
print("challenge:", s256(verifier))
print("matches RFC:", s256(verifier) == "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")

# A fresh verifier for a real login: 32 random bytes give 43 URL-safe characters
fresh = secrets.token_urlsafe(32)
print("fresh length:", len(fresh), "allowed:", 43 <= len(fresh) <= 128)`,
      run: "cpython",
      output: { kind: "text", text: "verifier : dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk 43\nchallenge: E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM\nmatches RFC: True\nfresh length: 43 allowed: True" },
      walkthrough: [
        { lines: [3, 5], md: "`S256`: SHA-256 of the ASCII verifier, then base64url **without** `=` padding, exactly as RFC 7636 §4.2 defines it." },
        { lines: [7, 11], md: "The verifier from RFC 7636 Appendix B produces the challenge printed in the RFC, so this implementation is checked against the standard." },
        { lines: [13, 15], md: "For a real login, generate the verifier with a cryptographic random source (`secrets`). Only its length is printed, because the value differs on every run." },
      ],
    },
    {
      title: "A local token endpoint: client credentials, code + PKCE, refresh rotation",
      lang: "python",
      code: String.raw`import base64, hashlib, json, threading, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlencode

def s256(v):
    return base64.urlsafe_b64encode(hashlib.sha256(v.encode()).digest()).rstrip(b"=").decode()

VERIFIER = "my-long-random-verifier-0123456789-abcdefghij"
CLIENTS = {"etl-job": "s3cret"}
CODES = {c: {"challenge": s256(VERIFIER), "scope": "orders:read"} for c in ("code-abc", "code-xyz")}
REFRESH, issued = {}, [0]

class TokenEndpoint(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def do_POST(self):
        form = {k: v[0] for k, v in parse_qs(self.rfile.read(int(self.headers["Content-Length"])).decode()).items()}
        grant = form.get("grant_type")
        if grant == "client_credentials":
            client, _, secret = base64.b64decode(self.headers.get("Authorization", "Basic ")[6:]).decode().partition(":")
            if CLIENTS.get(client) != secret:
                return self.reply(401, {"error": "invalid_client"})
            scope, with_refresh = form.get("scope", ""), False
        elif grant == "authorization_code":
            entry = CODES.pop(form.get("code"), None)  # a code works once
            if entry is None or s256(form.get("code_verifier", "")) != entry["challenge"]:
                return self.reply(400, {"error": "invalid_grant"})
            scope, with_refresh = entry["scope"], True
        elif grant == "refresh_token":
            scope = REFRESH.pop(form.get("refresh_token"), None)  # rotation: old token dies
            if scope is None:
                return self.reply(400, {"error": "invalid_grant"})
            with_refresh = True
        else:
            return self.reply(400, {"error": "unsupported_grant_type"})
        issued[0] += 1
        token = {"access_token": f"at-{issued[0]}", "token_type": "Bearer", "expires_in": 3600, "scope": scope}
        if with_refresh:
            token["refresh_token"] = f"rt-{issued[0]}"
            REFRESH[token["refresh_token"]] = scope
        self.reply(200, token)
    def reply(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

server = HTTPServer(("127.0.0.1", 0), TokenEndpoint)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/token"

def token(form, basic=None):
    headers = {"Content-Type": "application/x-www-form-urlencoded"}
    if basic:
        headers["Authorization"] = "Basic " + base64.b64encode(basic.encode()).decode()
    req = urllib.request.Request(url, data=urlencode(form).encode(), headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())

print("1 client credentials:", token({"grant_type": "client_credentials", "scope": "orders:read"}, basic="etl-job:s3cret"))
print("2 wrong secret      :", token({"grant_type": "client_credentials"}, basic="etl-job:guess"))
code_grant = {"grant_type": "authorization_code", "code": "code-abc", "code_verifier": VERIFIER}
status, tokens = token(code_grant)
print("3 code + verifier   :", status, tokens)
print("4 same code again   :", token(code_grant))
print("5 stolen code, no verifier:", token({"grant_type": "authorization_code", "code": "code-xyz", "code_verifier": "guess"}))
print("6 refresh           :", token({"grant_type": "refresh_token", "refresh_token": tokens["refresh_token"]}))
print("7 old refresh again :", token({"grant_type": "refresh_token", "refresh_token": tokens["refresh_token"]}))
server.shutdown()`,
      run: "cpython",
      output: { kind: "text", text: "1 client credentials: (200, {'access_token': 'at-1', 'token_type': 'Bearer', 'expires_in': 3600, 'scope': 'orders:read'})\n2 wrong secret      : (401, {'error': 'invalid_client'})\n3 code + verifier   : 200 {'access_token': 'at-2', 'token_type': 'Bearer', 'expires_in': 3600, 'scope': 'orders:read', 'refresh_token': 'rt-2'}\n4 same code again   : (400, {'error': 'invalid_grant'})\n5 stolen code, no verifier: (400, {'error': 'invalid_grant'})\n6 refresh           : (200, {'access_token': 'at-3', 'token_type': 'Bearer', 'expires_in': 3600, 'scope': 'orders:read', 'refresh_token': 'rt-3'})\n7 old refresh again : (400, {'error': 'invalid_grant'})" },
      walkthrough: [
        { lines: [8, 11], md: "Server state: one registered confidential client, two authorization codes that were issued with the challenge of `VERIFIER` (as if two users had just signed in), and a store of live refresh tokens." },
        { lines: [17, 18], md: "Token requests are **form-encoded** (RFC 6749 §4.1.3), not JSON. The `grant_type` decides the rest." },
        { lines: [19, 23], md: "Client credentials: the client authenticates with HTTP Basic. A wrong secret is `401 invalid_client`. No refresh token is issued (§4.4.3)." },
        { lines: [24, 28], md: "Code grant: the code is removed on first use, and the server recomputes `S256(code_verifier)` and compares it with the stored challenge. Any mismatch or reuse is `400 invalid_grant`. To stay short, this demo skips two checks a real server must also make (RFC 6749 §4.1.3): that the code was issued to the client now calling, and that `redirect_uri` matches the one sent to `/authorize`." },
        { lines: [29, 33], md: "Refresh grant with **rotation**: the old refresh token is removed and a new one issued, so a leaked, already-used refresh token is worthless." },
        { lines: [36, 49], md: "Token values are counters here only to keep the output repeatable; a real server issues long random tokens. Responses carry `Cache-Control: no-store` (§5.1)." },
        { lines: [66, 75], md: "Seven calls show the happy paths and the failures: wrong secret, replayed code, stolen code without the verifier, reused refresh token." },
      ],
    },
    {
      title: "The authorization request and token exchange on the wire",
      lang: "http",
      code: `GET /authorize?response_type=code&client_id=bi-tool&redirect_uri=https%3A%2F%2Fbi.example.test%2Fcb&scope=orders%3Aread&state=af0ifjsldkj&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&code_challenge_method=S256 HTTP/1.1
Host: auth.example.test

POST /token HTTP/1.1
Host: auth.example.test
Content-Type: application/x-www-form-urlencoded

grant_type=authorization_code&code=SplxlOBeZQQYbYS6WxSbIA&redirect_uri=https%3A%2F%2Fbi.example.test%2Fcb&client_id=bi-tool&code_verifier=dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk`,
      run: "none",
      outputNote: "Illustrative: hosts are reserved example names and the values are placeholders (the challenge/verifier pair is the RFC 7636 test vector). In a real flow the first request is made by the user's browser, and the second by the client over its back channel.",
      walkthrough: [
        { lines: [1, 2], md: "Front channel: the browser visits the authorization endpoint. Only the **challenge** travels here, never the verifier. Values are percent-encoded in the query." },
        { lines: [4, 8], md: "Back channel: the client posts the one-time `code` with the original **verifier** in a form body. A public client sends `client_id` in the body and no secret." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Skipping state (and PKCE) in the code flow",
      wrong: { md: "Redirecting to `/authorize` without `state` or `code_challenge`, and accepting any `code` that comes back." },
      right: { md: "Send a random `state` and an S256 `code_challenge`; on return, reject the response if `state` does not match, then redeem the code with the verifier." },
      why: "`state` stops cross-site request forgery into your callback; PKCE stops a stolen code from being redeemed. RFC 9700 recommends PKCE for all clients.",
    },
    {
      title: "Sending the refresh token to the API",
      wrong: { lang: "http", code: "GET /orders HTTP/1.1\nAuthorization: Bearer rt-2" },
      right: { lang: "http", code: "POST /token HTTP/1.1\nContent-Type: application/x-www-form-urlencoded\n\ngrant_type=refresh_token&refresh_token=rt-2" },
      why: "Refresh tokens are only for the token endpoint. Sending them to resource servers spreads a long-lived credential to more places that might log it.",
    },
    {
      title: "Using the password grant in a new integration",
      wrong: { md: "Asking users for their username and password and posting `grant_type=password`." },
      right: { md: "Use authorization code with PKCE (user present) or client credentials (no user)." },
      why: "The password grant exposes the user's password to the client and cannot support multi-factor sign-in properly; RFC 9700 says it must not be used.",
    },
    {
      title: "Requesting a token before every API call",
      wrong: { md: "A pipeline that posts to `/token` for each page it fetches." },
      right: { md: "Cache the access token until shortly before `expires_in` runs out (or until a 401 `invalid_token`), then get a new one." },
      why: "Token endpoints are often rate-limited, and the extra round trip slows every request.",
    },
  ],
  whenToUse: [
    "An application acts on behalf of a user and needs only some of their permissions: authorization code with PKCE.",
    "A pipeline, scheduled job or backend service calls an API as itself: client credentials.",
    "You want tokens that expire and can be revoked or narrowed with scopes, instead of a long-lived shared key.",
  ],
  whenNotToUse: [
    "The provider offers only API keys for server-to-server access: use the key securely; do not wrap it in a home-made OAuth flow.",
    "You need to know *who the user is* (sign-in): OAuth issues access tokens for APIs; identity is the job of OpenID Connect, a layer on top of OAuth 2.0.",
  ],
  interview: [
    { q: "What is PKCE and why does it exist?", a: "Proof Key for Code Exchange (RFC 7636). The client makes a random code_verifier, sends its SHA-256 hash (code_challenge) with the authorization request, and later proves possession by sending the verifier with the code to the token endpoint. An intercepted code is useless without the verifier, which protects public clients that cannot keep a secret; it is now recommended for all clients.", level: "Intermediate" },
    { q: "Authorization code vs client credentials?", a: "Authorization code involves a user who signs in and consents in the browser; the client gets tokens to act on that user's behalf. Client credentials has no user: the client authenticates as itself and gets a token for its own permissions, typical for pipelines and services.", level: "Beginner" },
    { q: "Why are access tokens short-lived when refresh tokens exist?", a: "A short lifetime limits the damage if an access token leaks, since it is sent on every API call. The refresh token, sent only to the token endpoint and often rotated on each use, lets the client get new access tokens without involving the user again.", level: "Intermediate" },
    { q: "Is OAuth 2.0 an authentication protocol?", a: "Not by itself. It is an authorization framework that issues access tokens for APIs. OpenID Connect adds an ID token and standard user info on top of OAuth 2.0 for sign-in.", level: "Advanced" },
  ],
  deeperReading: [
    { entryId: "day:e105", label: "Daily lesson (engineer day 105): API authentication, OAuth overview", href: "/daily/engineer/day/105" },
    { entryId: "day:a163", label: "Daily lesson (analyst day 163): API keys, pagination, retries", href: "/daily/analyst/day/163" },
    { entryId: "note:cloud-iam", label: "Theory note: cloud identity and access management", href: "/notes/cloud-iam" },
    { entryId: "note:cloud-security", label: "Theory note: cloud security", href: "/notes/cloud-security" },
  ],
  practice: [
    { kind: "daily", ref: "e105", href: "/daily/engineer/day/105", label: "Day 105: API authentication (guided and independent tasks)" },
    { kind: "visual-tool", ref: "api", href: "/visual/api", label: "API Request and Response Studio" },
  ],
  revision: [
    "Roles: resource owner, client, authorization server, resource server.",
    "User present: authorization code + PKCE (S256, state). No user: client credentials.",
    "Access token: short-lived, scoped, sent to the API. Refresh token: token endpoint only, often rotated.",
    "Implicit and password grants are deprecated (RFC 9700).",
    "Expired token: 401 invalid_token. Missing scope: 403 insufficient_scope.",
  ],
  keyTerms: [
    { term: "Code verifier / code challenge", md: "PKCE pair: a random secret kept by the client and its SHA-256 base64url hash sent in the authorization request." },
    { term: "Token endpoint", md: "Authorization server URL that exchanges a grant (code, client credentials, refresh token) for tokens." },
    { term: "Refresh token rotation", md: "Each refresh returns a new refresh token and invalidates the old one." },
  ],
  references: [
    "RFC 6749 (The OAuth 2.0 Authorization Framework)",
    "RFC 7636 (Proof Key for Code Exchange by OAuth Public Clients)",
    "RFC 6750 (OAuth 2.0 Bearer Token Usage)",
    "RFC 9700 (Best Current Practice for OAuth 2.0 Security)",
    "OpenID Connect Core 1.0 (for the identity layer mentioned)",
  ],
});
