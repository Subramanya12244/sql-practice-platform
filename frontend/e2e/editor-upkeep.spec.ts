/**
 * Monaco upkeep (docs/sqlviz-audit/A_AUDIT.md A-03, A-27) on the real question page:
 *   E2E_BASE_URL=http://localhost:5195 npx playwright test e2e/editor-upkeep.spec.ts --project=desktop --project=mobile
 * - A-27: below lg the SQL toolbar is one row (Format, Run selection, Run All, Submit, More), 44 px targets, keyboard menu; the
 *   phone Tools panel opens below the editor instead of over it; the desktop toolbar is unchanged.
 * - A-03: every Monaco file loaded in the main thread carries a sha384 integrity; tampered bytes fall back to the plain editor.
 * Screenshots: docs/editor-hybrid/qa/upkeep/ (repo root).
 */
import type { Page } from "@playwright/test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "./fixtures";
import { EDITOR_SELECTOR } from "./editor-helpers";
import { openQuestion } from "./sqlviz-helpers";

const SHOTS = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "docs", "editor-hybrid", "qa", "upkeep");
const toolbar = (page: Page) => page.getByTestId("sql-editor-toolbar");
const isDesktopProject = () => test.info().project.name === "desktop";

async function box(page: Page, selector: string) {
  return (await page.locator(selector).first().boundingBox())!;
}

/** The one-row compact toolbar: the five controls, each at least 44 x 44, on one line, nothing overflowing. */
async function expectCompactToolbar(page: Page, width: number) {
  const bar = toolbar(page);
  await expect(bar).toBeVisible();
  const names = ["Format SQL", "Run selection", "Run All", "Submit", "More editor actions"];
  const tops: number[] = [];
  for (const name of names) {
    const b = (await bar.getByRole("button", { name, exact: name !== "Run selection" }).boundingBox())!;
    expect(b, name).toBeTruthy();
    expect(b.width, `${name} width`).toBeGreaterThanOrEqual(44);
    expect(b.height, `${name} height`).toBeGreaterThanOrEqual(44);
    tops.push(b.y);
  }
  expect(Math.max(...tops) - Math.min(...tops), "one row").toBeLessThanOrEqual(2);
  expect((await bar.boundingBox())!.height, "toolbar height").toBeLessThanOrEqual(64);
  // Secondary actions live in the More menu, not on the bar.
  for (const name of ["Copy SQL", "Clear editor", "Reset to the starter query", "Toggle comment"]) await expect(bar.getByRole("button", { name })).toBeHidden();
  await expect(bar.getByRole("button", { name: "Same tab" })).toBeHidden();
  expect(await bar.evaluate((e) => e.scrollWidth - e.clientWidth), "toolbar overflow").toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth), "page overflow").toBeLessThanOrEqual(width);
}

test.describe("editor toolbar on a phone (390 x 844)", () => {
  test.beforeEach(({ page }) => { test.skip((page.viewportSize()?.width ?? 1440) >= 640, "phone project only"); });

  test("one compact row, a taller editor, More menu by keyboard, Tools below the editor", async ({ page }) => {
    await openQuestion(page);
    await page.getByRole("navigation", { name: "Page sections" }).getByRole("link", { name: "Editor" }).click();
    await expectCompactToolbar(page, 390);
    expect((await box(page, EDITOR_SELECTOR)).height, "editor height (was 242 px with the 3-row toolbar)").toBeGreaterThanOrEqual(290);
    await page.screenshot({ path: join(SHOTS, "390x844-editor.png") });

    // Keyboard: Enter opens on the first item, arrows move, Enter chooses and returns focus to the button, Escape closes.
    const more = toolbar(page).getByRole("button", { name: "More editor actions" });
    await more.focus();
    await page.keyboard.press("Enter");
    const menu = page.getByRole("menu", { name: "More editor actions" });
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("menuitemradio", { name: "Results in the same tab" })).toBeFocused();
    for (const item of await menu.locator('[role^="menuitem"]').all()) expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: join(SHOTS, "390x844-more-menu.png") });
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitemradio", { name: "Results in a new tab" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(menu).toBeHidden();
    await expect(more).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitemradio", { name: "Results in a new tab" })).toHaveAttribute("aria-checked", "true");
    await page.keyboard.press("End");
    await expect(menu.getByRole("menuitem", { name: "Reset to the starter query" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(more).toBeFocused();

    // Tools: in the page below the editor and results, never over the editor.
    await page.getByRole("button", { name: "Tools" }).click();
    const tools = page.getByTestId("pp-tools-narrow");
    await expect(tools).toBeVisible();
    const t = (await tools.boundingBox())!;
    const ed = await box(page, EDITOR_SELECTOR);
    const results = await box(page, "#pp-results");
    expect(t.y, "tools start below the editor").toBeGreaterThanOrEqual(ed.y + ed.height);
    expect(t.y, "tools start below the results").toBeGreaterThanOrEqual(results.y + results.height - 1);
    await expect(page.getByRole("complementary", { name: "Workspace tools" })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.screenshot({ path: join(SHOTS, "390x844-tools.png") });
    await page.getByRole("button", { name: "Close workspace tools" }).click();
    await expect(tools).toBeHidden();
  });

  test("busy: Running and Submitting shrink to spinners, still one row, names kept for screen readers", async ({ page, context }) => {
    // Hold the dataset download so PostgreSQL stays "starting": Run All and Submit then show their longest (busy) labels.
    await context.route("**/data/northwind.sql", () => { /* never answered */ });
    await openQuestion(page);
    await page.locator(EDITOR_SELECTOR).first().click();
    const bar = toolbar(page);
    await expect(bar.getByRole("button", { name: "Running…" })).toBeVisible({ timeout: 15_000 });
    await expect(bar.getByRole("button", { name: "Submitting…" })).toBeVisible();
    const tops = await Promise.all(["Format SQL", "Running…", "Submitting…", "More editor actions"].map(async (n) => (await bar.getByRole("button", { name: n }).boundingBox())!.y));
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(2);
    expect(await bar.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.getByRole("navigation", { name: "Page sections" }).getByRole("link", { name: "Editor" }).click();
    await page.screenshot({ path: join(SHOTS, "390x844-toolbar-busy.png") });
  });
});

test.describe("editor toolbar on a tablet (820 x 1180)", () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });
  test.beforeEach(() => { test.skip(!isDesktopProject(), "runs once, in the desktop project with a tablet viewport"); });

  test("one compact row, with and without the Tools side panel", async ({ page }) => {
    await page.goto("/questions/q01-product-revenue");
    await page.getByRole("link", { name: /Jump to the editor/ }).first().click();
    await page.locator(EDITOR_SELECTOR).first().waitFor({ timeout: 60_000 });
    await expectCompactToolbar(page, 820);
    await page.screenshot({ path: join(SHOTS, "820x1180-editor.png") });
    await page.getByRole("button", { name: "Schema & tools" }).click();
    await expect(page.getByRole("complementary", { name: "Workspace tools" })).toBeVisible();
    await expectCompactToolbar(page, 820);
    // The side panel sits beside the editor, not over it.
    const ed = await box(page, EDITOR_SELECTOR);
    const side = (await page.getByRole("complementary", { name: "Workspace tools" }).boundingBox())!;
    expect(side.x).toBeGreaterThanOrEqual(ed.x + ed.width - 1);
    await page.screenshot({ path: join(SHOTS, "820x1180-tools.png") });
  });
});

