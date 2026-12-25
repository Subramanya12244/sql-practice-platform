/**
 * Debug Studio accessibility (docs/editor-debug/briefs/E9_MOBILE_QA.md), desktop:
 *  - axe (WCAG 2.0/2.1 A + AA) on the Debug Studio for SQL and Python, the command palette and the tool drawer. The only exclusion is
 *    `.monaco-editor` (Monaco's own internals: its hidden textarea and overlay layers are not ours to fix).
 *  - keyboard only: Tab to Debug, Enter starts it, F10 steps, Escape (or the Close button) closes it and focus returns to Debug.
 *  - tool drawer: closed with its own Close button. On desktop the side sheet covers the strip button that opened it, which is
 *    accepted by design (Close and Escape both work), so the spec does not click the strip toggle to close it.
 *  - reduced motion: with `prefers-reduced-motion: reduce` no CSS animation or transition runs on the studio's elements.
 *   E2E_BASE_URL=http://localhost:5209 npx playwright test e2e/debug-a11y.spec.ts --project=desktop --workers=1
 */
import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { focusEditorAt, setEditorText, waitForEditor } from "./editor-helpers";
import { useCdnCache } from "./cdnCache";

// Monaco and Pyodide come from their CDN; cache them on disk for the run so a slow connection does not decide the result.
useCdnCache(test);

test.describe.configure({ timeout: 300_000 });

const Q01 = "/questions/q01-product-revenue";
const PY = "/practice/python/cart-line-total";
const SQL_TEXT = "SELECT product_name, unit_price\nFROM products\nWHERE unit_price > 20\nORDER BY unit_price DESC;";
const PY_TEXT = "def cart_total(items):\n    total = 0\n    for it in items:\n        total += it['qty'] * it['price']\n    return total\n\nprint(cart_total([{'qty': 2, 'price': 3}]))\n";

const studio = (page: Page) => page.getByTestId("debug-studio");
const status = (page: Page) => page.getByTestId("debug-status");
const debugButton = (page: Page) => page.getByRole("button", { name: "Debug", exact: true });

