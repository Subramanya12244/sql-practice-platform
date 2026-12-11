/**
 * api-request-lifecycle: one HTTPS GET followed hop by hop (URL parsing, DNS, TCP, TLS 1.3, HTTP request, application,
 * database, response, client cache). Three scenarios: a cold first request, a second request over a kept-alive connection,
 * and a conditional request answered 304 Not Modified.
 * Fixed example data only: example.com names, a documentation IP (203.0.113.0/24, RFC 5737). No timings are shown: this
 * simulation does not measure anything, so it never claims how long a hop takes.
 */
import type { Scenario, Tone, WidgetStep } from "./core";

export interface FlowActor { id: string; label: string }
export interface FlowMessage { from: string; to: string; label: string; tone?: Tone; dashed?: boolean }

export interface LifecycleStep extends WidgetStep {
  /** Index of the message this step draws (all earlier ones stay visible). */
  msg: number;
  /** Which layer the step belongs to (shown as a tag). */
  layer: "Client" | "DNS" | "TCP" | "TLS" | "HTTP" | "Application" | "Database" | "Cache";
  /** The wire message or query at this step, verbatim. */
  raw?: { label: string; text: string };
  facts?: [string, string][];
}

export interface LifecycleScenario extends Scenario<LifecycleStep> {
  actors: FlowActor[];
  messages: FlowMessage[];
}

export const ACTORS: FlowActor[] = [
  { id: "client", label: "Client" },
  { id: "dns", label: "DNS resolver" },
  { id: "server", label: "Web server" },
  { id: "app", label: "App handler" },
  { id: "db", label: "Database" },
];

export const HOST = "api.example.com";
export const IP = "203.0.113.10";

/** Response body and its byte length (ASCII, so length = bytes): Content-Length is computed, never typed by hand. */
export const BODY_42 = `{"id":42,"status":"shipped","total":"129.90"}`;
export const BODY_43 = `{"id":43,"status":"packed","total":"18.50"}`;
const len = (s: string) => new TextEncoder().encode(s).length;

export const REQUEST_42 = `GET /orders/42 HTTP/1.1
Host: ${HOST}
Accept: application/json
Authorization: Bearer eyJhbGciOiJSUzI1NiJ9.…
User-Agent: shop-web/2.3`;

export const RESPONSE_42 = `HTTP/1.1 200 OK
Content-Type: application/json
Cache-Control: private, max-age=60
ETag: "v7-42"
Content-Length: ${len(BODY_42)}

${BODY_42}`;

const ORDER_SQL = "SELECT id, status, total FROM orders WHERE id = $1;";

interface Spec { m: FlowMessage; s: Omit<LifecycleStep, "msg"> }
const build = (id: string, label: string, blurb: string, specs: Spec[]): LifecycleScenario => ({
  id, label, blurb, actors: ACTORS, messages: specs.map((x) => x.m), steps: specs.map((x, i) => ({ ...x.s, msg: i })),
});

// Shared server-side half (app, database, back to the server).
const serverHalf = (id: number, body: string): Spec[] => [
  {
    m: { from: "server", to: "app", label: `route GET /orders/{id}` },
    s: { layer: "Application", title: "The server routes the request to a handler", text: `The web server parses the request line and headers, matches the path /orders/${id} to the order handler and passes it the request. The handler checks the Authorization header before doing any work; a missing or bad token would end here with 401.`, facts: [["Route", "GET /orders/{id}"], ["Path parameter", `id = ${id}`]] },
  },
  {
    m: { from: "app", to: "db", label: `query order ${id}` },
    s: { layer: "Database", title: "The handler queries the database", text: `The handler runs a parameterised query: the id travels as a bound parameter ($1 = ${id}), never pasted into the SQL text, which is what prevents SQL injection.`, raw: { label: "SQL sent to the database", text: `${ORDER_SQL}\n-- $1 = ${id}` } },
  },
  {
    m: { from: "db", to: "app", label: "1 row", dashed: true },
    s: { layer: "Database", title: "The database returns one row", text: `The database finds order ${id} by its primary key and returns one row. Zero rows would make the handler answer 404 Not Found.`, raw: { label: "Row returned", text: body } },
  },
  {
    m: { from: "app", to: "server", label: "200 + JSON", dashed: true },
    s: { layer: "Application", title: "The handler builds the response", text: "The handler serialises the row as JSON and chooses the status code and headers: 200 OK, the media type, how long the client may cache it, and an ETag that identifies this version of the order." },
  },
];

