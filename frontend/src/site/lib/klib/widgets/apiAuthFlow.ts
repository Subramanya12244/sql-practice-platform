/**
 * api-auth-flow: the OAuth 2.0 authorization code grant with PKCE (RFC 6749 §4.1, RFC 7636, RFC 6750 for Bearer errors),
 * between the user's browser, the client application's backend, the authorization server and the API (resource server).
 * Scenarios: success, a state mismatch (login CSRF is stopped), an expired access token renewed with the refresh token, and a
 * token without the needed scope (403 insufficient_scope).
 * All values are fixed examples (example.com hosts, the RFC 6749 sample code). The PKCE challenge is the real
 * BASE64URL(SHA-256(verifier)) of the verifier shown; src/test/klibWidgetsApi.test.ts recomputes it.
 */
import type { Scenario, Tone, WidgetStep } from "./core";
import type { FlowActor, FlowMessage } from "./apiRequestLifecycle";

export interface AuthStep extends WidgetStep {
  msg: number;
  /** Front channel = through the browser (visible in the address bar/history); back channel = server to server. */
  channel: "front" | "back" | "local";
  raw?: { label: string; text: string };
  /** What the client app holds after this step. */
  clientHolds: [string, string][];
  outcome?: { tone: Tone; label: string };
}
export interface AuthScenario extends Scenario<AuthStep> { actors: FlowActor[]; messages: FlowMessage[] }

export const AUTH_ACTORS: FlowActor[] = [
  { id: "browser", label: "Browser (user)" },
  { id: "client", label: "Client app" },
  { id: "as", label: "Authorization server" },
  { id: "api", label: "API" },
];

export const CLIENT_ID = "shop-web";
export const REDIRECT_URI = "https://app.example.com/callback";
export const STATE = "q8Zt3vR1";
export const CODE_VERIFIER = "kX9q2LwT7nR4pV1sY8bZ3mC6dF0hJ5gA2eW9uQ7iO4t";
/** BASE64URL(SHA-256(CODE_VERIFIER)), method S256. */
export const CODE_CHALLENGE = "5r6VndVMwSIfj3we81VT5Cu4zDc7ZHoyEyi0fWmZM_o";
export const CODE = "SplxlOBeZQQYbYS6WxSbIA";
const AT = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1XzEyMyIsInNjb3BlIjoib3JkZXJzOnJlYWQifQ.…";
const enc = encodeURIComponent;

const AUTHORIZE_URL = `https://auth.example.com/authorize?response_type=code&client_id=${CLIENT_ID}&redirect_uri=${enc(REDIRECT_URI)}&scope=${enc("orders:read")}&state=${STATE}&code_challenge=${CODE_CHALLENGE}&code_challenge_method=S256`;

interface Spec { m: FlowMessage; s: Omit<AuthStep, "msg"> }
const build = (id: string, label: string, blurb: string, specs: Spec[]): AuthScenario => ({
  id, label, blurb, actors: AUTH_ACTORS, messages: specs.map((x) => x.m), steps: specs.map((x, i) => ({ ...x.s, msg: i })),
});

const SESSION: [string, string][] = [["session.state", STATE], ["session.code_verifier", `${CODE_VERIFIER.slice(0, 10)}… (secret, never sent until the token request)`]];
const TOKENS: [string, string][] = [["access_token", "eyJhbGciOi… (expires in 3600 s, scope orders:read)"], ["refresh_token", "8xLOxBtZp8… (kept server-side)"]];

