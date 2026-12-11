/**
 * api-retry-backoff: a client calling a deterministic flaky server on a VIRTUAL clock. The seconds are parameters of this
 * simulation (server response times, the client's timeout and backoff settings), not measurements of any real system.
 * Policies: no retry, fixed delay, exponential backoff (base × 2^(n-1), capped) and exponential backoff with full jitter
 * (random(0, that delay), from a seeded PRNG so every run is the same). A Retry-After header sets a minimum wait.
 * Only transient failures are retried (timeout, 429, 500, 502, 503, 504); a 400 is never retried.
 */
import { mulberry32, type Scenario, type Tone, type WidgetStep } from "./core";

export type PolicyKind = "none" | "fixed" | "exponential" | "jitter";
export interface Policy { kind: PolicyKind; maxAttempts: number; timeoutS: number; baseS: number; capS: number; fixedS: number; seed: number }
export const POLICY_DEFAULTS: Omit<Policy, "kind"> = { maxAttempts: 5, timeoutS: 2, baseS: 0.5, capS: 4, fixedS: 1, seed: 25 };

/** What the server does on attempt n: a status after `afterS` seconds, or no answer at all ("timeout"). */
export type Reply = { status: number; afterS: number; retryAfterS?: number } | { status: "timeout" };
export interface ServerScript { id: string; label: string; replies: (n: number) => Reply }

export const SERVERS: Record<"flaky" | "bad" | "down", ServerScript> = {
  flaky: {
    id: "flaky", label: "Flaky: 503, no answer, 429, then 200",
    replies: (n) => [{ status: 503, afterS: 0.2 }, { status: "timeout" } as const, { status: 429, afterS: 0.1, retryAfterS: 2 }][n - 1] ?? { status: 200, afterS: 0.3 },
  },
  bad: { id: "bad", label: "Rejects the request: 400", replies: () => ({ status: 400, afterS: 0.1 }) },
  down: { id: "down", label: "Down: 503 every time", replies: () => ({ status: 503, afterS: 0.2 }) },
};

export const RETRYABLE = new Set<number | "timeout">(["timeout", 429, 500, 502, 503, 504]);
const REASON: Record<string, string> = {
  "200": "200 OK", "400": "400 Bad Request", "429": "429 Too Many Requests", "503": "503 Service Unavailable", timeout: "no response (timeout)",
};

