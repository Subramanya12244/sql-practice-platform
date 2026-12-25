/**
 * Regression P1 #8 (security/regression brief 2026-12-25): the Python exercise cart-line-total with real Pyodide (jsDelivr, needs
 * network). Run, Check Tests with a correct solution, the untouched starter (not an attempt), the 10 s timeout after a warm-up run,
 * Stop (not an attempt), a CDN failure (Retry, not an attempt), and the multi-file workspace limits from lib/virtualFs.ts
 * (20 files, 64 KB per code file, no `..`).
 *   E2E_CHANNEL=chromium E2E_BASE_URL=http://127.0.0.1:4712 npx playwright test e2e/regression-p1-python.spec.ts
 */
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { getEditorText, setEditorText, waitForEditor } from "./editor-helpers";

test.describe.configure({ timeout: 300_000 });

const SLUG = "cart-line-total";
const URL_ = `/practice/python/${SLUG}`;
const REF = `py:${SLUG}`;
const KEY = "sqlp.public.progress";
const GOOD = [
  "from decimal import Decimal, ROUND_HALF_UP",
  "def cart_total(items):",
  "    t = sum((Decimal(str(i['price'])) * Decimal(str(i['qty'])) for i in items if i['qty'] > 0), Decimal('0'))",
  "    return float(t.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))",
  "",
].join("\n");
const LOOP = "def cart_total(items):\n    while True:\n        pass\n    return 0\n\ncart_total([])\n";

type Prog = { events?: { ref: string; t: string; ok?: boolean }[]; mistakes?: Record<string, unknown> };
const prog = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null") as Prog | null, KEY);
const attempts = async (page: Page) => ((await prog(page))?.events ?? []).filter((e) => e.ref === REF && e.t === "attempt");
const pyStats = (page: Page) => page.evaluate((s) => (JSON.parse(localStorage.getItem("sqlp.py.stats") ?? "{}") as Record<string, { attempts: number }>)[s]?.attempts ?? 0, SLUG);

const consoleOut = (page: Page) => page.getByLabel("Console Output");
const runBtn = (page: Page) => page.getByRole("button", { name: /Run Script/ });
const checkBtn = (page: Page) => page.getByRole("button", { name: /Check Tests/ });

async function openExercise(page: Page, isMobile: boolean) {
  page.on("dialog", (d) => void d.accept());
  await page.goto(URL_);
  if (isMobile) await page.getByRole("link", { name: /Jump to the workspace/ }).click();
  await waitForEditor(page, 60_000);
}

/** First run downloads Python (up to 90 s); later runs have the 10 s limit. */
async function warmUp(page: Page) {
  await setEditorText(page, "print('warm', 6 * 7)\n");
  await runBtn(page).click();
  await expect(consoleOut(page)).toContainText("warm 42", { timeout: 180_000 });
}

