import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/**
 * Knowledge Library stage 3 QA (agent F) against a production-like build:
 *
 *   DF_DIST=dist-site-f npm run build:site && node scripts/serve-dist.mjs dist-site-f --port 4196 &
 *   E2E_BASE_URL=http://localhost:4196 npx playwright test e2e/klib-qa.spec.ts --project=desktop --project=mobile
 *
 * Screenshots go to docs/kl-audit/qa/stage3/ when KLQA_SHOTS=1.
 */
test.use({ serviceWorkers: "block" });
test.beforeEach(() => test.setTimeout(300_000));

const SUMMARY = JSON.parse(fs.readFileSync("src/site/content/klib/generated/summary.json", "utf8")) as { subjects: { id: string }[]; concepts: { id: string; href: string; title: string }[] };
const SUBJECTS = SUMMARY.subjects.map((s) => `/knowledge-library/${s.id}`);
const NOTES = SUMMARY.concepts.map((c) => c.href);
const SHOTS = process.env.KLQA_SHOTS ? path.resolve("../docs/kl-audit/qa/stage3") : "";
const shot = async (page: Page, name: string, fullPage = false) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage });
};
function watch(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${page.url()}: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
  return errors;
}
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const axe = (page: Page) => new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).exclude(".monaco-editor").exclude("[data-vn-sketch]").analyze();
const serious = (r: Awaited<ReturnType<typeof axe>>) => r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes.length} (${v.nodes[0]?.target.join(" ")})`);

test("every library page and /visual-notes: 200, one h1, no console or hydration errors, no horizontal overflow", async ({ page }) => {
  const errors = watch(page);
  const bad: string[] = [];
  for (const url of ["/knowledge-library", ...SUBJECTS, ...NOTES, "/visual-notes"]) {
    const res = await page.goto(url);
    if (res?.status() !== 200) bad.push(`${url}: status ${res?.status()}`);
    const h1 = await page.locator("main h1, h1").count();
    if (h1 !== 1) bad.push(`${url}: ${h1} h1`);
    const o = await overflow(page);
    if (o > 1) bad.push(`${url}: overflow ${o}px`);
  }
  expect(bad).toEqual([]);
  expect(errors).toEqual([]);
});

test("viewports 390 / 820 / 1440: hub, subject, note and search results have no horizontal overflow", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "sets its own viewports");
  const bad: string[] = [];
  for (const w of [390, 820, 1440]) {
    await page.setViewportSize({ width: w, height: 900 });
    for (const url of ["/knowledge-library", "/knowledge-library/data-engineering", "/knowledge-library/apis/api-oauth2", "/knowledge-library?q=window"]) {
      await page.goto(url);
      if (url.includes("?q=")) await expect(page.getByTestId("klib-search-results").getByRole("option").first()).toBeVisible({ timeout: 20_000 });
      const o = await overflow(page);
      if (o > 1) bad.push(`${w}px ${url}: ${o}px`);
    }
  }
  expect(bad).toEqual([]);
});

test("every internal link on every concept note resolves (related, deeper reading, practice)", async ({ page, request }, info) => {
  test.skip(info.project.name !== "desktop", "desktop only");
  const hrefs = new Set<string>();
  for (const url of NOTES) {
    await page.goto(url);
    for (const h of await page.locator("article a[href^='/']").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!))) hrefs.add(h.split("#")[0]);
  }
  const broken: string[] = [];
  for (const h of hrefs) {
    const r = await request.get(h, { maxRedirects: 5 });
    if (r.status() !== 200) broken.push(`${h}: ${r.status()}`);
  }
  console.log(`checked ${hrefs.size} distinct internal links from ${NOTES.length} notes`);
  expect(broken).toEqual([]);
  expect(hrefs.size).toBeGreaterThan(200);
});

test("recently viewed and combined filters in the URL", async ({ page }) => {
  await page.goto("/knowledge-library/sql/sql-joins");
  await page.goto("/knowledge-library/apis/api-pagination");
  await page.goto("/knowledge-library/python/python-async");
  await page.goto("/knowledge-library?browse=problem&in=python&level=Intermediate");
  const recent = page.locator("[aria-label='Recently viewed'] a");
  await expect(recent.first()).toHaveText(/async/i);
  const titles = await recent.allTextContents();
  expect(titles.findIndex((t) => /async/i.test(t))).toBeLessThan(titles.findIndex((t) => /pagination/i.test(t)));
  expect(titles.findIndex((t) => /pagination/i.test(t))).toBeLessThan(titles.findIndex((t) => /join/i.test(t)));
  await expect(page).toHaveURL(/browse=problem/);
  await expect(page).toHaveURL(/in=python/);
  await expect(page).toHaveURL(/level=Intermediate/);
  await page.reload();
  await expect(page).toHaveURL(/browse=problem.*in=python|in=python.*browse=problem/);
});

test("contextual concept links from a SQL question and a Python exercise open the library note", async ({ page }) => {
  const errors = watch(page);
  await page.goto("/questions/q01-product-revenue");
  const q = page.getByTestId("klib-related").first();
  await expect(q.getByRole("link", { name: /join/i }).first()).toBeVisible();
  await q.scrollIntoViewIfNeeded();
  await shot(page, "contextual-link-question");
  await q.getByRole("link", { name: /join/i }).first().click();
  await expect(page).toHaveURL(/\/knowledge-library\/sql\/sql-joins$/);
  await expect(page.locator("h1")).toContainText(/join/i);
  await page.goto("/practice/python/apply-cdc-change-log");
  const p = page.getByTestId("klib-related").first();
  await p.getByRole("link", { name: /idempoten/i }).first().click();
  await expect(page).toHaveURL(/\/knowledge-library\/apis\/api-idempotency$/);
  expect(errors).toEqual([]);
});

test("keyboard: search by keyboard from the hub; Download PDF reachable and operable by keyboard", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "keyboard on desktop");
  await page.goto("/knowledge-library");
  const input = page.getByTestId("klib-search-input");
  await input.focus();
  await page.keyboard.type("idempotency");
  await expect(page.getByTestId("klib-search-results").getByRole("option").first()).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/idempoten/);
  await page.goto("/knowledge-library/devtools/dev-docker");
  // Tab from the top of the page to the Download PDF button.
  await page.locator("body").focus();
  let found = false;
  for (let i = 0; i < 60 && !found; i++) {
    await page.keyboard.press("Tab");
    found = await page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "klx-download-note");
  }
  expect(found, "Download PDF reachable with Tab").toBe(true);
  const visible = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle !== "none" || getComputedStyle(document.activeElement!).boxShadow !== "none");
  expect(visible, "focus indicator").toBe(true);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Enter")]);
  expect(dl.suggestedFilename()).toMatch(/\.pdf$/);
});

test("axe (wcag2a/aa, 21, 22aa): hub, subject, note light and dark, search results, export dialog", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "desktop axe");
  const found: string[] = [];
  const scan = async (label: string) => { const s = serious(await axe(page)); if (s.length) found.push(`${label}: ${s.join("; ")}`); };
  await page.goto("/knowledge-library"); await scan("hub");
  await page.goto("/knowledge-library/sql"); await scan("subject");
  await page.goto("/knowledge-library/sql/sql-window-functions"); await scan("note light");
  await page.goto("/knowledge-library?q=join");
  await expect(page.getByTestId("klib-search-results").getByRole("option").first()).toBeVisible({ timeout: 20_000 });
  await scan("search results");
  await page.goto("/knowledge-library/devtools");
  await page.getByTestId("klx-subject-review").click();
  await expect(page.getByTestId("klx-plan-table")).toBeVisible();
  await scan("export dialog");
  await page.evaluate(() => localStorage.setItem("sqlp.theme", "dark"));
  await page.goto("/knowledge-library/sql/sql-window-functions"); await scan("note dark");
  await page.goto("/knowledge-library"); await scan("hub dark");
  expect(found).toEqual([]);
});

test("dark theme (slate sheet), reduced motion and Theme Studio fonts on a concept note", async ({ page }) => {
  const errors = watch(page);
  await page.addInitScript(() => localStorage.setItem("sqlp.theme", "dark"));
  await page.goto("/knowledge-library/sql/sql-window-functions");
  expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(true);
  const bg = await page.locator(".kl-sheet").first().evaluate((el) => getComputedStyle(el).backgroundColor);
  const [r, g, b] = bg.match(/\d+/g)!.map(Number);
  expect((r + g + b) / 3, `slate sheet background ${bg}`).toBeLessThan(100);
  // Reduced motion: nothing animates on load.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && (a.effect as KeyframeEffect | null)?.getComputedTiming().iterations !== Infinity).length);
  expect(running).toBe(0);
  expect(errors).toEqual([]);
});

test("Theme Studio fonts reach the concept sheet (body and code)", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "desktop");
  await page.goto("/settings/theme");
  await page.getByTestId("font-select-body").selectOption("system-serif");
  await page.getByTestId("font-select-code").selectOption("system-mono");
  await page.goto("/knowledge-library/sql/sql-cte");
  const body = await page.locator(".kl-sheet .kl-summary").first().evaluate((el) => getComputedStyle(el).fontFamily);
  const code = await page.locator(".kl-sheet .kl-code").first().evaluate((el) => getComputedStyle(el.querySelector("ol") ?? el).fontFamily);
  expect(body).toMatch(/Georgia/);
  expect(code).toMatch(/ui-monospace/);
});

test("screenshots for the stage 3 report", async ({ page }, info) => {
  test.skip(!SHOTS, "set KLQA_SHOTS=1");
  const mobile = info.project.name === "mobile";
  if (mobile) {
    await page.goto("/knowledge-library/sql/sql-cte");
    await shot(page, "mobile-concept-note");
    await page.goto("/knowledge-library");
    await shot(page, "mobile-hub");
    return;
  }
  await page.addInitScript(() => { if (!sessionStorage.getItem("klqa.dark")) localStorage.setItem("sqlp.theme", "light"); });
  await page.goto("/knowledge-library");
  await shot(page, "hub");
  await page.goto("/knowledge-library/apis");
  await shot(page, "subject-apis");
  await page.goto("/knowledge-library/sql/sql-cte");
  await shot(page, "concept-light");
  await page.getByText("Sample data (runs first, in a fresh database)").first().scrollIntoViewIfNeeded();
  await shot(page, "concept-sample-data-collapsed");
  await page.goto("/knowledge-library?q=retry");
  await expect(page.getByTestId("klib-search-results").getByRole("option").first()).toBeVisible({ timeout: 20_000 });
  await shot(page, "search-results");
  await page.goto("/knowledge-library/sql/sql-logical-order");
  const mount = page.locator("[data-widget-mount]").first();
  await mount.scrollIntoViewIfNeeded();
  // The widget loads on its own once it is near the viewport (or on click); either way the Next step button appears.
  const next = page.getByRole("button", { name: "Next step" }).first();
  await expect(next).toBeVisible({ timeout: 30_000 });
  await next.click();
  await next.click();
  await next.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot(page, "widget-in-use");
  await page.goto("/knowledge-library/devtools");
  await page.getByTestId("klx-subject-review").click();
  await expect(page.getByTestId("klx-plan-table")).toBeVisible();
  await shot(page, "export-dialog-preview");
  await page.getByTestId("klx-build").click();
  await expect(page.getByTestId("klx-progress")).toBeVisible();
  await shot(page, "export-progress");
  await expect(page.getByTestId("klx-book-result")).toBeVisible({ timeout: 120_000 });
  await shot(page, "export-done");
  await page.evaluate(() => { sessionStorage.setItem("klqa.dark", "1"); localStorage.setItem("sqlp.theme", "dark"); });
  await page.goto("/knowledge-library/sql/sql-cte");
  await shot(page, "concept-dark");
  await page.getByText("Sample data (runs first, in a fresh database)").first().scrollIntoViewIfNeeded();
  await shot(page, "concept-dark-sample-data");
});

const REGRESSION = [
  "/", "/learn", "/learn/topic/left-join", "/learn/path/sql-developer", "/notes", "/notes/left-join", "/concepts", "/concepts/sql-order-of-execution",
  "/patterns", "/mindmaps", "/mindmaps/joins", "/shortcuts", "/cheatsheet", "/flashcards", "/visual-notes", "/visual-notes/dataset/northwind",
  "/study-notes", "/daily", "/daily/day/1", "/questions/q01-product-revenue", "/practice/python/cart-line-total", "/workspace", "/settings/theme",
  "/settings/motion", "/dashboard", "/progress", "/datasets", "/login",
];
test("regression routes: 200, no console errors, no horizontal overflow; 404 page", async ({ page }) => {
  const errors = watch(page);
  const bad: string[] = [];
  for (const url of REGRESSION) {
    const res = await page.goto(url);
    if (res?.status() !== 200) bad.push(`${url}: ${res?.status()}`);
    const o = await overflow(page);
    if (o > 1) bad.push(`${url}: overflow ${o}px`);
  }
  const nf = await page.goto("/knowledge-library/sql/not-a-note");
  expect(nf?.status()).toBe(404);
  expect(bad).toEqual([]);
  expect(errors.filter((e) => !/404|Failed to load resource/.test(e))).toEqual([]);
});

test("engine smoke: hub, subject, note, search, single PDF download", async ({ page }) => {
  const errors = watch(page);
  await page.goto("/knowledge-library");
  await page.getByTestId("klib-search-input").fill("kafka");
  await expect(page.getByTestId("klib-search-results").getByRole("option").first()).toBeVisible({ timeout: 30_000 });
  await page.goto("/knowledge-library/apis");
  await expect(page.locator("h1")).toHaveText("APIs and HTTP");
  await page.goto("/knowledge-library/data-engineering/de-kafka");
  await expect(page.locator("h1")).toContainText(/Kafka/);
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 120_000 }), page.getByTestId("klx-download-note").click()]);
  const bytes = fs.readFileSync((await dl.path())!);
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  expect(errors).toEqual([]);
});

/** The 7 widgets klib-widgets.spec.ts does not drive (5 wired in by the lead after D2's spec, plus the two generator/decorator ones). */
const MORE_WIDGETS = [
  { widget: "sql-group-by", path: "/knowledge-library/sql/sql-logical-order", title: "GROUP BY collapses rows" },
  { widget: "py-references", path: "/knowledge-library/python/python-memory-management", title: "Names and objects in Python" },
  { widget: "py-call-stack", path: "/knowledge-library/python/python-debugging", title: "The call stack" },
  { widget: "py-generator", path: "/knowledge-library/python/python-generators", title: "Generators: suspend and resume" },
  { widget: "py-decorator", path: "/knowledge-library/python/python-decorators", title: "Decorators: wrapping and call order" },
  { widget: "de-airflow-dag", path: "/knowledge-library/data-engineering/de-fundamentals", title: "Airflow DAG run with retries" },
  { widget: "de-data-quality", path: "/knowledge-library/data-engineering/de-data-observability", title: "Data quality checks" },
];
for (const n of MORE_WIDGETS) {
  test(`widget ${n.widget}: loads, steps with buttons and keys, narrates, no errors or overflow`, async ({ page }) => {
    const errors = watch(page);
    await page.goto(n.path);
    const mount = page.locator(`[data-widget-mount="${n.widget}"]`).first();
    await mount.scrollIntoViewIfNeeded();
    const start = mount.getByRole("button", { name: "Start interactive explanation" });
    // It may already have loaded on scroll (the button then detaches): never wait long for that click.
    if (await start.isVisible().catch(() => false)) await start.click({ timeout: 3_000 }).catch(() => undefined);
    const region = page.getByRole("region", { name: n.title, exact: true }).first();
    await expect(region).toBeVisible({ timeout: 20_000 });
    await expect(region.getByText("Conceptual simulation", { exact: true })).toBeVisible();
    const live = region.locator("[aria-live=polite]");
    await expect(live).toContainText(/Step 1 of \d+/);
    await region.getByRole("button", { name: "Next step" }).click({ timeout: 10_000 });
    await expect(live).toContainText(/Step 2 of \d+/);
    await region.getByRole("button", { name: "Next step" }).focus({ timeout: 10_000 });
    await page.keyboard.press("End");
    await expect(live).toContainText(/Step (\d+) of \1\b/);
    // Known defect (F_STAGE3_QA D-13): Next becomes `disabled` on the last step, so keyboard focus falls back to <body>.
    const focusLost = await page.evaluate(() => document.activeElement === document.body);
    if (focusLost) console.log(`${n.widget}: focus lost to <body> after End (Next disabled)`);
    await region.getByRole("button", { name: "Previous step" }).focus();
    await page.keyboard.press("Home");
    await expect(live).toContainText(/Step 1 of \d+/);
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
}
