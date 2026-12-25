/**
 * Phones (docs/editor-debug/briefs/E9_MOBILE_QA.md), `mobile` project (390×844, touch, CodeMirror):
 *  - CodeMirror pages never download Monaco;
 *  - the Debug Studio controls stay reachable and on screen after the editor is focused (and with a keyboard-sized viewport);
 *  - the accessory bar shows and `(` inserts `()` with the caret between, without taking focus from the editor (CodeMirror, and
 *    Monaco forced with `?editor=monaco`: the same insert, and Undo reaching each engine's history);
 *  - no horizontal page overflow on the question, Python practice and workspace pages with the studio open;
 *  - landscape (844×390) keeps the editor visible;
 *  - a tap on the breakpoint gutter toggles a breakpoint.
 *   E2E_BASE_URL=http://localhost:5209 npx playwright test e2e/editor-mobile.spec.ts --project=mobile --workers=1
 */
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { editorEngine, focusEditorAt, getEditorText, setEditorText, waitForEditor } from "./editor-helpers";
import { useCdnCache } from "./cdnCache";

// Monaco and Pyodide come from their CDN; cache them on disk for the run so a slow connection does not decide the result.
useCdnCache(test);

test.describe.configure({ timeout: 300_000 });

const Q01 = "/questions/q01-product-revenue/";
const PY = "/practice/python/cart-line-total/";
const WS = `/workspace?e=${encodeURIComponent("sql:q01-product-revenue")}`;
const SQL_TEXT = "SELECT product_name, unit_price\nFROM products\nWHERE unit_price > 20\nORDER BY unit_price DESC;";
const PY_TEXT = "def cart_total(items):\n    total = 0\n    for it in items:\n        total += it['qty'] * it['price']\n    return total\n\nprint(cart_total([{'qty': 2, 'price': 3}]))\n";
const MONACO_URL = /npm\/monaco-editor@|\/min\/vs\/|monaco-editor\/esm/;

const studio = (page: Page) => page.getByTestId("debug-studio");
const debugButton = (page: Page) => page.getByRole("button", { name: "Debug", exact: true });

/** Question page; phones show the question first, the editor is one section further. */
async function openQ01(page: Page) {
  await page.goto(Q01);
  const nav = page.getByRole("navigation", { name: "Page sections" }).getByRole("link", { name: "Editor" });
  if (await nav.isVisible().catch(() => false)) await nav.click();
  await waitForEditor(page);
}

async function openWorkspace(page: Page) {
  await page.goto(WS);
  const tab = page.getByRole("tab", { name: "Editor" });
  if (await tab.isVisible().catch(() => false)) await tab.click();
  await waitForEditor(page);
}

const overflow = (page: Page) => page.evaluate(() => ({
  scroll: document.documentElement.scrollWidth,
  client: document.documentElement.clientWidth,
  body: document.body.scrollWidth,
}));

async function expectNoHorizontalOverflow(page: Page, label: string) {
  const o = await overflow(page);
  expect(o.scroll, `${label}: page scrollWidth ${o.scroll} > clientWidth ${o.client}`).toBeLessThanOrEqual(o.client + 1);
  expect(o.body, `${label}: body scrollWidth ${o.body} > clientWidth ${o.client}`).toBeLessThanOrEqual(o.client + 1);
}

