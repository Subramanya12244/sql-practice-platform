/**
 * Test-only timing probe for browser specs. It reads the browser's Navigation Timing, Playwright's per-request timing for the
 * assets that matter (PGlite engine files, the practice dataset, Pyodide) and wall-clock marks the test sets around its phases
 * (page load, database ready, each grade, each assertion). Nothing is sent anywhere: the result is printed to stdout and attached
 * to the test as `timing.json`, so it lands in the Playwright JSON/HTML report.
 *
 *   const t = startTiming(page, testInfo);
 *   await t.phase("page load", () => page.goto("/questions/q01-product-revenue"));
 *   await t.phase("database ready", () => expect(submit).toBeEnabled({ timeout: 120_000 }));
 *   ...
 *   await t.finish();   // in a finally block or at the end of the test
 *
 * Requests made by the PGlite and Pyodide web workers are reported by Playwright as page requests in Chromium, so they are
 * covered (the page's own `performance.getEntriesByType("resource")` would miss them).
 */
import { test, type Page, type Request, type TestInfo } from "@playwright/test";

/** Assets whose download time decides when the practice database or Python can start. */
export const HEAVY_ASSETS = /\/assets\/(pglite|initdb|libpg-query)[^/]*\.(wasm|data|js)(\?|$)|\/data\/northwind\.sql(\?|$)|pyodide/;

export type PhaseRecord = { name: string; startMs: number; endMs: number; ms: number; ok: boolean };
export type RequestRecord = {
  url: string;
  status: number | null;
  /** From request start to the last byte, in ms (Playwright request timing). */
  totalMs: number | null;
  /** From request start to the first response byte, in ms. */
  ttfbMs: number | null;
  /** Bytes on the wire (compressed), when the browser reports them. */
  transferBytes: number | null;
  encoding: string | null;
  cache: string | null;
  failed?: string;
  startMs: number;
};
export type NavigationRecord = {
  url: string;
  ttfbMs: number;
  domContentLoadedMs: number;
  loadMs: number;
  transferBytes: number;
};
export type TimingReport = {
  test: string;
  project: string;
  baseURL: string | undefined;
  totalMs: number;
  phases: PhaseRecord[];
  navigations: NavigationRecord[];
  requests: RequestRecord[];
};

export type Timing = {
  /** Run `fn` as a named Playwright step and record its wall-clock time (also when it throws). */
  phase<T>(name: string, fn: () => Promise<T>): Promise<T>;
  /** Navigation Timing of the current document (call after a navigation has settled). */
  navigation(): Promise<NavigationRecord | null>;
  /** Stop listening, attach `timing.json`, print a one-screen summary. Safe to call twice. */
  finish(): Promise<TimingReport>;
};

const round = (n: number) => Math.round(n);

export function startTiming(page: Page, testInfo: TestInfo, assets: RegExp = HEAVY_ASSETS): Timing {
  const t0 = Date.now();
  const phases: PhaseRecord[] = [];
  const navigations: NavigationRecord[] = [];
  const requests: RequestRecord[] = [];
  const started = new Map<Request, number>();
  let done: TimingReport | null = null;

  const onRequest = (r: Request) => { if (assets.test(r.url())) started.set(r, Date.now() - t0); };
  const record = async (r: Request, failed?: string) => {
    if (!started.has(r)) return;
    const startMs = started.get(r)!;
    started.delete(r);
    const tm = r.timing();
    const res = await r.response().catch(() => null);
    const sizes = await r.sizes().catch(() => null);
    const headers = res ? await res.allHeaders().catch(() => ({} as Record<string, string>)) : ({} as Record<string, string>);
    requests.push({
      url: r.url(),
      status: res?.status() ?? null,
      totalMs: tm.responseEnd >= 0 ? round(tm.responseEnd) : null,
      ttfbMs: tm.responseStart >= 0 ? round(tm.responseStart) : null,
      // Chromium reports 0 for requests made by a dedicated worker: treat that as unknown, not as an empty response.
      transferBytes: sizes && sizes.responseBodySize > 0 ? sizes.responseBodySize + sizes.responseHeadersSize : null,
      encoding: headers["content-encoding"] ?? null,
      cache: headers["cf-cache-status"] ?? null,
      ...(failed ? { failed } : {}),
      startMs,
    });
  };
  const onFinished = (r: Request) => void record(r);
  const onFailed = (r: Request) => void record(r, r.failure()?.errorText ?? "failed");
  page.on("request", onRequest);
  page.on("requestfinished", onFinished);
  page.on("requestfailed", onFailed);

  const navigation = async (): Promise<NavigationRecord | null> => {
    const nav = await page.evaluate(() => {
      const e = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      return e ? { url: e.name, ttfb: e.responseStart, dcl: e.domContentLoadedEventEnd, load: e.loadEventEnd, bytes: e.transferSize } : null;
    }).catch(() => null);
    if (!nav) return null;
    const rec = { url: nav.url, ttfbMs: round(nav.ttfb), domContentLoadedMs: round(nav.dcl), loadMs: round(nav.load), transferBytes: nav.bytes };
    navigations.push(rec);
    return rec;
  };

  const phase = async <T>(name: string, fn: () => Promise<T>): Promise<T> => {
    const startMs = Date.now() - t0;
    let ok = false;
    try {
      const out = await test.step(name, fn);
      ok = true;
      return out;
    } finally {
      const endMs = Date.now() - t0;
      phases.push({ name, startMs, endMs, ms: endMs - startMs, ok });
    }
  };

  const finish = async (): Promise<TimingReport> => {
    if (done) return done;
    page.off("request", onRequest);
    page.off("requestfinished", onFinished);
    page.off("requestfailed", onFailed);
    // Requests still downloading when the test ends: record them too (a stalled engine download is the usual reason).
    for (const [r, startMs] of started) {
      requests.push({ url: r.url(), status: null, totalMs: null, ttfbMs: null, transferBytes: null, encoding: null, cache: null, failed: `still pending after ${Date.now() - t0 - startMs} ms`, startMs });
    }
    started.clear();
    done = {
      test: testInfo.titlePath.join(" > "),
      project: testInfo.project.name,
      baseURL: testInfo.project.use.baseURL,
      totalMs: Date.now() - t0,
      phases,
      navigations,
      requests: requests.sort((a, b) => a.startMs - b.startMs),
    };
    await testInfo.attach("timing.json", { body: JSON.stringify(done, null, 2), contentType: "application/json" });
    const kb = (n: number | null) => (n == null ? "?" : `${Math.round(n / 1024)} KB`);
    const lines = [
      `timing: ${done.test} [${done.project}] total ${done.totalMs} ms`,
      ...phases.map((p) => `  phase ${p.ok ? "ok  " : "FAIL"} ${String(p.ms).padStart(7)} ms  ${p.name}`),
      ...navigations.map((n) => `  nav  ttfb ${n.ttfbMs} ms, DOMContentLoaded ${n.domContentLoadedMs} ms, load ${n.loadMs} ms  ${n.url}`),
      ...done.requests.map((r) => `  req  ${String(r.totalMs ?? "?").padStart(7)} ms (ttfb ${r.ttfbMs ?? "?"}) ${kb(r.transferBytes)} ${r.encoding ?? "identity"} cf=${r.cache ?? "-"} ${r.failed ?? r.status} ${r.url.replace(/^https?:\/\/[^/]+/, "")}`),
    ];
    console.log(lines.join("\n"));
    return done;
  };

  return { phase, navigation, finish };
}
