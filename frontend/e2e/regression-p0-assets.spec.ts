/**
 * F1 (docs/reliability/F1-ASSET-CACHE-RECOVERY.md): an asset that is missing for a moment must not stay broken in that browser.
 *
 * Part 1 needs no build: a small fixture site with the real public/sw.js and public/_headers, served by the real serve-dist.mjs.
 *   E2E_BASE_URL=http://127.0.0.1:1 npx playwright test e2e/regression-p0-assets.spec.ts            (the URL only stops the dev server)
 *   ... E2E_ENGINES=firefox --project=firefox-desktop --project=firefox-mobile   (same for webkit)
 * Part 2 runs on a production build: add E2E_DIST=dist-site.
 * No screenshots, videos or traces (a trace holds screenshots).
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { AssetProxy } from "./asset-proxy";

test.use({ trace: "off", screenshot: "off", video: "off" });
test.describe.configure({ timeout: 60_000 });

const PUBLIC = join(process.cwd(), "public");
const HEADERS = readFileSync(join(PUBLIC, "_headers"), "utf8");
const OLD_HEADERS = `${HEADERS}\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n`;
const DEFAULT_CACHE = "public, max-age=0, must-revalidate";

/** Register the worker and wait until it controls this page. */
async function control(page: Page) {
  await page.evaluate(async () => { await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 30_000 }).toBe(true);
}
/**
 * Load the current page again. Playwright's Firefox (1.49) stops answering evaluate() about 0.1 s after page.reload() of a page that a
 * service worker controls (one navigation, one request; the old worker does it too), so a controlled Firefox page is opened again at
 * the same URL instead.
 */
async function again(page: Page) {
  const firefox = page.context().browser()?.browserType().name() === "firefox";
  if (firefox && await page.evaluate(() => Boolean(navigator.serviceWorker?.controller))) await page.goto(page.url());
  else await page.reload();
}
type Slots = { slots?: Record<string, { value?: unknown }> };
let slot = 0;
/** Run `task` in the page and wait for its result by polling, so an answer that never comes fails with a clear message. */
async function inPage<T>(page: Page, task: (path: string) => Promise<T>, path: string): Promise<T> {
  const id = `s${++slot}`;
  await page.evaluate(`void (() => { const slot = ((window.slots ??= {})[${JSON.stringify(id)}] = {}); (${task.toString()})(${JSON.stringify(path)}).then((v) => { slot.value = v; }); })()`);
  let value: unknown;
  await expect.poll(async () => { value = await page.evaluate((i) => (window as unknown as Slots).slots?.[i]?.value ?? null, id); return value !== null; }, { timeout: 30_000, message: `result for ${path}` }).toBe(true);
  return value as T;
}
/** import() a script in the page: its value, or "failed". */
const load = (page: Page, path: string) => inPage(page, (p) => import(p).then((m: { v: string }) => m.v, () => "failed"), path);
/** Add a stylesheet: the marker it sets on <html>, or "failed". */
const style = (page: Page, path: string) => inPage(page, (p) => new Promise<string>((ok) => {
  const l = document.createElement("link");
  l.rel = "stylesheet"; l.href = p;
  l.onload = () => ok(getComputedStyle(document.documentElement).getPropertyValue("--marker").trim());
  l.onerror = () => ok("failed");
  document.head.append(l);
}), path);
const get = (page: Page, path: string) => inPage(page, (p) => fetch(p).then(async (r) => ({ status: r.status, type: r.headers.get("content-type") ?? "", body: await r.text() }), () => ({ status: 0, type: "", body: "" })), path);
/** Cached paths and their stored statuses, over all caches. */
const cached = (page: Page) => page.evaluate(async () => {
  const out: Record<string, number> = {};
  for (const name of await caches.keys()) {
    const c = await caches.open(name);
    for (const r of await c.keys()) out[new URL(r.url).pathname] = (await c.match(r))!.status;
  }
  return out;
});

const KINDS = [
  { kind: "script", path: "/assets/late.js", text: 'export const v = "real";', type: "text/javascript", use: load, good: "real" },
  { kind: "stylesheet", path: "/assets/late.css", text: ":root{--marker:real}", type: "text/css", use: style, good: "real" },
] as const;