export interface RetryEvent { kind: "attempt" | "wait"; n: number; start: number; end: number; tone: Tone; label: string }
export interface RetryStep extends WidgetStep { events: number; clock: number }
export interface RetryScenario extends Scenario<RetryStep> {
  policy: Policy; server: ServerScript; events: RetryEvent[];
  result: { ok: boolean; attempts: number; totalS: number };
  /** The jitter draws used, in order (empty for other policies). */
  draws: number[];
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;
export const fmtS = (x: number) => `${Number(x.toFixed(2))} s`;

/** The policy's wait after attempt `n` failed, before Retry-After. Returns the value and a sentence explaining it. */
export function policyDelay(p: Policy, n: number, rand: () => number, draws: number[]): { s: number; why: string } {
  const exp = Math.min(p.capS, p.baseS * 2 ** (n - 1));
  switch (p.kind) {
    case "none": return { s: 0, why: "" };
    case "fixed": return { s: p.fixedS, why: `fixed delay ${fmtS(p.fixedS)}` };
    case "exponential": return { s: exp, why: `min(cap ${fmtS(p.capS)}, ${p.baseS} × 2^${n - 1}) = ${fmtS(exp)}` };
    case "jitter": {
      const r = rand();
      draws.push(r);
      const s = r3(r * exp);
      return { s, why: `random ${r.toFixed(3)} × min(cap ${fmtS(p.capS)}, ${p.baseS} × 2^${n - 1} = ${fmtS(exp)}) = ${fmtS(s)}` };
    }
  }
}

export const POLICY_TEXT: Record<PolicyKind, string> = {
  none: "No retry: the first failure is final.",
  fixed: "Fixed delay: wait the same 1 s before every retry.",
  exponential: "Exponential backoff: wait 0.5 s, 1 s, 2 s, 4 s (doubling, capped at 4 s).",
  jitter: "Exponential backoff with full jitter: wait a random time between 0 and the exponential delay, so many clients do not retry in lockstep.",
};

export function simulateRetry(id: string, label: string, kind: PolicyKind, server: ServerScript, blurb: string): RetryScenario {
  const policy: Policy = { kind, ...POLICY_DEFAULTS };
  const rand = mulberry32(policy.seed);
  const draws: number[] = [];
  const events: RetryEvent[] = [];
  const steps: RetryStep[] = [{
    events: 0, clock: 0, title: "The setup",
    text: `${POLICY_TEXT[kind]} At most ${policy.maxAttempts} attempts, and each attempt is abandoned after ${fmtS(policy.timeoutS)} without an answer. Server: ${server.label}. Times are virtual seconds chosen for this simulation.`,
  }];
  let t = 0;
  let ok = false;
  let n = 0;
  for (n = 1; n <= policy.maxAttempts; n++) {
    const reply = server.replies(n);
    const timedOut = reply.status === "timeout";
    const end = r3(t + (timedOut ? policy.timeoutS : (reply as { afterS: number }).afterS));
    const code = reply.status;
    const success = typeof code === "number" && code < 400;
    const retryable = RETRYABLE.has(code);
    events.push({ kind: "attempt", n, start: t, end, tone: success ? "ok" : retryable ? "warn" : "bad", label: `#${n} ${timedOut ? "timeout" : code}` });
    const ra = !timedOut && (reply as { retryAfterS?: number }).retryAfterS;
    let text = `Sent at ${fmtS(t)}. `;
    if (timedOut) text += `No response arrives, so after ${fmtS(policy.timeoutS)} the client abandons the attempt. The server may still have done the work, which is why a retried POST needs an Idempotency-Key.`;
    else text += `The server answers ${REASON[String(code)]} at ${fmtS(end)}.${ra ? ` It also sends Retry-After: ${ra}, the minimum wait it asks for.` : ""}`;
    t = end;
    if (success) {
      ok = true;
      steps.push({ events: events.length, clock: t, title: `Attempt ${n}: ${REASON[String(code)]}`, text: `${text} Done.` });
      break;
    }
    if (!retryable) {
      steps.push({ events: events.length, clock: t, title: `Attempt ${n}: ${REASON[String(code)]}, not retried`, text: `${text} A 4xx client error such as 400 means the request itself is wrong; sending the same request again cannot succeed, so the client stops and reports the error.` });
      break;
    }
    if (kind === "none") {
      steps.push({ events: events.length, clock: t, title: `Attempt ${n}: ${REASON[String(code)]}, no retry`, text: `${text} The policy does not retry, so this transient failure reaches the user even though a later attempt would have worked.` });
      break;
    }
    if (n === policy.maxAttempts) {
      steps.push({ events: events.length, clock: t, title: `Attempt ${n}: ${REASON[String(code)]}, attempts used up`, text: `${text} That was attempt ${n} of ${policy.maxAttempts}, so the client gives up and reports the failure instead of retrying forever.` });
      break;
    }
    steps.push({ events: events.length, clock: t, title: `Attempt ${n}: ${REASON[String(code)]}`, text: `${text} This failure is transient, so the policy allows another attempt.` });
    const d = policyDelay(policy, n, rand, draws);
    const wait = ra ? Math.max(d.s, ra) : d.s;
    const why = ra && ra > d.s ? `${d.why}, raised to Retry-After ${fmtS(ra)}` : d.why;
    events.push({ kind: "wait", n, start: t, end: r3(t + wait), tone: "muted", label: `wait ${fmtS(wait)}` });
    steps.push({ events: events.length, clock: r3(t + wait), title: `Wait ${fmtS(wait)} before attempt ${n + 1}`, text: `Backoff: ${why}. The client sleeps until ${fmtS(r3(t + wait))}, giving the server time to recover.` });
    t = r3(t + wait);
  }
  const attempts = events.filter((e) => e.kind === "attempt").length;
  steps.push({
    events: events.length, clock: t,
    title: ok ? `Result: success after ${attempts} attempts` : `Result: failed after ${attempts} ${attempts === 1 ? "attempt" : "attempts"}`,
    text: ok
      ? `The request succeeded at ${fmtS(t)} on the virtual clock, after ${attempts - 1} retries.${kind === "jitter" ? " The waits are random, so a crowd of clients spreads out instead of hitting the recovering server at the same moment." : ""}`
      : `The client reports failure at ${fmtS(t)}. ${server.id === "bad" ? "Fix the request instead of retrying it." : kind === "none" ? "With retries, this flaky server would have answered 200 on attempt 4." : "Capping attempts keeps a dead dependency from tying up the client; a circuit breaker can stop calling it for a while."}`,
  });
  return { id, label, blurb, policy, server, events, result: { ok, attempts, totalS: t }, draws, steps };
}

export const RETRY_SCENARIOS: RetryScenario[] = [
  simulateRetry("none", "No retry", "none", SERVERS.flaky, "The flaky server, with a client that never retries."),
  simulateRetry("fixed", "Fixed delay", "fixed", SERVERS.flaky, "The flaky server, retried after the same delay each time."),
  simulateRetry("exponential", "Exponential", "exponential", SERVERS.flaky, "The flaky server, retried with doubling delays."),
  simulateRetry("jitter", "Exponential + jitter", "jitter", SERVERS.flaky, "The flaky server, retried with random delays up to the exponential value (seed 25)."),
  simulateRetry("bad", "400: not retried", "jitter", SERVERS.bad, "A server that rejects the request itself: the error is not transient."),
  simulateRetry("down", "Server down", "jitter", SERVERS.down, "A server that keeps failing: the client stops after the maximum number of attempts."),
];