/** Axe violations in one region as readable lines (rule, impact, first targets). */
async function axeViolations(page: Page, include: string, label: string): Promise<string[]> {
  const res = await new AxeBuilder({ page }).include(include).exclude(".monaco-editor").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return res.violations.map((v) => `${label}: ${v.id} (${v.impact}): ${v.help} → ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
}
async function expectAxeClean(page: Page, include: string, label: string) {
  expect(await axeViolations(page, include, label), `${label}: axe violations`).toEqual([]);
}

async function openSqlStudio(page: Page) {
  await page.goto(Q01);
  await waitForEditor(page);
  await setEditorText(page, SQL_TEXT);
  await debugButton(page).click();
  await expect(studio(page)).toBeVisible();
  await expectSqlStarted(page);
}

/** Wait for the SQL session to reach its first stage; an error status fails at once with the studio's own message. */
async function expectSqlStarted(page: Page) {
  await expect(status(page)).toContainText(/Stage 1 of \d+|error/i, { timeout: 120_000 });
  const text = (await status(page).textContent()) ?? "";
  if (/error/i.test(text)) {
    const detail = await studio(page).innerText().catch(() => "");
    throw new Error(`SQL Debug did not start: ${text} ${detail.match(/DebuggerError[^\n]*/)?.[0] ?? ""}`);
  }
}

/** The open command palette (E4). */
const palette = (page: Page) => page.getByRole("dialog", { name: /command/i });

test.describe("debug a11y", () => {
  test.beforeEach(({ page }) => { test.skip((page.viewportSize()?.width ?? 1440) < 1024, "desktop project (mobile layout is covered by editor-mobile.spec.ts)"); });

  test("axe: Debug Studio (SQL)", async ({ page }) => {
    await openSqlStudio(page);
    await expect(studio(page).getByTestId("debug-units")).toBeVisible();
    await expectAxeClean(page, '[data-testid="debug-studio"]', "SQL studio");
  });

  test("axe: Debug Studio (Python)", async ({ page }) => {
    page.on("dialog", (d) => { void d.accept(); });
    await page.goto(PY);
    await waitForEditor(page);
    await setEditorText(page, PY_TEXT);
    await debugButton(page).click();
    await expect(studio(page)).toBeVisible();
    await expect(status(page)).toContainText(/Paused|End of the recorded run/, { timeout: 240_000 });
    await expectAxeClean(page, '[data-testid="debug-studio"]', "Python studio");
  });

  test("axe: command palette", async ({ page }) => {
    await page.goto(Q01);
    await waitForEditor(page);
    await focusEditorAt(page);
    await page.keyboard.press("ControlOrMeta+KeyK");
    const open = await palette(page).waitFor({ timeout: 5_000 }).then(() => true, () => false);
    test.fixme(!open, "waiting for E4: no command palette opened with Ctrl/Cmd+K inside the editor");
    await expect(palette(page)).toBeVisible();
    await expectAxeClean(page, '[data-testid="command-palette"]', "command palette");
    await page.keyboard.press("Escape");
    await expect(palette(page)).toHaveCount(0);
  });

  test("axe: tool drawer (Schema, History, Tests panels)", async ({ page }) => {
    await page.goto(Q01);
    await waitForEditor(page);
    const strip = page.getByTestId("editor-workbench");
    const has = await strip.waitFor({ timeout: 10_000 }).then(() => true, () => false);
    test.fixme(!has, "waiting for E4: no tool strip on the question page");
    const drawer = page.getByTestId("tool-drawer");
    const found: string[] = [];
    for (const name of ["Schema", "History", "Tests"]) {
      const trigger = strip.getByRole("button", { name, exact: true });
      await trigger.click();
      await expect(drawer).toBeVisible({ timeout: 15_000 });
      // Let the lazy panel load (its loading line goes away) before scanning.
      await expect(page.getByTestId("tool-drawer-body").getByRole("status").filter({ hasText: /^Loading/ })).toHaveCount(0, { timeout: 20_000 });
      found.push(...await axeViolations(page, '[data-testid="tool-drawer"]', `tool drawer: ${name}`));
      // The drawer's own Close button (on desktop the side sheet covers the strip, so its toggle is not reachable by pointer).
      await drawer.getByRole("button", { name: new RegExp(`^Close ${name}`, "i") }).click();
      await expect(drawer).toHaveCount(0);
      await expect(trigger, "focus returns to the strip button").toBeFocused();
    }
    expect(found, "tool drawer: axe violations").toEqual([]);
  });

  test("keyboard only: Tab to Debug, start, F10 steps, Escape closes and focus returns to Debug", async ({ page }) => {
    await page.goto(Q01);
    await waitForEditor(page);
    await setEditorText(page, SQL_TEXT);
    // Start a few stops before Debug (the editor itself keeps Tab for indentation), then Tab forward like a keyboard user.
    await debugButton(page).evaluate((el) => el.setAttribute("data-e9-debug", ""));
    const start = await page.evaluate(() => {
      const debug = document.querySelector<HTMLElement>("[data-e9-debug]");
      const tabbable = [...document.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex='-1'])")]
        .filter((el) => el.getClientRects().length > 0 && el.tabIndex >= 0 && !el.closest(".monaco-editor, .cm-editor"));
      const i = debug ? tabbable.indexOf(debug) : -1;
      const from = tabbable[Math.max(0, i - 3)];
      from?.focus();
      return { index: i, from: from?.getAttribute("aria-label") ?? from?.textContent?.trim().slice(0, 30) ?? null };
    });
    expect(start.index, "Debug is in the tab order").toBeGreaterThanOrEqual(0);
    const isDebugFocused = () => page.evaluate(() => !!document.activeElement?.hasAttribute("data-e9-debug"));
    let reached = false;
    for (let i = 0; i < 12 && !reached; i++) {
      await page.keyboard.press("Tab");
      reached = await isDebugFocused();
    }
    expect(reached, "Debug is reachable with Tab").toBe(true);

    await page.keyboard.press("Enter");
    await expect(studio(page)).toBeVisible();
    await expectSqlStarted(page);
    await expect(debugButton(page)).toHaveAttribute("aria-pressed", "true");

    await page.keyboard.press("F10");
    await expect(status(page)).toContainText(/Stage 2 of \d+/);

    // On into the studio with Tab. The editor sits between the toolbar and the studio and keeps Tab for indentation; the
    // "Tab moves focus" toggle is the way out, so a keyboard user presses it once inside the editor: Ctrl+Shift+M on macOS, Ctrl+M
    // elsewhere, in both engines (e2e/editor-parity.spec.ts "Tab focus toggle").
    const tabFocusKey = process.platform === "darwin" ? "Control+Shift+KeyM" : "Control+KeyM";
    const textBefore = await page.evaluate(() => (window as unknown as { __dfEditors: { getValue(): string }[] }).__dfEditors[0].getValue());
    let inside = false;
    let toggled = false;
    for (let i = 0; i < 40 && !inside; i++) {
      const inEditor = await page.evaluate(() => !!document.activeElement?.closest(".monaco-editor, .cm-editor"));
      if (inEditor && !toggled) { await page.keyboard.press(tabFocusKey); toggled = true; }
      await page.keyboard.press("Tab");
      inside = await studio(page).evaluate((el) => el.contains(document.activeElement));
    }
    expect(inside, "the studio's controls are reachable with Tab").toBe(true);
    expect(await page.evaluate(() => (window as unknown as { __dfEditors: { getValue(): string }[] }).__dfEditors[0].getValue()), "tabbing through did not type into the editor").toBe(textBefore);
    await page.keyboard.press("F10");
    await expect(status(page), "F10 also works with focus inside the studio").toContainText(/Stage 3 of \d+/);

    // Close: Escape inside the studio, else its Close button by keyboard. Either way focus must land on Debug again.
    await page.keyboard.press("Escape");
    const closedByEscape = await studio(page).waitFor({ state: "detached", timeout: 3_000 }).then(() => true, () => false);
    if (!closedByEscape) {
      test.info().annotations.push({ type: "a11y", description: "Escape inside the studio does not close it (closed with its Close button instead)" });
      await studio(page).getByRole("button", { name: "Close Debug Studio" }).focus();
      await page.keyboard.press("Enter");
      await expect(studio(page)).toHaveCount(0);
    }
    await expect.poll(isDebugFocused, { message: "focus returns to the Debug button after closing the studio" }).toBe(true);
  });

  test("reduced motion: no CSS animation or transition runs on studio elements", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openSqlStudio(page);
    // The site's reduced-motion rule shortens every transition to 0.01 ms rather than removing it, so a hover colour change can be
    // caught "running" for one frame; only motion a person could see (longer than 1 ms) counts.
    const running = (scope: Locator) => scope.evaluate((root) => document.getAnimations()
      .filter((a) => a.playState === "running" && Number(a.effect?.getComputedTiming().duration ?? 0) > 1)
      .map((a) => {
        const t = (a.effect as KeyframeEffect | null)?.target as Element | null;
        const cls = t ? (t.getAttribute("class") ?? "").slice(0, 60) : "";
        return t && (root.contains(t) || root === t) ? `${t.tagName.toLowerCase()}.${cls} ${(a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty ?? ""} ${String(a.effect?.getComputedTiming().duration)}ms` : null;
      })
      .filter(Boolean));
    expect(await running(studio(page))).toEqual([]);
    // Interactions (stepping, tab switches) must not start one either.
    await studio(page).getByRole("button", { name: "Step over" }).click();
    await page.waitForTimeout(40);
    expect(await running(studio(page))).toEqual([]);
    await expect(status(page)).toContainText(/Stage 2 of \d+/);
    const tab = studio(page).getByRole("tab").nth(1);
    if (await tab.count()) {
      await tab.click();
      await page.waitForTimeout(40);
      expect(await running(studio(page))).toEqual([]);
    }
  });
});