test.describe("asset recovery (fixture site)", () => {
  let dir = "";
  let proxy: AssetProxy;
  const put = (path: string, text: string) => { const f = join(dir, path); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); };

  test.beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), "df-assets-"));
    for (const [p, t] of [["index.html", "home"], ["learn/index.html", "learn"], ["404.html", "Page not found"]]) put(p, `<!doctype html><title>${t}</title><h1>${t}</h1>`);
    put("assets/good.js", 'export const v = "good";');
    put("data/x.json", '{"x":1}');
    put("sw.js", readFileSync(join(PUBLIC, "sw.js"), "utf8").replace('"__BUILD_ID__"', '"test"'));
    put("_headers", HEADERS);
    proxy = new AssetProxy();
    await proxy.start(dir);
  });
  test.afterEach(async () => { await proxy.stop(); rmSync(dir, { recursive: true, force: true }); });

  for (const k of KINDS) {
    test(`A+B: a missing ${k.kind} is a short-lived 404, is not stored, and loads once it exists (controlled)`, async ({ page }) => {
      await page.goto(`${proxy.origin}/`);
      await control(page);
      expect(await k.use(page, k.path)).toBe("failed");
      const first = proxy.of(k.path);
      expect(first.length, "one request and at most one retry").toBeLessThanOrEqual(2);
      for (const h of first) expect([h.status, h.cacheControl]).toEqual([404, DEFAULT_CACHE]);
      expect(Object.keys(await cached(page))).not.toContain(k.path);

      put(k.path, k.text);
      await again(page);
      expect(await k.use(page, k.path)).toBe(k.good);
      const res = await get(page, k.path);
      expect(res.body).toBe(k.text);
      expect(res.type).toContain(k.type);
      await expect.poll(async () => (await cached(page))[k.path], { timeout: 30_000 }).toBe(200);
    });

    test(`F: a missing ${k.kind} loads after a reload without a service worker`, async ({ page }) => {
      await page.goto(`${proxy.origin}/`);
      expect(await k.use(page, k.path)).toBe("failed");
      put(k.path, k.text);
      await again(page);
      expect(await k.use(page, k.path)).toBe(k.good);
    });

    test(`E: a ${k.kind} that fails once recovers in the same request, with no reload (controlled)`, async ({ page }) => {
      put(k.path, k.text);
      await page.goto(`${proxy.origin}/`);
      await control(page);
      await page.evaluate(() => { (window as unknown as { same: boolean }).same = true; });
      proxy.fail(k.path, 1);
      expect(await k.use(page, k.path)).toBe(k.good);
      expect(proxy.of(k.path).map((h) => h.status)).toEqual([404, 200]);
      expect(await page.evaluate(() => (window as unknown as { same?: boolean }).same)).toBe(true);
    });

    test(`healing: a ${k.kind} 404 stored for a year under the old rule is repaired by the new worker`, async ({ page }) => {
      put("_headers", OLD_HEADERS);
      await page.goto(`${proxy.origin}/`);
      expect(await k.use(page, k.path)).toBe("failed");
      expect(proxy.of(k.path)[0].cacheControl).toContain("immutable");
      put(k.path, k.text);
      put("_headers", HEADERS);
      await control(page);
      await again(page);
      expect(await k.use(page, k.path)).toBe(k.good);
    });
  }

  test("negative control: under the old rule the 404 is kept after the file exists", async ({ page, browserName }) => {
    put("_headers", OLD_HEADERS);
    await page.goto(`${proxy.origin}/`);
    for (const p of ["/assets/late.js", "/assets/late2.js"]) expect(await load(page, p)).toBe("failed");
    for (const p of ["/assets/late.js", "/assets/late2.js"]) put(p, 'export const v = "real";');
    await page.goto(`${proxy.origin}/learn`);
    const navigation = await load(page, "/assets/late.js");
    await again(page);
    const reload = await load(page, "/assets/late2.js");
    console.log(`[old rule] ${browserName}: new navigation "${navigation}" (${proxy.of("/assets/late.js").length} requests), reload "${reload}" (${proxy.of("/assets/late2.js").length} requests)`);
    // Observed, not assumed: Chromium keeps the 404 through both. Playwright's Firefox and WebKit builds ask the server again here
    // (which says nothing about every real Firefox or Safari profile), so for them only the outcome is logged.
    if (browserName === "chromium") {
      expect([navigation, reload]).toEqual(["failed", "failed"]);
      expect(proxy.of("/assets/late.js")).toHaveLength(1);
    }
  });

  test("D: a permanently missing script stops after one retry, every time", async ({ page }) => {
    await page.goto(`${proxy.origin}/`);
    await control(page);
    expect(await load(page, "/assets/never.js")).toBe("failed");
    await page.waitForTimeout(1500);
    expect(proxy.of("/assets/never.js").map((h) => h.status)).toEqual([404, 404]);
    const res = await get(page, "/assets/never.js");
    expect(res.status, "the real failure, not a made-up 200").toBe(404);
    expect(proxy.of("/assets/never.js")).toHaveLength(4);
  });

  test("a normal asset costs one request, then comes from the worker's cache", async ({ page }) => {
    await page.goto(`${proxy.origin}/`);
    await control(page);
    expect(await load(page, "/assets/good.js")).toBe("good");
    await expect.poll(async () => (await cached(page))["/assets/good.js"], { timeout: 30_000 }).toBe(200);
    await again(page);
    expect(await load(page, "/assets/good.js")).toBe("good");
    expect(proxy.of("/assets/good.js")).toHaveLength(1);
  });

  // The worker itself only ever stores `ok` responses, so it cannot create this entry; the audited fault is in the browser's HTTP
  // cache (the healing tests). The entry is planted here to check that a bad one, wherever it came from, is not served for ever.
  test("G: a failed response planted in Cache Storage is not served, and is replaced", async ({ page }) => {
    await page.goto(`${proxy.origin}/`);
    await control(page);
    expect(await load(page, "/assets/good.js")).toBe("good");
    await expect.poll(async () => (await cached(page))["/assets/good.js"]).toBe(200);
    await page.evaluate(async () => {
      for (const name of await caches.keys()) {
        const c = await caches.open(name);
        if (await c.match("/assets/good.js")) await c.put("/assets/good.js", new Response("missing", { status: 404 }));
      }
    });
    expect((await cached(page))["/assets/good.js"]).toBe(404);
    await again(page);
    expect(await load(page, "/assets/good.js")).toBe("good");
    await expect.poll(async () => (await cached(page))["/assets/good.js"]).toBe(200);
  });

  test("H: offline keeps visited pages and assets; what was never fetched fails instead of turning into HTML", async ({ page }) => {
    await page.goto(`${proxy.origin}/`);
    await control(page);
    await page.goto(`${proxy.origin}/`);
    await page.goto(`${proxy.origin}/learn`);
    expect(await load(page, "/assets/good.js")).toBe("good");
    expect((await get(page, "/data/x.json")).body).toBe('{"x":1}');
    await expect.poll(async () => Object.keys(await cached(page))).toEqual(expect.arrayContaining(["/", "/learn", "/assets/good.js", "/data/x.json"]));

    proxy.offline = true;
    await again(page);
    await expect(page.locator("h1")).toHaveText("learn");
    expect(await load(page, "/assets/good.js")).toBe("good");
    expect((await get(page, "/data/x.json")).body).toBe('{"x":1}');
    // The worker does not retry a dropped connection. Firefox's own network layer does (10 connections seen), so this is a loose bound.
    const before = proxy.of("/assets/never.js").length;
    expect(await load(page, "/assets/never.js")).toBe("failed");
    expect(proxy.of("/assets/never.js").length - before, "bounded while offline").toBeLessThan(20);
    const settled = proxy.of("/assets/never.js").length;
    await page.waitForTimeout(1500);
    expect(proxy.of("/assets/never.js").length, "no retry loop").toBe(settled);
    for (const path of ["/assets/never.js", "/data/never.json"]) {
      const res = await get(page, path);
      expect(res.status, path).not.toBe(200);
      expect(res.body, path).not.toContain("<h1>home</h1>");
    }
  });

  // Assets are sent with max-age=0, so the HTTP cache alone would refuse to answer offline; the worker asks it for the kept copy.
  test("H: offline after a new build emptied the asset cache, an asset the browser still holds loads", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", "Playwright's WebKit does not answer a worker's fetch from its HTTP cache offline, not even under the old one-year rule");
    await page.goto(`${proxy.origin}/`);
    await control(page);
    expect(await load(page, "/assets/good.js")).toBe("good");
    await expect.poll(async () => (await cached(page))["/assets/good.js"]).toBe(200);
    put("sw.js", readFileSync(join(PUBLIC, "sw.js"), "utf8").replace('"__BUILD_ID__"', '"next"'));
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())!.update(); });
    await expect.poll(async () => Object.keys(await cached(page)), { timeout: 30_000 }).not.toContain("/assets/good.js");
    await page.goto(`${proxy.origin}/learn`);
    await expect.poll(async () => Object.keys(await cached(page))).toContain("/learn");

    proxy.offline = true;
    await again(page);
    await expect(page.locator("h1")).toHaveText("learn");
    expect(await load(page, "/assets/good.js")).toBe("good");
  });

  test("the worker leaves other methods alone", async ({ page }) => {
    await page.goto(`${proxy.origin}/`);
    await control(page);
    const status = await page.evaluate(() => fetch("/assets/good.js", { method: "POST" }).then((r) => r.status));
    expect(status).toBe(405);
    expect(proxy.of("/assets/good.js")).toHaveLength(1);
  });
});