function cold(): LifecycleScenario {
  return build("cold", "First request (cold)", "Nothing is cached yet: the client must resolve the name, open a TCP connection and negotiate TLS before HTTP can start.", [
    {
      m: { from: "client", to: "client", label: "parse URL" },
      s: { layer: "Client", title: "The client parses the URL", text: `https://${HOST}/orders/42 splits into scheme https (so TLS on port 443 by default), host ${HOST} and path /orders/42. The client has no open connection and no cached address for this host.`, facts: [["Scheme", "https (port 443)"], ["Host", HOST], ["Path", "/orders/42"]] },
    },
    {
      m: { from: "client", to: "dns", label: `A? ${HOST}` },
      s: { layer: "DNS", title: "DNS lookup: which address is the host?", text: `The client asks its DNS resolver for the A record (IPv4 address) of ${HOST}. Clients usually also ask for AAAA (IPv6) in parallel.`, raw: { label: "DNS question", text: `${HOST}.  IN  A` } },
    },
    {
      m: { from: "dns", to: "client", label: `${IP} (TTL 300)`, dashed: true },
      s: { layer: "DNS", title: "The resolver answers with an address", text: `The answer is ${IP} with a time to live of 300 seconds, so the client may reuse it for five minutes without asking again.`, raw: { label: "DNS answer", text: `${HOST}.  300  IN  A  ${IP}` } },
    },
    {
      m: { from: "client", to: "server", label: "TCP SYN" },
      s: { layer: "TCP", title: "TCP handshake starts (SYN)", text: `The client opens a TCP connection to ${IP} port 443 by sending a SYN segment with its initial sequence number.`, facts: [["Destination", `${IP}:443`]] },
    },
    {
      m: { from: "server", to: "client", label: "TCP SYN-ACK", dashed: true },
      s: { layer: "TCP", title: "The server accepts (SYN-ACK)", text: "The server acknowledges the client's SYN and sends its own sequence number. When the client replies with ACK, the connection is open: a reliable, ordered byte stream in both directions." },
    },
    {
      m: { from: "client", to: "server", label: "ACK + TLS ClientHello" },
      s: { layer: "TLS", title: "TLS 1.3 ClientHello", text: `The client completes the TCP handshake and starts TLS. Its ClientHello names the host it wants (SNI, so one IP can serve many sites), the application protocols it speaks (ALPN) and a key share for the key exchange.`, facts: [["SNI", HOST], ["ALPN offered", "h2, http/1.1"], ["Versions", "TLS 1.3"], ["Key share", "x25519"]] },
    },
    {
      m: { from: "server", to: "client", label: "ServerHello … Finished", dashed: true },
      s: { layer: "TLS", title: "The server proves its identity", text: `The server replies with its key share (ServerHello), then, already encrypted, the chosen protocol, its certificate for ${HOST}, a signature proving it holds the certificate's private key, and Finished. The client checks the certificate chain and the host name before trusting it.`, facts: [["Messages", "ServerHello, EncryptedExtensions, Certificate, CertificateVerify, Finished"], ["ALPN selected", "http/1.1 (readable text here; with h2 the same fields travel in binary HEADERS frames)"]] },
    },
    {
      m: { from: "client", to: "server", label: "Finished + GET /orders/42" },
      s: { layer: "HTTP", title: "The encrypted HTTP request is sent", text: "After its own Finished message the client sends the HTTP request inside the encrypted channel: a request line (method, path, version) and headers. Host is required in HTTP/1.1; Accept says which media type the client wants back; Authorization carries the access token.", raw: { label: "HTTP request (inside TLS)", text: REQUEST_42 } },
    },
    ...serverHalf(42, BODY_42),
    {
      m: { from: "server", to: "client", label: "200 OK + headers + body", dashed: true },
      s: { layer: "HTTP", title: "The response travels back: 200 OK", text: `The status line says 200 OK. Content-Type tells the client how to parse the body, Content-Length (${len(BODY_42)} bytes) where it ends, Cache-Control that it may be reused for 60 seconds by this user only, and ETag names this version for later revalidation.`, raw: { label: "HTTP response", text: RESPONSE_42 } },
    },
    {
      m: { from: "client", to: "client", label: "parse JSON, cache, keep connection" },
      s: { layer: "Cache", title: "The client parses, caches and keeps the connection", text: `The client parses the JSON body, stores the response with its ETag "v7-42" for up to 60 seconds, keeps the DNS answer for 300 seconds and keeps the TLS connection open for the next request (HTTP/1.1 connections are persistent by default).` },
    },
  ]);
}