/** The common start: redirect to the authorization server, sign-in and consent. */
const start = (): Spec[] => [
  {
    m: { from: "browser", to: "client", label: "click “Sign in”" },
    s: { channel: "front", clientHolds: [], title: "The user clicks Sign in", text: "The browser asks the client app (a web app with a backend) to sign the user in. The app never sees the user's password: it will send the user to the authorization server instead.", raw: { label: "Request", text: "GET /login HTTP/1.1\nHost: app.example.com" } },
  },
  {
    m: { from: "client", to: "browser", label: "302 → /authorize?…" },
    s: { channel: "front", clientHolds: SESSION, title: "The app creates state and a PKCE pair, then redirects", text: `The app generates a random state value (${STATE}) and a random code_verifier, keeps both in the user's session, and sends only code_challenge = BASE64URL(SHA-256(code_verifier)). The redirect lists what it wants: an authorization code, for client ${CLIENT_ID}, scope orders:read, returned to ${REDIRECT_URI}.`, raw: { label: "Response", text: `HTTP/1.1 302 Found\nLocation: ${AUTHORIZE_URL}` } },
  },
  {
    m: { from: "browser", to: "as", label: "GET /authorize?…" },
    s: { channel: "front", clientHolds: SESSION, title: "The browser follows the redirect", text: "The browser opens the authorization server's /authorize endpoint with those parameters. The server checks that the client_id is registered and that the redirect_uri exactly matches one registered for it.", raw: { label: "Request", text: `GET ${AUTHORIZE_URL.replace("https://auth.example.com", "")} HTTP/1.1\nHost: auth.example.com` } },
  },
  {
    m: { from: "as", to: "browser", label: "sign-in + consent page" },
    s: { channel: "front", clientHolds: SESSION, title: "The authorization server asks the user", text: "The user signs in on the authorization server's own page (so only it ever sees the password) and is asked to allow shop-web to read their orders." },
  },
  {
    m: { from: "browser", to: "as", label: "credentials + “Allow”" },
    s: { channel: "front", clientHolds: SESSION, title: "The user signs in and approves", text: "The authorization server authenticates the user and records the consent for scope orders:read. It stores the code_challenge together with the code it is about to issue." },
  },
];

const callback = (state: string): Spec => ({
  m: { from: "as", to: "browser", label: "302 → callback?code=…&state=…" },
  s: { channel: "front", clientHolds: SESSION, title: "Redirect back with a one-time code", text: `The authorization server redirects the browser to the registered redirect_uri with a short-lived, single-use authorization code and the state value it received. The code alone is useless without the code_verifier.`, raw: { label: "Response", text: `HTTP/1.1 302 Found\nLocation: ${REDIRECT_URI}?code=${CODE}&state=${state}` } },
});

function success(): AuthScenario {
  return build("success", "Sign-in succeeds", "The full authorization code flow with PKCE, ending with an API call that carries the access token.", [
    ...start(),
    callback(STATE),
    {
      m: { from: "browser", to: "client", label: "GET /callback?code=…&state=…" },
      s: { channel: "front", clientHolds: SESSION, title: "The browser delivers the code to the app", text: "The browser requests the callback URL, so the app receives the code and the state.", raw: { label: "Request", text: `GET /callback?code=${CODE}&state=${STATE} HTTP/1.1\nHost: app.example.com` } },
    },
    {
      m: { from: "client", to: "client", label: "state matches session ✓" },
      s: { channel: "local", clientHolds: SESSION, title: "The app checks state", text: `The state in the callback (${STATE}) equals the one stored in this user's session, so this response belongs to a sign-in this browser started. Otherwise an attacker could inject their own code (login CSRF).`, outcome: { tone: "ok", label: "state matches" } },
    },
    {
      m: { from: "client", to: "as", label: "POST /token (code + code_verifier)" },
      s: { channel: "back", clientHolds: SESSION, title: "The app exchanges the code for tokens (back channel)", text: "Server to server, the app sends the code, the same redirect_uri and the original code_verifier, and authenticates itself as the client. The authorization server hashes the verifier and compares it with the stored code_challenge: only the party that started the flow can redeem the code.", raw: { label: "Request", text: `POST /token HTTP/1.1\nHost: auth.example.com\nContent-Type: application/x-www-form-urlencoded\nAuthorization: Basic c2hvcC13ZWI6…\n\ngrant_type=authorization_code&code=${CODE}&redirect_uri=${enc(REDIRECT_URI)}&code_verifier=${CODE_VERIFIER}` } },
    },
    {
      m: { from: "as", to: "client", label: "200 {access_token, refresh_token}", dashed: true },
      s: { channel: "back", clientHolds: TOKENS, title: "Tokens are issued", text: "The verifier matches, the code is marked used, and the authorization server returns a Bearer access token valid for one hour plus a refresh token. Responses that contain tokens must not be cached.", raw: { label: "Response", text: `HTTP/1.1 200 OK\nContent-Type: application/json\nCache-Control: no-store\n\n{"access_token":"${AT.slice(0, 20)}…","token_type":"Bearer","expires_in":3600,"refresh_token":"8xLOxBtZp8…","scope":"orders:read"}` } },
    },
    {
      m: { from: "client", to: "api", label: "GET /orders + Bearer token" },
      s: { channel: "back", clientHolds: TOKENS, title: "The app calls the API with the access token", text: "The access token goes in the Authorization header with the Bearer scheme. Whoever holds a bearer token can use it, so it is only ever sent over TLS and never put in a URL.", raw: { label: "Request", text: `GET /orders HTTP/1.1\nHost: api.example.com\nAuthorization: Bearer ${AT.slice(0, 20)}…` } },
    },
    {
      m: { from: "api", to: "api", label: "validate token ✓" },
      s: { channel: "local", clientHolds: TOKENS, title: "The API validates the token", text: "The API checks the signature (issued by the trusted authorization server), the expiry (exp), the audience (aud is this API) and that the scope includes orders:read.", outcome: { tone: "ok", label: "token valid" } },
    },
    {
      m: { from: "api", to: "client", label: "200 OK + orders", dashed: true },
      s: { channel: "back", clientHolds: TOKENS, title: "200 OK", text: "The request is authenticated and authorised, so the API returns the user's orders.", raw: { label: "Response", text: `HTTP/1.1 200 OK\nContent-Type: application/json\n\n[{"id":42,"status":"shipped"}]` }, outcome: { tone: "ok", label: "200 OK" } },
    },
  ]);
}