const DIST = process.env.E2E_DIST ? resolve(process.env.E2E_DIST) : "";
test.describe("asset recovery (production build)", () => {
  test.skip(!DIST || !existsSync(join(DIST, "index.html")), "set E2E_DIST to a production build (npm run build:site)");
  let proxy: AssetProxy;
  let documents = 0;
  test.beforeEach(async ({ page }) => {
    proxy = new AssetProxy();
    await proxy.start(DIST);
    await page.addInitScript(() => { try { localStorage.setItem("df.help.v1", JSON.stringify({ version: 1, onboarding: "skipped", tours: {} })); } catch { /* blocked */ } });
    const ready = () => page.waitForSelector("html[data-hydrated]", { timeout: 60_000 });
    await page.goto(`${proxy.origin}/`);
    await ready();
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 30_000 }).toBe(true);
    await page.goto(`${proxy.origin}/`);
    await ready();
    documents = 0;
    page.on("request", (r) => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) documents++; });
  });
  test.afterEach(async () => { await proxy.stop(); });

  /** Client-side navigation, like a click on an in-app link (which links are visible differs between desktop and mobile). */
  const go = (page: Page, path: string) => page.evaluate((p) => { history.pushState(null, "", p); dispatchEvent(new PopStateEvent("popstate")); }, path);

  test("C: a route chunk that fails once still opens the page, without a document reload", async ({ page }) => {
    proxy.failNext(/^\/assets\/.*\.js$/, 1);
    await go(page, "/flashcards");
    await expect.poll(() => proxy.picked, { timeout: 30_000 }).not.toBe("");
    await expect(page).toHaveURL(/\/flashcards$/);
    await expect(page.locator("main h1").first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("alert")).toHaveCount(0);
    expect(proxy.of(proxy.picked).map((h) => h.status)).toEqual([404, 200]);
    expect(documents, "no document reload").toBe(0);
  });

  test("D: a route chunk that is gone for good: bounded requests, at most one reload, and the page is still readable", async ({ page }) => {
    proxy.failNext(/^\/assets\/.*\.js$/, Infinity);
    await go(page, "/flashcards");
    await expect.poll(() => proxy.picked, { timeout: 30_000 }).not.toBe("");
    // chunkRecovery reloads once; the prerendered page then stays readable although its chunk cannot be loaded.
    await expect.poll(() => documents, { timeout: 30_000 }).toBe(1);
    await expect(page.locator("main h1").first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(6000);
    const settled = proxy.of(proxy.picked).length;
    await page.waitForTimeout(4000);
    expect(proxy.of(proxy.picked).length, "requests have stopped").toBe(settled);
    expect(settled).toBeLessThanOrEqual(10);
    expect(documents, "one reload, no loop").toBe(1);
    // Coming back to it inside the app, within the reload guard's minute: a message, not another reload.
    await page.goto(`${proxy.origin}/`);
    await page.waitForSelector("html[data-hydrated]", { timeout: 60_000 });
    documents = 0;
    await go(page, "/flashcards");
    await expect(page.getByText(/Could not load this page/)).toBeVisible({ timeout: 30_000 });
    expect(documents).toBe(0);
  });
});
