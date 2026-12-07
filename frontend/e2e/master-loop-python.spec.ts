import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/**
 * Audit C-16 (master stage 2, agent C): the Python learning loop in a real browser with real Pyodide. A failing Check Tests on the
 * practice page is one graded attempt and one notebook entry; the exercise then shows on /mistakes and /review. A passing check
 * after it is recorded once (C-01). The package loader's progress lines stay out of the learner's output (C-13).
 * Run alone against a private build (see docs/audit-master/C_STAGE2_NOTES.md).
 */
test.describe.configure({ timeout: 300_000 });

const KEY = "sqlp.public.progress";
const SLUG = "cart-line-total";
const REF = `py:${SLUG}`;
type Prog = { events?: { ref: string; t: string; ok?: boolean }[]; mistakes?: Record<string, { count: number; runErrors: number; categories: Record<string, number> }>; revision?: Record<string, { due: string }> };
const stored = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "null") as Prog | null, KEY);
const setCode = (page: Page, code: string) =>
  page.evaluate((c) => (window as unknown as { monaco: { editor: { getModels: () => { setValue: (v: string) => void }[] } } }).monaco.editor.getModels()[0].setValue(c), code);

test("a failing Python check reaches /mistakes and /review; a pass after it counts once", async ({ page, isMobile }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => { if (e.message !== "Canceled") problems.push(e.message); });
  page.on("dialog", (d) => { void d.accept(); });

  await page.goto(`/practice/python/${SLUG}`);
  if (isMobile) await page.getByRole("link", { name: /Jump to the workspace/ }).click();
  await page.locator(".monaco-editor").first().waitFor({ timeout: 60_000 });

  // C-13: a Run that imports numpy prints only the learner's own output.
  await setCode(page, "import numpy as np\nprint('PYOUT', int(np.arange(4).sum()))\n");
  await page.getByRole("button", { name: /Run Script/ }).click();
  const consoleOut = page.getByLabel("Console Output");
  await expect(consoleOut).toContainText("PYOUT 6", { timeout: 180_000 });
  expect(await consoleOut.textContent()).not.toMatch(/Loading numpy|already loaded from|No new packages to load|Loaded numpy/);

  // A wrong answer (no error): one graded failure.
  await setCode(page, "def cart_total(items):\n    return 0\n");
  await page.getByRole("button", { name: /Check Tests/ }).click();
  await expect(page.getByText(/Tests Incomplete/)).toBeVisible({ timeout: 180_000 });
  await expect.poll(async () => (await stored(page))?.mistakes?.[REF]?.count ?? 0, { timeout: 30_000 }).toBe(1);
  let p = await stored(page);
  expect((p?.events ?? []).filter((e) => e.ref === REF && e.t === "attempt").map((e) => e.ok)).toEqual([false]);
  expect(p?.revision?.[REF], "the failure is scheduled for review").toBeTruthy();

  // A learner's own correct answer (written for this test; it is not read from the site).
  await setCode(page, "from decimal import Decimal, ROUND_HALF_UP\n\ndef cart_total(items):\n    t = Decimal('0')\n    for it in items:\n        if it['qty'] > 0:\n            t += Decimal(str(it['price'])) * Decimal(str(it['qty']))\n    return float(t.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))\n");
  await page.getByRole("button", { name: /Check Tests/ }).click();
  await expect.poll(async () => ((await stored(page))?.events ?? []).filter((e) => e.ref === REF && e.t === "attempt").length, { timeout: 180_000 }).toBe(2);
  await page.waitForTimeout(1500);
  p = await stored(page);
  expect((p?.events ?? []).filter((e) => e.ref === REF && e.t === "attempt").map((e) => e.ok), "fail then pass, the pass once").toEqual([false, true]);
  expect(p?.mistakes?.[REF]?.count, "the pass does not add a mistake").toBe(1);

  await page.goto("/mistakes");
  await expect(page.getByRole("link", { name: /Cart Line Total/ }).first()).toBeVisible({ timeout: 30_000 });
  await page.goto("/review");
  await expect(page.getByText(/Cart Line Total/).first()).toBeVisible({ timeout: 30_000 });
  expect(problems).toEqual([]);
});