test.describe("editor toolbar on desktop (1440 x 900)", () => {
  test.beforeEach(() => { test.skip(!isDesktopProject(), "desktop project only"); });

  test("unchanged: every action on the bar at 32 px, result-tab toggle visible, no More menu", async ({ page }) => {
    await openQuestion(page);
    const bar = toolbar(page);
    for (const name of ["Same tab", "New tab", "Format SQL", "Toggle comment", "Copy SQL", "Clear editor", "Reset to the starter query"]) await expect(bar.getByRole("button", { name, exact: true })).toBeVisible();
    await expect(bar.getByRole("button", { name: "More editor actions" })).toBeHidden();
    expect((await bar.getByRole("button", { name: "Format SQL" }).boundingBox())!.height).toBe(32);
    expect((await bar.boundingBox())!.height).toBeLessThanOrEqual(50);
    await expect(bar.getByRole("button", { name: /Run All|Running…/ })).toHaveText(/Run All|Running…/);
    await page.screenshot({ path: join(SHOTS, "1440x900-desktop.png") });
  });
});

test.describe("Monaco Subresource Integrity (A-03)", () => {
  test.beforeEach(() => { test.skip(!isDesktopProject(), "desktop project only"); });

  test("every Monaco script and stylesheet in the page carries integrity and crossorigin", async ({ page }) => {
    await openQuestion(page);
    const els = await page.evaluate(() => [...document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>("script[src*='/monaco-editor@'], link[href*='/monaco-editor@']")]
      .map((e) => ({ url: e instanceof HTMLScriptElement ? e.src : e.href, integrity: e.getAttribute("integrity"), co: e.getAttribute("crossorigin") })));
    expect(els.map((e) => e.url.replace(/.*\/min\/vs\//, ""))).toEqual(expect.arrayContaining(["loader.js", "editor/editor.main.js", "editor/editor.main.css", "editor.api-CalNCsUg.js", "sql-32GpJSV2.js"]));
    for (const e of els) {
      expect(e.integrity, e.url).toMatch(/^sha384-[A-Za-z0-9+/]{64}$/);
      expect(e.co, e.url).toBe("anonymous");
    }
  });

  test("a Monaco module with changed bytes is refused and CodeMirror takes over", async ({ page }) => {
    await page.route("**/monaco-editor@*/min/vs/editor/editor.main.js", async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: `${await res.text()}\n/* tampered */` });
    });
    await page.goto("/questions/q01-product-revenue");
    // Hybrid editor: when Monaco cannot load on desktop, CodeMirror takes over (the textarea is only the last resort).
    await expect(page.locator('[data-editor-engine="codemirror"]').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(".cm-editor").first()).toBeVisible();
    await expect(page.locator(".monaco-editor")).toHaveCount(0); // the tampered Monaco was refused
    await expect(page.getByTestId("editor-fallback")).toHaveCount(0);
  });
});