function stateMismatch(): AuthScenario {
  const evil = "ATTACKER9";
  return build("state-mismatch", "State mismatch", "A callback arrives whose state is not the one this browser's session stored: the app refuses it before any token request.", [
    ...start(),
    {
      m: { from: "as", to: "browser", label: "302 → callback?code=…&state=ATTACKER9" },
      s: { channel: "front", clientHolds: SESSION, title: "A forged callback reaches the browser", text: `Here the callback carries a code and state=${evil} from a flow the attacker started in their own browser, for example through a link or a hidden image on another site. If the app accepted it, the victim would be signed in to the attacker's account (login CSRF).`, raw: { label: "Response", text: `HTTP/1.1 302 Found\nLocation: ${REDIRECT_URI}?code=AttackersCode77&state=${evil}` } },
    },
    {
      m: { from: "browser", to: "client", label: "GET /callback?…&state=ATTACKER9" },
      s: { channel: "front", clientHolds: SESSION, title: "The app receives the callback", text: "The browser delivers the forged code and state to the app's callback URL.", raw: { label: "Request", text: `GET /callback?code=AttackersCode77&state=${evil} HTTP/1.1\nHost: app.example.com` } },
    },
    {
      m: { from: "client", to: "client", label: "state ≠ session ✕", tone: "bad" },
      s: { channel: "local", clientHolds: SESSION, title: "State does not match: stop", text: `The callback's state (${evil}) is not the value stored in this session (${STATE}). The app discards the code and never calls the token endpoint. PKCE would also block it, because the attacker's code was bound to the attacker's code_verifier.`, outcome: { tone: "bad", label: "state mismatch" } },
    },
    {
      m: { from: "client", to: "browser", label: "400 sign-in failed", tone: "bad", dashed: true },
      s: { channel: "front", clientHolds: [], title: "The user sees an error and can retry", text: "The app clears the pending sign-in from the session and shows an error. No tokens were issued to this session.", raw: { label: "Response", text: "HTTP/1.1 400 Bad Request\nContent-Type: text/html\n\n<p>Sign-in failed. Please try again.</p>" }, outcome: { tone: "bad", label: "no tokens" } },
    },
  ]);
}

