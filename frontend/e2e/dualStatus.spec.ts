import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { test as raw, type ConsoleMessage, type Page, type Route } from "@playwright/test";
import { expect, test } from "./fixtures";

/**
 * D (dual-format library): learner status surfaces on a PRODUCTION-LIKE build (no preview flag).
 *   cd frontend && DF_DIST=dist-site-d node scripts/build-site.mjs && node scripts/serve-dist.mjs dist-site-d --port 4319
 *   E2E_BASE_URL=http://localhost:4319 DF_DIST=dist-site-d npx playwright test e2e/dualStatus.spec.ts --project=desktop
 * Each test runs at 390 px and 1280 px. Expected data: docs/dual-format/inventory.json (npm run dual:status) and the generated
 * dual.json / dual-progress.json the build used (npm run klib:index right before the build).
 */
const FRONTEND = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DIST = path.join(FRONTEND, process.env.DF_DIST ?? "dist-site-d");
const inventory = JSON.parse(fs.readFileSync(path.join(FRONTEND, "../docs/dual-format/inventory.json"), "utf8")) as {
  totals: { byType: Record<string, { pending: number; draft: number; review: number; published: number; total: number }> };
  records: { sourceId: string; type: string; ref: string; status: string; route: string }[];
};
const dual = JSON.parse(fs.readFileSync(path.join(FRONTEND, "src/site/content/klib/generated/dual.json"), "utf8")) as { published: string[]; preview: Record<string, string> };
const CATS = ["day", "note", "guide", "lesson", "pattern", "map", "shortcut", "cheatsheet"];
const hw = (id: string) => `/handwritten/${id.replace(":", "/")}`;
const rec = (id: string) => inventory.records.find((r) => r.sourceId === id)!;
const PUB_GUIDE = dual.published.find((id) => id.startsWith("guide:"))!;
// Since round R (2026-12-18) no note file is in review, so fall back to a theory note with no note file yet (pending).
const UNPUB_REVIEW = Object.keys(dual.preview).find((id) => id.startsWith("guide:") && dual.preview[id] === "review") ?? Object.keys(dual.preview)[0]
  ?? inventory.records.find((r) => r.status === "pending" && r.type === "note")?.sourceId;
// Round DL (2026-12-24) can leave every printed source published: then there is no unpublished topic to check, and the
// Coming-soon test skips instead of crashing the whole file at load (it did on main once the last pattern was published).
const NOT_STARTED = inventory.records.find((r) => r.status === "pending" && r.type === "pattern") ?? inventory.records.find((r) => r.status === "pending");
const UNPUBLISHED = [...(UNPUB_REVIEW ? [rec(UNPUB_REVIEW)] : []), ...(NOT_STARTED ? [NOT_STARTED] : [])];

test.use({ serviceWorkers: "block", reducedMotion: "reduce" });

