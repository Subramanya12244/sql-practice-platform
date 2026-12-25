import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { focusEditorAt, setEditorText, waitForEditor } from "./editor-helpers";
import { useCdnCache } from "./cdnCache";

// Monaco and Pyodide come from their CDN; cache them on disk for the run so a slow connection does not decide the result.
useCdnCache(test);

/**
 * Debug Studio (docs/editor-debug/ARCHITECTURE.md) on real pages, desktop (Monaco) and mobile (CodeMirror):
 *  - SQL question page: Debug opens the studio, the stage list shows numeric row counts, Step over moves the current stage.
 *  - Python practice page: F9 at a line sets a breakpoint, Restart records with it, the paused line and a variable value show.
 *  - Mobile: no Monaco request, the debugger controls are on screen with 44 px targets.
 * Run: E2E_BASE_URL=http://localhost:5196 npx playwright test e2e/debug-studio.spec.ts (needs the PGlite and Pyodide CDNs).
 */
test.describe.configure({ timeout: 300_000 });

const studio = (page: Page) => page.getByTestId("debug-studio");
const status = (page: Page) => page.getByTestId("debug-status");

test("SQL: Debug shows the stages, Step over moves the current stage", async ({ page, isMobile }) => {
  const monaco: string[] = [];
  page.on("request", (r) => { if (/npm\/monaco-editor@|\/min\/vs\//.test(r.url())) monaco.push(r.url()); });
  await page.goto("/questions/q01-product-revenue/");
  // Phones show the question first; the editor is one section further (same as e2e/editor-hybrid.spec.ts).
  if (isMobile) await page.getByRole("navigation", { name: "Page sections" }).getByRole("link", { name: "Editor" }).click();
  await waitForEditor(page);
  await setEditorText(page, "SELECT product_name, unit_price\nFROM products\nWHERE unit_price > 20\nORDER BY unit_price DESC;");

  await page.getByRole("button", { name: "Debug", exact: true }).click();
  await expect(studio(page)).toBeVisible();
  await expect(studio(page).getByTestId("debug-mode")).toContainText("Logical inspection");
  await expect(studio(page).getByTestId("debug-units")).toBeVisible({ timeout: 120_000 });
  await expect(status(page)).toContainText(/Stage 1 of \d+/, { timeout: 120_000 });

  const counts = await studio(page).getByTestId("debug-unit-rows").allTextContents();
  expect(counts.length).toBeGreaterThan(1);
  // Every executed stage reports numbers ("77 in → 77 out"); "?" appears only where a count does not apply.
  expect(counts.some((c) => /\d+ out/.test(c))).toBe(true);

  const current = () => studio(page).locator('[data-current="true"]').textContent();
  const before = await current();
  await studio(page).getByRole("button", { name: "Step over" }).click();
  await expect(status(page)).toContainText(/Stage 2 of \d+/);
  await expect.poll(current).not.toBe(before);

  if (isMobile) {
    expect(monaco, "touch devices never download Monaco").toEqual([]);
    const bar = studio(page).getByRole("toolbar", { name: "Debugger controls" });
    const step = bar.getByRole("button", { name: "Step over" });
    await step.scrollIntoViewIfNeeded();
    await expect(step).toBeInViewport();
    const box = await step.boundingBox();
    expect(box && box.height >= 44 && box.width >= 44).toBe(true);
  }
});

test("Python: a breakpoint set with F9 pauses the replay there and shows a variable", async ({ page, isMobile }) => {
  page.on("dialog", (d) => { void d.accept(); });
  const monaco: string[] = [];
  page.on("request", (r) => { if (/npm\/monaco-editor@|\/min\/vs\//.test(r.url())) monaco.push(r.url()); });
  await page.goto("/practice/python/cart-line-total/");
  await waitForEditor(page);
  const code = "def cart_total(items):\n    total = 0\n    for it in items:\n        total += it['qty'] * it['price']\n    return total\n\nresult = cart_total([{'qty': 2, 'price': 3}, {'qty': 1, 'price': 4}])\nprint(result)\n";
  await setEditorText(page, code);

  await page.getByRole("button", { name: "Debug", exact: true }).click();
  await expect(studio(page)).toBeVisible();
  await expect(studio(page).getByTestId("debug-mode")).toContainText("Replay of a recorded run");
  await expect(status(page)).toContainText(/Paused|End of the recorded run/, { timeout: 240_000 });

  // F9 with the caret on line 5 ("return total") toggles a breakpoint there.
  await focusEditorAt(page, code.indexOf("return total"));
  await page.keyboard.press("F9");
  await expect(studio(page).getByRole("tab", { name: /Breakpoints \(1\)/ })).toBeVisible();

  await studio(page).getByRole("button", { name: "Restart" }).first().click();
  await expect(status(page)).toContainText(/Paused|End of the recorded run/, { timeout: 120_000 });
  if (!/line 5\b/.test((await status(page).textContent()) ?? "")) await studio(page).getByRole("button", { name: /Continue/ }).click();
  await expect(status(page)).toContainText(/line 5\b/);

  if (isMobile) await studio(page).getByRole("tab", { name: "Variables" }).click();
  const vars = studio(page).getByTestId("debug-variables");
  await expect(vars).toContainText("total");
  await expect(vars).toContainText("10");

  if (isMobile) {
    expect(monaco, "touch devices never download Monaco").toEqual([]);
    const cont = studio(page).getByRole("toolbar", { name: "Debugger controls" }).getByRole("button").first();
    await cont.scrollIntoViewIfNeeded();
    await expect(cont).toBeInViewport();
  }
});
