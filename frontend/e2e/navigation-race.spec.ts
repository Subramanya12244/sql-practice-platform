/**
 * Leaving a page while its chunks still load must arrive at the new page. Firefox and WebKit abort running imports when a navigation
 * starts, and chunkRecovery used to take that for a missing chunk and reload the old page, which cancelled the navigation.
 *
 * Runs on a production build behind AssetProxy, which holds or fails answers on demand, so the order of events is fixed:
 *   E2E_BASE_URL=http://127.0.0.1:1 E2E_DIST=dist-site npx playwright test e2e/navigation-race.spec.ts --retries=0
 *   ... E2E_ENGINES=firefox --project=firefox-desktop --project=firefox-mobile   (same for webkit)
 * Playwright's WebKit fires `beforeunload`; Safari on iOS does not. The "without beforeunload" test covers the other signal, in Chromium.
 */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { AssetProxy, type Gate } from "./asset-proxy";

const DIST = process.env.E2E_DIST ? resolve(process.env.E2E_DIST) : "";
/** Longer than CHUNK_RELOAD_DELAY_MS (250): a wrong reload would have started by then. */
const RELOAD_WOULD_SHOW = 700;
const [A, B, C] = ["/flashcards", "/cheatsheet", "/shortcuts"];
/** The chunks each route imports itself: its page, and for B and C also its content. */
const OWN: Record<string, RegExp> = { [A]: /^\/assets\/FlashcardsPage-/, [B]: /^\/assets\/(CheatsheetPage|cheatsheet)-/, [C]: /^\/assets\/(ShortcutsPages|shortcuts)-/ };

test.use({ trace: "off", screenshot: "off", video: "off" });
test.describe.configure({ timeout: 60_000 });

