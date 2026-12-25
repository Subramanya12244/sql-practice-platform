import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { focusEditorAt, setEditorText, waitForEditor } from "./editor-helpers";
import { useCdnCache } from "./cdnCache";

// Monaco and Pyodide come from their CDN; cache them on disk for the run so a slow connection does not decide the result.
useCdnCache(test);

/**
 * Python Debug Studio visuals (docs/editor-debug/briefs/E6_PY_VISUAL.md) on the real Python practice page, desktop (Monaco) and
 * mobile (CodeMirror), with real Pyodide (and pandas for the data inspector):
 *  - a breakpoint inside a loop: Continue twice, the loop variable's value changes and is marked "changed";
 *  - a pandas program: the data inspector names the column added by `assign` and the method on that line;
 *  - an exception: the post-mortem view, the "Go to line" jump and the exception line in the editor;
 *  - axe (WCAG 2.2 AA tags) finds nothing in the studio in each of those views, and the studio never overflows the page width.
 * Run: E2E_BASE_URL=http://localhost:5206 npx playwright test e2e/debug-py-visual.spec.ts --workers=1 (needs the Pyodide CDN).
 */
test.describe.configure({ timeout: 360_000 });

const PAGE = "/practice/python/cart-line-total/";
const studio = (page: Page) => page.getByTestId("debug-studio");
const status = (page: Page) => page.getByTestId("debug-status");

async function openDebugger(page: Page, code: string) {
  page.on("dialog", (d) => { void d.accept(); });
  await page.goto(PAGE);
  await waitForEditor(page);
  await setEditorText(page, code);
  await page.getByRole("button", { name: "Debug", exact: true }).click();
  await expect(studio(page)).toBeVisible();
  await expect(studio(page).getByTestId("debug-mode")).toContainText("Replay of a recorded run");
  // The first run downloads Python (and pandas when imported) inside the recording.
  await expect(status(page)).toContainText(/Paused|End of the recorded run|Stopped with an error/, { timeout: 300_000 });
  const text = (await status(page).textContent()) ?? "";
  if (/Stopped with an error/.test(text)) {
    const why = await studio(page).getByTestId("debug-error").textContent().catch(() => "");
    throw new Error(`The recording failed: ${text} ${why}`);
  }
}

/** F9 at the start of `lineText`, then Restart so the recording keeps that line. */
async function breakAt(page: Page, code: string, lineText: string) {
  await focusEditorAt(page, code.indexOf(lineText));
  await page.keyboard.press("F9");
  await expect(studio(page).getByRole("tab", { name: /Breakpoints \(1\)/ })).toBeVisible();
  await studio(page).getByRole("toolbar", { name: "Debugger controls" }).getByRole("button", { name: "Restart" }).click();
  await expect(status(page)).toContainText(/\(breakpoint\)/, { timeout: 120_000 });
}

async function expectAxeClean(page: Page) {
  const result = await new AxeBuilder({ page })
    .include('[data-testid="debug-studio"]')
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

async function expectNoPageOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "the page must not scroll sideways").toBeLessThanOrEqual(0);
  const box = await studio(page).boundingBox();
  const vw = page.viewportSize()!.width;
  expect(box && box.x >= -1 && box.x + box.width <= vw + 1, "the studio fits the viewport width").toBe(true);
}

test("loop breakpoint: Continue twice changes the loop variable and marks it changed", async ({ page, isMobile }) => {
  const code = "total = 0\nfor price in [3, 5, 7]:\n    total += price\nprint(total)\n";
  await openDebugger(page, code);
  await breakAt(page, code, "total += price");
  await expect(status(page)).toContainText(/line 3\b/);

  if (isMobile) await studio(page).getByRole("tab", { name: "Variables" }).click();
  const row = (name: string) => studio(page).getByTestId("debug-variables").locator(`[data-var="${name}"]`);
  await expect(row("price")).toContainText("3");

  const cont = studio(page).getByRole("button", { name: "Continue to the next breakpoint" });
  await expect(cont).toHaveAttribute("data-primary", "true"); // the one primary control while paused
  await cont.click();
  await expect(row("price")).toContainText("5");
  await cont.click();
  await expect(row("price")).toContainText("7");
  await expect(row("total")).toContainText("8");
  // The change marker is text, not colour alone.
  await expect(row("price")).toContainText("changed");
  await expect(status(page)).toContainText(/line 3 \(breakpoint\)/);

  // A watch reads the recorded value at every step.
  await studio(page).getByRole("button", { name: "Watch total" }).click();
  await expect(studio(page).getByTestId("debug-watch")).toContainText("8");

  if (isMobile) {
    const bar = studio(page).getByRole("toolbar", { name: "Debugger controls" });
    const step = bar.getByRole("button", { name: "Step over" });
    await step.scrollIntoViewIfNeeded();
    await expect(step).toBeInViewport();
    const b = await step.boundingBox();
    expect(b && b.height >= 44 && b.width >= 44).toBe(true);
  }
  await expectNoPageOverflow(page);
  await expectAxeClean(page);
});

test("pandas: the data inspector shows the column added by assign", async ({ page }) => {
  const code = "import pandas as pd\ndf = pd.DataFrame({'qty': [2, 1, 3], 'price': [3.5, 4.0, 2.0]})\ndf = df.assign(total=df.qty * df.price)\nprint(df.shape)\n";
  await openDebugger(page, code);
  await breakAt(page, code, "print(df.shape)");
  await expect(status(page)).toContainText(/line 4\b/);

  await studio(page).getByRole("tab", { name: "Data" }).click();
  const data = studio(page).getByTestId("debug-data");
  await expect(data.getByTestId("debug-data-facts")).toContainText("Added column: total");
  await expect(data.getByTestId("debug-data-facts")).toContainText("(3, 2) → (3, 3)");
  await expect(data.getByTestId("debug-data-hints")).toContainText("likely from assign on line 3");
  await expect(data.getByTestId("debug-data-scope")).toContainText("Compared within the recorded preview (first 10 rows × 8 columns)");
  await expect(data.getByRole("table", { name: /df at step/ })).toContainText("total");
  await expectNoPageOverflow(page);
  await expectAxeClean(page);
});

test("exception: post-mortem view, jump to the line, exception line in the editor", async ({ page, isMobile }) => {
  const code = "def ratio(a, b):\n    return a / b\n\nprint(ratio(4, 0))\n";
  await openDebugger(page, code);
  await expect(status(page)).toContainText(/line 2 \(exception\)/);

  // A failure opens the Errors tab by itself.
  await expect(studio(page).getByRole("tab", { name: /Errors/ })).toHaveAttribute("aria-selected", "true");
  const err = studio(page).getByTestId("debug-error");
  await expect(err).toContainText("ZeroDivisionError");
  await expect(err.getByTestId("debug-traceback")).toContainText("ratio(), line 2");
  await expect(err.getByTestId("debug-exc-locals")).toContainText("b");
  await expect(err.getByRole("button", { name: "Go to line 2" })).toBeVisible();
  await err.getByRole("button", { name: "Go to line 2" }).click();

  const exec = page.locator(".df-exec-line--exception");
  await expect(exec.first()).toBeAttached();
  if (isMobile) await expect(exec.first()).toContainText("return a / b"); // CodeMirror marks the line element itself
  await expectNoPageOverflow(page);
  await expectAxeClean(page);
});
