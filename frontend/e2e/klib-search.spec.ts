import { test as raw, type Page, type Route } from "@playwright/test";
import { expect, test } from "./fixtures";

/**
 * Knowledge Library search + F3-02 early typing (agent E), against a real build served like production:
 *
 *   DF_DIST=dist-site-e npm run build:site && node scripts/serve-dist.mjs dist-site-e --port 4195 &
 *   E2E_BASE_URL=http://localhost:4195 npx playwright test e2e/klib-search.spec.ts --project=desktop --project=mobile
 *
 * "Early" tests type right after DOMContentLoaded while every script is held back, so the input is static server HTML without
 * React listeners: the text must survive hydration and drive the results. They use the raw Playwright page (the fixture's goto
 * waits for hydration, which is exactly what these tests must not do).
 */
raw.use({ serviceWorkers: "block" });
test.use({ serviceWorkers: "block" });

/** Hold every script for `ms`, opening a wide pre-hydration window. */
async function slowScripts(page: Page, ms: number) {
  await page.route(/\.m?js(\?|$)/, async (route: Route) => { await new Promise((r) => setTimeout(r, ms)); await route.continue(); });
}
const hydrated = (page: Page) => page.waitForSelector("html[data-hydrated]", { timeout: 60_000 });
const skipOnboarding = (page: Page) => page.addInitScript(() => {
  try { localStorage.setItem("df.help.v1", JSON.stringify({ version: 1, onboarding: "skipped", tours: {} })); } catch { /* storage off */ }
});

raw.describe("early typing (before hydration)", () => {
  raw("/knowledge-library: text typed before hydration is kept and searched", async ({ page }) => {
    await skipOnboarding(page);
    await slowScripts(page, 1500);
    await page.goto("/knowledge-library", { waitUntil: "domcontentloaded" });
    const input = page.getByTestId("klib-search-input");
    await input.pressSequentially("window functions", { delay: 15 });
    expect(await page.evaluate(() => document.documentElement.dataset.hydrated ?? null)).toBeNull(); // typed before hydration
    await hydrated(page);
    await expect(input).toHaveValue("window functions");
    const results = page.getByTestId("klib-search-results").getByRole("option");
    await expect(results.first()).toBeVisible({ timeout: 20_000 });
    await expect(page).toHaveURL(/[?&]q=window\+functions/);
    await expect(page.getByTestId("klib-search-status")).toContainText(/results? for “window functions”/);
  });

  raw("/visual-notes: text typed before hydration filters the hub (F3-02)", async ({ page }) => {
    await skipOnboarding(page);
    await slowScripts(page, 1500);
    await page.goto("/visual-notes", { waitUntil: "domcontentloaded" });
    const input = page.getByPlaceholder("Title, summary or concept");
    await input.pressSequentially("above average revenue", { delay: 15 });
    expect(await page.evaluate(() => document.documentElement.dataset.hydrated ?? null)).toBeNull();
    await hydrated(page);
    await page.waitForTimeout(500);
    await expect(input).toHaveValue("above average revenue");
    await expect(page.getByTestId("vn-result-count")).toHaveText(/^\d+ of \d+ notes match\.$/);
    await expect(page.getByRole("link", { name: /Customers Above Average Revenue/ }).first()).toBeVisible();
  });

  for (const [path, word] of [["/questions", "revenue"], ["/practice/python", "merge"], ["/learn", "join"], ["/projects-lab", "api"]] as const) {
    raw(`${path}: generic useUrlFilter fix keeps text typed before hydration`, async ({ page }) => {
      await skipOnboarding(page);
      await slowScripts(page, 1500);
      await page.goto(path, { waitUntil: "domcontentloaded" });
      // The page's list filter: the search field that useUrlFilter controls (on /learn, the topic library's field).
      const PLACEHOLDER: Record<string, string> = { "/questions": "Search by title, topic or concept…", "/practice/python": "Search by title, ID or concept", "/learn": "Search by name, category or what it covers", "/projects-lab": "Search by name, technology or topic" };
      const input = page.getByPlaceholder(PLACEHOLDER[path], { exact: true });
      await input.pressSequentially(word, { delay: 15 });
      expect(await page.evaluate(() => document.documentElement.dataset.hydrated ?? null)).toBeNull();
      await hydrated(page);
      await page.waitForTimeout(500);
      await expect(input).toHaveValue(word);
      await expect(page).toHaveURL(new RegExp(`[?&]q=${word}`));
    });
  }

  raw("/knowledge-library: Enter before hydration submits a GET and the query applies", async ({ page }) => {
    await skipOnboarding(page);
    await slowScripts(page, 2500);
    await page.goto("/knowledge-library", { waitUntil: "domcontentloaded" });
    await page.getByTestId("klib-search-input").fill("cte");
    await page.getByTestId("klib-search-input").press("Enter");
    await page.waitForURL(/\/knowledge-library\?q=cte/);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await hydrated(page);
    await expect(page.getByTestId("klib-search-input")).toHaveValue("cte");
    await expect(page.getByTestId("klib-search-results").getByRole("option").first()).toBeVisible({ timeout: 20_000 });
  });
});