function warm(): LifecycleScenario {
  return build("warm", "Reused connection", "A second request a few seconds later: the address is cached and the TLS connection is still open, so HTTP starts at once.", [
    {
      m: { from: "client", to: "client", label: "reuse open connection" },
      s: { layer: "Client", title: "Connection reuse: no DNS, TCP or TLS", text: `The client still has a cached address for ${HOST} (TTL 300 s) and an idle TLS connection to it in its pool, so it skips the DNS lookup and both handshakes entirely. That is the main reason keep-alive matters.`, facts: [["DNS", "cached answer reused"], ["TCP + TLS", "existing connection reused"]] },
    },
    {
      m: { from: "client", to: "server", label: "GET /orders/43" },
      s: { layer: "HTTP", title: "The request goes straight out", text: "The request is written to the already-encrypted connection.", raw: { label: "HTTP request (inside TLS)", text: REQUEST_42.replace("/orders/42", "/orders/43") } },
    },
    ...serverHalf(43, BODY_43),
    {
      m: { from: "server", to: "client", label: "200 OK", dashed: true },
      s: { layer: "HTTP", title: "200 OK on the same connection", text: "The response comes back on the same connection. Nothing about the HTTP message itself changed; only the setup work before it disappeared.", raw: { label: "HTTP response", text: RESPONSE_42.replace(`"v7-42"`, `"v3-43"`).replace(`Content-Length: ${len(BODY_42)}`, `Content-Length: ${len(BODY_43)}`).replace(BODY_42, BODY_43) } },
    },
  ]);
}

function conditional(): LifecycleScenario {
  return build("revalidate", "Conditional request (304)", "The cached copy is older than max-age, so the client asks the server whether its version is still current.", [
    {
      m: { from: "client", to: "client", label: "cached copy is stale" },
      s: { layer: "Cache", title: "The cached response is stale", text: `More than 60 seconds have passed since the first response (Cache-Control: max-age=60), so the client may not use its copy without checking. It still holds the body and the ETag "v7-42".`, facts: [["Cached ETag", `"v7-42"`], ["Freshness", "expired (max-age=60)"]] },
    },
    {
      m: { from: "client", to: "server", label: `GET + If-None-Match: "v7-42"` },
      s: { layer: "HTTP", title: "A conditional GET with If-None-Match", text: `The client repeats the GET but adds If-None-Match with the ETag it holds: "send the body only if your current version is different".`, raw: { label: "HTTP request (inside TLS)", text: `${REQUEST_42}\nIf-None-Match: "v7-42"` } },
    },
    {
      m: { from: "server", to: "app", label: "route GET /orders/{id}" },
      s: { layer: "Application", title: "The handler computes the current ETag", text: "The handler needs the current version of order 42 to compare it with the one the client holds." },
    },
    {
      m: { from: "app", to: "db", label: "query order 42" },
      s: { layer: "Database", title: "The handler reads the order", text: "Same parameterised query as before.", raw: { label: "SQL sent to the database", text: `${ORDER_SQL}\n-- $1 = 42` } },
    },
    {
      m: { from: "db", to: "app", label: "1 row (unchanged)", dashed: true },
      s: { layer: "Database", title: "The order has not changed", text: `The row is the same version, so its ETag is still "v7-42": it matches the client's If-None-Match.` },
    },
    {
      m: { from: "app", to: "server", label: "304, no body", dashed: true },
      s: { layer: "Application", title: "Match: answer 304 without a body", text: "Because the versions match, the handler answers 304 Not Modified and sends no body." },
    },
    {
      m: { from: "server", to: "client", label: "304 Not Modified", dashed: true },
      s: { layer: "HTTP", title: "304 Not Modified", text: "A 304 response has no body. It repeats the validator and new caching headers so the client can refresh its stored copy.", raw: { label: "HTTP response", text: `HTTP/1.1 304 Not Modified\nCache-Control: private, max-age=60\nETag: "v7-42"` } },
    },
    {
      m: { from: "client", to: "client", label: "reuse cached body" },
      s: { layer: "Cache", title: "The client reuses its cached body", text: "The client shows the body it already had and treats it as fresh for another 60 seconds. Only headers crossed the network. If the order had changed, the server would have sent 200 with the new body and a new ETag." },
    },
  ]);
}

export const LIFECYCLE_SCENARIOS: LifecycleScenario[] = [cold(), warm(), conditional()];