/** Client-side navigation, like a click on an in-app link (which links are visible differs between desktop and mobile). */
const go = (page: Page, path: string) => page.evaluate((p) => { history.pushState(null, "", p); dispatchEvent(new PopStateEvent("popstate")); }, path);
const exactly = (path: string) => new RegExp(`^${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
/** The heading in a page's prerendered HTML, to tell the page on screen from the one before it (which stays until the next is loaded). */
const heading = (path: string) => (/<main[\s\S]*?<h1[^>]*>([\s\S]*?)<\/h1>/.exec(readFileSync(join(DIST, path, "index.html"), "utf8"))?.[1] ?? "").replace(/<[^>]+>/g, "").trim();
/** Wait until a request is held, and return its path. */
const held = async (gate: Gate, what: string) => { await expect.poll(() => gate.seen.length, { timeout: 15_000, message: `request for ${what}` }).toBeGreaterThan(0); return gate.seen[0]; };
const hydrated = (page: Page) => page.waitForSelector("html[data-hydrated]", { timeout: 30_000 });

for (const controlled of [true, false]) {
  test.describe(`navigation while chunks load (${controlled ? "with" : "without"} a service worker)`, () => {
    test.skip(!DIST || !existsSync(join(DIST, "index.html")), "set E2E_DIST to a production build (npm run build:site)");
    test.use({ serviceWorkers: controlled ? "allow" : "block" });
    let proxy: AssetProxy;
    /** Documents requested by the main frame since `mark()`. */
    let documents: string[] = [];
    /** Page errors (unhandled rejections included) and console errors that are not the browser's own note about a failed request. */
    let problems: string[] = [];
    const mark = () => { documents = []; problems = []; };

    test.beforeEach(async ({ page }) => {
      proxy = new AssetProxy();
      await proxy.start(DIST);
      await page.addInitScript(() => { try { localStorage.setItem("df.help.v1", JSON.stringify({ version: 1, onboarding: "skipped", tours: {} })); } catch { /* blocked */ } });
      page.on("request", (r) => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) documents.push(new URL(r.url()).pathname); });
      page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
      page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|blocked because of a disallowed MIME type|Failed to load ‘\S+\/assets\/\S+’\. A ServiceWorker intercepted/i.test(m.text())) problems.push(`console: ${m.text()}`); });
      await page.goto(`${proxy.origin}/`);
      await hydrated(page);
      if (controlled) {
        await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 30_000 }).toBe(true);
        await page.goto(`${proxy.origin}/`);
        await hydrated(page);
      } else expect(await page.evaluate(() => Boolean(navigator.serviceWorker?.controller))).toBe(false);
      mark();
    });
    test.afterEach(async () => { await proxy.stop(); });

    /** The visitor is on `path`, the page works, and nothing went wrong on the way. */
    async function arrived(page: Page, path: string) {
      await expect(page).toHaveURL(`${proxy.origin}${path}`, { timeout: 15_000 });
      await hydrated(page);
      expect(heading(path)).not.toBe("");
      await expect(page.locator("main h1").first()).toHaveText(heading(path), { timeout: 15_000 });
      await expect(page.getByText(/Could not load this page/)).toHaveCount(0);
      await expect(page.locator("div.h-0\\.5.animate-pulse"), "the loading bar has stopped").toHaveCount(0);
      expect(problems, "no page or console errors").toEqual([]);
    }
    /** Start a client-side navigation to `path` and wait until its chunk is requested and kept waiting. */
    async function stuckOn(page: Page, path: string) {
      const gate = proxy.hold(OWN[path]);
      await go(page, path);
      return { gate, chunk: await held(gate, `a chunk of ${path}`) };
    }

    for (const [how, leave] of Object.entries({
      "a typed address": (page: Page) => page.goto(`${proxy.origin}${B}`, { waitUntil: "commit" }),
      "location.assign": (page: Page) => page.evaluate((p) => { setTimeout(() => location.assign(p)); }, B),
      "a link": (page: Page) => page.evaluate((p) => { const a = Object.assign(document.createElement("a"), { href: p }); document.body.append(a); setTimeout(() => a.click()); }, B),
    })) {
      test(`1: a chunk is delayed, then ${how} opens another document`, async ({ page }) => {
        const { gate } = await stuckOn(page, A);
        const target = proxy.hold(exactly(B));
        const leaving = leave(page).catch((e: Error) => e);
        await held(target, B);
        await page.waitForTimeout(RELOAD_WOULD_SHOW);
        target.release(); gate.release();
        await leaving;
        await arrived(page, B);
        expect(documents).toEqual([B]);
      });
    }

    test("1+4: chunks are delayed, then two quick client-side navigations; the last one wins", async ({ page }) => {
      const { gate } = await stuckOn(page, A);
      await go(page, B);
      await go(page, C);
      gate.release();
      await arrived(page, C);
      await page.waitForTimeout(RELOAD_WOULD_SHOW);
      expect(documents).toEqual([]);
      expect(await page.evaluate(() => location.pathname)).toBe(C);
    });

    test("2: the chunk of a route that was left fails: the new route is not reloaded", async ({ page }) => {
      const { gate, chunk } = await stuckOn(page, A);
      await go(page, C);
      proxy.fail(chunk);
      gate.release();
      await arrived(page, C);
      await expect.poll(() => proxy.of(chunk).length).toBeGreaterThan(0);
      await page.waitForTimeout(RELOAD_WOULD_SHOW);
      expect(proxy.of(chunk).every((h) => h.status === 404)).toBe(true);
      expect(documents).toEqual([]);
      await arrived(page, C);
    });

    test("2: both chunks of a route that was left fail: the new route is not reloaded", async ({ page }) => {
      const { gate } = await stuckOn(page, B);
      await expect.poll(() => new Set(gate.seen).size, { timeout: 15_000 }).toBe(2);
      const chunks = [...new Set(gate.seen)];
      await go(page, C);
      for (const c of chunks) proxy.fail(c);
      gate.release();
      for (const c of chunks) await expect.poll(() => proxy.of(c).length).toBeGreaterThan(0);
      await page.waitForTimeout(RELOAD_WOULD_SHOW);
      expect(documents).toEqual([]);
      await arrived(page, C);
    });

    test("2+13: the chunk fails with a real 404 while a slow document is on its way", async ({ page }) => {
      const { gate, chunk } = await stuckOn(page, A);
      const target = proxy.hold(exactly(B));
      const leaving = page.goto(`${proxy.origin}${B}`, { waitUntil: "commit" }).catch((e: Error) => e);
      await held(target, B);
      proxy.fail(chunk);
      gate.release();
      await page.waitForTimeout(3000);
      target.release();
      await leaving;
      await arrived(page, B);
      expect(documents).toEqual([B]);
    });

    test("4: two quick document navigations; the last one wins", async ({ page }) => {
      await stuckOn(page, A);
      const [first, second] = [proxy.hold(exactly(B)), proxy.hold(exactly(C))];
      const one = page.evaluate((p) => { setTimeout(() => location.assign(p)); }, B);
      await one; await held(first, B);
      const two = page.goto(`${proxy.origin}${C}`, { waitUntil: "commit" }).catch((e: Error) => e);
      await held(second, C);
      await page.waitForTimeout(RELOAD_WOULD_SHOW);
      proxy.releaseAll();
      await two;
      await arrived(page, C);
      expect(documents).toEqual([B, C]);
    });

    test("3+9: the chunk of the page on screen is gone for good: one reload, then the page stays readable", async ({ page }) => {
      const { gate, chunk } = await stuckOn(page, A);
      proxy.fail(chunk);
      gate.release();
      await expect.poll(() => documents, { timeout: 15_000 }).toEqual([A]);
      await expect(page.locator("main h1").first()).toBeVisible({ timeout: 15_000 });
      await page.waitForTimeout(4000);
      const settled = proxy.of(chunk).length;
      await page.waitForTimeout(1500);
      expect(proxy.of(chunk).length, "requests have stopped").toBe(settled);
      expect(settled).toBeLessThanOrEqual(10);
      expect(documents, "one reload, no loop").toEqual([A]);
      await expect(page).toHaveURL(`${proxy.origin}${A}`);
    });

    test("10: the chunk of the page on screen fails for a moment: the page recovers", async ({ page, browserName }) => {
      // Older than this spec: after the reload WebKit answers the chunk with the 404 it kept, without a request, so the page stays
      // readable but not interactive. With the worker (every visit after the first page) it recovers.
      test.fail(browserName === "webkit" && !controlled, "WebKit without a service worker reuses the kept 404 after the reload");
      const { gate, chunk } = await stuckOn(page, A);
      proxy.fail(chunk, 1);
      gate.release();
      // The worker repeats the request itself; without it the page reloads once.
      if (!controlled) await expect.poll(() => documents, { timeout: 15_000 }).toEqual([A]);
      await expect(page).toHaveURL(`${proxy.origin}${A}`);
      await hydrated(page);
      await expect(page.locator("main h1").first()).toBeVisible({ timeout: 15_000 });
      await expect(page.getByText(/Could not load this page/)).toHaveCount(0);
      await expect.poll(() => proxy.of(chunk).map((h) => h.status)).toEqual([404, 200]);
      expect(documents).toEqual(controlled ? [] : [A]);
    });

    test("5: leaving while the worker repeats a failed request", async ({ page }) => {
      test.skip(!controlled, "only the worker repeats a request");
      const { gate, chunk } = await stuckOn(page, A);
      proxy.fail(chunk);
      const retry = proxy.hold(exactly(chunk)); // the first request already waits at the first gate
      gate.release();
      await held(retry, "the second attempt");
      expect(proxy.of(chunk).map((h) => h.status)).toEqual([404]);
      const target = proxy.hold(exactly(B));
      const leaving = page.goto(`${proxy.origin}${B}`, { waitUntil: "commit" }).catch((e: Error) => e);
      await held(target, B);
      retry.release();
      await page.waitForTimeout(RELOAD_WOULD_SHOW);
      target.release();
      await leaving;
      await arrived(page, B);
      expect(documents).toEqual([B]);
    });

    test("6+7: back and forward between client-side routes while a chunk is delayed", async ({ page }) => {
      await go(page, C);
      await arrived(page, C);
      const { gate, chunk } = await stuckOn(page, A);
      await page.evaluate(() => { history.back(); });
      await arrived(page, C);
      await page.evaluate(() => { history.forward(); });
      await expect(page).toHaveURL(`${proxy.origin}${A}`);
      await page.evaluate(() => { history.back(); });
      await expect(page).toHaveURL(`${proxy.origin}${C}`);
      proxy.fail(chunk, 2);
      gate.release();
      await page.waitForTimeout(RELOAD_WOULD_SHOW);
      await arrived(page, C);
      expect(documents, "the failed chunk belonged to the page that was left").toEqual([]);
    });

    test("6+7: back and forward between documents while a chunk is delayed", async ({ page }) => {
      await page.goto(`${proxy.origin}${C}`);
      await hydrated(page);
      const depth = await page.evaluate(() => history.length);
      mark();
      // A chunk of the page on screen, without a new history entry: this is what lazy parts of a page do.
      const stuckInPlace = async (path: string) => {
        const gate = proxy.hold(OWN[path]);
        await page.evaluate((p) => { history.replaceState(null, "", p); dispatchEvent(new PopStateEvent("popstate")); }, path);
        await held(gate, `a chunk of ${path}`);
        return gate;
      };
      let gate = await stuckInPlace(A);
      const home = proxy.hold(/^\/$/);
      await page.evaluate(() => { setTimeout(() => history.back()); });
      await page.waitForTimeout(RELOAD_WOULD_SHOW); // not `held`: Chromium takes this page from its HTTP cache
      home.release(); gate.release();
      await arrived(page, "/");
      expect(documents).toEqual(["/"]);
      expect(await page.evaluate(() => history.length), "history is unchanged").toBe(depth);

      mark();
      gate = await stuckInPlace(B);
      const next = proxy.hold(exactly(A));
      await page.evaluate(() => { setTimeout(() => history.forward()); });
      await page.waitForTimeout(RELOAD_WOULD_SHOW);
      next.release(); gate.release();
      await arrived(page, A);
      expect(documents).toEqual([A]);
      expect(await page.evaluate(() => history.length)).toBe(depth);
    });

    test("8: the visitor reloads while the page recovers", async ({ page }) => {
      const { gate, chunk } = await stuckOn(page, A);
      proxy.fail(chunk, controlled ? 2 : 1);
      gate.release();
      await expect.poll(() => proxy.of(chunk).length).toBe(controlled ? 2 : 1);
      await page.evaluate(() => { location.reload(); }).catch(() => undefined); // the page may already be reloading
      await expect.poll(() => documents.length, { timeout: 15_000 }).toBeGreaterThan(0);
      await expect(page).toHaveURL(`${proxy.origin}${A}`);
      await hydrated(page);
      await expect(page.locator("main h1").first()).toBeVisible({ timeout: 15_000 });
      await page.waitForTimeout(RELOAD_WOULD_SHOW);
      expect(new Set(documents)).toEqual(new Set([A]));
      expect(documents.length, "the visitor's reload and at most the recovery's").toBeLessThanOrEqual(2);
    });

    test("14: normal navigation: no reloads and no errors", async ({ page }) => {
      for (const path of [A, B, C]) { await go(page, path); await arrived(page, path); }
      expect(documents).toEqual([]);
      await page.goBack();
      await arrived(page, B);
      await page.goForward();
      await arrived(page, C);
      expect(documents).toEqual([]);
    });

    test("15: a deep link opened directly, and left again before its own chunk arrived", async ({ page }) => {
      // Hold only what the page imports by itself: the scripts named in its HTML must run first.
      const named = [...(await (await page.request.get(`${proxy.origin}${A}`)).text()).matchAll(/\/(assets\/[^"']+\.js)/g)].map((m) => m[1]);
      expect(named.length).toBeGreaterThan(0);
      const own = proxy.hold(new RegExp(`^/(?!(?:${named.join("|")})$)assets/.*\\.js$`));
      await page.goto(`${proxy.origin}${A}`, { waitUntil: "commit" });
      await held(own, "the page's own chunk");
      const target = proxy.hold(exactly(B));
      const leaving = page.goto(`${proxy.origin}${B}`, { waitUntil: "commit" }).catch((e: Error) => e);
      await held(target, B);
      await page.waitForTimeout(RELOAD_WOULD_SHOW);
      target.release(); own.release();
      await leaving;
      await arrived(page, B);
      expect(documents).toEqual([A, B]);
    });

    test("without beforeunload (as on iOS) the Navigation API keeps the navigation", async ({ page, browserName }) => {
      test.skip(browserName !== "chromium", "this Playwright version has the Navigation API only in Chromium");
      await page.addInitScript(() => { for (const t of ["beforeunload", "pagehide"]) addEventListener(t, (e) => e.stopImmediatePropagation(), true); });
      await page.goto(`${proxy.origin}/`);
      await hydrated(page);
      mark();
      const { gate, chunk } = await stuckOn(page, A);
      const target = proxy.hold(exactly(B));
      await page.evaluate((p) => { setTimeout(() => location.assign(p)); }, B);
      await held(target, B);
      proxy.fail(chunk);
      gate.release();
      await page.waitForTimeout(RELOAD_WOULD_SHOW);
      target.release();
      await arrived(page, B);
      expect(documents).toEqual([B]);
    });
  });
}