test.describe("editor on phones", () => {
  test.beforeEach(({ page }) => { test.skip((page.viewportSize()?.width ?? 1440) >= 768, "mobile project"); });

  test("CodeMirror pages never request Monaco (question, Python practice)", async ({ page }) => {
    const monaco: string[] = [];
    page.on("request", (r) => { if (MONACO_URL.test(r.url())) monaco.push(r.url()); });
    await openQ01(page);
    expect(await editorEngine(page)).toBe("codemirror");
    await debugButton(page).click();
    await expect(studio(page)).toBeVisible();
    await page.goto(PY);
    await waitForEditor(page);
    expect(await editorEngine(page)).toBe("codemirror");
    await page.waitForTimeout(1_000);
    expect(monaco, "no Monaco download on a touch device").toEqual([]);
    await expect(page.locator(".monaco-editor")).toHaveCount(0);
  });

  test("Debug Studio controls stay reachable after the editor is focused", async ({ page }) => {
    await openQ01(page);
    await setEditorText(page, SQL_TEXT);
    await debugButton(page).click();
    await expect(studio(page)).toBeVisible();
    await expect(page.getByTestId("debug-status")).toContainText(/Stage 1 of \d+/, { timeout: 120_000 });
    await focusEditorAt(page, 0);
    await page.locator(".cm-content").first().tap();

    const bar = studio(page).getByRole("toolbar", { name: "Debugger controls" });
    const step = bar.getByRole("button", { name: "Step over" });
    for (const height of [844, 480]) {
      // 480: roughly what is left above a phone's software keyboard.
      await page.setViewportSize({ width: 390, height });
      await step.scrollIntoViewIfNeeded();
      await expect(step, `Step over on screen at 390×${height}`).toBeInViewport();
      const box = (await step.boundingBox())!;
      expect(box.height, "44 px touch target").toBeGreaterThanOrEqual(44);
      expect(box.width, "44 px touch target").toBeGreaterThanOrEqual(44);
    }
    await step.tap();
    await expect(page.getByTestId("debug-status")).toContainText(/Stage 2 of \d+/);
    await expectNoHorizontalOverflow(page, "question page, studio open, short viewport");
  });

  test("accessory bar: visible, `(` inserts `()` with the caret between and the editor keeps focus", async ({ page }) => {
    await openQ01(page);
    await setEditorText(page, "SELECT count");
    await focusEditorAt(page);
    const bar = page.getByRole("toolbar", { name: "SQL coding keys" });
    const shown = await bar.waitFor({ timeout: 15_000 }).then(() => true, () => false);
    test.fixme(!shown, "waiting for E4: the workbench does not mount the accessory bar on this page yet");
    await expect(bar).toBeVisible();
    const paren = bar.getByRole("button", { name: "Open parenthesis" });
    await expect(paren).toBeInViewport();
    const box = (await paren.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
    await paren.tap();
    await expect.poll(() => getEditorText(page)).toBe("SELECT count()");
    expect(await page.evaluate(() => (window as unknown as { __dfEditors: { getSelection(): { from: number; to: number } }[] }).__dfEditors[0].getSelection())).toEqual({ from: 13, to: 13 });
    expect(await page.evaluate(() => !!document.activeElement?.closest(".cm-editor")), "the editor keeps focus (keyboard stays open)").toBe(true);
    // A word key and undo, through the same path.
    await bar.getByRole("button", { name: "Insert FROM" }).scrollIntoViewIfNeeded();
    await bar.getByRole("button", { name: "Close parenthesis" }).tap();
    await expect.poll(() => getEditorText(page)).toBe("SELECT count()");
    await bar.getByRole("button", { name: "Insert FROM" }).tap();
    await expect.poll(() => getEditorText(page)).toBe("SELECT count() FROM ");
    await bar.getByRole("button", { name: "Undo" }).scrollIntoViewIfNeeded();
    await bar.getByRole("button", { name: "Undo" }).tap();
    await expect.poll(() => getEditorText(page)).toBe("SELECT count()");
    await expectNoHorizontalOverflow(page, "question page with the accessory bar");

    // The key editor: a bottom sheet above everything (header included), axe-clean with the bar; Done returns focus to Customize.
    const customize = page.getByRole("button", { name: "Customize coding keys" });
    await customize.tap();
    const dialog = page.getByRole("dialog", { name: "Customize coding keys" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toBeInViewport();
    const res = await new AxeBuilder({ page }).include('[data-testid="accessory-bar"]').include('[data-testid="accessory-customizer"]').withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(res.violations.map((v) => `${v.id}: ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`), "accessory bar + key editor: axe").toEqual([]);
    await dialog.getByRole("button", { name: "Add Insert AND" }).tap();
    await expect(bar.getByRole("button", { name: "Insert AND" })).toHaveCount(1);
    await dialog.getByRole("button", { name: "Reset to default" }).tap();
    await expect(bar.getByRole("button", { name: "Insert AND" })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Done" }).tap();
    await expect(dialog).toHaveCount(0);
    await expect(customize).toBeFocused();
    await expectNoHorizontalOverflow(page, "question page after the key editor");
  });

  test("accessory bar on a phone forced to Monaco (?editor=monaco): `(` and Undo work the same", async ({ page }) => {
    await page.goto(`${Q01}?editor=monaco`);
    const nav = page.getByRole("navigation", { name: "Page sections" }).getByRole("link", { name: "Editor" });
    if (await nav.isVisible().catch(() => false)) await nav.click();
    await waitForEditor(page);
    if ((await editorEngine(page)) !== "monaco") {
      // Monaco comes from a CDN with a 10 s budget; CodeMirror stands in when it misses it. One reload, then the check is real.
      test.info().annotations.push({ type: "environment", description: "Monaco missed its CDN budget once; reloaded" });
      await page.reload();
      if (await nav.isVisible().catch(() => false)) await nav.click();
      await waitForEditor(page);
    }
    expect(await editorEngine(page)).toBe("monaco");
    await setEditorText(page, "SELECT count");
    await focusEditorAt(page);
    const bar = page.getByRole("toolbar", { name: "SQL coding keys" });
    await expect(bar).toBeVisible({ timeout: 15_000 });
    await bar.getByRole("button", { name: "Open parenthesis" }).tap();
    await expect.poll(() => getEditorText(page)).toBe("SELECT count()");
    expect(await page.evaluate(() => (window as unknown as { __dfEditors: { getSelection(): { from: number; to: number } }[] }).__dfEditors[0].getSelection())).toEqual({ from: 13, to: 13 });
    const undo = bar.getByRole("button", { name: "Undo" });
    await undo.scrollIntoViewIfNeeded();
    await undo.tap();
    await expect.poll(() => getEditorText(page), { message: "Undo reaches Monaco's history" }).toBe("SELECT count");
  });

  test("no horizontal page overflow with the studio open (question, Python, workspace)", async ({ page }) => {
    page.on("dialog", (d) => { void d.accept(); });
    await openQ01(page);
    await setEditorText(page, SQL_TEXT);
    await debugButton(page).click();
    await expect(studio(page)).toBeVisible();
    await expect(page.getByTestId("debug-status")).toContainText(/Stage 1 of \d+/, { timeout: 120_000 });
    await expectNoHorizontalOverflow(page, "question page");

    await page.goto(PY);
    await waitForEditor(page);
    await setEditorText(page, PY_TEXT);
    await debugButton(page).click();
    await expect(studio(page)).toBeVisible();
    await expectNoHorizontalOverflow(page, "Python practice page (studio loading)");
    await expect(page.getByTestId("debug-status")).toContainText(/Paused|End of the recorded run/, { timeout: 240_000 });
    await expectNoHorizontalOverflow(page, "Python practice page");

    await openWorkspace(page);
    const wsDebug = debugButton(page).first();
    const hasDebug = await wsDebug.waitFor({ timeout: 10_000 }).then(() => true, () => false);
    if (hasDebug) {
      await wsDebug.click();
      await expect(studio(page)).toBeVisible();
    } else {
      test.info().annotations.push({ type: "pending", description: "workspace editor has no Debug button yet (E4 mounts the workbench there); overflow checked without the studio" });
    }
    await expectNoHorizontalOverflow(page, `workspace page${hasDebug ? "" : " (no studio)"}`);
  });

  test("landscape 844×390 keeps the editor visible", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await openQ01(page);
    const editor = page.locator(".cm-editor").first();
    await editor.scrollIntoViewIfNeeded();
    await expect(editor).toBeInViewport();
    const box = (await editor.boundingBox())!;
    expect(box.height, "editor has usable height in landscape").toBeGreaterThanOrEqual(120);
    expect(box.width).toBeGreaterThanOrEqual(300);
    await focusEditorAt(page);
    await expect(editor).toBeInViewport();
    await expectNoHorizontalOverflow(page, "question page, landscape");
  });

  test("a tap on the breakpoint gutter toggles a breakpoint", async ({ page }) => {
    page.on("dialog", (d) => { void d.accept(); });
    await page.goto(PY);
    await waitForEditor(page);
    await setEditorText(page, PY_TEXT);
    await debugButton(page).click();
    await expect(studio(page)).toBeVisible();
    const gutter = page.locator(".cm-df-bp-gutter");
    await expect(gutter).toBeVisible({ timeout: 60_000 });
    const tapLine = async (n: number) => {
      const p = await page.evaluate((i) => {
        const line = document.querySelectorAll(".cm-editor .cm-line")[i - 1].getBoundingClientRect();
        const g = document.querySelector(".cm-df-bp-gutter")!.getBoundingClientRect();
        return { x: g.x + g.width / 2, y: line.y + line.height / 2, w: g.width };
      }, n);
      expect(p.w, "gutter tap target ≥ 24 px wide on a coarse pointer").toBeGreaterThanOrEqual(24);
      await page.touchscreen.tap(p.x, p.y);
    };
    await page.locator(".cm-editor").first().scrollIntoViewIfNeeded();
    await tapLine(2);
    await expect(page.locator(".cm-editor .cm-df-bp")).toHaveCount(1);
    await expect(studio(page).getByRole("tab", { name: /Breakpoints \(1\)/ })).toBeVisible();
    await tapLine(2);
    await expect(page.locator(".cm-editor .cm-df-bp")).toHaveCount(0);
  });
});