test.describe("Python exercise: cart-line-total", () => {
  test("Run prints output; Check Tests with the correct solution passes and is one attempt", async ({ page, isMobile }) => {
    await openExercise(page, isMobile);
    await warmUp(page);
    await setEditorText(page, GOOD);
    await checkBtn(page).click();
    const verdict = page.getByTestId("py-verdict");
    await expect(verdict).toHaveText(/TESTS PASS (\d+)\/\1/, { timeout: 120_000 });
    await expect(page.getByText("All Tests Passed!")).toBeVisible();
    await expect.poll(async () => (await attempts(page)).map((e) => e.ok), { timeout: 15_000 }).toEqual([true]);
  });

  test("untouched starter + Check Tests explains NotImplementedError and is not an attempt", async ({ page, isMobile }) => {
    await openExercise(page, isMobile);
    expect(await getEditorText(page)).toMatch(/raise NotImplementedError/);
    await checkBtn(page).click();
    await expect(page.getByText("Starter function raises NotImplementedError. Implement your logic before checking tests.")).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(1000);
    expect(await attempts(page)).toEqual([]);
    expect(await pyStats(page)).toBe(0);
    expect((await prog(page))?.mistakes?.[REF]).toBeUndefined();
  });

  test("an infinite loop stops after 10 s once Python is warm", async ({ page, isMobile }) => {
    await openExercise(page, isMobile);
    await warmUp(page);
    await setEditorText(page, LOOP);
    const t0 = Date.now();
    await runBtn(page).click();
    await expect(consoleOut(page)).toContainText("Stopped after 10s — check for an infinite loop.", { timeout: 40_000 });
    const took = Date.now() - t0;
    expect(took, "the warm run limit is 10 s, not the 90 s first-run limit").toBeLessThan(30_000);
    expect(took).toBeGreaterThan(9_000);
    // The engine restarts after the timeout: a normal run works again.
    await setEditorText(page, "print('after', 1 + 1)\n");
    await runBtn(page).click();
    await expect(consoleOut(page)).toContainText("after 2", { timeout: 180_000 });
  });

  test("Stop during Check Tests ends the run and records no attempt", async ({ page, isMobile }) => {
    await openExercise(page, isMobile);
    await warmUp(page);
    await setEditorText(page, "def cart_total(items):\n    while True:\n        pass\n    return 0\n");
    await checkBtn(page).click();
    const stop = page.getByRole("button", { name: "Stop", exact: true });
    await expect(stop).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(1500);
    await stop.click();
    await expect(stop).toHaveCount(0, { timeout: 10_000 });
    await expect(checkBtn(page)).toBeEnabled();
    await page.waitForTimeout(1500);
    expect(await attempts(page)).toEqual([]);
    expect(await pyStats(page)).toBe(0);
    expect((await prog(page))?.mistakes?.[REF]).toBeUndefined();
    await expect(page.getByTestId("py-verdict")).toHaveCount(0);
  });

  test("Pyodide CDN failure shows the start message with Retry; no attempt; Retry works once the CDN is back", async ({ page, context, isMobile }) => {
    let blocked = 0;
    await context.route("https://cdn.jsdelivr.net/pyodide/**", (r) => { blocked++; return r.abort("internetdisconnected"); });
    await openExercise(page, isMobile);
    await setEditorText(page, GOOD);
    await checkBtn(page).click();
    const alert = page.getByRole("alert").filter({ hasText: "Python could not start. Its runtime could not be loaded from its content delivery network." });
    await expect(alert).toBeVisible({ timeout: 120_000 });
    expect(blocked, "the Pyodide request was the one that failed").toBeGreaterThan(0);
    await expect(page.getByTestId("py-verdict")).toHaveCount(0);
    await page.waitForTimeout(1000);
    expect(await attempts(page)).toEqual([]);
    expect(await pyStats(page)).toBe(0);
    expect((await prog(page))?.mistakes?.[REF]).toBeUndefined();

    await context.unroute("https://cdn.jsdelivr.net/pyodide/**");
    await alert.getByRole("button", { name: "Retry" }).click();
    await expect(page.getByTestId("py-verdict")).toHaveText(/TESTS PASS (\d+)\/\1/, { timeout: 180_000 });
    await expect.poll(async () => (await attempts(page)).map((e) => e.ok), { timeout: 15_000 }).toEqual([true]);
  });
});

test.describe("Python workspace file limits", () => {
  async function showFiles(page: Page) {
    const show = page.getByRole("button", { name: "Show file explorer" });
    if (await show.count()) await show.click();
    await expect(page.getByRole("button", { name: "New file" })).toBeVisible();
  }
  async function createFile(page: Page, name: string) {
    await page.getByRole("button", { name: "New file" }).click();
    const input = page.getByPlaceholder("name.py");
    await input.fill(name);
    await input.press("Enter");
    await expect(input).toHaveCount(0);
  }

  test("names with .. are rejected; the 21st file is refused; a code file over 64 KB is refused at run time", async ({ page, isMobile }) => {
    const dialogs: string[] = [];
    page.on("dialog", (d) => { dialogs.push(d.message()); void d.accept(); });
    await page.goto(URL_);
    if (isMobile) await page.getByRole("link", { name: /Jump to the workspace/ }).click();
    await waitForEditor(page, 60_000);
    await showFiles(page);
    const tree = page.locator("aside[data-help='py-files']");

    // Path traversal and absolute paths never become files.
    for (const bad of ["../evil.py", "a/../b.py", "/etc/passwd.py"]) {
      await createFile(page, bad);
      await expect.poll(() => dialogs.at(-1)).toMatch(/not permitted/);
    }
    expect(dialogs.filter((d) => d === "Path traversal (..) is not permitted.").length).toBe(2);
    expect(dialogs).toContain("Absolute paths are not permitted in the virtual workspace.");
    await expect(tree.getByText("evil.py")).toHaveCount(0);

    // Fill the workspace to 20 files, then one more is refused with the real message.
    const start = await tree.getByRole("button", { name: /^Delete / }).count() + 1; // solution.py has no Delete button
    for (let i = start; i < 20; i++) await createFile(page, `f${i}.py`);
    await expect(tree.getByText("f19.py")).toBeVisible();
    dialogs.length = 0;
    await createFile(page, "extra.py");
    await expect.poll(() => dialogs).toEqual(["Cannot create more than 20 files."]);
    await expect(tree.getByText("extra.py")).toHaveCount(0);
    // 19 extra files plus solution.py (which has no Delete button). Created files reach storage only after an edit, so count the tree.
    await expect(tree.getByRole("button", { name: /^Delete / })).toHaveCount(19);

    // A code file over 64 KB is refused before any code runs.
    await tree.getByText("f19.py", { exact: true }).click();
    await setEditorText(page, `x = 1\n${"# padding line to exceed the per-file limit\n".repeat(1700)}`);
    await runBtn(page).click();
    await expect(consoleOut(page)).toContainText('VirtualFS Error: File "f19.py" exceeds size limit of 64 KB.', { timeout: 180_000 });
  });
});
