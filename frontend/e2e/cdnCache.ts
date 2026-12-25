import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BrowserContext, TestType } from "@playwright/test";

/**
 * Disk cache for the version-pinned CDN files the editor and debugger load (Monaco from jsDelivr, Pyodide and its packages).
 *
 * Every Playwright test gets a fresh browser context with an empty HTTP cache, so each test downloaded Monaco (≈4 MB) and
 * Pyodide (≈9 MB wasm plus packages) again. On a slow or shared connection that pushed Monaco past its 10 s load budget
 * (the app then correctly falls back to CodeMirror, which failed "?editor=monaco" tests) and Python past the test timeout.
 * Here the first request for a URL goes to the network and is stored; later requests in the run are answered from disk with
 * the original status and headers. Only immutable, versioned URLs are cached (the paths carry the package version), and only
 * successful responses. The real CDN is still exercised by the first request of each file and by the live check after deploy.
 *
 * Opt-in per spec: `useCdnCache(test)`. Set E2E_CDN_CACHE=0 to turn it off.
 */
const CDN = /^https:\/\/cdn\.jsdelivr\.net\/(npm\/monaco-editor@\d|pyodide\/v\d)/;
const DIR = process.env.E2E_CDN_CACHE_DIR ?? join(tmpdir(), "dataforge-e2e-cdn-cache");

type Stored = { status: number; headers: Record<string, string> };

function keyOf(url: string): string {
  return createHash("sha256").update(url).digest("hex");
}

export async function cacheCdn(context: BrowserContext): Promise<void> {
  if (process.env.E2E_CDN_CACHE === "0") return;
  mkdirSync(DIR, { recursive: true });
  await context.route(CDN, async (route) => {
    const request = route.request();
    if (request.method() !== "GET") return route.fallback();
    const key = keyOf(request.url());
    const body = join(DIR, `${key}.body`);
    const meta = join(DIR, `${key}.json`);
    if (existsSync(body) && existsSync(meta)) {
      const stored = JSON.parse(readFileSync(meta, "utf8")) as Stored;
      return route.fulfill({ status: stored.status, headers: stored.headers, body: readFileSync(body) });
    }
    let response;
    try {
      response = await route.fetch();
    } catch {
      return route.abort("failed");
    }
    const buffer = await response.body();
    if (response.status() === 200) {
      // Write under a unique name and rename, so a parallel worker never reads a half-written file.
      const tmp = `${body}.${process.pid}.${Date.now()}`;
      writeFileSync(tmp, buffer);
      renameSync(tmp, body);
      const headers = { ...response.headers() };
      delete headers["content-encoding"]; // the body Playwright returns is already decoded
      delete headers["content-length"];
      const tmpMeta = `${meta}.${process.pid}.${Date.now()}`;
      writeFileSync(tmpMeta, JSON.stringify({ status: 200, headers } satisfies Stored));
      renameSync(tmpMeta, meta);
    }
    return route.fulfill({ response, body: buffer });
  });
}

/** Register the cache for every test in the calling spec file. */
export function useCdnCache(test: TestType<any, any>): void { // eslint-disable-line @typescript-eslint/no-explicit-any
  test.beforeEach(async ({ context }: { context: BrowserContext }) => { await cacheCdn(context); });
}