function expired(): AuthScenario {
  const held: [string, string][] = [["access_token", "eyJhbGciOi… (expired)"], ["refresh_token", "8xLOxBtZp8…"]];
  const renewed: [string, string][] = [["access_token", "eyJraWQiOi… (new, expires in 3600 s)"], ["refresh_token", "tGzv3JOkF0… (rotated; the old one is now invalid)"]];
  return build("expired", "Expired access token", "An hour later the access token has expired: the API answers 401, the app uses the refresh token, then retries once.", [
    {
      m: { from: "client", to: "api", label: "GET /orders + old token" },
      s: { channel: "back", clientHolds: held, title: "The app calls the API with its stored token", text: "The app still holds the access token from the earlier sign-in and sends it as before.", raw: { label: "Request", text: `GET /orders HTTP/1.1\nHost: api.example.com\nAuthorization: Bearer eyJhbGciOi…` } },
    },
    {
      m: { from: "api", to: "api", label: "exp is in the past ✕", tone: "bad" },
      s: { channel: "local", clientHolds: held, title: "The API finds the token expired", text: "The signature is fine, but the exp claim is earlier than now, so the token no longer proves anything.", outcome: { tone: "bad", label: "token expired" } },
    },
    {
      m: { from: "api", to: "client", label: "401 invalid_token", tone: "bad", dashed: true },
      s: { channel: "back", clientHolds: held, title: "401 Unauthorized with a Bearer challenge", text: "401 means the request lacks valid authentication. The WWW-Authenticate header says why (error=\"invalid_token\"), so the client knows a new token, not a different request, is needed.", raw: { label: "Response", text: `HTTP/1.1 401 Unauthorized\nWWW-Authenticate: Bearer realm="api", error="invalid_token", error_description="The access token expired"` }, outcome: { tone: "bad", label: "401" } },
    },
    {
      m: { from: "client", to: "as", label: "POST /token (refresh_token)" },
      s: { channel: "back", clientHolds: held, title: "The app uses the refresh token", text: "Without involving the user, the app asks the authorization server for a new access token with the refresh_token grant.", raw: { label: "Request", text: "POST /token HTTP/1.1\nHost: auth.example.com\nContent-Type: application/x-www-form-urlencoded\nAuthorization: Basic c2hvcC13ZWI6…\n\ngrant_type=refresh_token&refresh_token=8xLOxBtZp8…" } },
    },
    {
      m: { from: "as", to: "client", label: "200 new tokens", dashed: true },
      s: { channel: "back", clientHolds: renewed, title: "New access token (and a rotated refresh token)", text: "The authorization server issues a fresh access token. Many servers also rotate the refresh token, so a stolen old one stops working.", raw: { label: "Response", text: `HTTP/1.1 200 OK\nContent-Type: application/json\nCache-Control: no-store\n\n{"access_token":"eyJraWQiOi…","token_type":"Bearer","expires_in":3600,"refresh_token":"tGzv3JOkF0…"}` } },
    },
    {
      m: { from: "client", to: "api", label: "retry GET /orders + new token" },
      s: { channel: "back", clientHolds: renewed, title: "The app retries the request once", text: "The original request is repeated with the new token. Retrying once is right here; if it fails again, the user must sign in again.", raw: { label: "Request", text: `GET /orders HTTP/1.1\nHost: api.example.com\nAuthorization: Bearer eyJraWQiOi…` } },
    },
    {
      m: { from: "api", to: "client", label: "200 OK", dashed: true },
      s: { channel: "back", clientHolds: renewed, title: "200 OK", text: "The new token is valid, so the API answers normally.", outcome: { tone: "ok", label: "200 OK" } },
    },
  ]);
}

function missingScope(): AuthScenario {
  const held: [string, string][] = [["access_token", "eyJhbGciOi… (valid, scope orders:read)"]];
  return build("scope", "Missing scope (403)", "A valid token that was granted only orders:read is used to create an order: authenticated, but not allowed.", [
    {
      m: { from: "client", to: "api", label: "POST /orders + Bearer token" },
      s: { channel: "back", clientHolds: held, title: "The app tries to create an order", text: "The token is current, but the user only approved reading orders.", raw: { label: "Request", text: `POST /orders HTTP/1.1\nHost: api.example.com\nAuthorization: Bearer eyJhbGciOi…\nContent-Type: application/json\n\n{"sku":"MUG-01","qty":1}` } },
    },
    {
      m: { from: "api", to: "api", label: "scope lacks orders:write ✕", tone: "bad" },
      s: { channel: "local", clientHolds: held, title: "Valid identity, missing permission", text: "Signature, expiry and audience pass, so the API knows who is calling. The scope claim is orders:read, and this endpoint requires orders:write.", outcome: { tone: "warn", label: "insufficient scope" } },
    },
    {
      m: { from: "api", to: "client", label: "403 insufficient_scope", tone: "bad", dashed: true },
      s: { channel: "back", clientHolds: held, title: "403 Forbidden, not 401", text: "403 means the caller is authenticated but not permitted. The Bearer challenge names the scope that is needed.", raw: { label: "Response", text: `HTTP/1.1 403 Forbidden\nWWW-Authenticate: Bearer realm="api", error="insufficient_scope", scope="orders:write"` }, outcome: { tone: "bad", label: "403" } },
    },
    {
      m: { from: "client", to: "client", label: "do not retry; ask for orders:write" },
      s: { channel: "local", clientHolds: held, title: "Retrying cannot help", text: "Refreshing the token would return the same scope, so the app must not retry. It can start a new authorization request with scope orders:write, and the user decides whether to grant it.", outcome: { tone: "warn", label: "needs new consent" } },
    },
  ]);
}

export const AUTH_SCENARIOS: AuthScenario[] = [success(), stateMismatch(), expired(), missingScope()];
