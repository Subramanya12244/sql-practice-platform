// @vitest-environment node
/**
 * Knowledge Library API widgets (D2): unit tests of the request-lifecycle, OAuth, retry and pagination simulators, plus
 * PGlite verification of every page the pagination widget shows (setup = the table at that moment, exact SQL, exact rows).
 */
import { afterAll, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import type { Cell } from "../site/lib/klib/widgets/core";
import { BODY_42, LIFECYCLE_SCENARIOS, RESPONSE_42 } from "../site/lib/klib/widgets/apiRequestLifecycle";
import { AUTH_SCENARIOS, CODE_CHALLENGE, CODE_VERIFIER, STATE } from "../site/lib/klib/widgets/apiAuthFlow";
import { POLICY_DEFAULTS, RETRY_SCENARIOS, RETRYABLE, SERVERS, simulateRetry } from "../site/lib/klib/widgets/apiRetryBackoff";
import { PAGE_SIZE, PAGINATION_SCENARIOS, decodeCursor, encodeCursor } from "../site/lib/klib/widgets/apiPagination";

const flowChecks = (sc: { actors: { id: string }[]; messages: { from: string; to: string }[]; steps: { msg: number; title: string; text: string }[] }) => {
  const ids = new Set(sc.actors.map((a) => a.id));
  for (const m of sc.messages) { expect(ids.has(m.from)).toBe(true); expect(ids.has(m.to)).toBe(true); }
  expect(sc.steps.map((s) => s.msg)).toEqual(sc.messages.map((_, i) => i));
  for (const s of sc.steps) { expect(s.title.length).toBeGreaterThan(5); expect(s.text.length).toBeGreaterThan(30); }
};

describe("api-request-lifecycle", () => {
  it("has the three scenarios with valid actors and one step per message", () => {
    expect(LIFECYCLE_SCENARIOS.map((s) => s.id)).toEqual(["cold", "warm", "revalidate"]);
    for (const sc of LIFECYCLE_SCENARIOS) flowChecks(sc);
  });
  it("cold start does DNS, TCP and TLS before HTTP; warm reuse skips them", () => {
    const layers = (id: string) => LIFECYCLE_SCENARIOS.find((s) => s.id === id)!.steps.map((s) => s.layer);
    const cold = layers("cold");
    expect(cold.indexOf("DNS")).toBeLessThan(cold.indexOf("TCP"));
    expect(cold.indexOf("TCP")).toBeLessThan(cold.indexOf("TLS"));
    expect(cold.indexOf("TLS")).toBeLessThan(cold.indexOf("HTTP"));
    for (const l of ["DNS", "TCP", "TLS"] as const) expect(layers("warm")).not.toContain(l);
  });
  it("Content-Length equals the body's byte length and 304 carries no body", () => {
    expect(RESPONSE_42).toContain(`Content-Length: ${Buffer.byteLength(BODY_42)}`);
    const r304 = LIFECYCLE_SCENARIOS.find((s) => s.id === "revalidate")!.steps.find((s) => s.raw?.text.startsWith("HTTP/1.1 304"))!;
    expect(r304.raw!.text).not.toMatch(/\n\n/);
    expect(LIFECYCLE_SCENARIOS.find((s) => s.id === "revalidate")!.steps.some((s) => s.raw?.text.includes(`If-None-Match: "v7-42"`))).toBe(true);
  });
  it("uses only documentation names and addresses, and claims no timings", () => {
    const all = JSON.stringify(LIFECYCLE_SCENARIOS);
    for (const ip of all.match(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g) ?? []) expect(ip.startsWith("203.0.113.")).toBe(true);
    expect(all).not.toMatch(/\b\d+\s?ms\b/);
  });
});

describe("api-auth-flow", () => {
  it("has valid flows", () => { for (const sc of AUTH_SCENARIOS) flowChecks(sc); });
  it("the PKCE challenge is BASE64URL(SHA-256(verifier)) and the verifier length is within RFC 7636 limits", () => {
    expect(createHash("sha256").update(CODE_VERIFIER).digest("base64url")).toBe(CODE_CHALLENGE);
    expect(CODE_VERIFIER.length).toBeGreaterThanOrEqual(43);
    expect(CODE_VERIFIER.length).toBeLessThanOrEqual(128);
  });
  it("success: the authorize URL carries state + S256 challenge, the token request carries the verifier, the API call a Bearer token", () => {
    const raw = AUTH_SCENARIOS.find((s) => s.id === "success")!.steps.map((s) => s.raw?.text ?? "").join("\n");
    expect(raw).toContain(`state=${STATE}`);
    expect(raw).toContain(`code_challenge=${CODE_CHALLENGE}&code_challenge_method=S256`);
    expect(raw).toContain(`code_verifier=${CODE_VERIFIER}`);
    expect(raw).toContain("grant_type=authorization_code");
    expect(raw).toContain("Cache-Control: no-store");
    expect(raw).toMatch(/Authorization: Bearer /);
  });
  it("state mismatch never reaches the token endpoint", () => {
    const sc = AUTH_SCENARIOS.find((s) => s.id === "state-mismatch")!;
    expect(sc.messages.some((m) => m.to === "as" && m.label.includes("/token"))).toBe(false);
    expect(sc.steps.at(-1)!.outcome?.tone).toBe("bad");
  });
  it("expired token: 401 invalid_token, refresh grant, then one retry that succeeds", () => {
    const sc = AUTH_SCENARIOS.find((s) => s.id === "expired")!;
    const raw = sc.steps.map((s) => s.raw?.text ?? "").join("\n");
    expect(raw).toContain(`401 Unauthorized\nWWW-Authenticate: Bearer realm="api", error="invalid_token"`);
    expect(raw).toContain("grant_type=refresh_token");
    expect(sc.steps.at(-1)!.outcome).toEqual({ tone: "ok", label: "200 OK" });
  });
  it("missing scope: 403 insufficient_scope naming the scope, and no retry", () => {
    const sc = AUTH_SCENARIOS.find((s) => s.id === "scope")!;
    expect(sc.steps.map((s) => s.raw?.text ?? "").join("\n")).toContain(`403 Forbidden\nWWW-Authenticate: Bearer realm="api", error="insufficient_scope", scope="orders:write"`);
    expect(sc.messages.filter((m) => m.from === "client" && m.to === "api")).toHaveLength(1);
  });
});

describe("api-retry-backoff", () => {
  const by = (id: string) => RETRY_SCENARIOS.find((s) => s.id === id)!;
  it("no retry fails on the first transient error", () => { expect(by("none").result).toEqual({ ok: false, attempts: 1, totalS: 0.2 }); });
  it("fixed, exponential and jitter all succeed on attempt 4 of the flaky server", () => {
    for (const id of ["fixed", "exponential", "jitter"]) expect(by(id).result).toMatchObject({ ok: true, attempts: 4 });
  });
  it("exponential waits double (0.5, 1) and honour Retry-After 2 as a minimum", () => {
    expect(by("exponential").events.filter((e) => e.kind === "wait").map((e) => +(e.end - e.start).toFixed(3))).toEqual([0.5, 1, 2]);
    expect(by("fixed").events.filter((e) => e.kind === "wait").map((e) => +(e.end - e.start).toFixed(3))).toEqual([1, 1, 2]);
  });
  it("a timeout attempt lasts exactly the per-attempt timeout", () => {
    const t = by("exponential").events.find((e) => e.label.endsWith("timeout"))!;
    expect(+(t.end - t.start).toFixed(3)).toBe(POLICY_DEFAULTS.timeoutS);
  });
  it("jitter delays lie within [0, min(cap, base × 2^(n-1))] (or equal Retry-After) and are deterministic", () => {
    for (const id of ["jitter", "down"]) {
      const sc = by(id);
      const waits = sc.events.filter((e) => e.kind === "wait");
      waits.forEach((w, i) => {
        const cap = Math.min(POLICY_DEFAULTS.capS, POLICY_DEFAULTS.baseS * 2 ** i);
        const jittered = Math.round(sc.draws[i] * cap * 1000) / 1000;
        expect(jittered).toBeGreaterThanOrEqual(0);
        expect(jittered).toBeLessThanOrEqual(cap);
        // The flaky server's 3rd reply is 429 with Retry-After: 2, which is a minimum wait.
        const retryAfter = id === "jitter" && i === 2 ? 2 : 0;
        expect(+(w.end - w.start).toFixed(3)).toBe(Math.max(jittered, retryAfter));
      });
      expect(simulateRetry("x", "x", "jitter", sc.server, "").events).toEqual(sc.events);
    }
  });
  it("a 400 is never retried, under any policy", () => {
    expect(RETRYABLE.has(400)).toBe(false);
    for (const k of ["fixed", "exponential", "jitter"] as const) expect(simulateRetry("b", "b", k, SERVERS.bad, "").result).toMatchObject({ ok: false, attempts: 1 });
  });
  it("a server that stays down is tried exactly maxAttempts times", () => {
    expect(by("down").result).toMatchObject({ ok: false, attempts: POLICY_DEFAULTS.maxAttempts });
  });
  it("every step's clock never goes backwards", () => {
    for (const sc of RETRY_SCENARIOS) for (let i = 1; i < sc.steps.length; i++) expect(sc.steps[i].clock).toBeGreaterThanOrEqual(sc.steps[i - 1].clock);
  });
});

describe("api-pagination", () => {
  const by = (id: string) => PAGINATION_SCENARIOS.find((s) => s.id === id)!;
  it("the cursor is opaque base64url and round-trips", () => {
    expect(encodeCursor(8)).toBe(Buffer.from('{"id":8}').toString("base64url"));
    expect(decodeCursor(encodeCursor(8))).toBe(8);
  });
  it("insert while paging: offset repeats post 8, the cursor repeats nothing", () => {
    expect(by("insert").summary.offset.duplicates).toEqual([8]);
    expect(by("insert").summary.cursor).toMatchObject({ duplicates: [], skipped: [] });
  });
  it("delete while paging: offset skips post 7, the cursor skips nothing", () => {
    expect(by("delete").summary.offset).toMatchObject({ duplicates: [], skipped: [7] });
    expect(by("delete").summary.cursor).toMatchObject({ duplicates: [], skipped: [] });
  });
  it("no change: both collect 10..1 exactly once", () => {
    for (const s of ["offset", "cursor"] as const) expect(by("stable").summary[s].collected).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  });
  it("the cursor never returns a row twice in any scenario, and requests decode to the last id seen", () => {
    for (const sc of PAGINATION_SCENARIOS) {
      expect(sc.summary.cursor.duplicates).toEqual([]);
      const pages = sc.steps.map((s) => s.cursor).filter((v) => v);
      for (let i = 1; i < pages.length; i++) {
        const after = new URL(`https://x${pages[i]!.request.slice(4)}`).searchParams.get("after")!;
        expect(decodeCursor(after)).toBe(pages[i - 1]!.rows.at(-1)!.id);
        expect(pages[i - 1]!.nextCursor).toBe(after);
      }
      for (const v of pages) expect(v!.rows.length).toBeLessThanOrEqual(PAGE_SIZE);
    }
  });
});

// ── PGlite verification of every page ────────────────────────────────────
const norm = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
let pg: PGlite | undefined;
afterAll(async () => { await pg?.close(); });
async function runRows(setup: string, sql: string): Promise<(string | null)[][]> {
  pg ??= await PGlite.create();
  await pg.exec("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  await pg.exec(setup);
  const res = await pg.exec(sql, { rowMode: "array" });
  const last = [...res].reverse().find((r) => r.fields.length > 0);
  return last ? last.rows.map((r) => (r as unknown as unknown[]).map(norm)) : [];
}
const expected = (rows: Cell[][]) => rows.map((r) => r.map(norm));

describe("api-pagination against PGlite", () => {
  for (const sc of PAGINATION_SCENARIOS) {
    it(`${sc.id}: every offset and cursor page matches PostgreSQL`, async () => {
      let n = 0;
      for (const st of sc.steps) for (const v of [st.offset, st.cursor]) {
        if (!v) continue;
        expect(await runRows(v.verify.setup, v.verify.sql), `${sc.id} ${v.strategy} page ${v.page}`).toEqual(expected(v.verify.rows));
        n++;
      }
      expect(n).toBeGreaterThanOrEqual(6);
    });
  }
});