test.describe("library search", () => {
  test("keyboard navigation, highlight and opening a result", async ({ page }) => {
    await page.goto("/knowledge-library");
    const input = page.getByTestId("klib-search-input");
    await input.fill("cte");
    const options = page.getByTestId("klib-search-results").getByRole("option");
    await expect(options.first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("klib-search-results").locator("mark").first()).toBeVisible();
    await input.press("ArrowDown");
    const firstId = await options.nth(0).getAttribute("id");
    await expect(input).toHaveAttribute("aria-activedescendant", firstId!);
    await expect(options.nth(0)).toHaveAttribute("aria-selected", "true");
    await input.press("ArrowDown");
    await expect(input).toHaveAttribute("aria-activedescendant", (await options.nth(1).getAttribute("id"))!);
    await input.press("ArrowUp");
    const href = await options.nth(0).getAttribute("href");
    await input.press("Enter");
    await expect(page).toHaveURL(new RegExp(`${href!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
  });

  test("Escape clears the selection, then the text", async ({ page }) => {
    await page.goto("/knowledge-library");
    const input = page.getByTestId("klib-search-input");
    await input.fill("joins");
    await expect(page.getByTestId("klib-search-results").getByRole("option").first()).toBeVisible({ timeout: 20_000 });
    await input.press("ArrowDown");
    await input.press("Escape");
    await expect(input).not.toHaveAttribute("aria-activedescendant");
    await input.press("Escape");
    await expect(input).toHaveValue("");
    await expect(page.getByTestId("klib-search-suggestions")).toBeVisible();
  });

  test("filters combine with the query; concept and problem notes are labelled apart", async ({ page }) => {
    await page.goto("/knowledge-library?q=cte");
    const options = page.getByTestId("klib-search-results").getByRole("option");
    await expect(options.first()).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[role=option][data-kind="concept"]').first()).toContainText("Concept note");
    await page.getByTestId("klib-filter-kind").selectOption("problem");
    await expect(options.first()).toBeVisible();
    const kinds = await options.evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute("data-kind")))]);
    expect(kinds).toEqual(["problem"]);
    await expect(options.first()).toContainText("Problem note");
    await expect(page).toHaveURL(/q=cte/);
    await expect(page).toHaveURL(/kind=problem/);
    await page.getByTestId("klib-filter-subject").selectOption("python");
    await expect(page.getByTestId("klib-search-empty").or(options.first())).toBeVisible();
  });

  test("empty state: no match shows suggestions", async ({ page }) => {
    await page.goto("/knowledge-library");
    await page.getByTestId("klib-search-input").fill("zzqqxx");
    const empty = page.getByTestId("klib-search-empty");
    await expect(empty).toBeVisible({ timeout: 20_000 });
    await expect(empty.locator(".kls-chip").first()).toBeVisible();
  });

  test("mobile 390: full-width field, results readable, no horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/knowledge-library");
    const input = page.getByTestId("klib-search-input");
    const box = await input.boundingBox();
    expect(box!.width).toBeGreaterThan(300);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await input.fill("http");
    await expect(page.getByTestId("klib-search-results").getByRole("option").first()).toBeVisible({ timeout: 20_000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  });

  test("Visual Notes hub links to the library", async ({ page }) => {
    await page.goto("/visual-notes");
    await page.getByTestId("vn-library-link").getByRole("link", { name: /Knowledge Library/ }).click();
    await expect(page).toHaveURL(/\/knowledge-library$/);
  });
});