/** Console errors and page errors of a test (asserted empty at the end). */
function watch(page: Page) {
  const errors: string[] = [];
  page.on("console", (m: ConsoleMessage) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  return errors;
}
async function box44(page: Page, sel: string) {
  const boxes = await page.locator(sel).evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent).map((e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; }));
  expect(boxes.length, sel).toBeGreaterThan(0);
  // getBoundingClientRect returns layout units: a 44 px target can measure 43.99998 at some zoom/scroll offsets (seen on
  // desktop Chrome, 2026-12-24). Allow that float error only, not a smaller target.
  const MIN = 44 - 0.01;
  for (const [w, h] of boxes) { expect(w, sel).toBeGreaterThanOrEqual(MIN); expect(h, sel).toBeGreaterThanOrEqual(MIN); }
}
async function contrast(page: Page, include: string) {
  const r = await new AxeBuilder({ page }).withRules(["color-contrast", "target-size"]).include(include).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

raw("production build: no maintainer view, no unpublished note pages or chunks", () => {
  expect(fs.existsSync(path.join(DIST, "knowledge-library.html")) || fs.existsSync(path.join(DIST, "knowledge-library/index.html")), `${DIST} missing: build it first`).toBe(true);
  const files = fs.readdirSync(path.join(DIST, "assets")).filter((f) => f.endsWith(".js"));
  const js = files.map((f) => fs.readFileSync(path.join(DIST, "assets", f), "utf8")).join("\n");
  expect(js).not.toContain("Maintainer view");
  // The maintainer table is dead code in production (its counts file is only a lazy chunk of lib/klib/registry's
  // generated/*.json glob, never loaded by a page; see D's report).
  const hub = fs.readFileSync(fs.existsSync(path.join(DIST, "knowledge-library/index.html")) ? path.join(DIST, "knowledge-library/index.html") : path.join(DIST, "knowledge-library.html"), "utf8");
  expect(hub).toContain('data-testid="dual-progress"');
  expect(hub).not.toContain("dual-progress-maintainer");
  expect(hub).not.toMatch(/notStarted|In review/);
  // No reviewer ids, review notes or authors (agent ids) in any script or prerendered handwritten page.
  const hwHtml = dual.published.map((id) => { const [t, ref] = id.split(":"); const f = path.join(DIST, "handwritten", t, ref, "index.html"); return fs.existsSync(f) ? fs.readFileSync(f, "utf8") : fs.readFileSync(path.join(DIST, "handwritten", t, `${ref}.html`), "utf8"); }).join("\n");
  expect(hwHtml).not.toMatch(/"reviewer"\s*:|"author"\s*:\s*"[^"]/);
  // No chunk carries a draft or review note.
  // Note data = a chunk with a sourceHash. Each must be a public copy (hw-<type>--<ref>-<hash>.js) of a published note.
  const noteIds: string[] = [];
  for (const f of files) {
    const t = fs.readFileSync(path.join(DIST, "assets", f), "utf8");
    if (!t.includes("sourceHash")) continue;
    const m = /^hw-([a-z]+)--(.+)-[\w-]{8}\.js$/.exec(f);
    expect(m, `${f}: note data outside the public copies`).not.toBeNull();
    noteIds.push(`${m![1]}:${m![2]}`);
    expect(t, f).not.toMatch(/reviewer\\?["']?\s*:|"notes"\s*:\s*\["(Content|Visual)/);
    expect(t, f).not.toMatch(/author\\?["']?:\s*\\?["'][^"'\\]/);
  }
  expect(noteIds.sort()).toEqual([...dual.published].sort());
  for (const id of Object.keys(dual.preview)) {
    const [t, ref] = id.split(":");
    expect(fs.existsSync(path.join(DIST, "handwritten", t, `${ref}.html`)) || fs.existsSync(path.join(DIST, "handwritten", t, ref, "index.html")), id).toBe(false);
  }
  for (const id of dual.published) {
    const [t, ref] = id.split(":");
    expect(fs.existsSync(path.join(DIST, "handwritten", t, `${ref}.html`)) || fs.existsSync(path.join(DIST, "handwritten", t, ref, "index.html")), id).toBe(true);
  }
});

for (const width of [390, 1280]) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: width < 600, isMobile: width < 600 });

    test("category progress counts match the inventory; learner wording only", async ({ page }) => {
      const errors = watch(page);
      await page.goto("/knowledge-library");
      const block = page.getByTestId("dual-progress");
      await block.scrollIntoViewIfNeeded();
      await expect(block).toBeVisible();
      await expect(page.getByTestId("dual-progress-maintainer")).toHaveCount(0);
      const sec = page.locator("#klib-dual-progress");
      await expect(sec).not.toContainText(/review|draft|not started|\b20\d\d\b/i);
      for (const c of CATS) {
        const inv = inventory.totals.byType[c];
        const row = block.locator(`[data-cat="${c}"]`);
        await expect(row, c).toHaveAttribute("data-total", String(inv.total));
        await expect(row, c).toHaveAttribute("data-published", String(inv.published));
        await expect(row, c).toHaveAttribute("data-soon", String(inv.total - inv.published));
        await expect(row, c).toContainText(`${inv.published.toLocaleString("en-US")} of ${inv.total.toLocaleString("en-US")} with handwritten notes`);
        await expect(row, c).toContainText(`${(inv.total - inv.published).toLocaleString("en-US")} coming soon`);
      }
      const sum = Object.values(inventory.totals.byType).reduce((a, t) => ({ p: a.p + t.published, t: a.t + t.total }), { p: 0, t: 0 });
      await expect(sec).toContainText(`${sum.p} of ${sum.t} topics also have handwritten notes`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await contrast(page, "#klib-dual-progress");
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
      expect(errors).toEqual([]);
    });

    test("published note: library actions open it, the original page still works, PDF downloads", async ({ page }) => {
      const errors = watch(page);
      const r = rec(PUB_GUIDE);
      await page.goto("/knowledge-library/sql");
      const actions = page.locator(`[data-testid="dual-actions"][data-entry="${PUB_GUIDE}"]`);
      await actions.scrollIntoViewIfNeeded();
      await expect(actions.getByRole("link", { name: /Open handwritten notes/ })).toHaveAttribute("href", hw(PUB_GUIDE));
      await expect(actions.getByRole("link", { name: /Read original theory/ })).toHaveAttribute("href", r.route);
      await box44(page, ".dfa__a");
      await contrast(page, `[data-testid="dual-actions"][data-entry="${PUB_GUIDE}"]`);
      await expect(page.locator(`li[data-entry="${PUB_GUIDE}"] [data-testid="dual-formats"]`)).toContainText("Handwritten notes");

      await actions.getByRole("link", { name: /Read original theory/ }).click();
      await expect(page).toHaveURL(new RegExp(`${r.route}$`));
      const sw = page.getByTestId("dual-switcher").first();
      await expect(sw).toBeVisible();
      await expect(page.getByTestId("dual-coming-soon")).toHaveCount(0);
      await box44(page, '[data-testid="dual-switcher"] a');

      await sw.getByRole("link", { name: "Handwritten notes" }).click();
      await expect(page).toHaveURL(new RegExp(`${hw(PUB_GUIDE)}$`));
      await expect(page.locator(".hw-sheet")).toBeVisible();
      await expect(page.getByText(/Under review|Draft, not yet published/)).toHaveCount(0);
      const btn = page.getByRole("button", { name: /Download handwritten PDF/ });
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60_000 }), btn.click()]);
      const file = await dl.path();
      const bytes = fs.readFileSync(file!);
      expect(bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");
      expect(bytes.length).toBeGreaterThan(10_000);
      expect(errors).toEqual([]);
    });

    test("unpublished topics say Coming soon and keep the printed theory", async ({ page }) => {
      test.skip(UNPUBLISHED.length === 0, "every printed source has a published note");
      const errors = watch(page);
      for (const r of UNPUBLISHED) {
        const res = await page.goto(r.route);
        expect(res?.status(), r.route).toBe(200);
        await expect(page.locator("main h1").first()).toBeVisible();
        const soon = page.getByTestId("dual-coming-soon").first();
        await expect(soon, r.sourceId).toHaveText(/Handwritten notes\s*Coming soon/);
        await expect(page.getByTestId("dual-switcher")).toHaveCount(0);
        await expect(page.locator(`a[href^="${hw(r.sourceId)}"]`)).toHaveCount(0);
        await contrast(page, '[data-testid="dual-coming-soon"]');
      }
      if (UNPUB_REVIEW) {
        const res = await page.goto(hw(UNPUB_REVIEW));
        expect(res?.status()).toBe(404);
      }
      expect(errors.filter((e) => !/404|Failed to load resource/.test(e))).toEqual([]);
    });

  });
  raw.describe(`${width}px search`, () => {
    raw.use({ serviceWorkers: "block", reducedMotion: "reduce", viewport: { width, height: 900 }, hasTouch: width < 600, isMobile: width < 600 });
    raw("search: early typing (before hydration), badges say Handwritten notes or Coming soon", async ({ page }) => {
      raw.setTimeout(150_000);
      const errors = watch(page);
      await page.addInitScript(() => { try { localStorage.setItem("df.help.v1", JSON.stringify({ version: 1, onboarding: "skipped", tours: {} })); } catch { /* off */ } });
      const pubTitle = (await (await page.request.get(rec(PUB_GUIDE).route)).text()).match(/<h1[^>]*>([^<]+)</)?.[1]?.trim() ?? "";
      await page.route(/\.m?js(\?|$)/, async (route: Route) => { await new Promise((res) => setTimeout(res, 1500)); await route.continue(); });
      await page.goto("/knowledge-library", { waitUntil: "commit" });
      const input = page.getByTestId("klib-search-input");
      await input.waitFor({ state: "visible" });
      await input.pressSequentially("join", { delay: 10 });
      expect(await page.evaluate(() => document.documentElement.dataset.hydrated ?? null)).toBeNull();
      await page.waitForSelector("html[data-hydrated]", { timeout: 60_000 });
      await page.unroute(/\.m?js(\?|$)/);
      await expect(input).toHaveValue("join");
      await expect(page.getByTestId("klib-search-status")).toContainText(/results? for “join”/, { timeout: 20_000 });
      const badges = page.locator('[data-testid="klib-search-results"] [data-testid="dual-formats"]');
      await expect(badges.first()).toBeVisible();
      for (const b of await badges.all()) {
        const hasHw = (await b.getAttribute("data-formats")) === "printed handwritten";
        await expect(b).toContainText(hasHw ? "Handwritten notes" : "Coming soon");
        if (hasHw) await expect(b).not.toContainText("(preview)");
      }
      await input.fill(pubTitle.split(/[:(]/)[0].trim());
      const hit = page.locator(`[data-testid="klib-search-results"] [data-entry="${PUB_GUIDE}"]`);
      await expect(hit).toBeVisible({ timeout: 20_000 });
      await expect(hit.getByTestId("dual-formats")).toContainText("Handwritten notes");
      expect(errors).toEqual([]);
    });
  });
}

raw.describe("links", () => {
  raw.use({ serviceWorkers: "block" });
  raw("no broken internal links on the library and status surfaces; unpublished handwritten URLs are 404", async ({ request }) => {
    const pages = ["/knowledge-library", "/knowledge-library/sql", "/knowledge-library/python", ...UNPUBLISHED.map((r) => r.route), rec(PUB_GUIDE).route, hw(PUB_GUIDE)];
    const links = new Set<string>();
    for (const p of pages) {
      const res = await request.get(p);
      expect(res.status(), p).toBe(200);
      for (const m of (await res.text()).matchAll(/href="(\/[^"#?]*)/g)) if (!/^\/(assets|fonts|icons)\//.test(m[1]) && !/\.(css|js|png|svg|ico|webmanifest|xml|json)$/.test(m[1])) links.add(m[1]);
    }
    const broken: string[] = [];
    for (const l of links) { const s = (await request.get(l, { maxRedirects: 2 })).status(); if (s >= 400) broken.push(`${l} ${s}`); }
    expect(links.size).toBeGreaterThan(50);
    expect(broken).toEqual([]);
    for (const id of Object.keys(dual.preview)) expect((await request.get(hw(id))).status(), id).toBe(404);
  });
});
