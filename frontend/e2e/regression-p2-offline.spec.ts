/**
 * Regression P2 (security/regression brief 2026-12-25): the production build's offline support, redirects and manifest.
 * Needs the prerendered build served by scripts/serve-dist.mjs (the dev server has no service worker and answers every path):
 *   npm run build:site && node scripts/serve-dist.mjs dist-site --port 4712
 *   E2E_CHANNEL=chromium E2E_BASE_URL=http://127.0.0.1:4712 npx playwright test e2e/regression-p2-offline.spec.ts
 * public/sw.js: /assets/* cache-first; everything else network-first, falling back to the cached page, then to the cached "/".
 */
import { spawn, type ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

test.describe.configure({ timeout: 180_000 });

const DIST = process.env.E2E_DIST ?? join(process.cwd(), "dist-site") // run from frontend/, like the npm scripts;

const controlled = (page: Page) => page.evaluate(() => Boolean(navigator.serviceWorker?.controller));

/**
 * Chromium's offline emulation (context.setOffline) does not reach the service worker's own fetches: an "offline" page still
 * loaded unvisited pages from the network. So this test serves the build from its own short-lived serve-dist process on a
 * separate port (a separate origin, so a separate worker and cache) and stops that server to go offline for real.
 */
async function startServer(port: number): Promise<ChildProcess> {
  const child = spawn(process.execPath, [join(process.cwd(), "scripts", "serve-dist.mjs"), DIST, "--port", String(port)], { stdio: ["ignore", "pipe", "inherit"] });
  await new Promise<void>((ok, fail) => {
    const t = setTimeout(() => fail(new Error("serve-dist did not start")), 30_000);
    child.stdout!.on("data", (b: Buffer) => { if (b.toString().includes("serving")) { clearTimeout(t); ok(); } });
    child.on("exit", (code) => { clearTimeout(t); fail(new Error(`serve-dist exited ${code}`)); });
  });
  return child;
}
const stopServer = (child: ChildProcess) => new Promise<void>((ok) => { if (child.exitCode !== null) return ok(); child.once("exit", () => ok()); child.kill("SIGTERM"); });

test.describe("offline (service worker)", () => {
  test("visited pages reload and reopen with the server gone; an unvisited URL shows the app's Page not found", async ({ page }) => {
    const port = Number(process.env.E2E_OFFLINE_PORT ?? 4799);
    const origin = `http://127.0.0.1:${port}`;
    let server: ChildProcess | null = await startServer(port);
    try {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`${origin}/`);
      await expect.poll(() => page.evaluate(async () => Boolean(await navigator.serviceWorker.ready)), { timeout: 30_000 }).toBe(true);
      // The first load is not controlled yet: load again so the page and its assets go through the worker and into its caches.
      await page.reload();
      await expect.poll(() => controlled(page), { timeout: 30_000 }).toBe(true);
      await page.goto(`${origin}/learn`);
      const heading = await page.getByRole("heading", { level: 1 }).first().innerText();
      await page.waitForTimeout(1500); // network-first copies are written to the cache after the response

      await stopServer(server);
      server = null;
      expect((await page.request.get(`${origin}/learn`).catch((e: Error) => e)) instanceof Error, "the server is really gone").toBe(true);

      await page.reload();
      await expect(page.getByRole("heading", { level: 1 }).first()).toHaveText(heading);
      await page.goto(`${origin}/`);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await page.goto(`${origin}/learn`);
      await expect(page.getByRole("heading", { level: 1 }).first()).toHaveText(heading);

      // Never opened: the worker has no copy, so it answers with the cached "/" shell and the app decides what to show.
      await page.goto(`${origin}/patterns/gaps-and-islands`, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { level: 1 }).first()).toHaveText("Page not found", { timeout: 30_000 });
      expect(errors).toEqual([]);
    } finally {
      if (server) await stopServer(server);
    }
  });
});

test.describe("_redirects and manifest", () => {
  const rules = readFileSync(join(DIST, "_redirects"), "utf8").split("\n")
    .map((l) => l.trim()).filter((l) => l && !l.startsWith("#"))
    .map((l) => l.split(/\s+/)).filter(([from, to]) => from?.startsWith("/") && to);

  test("_redirects answers 301 with the target, and the target is a real page", async ({ request }) => {
    expect(rules.length).toBeGreaterThan(10);
    const sample = [rules[0], rules[Math.floor(rules.length / 2)], rules[rules.length - 1]];
    for (const [from, to, status] of sample) {
      expect(status ?? "301").toBe("301");
      const res = await request.get(from, { maxRedirects: 0 });
      expect(res.status(), from).toBe(301);
      expect(res.headers().location, from).toBe(to);
      const target = await request.get(to, { maxRedirects: 0 });
      expect(target.status(), `${to} (target of ${from})`).toBe(200);
    }
    // The page a visitor ends on after following the redirect.
    const [from, to] = rules[0];
    const res = await request.get(from);
    expect(res.status()).toBe(200);
    expect(new URL(res.url()).pathname).toBe(to);
  });

  test("the PWA manifest loads, is linked from pages, and its icons exist", async ({ page, request }) => {
    await page.goto("/");
    const href = await page.locator('link[rel="manifest"]').getAttribute("href");
    expect(href).toBeTruthy();
    const res = await request.get(href!);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/manifest+json");
    const m = (await res.json()) as { name: string; start_url: string; display: string; icons: { src: string; sizes: string }[] };
    expect(m.name).toBe("DataForge");
    expect(m.start_url).toBe("/");
    expect(m.display).toBe("standalone");
    expect(m.icons.length).toBeGreaterThanOrEqual(3);
    for (const icon of m.icons) expect((await request.get(icon.src)).status(), icon.src).toBe(200);
    expect(m.icons.some((i) => i.sizes === "512x512")).toBe(true);
  });
});
